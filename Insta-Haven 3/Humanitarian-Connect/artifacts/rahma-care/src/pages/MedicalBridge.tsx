import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Stethoscope,
  Loader2,
  AlertCircle,
  Mic,
  MicOff,
  PhoneOff,
  Link as LinkIcon,
  Users,
  Languages,
  CheckCircle2,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

type Role = "patient" | "clinician";

type Phase =
  | "idle"
  | "opening"
  | "waiting"
  | "connecting"
  | "live"
  | "ended"
  | "error";

interface RoomInfo {
  roomId: string;
  shortcode: string;
  role: Role;
  participantToken: string;
  partnerPresent: boolean;
  expiresAt: string;
}

interface RemoteSignal {
  id: string;
  fromRole: Role;
  type: "offer" | "answer" | "ice" | "bye";
  data: unknown;
  ts: number;
}

const SPECIALTIES = [
  { key: "general", ar: "طِبّ عام", en: "General" },
  { key: "pediatrics", ar: "أَطفال", en: "Pediatrics" },
  { key: "trauma", ar: "إِصابات", en: "Trauma" },
  { key: "obgyn", ar: "نِساء وتَوليد", en: "OB/GYN" },
  { key: "burns", ar: "حُروق", en: "Burns" },
  { key: "psych", ar: "نَفسيّ", en: "Mental health" },
];

type SR = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; [k: number]: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};
function getSpeechRecognition(): (new () => SR) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SR;
    webkitSpeechRecognition?: new () => SR;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function MedicalBridge() {
  const { isRtl } = useLanguage();
  const [role, setRole] = useState<Role>("patient");
  const [specialty, setSpecialty] = useState("general");
  const [language, setLanguage] = useState("ar");
  const [shortcodeInput, setShortcodeInput] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [muted, setMuted] = useState(false);
  const [transcript, setTranscript] = useState<{ from: Role; text: string; ts: number }[]>([]);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const lastSignalTsRef = useRef<number>(0);
  const recognitionRef = useRef<SR | null>(null);
  // Captions travel peer-to-peer over an RTCDataChannel, never the server.
  const captionChannelRef = useRef<RTCDataChannel | null>(null);

  const cleanup = useCallback(() => {
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (captionChannelRef.current) {
      try {
        captionChannelRef.current.close();
      } catch {
        /* noop */
      }
      captionChannelRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        /* noop */
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* noop */
      }
      recognitionRef.current = null;
    }
  }, []);

  useEffect(() => () => cleanup(), [cleanup]);

  async function sendSignal(
    type: "offer" | "answer" | "ice" | "bye",
    data: unknown,
  ) {
    if (!room) return;
    try {
      await fetch(`${API_BASE}/medical-bridge/signal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.roomId,
          fromRole: room.role,
          participantToken: room.participantToken,
          type,
          data,
        }),
      });
    } catch {
      /* ignore - poll will retry */
    }
  }

  function attachCaptionChannel(ch: RTCDataChannel) {
    captionChannelRef.current = ch;
    ch.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { text?: string };
        if (msg && typeof msg.text === "string" && msg.text.trim()) {
          setTranscript((prev) => [
            ...prev,
            {
              from: role === "patient" ? "clinician" : "patient",
              text: msg.text!,
              ts: Date.now(),
            },
          ]);
        }
      } catch {
        /* ignore malformed */
      }
    };
  }

  function startTranscription() {
    const Ctor = getSpeechRecognition();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = language === "ar" ? "ar-SA" : "en-US";
    rec.onresult = (e) => {
      const results = e.results;
      for (let i = e.resultIndex; i < results.length; i++) {
        const r = results[i]!;
        if (r.isFinal) {
          const text = r[0]!.transcript.trim();
          if (text) {
            setTranscript((prev) => [
              ...prev,
              { from: role, text, ts: Date.now() },
            ]);
            // Send captions peer-to-peer only — never through our server.
            const ch = captionChannelRef.current;
            if (ch && ch.readyState === "open") {
              try {
                ch.send(JSON.stringify({ text, lang: rec.lang }));
              } catch {
                /* ignore */
              }
            }
          }
        }
      }
    };
    rec.onerror = () => {
      /* recoverable */
    };
    rec.onend = () => {
      // auto-restart while live
      if (pcRef.current && pcRef.current.connectionState === "connected") {
        try {
          rec.start();
        } catch {
          /* noop */
        }
      }
    };
    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      /* noop */
    }
  }

  async function setupPeer(initiator: boolean) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    pc.onicecandidate = (e) => {
      if (e.candidate) void sendSignal("ice", e.candidate.toJSON());
    };
    pc.ontrack = (e) => {
      if (remoteAudioRef.current && e.streams[0]) {
        remoteAudioRef.current.srcObject = e.streams[0];
      }
    };
    pc.ondatachannel = (e) => {
      if (e.channel.label === "captions") attachCaptionChannel(e.channel);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        setPhase("live");
        startTranscription();
      } else if (
        pc.connectionState === "failed" ||
        pc.connectionState === "closed" ||
        pc.connectionState === "disconnected"
      ) {
        setPhase((p) => (p === "live" ? "ended" : p));
      }
    };

    const local = await navigator.mediaDevices.getUserMedia({ audio: true });
    localStreamRef.current = local;
    local.getTracks().forEach((t) => pc.addTrack(t, local));

    if (initiator) {
      // Initiator opens the captions data channel; the answerer receives it
      // via ondatachannel above.
      const ch = pc.createDataChannel("captions", { ordered: true });
      attachCaptionChannel(ch);
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      void sendSignal("offer", { sdp: offer.sdp, type: offer.type });
    }
  }

  function startPolling(roomId: string, asRole: Role, token: string) {
    if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
    pollTimerRef.current = window.setInterval(async () => {
      try {
        const r = await fetch(
          `${API_BASE}/medical-bridge/poll?roomId=${encodeURIComponent(
            roomId,
          )}&asRole=${asRole}&since=${lastSignalTsRef.current}&participantToken=${encodeURIComponent(
            token,
          )}`,
        );
        if (!r.ok) return;
        const data = (await r.json()) as {
          partnerPresent: boolean;
          signals: RemoteSignal[];
          serverTime: number;
        };
        setRoom((prev) => (prev ? { ...prev, partnerPresent: data.partnerPresent } : prev));
        for (const sig of data.signals) {
          lastSignalTsRef.current = Math.max(lastSignalTsRef.current, sig.ts);
          await handleRemoteSignal(sig);
        }
      } catch {
        /* transient network */
      }
    }, 1500);
  }

  async function handleRemoteSignal(sig: RemoteSignal) {
    const pc = pcRef.current;
    if (sig.type === "offer") {
      if (!pc) await setupPeer(false);
      const peer = pcRef.current!;
      await peer.setRemoteDescription({ type: "offer", sdp: (sig.data as { sdp: string }).sdp });
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      void sendSignal("answer", { sdp: answer.sdp, type: answer.type });
      setPhase("connecting");
    } else if (sig.type === "answer") {
      if (pc) {
        await pc.setRemoteDescription({ type: "answer", sdp: (sig.data as { sdp: string }).sdp });
        setPhase("connecting");
      }
    } else if (sig.type === "ice") {
      if (pc) {
        try {
          await pc.addIceCandidate(sig.data as RTCIceCandidateInit);
        } catch {
          /* ignore */
        }
      }
    } else if (sig.type === "bye") {
      cleanup();
      setPhase("ended");
    }
  }

  async function openRoom() {
    setError(null);
    setPhase("opening");
    try {
      const body: Record<string, unknown> = { role, specialty, language };
      if (role === "clinician" && shortcodeInput.trim()) {
        body.shortcode = shortcodeInput.trim().toUpperCase();
      }
      const r = await fetch(`${API_BASE}/medical-bridge/open`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(
          j.message ||
            (r.status === 404
              ? isRtl
                ? "لا يوجد مَرضى يَنتَظِرون أَو الرَّمز خَطَأ"
                : "No waiting patients or wrong code"
              : `HTTP ${r.status}`),
        );
      }
      const info = (await r.json()) as RoomInfo;
      setRoom(info);
      lastSignalTsRef.current = 0;
      startPolling(info.roomId, info.role, info.participantToken);
      if (info.role === "clinician") {
        // clinician initiates the offer
        await setupPeer(true);
        setPhase("connecting");
      } else {
        setPhase("waiting");
      }
    } catch (e) {
      setError((e as Error).message);
      setPhase("error");
    }
  }

  function toggleMute() {
    if (!localStreamRef.current) return;
    const next = !muted;
    setMuted(next);
    localStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = !next));
  }

  async function hangup() {
    void sendSignal("bye", {});
    cleanup();
    setPhase("ended");
  }

  function startOver() {
    cleanup();
    setRoom(null);
    setPhase("idle");
    setTranscript([]);
    setError(null);
    setShortcodeInput("");
  }

  const inSession = phase === "waiting" || phase === "connecting" || phase === "live";
  const sttSupported = useMemo(() => !!getSpeechRecognition(), []);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto max-w-4xl px-4 py-8"
        dir={isRtl ? "rtl" : "ltr"}
      >
        <div className="mb-6">
          <Badge variant="outline" className="mb-2">
            <Stethoscope className="me-1 h-3 w-3" />
            {isRtl ? "اِستِشارة طِبّيّة فَوريّة عَبر المُتَصَفِّح" : "Instant in-browser medical consultation"}
          </Badge>
          <h1 className="text-display-2 text-balance">
            {isRtl ? "الجِسر الطِّبّيّ" : "Medical Bridge"}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {isRtl
              ? "تَواصُل صَوتيّ آمِن ومُشَفَّر بَين مَريض في غَزّة وطَبيب مُتَطَوِّع في أَيّ مَكان — بِدون تَطبيقات، بِدون اِشتِراكات. الصَّوت لا يَمُرّ بِخادِمنا."
              : "Encrypted audio between a patient in Gaza and a volunteer physician anywhere — no apps, no signup. Your voice never touches our servers."}
          </p>
        </div>

        {!inSession && phase !== "ended" && (
          <Card>
            <CardContent className="space-y-4 p-6">
              <div>
                <Label className="mb-2 block">{isRtl ? "أَنا" : "I am"}</Label>
                <Tabs value={role} onValueChange={(v) => setRole(v as Role)}>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="patient" data-testid="tab-mb-patient">
                      <Users className="me-1 h-4 w-4" />
                      {isRtl ? "أَحتاج طَبيبًا" : "I need a doctor"}
                    </TabsTrigger>
                    <TabsTrigger value="clinician" data-testid="tab-mb-clinician">
                      <Stethoscope className="me-1 h-4 w-4" />
                      {isRtl ? "أَنا طَبيب مُتَطَوِّع" : "I am a volunteer doctor"}
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="mb-spec" className="mb-1 block">
                    {isRtl ? "التَخَصُّص" : "Specialty"}
                  </Label>
                  <Select value={specialty} onValueChange={setSpecialty}>
                    <SelectTrigger id="mb-spec" data-testid="select-mb-spec">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SPECIALTIES.map((s) => (
                        <SelectItem key={s.key} value={s.key}>
                          {isRtl ? s.ar : s.en}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="mb-lang" className="mb-1 block">
                    {isRtl ? "لُغة المَريض" : "Patient language"}
                  </Label>
                  <Select value={language} onValueChange={setLanguage}>
                    <SelectTrigger id="mb-lang" data-testid="select-mb-lang">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ar">العَرَبيّة</SelectItem>
                      <SelectItem value="en">English</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {role === "clinician" && (
                <div>
                  <Label htmlFor="mb-code" className="mb-1 block">
                    {isRtl ? "رَمز الغُرفة (اِختياريّ)" : "Room code (optional)"}
                  </Label>
                  <Input
                    id="mb-code"
                    value={shortcodeInput}
                    onChange={(e) => setShortcodeInput(e.target.value.toUpperCase())}
                    placeholder="MED-XXXXX"
                    data-testid="input-mb-code"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {isRtl
                      ? "اِترُك فارِغًا لِيَتِمّ تَوزيعُك تِلقائيًّا على أَوَّل مَريض يَنتَظِر."
                      : "Leave blank to be auto-matched to the next waiting patient."}
                  </p>
                </div>
              )}

              {!sttSupported && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertCircle className="me-1 inline h-3.5 w-3.5" />
                  {isRtl
                    ? "هذا المُتَصَفِّح لا يَدعَم النَّسخ الفَوريّ — المُكالَمة سَتَعمَل لكِن بِدون تَرجَمة فَوريّة."
                    : "This browser doesn't support live transcription — call works but no live captions."}
                </div>
              )}

              {error && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="me-1 inline h-4 w-4" />
                  {error}
                </div>
              )}

              <Button
                onClick={openRoom}
                disabled={phase === "opening"}
                size="lg"
                className="w-full"
                data-testid="button-mb-start"
              >
                {phase === "opening" ? (
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                ) : (
                  <LinkIcon className="me-2 h-4 w-4" />
                )}
                {role === "patient"
                  ? isRtl
                    ? "اِفتَح غُرفة طارِئة"
                    : "Open emergency room"
                  : isRtl
                    ? "اِنضَمّ كَمُتَطَوِّع"
                    : "Join as volunteer"}
              </Button>
            </CardContent>
          </Card>
        )}

        {room && phase !== "ended" && (
          <div className="mt-6 space-y-4">
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="default">{room.role === "patient" ? (isRtl ? "مَريض" : "Patient") : (isRtl ? "طَبيب" : "Doctor")}</Badge>
                    <Badge variant="outline">
                      {isRtl ? "رَمز:" : "Code:"} <code className="ms-1 font-mono">{room.shortcode}</code>
                    </Badge>
                    {room.partnerPresent ? (
                      <Badge className="bg-emerald-600">
                        <CheckCircle2 className="me-1 h-3 w-3" />
                        {isRtl ? "الطَّرَف الآخَر مُتَّصِل" : "Partner connected"}
                      </Badge>
                    ) : (
                      <Badge variant="secondary">
                        <Loader2 className="me-1 h-3 w-3 animate-spin" />
                        {isRtl ? "في اِنتِظار الطَّرَف الآخَر" : "Waiting for partner"}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {isRtl ? "الحالة: " : "State: "}
                    <span className="font-medium">{phase}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant={muted ? "secondary" : "outline"}
                    size="sm"
                    onClick={toggleMute}
                    data-testid="button-mb-mute"
                  >
                    {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    <span className="ms-1">{muted ? (isRtl ? "كَتم" : "Muted") : (isRtl ? "مَفتوح" : "Live")}</span>
                  </Button>
                  <Button variant="destructive" size="sm" onClick={hangup} data-testid="button-mb-hangup">
                    <PhoneOff className="me-1 h-4 w-4" />
                    {isRtl ? "إِنهاء" : "Hang up"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <audio ref={remoteAudioRef} autoPlay playsInline />

            <Card>
              <CardContent className="p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <Languages className="h-4 w-4" />
                  {isRtl ? "تَفريغ صَوتيّ مُباشِر" : "Live transcript"}
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto rounded-md bg-muted/30 p-3 text-sm" data-testid="transcript-pane">
                  {transcript.length === 0 ? (
                    <div className="text-xs text-muted-foreground">
                      {isRtl ? "سَيَظهَر الكَلام هُنا فَور بَدء الحَديث..." : "Speech appears here as soon as someone talks..."}
                    </div>
                  ) : (
                    transcript.map((t, i) => (
                      <div
                        key={i}
                        className={`rounded-md p-2 ${t.from === room.role ? "bg-primary/10 ms-8" : "bg-card border me-8"}`}
                        dir={language === "ar" ? "rtl" : "ltr"}
                      >
                        <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          {t.from === "patient" ? (isRtl ? "مَريض" : "Patient") : (isRtl ? "طَبيب" : "Doctor")}
                        </div>
                        <div className="mt-0.5">{t.text}</div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {phase === "ended" && (
          <Card className="mt-6">
            <CardContent className="p-8 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-emerald-600" />
              <h2 className="text-2xl font-bold">{isRtl ? "اِنتَهَت المُكالَمة" : "Call ended"}</h2>
              <Button className="mt-4" onClick={startOver}>
                {isRtl ? "اِبدَأ مِن جَديد" : "Start over"}
              </Button>
            </CardContent>
          </Card>
        )}
      </main>
      <Footer />
    </div>
  );
}
