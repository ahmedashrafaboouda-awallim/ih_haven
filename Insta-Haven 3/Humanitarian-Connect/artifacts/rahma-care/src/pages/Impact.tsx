import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Link } from "wouter";
import {
  ArrowLeft, ArrowRight, ScrollText, Users, HandHeart, ClipboardList,
  Handshake, Network, HeartPulse, Heart, CreditCard, MapPin, CheckCircle2,
  Beef, Droplets, Pill, Package, Sparkles, Layers, DollarSign,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { SectionHeader } from "@/components/ui/section-header";
import { Button } from "@/components/ui/button";
import { DemoDataNote } from "@/components/ui/demo-data-note";
import { ProofSeal } from "@/components/ui/verifiable-number";
import { LedgerPulse } from "@/components/ui/ledger-pulse";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const HERO_IMG = `${BASE}about/hero.webp`;

const METRIC_ICON: Record<string, LucideIcon> = {
  Users, HandHeart, ClipboardList, Handshake, Network, HeartPulse,
};
const SECTOR_META: Record<string, { ar: string; en: string; icon: LucideIcon }> = {
  food: { ar: "غذاء", en: "Food", icon: Beef },
  water: { ar: "مياه", en: "Water", icon: Droplets },
  medicine: { ar: "دواء", en: "Medicine", icon: Pill },
  blankets: { ar: "بطانيات وكساء", en: "Blankets", icon: Package },
  hygiene: { ar: "نظافة", en: "Hygiene", icon: Sparkles },
  other: { ar: "أخرى", en: "Other", icon: Layers },
};

interface ImpactMetric { id: string; value: number; icon: string; labelAr: string; labelEn: string }
interface Transparency { totalRaisedUsd?: number; paidGiftCount?: number; needsMetCount?: number; estimatedValueDeliveredUsd?: number }
interface SectorStat { sector: string; outcomes: number; needsMet: number; quantity: number; valueUsd: number }

const JOURNEY = [
  { num: "01", icon: Heart, ar: "التبرّع", arD: "يدخل السجلّ العلني فورًا", en: "Donate", enD: "enters the public ledger instantly" },
  { num: "02", icon: Users, ar: "المراجعة", arD: "لجنة بشرية تُصنّفه: ماء/غذاء/صحة", en: "Review", enD: "a human committee classifies it" },
  { num: "03", icon: CreditCard, ar: "الصرف", arD: "فاتورة رقمية مختومة بزمنها", en: "Disburse", enD: "a timestamped digital invoice" },
  { num: "04", icon: MapPin, ar: "التسليم", arD: "مستجيب موثَّق يُسجّل الاستلام", en: "Deliver", enD: "a verified responder logs receipt" },
  { num: "05", icon: CheckCircle2, ar: "التقرير", arD: "نتيجة موقَّعة + رابط السجلّ تصلك", en: "Report", enD: "a signed result + ledger link reaches you" },
];

export default function Impact() {
  const { isRtl, dir } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const [metrics, setMetrics] = useState<ImpactMetric[] | null>(null);
  const [trans, setTrans] = useState<Transparency | null>(null);
  const [sectors, setSectors] = useState<SectorStat[] | null>(null);

  useEffect(() => {
    let alive = true;
    const get = (p: string) => fetch(`${API_BASE}${p}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    get("/public-stats/impact").then((d) => { if (alive) setMetrics(Array.isArray(d?.metrics) ? d.metrics : []); });
    get("/transparency").then((d) => { if (alive) setTrans(d ?? {}); });
    get("/public-stats/impact-by-sector").then((d) => { if (alive) setSectors(Array.isArray(d?.sectors) ? d.sectors : []); });
    return () => { alive = false; };
  }, []);

  const nf = (n: number) => new Intl.NumberFormat(isRtl ? "ar-EG" : "en-US").format(n);
  const usd = (n: number) => `$${new Intl.NumberFormat("en-US").format(n)}`;

  // Real KPIs only — hide any zero so we never advertise an empty figure.
  const realMetrics = (metrics ?? []).filter((m) => m.value > 0);
  const money = [
    trans?.totalRaisedUsd ? { icon: DollarSign, value: usd(trans.totalRaisedUsd), labelAr: "إجمالي التبرّعات الموثَّقة", labelEn: "Total verified donations" } : null,
    trans?.paidGiftCount ? { icon: HandHeart, value: nf(trans.paidGiftCount), labelAr: "هديّة مؤكَّدة", labelEn: "Confirmed gifts" } : null,
    trans?.needsMetCount ? { icon: CheckCircle2, value: nf(trans.needsMetCount), labelAr: "حاجة موثَّقة أنها لُبِّيت", labelEn: "Needs verified as met" } : null,
  ].filter(Boolean) as { icon: LucideIcon; value: string; labelAr: string; labelEn: string }[];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section className="hero-grain relative isolate flex overflow-hidden border-b border-white/10 bg-[hsl(196_46%_8%)] min-h-[400px] sm:min-h-[460px]" data-testid="impact-hero">
          <div aria-hidden className="absolute inset-0 -z-20 bg-cover bg-center hero-kenburns" style={{ backgroundImage: `url(${HERO_IMG})`, filter: "brightness(0.9)" }} />
          <div aria-hidden className="absolute inset-0 -z-10" style={{ background: "linear-gradient(to top, hsl(196 46% 5% / 0.92) 0%, hsl(196 46% 6% / 0.78) 34%, hsl(196 46% 7% / 0.34) 62%, transparent 100%)" }} />
          <div aria-hidden className="absolute inset-0 -z-10" style={{ background: dir === "rtl" ? "linear-gradient(to left, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" : "linear-gradient(to right, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" }} />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 flex flex-col justify-end pb-12 sm:pb-14 pt-28">
            <div className="max-w-[44rem] me-auto flex flex-col items-start text-start">
              <span className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[hsl(40_30%_92%)]/85 ${isRtl ? "tracking-normal" : "tracking-[0.26em]"}`}>
                <CheckCircle2 className="h-3.5 w-3.5 text-[hsl(40_30%_92%)]/85" aria-hidden />
                {isRtl ? "الأثر الموثَّق" : "Verified impact"}
              </span>
              <h1 className="mt-6 hero-clip-reveal text-display-1 text-[hsl(40_30%_96%)] text-balance drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
                {isRtl ? "هذه ليست إحصاءات — هذه أسماءٌ وبيوتٌ وقرارات." : "Not statistics — names, homes, and decisions."}
              </h1>
              <p className="mt-5 max-w-[40rem] text-[15px] sm:text-base text-[hsl(40_25%_94%)]/78 leading-relaxed text-pretty">
                {isRtl ? "كل رقمٍ هنا حيٌّ من قاعدة البيانات ومختومٌ على السجلّ العلني — لا أرقام تسويقية. ما لم يُسجَّل بعد، نقوله صراحةً." : "Every number here is live from the database and sealed on the public ledger — no marketing figures. What isn't recorded yet, we say so plainly."}
              </p>
            </div>
          </div>
        </section>

        {/* ── Real KPIs ────────────────────────────────────────────────── */}
        <section className="py-12 sm:py-16 border-b border-border/40" data-testid="impact-kpis">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <DemoDataNote className="mb-8" />
            <SectionHeader eyebrow={isRtl ? "بالأرقام الحيّة" : "By the live numbers"} title={isRtl ? "أثرٌ تقدر أن تتحقّق منه" : "Impact you can verify"} noReveal />
            <div className="mt-3"><LedgerPulse tone="onLight" /></div>
            {metrics == null ? (
              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-busy="true">
                {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-32 rounded-2xl border border-border/50 bg-muted/30 rc-shimmer" />)}
              </div>
            ) : realMetrics.length === 0 && money.length === 0 ? (
              <p className="mt-8 rounded-2xl border border-border/50 bg-muted/20 py-10 text-center text-muted-foreground">
                {isRtl ? "لا أرقام حيّة بعد — ستظهر هنا فور تسجيل أوّل الحالات والتبرّعات على السجلّ." : "No live figures yet — they appear here as the first cases and gifts are recorded on the ledger."}
              </p>
            ) : (
              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {realMetrics.map((m) => {
                  const Icon = METRIC_ICON[m.icon] ?? ClipboardList;
                  return (
                    <div key={m.id} className="rounded-2xl border border-border/60 bg-card p-5 shadow-[0_1px_2px_rgba(16,40,34,0.05),0_10px_24px_-12px_rgba(16,40,34,0.12)]">
                      <div className="flex items-center justify-between">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden /></span>
                        <ProofSeal size="sm" />
                      </div>
                      <div dir="ltr" className="mt-4 font-display text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums text-foreground">{nf(m.value)}</div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{isRtl ? m.labelAr : m.labelEn}</p>
                    </div>
                  );
                })}
                {money.map((m) => (
                  <div key={m.labelEn} className="rounded-2xl border border-border/60 bg-card p-5 shadow-[0_1px_2px_rgba(16,40,34,0.05),0_10px_24px_-12px_rgba(16,40,34,0.12)]">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-[hsl(38_55%_48%)]/12 text-[hsl(38_55%_40%)] dark:text-[hsl(44_96%_64%)]"><m.icon className="h-5 w-5" aria-hidden /></span>
                    <div dir="ltr" className="mt-4 font-display text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums text-foreground">{m.value}</div>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{isRtl ? m.labelAr : m.labelEn}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ── Impact by sector (verified outcomes) ─────────────────────── */}
        <section className="py-12 sm:py-16 bg-muted/20 border-b border-border/40" data-testid="impact-sectors">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader
              eyebrow={isRtl ? "حسب القطاع" : "By sector"}
              title={isRtl ? "الأثر المُسلَّم لكل قطاع" : "Delivered impact per sector"}
              subtitle={isRtl ? "من نتائج الحالات الموثَّقة والمختومة على السجلّ — لا تقديرات." : "From verified case outcomes sealed on the ledger — not estimates."}
              noReveal
            />
            {sectors == null ? (
              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
                {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-28 rounded-2xl border border-border/50 bg-muted/30 rc-shimmer" />)}
              </div>
            ) : sectors.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-dashed border-border/60 bg-card py-12 text-center">
                <Layers className="mx-auto h-8 w-8 text-muted-foreground/50" aria-hidden />
                <p className="mt-3 font-medium text-foreground">{isRtl ? "لا توجد نتائج قطاعية موثَّقة بعد" : "No verified sector outcomes yet"}</p>
                <p className="mt-1 mx-auto max-w-md text-sm text-muted-foreground">
                  {isRtl ? "يظهر الأثر هنا مقسّمًا حسب القطاع فور إغلاق أوّل الحالات بنتيجةٍ موثَّقة على السجلّ. نعرض الفراغ بصدق بدل ملئه بأرقام توضيحية." : "Sector impact appears here the moment the first cases close with a ledger-verified outcome. We show the gap honestly rather than fill it with illustrative numbers."}
                </p>
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sectors.map((s) => {
                  const meta = SECTOR_META[s.sector] ?? { ar: s.sector, en: s.sector, icon: Layers };
                  const Icon = meta.icon;
                  return (
                    <div key={s.sector} className="rounded-2xl border border-border/60 bg-card p-5">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden /></span>
                        <span className="font-display text-lg font-semibold text-foreground">{isRtl ? meta.ar : meta.en}</span>
                      </div>
                      <div className="mt-4 flex items-baseline gap-4">
                        <div dir="ltr"><span className="font-display text-2xl font-semibold tabular-nums text-foreground">{nf(s.needsMet)}</span><span className="ms-1 text-xs text-muted-foreground">{isRtl ? "حاجة لُبِّيت" : "needs met"}</span></div>
                        {s.valueUsd > 0 && <div dir="ltr" className="text-sm font-medium text-[hsl(38_55%_40%)] dark:text-[hsl(44_96%_64%)]">{usd(s.valueUsd)}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* ── Donation journey (how the impact is produced) ────────────── */}
        <section className="py-12 sm:py-16 border-b border-border/40" data-testid="impact-journey">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader eyebrow={isRtl ? "تتبّع دولارك" : "Trace your dollar"} title={isRtl ? "من التبرّع إلى نتيجةٍ موقَّعة" : "From donation to a signed outcome"} noReveal />
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {JOURNEY.map((s) => {
                const Icon = s.icon;
                return (
                  <div key={s.num} className="relative flex flex-col items-start rounded-2xl border border-border/60 bg-card p-5">
                    <span className="font-mono text-xs font-semibold text-primary/60">{s.num}</span>
                    <span className="mt-2 grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden /></span>
                    <h3 className="mt-3 font-display text-base font-semibold text-foreground">{isRtl ? s.ar : s.en}</h3>
                    <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{isRtl ? s.arD : s.enD}</p>
                  </div>
                );
              })}
            </div>
            <div className="mt-8">
              <Button asChild size="lg" className="h-12 px-7 text-base font-semibold">
                <Link href="/transparency" data-testid="impact-transparency">{isRtl ? "شاهد لوحة الشفافية الكاملة" : "See the full transparency dashboard"}<Arrow className="ms-1.5 h-4 w-4" aria-hidden /></Link>
              </Button>
            </div>
          </div>
        </section>

        {/* ── Close ────────────────────────────────────────────────────── */}
        <section className="canvas-deep py-14 sm:py-16" data-testid="impact-closing">
          <div className="mx-auto max-w-3xl px-5 sm:px-8 text-center">
            <h2 className="text-display-3 text-[hsl(40_30%_96%)] text-balance">{isRtl ? "خلف كل رقمٍ، اسمٌ نحفظه." : "Behind every number, a name we keep."}</h2>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg" className="h-12 px-7 text-base font-semibold bg-[hsl(40_30%_96%)] text-[hsl(196_46%_8%)] hover:bg-white">
                <Link href="/ledger"><ScrollText className="me-1.5 h-4 w-4" aria-hidden />{isRtl ? "السجلّ العلني" : "The public ledger"}</Link>
              </Button>
              <Link href="/support" className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(40_25%_94%)]/75 underline-offset-4 hover:text-white hover:underline">{isRtl ? "ادعم الأثر" : "Support the impact"}<Arrow className="h-4 w-4" aria-hidden /></Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
