import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Square, Loader2, X, Copy, Check, AlertTriangle, ArrowRight } from "lucide-react";
import { Link } from "wouter";
import type {
  VoiceExtraction,
  VoiceIntakeRecord,
  VoiceIntakeSubmitResult,
} from "@/lib/voice-types";

// ---------------------------------------------------------------------------
// SYSTEM 3 — Voice Emergency Button
//
// A floating red button that opens an emergency 60-second voice intake.
// Primary path: browser Web Speech API for live transcription + MediaRecorder
// for the audio blob. Fallback: Web Speech only. If neither, show error.
//
// Flow: record → send (transcript + extract) → confirm → done (tracking code)
// ---------------------------------------------------------------------------

const MAX_SECONDS = 60;

type Step = "idle" | "recording" | "sending" | "confirm" | "done" | "error";

// ---------------------------------------------------------------------------
// useDialogA11y — hand-wired accessibility for a hand-rolled modal dialog:
//   • Escape closes via the supplied close handler (so media teardown runs).
//   • Initial focus is moved into the dialog on open.
//   • Focus is restored to the previously-focused element on close/unmount.
//   • Tab / Shift+Tab are trapped within the dialog's focusable elements.
// Returns a ref to attach to the dialog container.
// ---------------------------------------------------------------------------
function useDialogA11y(
  isOpen: boolean,
  onClose: () => void,
): React.RefObject<HTMLDivElement | null> {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  // Keep the latest close handler in a ref so the keydown listener does not
  // need to re-subscribe when an inline handler identity changes each render.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Capture the element that had focus before the dialog opened, move focus
  // into the dialog, and restore it on close.
  useEffect(() => {
    if (!isOpen) return;
    previouslyFocusedRef.current =
      (document.activeElement as HTMLElement | null) ?? null;

    const node = dialogRef.current;
    if (node) {
      const focusables = getFocusable(node);
      (focusables[0] ?? node).focus();
    }

    return () => {
      previouslyFocusedRef.current?.focus?.();
    };
  }, [isOpen]);

  // Escape to close + Tab focus trap.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const node = dialogRef.current;
      if (!node) return;
      const focusables = getFocusable(node);
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !node.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !node.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  return dialogRef;
}

function getFocusable(node: HTMLElement): HTMLElement[] {
  return Array.from(
    node.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null || el === document.activeElement);
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> & { length: number } }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor():
  | (new () => SpeechRecognitionInstance)
  | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const URGENCY_LABEL_AR: Record<string, string> = {
  critical: "حرج",
  high: "عاجل",
  medium: "متوسط",
  low: "منخفض",
};

const NEED_LABEL_AR: Record<string, string> = {
  food: "طعام",
  water: "ماء",
  shelter: "مأوى",
  medical: "علاج طبي",
  cash: "مساعدة مالية",
  hygiene: "نظافة",
  baby_supplies: "مستلزمات أطفال",
  disability_support: "دعم ذوي الإعاقة",
  other: "أخرى",
};

const GOV_LABEL_AR: Record<string, string> = {
  "North Gaza": "شمال غزة",
  "Gaza City": "مدينة غزة",
  "Central Gaza": "وسط غزة",
  "Khan Yunis": "خان يونس",
  Rafah: "رفح",
};

interface ButtonProps {
  variant?: "floating" | "inline";
  className?: string;
}

export default function VoiceEmergencyButton({
  variant = "floating",
  className = "",
}: ButtonProps) {
  const [open, setOpen] = useState(false);

  const triggerClass =
    variant === "floating"
      ? "rc-floating fixed bottom-5 end-5 z-[60] inline-flex items-center justify-center h-16 w-16 rounded-full bg-red-600 text-white shadow-xl shadow-red-900/30 hover:bg-red-700 focus:outline-none focus:ring-4 focus:ring-red-400/50 transition"
      : "inline-flex items-center justify-center h-32 w-32 rounded-full bg-red-600 text-white shadow-2xl shadow-red-900/40 hover:bg-red-700 focus:outline-none focus:ring-4 focus:ring-red-400/60 transition";

  return (
    <>
      <button
        type="button"
        aria-label="طوارئ — اضغط لتتحدث"
        onClick={() => setOpen(true)}
        className={`${triggerClass} ${className}`}
        data-testid="voice-emergency-button"
      >
        <Mic className={variant === "floating" ? "h-7 w-7" : "h-12 w-12"} aria-hidden />
      </button>
      {open ? <VoiceRecorderModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------

function VoiceRecorderModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<Step>("idle");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [secondsLeft, setSecondsLeft] = useState(MAX_SECONDS);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [bars, setBars] = useState<number[]>(new Array(24).fill(4));
  const [intake, setIntake] = useState<VoiceIntakeRecord | null>(null);
  const [extraction, setExtraction] = useState<VoiceExtraction | null>(null);
  const [submitResult, setSubmitResult] = useState<VoiceIntakeSubmitResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const timerRef = useRef<number | null>(null);
  const stoppedRef = useRef(false);
  const finalTranscriptRef = useRef("");

  const cleanup = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    try {
      recorderRef.current?.stop();
    } catch {
      /* noop */
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      /* noop */
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => undefined);
    }
    audioCtxRef.current = null;
    analyserRef.current = null;
    recorderRef.current = null;
    recognitionRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  const startRecording = useCallback(async () => {
    setErrorMsg("");
    setTranscript("");
    setInterim("");
    finalTranscriptRef.current = "";
    setSecondsLeft(MAX_SECONDS);
    stoppedRef.current = false;

    const SR = getSpeechRecognitionCtor();
    const hasMediaRecorder =
      typeof window !== "undefined" && typeof window.MediaRecorder !== "undefined";

    if (!SR && !hasMediaRecorder) {
      setStep("error");
      setErrorMsg(
        "متصفحك لا يدعم التسجيل الصوتي. الرجاء استخدام طلب المساعدة المكتوب.",
      );
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      setStep("error");
      setErrorMsg(
        "لم نتمكن من الوصول إلى الميكروفون. الرجاء السماح بالإذن والمحاولة مجددًا.",
      );
      return;
    }
    mediaStreamRef.current = stream;

    // Visualizer
    try {
      const Ctx =
        (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        analyserRef.current = analyser;
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const loop = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteFrequencyData(buf);
          const next: number[] = [];
          const step = Math.max(1, Math.floor(buf.length / 24));
          for (let i = 0; i < 24; i++) {
            const v = buf[i * step] ?? 0;
            next.push(4 + Math.round((v / 255) * 44));
          }
          setBars(next);
          rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
      }
    } catch {
      /* visualizer is optional */
    }

    // MediaRecorder (audio blob — currently not uploaded; reserved for future
    // server-side transcription).
    if (hasMediaRecorder) {
      try {
        const rec = new MediaRecorder(stream);
        recorderRef.current = rec;
        rec.start();
      } catch {
        /* swallow — we still have the speech recognition path */
      }
    }

    // SpeechRecognition (live transcript)
    if (SR) {
      try {
        const rec = new SR();
        rec.lang = "ar-SA";
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (ev) => {
          let finalAdd = "";
          let interimAdd = "";
          for (let i = 0; i < ev.results.length; i++) {
            const r = ev.results[i];
            if (!r) continue;
            const text = r[0]?.transcript ?? "";
            if (r.isFinal) finalAdd += text + " ";
            else interimAdd += text;
          }
          if (finalAdd) {
            finalTranscriptRef.current = (finalTranscriptRef.current + finalAdd).trim();
            setTranscript(finalTranscriptRef.current);
            setInterim("");
          } else {
            setInterim(interimAdd);
          }
        };
        rec.onerror = () => {
          /* tolerate intermittent errors — speech engines often emit no-speech */
        };
        rec.onend = () => {
          /* may auto-end; we restart only if still recording */
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {
        /* tolerate — MediaRecorder + manual transcript may still be feasible */
      }
    }

    setStep("recording");
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          window.setTimeout(() => stopAndSend(), 0);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopAndSend = useCallback(async () => {
    if (stoppedRef.current) return;
    stoppedRef.current = true;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    try {
      recognitionRef.current?.stop();
    } catch {
      /* noop */
    }
    try {
      recorderRef.current?.stop();
    } catch {
      /* noop */
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());

    // Give the recognizer a brief moment to flush its final result.
    await new Promise((r) => setTimeout(r, 250));
    const finalText = (finalTranscriptRef.current + " " + interim).trim();
    if (!finalText) {
      setStep("error");
      setErrorMsg(
        "لم نسمع شيئًا. الرجاء المحاولة مجددًا في مكان أهدأ، أو استخدام طلب المساعدة المكتوب.",
      );
      return;
    }
    setTranscript(finalText);
    setStep("sending");

    try {
      // 1. Create draft
      const createRes = await fetch("/api/voice-intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: "ar" }),
      });
      if (!createRes.ok) throw new Error("create failed");
      const created = (await createRes.json()) as VoiceIntakeRecord;
      setIntake(created);

      // 2. Save transcript
      await fetch(`/api/voice-intake/${created.id}/transcript`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Voice-Token": created.publicToken,
        },
        body: JSON.stringify({
          transcript: finalText,
          source: "web_speech",
          publicToken: created.publicToken,
        }),
      });

      // 3. Extract structured intake
      const exRes = await fetch(`/api/voice-intake/${created.id}/extract`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Voice-Token": created.publicToken,
        },
        body: JSON.stringify({
          transcript: finalText,
          language: "ar",
          publicToken: created.publicToken,
        }),
      });
      if (!exRes.ok) {
        throw new Error("extract failed");
      }
      const exJson = (await exRes.json()) as { extraction: VoiceExtraction };
      setExtraction(exJson.extraction);
      setStep("confirm");
    } catch (err) {
      setStep("error");
      setErrorMsg(
        "تعذّر إرسال الرسالة. تحقّق من الاتصال وحاول مجددًا، أو استخدم طلب المساعدة المكتوب.",
      );
    }
  }, [interim]);

  const handleConfirmSend = useCallback(async () => {
    if (!intake || !extraction) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/voice-intake/${intake.id}/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Voice-Token": intake.publicToken,
        },
        body: JSON.stringify({
          confirmedExtract: extraction,
          publicToken: intake.publicToken,
        }),
      });
      if (!res.ok) throw new Error("submit failed");
      const data = (await res.json()) as VoiceIntakeSubmitResult;
      setSubmitResult(data);
      setStep("done");
    } catch (err) {
      setErrorMsg("تعذّر تأكيد الإرسال. حاول مجددًا.");
      setStep("error");
    } finally {
      setSubmitting(false);
    }
  }, [intake, extraction]);

  const handleEdit = useCallback(() => {
    if (!extraction) return;
    const params = new URLSearchParams();
    if (extraction.governorate) params.set("governorate", extraction.governorate);
    if (extraction.neighborhood) params.set("area", extraction.neighborhood);
    if (extraction.summary) params.set("description", extraction.summary);
    if (extraction.needTypes?.length)
      params.set("needTypes", extraction.needTypes.join(","));
    params.set("urgency", extraction.urgencyLevel);
    params.set(
      "familySize",
      String(
        Math.max(
          1,
          (extraction.familyAdults || 0) +
            (extraction.familyChildren || 0) +
            (extraction.familyElderly || 0),
        ),
      ),
    );
    params.set("childrenCount", String(extraction.familyChildren || 0));
    params.set("elderlyCount", String(extraction.familyElderly || 0));
    cleanup();
    onClose();
    window.location.href = `/request-aid?${params.toString()}`;
  }, [extraction, cleanup, onClose]);

  const closeAll = useCallback(() => {
    cleanup();
    onClose();
  }, [cleanup, onClose]);

  // Accessibility: Escape/focus-trap/restore. Escape routes through `closeAll`,
  // which calls `cleanup()` — releasing the mic stream, MediaRecorder, and
  // SpeechRecognition — so keyboard dismissal tears down media identically to
  // the close button.
  const dialogRef = useDialogA11y(true, closeAll);

  const handleCopy = useCallback(async () => {
    if (!submitResult) return;
    try {
      await navigator.clipboard.writeText(submitResult.trackingCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* noop */
    }
  }, [submitResult]);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="طوارئ صوتية"
      dir="rtl"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      data-testid="voice-emergency-modal"
    >
      <div className="relative w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl text-zinc-100 overflow-hidden">
        <button
          type="button"
          onClick={closeAll}
          aria-label="إغلاق"
          className="absolute top-3 left-3 inline-flex items-center justify-center h-9 w-9 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="p-6 sm:p-8 text-center min-h-[420px] flex flex-col">
          {step === "idle" && (
            <div className="flex flex-col items-center gap-6 my-auto">
              <h2 className="text-2xl font-bold">نحن نسمعك</h2>
              <p className="text-zinc-400 text-sm leading-relaxed max-w-xs">
                اضغط الزر وتحدّث بصوت واضح لمدة دقيقة على الأكثر. سنحوّل كلامك
                إلى طلب مساعدة منظّم.
              </p>
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex items-center justify-center h-32 w-32 rounded-full bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-4 focus:ring-red-400/60 shadow-2xl shadow-red-900/40 transition"
                data-testid="voice-start"
              >
                <Mic className="h-12 w-12" />
              </button>
              <p className="text-xs text-zinc-500">
                لن نطلب اسمك. تتبّع الطلب يكون برمز سري فقط.
              </p>
            </div>
          )}

          {step === "recording" && (
            <div className="flex flex-col items-center gap-6 my-auto">
              <div className="text-sm text-zinc-400">جارِ الاستماع…</div>
              <div className="flex items-end gap-1 h-16" aria-hidden>
                {bars.map((h, i) => (
                  <span
                    key={i}
                    className="w-1.5 bg-red-500 rounded-full transition-[height] duration-75"
                    style={{ height: `${h}px` }}
                  />
                ))}
              </div>
              <div className="text-5xl font-mono font-bold tabular-nums" data-testid="voice-countdown">
                {String(Math.floor(secondsLeft / 60)).padStart(1, "0")}:
                {String(secondsLeft % 60).padStart(2, "0")}
              </div>
              <div className="min-h-[60px] w-full px-3 py-2 text-sm text-zinc-200 bg-zinc-900/60 rounded-lg border border-zinc-800 text-start leading-relaxed">
                {transcript}
                <span className="text-zinc-500"> {interim}</span>
              </div>
              <button
                type="button"
                onClick={stopAndSend}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-zinc-900 font-semibold hover:bg-zinc-200"
                data-testid="voice-stop"
              >
                <Square className="h-4 w-4" />
                إيقاف وإرسال
              </button>
            </div>
          )}

          {step === "sending" && (
            <div className="flex flex-col items-center gap-5 my-auto">
              <Loader2 className="h-12 w-12 animate-spin text-red-500" />
              <h3 className="text-lg font-semibold">الذكاء الاصطناعي يقرأ رسالتك…</h3>
              <p className="text-sm text-zinc-400 max-w-xs leading-relaxed">
                نحوّل كلامك إلى طلب منظّم. هذا يستغرق ثوانٍ قليلة.
              </p>
              {transcript ? (
                <div className="text-xs text-zinc-500 max-w-sm text-start line-clamp-3">
                  «{transcript}»
                </div>
              ) : null}
            </div>
          )}

          {step === "confirm" && extraction && (
            <div className="flex flex-col gap-4 text-start">
              <h3 className="text-xl font-bold text-center">هل هذا صحيح؟</h3>
              <p className="text-sm text-zinc-400 text-center">
                راجع المعلومات قبل الإرسال. يمكنك التعديل إذا أردت.
              </p>

              {extraction.summary ? (
                <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1">
                    الملخّص
                  </div>
                  <div className="text-sm leading-relaxed">{extraction.summary}</div>
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <Card label="الموقع">
                  <div>
                    {extraction.governorate
                      ? GOV_LABEL_AR[extraction.governorate] ?? extraction.governorate
                      : "غير محدّد"}
                  </div>
                  {extraction.neighborhood ? (
                    <div className="text-zinc-400 text-xs mt-0.5">
                      {extraction.neighborhood}
                    </div>
                  ) : null}
                </Card>
                <Card label="درجة الخطورة">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold ${
                      extraction.urgencyLevel === "critical"
                        ? "bg-red-500/20 text-red-300"
                        : extraction.urgencyLevel === "high"
                          ? "bg-orange-500/20 text-orange-300"
                          : extraction.urgencyLevel === "medium"
                            ? "bg-yellow-500/20 text-yellow-200"
                            : "bg-zinc-700 text-zinc-200"
                    }`}
                  >
                    {URGENCY_LABEL_AR[extraction.urgencyLevel] ?? extraction.urgencyLevel}
                  </span>
                </Card>
                <Card label="حجم العائلة">
                  <div>
                    {Math.max(
                      1,
                      (extraction.familyAdults || 0) +
                        (extraction.familyChildren || 0) +
                        (extraction.familyElderly || 0),
                    )}{" "}
                    أشخاص
                  </div>
                  <div className="text-zinc-400 text-xs mt-0.5">
                    أطفال: {extraction.familyChildren} · كبار سن:{" "}
                    {extraction.familyElderly}
                  </div>
                </Card>
                <Card label="الاحتياجات">
                  {extraction.needTypes.length ? (
                    <div className="flex flex-wrap gap-1">
                      {extraction.needTypes.map((n) => (
                        <span
                          key={n}
                          className="inline-flex items-center px-2 py-0.5 rounded-full bg-zinc-800 text-xs"
                        >
                          {NEED_LABEL_AR[n] ?? n}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-zinc-500 text-xs">غير محدّد</span>
                  )}
                </Card>
              </div>

              {extraction.hasMedicalEmergency || extraction.hasInjured ? (
                <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/40 p-3 text-sm">
                  <AlertTriangle className="h-4 w-4 text-red-400 mt-0.5" />
                  <div>
                    {extraction.hasInjured ? "تمّ ذكر إصابة. " : ""}
                    {extraction.hasMedicalEmergency ? "حالة طبية طارئة." : ""}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col sm:flex-row gap-2 mt-2">
                <button
                  type="button"
                  onClick={handleConfirmSend}
                  disabled={submitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-60"
                  data-testid="voice-confirm-send"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  تأكيد وإرسال
                </button>
                <button
                  type="button"
                  onClick={handleEdit}
                  disabled={submitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium"
                  data-testid="voice-edit"
                >
                  تعديل
                </button>
              </div>
            </div>
          )}

          {step === "done" && submitResult && (
            <div className="flex flex-col items-center gap-5 my-auto">
              <div className="w-16 h-16 rounded-full bg-emerald-500/15 border-2 border-emerald-500/40 flex items-center justify-center">
                <Check className="h-8 w-8 text-emerald-400" />
              </div>
              <h3 className="text-xl font-bold">تم إرسال طلبك</h3>
              <p className="text-sm text-zinc-400">
                احفظ رمز التتبع. ستحتاجه لمتابعة طلبك.
              </p>
              <div className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-5">
                <div className="text-xs uppercase tracking-wider text-zinc-500 mb-2">
                  رمز التتبع
                </div>
                <div
                  className="text-4xl sm:text-5xl font-mono font-bold tracking-wider text-white"
                  data-testid="voice-tracking-code"
                >
                  {submitResult.trackingCode}
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="mt-4 inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-white"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? "تم النسخ" : "نسخ الرمز"}
                </button>
              </div>
              <Link
                href={submitResult.trackUrl}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold"
                onClick={closeAll}
                data-testid="voice-go-to-track"
              >
                اذهب إلى صفحة التتبع
                <ArrowRight className="h-4 w-4 rotate-180" />
              </Link>
            </div>
          )}

          {step === "error" && (
            <div className="flex flex-col items-center gap-4 my-auto">
              <div className="w-14 h-14 rounded-full bg-red-500/15 border border-red-500/40 flex items-center justify-center">
                <MicOff className="h-7 w-7 text-red-400" />
              </div>
              <h3 className="text-lg font-semibold">حدثت مشكلة</h3>
              <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">{errorMsg}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep("idle");
                    setErrorMsg("");
                  }}
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm"
                >
                  حاول مجددًا
                </button>
                <Link
                  href="/request-aid"
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
                  onClick={closeAll}
                >
                  طلب مكتوب
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Card({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
      <div className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1">
        {label}
      </div>
      <div className="text-sm">{children}</div>
    </div>
  );
}
