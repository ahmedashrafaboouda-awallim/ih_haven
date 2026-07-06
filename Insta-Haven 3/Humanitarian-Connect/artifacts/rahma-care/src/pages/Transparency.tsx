import { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";
import { DataState } from "@/components/ui/data-state";
import { Button } from "@/components/ui/button";
import { LedgerPulse } from "@/components/ui/ledger-pulse";
import { useLanguage } from "@/lib/i18n";
import {
  HandCoins,
  HandHeart,
  PackageCheck,
  ShieldCheck,
  ArrowRight,
  ScrollText,
  Heart,
  Info,
  Sparkles,
  FlaskConical,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Transparency — "Where your money goes". A PUBLIC, no-login financial-
// transparency surface that makes the Impact Loop legible in aggregate.
//
// It is RUTHLESSLY HONEST: every figure is computed from REAL data by the
// backend (GET /api/transparency — PII-free SQL aggregates only). The honest
// money→impact flow is:
//   RAISED (paid gifts) → ALLOCATED (earmarked to a case/family)
//   → CONFIRMED DELIVERED (tied to a verified case outcome).
//
// We never imply audited overhead ratios the platform does not track. If the
// dataset is the demo/seed data, we show a dignified "Demonstration data"
// note (mirroring how Home labels its fallback sitrep). Bilingual AR+EN,
// logical RTL, reduced-motion-safe via .rc-fade-up. Deep-links to the public
// ledger, the per-gift impact trace, and the give surface.
// ---------------------------------------------------------------------------

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

interface DesignationBreakdown {
  designation: string;
  usd: number;
  count: number;
}

interface TransparencyData {
  totalRaisedUsd: number;
  paidGiftCount: number;
  allocatedUsd: number;
  confirmedDeliveredUsd: number;
  pctAllocated: number;
  pctConfirmed: number;
  byDesignation: DesignationBreakdown[];
  confirmedOutcomeCount: number;
  estimatedValueDeliveredUsd: number;
  needsMetCount: number;
  generatedAt: string;
  /** Optional: the backend may flag when the mock/demo provider dominates. */
  isLikelyDemo?: boolean;
}

const DESIGNATION_LABEL: Record<string, { ar: string; en: string }> = {
  general: { ar: "حيث تشتدّ الحاجة", en: "Where the need is greatest" },
  food_parcel: { ar: "طرود غذائية", en: "Food parcels" },
  student: { ar: "دعم طالب", en: "Student support" },
  family: { ar: "كفالة عائلة", en: "Family sponsorship" },
  medical: { ar: "دعم طبي", en: "Medical support" },
  rebuild: { ar: "إعادة الإعمار", en: "Rebuilding" },
  orphan: { ar: "كفالة يتيم", en: "Orphan sponsorship" },
  zakat: { ar: "زكاة", en: "Zakat" },
  sadaqa: { ar: "صدقة", en: "Sadaqah" },
};

function fmtUsd(n: number): string {
  return `$${Math.round(n || 0).toLocaleString("en-US")}`;
}

function fmtNum(n: number, isRtl: boolean): string {
  return Math.round(n || 0).toLocaleString(isRtl ? "ar-EG" : "en-US");
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function pickLabel(key: string, isRtl: boolean): string {
  const e = DESIGNATION_LABEL[key];
  if (!e) return key;
  return isRtl ? e.ar : e.en;
}

export default function Transparency() {
  const { isRtl } = useLanguage();
  const [data, setData] = useState<TransparencyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = () => {
    setLoading(true);
    setError(false);
    fetch(`${API_BASE}/transparency`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad status"))))
      .then((j: TransparencyData) => {
        setData(j);
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      {/* Hero — the monument: the single magnitude figure (total raised) */}
      <section className="hero-grain relative isolate canvas-deep overflow-hidden">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:py-16 lg:px-8">
          <div className="rc-fade-up text-center">
            <span className="eyebrow-wide justify-center text-[hsl(38_30%_97%)]/70">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              {isRtl ? "الشفافية المالية" : "Financial transparency"}
            </span>
            <h1 className="mt-5 hero-clip-reveal text-display-1 text-[hsl(38_30%_97%)] text-balance">
              {isRtl ? "إلى أين يذهب تبرّعك" : "Where your money goes"}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[hsl(38_30%_97%)]/75 sm:text-lg text-pretty">
              {isRtl
                ? "كل رقم هنا محسوب من بياناتنا الحقيقية — لا نسب مُختلَقة، ولا أرقام إدارية لا نتتبّعها. تابِع المال من لحظة جمعه إلى نتيجة مؤكَّدة لدى عائلة."
                : "Every figure here is computed from our real data — no fabricated percentages, no overhead ratios we don't track. Follow the money from the moment it's raised to a confirmed result for a family."}
            </p>
            <div className="mt-5 flex justify-center">
              <LedgerPulse tone="onDark" />
            </div>
          </div>

          <div className="mt-12">
            <DataState
              isLoading={loading}
              isError={error}
              onRetry={load}
              skeletonRows={2}
              errorTitle={isRtl ? "تعذّر تحميل أرقام الشفافية" : "Couldn't load the transparency figures"}
              errorDescription={
                isRtl
                  ? "حدث خطأ أثناء الاتصال. تحقّق من الإنترنت وحاول مرّة أخرى."
                  : "Something went wrong while connecting. Check your connection and try again."
              }
            >
              {data && <HeroMagnitude data={data} isRtl={isRtl} />}
            </DataState>
          </div>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-5 py-14 sm:py-20 lg:px-8">
        <PageHeader
          className="sr-only"
          crumbs={[
            { label: isRtl ? "الرئيسية" : "Home", href: "/" },
            { label: isRtl ? "إلى أين يذهب تبرّعك" : "Where your money goes" },
          ]}
        />

        {data && !loading && !error && (
          <div className="space-y-16">
            {data.isLikelyDemo && <DemoNote isRtl={isRtl} />}

            <MoneyFlow data={data} isRtl={isRtl} />

            {(data.byDesignation?.length ?? 0) > 0 && (
              <DesignationBreakdownSection data={data} isRtl={isRtl} />
            )}

            <OutcomesSection data={data} isRtl={isRtl} />

            <DeepLinks isRtl={isRtl} />

            <p className="text-center text-xs text-muted-foreground">
              {isRtl ? "آخر تحديث: " : "Last updated: "}
              <time dateTime={data.generatedAt} dir="ltr">
                {new Date(data.generatedAt).toLocaleString(isRtl ? "ar" : "en", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </p>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

// --- Hero magnitude figure (total raised) ----------------------------------

function HeroMagnitude({ data, isRtl }: { data: TransparencyData; isRtl: boolean }) {
  return (
    <div className="rc-fade-up mx-auto max-w-2xl rounded-3xl border border-[hsl(38_30%_97%)]/12 bg-[hsl(38_30%_97%)]/[0.04] p-8 text-center elevation-5 sm:p-10">
      <p className="eyebrow-wide justify-center text-[hsl(38_30%_97%)]/70">
        <HandCoins className="h-3.5 w-3.5" aria-hidden />
        {isRtl ? "إجمالي ما تبرّعتم به" : "Total raised by you"}
      </p>
      <p className="mt-3 text-magnitude text-[hsl(38_30%_97%)] tabular-nums">
        {fmtUsd(data.totalRaisedUsd)}
      </p>
      <p className="mt-3 text-sm text-[hsl(38_30%_97%)]/70">
        {isRtl
          ? `عبر ${fmtNum(data.paidGiftCount, true)} تبرّعاً مؤكَّداً`
          : `across ${fmtNum(data.paidGiftCount, false)} confirmed ${data.paidGiftCount === 1 ? "gift" : "gifts"}`}
      </p>
    </div>
  );
}

// --- Honest "Demonstration data" note --------------------------------------

function DemoNote({ isRtl }: { isRtl: boolean }) {
  return (
    <div
      className="rc-fade-up flex items-start gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
      role="note"
    >
      <FlaskConical className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div>
        <p className="text-sm font-semibold">
          {isRtl ? "بيانات توضيحية" : "Demonstration data"}
        </p>
        <p className="mt-1 text-xs leading-relaxed">
          {isRtl
            ? "الأرقام المعروضة حالياً مأخوذة من بيانات تجريبية للعرض، لا من تبرّعات حقيقية. حين تبدأ التبرّعات الفعلية، ستحلّ محلّها الأرقام الحقيقية تلقائياً."
            : "The figures shown right now come from demonstration/seed data, not real gifts. Once real giving begins, these will be replaced by live figures automatically."}
        </p>
      </div>
    </div>
  );
}

// --- The money → impact flow ------------------------------------------------

function MoneyFlow({ data, isRtl }: { data: TransparencyData; isRtl: boolean }) {
  const pctAllocated = clampPct(data.pctAllocated);
  const pctConfirmed = clampPct(data.pctConfirmed);

  const steps = [
    {
      key: "raised",
      Icon: HandCoins,
      ar: "جُمِع",
      en: "Raised",
      usd: data.totalRaisedUsd,
      pct: 100,
      descAr: "تبرّعات مؤكَّدة الدفع.",
      descEn: "Gifts with confirmed payment.",
    },
    {
      key: "allocated",
      Icon: HandHeart,
      ar: "خُصِّص",
      en: "Allocated",
      usd: data.allocatedUsd,
      pct: pctAllocated,
      descAr: "وُجِّه لحالة أو عائلة محدّدة.",
      descEn: "Earmarked to a specific case or family.",
    },
    {
      key: "confirmed",
      Icon: PackageCheck,
      ar: "وصل وأُكِّد",
      en: "Confirmed delivered",
      usd: data.confirmedDeliveredUsd,
      pct: pctConfirmed,
      descAr: "مرتبط بنتيجة تحقّقنا منها لدى العائلة.",
      descEn: "Tied to an outcome we verified with the family.",
    },
  ];

  return (
    <section>
      <header className="rc-fade-up max-w-2xl">
        <span className="eyebrow-wide text-primary/80">
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          {isRtl ? "رحلة المال" : "The money's journey"}
        </span>
        <h2 className="mt-3 text-display-3 text-foreground text-balance">
          {isRtl ? "من التبرّع إلى نتيجة مؤكَّدة" : "From gift to confirmed result"}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base text-pretty">
          {isRtl
            ? "ثلاث مراحل صادقة. النِّسَب محسوبة من المبالغ الحقيقية — لا وعود، بل ما يمكننا إثباته اليوم."
            : "Three honest stages. The percentages are computed from the real amounts — not promises, but what we can prove today."}
        </p>
      </header>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {steps.map((s, i) => (
          <div
            key={s.key}
            className={
              "rc-fade-up flex flex-col rounded-2xl border border-border bg-card p-6 elevation-2 rc-stagger-" +
              (i + 1)
            }
          >
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
              <s.Icon className="h-5 w-5" aria-hidden />
            </span>
            <p className="mt-4 text-sm font-semibold text-foreground">{isRtl ? s.ar : s.en}</p>
            <p className="mt-2 font-display text-3xl font-bold tabular-nums tracking-tight text-foreground">
              {fmtUsd(s.usd)}
            </p>

            {/* Honest bar — share of total raised */}
            <div className="mt-4">
              <div className="flex items-baseline justify-between text-xs text-muted-foreground">
                <span>{isRtl ? "من الإجمالي" : "of total raised"}</span>
                <span className="font-semibold tabular-nums text-foreground">{s.pct}%</span>
              </div>
              <div
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={s.pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={isRtl ? s.ar : s.en}
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-700 motion-reduce:transition-none"
                  style={{ width: `${s.pct}%` }}
                />
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              {isRtl ? s.descAr : s.descEn}
            </p>
          </div>
        ))}
      </div>

      <p className="mt-5 flex items-start gap-2 rounded-xl border border-border/60 bg-muted/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          {isRtl
            ? "التبرّع غير المخصَّص يذهب إلى حيث تشتدّ الحاجة؛ يُحتسب ضمن «جُمِع» وقد لا يظهر في «خُصِّص» حتى يُوجَّه لحالة. لا نحتسب أي نسب إدارية أو تشغيلية لأننا لا نتتبّعها على هذه الصفحة."
            : "Unallocated gifts go where the need is greatest; they count under “Raised” and may not appear under “Allocated” until directed to a case. We do not show any administrative or operating ratios, because this page does not track them."}
        </span>
      </p>
    </section>
  );
}

// --- Designation breakdown --------------------------------------------------

function DesignationBreakdownSection({ data, isRtl }: { data: TransparencyData; isRtl: boolean }) {
  const rows = [...(data.byDesignation ?? [])].sort((a, b) => b.usd - a.usd);
  const max = Math.max(1, ...rows.map((r) => r.usd));

  return (
    <section>
      <header className="rc-fade-up max-w-2xl">
        <span className="eyebrow-wide text-primary/80">
          <ScrollText className="h-3.5 w-3.5" aria-hidden />
          {isRtl ? "التوزيع حسب الوجهة" : "By designation"}
        </span>
        <h2 className="mt-3 text-display-3 text-foreground text-balance">
          {isRtl ? "أين وُجِّهت التبرّعات" : "Where gifts were directed"}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base text-pretty">
          {isRtl
            ? "ما اختاره المتبرّعون أن يدعموه — كما سجّلوه عند التبرّع."
            : "What donors chose to support — exactly as recorded at the time of giving."}
        </p>
      </header>

      <div className="mt-8 overflow-hidden rounded-2xl border border-border bg-card elevation-2">
        <ul className="divide-y divide-border">
          {rows.map((r, i) => {
            const pctOfMax = clampPct((r.usd / max) * 100);
            return (
              <li
                key={r.designation}
                className={"rc-fade-up px-5 py-4 rc-stagger-" + Math.min(i + 1, 8)}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-medium text-foreground">
                    {pickLabel(r.designation, isRtl)}
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                    {fmtUsd(r.usd)}
                    <span className="ms-2 text-xs font-normal text-muted-foreground">
                      ·{" "}
                      {isRtl
                        ? `${fmtNum(r.count, true)} تبرّع`
                        : `${fmtNum(r.count, false)} ${r.count === 1 ? "gift" : "gifts"}`}
                    </span>
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary/70 transition-[width] duration-700 motion-reduce:transition-none"
                    style={{ width: `${pctOfMax}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

// --- Verified outcomes ------------------------------------------------------

function OutcomesSection({ data, isRtl }: { data: TransparencyData; isRtl: boolean }) {
  const stats = [
    {
      key: "value",
      value: fmtUsd(data.estimatedValueDeliveredUsd),
      ar: "القيمة المقدَّرة للمساعدات المُسلَّمة",
      en: "Estimated value of aid delivered",
      noteAr: "مجموع القيم المقدَّرة من نتائج حالات لُبِّيت فيها الحاجة.",
      noteEn: "Sum of estimated values from outcomes where the need was met.",
    },
    {
      key: "needs",
      value: fmtNum(data.needsMetCount, isRtl),
      ar: "حاجات لُبِّيت",
      en: "Needs met",
      noteAr: "حالات أُغلِقت بنتيجة مؤكَّدة لُبِّيت فيها حاجة العائلة.",
      noteEn: "Cases closed with a verified outcome where the family's need was met.",
    },
    {
      key: "confirmed",
      value: fmtNum(data.confirmedOutcomeCount, isRtl),
      ar: "نتائج مُسجَّلة",
      en: "Recorded outcomes",
      noteAr: "نتائج سُجِّلت عند إغلاق الحالات وربطها بالتبرّعات (تشمل حالاتٍ لم تُلبَّ فيها الحاجة بالكامل).",
      noteEn: "Recorded at case close and tied back to gifts (includes some where the need wasn't fully met).",
    },
  ];

  return (
    <section>
      <header className="rc-fade-up max-w-2xl">
        <span className="eyebrow-wide text-primary/80">
          <PackageCheck className="h-3.5 w-3.5" aria-hidden />
          {isRtl ? "ما الذي وصل فعلاً" : "What actually landed"}
        </span>
        <h2 className="mt-3 text-display-3 text-foreground text-balance">
          {isRtl ? "النتائج والأثر" : "Outcomes & impact"}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base text-pretty">
          {isRtl
            ? "ليست تقديرات تسويقية — بل نتائج مرتبطة بحالات أُغلِقت وأُكِّدت."
            : "Not marketing estimates — results tied to cases that were closed and confirmed."}
        </p>
      </header>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {stats.map((s, i) => (
          <div
            key={s.key}
            className={
              "rc-fade-up rounded-2xl border border-primary/25 bg-primary/[0.05] p-6 elevation-2 rc-stagger-" +
              (i + 1)
            }
          >
            <p className="font-display text-3xl font-bold tabular-nums tracking-tight text-foreground sm:text-4xl">
              {s.value}
            </p>
            <p className="mt-2 text-sm font-semibold text-foreground">{isRtl ? s.ar : s.en}</p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {isRtl ? s.noteAr : s.noteEn}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

// --- Deep links: ledger / trace / give -------------------------------------

function DeepLinks({ isRtl }: { isRtl: boolean }) {
  const links = [
    {
      href: "/ledger",
      Icon: ScrollText,
      ar: "السجلّ العام",
      en: "Public ledger",
      descAr: "كل حدث موقّع ومُتسلسل — تحقّق بنفسك.",
      descEn: "Every signed, sequenced event — verify it yourself.",
    },
    {
      href: "/your-impact",
      Icon: Sparkles,
      ar: "تتبّع تبرّعك",
      en: "Track your gift",
      descAr: "تابِع رحلة تبرّعك أنت خطوة بخطوة.",
      descEn: "Follow your own gift's journey, step by step.",
    },
  ];

  return (
    <section className="rc-fade-up">
      <div className="grid gap-4 sm:grid-cols-2">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="group flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-6 elevation-1 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.04] hover:elevation-3"
          >
            <span className="flex min-w-0 items-center gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
                <l.Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">
                  {isRtl ? l.ar : l.en}
                </span>
                <span className="block text-xs leading-relaxed text-muted-foreground">
                  {isRtl ? l.descAr : l.descEn}
                </span>
              </span>
            </span>
            <ArrowRight
              className={
                "h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:text-primary " +
                (isRtl ? "rotate-180 group-hover:-translate-x-0.5" : "group-hover:translate-x-0.5")
              }
              aria-hidden
            />
          </Link>
        ))}
      </div>

      {/* Give CTA — the dignified close */}
      <div className="mt-8 rounded-3xl border border-border bg-card p-8 text-center elevation-3 sm:p-10">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <Heart className="h-7 w-7" aria-hidden />
        </span>
        <h2 className="mt-5 text-display-3 text-foreground text-balance">
          {isRtl ? "تبرّعك يدخل هذه الأرقام" : "Your gift becomes part of these numbers"}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground text-pretty">
          {isRtl
            ? "كل تبرّع جديد يُسجَّل، يُخصَّص، ثم يُؤكَّد — ويظهر هنا بالشفافية نفسها."
            : "Every new gift is recorded, allocated, then confirmed — and shows up here with the same transparency."}
        </p>
        <div className="mt-6">
          <Button asChild size="lg" className="gap-2">
            <Link href="/support">
              <Heart className="h-4 w-4" aria-hidden />
              {isRtl ? "تبرّع الآن" : "Give now"}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
