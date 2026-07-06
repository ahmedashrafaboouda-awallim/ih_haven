import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Mic, Square, Play, Pause, Upload, Loader2, CheckCircle2, AlertCircle, Volume2 } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
const MAX_DURATION_SEC = 90;
const MAX_BYTES = 4 * 1024 * 1024;

interface Props {
  martyrId: string;
  /** When provided, signals user is logged in and may upload */
  canUpload: boolean;
  /** Optional initial server-known voice URL */
  initialObjectPath?: string | null;
}

/**
 * Voice Memorial — let a family member record up to 90s of audio
 * (a name pronunciation, a remembrance, a child's laugh) and attach
 * it to a martyr profile. Visitors can then *hear* the person, not
 * just read their name.
 */
export default function VoiceMemorial({ martyrId, canUpload, initialObjectPath }: Props) {
  const { isRtl } = useLanguage();
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [serverPath, setServerPath] = useState<string | null>(initialObjectPath ?? null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);

  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const tickRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setSupported(typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia);
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!serverPath && martyrId) {
      // Try to load existing voice from server
      void fetch(`${API_BASE}/martyr-voices/${martyrId}`).then(async (r) => {
        if (r.ok) {
          const data = await r.json();
          setServerPath(data.objectPath);
        }
      });
    }
  }, [martyrId, serverPath]);

  async function start() {
    setError(null);
    setBlob(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType =
        MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const finalBlob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        setBlob(finalBlob);
        setPreviewUrl(URL.createObjectURL(finalBlob));
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        if (tickRef.current) {
          window.clearInterval(tickRef.current);
          tickRef.current = null;
        }
      };
      recRef.current = rec;
      startedAtRef.current = Date.now();
      setElapsedSec(0);
      rec.start(250);
      setRecording(true);
      setPaused(false);
      tickRef.current = window.setInterval(() => {
        const e = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setElapsedSec(e);
        if (e >= MAX_DURATION_SEC) stop();
      }, 250);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function pauseResume() {
    if (!recRef.current) return;
    if (recRef.current.state === "recording") {
      recRef.current.pause();
      setPaused(true);
    } else if (recRef.current.state === "paused") {
      recRef.current.resume();
      setPaused(false);
    }
  }

  function stop() {
    if (recRef.current && recRef.current.state !== "inactive") {
      recRef.current.stop();
    }
    setRecording(false);
    setPaused(false);
  }

  function discard() {
    setBlob(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setElapsedSec(0);
  }

  async function upload() {
    if (!blob || !canUpload) return;
    setError(null);
    if (blob.size > MAX_BYTES) {
      setError(isRtl ? "الحَجم أَكبَر مِن ٤ ميجابايت" : "Larger than 4 MB");
      return;
    }
    setUploading(true);
    try {
      const token = localStorage.getItem("rahma_token");
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const r = await fetch(`${API_BASE}/martyr-voices/upload-url`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          martyrId,
          size: blob.size,
          contentType: blob.type.split(";")[0] || "audio/webm",
        }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.message || `HTTP ${r.status}`);
      }
      const { uploadURL, objectPath } = (await r.json()) as {
        uploadURL: string;
        objectPath: string;
      };
      const putRes = await fetch(uploadURL, {
        method: "PUT",
        headers: { "Content-Type": blob.type || "audio/webm" },
        body: blob,
      });
      if (!putRes.ok) throw new Error(`Upload failed: ${putRes.status}`);

      const fin = await fetch(`${API_BASE}/martyr-voices/finalize`, {
        method: "POST",
        headers,
        body: JSON.stringify({ martyrId, objectPath, durationSec: elapsedSec || 1 }),
      });
      if (!fin.ok) {
        const j = await fin.json().catch(() => ({}));
        throw new Error(j.message || `HTTP ${fin.status}`);
      }
      setServerPath(objectPath);
      discard();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  if (!supported) {
    return (
      <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
        <AlertCircle className="me-1 inline h-3.5 w-3.5" />
        {isRtl ? "التَّسجيل غَير مَدعوم في هذا المُتَصَفِّح." : "Recording not supported in this browser."}
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-medium">
        <Volume2 className="h-4 w-4" />
        {isRtl ? "صَوت يُخَلِّد الذِّكرى" : "Voice Memorial"}
      </div>

      {serverPath && !blob && (
        <div className="mb-3 rounded-md bg-muted/30 p-2">
          <audio
            controls
            src={`/objects/${serverPath.replace(/^\/?objects\//, "")}`}
            className="w-full"
            data-testid="audio-memorial-server"
          />
          <div className="mt-1 text-[10px] text-muted-foreground">
            {isRtl ? "سُجِّل بِواسِطة العائِلة" : "Recorded by family"}
          </div>
        </div>
      )}

      {!recording && !blob && canUpload && (
        <Button
          variant="outline"
          size="sm"
          onClick={start}
          className="w-full"
          data-testid="button-vm-start"
        >
          <Mic className="me-1 h-4 w-4" />
          {serverPath
            ? isRtl
              ? "تَسجيل صَوت جَديد"
              : "Record a new voice"
            : isRtl
              ? "أَضِف صَوتًا تَذكاريًّا (٩٠ ثانية)"
              : "Add memorial voice (90s)"}
        </Button>
      )}

      {recording && (
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-md bg-destructive/10 p-2 text-destructive">
            <span className="inline-flex items-center gap-2 text-sm font-medium">
              <span className={`h-2 w-2 rounded-full bg-destructive ${paused ? "" : "animate-pulse"}`} />
              {paused ? (isRtl ? "مَوقوف" : "Paused") : (isRtl ? "تَسجيل..." : "Recording...")}
            </span>
            <span className="font-mono text-sm">
              {elapsedSec}s / {MAX_DURATION_SEC}s
            </span>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={pauseResume} className="flex-1">
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </Button>
            <Button size="sm" variant="destructive" onClick={stop} className="flex-1" data-testid="button-vm-stop">
              <Square className="me-1 h-4 w-4" />
              {isRtl ? "إِنهاء" : "Stop"}
            </Button>
          </div>
        </div>
      )}

      {blob && previewUrl && (
        <div className="space-y-2">
          <audio src={previewUrl} controls className="w-full" />
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={discard} className="flex-1">
              {isRtl ? "إِلغاء" : "Discard"}
            </Button>
            <Button
              size="sm"
              onClick={upload}
              disabled={uploading || !canUpload}
              className="flex-1"
              data-testid="button-vm-upload"
            >
              {uploading ? (
                <Loader2 className="me-1 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="me-1 h-4 w-4" />
              )}
              {isRtl ? "اِنشُر" : "Publish"}
            </Button>
          </div>
        </div>
      )}

      {!canUpload && !serverPath && !recording && !blob && (
        <div className="rounded-md bg-muted/30 p-2 text-xs text-muted-foreground">
          {isRtl
            ? "لِتَسجيل صَوت تَذكاريّ، يَجِب تَسجيل الدُّخول كَأَحَد أَفراد العائِلة."
            : "Sign in as a family member to record a memorial voice."}
        </div>
      )}

      {error && (
        <div className="mt-2 rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
          <AlertCircle className="me-1 inline h-3 w-3" />
          {error}
        </div>
      )}

      {!error && serverPath && !recording && !blob && (
        <div className="mt-2 inline-flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3 w-3" />
          {isRtl ? "صَوت مَنشور" : "Voice published"}
        </div>
      )}
    </div>
  );
}
