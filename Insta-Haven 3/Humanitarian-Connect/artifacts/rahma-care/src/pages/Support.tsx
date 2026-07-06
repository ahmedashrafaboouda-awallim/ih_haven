import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { DataState } from "@/components/ui/data-state";
import { useLanguage } from "@/lib/i18n";
import {
  Heart,
  Package,
  GraduationCap,
  Home as HomeIcon,
  HeartPulse,
  ShieldCheck,
  Globe,
  Loader2,
  CheckCircle2,
  Check,
  ExternalLink,
  ArrowRight,
  Sparkles,
  Lock,
  Receipt,
  HandHeart,
  Moon,
  Building2,
  Info,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type DesignationId =
  | "general"
  | "food_parcel"
  | "student"
  | "medical"
  | "orphan"
  | "zakat"
  | "sadaqa"
  | "rebuild";
type Frequency = "one_time" | "monthly";

interface GiveOption {
  id: DesignationId;
  icon: React.ComponentType<{ className?: string }>;
  ar: string;
  en: string;
  descAr: string;
  descEn: string;
  unitUsd: number | null; // $ per parcel/student/orphan; null = open amount
  unitAr: string;
  unitEn: string;
  defaultFrequency: Frequency;
  presets: number[];
  // Optional inline note (e.g. zakat eligibility routing).
  noteAr?: string;
  noteEn?: string;
}

const OPTIONS: GiveOption[] = [
  {
    id: "general",
    icon: Heart,
    ar: "تبرّع عام",
    en: "General gift",
    descAr: "يذهب حيث الحاجة أمسّ — موزّعًا بشفافية كاملة.",
    descEn: "Goes where the need is greatest — fully tracked.",
    unitUsd: null,
    unitAr: "",
    unitEn: "",
    defaultFrequency: "one_time",
    presets: [25, 50, 100, 250],
  },
  {
    id: "food_parcel",
    icon: Package,
    ar: "طرد غذائي",
    en: "Food parcel",
    descAr: "سلّة غذائية تكفي عائلة أسبوعًا.",
    descEn: "A food basket that feeds a family for a week.",
    unitUsd: 25,
    unitAr: "طرد",
    unitEn: "parcel",
    defaultFrequency: "one_time",
    presets: [25, 75, 150, 375],
  },
  {
    id: "student",
    icon: GraduationCap,
    ar: "كفالة طالب",
    en: "Sponsor a student",
    descAr: "تعليم وكتب وأمان لطالب — شهريًا.",
    descEn: "Learning, books, and safety for a student — monthly.",
    unitUsd: 40,
    unitAr: "طالب",
    unitEn: "student",
    defaultFrequency: "monthly",
    presets: [40, 80, 120, 200],
  },
  {
    id: "orphan",
    icon: HandHeart,
    ar: "كفالة يتيم",
    en: "Sponsor an orphan",
    descAr: "كفالة شاملة ليتيم — طعام وتعليم ورعاية، شهريًا.",
    descEn: "Full care for an orphan — food, schooling, and support, monthly.",
    unitUsd: 60,
    unitAr: "يتيم",
    unitEn: "orphan",
    defaultFrequency: "monthly",
    presets: [60, 120, 180, 360],
  },
  {
    id: "medical",
    icon: HeartPulse,
    ar: "إغاثة طبية",
    en: "Medical relief",
    descAr: "أدوية وإخلاء طبي طارئ.",
    descEn: "Medicine and emergency medical evacuation.",
    unitUsd: null,
    unitAr: "",
    unitEn: "",
    defaultFrequency: "one_time",
    presets: [50, 100, 200, 500],
  },
  {
    id: "zakat",
    icon: Moon,
    ar: "زكاة",
    en: "Zakat",
    descAr: "أدِّ زكاتك بثقة — تُوجَّه بالكامل للحالات المستحقّة شرعًا.",
    descEn: "Fulfil your Zakat with confidence — routed entirely to eligible cases.",
    unitUsd: null,
    unitAr: "",
    unitEn: "",
    defaultFrequency: "one_time",
    presets: [50, 100, 250, 500],
    noteAr: "100% من زكاتك تذهب للحالات المستحقّة للزكاة فقط.",
    noteEn: "100% of your Zakat is directed only to zakat-eligible cases.",
  },
  {
    id: "sadaqa",
    icon: Heart,
    ar: "صدقة",
    en: "Sadaqah",
    descAr: "صدقة جارية تصل حيث الحاجة أمسّ.",
    descEn: "A flowing charity that reaches where the need is greatest.",
    unitUsd: null,
    unitAr: "",
    unitEn: "",
    defaultFrequency: "one_time",
    presets: [25, 50, 100, 250],
  },
  {
    id: "rebuild",
    icon: Building2,
    ar: "إعمار بيت",
    en: "Rebuild a home",
    descAr: "أعد بناء سقفٍ آمن لعائلة فقدت بيتها.",
    descEn: "Help rebuild a safe roof for a family that lost their home.",
    unitUsd: null,
    unitAr: "",
    unitEn: "",
    defaultFrequency: "one_time",
    presets: [100, 500, 1000, 5000],
  },
];

interface GivingStats {
  totalRaisedUsd: number;
  giftCount: number;
  monthlyRecurringUsd: number;
  parcelsFunded: number;
  studentsSponsored: number;
  orphansSponsored: number;
}
function useGivingStats() {
  const [s, setS] = useState<GivingStats | null>(null);
  const reload = () => {
    fetch(`${API_BASE}/giving/stats`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.ok && setS(j))
      .catch(() => {});
  };
  useEffect(reload, []);
  return [s, reload] as const;
}

interface RecentGift {
  reference: string;
  designation: string;
  frequency: string;
  amountUsd: number;
  name: string | null;
  country: string | null;
  dedication: string | null;
  createdAt: string;
}
function useRecentGifts(refreshKey: number) {
  const [list, setList] = useState<RecentGift[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    fetch(`${API_BASE}/giving/recent?limit=10`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("status"))))
      .then((j) => {
        if (!active) return;
        if (j?.ok) setList(j.donations as RecentGift[]);
        else setError(true);
      })
      .catch(() => active && setError(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [refreshKey, bump]);
  return { list, loading, error, reload: () => setBump((n) => n + 1) };
}

const fmtUsd = (n: number) => `$${n.toLocaleString("en-US")}`;

// ---------------------------------------------------------------------------
// The give panel — the focal point. Pick designation → amount → frequency →
// donor info → submit. Mock payment; confirmation shows a real reference.
// ---------------------------------------------------------------------------
function GivePanel({
  designation,
  setDesignation,
  onGifted,
}: {
  designation: DesignationId;
  setDesignation: (d: DesignationId) => void;
  onGifted: () => void;
}) {
  const { isRtl } = useLanguage();
  const opt = OPTIONS.find((o) => o.id === designation)!;
  const [amount, setAmount] = useState<number>(opt.presets[1]!);
  // Raw string for the custom-amount field so the user can clear it while typing.
  const [amountText, setAmountText] = useState<string>(String(opt.presets[1]!));
  const [freq, setFreq] = useState<Frequency>(opt.defaultFrequency);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [dedication, setDedication] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; mock: boolean } | null>(null);

  // Reset amount/freq when designation changes.
  useEffect(() => {
    setAmount(opt.presets[1]!);
    setAmountText(String(opt.presets[1]!));
    setFreq(opt.defaultFrequency);
    setDone(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [designation]);

  // Keep the preset chips and the custom field in sync.
  const selectAmount = (n: number) => {
    setAmount(n);
    setAmountText(String(n));
  };
  // Coerce the raw custom string to a clamped number (min 1) on blur/submit.
  const commitAmount = () => {
    const n = Math.max(1, Math.round(Number(amountText) || 0));
    setAmount(n);
    setAmountText(String(n));
    return n;
  };

  const quantity = opt.unitUsd ? Math.max(1, Math.round(amount / opt.unitUsd)) : 1;
  const impact = opt.unitUsd
    ? isRtl
      ? `${quantity.toLocaleString("ar-EG")} ${opt.unitAr}`
      : `${quantity.toLocaleString("en-US")} ${opt.unitEn}${quantity > 1 ? "s" : ""}`
    : null;

  async function submit() {
    // Clamp the (possibly mid-typed) custom amount before sending.
    const amountUsd = commitAmount();
    // Derive quantity from the committed amount so the body stays consistent.
    const submitQuantity = opt.unitUsd ? Math.max(1, Math.round(amountUsd / opt.unitUsd)) : 1;
    setSubmitting(true);
    setError(null);
    try {
      const r = await fetch(`${API_BASE}/giving/donate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountUsd,
          designation,
          frequency: freq,
          quantity: submitQuantity,
          donorName: name || undefined,
          donorEmail: email || undefined,
          anonymous,
          dedication: dedication || undefined,
          language: isRtl ? "ar" : "en",
        }),
      });
      const j = await r.json();
      if (r.ok && j.ok) {
        // Real Stripe path: hand the donor off to the hosted checkout page.
        if (j.checkoutUrl) {
          window.location.href = j.checkoutUrl;
          return; // keep the spinner up while the browser navigates away
        }
        setDone({ reference: j.reference, mock: !!j.mock });
        onGifted();
      } else {
        setError(isRtl ? "تعذّر تسجيل التبرّع. حاول مرة أخرى." : "Could not record the gift. Please try again.");
      }
    } catch {
      setError(isRtl ? "خطأ في الاتصال." : "Network error.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-3xl border border-card-border bg-card p-8 text-center elevation-3" data-testid="give-confirmation">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <CheckCircle2 className="h-8 w-8" />
        </span>
        <h3 className="mt-4 font-display text-2xl font-bold text-foreground">
          {isRtl ? "شكرًا لكرمك 🤍" : "Thank you for your generosity 🤍"}
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          {done.mock
            ? isRtl
              ? `نيّتك بالعطاء ${freq === "monthly" ? "الشهري " : ""}بقيمة ${fmtUsd(amount)}${impact ? ` (${impact})` : ""}. هذا تسجيل لنيّتك بالعطاء — لم يُخصم أي مبلغ. مرجعك:`
              : `Your ${freq === "monthly" ? "monthly " : ""}pledge of ${fmtUsd(amount)}${impact ? ` (${impact})` : ""}. This records your pledge — no payment was charged. Your reference:`
            : isRtl
              ? `سُجّل عطاؤك ${freq === "monthly" ? "الشهري " : ""}بقيمة ${fmtUsd(amount)}${impact ? ` (${impact})` : ""}. مرجعك:`
              : `Your ${freq === "monthly" ? "monthly " : ""}gift of ${fmtUsd(amount)}${impact ? ` (${impact})` : ""} is recorded. Your reference:`}
        </p>
        <p className="mt-2 font-mono text-lg font-bold tracking-wider text-primary">{done.reference}</p>
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          {isRtl ? "كل تبرّع يُسجَّل على السجل السيادي القابل للتدقيق." : "Every gift is recorded on the auditable sovereign ledger."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button onClick={() => setDone(null)} variant="outline">
            {isRtl ? "تبرّع مرة أخرى" : "Give again"}
          </Button>
          <Button asChild>
            <Link href={`/your-impact?ref=${encodeURIComponent(done.reference)}`}>
              {isRtl ? "تتبّع أثر تبرّعك" : "Track your impact"}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-card-border bg-card p-6 sm:p-8 elevation-3" data-testid="give-panel">
      {/* Designation pills */}
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map((o) => {
          const Icon = o.icon;
          const active = o.id === designation;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={active}
              onClick={() => setDesignation(o.id)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-all ${
                active
                  ? "border-primary bg-primary text-primary-foreground ring-2 ring-primary/40 ring-offset-1 ring-offset-card"
                  : "border-card-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {active ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
              {isRtl ? o.ar : o.en}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{isRtl ? opt.descAr : opt.descEn}</p>
      {(opt.noteEn || opt.noteAr) && (
        <p className="mt-2 inline-flex items-start gap-1.5 rounded-xl border border-[hsl(44_96%_64%)]/30 bg-[hsl(44_96%_64%)]/10 px-3 py-2 text-xs font-medium text-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(44_70%_40%)]" />
          {isRtl ? opt.noteAr : opt.noteEn}
        </p>
      )}

      {/* Amount chips */}
      <div className="mt-5 grid grid-cols-4 gap-2">
        {opt.presets.map((p) => {
          const active = amount === p;
          return (
            <button
              key={p}
              type="button"
              aria-pressed={active}
              onClick={() => selectAmount(p)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-3 text-center font-display text-lg font-bold tabular-nums transition-all ${
                active
                  ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/40 ring-offset-1 ring-offset-card"
                  : "border-card-border bg-background text-foreground hover:border-primary/40"
              }`}
            >
              {active && <Check className="h-4 w-4" />}
              {fmtUsd(p)}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <label htmlFor="custom-amount" className="text-sm text-muted-foreground">{isRtl ? "أو مبلغ آخر:" : "Or custom:"}</label>
        <div className="relative flex-1">
          <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-muted-foreground">$</span>
          <input
            id="custom-amount"
            type="number"
            inputMode="numeric"
            min={1}
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            onBlur={commitAmount}
            className="w-full rounded-xl border border-card-border bg-background py-2.5 ps-7 pe-3 text-foreground tabular-nums focus:border-primary focus:outline-none"
            aria-label={isRtl ? "مبلغ مخصّص" : "Custom amount"}
          />
        </div>
      </div>
      {impact && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
          <Sparkles className="h-4 w-4" />
          {isRtl ? `عطاؤك = ${impact}` : `Your gift = ${impact}`}
        </p>
      )}

      {/* Frequency */}
      <div className="mt-5 inline-flex rounded-xl border border-card-border bg-background p-1">
        {(["one_time", "monthly"] as Frequency[]).map((fq) => {
          const active = freq === fq;
          return (
            <button
              key={fq}
              type="button"
              aria-pressed={active}
              onClick={() => setFreq(fq)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-sm font-semibold transition-all ${
                active ? "bg-primary text-primary-foreground ring-2 ring-primary/40 ring-offset-1 ring-offset-background" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {active && <Check className="h-3.5 w-3.5" />}
              {fq === "one_time" ? (isRtl ? "مرة واحدة" : "One-time") : isRtl ? "شهري" : "Monthly"}
            </button>
          );
        })}
      </div>

      {/* Donor fields */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={isRtl ? "اسمك (اختياري)" : "Your name (optional)"}
          aria-label={isRtl ? "اسمك (اختياري)" : "Your name (optional)"}
          disabled={anonymous}
          className="rounded-xl border border-card-border bg-background px-3 py-2.5 text-foreground focus:border-primary focus:outline-none disabled:opacity-50"
        />
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={isRtl ? "بريدك للإيصال (اختياري)" : "Email for receipt (optional)"}
          aria-label={isRtl ? "بريدك للإيصال (اختياري)" : "Email for receipt (optional)"}
          className="rounded-xl border border-card-border bg-background px-3 py-2.5 text-foreground focus:border-primary focus:outline-none"
        />
      </div>
      <input
        value={dedication}
        onChange={(e) => setDedication(e.target.value)}
        placeholder={isRtl ? "إهداء (مثلًا: عن روح…) — اختياري" : "Dedicate this gift (optional)"}
        aria-label={isRtl ? "إهداء (مثلًا: عن روح…) — اختياري" : "Dedicate this gift (optional)"}
        className="mt-3 w-full rounded-xl border border-card-border bg-background px-3 py-2.5 text-foreground focus:border-primary focus:outline-none"
      />
      <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
        <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} className="h-4 w-4 rounded border-card-border text-primary focus:ring-primary" />
        {isRtl ? "تبرّع باسم مجهول" : "Give anonymously"}
      </label>

      {error && <p className="mt-3 text-sm font-medium text-destructive">{error}</p>}

      <Button onClick={submit} disabled={submitting} size="lg" className="mt-5 h-12 w-full text-base font-semibold">
        {submitting ? (
          <Loader2 className="h-5 w-5 animate-spin" role="status" aria-label={isRtl ? "جارٍ الإرسال" : "Submitting"} />
        ) : (
          <>
            {isRtl ? `تبرّع بـ ${fmtUsd(amount)}${freq === "monthly" ? " شهريًا" : ""}` : `Give ${fmtUsd(amount)}${freq === "monthly" ? "/mo" : ""}`}
            <ArrowRight className="h-5 w-5 rtl:rotate-180" />
          </>
        )}
      </Button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5" />
        {isRtl ? "آمن ومُشفّر · يُسجَّل على سجل قابل للتدقيق" : "Secure & encrypted · recorded on an auditable ledger"}
      </p>
    </div>
  );
}

export default function Support() {
  const { isRtl } = useLanguage();
  const [designation, setDesignation] = useState<DesignationId>("general");
  const [stats, reloadStats] = useGivingStats();
  const [refreshKey, setRefreshKey] = useState(0);
  const {
    list: recent,
    loading: recentLoading,
    error: recentError,
    reload: reloadRecent,
  } = useRecentGifts(refreshKey);

  const onGifted = () => {
    reloadStats();
    setRefreshKey((k) => k + 1);
  };

  // A stark, prominent "0" reads as broken or sad on a young platform. Show
  // "—" ("none yet") for both unavailable AND genuine-zero values, consistent
  // with how the rest of this band already treats missing data.
  const num = (n: number | undefined | null) => (n ? n.toLocaleString("en-US") : "—");
  const impactStats = [
    { value: stats && stats.totalRaisedUsd ? fmtUsd(stats.totalRaisedUsd) : "—", label: isRtl ? "إجمالي العطاء" : "Total given" },
    { value: num(stats?.giftCount), label: isRtl ? "عدد التبرّعات" : "Gifts made" },
    { value: num(stats?.orphansSponsored), label: isRtl ? "أيتام مكفولون" : "Orphans sponsored" },
    { value: num(stats?.studentsSponsored), label: isRtl ? "طلاب مكفولون" : "Students sponsored" },
  ];

  const waysToGive = [
    { icon: Package, ar: "طرد غذائي", en: "Food parcel", subAr: "$25 / طرد", subEn: "$25 / parcel", action: () => setDesignation("food_parcel") },
    { icon: HandHeart, ar: "كفالة يتيم", en: "Sponsor an orphan", subAr: "$60 / شهر", subEn: "$60 / month", action: () => setDesignation("orphan") },
    { icon: GraduationCap, ar: "كفالة طالب", en: "Sponsor a student", subAr: "$40 / شهر", subEn: "$40 / month", action: () => setDesignation("student") },
    { icon: HomeIcon, ar: "كفالة عائلة", en: "Sponsor a family", subAr: "اختر عائلة بعينها", subEn: "Choose a specific family", href: "/sponsor-a-family" },
    { icon: Moon, ar: "زكاة", en: "Zakat", subAr: "للحالات المستحقّة", subEn: "Routed to eligible cases", action: () => setDesignation("zakat") },
    { icon: Heart, ar: "صدقة", en: "Sadaqah", subAr: "مبلغ مفتوح", subEn: "Any amount", action: () => setDesignation("sadaqa") },
    { icon: HeartPulse, ar: "إغاثة طبية", en: "Medical relief", subAr: "أدوية وإخلاء", subEn: "Medicine & evacuation", action: () => setDesignation("medical") },
    { icon: Building2, ar: "إعمار بيت", en: "Rebuild a home", subAr: "ابنِ سقفًا آمنًا", subEn: "Build a safe roof", action: () => setDesignation("rebuild") },
  ];

  const scrollToGive = () => document.getElementById("give")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Hero */}
        <section className="hero-grain relative isolate overflow-hidden border-b border-white/10 bg-[hsl(196_46%_8%)]">
          <div
            aria-hidden
            className="absolute inset-0 -z-10"
            style={{ backgroundImage: "radial-gradient(ellipse 70% 55% at 50% -5%, hsl(174 60% 28% / 0.22), transparent 70%)" }}
          />
          <div className="mx-auto max-w-5xl px-5 sm:px-8 pt-24 pb-16 sm:pt-32 sm:pb-20 text-center">
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-white/90 backdrop-blur">
                <Heart className="h-3.5 w-3.5 text-[hsl(44_96%_64%)]" />
                {isRtl ? "ادعم الاستجابة الإنسانية" : "Support the humanitarian response"}
              </span>
              <h1 className="mt-6 hero-clip-reveal text-display-1 text-[hsl(40_30%_96%)] text-balance">
                {isRtl ? "عطاؤك يصل — موثّقًا، بكرامة، حتى آخر طرد." : "Your gift arrives — verified, with dignity, to the last parcel."}
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-base text-white/70 sm:text-lg">
                {isRtl
                  ? "تبرّع، اكفل عائلة أو طالبًا، أو موّل طردًا غذائيًا — وتتبّع أثر كل دولار على سجل سيادي قابل للتدقيق."
                  : "Donate, sponsor a family or a student, or fund a food parcel — and trace every dollar on an auditable sovereign ledger."}
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Button onClick={scrollToGive} size="lg" className="h-12 px-8 text-base font-semibold bg-[hsl(174_64%_46%)] text-[hsl(196_46%_8%)] hover:bg-[hsl(174_64%_53%)]">
                  {isRtl ? "تبرّع الآن" : "Give now"}
                  <ArrowRight className="h-5 w-5 rtl:rotate-180" />
                </Button>
                <Button asChild size="lg" variant="outline" className="h-12 px-7 text-base font-semibold border-white/25 bg-white/[0.04] text-white hover:bg-white/10 hover:text-white backdrop-blur">
                  <Link href="/trust-room">{isRtl ? "شفافية كل دولار" : "See where it goes"}</Link>
                </Button>
              </div>
            </Reveal>

            {/* Live impact band */}
            <Reveal delay={0.12} className="mt-14">
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/12 bg-white/10 backdrop-blur-md elevation-4 sm:grid-cols-4">
                {impactStats.map((s, i) => (
                  <div key={i} className="flex flex-col items-center justify-center gap-1.5 bg-[hsl(196_46%_9%)]/60 px-3 py-5 text-center">
                    <div className="font-display text-2xl font-extrabold tabular-nums tracking-tight text-[hsl(44_96%_70%)] sm:text-3xl">{s.value}</div>
                    <div className="text-[11px] font-semibold leading-tight text-white/55">{s.label}</div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        {/* Ways to give */}
        <section className="border-b border-border/40 bg-muted/20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 py-10 sm:py-14">
            <Reveal className="mb-9 text-center">
              <span className="eyebrow-wide text-primary">{isRtl ? "طُرق العطاء" : "Ways to give"}</span>
              <h2 className="mt-2 text-display-3 text-foreground text-balance">
                {isRtl ? "اختر كيف تُحدث الأثر" : "Choose how you make an impact"}
              </h2>
            </Reveal>
            <Reveal delay={0.08} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {waysToGive.map((w) => {
                const Icon = w.icon;
                // The one card that navigates to a separate flow (href) signals
                // that it leaves the page; the rest scroll to the in-page panel.
                const navigates = !!w.href;
                const inner = (
                  <>
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/10 text-primary">
                      <Icon className="h-6 w-6" />
                    </span>
                    <h3 className="mt-4 font-display text-lg font-bold text-foreground transition-colors group-hover:text-primary">{isRtl ? w.ar : w.en}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{isRtl ? w.subAr : w.subEn}</p>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                      {navigates ? (isRtl ? "اختر عائلة" : "Choose a family") : isRtl ? "ابدأ" : "Start"}
                      {navigates ? (
                        <ExternalLink className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                      ) : (
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                      )}
                    </span>
                  </>
                );
                const cls =
                  "group flex flex-col items-start rounded-2xl border border-card-border bg-card p-6 text-start elevation-1 transition-all duration-300 hover:-translate-y-0.5 hover:elevation-3 hover:border-primary/30";
                return w.href ? (
                  <Link key={w.en} href={w.href} className={cls}>{inner}</Link>
                ) : (
                  <button key={w.en} type="button" onClick={() => { w.action?.(); scrollToGive(); }} className={cls}>{inner}</button>
                );
              })}
            </Reveal>
          </div>
        </section>

        {/* Give panel + transparency */}
        <section id="give" className="scroll-mt-20 border-b border-border/40">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 sm:px-8 py-10 sm:py-14 lg:grid-cols-5">
            <Reveal className="lg:col-span-3">
              <h2 className="mb-5 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {isRtl ? "أكمل تبرّعك" : "Complete your gift"}
              </h2>
              <GivePanel designation={designation} setDesignation={setDesignation} onGifted={onGifted} />
            </Reveal>
            <Reveal delay={0.1} className="lg:col-span-2">
              <h2 className="mb-5 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {isRtl ? "لماذا تثق بنا" : "Why trust us"}
              </h2>
              <ul className="space-y-4">
                {[
                  { icon: ShieldCheck, ar: "سجل سيادي قابل للتدقيق", en: "Auditable sovereign ledger", dAr: "كل تبرّع وكل تسليم يُختم تشفيريًا.", dEn: "Every gift and delivery is cryptographically sealed." },
                  { icon: Receipt, ar: "شفافية كاملة", en: "Full transparency", dAr: "تتبّع أين ذهب تبرّعك خطوة بخطوة.", dEn: "Trace exactly where your gift went, step by step." },
                  { icon: Globe, ar: "وصول ميداني موثّق", en: "Verified field delivery", dAr: "شركاء معتمدون يسلّمون داخل غزة.", dEn: "Verified partners deliver inside Gaza." },
                ].map((b) => (
                  <li key={b.en} className="flex gap-3 rounded-2xl border border-card-border bg-card p-5 elevation-1">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><b.icon className="h-5 w-5" /></span>
                    <div>
                      <div className="font-semibold text-foreground">{isRtl ? b.ar : b.en}</div>
                      <p className="mt-0.5 text-sm text-muted-foreground">{isRtl ? b.dAr : b.dEn}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </section>

        {/* Wall of generosity */}
        <section className="bg-muted/20">
            <div className="mx-auto max-w-6xl px-5 sm:px-8 py-10 sm:py-14">
              <Reveal className="mb-9 text-center">
                <span className="eyebrow-wide text-primary">{isRtl ? "جدار الكرم" : "Wall of generosity"}</span>
                <h2 className="mt-2 text-display-3 text-foreground text-balance">
                  {isRtl ? "أيادٍ امتدّت بالخير" : "Hands that reached out"}
                </h2>
              </Reveal>
              <DataState
                isLoading={recentLoading}
                isError={recentError}
                isEmpty={(recent?.length ?? 0) === 0}
                onRetry={reloadRecent}
                icon={HandHeart}
                emptyTitle={isRtl ? "كن أوّل يدٍ تمتدّ" : "Be the first hand to reach out"}
                emptyDescription={isRtl ? "لا تبرّعات بعد — هديّتك تفتح هذا الجدار." : "No gifts yet — your gift opens this wall."}
                skeleton={
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <Skeleton key={i} className="h-28 rounded-2xl" />
                    ))}
                  </div>
                }
              >
              <Reveal delay={0.08} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(recent ?? []).map((g) => (
                  <div key={g.reference} className="rounded-2xl border border-card-border bg-card p-5 elevation-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">{g.name ?? (isRtl ? "مُحسِن كريم" : "A kind donor")}</span>
                      <span className="font-display font-bold tabular-nums text-primary">{fmtUsd(g.amountUsd)}{g.frequency === "monthly" ? (isRtl ? "/شهر" : "/mo") : ""}</span>
                    </div>
                    {g.dedication && <p className="mt-1.5 text-sm italic text-muted-foreground">“{g.dedication}”</p>}
                    {g.country && <p className="mt-1 text-xs text-muted-foreground">{g.country}</p>}
                  </div>
                ))}
              </Reveal>
              </DataState>
            </div>
          </section>
      </main>
      <Footer />
    </div>
  );
}
