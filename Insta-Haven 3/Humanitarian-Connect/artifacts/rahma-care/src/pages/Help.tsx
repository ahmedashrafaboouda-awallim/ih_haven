import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import { CinematicHero } from "@/components/ui/cinematic-hero";
import { useLanguage } from "@/lib/i18n";
import {
  Stethoscope,
  Sandwich,
  Droplet,
  Home as HomeIcon,
  Volume2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  Send,
  Copy,
  HeartHandshake,
  LifeBuoy,
  HelpCircle,
  KeyRound,
  Search,
  ShieldCheck,
  Users,
  FilePlus2,
} from "lucide-react";

type NeedKey = "medical" | "food" | "water" | "shelter";

/* ──────────────────────────────────────────────────────────────────────────
   COPY for the tap-a-picture EMERGENCY INTAKE.
   Preserved verbatim from the original Help page. Do NOT change wording, keys,
   or behavior — this is a genuinely valuable low-literacy / trauma surface.
   ────────────────────────────────────────────────────────────────────────── */
const COPY = {
  ar: {
    title: "اضغطي على الصورة. لا حاجة للقراءة.",
    subtitle: "اختاري ما تحتاجينه. سنرسل إشارة مساعدة فوراً.",
    listen: "اسمعي",
    needs: {
      medical: { word: "دواء", phrase: "أحتاج دواء أو إسعاف." },
      food: { word: "طعام", phrase: "أحتاج طعاماً." },
      water: { word: "ماء", phrase: "أحتاج ماء." },
      shelter: { word: "مأوى", phrase: "أحتاج مأوى." },
    },
    confirmTitle: "هل هذا صحيح؟",
    confirmYes: "نعم، أرسلي",
    confirmNo: "لا، اختاري شيئاً آخر",
    sending: "جارٍ الإرسال…",
    sentTitle: "تمّ الحفظ على هذا الجهاز.",
    yourCode: "رقمكِ",
    sentBody:
      "هذا الرقم محفوظ على هاتفكِ فقط — ليس على خوادمنا بعد. أعطيه أو أريه لأيّ متطوّع أو جار يصل إليكِ، وسيفتح حالتكِ في النظام باسمكِ. هذا التصميم مقصود: لا نطلب اسماً ولا رقم هاتف، ولا نُرسل بياناتكِ بدون يدٍ بشريّة موثوقة.",
    copy: "نسخ",
    copied: "تمّ النسخ",
    again: "طلب جديد",
    listenCode: "اسمعي الرقم",
    voiceOff: "صوت مغلق",
    voiceOn: "صوت مفتوح",
    helperAlt: "صورة توضيحية",
    promiseLine:
      "هذه الصفحة لا تطلب اسماً ولا رقم هاتف. الكرامة أوّلاً.",
  },
  en: {
    title: "Tap the picture. No reading needed.",
    subtitle: "Pick what you need. We will send a help signal right away.",
    listen: "Listen",
    needs: {
      medical: { word: "Medicine", phrase: "I need medicine or first aid." },
      food: { word: "Food", phrase: "I need food." },
      water: { word: "Water", phrase: "I need water." },
      shelter: { word: "Shelter", phrase: "I need shelter." },
    },
    confirmTitle: "Is this right?",
    confirmYes: "Yes, send",
    confirmNo: "No, pick something else",
    sending: "Sending…",
    sentTitle: "Saved on this phone.",
    yourCode: "Your code",
    sentBody:
      "This code lives on your phone only — it is not sent to our servers yet. Show it or read it to any volunteer or neighbor who reaches you, and they will open your case in the system on your behalf. This is intentional: we ask for no name and no phone, and we never push your data without a trusted human in the loop.",
    copy: "Copy",
    copied: "Copied",
    again: "New request",
    listenCode: "Hear the code",
    voiceOff: "Voice off",
    voiceOn: "Voice on",
    helperAlt: "Illustration",
    promiseLine: "This page asks for no name and no phone number. Dignity first.",
  },
} as const;

const ICONS: Record<NeedKey, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  medical: Stethoscope,
  food: Sandwich,
  water: Droplet,
  shelter: HomeIcon,
};

const TONES: Record<NeedKey, string> = {
  medical: "from-rose-500 to-rose-600 text-white",
  food: "from-amber-500 to-amber-600 text-white",
  water: "from-sky-500 to-sky-600 text-white",
  shelter: "from-emerald-600 to-emerald-700 text-white",
};

function genTicket(): string {
  const t = Date.now().toString(36).toUpperCase().slice(-4);
  const r = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
  return `RC-${t}-${r}`;
}

function readableTicket(t: string): string {
  return t.replace(/-/g, " — ").split("").join(" ");
}

/* ──────────────────────────────────────────────────────────────────────────
   UrgentNeedPicker
   The ENTIRE original tap-a-picture emergency intake, moved verbatim into a
   self-contained section component. State, TTS (speak), vibrate, tracked
   timers, genTicket, on-device localStorage code, the choose → confirm →
   sending → sent flow, the voice toggle, and every COPY string are unchanged.
   Only the outer page chrome (Navbar/Footer/<main>) was lifted out so this can
   live inside the new Help hub as a labeled section.
   ────────────────────────────────────────────────────────────────────────── */
function UrgentNeedPicker() {
  const { language, isRtl } = useLanguage();
  const t = COPY[language === "ar" ? "ar" : "en"];
  const Arrow = isRtl ? ArrowLeft : ArrowRight;
  const lang = language === "ar" ? "ar-SA" : "en-US";

  const [step, setStep] = useState<"choose" | "confirm" | "sending" | "sent">("choose");
  const [need, setNeed] = useState<NeedKey | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const [copiedFlash, setCopiedFlash] = useState(false);
  const lastSpoken = useRef<string>("");
  const mountedRef = useRef(true);
  const timersRef = useRef<Set<number>>(new Set());

  const setTrackedTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!voiceOn) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        if (text === lastSpoken.current) return;
        lastSpoken.current = text;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        u.rate = 0.95;
        u.pitch = 1;
        u.volume = 1;
        window.speechSynthesis.speak(u);
      } catch {
        /* ignore */
      }
    },
    [voiceOn, lang],
  );

  // Speak the prompt once on each step entry — but only after the user has
  // engaged the picker (not on first page load, where this is one section
  // among many). lastSpoken gating keeps it from re-announcing.
  const hasEngaged = useRef(false);
  useEffect(() => {
    if (!hasEngaged.current) return;
    if (step === "choose") {
      lastSpoken.current = "";
      speak(t.subtitle);
    } else if (step === "confirm" && need) {
      lastSpoken.current = "";
      speak(`${t.confirmTitle} ${t.needs[need].phrase}`);
    } else if (step === "sent" && ticket) {
      lastSpoken.current = "";
      speak(`${t.sentTitle} ${t.yourCode}: ${readableTicket(ticket)}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, need, ticket]);

  // Stop speech and clear pending timers when leaving page
  useEffect(() => {
    return () => {
      mountedRef.current = false;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current.clear();
    };
  }, []);

  const vibrate = useCallback((pattern: number | number[]) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        (navigator as Navigator & { vibrate: (p: number | number[]) => boolean }).vibrate(pattern);
      } catch {
        /* ignore */
      }
    }
  }, []);

  const onPickNeed = (k: NeedKey) => {
    hasEngaged.current = true;
    setNeed(k);
    speak(t.needs[k].phrase);
    vibrate(15);
    // Move to confirm after brief delay so the readout is heard first
    setTrackedTimeout(() => setStep("confirm"), 350);
  };

  const onConfirm = useCallback(async () => {
    if (!need) return;
    setStep("sending");
    vibrate([20, 60, 20]);
    const id = genTicket();
    // Persist locally so the user can find it again on the same device
    try {
      const prior = JSON.parse(localStorage.getItem("rahma_help_tickets") || "[]");
      prior.push({ id, need, ts: Date.now(), lang });
      localStorage.setItem("rahma_help_tickets", JSON.stringify(prior.slice(-20)));
    } catch {
      /* ignore */
    }
    // Brief artificial delay so the user perceives action; works fully offline
    await new Promise<void>((r) => {
      setTrackedTimeout(() => r(), 650);
    });
    if (!mountedRef.current) return;
    setTicket(id);
    setStep("sent");
    vibrate([30, 40, 30, 40, 80]);
  }, [need, lang, vibrate, setTrackedTimeout]);

  const reset = () => {
    hasEngaged.current = true;
    setNeed(null);
    setTicket(null);
    setStep("choose");
    lastSpoken.current = "";
  };

  const copyTicket = async () => {
    if (!ticket) return;
    try {
      await navigator.clipboard.writeText(ticket);
      setCopiedFlash(true);
      setTrackedTimeout(() => setCopiedFlash(false), 1400);
      vibrate(15);
    } catch {
      /* ignore */
    }
  };

  const needCards = useMemo(
    () => (Object.keys(t.needs) as NeedKey[]).map((k) => ({
      key: k,
      Icon: ICONS[k],
      tone: TONES[k],
      word: t.needs[k].word,
      phrase: t.needs[k].phrase,
    })),
    [t],
  );

  return (
    <div>
      {/* Voice toggle, always visible */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setVoiceOn((v) => !v)}
          aria-pressed={voiceOn}
          className={`inline-flex items-center gap-2 min-h-12 rounded-full px-5 text-base font-semibold border transition-colors ${
            voiceOn
              ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
              : "bg-muted border-border text-muted-foreground"
          }`}
          data-testid="help-voice-toggle"
        >
          <Volume2 className="h-5 w-5" aria-hidden="true" />
          {voiceOn ? t.voiceOn : t.voiceOff}
        </button>
      </div>

      {step === "choose" && (
        <div className="pt-6">
          <h3
            className={`font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance leading-[1.1] ${isRtl ? "text-right" : ""}`}
          >
            {t.title}
          </h3>
          <p
            className={`mt-4 text-lg sm:text-xl text-muted-foreground leading-relaxed text-pretty ${isRtl ? "text-right" : ""}`}
          >
            {t.subtitle}
          </p>

          <ul
            className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-5"
            role="list"
          >
            {needCards.map(({ key, Icon, tone, word, phrase }) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => onPickNeed(key)}
                  onPointerEnter={() => speak(phrase)}
                  onFocus={() => speak(phrase)}
                  aria-label={phrase}
                  data-testid={`help-need-${key}`}
                  className={`group relative w-full min-h-[200px] sm:min-h-[240px] rounded-3xl bg-gradient-to-br ${tone} shadow-xl ring-1 ring-black/10 p-7 text-start flex flex-col justify-between overflow-hidden transition-transform duration-200 hover:-translate-y-1 active:scale-[0.98] focus-visible:-translate-y-1`}
                >
                  <span aria-hidden="true" className="absolute -top-10 -end-10 h-48 w-48 rounded-full bg-white/15 blur-2xl" />
                  <span aria-hidden="true" className="relative inline-flex h-20 w-20 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30 backdrop-blur">
                    <Icon className="h-10 w-10" aria-hidden={true} />
                  </span>
                  <div className={`relative ${isRtl ? "text-right" : ""}`}>
                    <div className="font-display text-4xl sm:text-5xl font-bold tracking-tight drop-shadow-sm">
                      {word}
                    </div>
                    <div className="mt-3 inline-flex items-center gap-2 text-base sm:text-lg font-medium opacity-90">
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      {t.listen}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <p
            className={`mt-10 inline-flex items-start gap-2 text-sm text-muted-foreground ${isRtl ? "text-right" : ""}`}
          >
            <HeartHandshake className="h-4 w-4 mt-0.5 shrink-0 text-primary" aria-hidden="true" />
            {t.promiseLine}
          </p>
        </div>
      )}

      {step === "confirm" && need && (
        <div className="pt-6 mx-auto max-w-3xl" aria-labelledby="confirm-h">
          <h3
            id="confirm-h"
            className={`font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance ${isRtl ? "text-right" : ""}`}
          >
            {t.confirmTitle}
          </h3>

          <div className={`mt-8 rounded-3xl bg-gradient-to-br ${TONES[need]} p-10 sm:p-14 shadow-xl ring-1 ring-black/10 text-center`}>
            {(() => {
              const Icon = ICONS[need];
              return (
                <span aria-hidden="true" className="inline-flex h-28 w-28 items-center justify-center rounded-3xl bg-white/15 ring-1 ring-white/30 backdrop-blur">
                  <Icon className="h-14 w-14" aria-hidden={true} />
                </span>
              );
            })()}
            <div className="mt-6 font-display text-5xl sm:text-6xl font-bold tracking-tight">
              {t.needs[need].word}
            </div>
            <div className="mt-3 text-xl sm:text-2xl opacity-90">
              {t.needs[need].phrase}
            </div>
          </div>

          <div className={`mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4 ${isRtl ? "sm:grid-flow-col-dense" : ""}`}>
            <button
              type="button"
              onClick={onConfirm}
              data-testid="help-confirm-yes"
              className="min-h-20 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-2xl font-bold tracking-tight inline-flex items-center justify-center gap-3 shadow-lg active:scale-[0.98] transition-transform focus-visible:ring-4 focus-visible:ring-emerald-300"
            >
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              {t.confirmYes}
            </button>
            <button
              type="button"
              onClick={reset}
              data-testid="help-confirm-no"
              className="min-h-20 rounded-2xl bg-card border-2 border-border text-foreground text-xl font-semibold inline-flex items-center justify-center gap-3 hover:bg-muted active:scale-[0.98] transition-transform focus-visible:ring-4 focus-visible:ring-primary/40"
            >
              <RotateCcw className="h-6 w-6" aria-hidden="true" />
              {t.confirmNo}
            </button>
          </div>
        </div>
      )}

      {step === "sending" && (
        <div className="pt-16 pb-8 mx-auto max-w-3xl text-center" aria-live="polite">
          <Send className="mx-auto h-16 w-16 text-primary animate-pulse" aria-hidden="true" />
          <p className="mt-6 font-display text-3xl sm:text-4xl font-bold tracking-tight">
            {t.sending}
          </p>
        </div>
      )}

      {step === "sent" && ticket && (
        <div className="pt-6 mx-auto max-w-3xl" aria-labelledby="sent-h">
          <div className="rounded-3xl border-2 border-emerald-500/40 bg-emerald-500/5 p-7 sm:p-10 text-center">
            <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <h3
              id="sent-h"
              className="mt-5 font-display text-3xl sm:text-5xl font-bold tracking-tight text-balance"
            >
              {t.sentTitle}
            </h3>

            <div className="mt-10">
              <div className="text-xs sm:text-sm uppercase tracking-[0.22em] text-muted-foreground font-semibold">
                {t.yourCode}
              </div>
              <div
                className="mt-3 inline-block rounded-2xl bg-card border-2 border-emerald-500/40 px-6 sm:px-10 py-5 sm:py-7 font-mono font-bold text-3xl sm:text-5xl tracking-[0.18em] select-all"
                data-testid="help-ticket"
                aria-label={ticket.split("").join(" ")}
              >
                {ticket}
              </div>
            </div>

            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={copyTicket}
                className="min-h-14 rounded-full bg-foreground text-background px-6 text-base font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-transform"
                data-testid="help-copy"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                {copiedFlash ? t.copied : t.copy}
              </button>
              <button
                type="button"
                onClick={() => speak(`${t.yourCode}: ${readableTicket(ticket)}`)}
                className="min-h-14 rounded-full bg-card border-2 border-border px-6 text-base font-semibold inline-flex items-center gap-2 hover:bg-muted active:scale-[0.98] transition-transform"
                data-testid="help-listen-code"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                {t.listenCode}
              </button>
            </div>

            <p className="mt-8 text-base text-muted-foreground leading-relaxed text-pretty max-w-xl mx-auto">
              {t.sentBody}
            </p>
          </div>

          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-2 min-h-14 rounded-full bg-primary text-primary-foreground px-7 text-base font-semibold active:scale-[0.98] transition-transform"
              data-testid="help-again"
            >
              {t.again}
              <Arrow className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   HELP HUB COPY — authored for BOTH languages (Arabic primary, English peer).
   Every fact below is verified against the real platform behavior:
     • /request-aid asks for no name or phone; a HUMAN team reviews & forwards
       cases MANUALLY (RequestAid.tsx). Nothing is auto-submitted.
     • Tracking codes look like RC-… / CASE-… (TrackCase: RC-YYYY-XXXXX).
     • /howeity = sovereign identity; /my-file shows your anchored cases and
       lets you grant/withdraw referral consent (MyFile.tsx).
     • /track follows a case by its code.
     • /ledger is the signed public ledger; /trust holds the full promises.
   No live phone line or chat is claimed — escalation is the honest "a human
   reviews every request" path.
   ────────────────────────────────────────────────────────────────────────── */
type HubCopy = {
  eyebrow: string;
  h1: string;
  intro: string;
  urgentBtn: string;
  faqHeading: string;
  faqHint: string;
  quickHeading: string;
  faqs: { q: string; a: React.ReactNode }[];
  quick: { to: string; icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>; label: string; desc: string }[];
  urgentEyebrow: string;
  urgentTitle: string;
  urgentLead: string;
};

export default function Help() {
  const { language, isRtl } = useLanguage();
  const ar = language === "ar";
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  // Shared link style for inline answer links and quick cards.
  const inlineLink =
    "font-semibold text-primary underline underline-offset-4 decoration-primary/40 hover:decoration-primary rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50";

  const C: HubCopy = ar
    ? {
        eyebrow: "مركز المساعدة",
        h1: "كيف نساعدكِ؟",
        intro:
          "إجابات قصيرة وواضحة عن كيفية عمل المنصّة. لا حاجة للتسجيل. لو كان الأمر طارئاً الآن، انتقلي مباشرةً إلى «أحتاج مساعدة عاجلة» في الأسفل.",
        urgentBtn: "أحتاج مساعدة عاجلة الآن",
        faqHeading: "أسئلة شائعة",
        faqHint: "اضغطي على أي سؤال لقراءة الإجابة.",
        quickHeading: "روابط سريعة",
        urgentEyebrow: "طوارئ",
        urgentTitle: "أحتاج مساعدة عاجلة الآن",
        urgentLead:
          "اضغطي على الصورة التي تعبّر عن حاجتكِ. لا حاجة للقراءة أو الكتابة، ولا نطلب اسماً ولا رقم هاتف.",
        faqs: [
          {
            q: "كيف أطلب مساعدة؟",
            a: (
              <>
                افتحي{" "}
                <Link href="/request-aid" className={inlineLink} data-testid="help-faq-link-request">
                  صفحة طلب المساعدة
                </Link>{" "}
                واملئي حاجتكِ بكلمات بسيطة (نموذج موجّه يطلب اسماً ورقمَ هاتف ليتمكّن الفريق
                من متابعتكِ، ولا يُحوَّل طلبكِ لأي شريك إلا بموافقتكِ). أو — لو لم تستطيعي
                القراءة أو الكتابة — استخدمي قسم{" "}
                <span className="font-semibold">«أحتاج مساعدة عاجلة الآن»</span> في أسفل هذه الصفحة:
                يكفي أن تضغطي على صورة، ولا يطلب اسماً ولا رقم هاتف. الكرامة أوّلاً.
              </>
            ),
          },
          {
            q: "فقدتُ رقم التتبّع. ماذا أفعل؟",
            a: (
              <>
                رقم التتبّع يبدو هكذا: <span className="font-mono font-semibold">RC-…</span> أو{" "}
                <span className="font-mono font-semibold">CASE-…</span>. إن كنتِ قد ربطتِ حالتكِ
                بهويّتكِ السياديّة عبر{" "}
                <Link href="/howeity" className={inlineLink} data-testid="help-faq-link-howeity">
                  صفحة الهويّة
                </Link>
                ، يمكنكِ استعادتها ورؤية جميع حالاتكِ في{" "}
                <Link href="/my-file" className={inlineLink} data-testid="help-faq-link-myfile">
                  ملفّي
                </Link>
                . وإلّا، فإنّ الرقم وحده هو وسيلة الوصول إلى حالتكِ — احفظيه في مكان آمن، فلا يمكننا
                استرجاعه إن فُقد.
              </>
            ),
          },
          {
            q: "كيف أتابع حالتي؟",
            a: (
              <>
                افتحي{" "}
                <Link href="/track" className={inlineLink} data-testid="help-faq-link-track">
                  صفحة التتبّع
                </Link>{" "}
                وأدخلي رقمكِ. سترين أين وصلت حالتكِ خطوةً بخطوة.
              </>
            ),
          },
          {
            q: "هل هذا آمن؟ مَن يرى بياناتي؟",
            a: (
              <>
                يراجع طلبَكِ <span className="font-semibold">فريقٌ بشريّ</span>، ويُحوَّل إلى الشركاء{" "}
                <span className="font-semibold">يدويّاً</span> فقط — لا شيء يُرسَل تلقائياً، ولن ندّعي
                أبداً أنّ طلبكِ قُدِّم لجهةٍ قبل أن يحدث ذلك فعلاً. تُسجَّل الإجراءات المهمّة على{" "}
                <Link href="/ledger" className={inlineLink} data-testid="help-faq-link-ledger">
                  سجلّ علنيّ موقَّع
                </Link>
                . وإن كانت لديكِ هويّة سياديّة، يمكنكِ في{" "}
                <Link href="/my-file" className={inlineLink} data-testid="help-faq-link-myfile2">
                  ملفّي
                </Link>{" "}
                رؤية كلّ من اطّلع على ملفّكِ، ومنح موافقة الإحالة أو سحبها. لكلّ وعودنا، طالعي{" "}
                <Link href="/trust" className={inlineLink} data-testid="help-faq-link-trust">
                  صفحة الثقة
                </Link>
                .
              </>
            ),
          },
          {
            q: "أريد التحدّث إلى إنسان.",
            a: (
              <>
                كلّ طلب يُراجعه متطوّع أو شريك بشريّ — لا قرارات آليّة ولا رفض تلقائيّ، ولكلّ قرار سببٌ
                مكتوب. لا يوجد لدينا خطّ هاتف أو محادثة مباشرة؛ تواصلكِ يبدأ من تقديم الطلب، ويتابعه
                إنسانٌ من فريقنا. تابعي حالتكِ عبر{" "}
                <Link href="/track" className={inlineLink} data-testid="help-faq-link-track2">
                  صفحة التتبّع
                </Link>{" "}
                لترَي ردودهم.
              </>
            ),
          },
        ],
        quick: [
          { to: "/request-aid", icon: FilePlus2, label: "طلب مساعدة", desc: "نموذج موجّه" },
          { to: "/track", icon: Search, label: "تتبّع حالتي", desc: "أدخلي رقمكِ" },
          { to: "/my-file", icon: KeyRound, label: "ملفّي", desc: "حالاتكِ وموافقاتكِ" },
          { to: "/trust", icon: ShieldCheck, label: "وعود الثقة", desc: "كيف نحمي بياناتكِ" },
        ],
      }
    : {
        eyebrow: "Help center",
        h1: "How can we help?",
        intro:
          "Short, clear answers about how the platform works. No sign-up needed. If this is urgent right now, jump straight to “I need urgent help” below.",
        urgentBtn: "I need urgent help now",
        faqHeading: "Common questions",
        faqHint: "Tap any question to read the answer.",
        quickHeading: "Quick links",
        urgentEyebrow: "Emergency",
        urgentTitle: "I need urgent help now",
        urgentLead:
          "Tap the picture that matches what you need. No reading or writing required, and we ask for no name and no phone number.",
        faqs: [
          {
            q: "How do I request aid?",
            a: (
              <>
                Open the{" "}
                <Link href="/request-aid" className={inlineLink} data-testid="help-faq-link-request">
                  request-aid page
                </Link>{" "}
                and describe your need in plain words (a guided form that asks for a name and phone
                so the team can follow up; your request is only referred to a partner with your
                consent). Or &mdash; if you cannot read or write &mdash; use the{" "}
                <span className="font-semibold">&ldquo;I need urgent help now&rdquo;</span> section at
                the bottom of this page: just tap a picture, with no name and no phone. Dignity first.
              </>
            ),
          },
          {
            q: "I lost my tracking code.",
            a: (
              <>
                Tracking codes look like <span className="font-mono font-semibold">RC-&hellip;</span>{" "}
                or <span className="font-mono font-semibold">CASE-&hellip;</span>. If you anchored your
                case to your sovereign identity on the{" "}
                <Link href="/howeity" className={inlineLink} data-testid="help-faq-link-howeity">
                  identity page
                </Link>
                , you can recover it and see all of your cases in{" "}
                <Link href="/my-file" className={inlineLink} data-testid="help-faq-link-myfile">
                  My file
                </Link>
                . Otherwise the code is the only handle to your case &mdash; keep it somewhere safe, as
                we cannot retrieve it for you if it is lost.
              </>
            ),
          },
          {
            q: "How do I follow my case?",
            a: (
              <>
                Open the{" "}
                <Link href="/track" className={inlineLink} data-testid="help-faq-link-track">
                  track page
                </Link>{" "}
                and enter your code. You will see where your case stands, step by step.
              </>
            ),
          },
          {
            q: "Is this safe? Who sees my data?",
            a: (
              <>
                Your request is reviewed by a <span className="font-semibold">human team</span> and
                forwarded to partners <span className="font-semibold">manually</span> &mdash; nothing is
                submitted automatically, and we never claim your request was filed with anyone before it
                actually happens. Key actions are recorded on a{" "}
                <Link href="/ledger" className={inlineLink} data-testid="help-faq-link-ledger">
                  signed public ledger
                </Link>
                . If you hold a sovereign identity, in{" "}
                <Link href="/my-file" className={inlineLink} data-testid="help-faq-link-myfile2">
                  My file
                </Link>{" "}
                you can see every signed access to your file and grant or withdraw referral consent. For
                the full promises, read the{" "}
                <Link href="/trust" className={inlineLink} data-testid="help-faq-link-trust">
                  trust page
                </Link>
                .
              </>
            ),
          },
          {
            q: "I want to talk to a human.",
            a: (
              <>
                Every request is reviewed by a volunteer or partner &mdash; no automatic decisions, no
                automatic rejections, and every decision has a written reason. We do not run a phone line
                or live chat; contact begins when you submit a request, and a person from our team follows
                it. Watch their replies on the{" "}
                <Link href="/track" className={inlineLink} data-testid="help-faq-link-track2">
                  track page
                </Link>
                .
              </>
            ),
          },
        ],
        quick: [
          { to: "/request-aid", icon: FilePlus2, label: "Request aid", desc: "Guided aid request" },
          { to: "/track", icon: Search, label: "Track my case", desc: "Enter your code" },
          { to: "/my-file", icon: KeyRound, label: "My file", desc: "Cases & consent" },
          { to: "/trust", icon: ShieldCheck, label: "Trust promises", desc: "How we protect data" },
        ],
      };

  const align = "text-start";

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="flex-1">
        {/* ── Hero: leads with answers, not the intake form ──────────────── */}
        <CinematicHero
          testId="help-hero"
          eyebrow={C.eyebrow}
          eyebrowIcon={LifeBuoy}
          title={C.h1}
          subtitle={C.intro}
        >
          {/* In-page jump to the preserved emergency intake */}
          <a
            href="#urgent-help"
            className="inline-flex items-center gap-2 min-h-12 rounded-full bg-rose-600 hover:bg-rose-500 text-white px-6 text-base font-semibold shadow-lg active:scale-[0.98] transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-300"
            data-testid="help-jump-urgent"
          >
            <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            {C.urgentBtn}
            <Arrow className="h-4 w-4" aria-hidden="true" />
          </a>
        </CinematicHero>

        {/* ── Answers first: FAQ accordion ───────────────────────────────── */}
        <section className="mx-auto max-w-3xl px-5 sm:px-8 pt-12 pb-4" aria-labelledby="help-faq-h">
          <h2
            id="help-faq-h"
            className={`flex items-center gap-2 text-display-3 text-balance ${align}`}
          >
            <HelpCircle className="h-6 w-6 text-primary" aria-hidden="true" />
            {C.faqHeading}
          </h2>
          <p className={`mt-2 text-sm text-muted-foreground ${align}`}>{C.faqHint}</p>

          <Accordion
            type="single"
            collapsible
            className="mt-6 rounded-2xl border border-card-border bg-card divide-y divide-border"
            data-testid="help-faq"
          >
            {C.faqs.map((item, i) => (
              <AccordionItem key={i} value={`faq-${i}`} className="border-b-0 px-5">
                <AccordionTrigger
                  className={`gap-3 py-5 text-base sm:text-lg font-semibold no-underline hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-sm ${align}`}
                  data-testid={`help-faq-trigger-${i}`}
                >
                  {item.q}
                </AccordionTrigger>
                <AccordionContent
                  className={`pb-5 text-base leading-relaxed text-muted-foreground text-pretty ${align}`}
                >
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>

        {/* ── Quick links ────────────────────────────────────────────────── */}
        <section className="mx-auto max-w-5xl px-5 sm:px-8 pt-10 pb-4" aria-labelledby="help-quick-h">
          <h2
            id="help-quick-h"
            className={`flex items-center gap-2 text-display-3 text-balance ${align}`}
          >
            <Users className="h-6 w-6 text-primary" aria-hidden="true" />
            {C.quickHeading}
          </h2>
          <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" role="list">
            {C.quick.map(({ to, icon: Icon, label, desc }) => (
              <li key={to}>
                <Link
                  href={to}
                  className="group flex h-full items-start gap-3 rounded-2xl border border-card-border bg-card p-5 hover-elevate transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  data-testid={`help-quick-${to.replace(/\//g, "")}`}
                >
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className={align}>
                    <span className="block font-semibold">{label}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{desc}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Urgent help: the PRESERVED tap-a-picture emergency intake ───── */}
        <section
          id="urgent-help"
          className="scroll-mt-20 mx-auto max-w-5xl px-5 sm:px-8 pt-14 pb-24"
          aria-labelledby="help-urgent-h"
        >
          <div className="rounded-3xl border-2 border-rose-500/30 bg-rose-500/[0.04] p-6 sm:p-10">
            <div className={`eyebrow-wide text-rose-700 dark:text-rose-300 ${align}`}>
              <HeartHandshake className="h-4 w-4" aria-hidden="true" />
              {C.urgentEyebrow}
            </div>
            <h2
              id="help-urgent-h"
              className={`mt-3 text-display-3 text-balance ${align}`}
            >
              {C.urgentTitle}
            </h2>
            <p className={`mt-3 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed text-pretty ${align} ${isRtl ? "ms-auto" : ""}`}>
              {C.urgentLead}
            </p>

            <div className="mt-8">
              <UrgentNeedPicker />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
