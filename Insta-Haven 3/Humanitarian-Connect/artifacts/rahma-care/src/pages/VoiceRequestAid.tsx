import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { useCreateCase } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Mic, MicOff, Loader2, Volume2, CheckCircle2, AlertCircle, Sparkles, ArrowLeft } from "lucide-react";

const GOVERNORATE_LABELS: Record<string, { ar: string; en: string }> = {
  "North Gaza": { ar: "شمال غزة", en: "North Gaza" },
  "Gaza City": { ar: "مدينة غزة", en: "Gaza City" },
  "Central Gaza": { ar: "وسط غزة", en: "Central Gaza" },
  "Khan Yunis": { ar: "خانيونس", en: "Khan Yunis" },
  "Rafah": { ar: "رفح", en: "Rafah" },
};

const NEED_LABELS_AR: Record<string, string> = {
  food: "طعام",
  water: "ماء",
  shelter: "مأوى",
  medical: "دواء",
  cash: "مساعدة مالية",
  hygiene: "نظافة",
  baby_supplies: "مستلزمات أطفال",
  disability_support: "دعم لذوي الإعاقة",
  other: "أخرى",
};

const URGENCY_LABELS_AR: Record<string, string> = {
  low: "منخفضة",
  medium: "متوسطة",
  high: "عاجلة",
  critical: "حرجة",
};

interface Extraction {
  fullName: string;
  phone: string;
  governorate: string;
  area: string;
  familySize: number;
  childrenCount: number;
  elderlyCount: number;
  disabilityCount: number;
  hasPregnancy: boolean;
  hasChronicIllness: boolean;
  urgencyLevel: string;
  needTypes: string[];
  description: string;
  spokenSummaryAr: string;
  missingFields: string[];
}

type Phase = "idle" | "recording" | "processing" | "review" | "submitting" | "submitted" | "error";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

// Browser SpeechRecognition is vendor-prefixed in some engines.
type SRResult = { isFinal: boolean; [k: number]: { transcript: string } };
type SR = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: ArrayLike<SRResult> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};
function getSpeechRecognitionCtor(): (new () => SR) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SR;
    webkitSpeechRecognition?: new () => SR;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function speak(text: string, lang: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.lang = lang;
  utt.rate = 0.95;
  utt.pitch = 1;
  synth.speak(utt);
}

export default function VoiceRequestAid() {
  const { t, language, isRtl } = useLanguage();
  const [, navigate] = useLocation();
  const [phase, setPhase] = useState<Phase>("idle");
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contactMethod, setContactMethod] = useState<"whatsapp" | "phone" | "email">("whatsapp");
  const [consent, setConsent] = useState(false);
  const [successCaseId, setSuccessCaseId] = useState<string | null>(null);
  const recognitionRef = useRef<SR | null>(null);
  const supported = !!getSpeechRecognitionCtor();
  const createCase = useCreateCase();

  useEffect(() => {
    return () => {
      try { recognitionRef.current?.stop(); } catch { /* noop */ }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const startRecording = () => {
    setError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(t("voice.unsupported"));
      return;
    }
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "ar-SA";
    // Web Speech results are cumulative across events; only process indices
    // from `resultIndex` onward to avoid re-appending finalized segments.
    let finalText = transcript ? transcript + " " : "";
    rec.onresult = (e) => {
      let interimChunk = "";
      const results = e.results;
      for (let i = e.resultIndex; i < results.length; i++) {
        const r = results[i]!;
        const piece = r[0]!.transcript;
        if (r.isFinal) {
          finalText += piece + " ";
        } else {
          interimChunk += piece;
        }
      }
      setTranscript(finalText.trim());
      setInterim(interimChunk);
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      setError(`${t("voice.mic_error")}: ${e.error}`);
      setPhase("idle");
    };
    rec.onend = () => {
      setInterim("");
      setPhase((p) => (p === "recording" ? "idle" : p));
    };
    recognitionRef.current = rec;
    try {
      rec.start();
      setPhase("recording");
    } catch (err) {
      setError(t("voice.mic_error"));
      setPhase("idle");
    }
  };

  const stopRecording = () => {
    try { recognitionRef.current?.stop(); } catch { /* noop */ }
    setPhase("idle");
  };

  const sendToAi = async () => {
    if (!transcript.trim()) {
      setError(t("voice.empty_transcript"));
      return;
    }
    setError(null);
    setPhase("processing");
    try {
      const r = await fetch(`${API_BASE}/cases/voice-extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: transcript.trim() }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.message || `HTTP ${r.status}`);
      }
      const data = await r.json();
      setExtraction(data.extraction as Extraction);
      setPhase("review");
      setTimeout(() => {
        speak(data.extraction.spokenSummaryAr, "ar-SA");
      }, 200);
    } catch (e) {
      setError((e as Error).message);
      setPhase("error");
    }
  };

  const replaySummary = () => {
    if (extraction?.spokenSummaryAr) speak(extraction.spokenSummaryAr, "ar-SA");
  };

  const submit = async () => {
    if (!extraction) return;
    setError(null);
    setPhase("submitting");
    try {
      const result = await createCase.mutateAsync({
        data: {
          fullName: extraction.fullName,
          phone: extraction.phone,
          contactMethod,
          governorate: extraction.governorate,
          area: extraction.area,
          familySize: extraction.familySize || 1,
          childrenCount: extraction.childrenCount || 0,
          elderlyCount: extraction.elderlyCount || 0,
          disabilityCount: extraction.disabilityCount || 0,
          hasPregnancy: extraction.hasPregnancy,
          hasChronicIllness: extraction.hasChronicIllness,
          urgencyLevel: extraction.urgencyLevel as "low" | "medium" | "high" | "critical",
          needTypes: extraction.needTypes,
          description: extraction.description,
          consentGiven: consent,
        },
      });
      setSuccessCaseId(result.caseId);
      setPhase("submitted");
      speak(t("voice.submitted_speak").replace("{caseId}", result.caseId), "ar-SA");
    } catch (e) {
      setError((e as Error).message);
      setPhase("error");
    }
  };

  const reset = () => {
    setTranscript("");
    setInterim("");
    setExtraction(null);
    setError(null);
    setSuccessCaseId(null);
    setConsent(false);
    setPhase("idle");
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  const govLabel = (v: string) => GOVERNORATE_LABELS[v]?.[language] ?? v ?? "—";
  const needLabel = (v: string) => (language === "ar" ? NEED_LABELS_AR[v] ?? v : v);
  const urgencyLabel = (v: string) => (language === "ar" ? URGENCY_LABELS_AR[v] ?? v : v);

  const missingRequired = extraction
    ? extraction.missingFields.filter((f) =>
        ["fullName", "phone", "governorate", "area", "description"].includes(f),
      )
    : [];
  const canSubmit = extraction && missingRequired.length === 0 && consent && !!extraction.fullName && !!extraction.phone && !!extraction.governorate && !!extraction.area && !!extraction.description;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="container mx-auto max-w-3xl px-4 py-8" dir={isRtl ? "rtl" : "ltr"}>
        <div className="mb-6 flex items-center justify-between gap-2">
          <div>
            <h1 className="text-display-2 text-balance">{t("voice.title")}</h1>
            <p className="mt-1 text-muted-foreground">{t("voice.subtitle")}</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            {t("voice.ai_label")}
          </span>
        </div>

        <div className="mb-4">
          <Link href="/request-aid" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} />
            {t("voice.use_form_instead")}
          </Link>
        </div>

        {!supported && (
          <div className="mb-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive" role="alert">
            <div className="flex items-center gap-2 font-medium"><AlertCircle className="h-4 w-4" />{t("voice.unsupported")}</div>
            <p className="mt-1">{t("voice.unsupported_hint")}</p>
          </div>
        )}

        {/* RECORD */}
        {phase !== "submitted" && (
          <div className="rounded-2xl border bg-card p-6 shadow-sm">
            <div className="flex flex-col items-center gap-4">
              <button
                type="button"
                disabled={!supported || phase === "processing" || phase === "submitting"}
                onClick={phase === "recording" ? stopRecording : startRecording}
                aria-label={phase === "recording" ? t("voice.stop") : t("voice.start")}
                data-testid="button-voice-record"
                className={`flex h-32 w-32 items-center justify-center rounded-full text-white shadow-lg transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
                  phase === "recording" ? "animate-pulse bg-destructive" : "bg-primary hover:opacity-90"
                }`}
              >
                {phase === "recording" ? <MicOff className="h-14 w-14" /> : <Mic className="h-14 w-14" />}
              </button>
              <div className="text-center text-lg font-medium">
                {phase === "recording" ? t("voice.recording_now") : phase === "processing" ? t("voice.processing") : t("voice.tap_to_record")}
              </div>
              <p className="max-w-md text-center text-sm text-muted-foreground">{t("voice.instructions")}</p>
            </div>

            <div className="mt-6">
              <label htmlFor="voice-transcript" className="mb-2 block text-sm font-medium">{t("voice.transcript_label")}</label>
              <Textarea
                id="voice-transcript"
                value={transcript + (interim ? (transcript ? " " : "") + interim : "")}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder={t("voice.transcript_placeholder")}
                rows={5}
                dir="rtl"
                disabled={phase === "recording" || phase === "processing"}
                data-testid="textarea-voice-transcript"
              />
              <p className="mt-1 text-xs text-muted-foreground">{t("voice.transcript_hint")}</p>
            </div>

            {error && (
              <div className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert" data-testid="text-voice-error">
                <AlertCircle className="me-1 inline h-4 w-4" />{error}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              {transcript && phase !== "recording" && (
                <Button variant="ghost" onClick={reset} type="button">{t("voice.start_over")}</Button>
              )}
              <Button
                onClick={sendToAi}
                disabled={!transcript.trim() || phase === "recording" || phase === "processing"}
                data-testid="button-voice-extract"
              >
                {phase === "processing" ? (<><Loader2 className="me-2 h-4 w-4 animate-spin" />{t("voice.processing")}</>) : (<><Sparkles className="me-2 h-4 w-4" />{t("voice.extract")}</>)}
              </Button>
            </div>
          </div>
        )}

        {/* REVIEW */}
        {extraction && phase !== "submitted" && (
          <div className="mt-6 rounded-2xl border bg-card p-6 shadow-sm" data-testid="card-voice-review">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">{t("voice.review_title")}</h2>
              <Button variant="outline" size="sm" onClick={replaySummary} type="button" data-testid="button-voice-replay">
                <Volume2 className="me-2 h-4 w-4" />{t("voice.replay")}
              </Button>
            </div>
            <div className="mb-4 rounded-lg bg-muted/50 p-4 text-sm" dir="rtl">
              <div className="mb-1 font-medium text-muted-foreground">{t("voice.summary_label")}</div>
              <div className="text-base leading-7" data-testid="text-voice-summary">{extraction.spokenSummaryAr || t("voice.no_summary")}</div>
            </div>

            {missingRequired.length > 0 && (
              <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200" role="alert">
                <div className="flex items-center gap-2 font-medium"><AlertCircle className="h-4 w-4" />{t("voice.missing_title")}</div>
                <ul className="mt-1 list-disc ps-5">
                  {missingRequired.map((f) => <li key={f}>{t(`voice.field.${f}`)}</li>)}
                </ul>
                <p className="mt-2">{t("voice.missing_hint")}</p>
              </div>
            )}

            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <Row label={t("voice.field.fullName")} value={extraction.fullName} testid="text-voice-field-fullName" />
              <Row label={t("voice.field.phone")} value={extraction.phone} dir="ltr" testid="text-voice-field-phone" />
              <Row label={t("voice.field.governorate")} value={govLabel(extraction.governorate)} testid="text-voice-field-governorate" />
              <Row label={t("voice.field.area")} value={extraction.area} testid="text-voice-field-area" />
              <Row label={t("voice.field.familySize")} value={String(extraction.familySize)} dir="ltr" testid="text-voice-field-familySize" />
              <Row label={t("voice.field.childrenCount")} value={String(extraction.childrenCount)} dir="ltr" testid="text-voice-field-childrenCount" />
              <Row label={t("voice.field.elderlyCount")} value={String(extraction.elderlyCount)} dir="ltr" testid="text-voice-field-elderlyCount" />
              <Row label={t("voice.field.disabilityCount")} value={String(extraction.disabilityCount)} dir="ltr" testid="text-voice-field-disabilityCount" />
              <Row label={t("voice.field.hasPregnancy")} value={extraction.hasPregnancy ? t("common.yes") : t("common.no")} />
              <Row label={t("voice.field.hasChronicIllness")} value={extraction.hasChronicIllness ? t("common.yes") : t("common.no")} />
              <Row label={t("voice.field.urgencyLevel")} value={urgencyLabel(extraction.urgencyLevel)} testid="text-voice-field-urgency" />
              <Row label={t("voice.field.needTypes")} value={extraction.needTypes.length ? extraction.needTypes.map(needLabel).join("، ") : "—"} testid="text-voice-field-needs" />
            </dl>

            <div className="mt-4">
              <label className="mb-1 block text-sm font-medium">{t("voice.field.description")}</label>
              <div className="rounded-md border bg-muted/30 p-3 text-sm" dir="rtl" data-testid="text-voice-field-description">
                {extraction.description || "—"}
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="voice-contact-method" className="mb-1 block text-sm font-medium">{t("voice.contactMethod")}</label>
              <select
                id="voice-contact-method"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={contactMethod}
                onChange={(e) => setContactMethod(e.target.value as "whatsapp" | "phone" | "email")}
                data-testid="select-voice-contact"
              >
                <option value="whatsapp">{t("request.contactMethod.whatsapp")}</option>
                <option value="phone">{t("request.contactMethod.phone")}</option>
                <option value="email">{t("request.contactMethod.email")}</option>
              </select>
            </div>

            <label htmlFor="voice-consent" className="mt-4 flex items-start gap-2 text-sm">
              <input
                id="voice-consent"
                type="checkbox"
                className="mt-1 h-4 w-4"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                data-testid="checkbox-voice-consent"
              />
              <span>{t("request.consent")}</span>
            </label>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => navigate("/request-aid")} data-testid="button-voice-edit-form">
                {t("voice.edit_in_form")}
              </Button>
              <Button onClick={submit} disabled={!canSubmit || phase === "submitting"} data-testid="button-voice-submit">
                {phase === "submitting" ? (<><Loader2 className="me-2 h-4 w-4 animate-spin" />{t("voice.submitting")}</>) : (<><CheckCircle2 className="me-2 h-4 w-4" />{t("voice.confirm_submit")}</>)}
              </Button>
            </div>
          </div>
        )}

        {/* SUBMITTED */}
        {phase === "submitted" && successCaseId && (
          <div className="mt-6 rounded-2xl border border-emerald-300 bg-emerald-50 p-6 text-center dark:border-emerald-900/60 dark:bg-emerald-950/40" data-testid="card-voice-success">
            <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-600" />
            <h2 className="text-2xl font-bold">{t("request.success.title")}</h2>
            <p className="mt-2 text-muted-foreground">{t("request.success.subtitle")}</p>
            <div className="mt-4 inline-block rounded-md border bg-background px-4 py-2 font-mono text-lg" data-testid="text-voice-case-id">{successCaseId}</div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <Button variant="outline" onClick={replaySuccess(successCaseId, t)} type="button">
                <Volume2 className="me-2 h-4 w-4" />{t("voice.replay_caseid")}
              </Button>
              <Button onClick={reset} type="button">{t("voice.new_request")}</Button>
              <Link href="/track">
                <Button variant="ghost" type="button">{t("nav.track")}</Button>
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Row({ label, value, dir, testid }: { label: string; value: string; dir?: string; testid?: string }) {
  return (
    <div className="rounded-md border bg-muted/30 p-3">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-sm" dir={dir} data-testid={testid}>{value || "—"}</div>
    </div>
  );
}

function replaySuccess(caseId: string, t: (k: string) => string) {
  return () => speak(t("voice.submitted_speak").replace("{caseId}", caseId), "ar-SA");
}
