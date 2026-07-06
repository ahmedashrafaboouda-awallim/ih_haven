import React, { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import TrustStrip from "@/components/TrustStrip";
import HonestyBadge from "@/components/HonestyBadge";
import FeaturedBridgeShowcase from "@/components/sections/FeaturedBridgeShowcase";
import EcosystemSection from "@/components/sections/EcosystemSection";
import GazaMotif from "@/components/brand/GazaMotif";
import { TrustBar } from "@/components/ui/trust-bar";
import IntelligenceSystemSection from "@/components/home/IntelligenceSystemSection";
import HumanitarianSuiteSection from "@/components/home/HumanitarianSuiteSection";
import GlobalCommandHUD from "@/components/home/GlobalCommandHUD";
import GlobalMetricsSection from "@/components/home/GlobalMetricsSection";
import TechComparisonSection from "@/components/home/TechComparisonSection";
import TestimonialsSection from "@/components/home/TestimonialsSection";
import StoriesSection from "@/components/home/StoriesSection";
import PartnershipCTASection from "@/components/home/PartnershipCTASection";
import FieldPhotoCard from "@/components/home/FieldPhotoCard";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { SurfaceCard } from "@/components/ui/surface-card";
import { LedgerPulse } from "@/components/ui/ledger-pulse";
import { FeatureCard } from "@/components/ui/feature-card";
import { SectionHeader } from "@/components/ui/section-header";
import { SplitFeature } from "@/components/ui/split-feature";
import { usePrefersReducedMotion, useCountUpAll } from "@/hooks/useMotion";
import { useLanguage } from "@/lib/i18n";
import {
  ArrowRight,
  ArrowLeft,
  Mic,
  Activity,
  MapPin,
  ShieldCheck,
  HeartHandshake,
  FileText,
  Users,
  ClipboardList,
  Heart,
  Newspaper,
  Calendar,
  HandHeart,
  Handshake,
  Network,
  HeartPulse,
  Mail,
  Feather,
  Building2,
  HandCoins,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
// Normalize BASE so it always ends with a single slash, matching Vite's
// standard contract but defensive against any deploy where BASE_PATH was
// supplied without a trailing slash.
const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const HERO_IMG = `${BASE}home/hero.webp`;
const CLOSING_IMG = `${BASE}home/closing.webp`;
const STATE_IMG = `${BASE}about/hero.webp`;
const RESPONDERS_IMG = `${BASE}partners/audience-responders.webp`;
const LEDGER_IMG = `${BASE}partners/audience-public.webp`;

type SitRepLite = {
  cases: { newToday: number; inProgress: number };
  martyrs: { totalVerified: number; addedToday: number };
  medical: { criticalOpen: number; totalOpen: number };
  services: { totalActive: number };
};

// TEMP_SEED — display when live API is unreachable (labeled as demo)
const FALLBACK_SITREP: SitRepLite = {
  cases: { newToday: 47, inProgress: 312 },
  martyrs: { totalVerified: 45338, addedToday: 23 },
  medical: { criticalOpen: 28, totalOpen: 156 },
  services: { totalActive: 34 },
};

function useSitrep() {
  const [data, setData] = useState<SitRepLite | null>(null);
  // Honesty: track when the figures are the demonstration fallback (API
  // unreachable) so the UI never presents seed numbers as live/verified truth.
  const [isFallback, setIsFallback] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => {
      fetch(`${API_BASE}/sitrep/today`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j: SitRepLite | null) => {
          if (alive && j) { setData(j); setIsFallback(false); }
          // TEMP_SEED — use fallback when API returns null
          else if (alive && !j) { setData(FALLBACK_SITREP); setIsFallback(true); }
        })
        .catch(() => {
          // TEMP_SEED — use fallback on network error
          if (alive) { setData(FALLBACK_SITREP); setIsFallback(true); }
        });
    };
    load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return { data, isFallback };
}

// --- Live impact stats (real counts from /api/public-stats/impact) -----------
type ImpactMetric = {
  id: string;
  value: number;
  icon: string;
  labelAr: string;
  labelEn: string;
};

function useImpactStats() {
  const [metrics, setMetrics] = useState<ImpactMetric[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => {
      fetch(`${API_BASE}/public-stats/impact`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { metrics?: ImpactMetric[] } | null) => {
          if (alive && j?.metrics) setMetrics(j.metrics);
        })
        .catch(() => {
          // On failure we intentionally keep `null` → the ticker shows a
          // skeleton rather than fabricating figures.
        });
    };
    load();
    const id = setInterval(load, 120_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return metrics;
}

function ArrowEnd({ className = "" }: { className?: string }) {
  const { dir } = useLanguage();
  return dir === "rtl" ? (
    <ArrowLeft className={`h-4 w-4 ${className}`} aria-hidden />
  ) : (
    <ArrowRight className={`h-4 w-4 ${className}`} aria-hidden />
  );
}

function Hero() {
  const { t, isRtl } = useLanguage();
  const { data: sitrep, isFallback } = useSitrep();
  const heroRef = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();

  // Signature "living-system" motion: as the hero scrolls out, the decorative
  // ambient glow drifts up a few % (a single rAF-throttled scroll listener writes
  // --rc-hero-scroll 0→1; the actual transform lives in CSS, gated behind BOTH
  // prefers-reduced-motion AND html.a11y-reduced-motion). Decorative-only — no
  // layout/content/contrast impact; nothing animates if motion is reduced.
  useEffect(() => {
    if (reduced) return;
    if (typeof document !== "undefined" && document.documentElement.classList.contains("a11y-reduced-motion")) return;
    const el = heroRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const h = el.offsetHeight || 1;
        const p = Math.min(Math.max(window.scrollY / h, 0), 1);
        el.style.setProperty("--rc-hero-scroll", String(p));
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduced]);

  return (
    <section
      ref={heroRef}
      className="hero-grain relative isolate flex overflow-hidden border-b border-white/10 bg-[hsl(196_46%_8%)] min-h-[100svh]"
      data-testid="home-hero"
    >
      {/* "The Register" — one cinematic documentary frame. The image leads; a
          two-layer scrim (vertical lift + directional darken on the text side)
          keeps cream type legible without touching image opacity (AA caveat). */}
      <div
        aria-hidden
        className="absolute inset-0 -z-20 bg-cover bg-[position:50%_42%] sm:bg-center hero-kenburns"
        style={{ backgroundImage: `url(${HERO_IMG})` }}
      />
      {/* Scrim A — vertical, lifts the lower text zone to AA */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(to top, hsl(196 46% 5% / 0.92) 0%, hsl(196 46% 6% / 0.80) 28%, hsl(196 46% 7% / 0.34) 56%, transparent 100%)",
        }}
      />
      {/* Scrim B — directional, darkens the start side where the column sits (RTL-swapped) */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          background: isRtl
            ? "linear-gradient(to left, hsl(196 46% 5% / 0.55) 0%, transparent 60%)"
            : "linear-gradient(to right, hsl(196 46% 5% / 0.55) 0%, transparent 60%)",
        }}
      />
      {/* Dignified GazaMotif — a whisper of map/document/infrastructure, over the
          scrims but well below the content so it never fights the headline (AA). */}
      <div aria-hidden className="absolute inset-0 -z-[5] pointer-events-none opacity-70">
        <GazaMotif variant="background" className="h-full w-full text-[hsl(40_30%_90%)]" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 flex flex-col justify-center py-24 sm:py-28">
        <div className="max-w-[44rem] me-auto flex flex-col items-start text-start">

          {/* Eyebrow — cream, hairline, no fill (gold is rationed to the figure only) */}
          <Reveal delay={0}>
            <span
              className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[hsl(40_30%_92%)]/85 ${isRtl ? "tracking-normal" : "tracking-[0.26em]"}`}
              data-testid="hero-eyebrow"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[hsl(40_30%_92%)]/85" aria-hidden />
              {isRtl ? "مؤسّسة موثَّقة · وُلدت في غزّة" : "A verified institution · born in Gaza"}
            </span>
          </Reveal>

          {/* Headline — cream Fraunces, scaled up to COMMAND the frame, revealed
              with a cinematic clip-mask (the "wow" entrance, reduced-motion gated). */}
          <h1
            className={`mt-7 hero-clip-reveal font-display font-semibold text-[hsl(40_30%_96%)] text-balance text-[clamp(2.9rem,7.8vw,6.75rem)] whitespace-pre-line drop-shadow-[0_2px_28px_rgba(0,0,0,0.5)] ${isRtl ? "leading-[1.32]" : "leading-[1.0] tracking-[-0.04em]"}`}
            data-testid="hero-title"
          >
            {isRtl ? "رحمةٌ تُقاس،\nلا تُقال." : "Mercy you can audit,\nnot just trust."}
          </h1>

          {/* Subhead — one sentence, cream/72 */}
          <Reveal delay={0.16}>
            <p
              className="mt-5 max-w-[40rem] text-[15px] sm:text-base leading-relaxed text-[hsl(40_25%_94%)]/75 text-pretty"
              data-testid="hero-subtitle"
            >
              {isRtl
                ? "كلّ اسمٍ نحفظه وكلّ مساعدةٍ نوصلها مُسجَّلٌ على سجلٍّ علنيٍّ لا يُمحى — لتطمئنّ، وتتحقّق بنفسك."
                : "Every name we hold and every act of aid is recorded on a public ledger that cannot be erased — so you can be comforted, and verify it yourself."}
            </p>
          </Reveal>

          {/* Proof — the spine. The ONE gold moment: live figure + honesty guard + verify */}
          <Reveal delay={0.24} className="mt-9 flex w-full max-w-[40rem] flex-col gap-3">
            <span className="h-px w-16 origin-[inline-start] bg-[hsl(44_96%_64%)]/35 rc-bar-grow" aria-hidden />
            <div className="flex items-baseline gap-3 flex-wrap" data-testid="hero-magnitude">
              <span
                dir="ltr"
                className="font-display font-semibold tabular-nums leading-none tracking-[-0.03em] text-[hsl(44_96%_64%)] text-[clamp(2.75rem,5vw,4rem)] drop-shadow-[0_2px_18px_rgba(0,0,0,0.4)]"
              >
                {sitrep?.martyrs.totalVerified != null
                  ? sitrep.martyrs.totalVerified.toLocaleString("en-US")
                  : "—"}
              </span>
              <span className="inline-flex items-center gap-2 self-center">
                {!isFallback && <span className="hero-live-dot" aria-hidden />}
                <span className={`max-w-[15rem] text-start font-mono text-[11px] font-semibold uppercase leading-tight text-[hsl(40_30%_92%)]/72 ${isRtl ? "tracking-normal" : "tracking-[0.2em]"}`}>
                  {isFallback
                    ? (isRtl ? "رقم توضيحي — بيانات غير حيّة" : "demonstration figure — not live data")
                    : (isRtl ? "اسمٌ موثَّقٌ على السجلّ السياديّ" : "verified names on the sovereign ledger")}
                </span>
              </span>
              {!isFallback && (
                <Link
                  href="/ledger"
                  data-testid="hero-verify"
                  className={`inline-flex items-center gap-1 font-mono text-[11px] text-[hsl(40_30%_92%)]/60 underline-offset-4 hover:text-[hsl(44_96%_70%)] hover:underline ${isRtl ? "tracking-normal" : "tracking-[0.16em]"}`}
                >
                  {isRtl ? "عاين السجلّ" : "inspect the ledger"}
                  <ArrowEnd className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </Reveal>

          {/* CTA — one cream-solid king + a quiet ghost (no gold, no second button) */}
          <Reveal delay={0.3} className="mt-9 flex w-full max-w-[40rem] flex-col sm:flex-row items-stretch sm:items-center gap-3" data-testid="hero-ctas">
            <Button
              asChild
              size="lg"
              className="h-14 px-9 text-base font-semibold bg-[hsl(40_30%_96%)] text-[hsl(196_46%_8%)] hover:bg-white shadow-lg shadow-black/25"
            >
              <Link href="/request-aid" data-testid="cta-request">
                <span>{isRtl ? "اطلب المساعدة الآن" : "Request aid now"}</span>
                <ArrowEnd className="ms-1" />
              </Link>
            </Button>
            <Link
              href="/about"
              data-testid="cta-howitworks"
              className="inline-flex items-center justify-center gap-1.5 h-14 sm:h-auto sm:px-1 text-sm font-medium text-[hsl(40_25%_94%)]/75 underline-offset-4 hover:text-white hover:underline"
            >
              {isRtl ? "كيف تعمل بنّاؤو فلسطين" : "How Rahma Care works"}
              <ArrowEnd className="h-4 w-4" />
            </Link>
          </Reveal>

          {/* Institutional footing — the platform's OWN honest, verifiable properties
              (not borrowed partner logos). Text marks only. */}
          <Reveal delay={0.36} className="mt-12">
            <div
              className={`flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-medium uppercase text-[hsl(40_25%_94%)]/55 ${isRtl ? "tracking-normal" : "tracking-[0.14em]"}`}
              data-testid="hero-footing"
            >
              <LedgerPulse tone="onDark" />
              <span aria-hidden className="text-white/25">·</span>
              <span>{isRtl ? "مراجعةٌ بشرية" : "Human-reviewed"}</span>
              <span aria-hidden className="text-white/25">·</span>
              <span>{isRtl ? "تدقيقٌ مستقل" : "Independently auditable"}</span>
            </div>
          </Reveal>
        </div>
      </div>
      {/* Calm scroll cue — a single hairline chevron, gentle slow pulse (no bounce) */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center">
        <svg className="h-5 w-5 text-[hsl(40_30%_92%)]/35 motion-safe:animate-pulse [animation-duration:2.4s]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </section>
  );
}

type LatestBrief = {
  id: string;
  briefDate: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  martyrsToday: number;
  injuredToday: number;
  displacedToday: number;
  publishedAt: string | null;
};

function useLatestBrief() {
  const [data, setData] = useState<LatestBrief | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/daily-briefs/public/latest`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (alive && j && j.ok && j.brief) setData(j.brief as LatestBrief);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return data;
}

// One refined "From Gaza" section replacing the four stacked full-width gradient
// strips (DailyBrief/Letters/Voices/Bridges) — kills the repetition fatigue.
function FromGazaSection() {
  const { isRtl } = useLanguage();
  const brief = useLatestBrief();
  const letters = useLettersStats();
  const voices = useVoicesStats();
  const bridges = useBridgesStats();
  const fmt = (n: number) => n.toLocaleString(isRtl ? "ar-EG" : "en-US");

  const tiles: React.ReactNode[] = [];
  if (brief) tiles.push(<DailyBriefTile key="brief" brief={brief} />);
  if (letters)
    tiles.push(
      <GazaTile
        key="letters"
        href="/letters-to-gaza"
        icon={Mail}
        eyebrow={isRtl ? "رسائل إلى غزّة" : "Letters to Gaza"}
        title={isRtl ? "كَلِماتٌ مِن العالَم لِأَهل غَزّة" : "Words from the world for Gaza"}
        statline={
          isRtl
            ? `${fmt(letters.totalApproved)} رسالة · ${fmt(letters.countries)} بَلَد · ${fmt(letters.totalEchoes)} صَدى`
            : `${fmt(letters.totalApproved)} letters · ${fmt(letters.countries)} countries · ${fmt(letters.totalEchoes)} echoes`
        }
        cta={isRtl ? "اكتُب رسالتك" : "Write your letter"}
      />,
    );
  if (voices)
    tiles.push(
      <GazaTile
        key="voices"
        href="/voices-from-gaza"
        icon={Feather}
        eyebrow={isRtl ? "أصوات من غزّة" : "Voices from Gaza"}
        title={isRtl ? "شهاداتٌ مُتحقَّقٌ منها من الميدان" : "Verified testimonies from inside"}
        statline={
          isRtl
            ? `${fmt(voices.totalApproved)} صوت · ${fmt(voices.governorates)}/5 محافظات · ${fmt(voices.totalViews)} مستمع`
            : `${fmt(voices.totalApproved)} voices · ${fmt(voices.governorates)}/5 governorates · ${fmt(voices.totalViews)} listeners`
        }
        cta={isRtl ? "أصغِ إليهم" : "Listen to them"}
      />,
    );
  if (bridges)
    tiles.push(
      <GazaTile
        key="bridges"
        href="/bridge-of-solidarity"
        icon={Handshake}
        eyebrow={isRtl ? "جِسر التضامُن" : "Solidarity Bridge"}
        title={isRtl ? "رسالةٌ من العالَم تُلاقي صوتًا من غزّة" : "Where the world's letters meet Gaza's voices"}
        statline={
          isRtl
            ? `${fmt(bridges.totalApproved)} جسر · ${fmt(bridges.topCountries.length)} دولة · ${fmt(bridges.approvedToday)} اليوم`
            : `${fmt(bridges.totalApproved)} bridges · ${fmt(bridges.topCountries.length)} countries · ${fmt(bridges.approvedToday)} today`
        }
        cta={isRtl ? "ابنِ جسرك" : "Build your bridge"}
      />,
    );

  // Nothing to show → render nothing (no empty header), matching the old
  // self-hiding strips.
  if (tiles.length === 0) return null;

  return (
    <section className="border-b border-border/40 bg-muted/20" data-testid="home-from-gaza">
      <div className="mx-auto max-w-6xl px-5 sm:px-8 py-10 sm:py-14">
        <Reveal className="mb-9 text-center">
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
            {isRtl ? "مِن غزّة" : "From Gaza"}
          </span>
          <h2 className="mt-2 text-display-3 text-foreground text-balance">
            {isRtl ? "أصوات ورسائل وتقارير من الميدان" : "Voices, letters, and reports from the ground"}
          </h2>
        </Reveal>
        <Reveal delay={0.08} className="grid gap-5 lg:grid-cols-3">
          {tiles}
        </Reveal>
      </div>
    </section>
  );
}

// Shared compact editorial tile for the From-Gaza streams.
function GazaTile({
  href,
  icon: Icon,
  eyebrow,
  title,
  statline,
  cta,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  eyebrow: string;
  title: string;
  statline: string;
  cta: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-2xl border border-card-border bg-card p-6 elevation-1 transition-all duration-300 hover:-translate-y-0.5 hover:elevation-3 hover:border-primary/30"
    >
      <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        {eyebrow}
      </div>
      <h3 className="mt-3 font-display text-lg font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
        {title}
      </h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{statline}</p>
      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
        {cta}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden />
      </span>
    </Link>
  );
}

function DailyBriefTile({ brief }: { brief: LatestBrief }) {
  const { isRtl } = useLanguage();
  const title = isRtl ? brief.titleAr : brief.titleEn;
  const summary = isRtl ? brief.summaryAr : brief.summaryEn;
  const dateLabel = (() => {
    try {
      const d = new Date(brief.briefDate + "T00:00:00Z");
      return d.toLocaleDateString(isRtl ? "ar-EG" : "en-GB", {
        weekday: "long",
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      });
    } catch {
      return brief.briefDate;
    }
  })();
  return (
    <Link
      href={`/daily-brief?id=${brief.id}`}
      className="group flex flex-col rounded-2xl border border-card-border bg-card p-6 sm:p-8 elevation-1 transition-all duration-300 hover:-translate-y-0.5 hover:elevation-3 hover:border-primary/30 lg:col-span-3"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <div className="inline-flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <Newspaper className="h-4 w-4" />
            </span>
            {isRtl ? "يوميّات غزّة — أحدث تقرير" : "Gaza Daily Brief — latest"}
            <span className="text-border">•</span>
            <Calendar className="h-3.5 w-3.5" />
            <span className="tabular-nums normal-case">{dateLabel}</span>
          </div>
          <h3 className="mt-3 font-display text-2xl sm:text-3xl font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
            {title}
          </h3>
          {summary && <p className="mt-2 text-sm sm:text-base text-muted-foreground line-clamp-2">{summary}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-muted-foreground tabular-nums">
            {brief.martyrsToday > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-destructive" />
                {brief.martyrsToday.toLocaleString(isRtl ? "ar-EG" : "en-US")} {isRtl ? "شهيدًا" : "martyred"}
              </span>
            )}
            {brief.injuredToday > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                {brief.injuredToday.toLocaleString(isRtl ? "ar-EG" : "en-US")} {isRtl ? "جريحًا" : "injured"}
              </span>
            )}
            {brief.displacedToday > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                {brief.displacedToday.toLocaleString(isRtl ? "ar-EG" : "en-US")} {isRtl ? "نازح" : "displaced"}
              </span>
            )}
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-primary">
          {isRtl ? "اقرأ التقرير الكامل" : "Read full brief"}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

function useLettersStats() {
  const [stats, setStats] = useState<{ totalApproved: number; countries: number; totalEchoes: number } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/letters/public/stats`)
      .then((r) => r.json())
      .then((j) => {
        if (alive && j?.ok) setStats(j.stats);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return stats && stats.totalApproved > 0 ? stats : null;
}

function useVoicesStats() {
  const [stats, setStats] = useState<{ totalApproved: number; totalViews: number; governorates: number } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/voices/public/stats`)
      .then((r) => r.json())
      .then((j) => {
        if (alive && j?.ok) setStats(j.stats);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return stats && stats.totalApproved > 0 ? stats : null;
}

function useBridgesStats() {
  const [stats, setStats] = useState<{ totalApproved: number; approvedToday: number; topCountries: { country: string }[]; governorateCounts: unknown[] } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/bridges/public/stats`)
      .then((r) => r.json())
      .then((j) => {
        if (alive && j?.ok) setStats(j.stats);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return stats && stats.totalApproved > 0 ? stats : null;
}

function Pillars() {
  const { isRtl } = useLanguage();
  const items: {
    icon: typeof Mic;
    motifTone: "primary" | "neutral";
    title: string;
    desc: string;
    cta: string;
    href: string;
    iconBg: string;
    testid: string;
  }[] = [
    {
      icon: Mic,
      motifTone: "primary",
      title: isRtl ? "أحتاج مساعدة الآن" : "I need aid now",
      desc: isRtl
        ? "اطلب بالصوت أو النص خلال 30 ثانية — بلا حساب، ويُراجِع كلَّ طلبٍ إنسان."
        : "Request by voice or text in 30 seconds — no account; a person reviews every request.",
      cta: isRtl ? "اطلب المساعدة" : "Request aid",
      href: "/request-aid/voice",
      iconBg: "bg-primary/15 text-primary",
      testid: "pillar-voice",
    },
    {
      icon: Activity,
      motifTone: "neutral",
      title: isRtl ? "أرني الواقع" : "Show me the reality",
      desc: isRtl
        ? "أرقامٌ وشهاداتٌ موثّقة من غزّة — لا دعاية."
        : "Verified figures and testimonies from Gaza — not propaganda.",
      cta: isRtl ? "شاهد الواقع" : "See the reality",
      href: "/gaza-reality",
      iconBg: "bg-foreground/10 text-foreground",
      testid: "pillar-reality",
    },
    {
      icon: MapPin,
      motifTone: "primary",
      title: isRtl ? "أبحث عن خدمة" : "I'm looking for a service",
      desc: isRtl
        ? "عيادات، ملاجئ، ماء، غذاء — موثّقة ومفتوحة الآن."
        : "Clinics, shelters, water, food — verified and open right now.",
      cta: isRtl ? "تصفّح الخدمات" : "Browse services",
      href: "/live-services",
      iconBg: "bg-primary/15 text-primary",
      testid: "pillar-services",
    },
  ];
  return (
    <section className="bg-background border-b border-border/40 py-16 sm:py-24" data-testid="pillars">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        {/* Movement 1 — the Definition: one sentence a human wrote (no gold, no card) */}
        <Reveal className="mx-auto max-w-3xl text-center">
          <span className="eyebrow-wide justify-center text-primary">
            {isRtl ? "ما هي بنّاؤو فلسطين" : "What Rahma Care is"}
          </span>
          <h2 className="mt-3 text-display-3 text-foreground text-balance">
            {isRtl ? "مؤسّسة موثَّقة للرعاية، وُلدت في غزّة:" : "A verified institution of care, born in Gaza:"}
            <span className="block text-foreground/55">
              {isRtl ? "سكينةٌ كملاذ، وبرهانٌ كمؤسّسة." : "comfort like a sanctuary, proof like an institution."}
            </span>
          </h2>
          <p className="mt-4 mx-auto max-w-xl text-base text-muted-foreground leading-relaxed text-pretty">
            {isRtl
              ? "لا نطلب منك أن تثق فحسب — نمنحك ما تتحقّق منه. ابدأ من حيث أنت الآن."
              : "We don't ask you to simply trust us — we give you something to verify. Begin from wherever you are."}
          </p>
          <span aria-hidden className="mt-7 mx-auto block h-px w-12 bg-border" />
        </Reveal>

        {/* Movement 2 — pathways named by the visitor's SITUATION, not product features */}
        <Reveal delay={0.08} className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <FeatureCard
                key={it.href}
                href={it.href}
                data-testid={it.testid}
                motif
                motifTone={it.motifTone}
                badge={<Icon className="h-6 w-6" aria-hidden />}
                badgeClassName={`${it.iconBg} ring-1 ring-white/40`}
                title={it.title}
                description={it.desc}
                cta={{ label: it.cta }}
              />
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}

function HowItWorks() {
  const { isRtl } = useLanguage();
  const steps = [
    { 
      icon: ClipboardList, 
      titleAr: "سجل احتياجك الميداني", 
      titleEn: "Register your need", 
      descAr: "سجل طلبك أو احتياجك الطبي أو التمويني إما كتابياً أو عبر رسالة صوتية خلال 30 ثانية بدون حساب.",
      descEn: "Register your medical, food, or general need either via form or via a quick 30s voice request." 
    },
    { 
      icon: ShieldCheck, 
      titleAr: "التحقق والمطابقة الذكية", 
      titleEn: "Verified & matched", 
      descAr: "يقوم نظام الذكاء الاصطناعي بمطابقة حالتك والتحقق من صدقيتها وربطها مع أقرب متطوع أو منظمة إنسانية.",
      descEn: "Our crisis logic analyzes and validates your case, routing it to the nearest volunteer or partner agency." 
    },
    { 
      icon: Heart, 
      titleAr: "توصيل واستلام المساعدة", 
      titleEn: "Aid delivered", 
      descAr: "يتم تسليم المعونة أو الإخلاء الطبي بشكل موثق بيومترياً وجغرافياً لضمان النزاهة التامة والتسجيل الآمن.",
      descEn: "Aid is securely distributed and biometrically signed on the ledger, establishing absolute delivery trust." 
    }
  ];

  return (
    <section className="py-12 sm:py-16 bg-muted/20 border-b border-border/40" data-testid="how-it-works">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <SectionHeader
          className="mb-12 sm:mb-16"
          eyebrow={isRtl ? "كيف يعمل النظام التكاملي" : "Sovereign Distribution Architecture"}
          title={isRtl ? "ثلاث خطوات فقط للوصول الآمن" : "How It Works in 3 Steps"}
        />

        {/* A numbered editorial timeline — a continuous spine with each step
            stepping off it, in place of yet another 3-card grid. */}
        <Reveal delay={0.08} className="relative">
          {/* Vertical spine (logical start side so it stays correct in RTL) */}
          <div
            aria-hidden
            className="absolute top-2 bottom-2 start-[26px] sm:start-[31px] w-px bg-border"
          />
          <ol className="space-y-10 sm:space-y-12">
            {steps.map((s, i) => {
              const Icon = s.icon;
              return (
                <li
                  key={i}
                  className="relative flex items-start gap-5 sm:gap-7"
                  data-testid={`how-step-${i + 1}`}
                >
                  {/* Node: numbered marker + icon */}
                  <div className="relative z-10 shrink-0">
                    <div className="grid h-[54px] w-[54px] sm:h-16 sm:w-16 place-items-center rounded-2xl border border-border/60 bg-card text-primary shadow-sm">
                      <Icon className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden />
                    </div>
                    <span className="absolute -top-2 ltr:-right-2 rtl:-left-2 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground text-xs font-bold shadow-md tabular-nums">
                      {i + 1}
                    </span>
                  </div>
                  <div className="pt-1.5 sm:pt-2.5">
                    <h3 className="font-display text-lg sm:text-xl font-semibold text-foreground tracking-tight">
                      {isRtl ? s.titleAr : s.titleEn}
                    </h3>
                    <p className="mt-2 max-w-xl text-sm sm:text-[15px] text-muted-foreground leading-relaxed text-pretty">
                      {isRtl ? s.descAr : s.descEn}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Reveal>
      </div>
    </section>
  );
}

function ForPartners() {
  const { t, dir } = useLanguage();
  const audiences = [
    { icon: HeartHandshake, key: "donor" },
    { icon: Users, key: "partner" },
    { icon: ClipboardList, key: "auditor" },
  ];
  return (
    <section className="py-12 sm:py-16 border-b border-border/40" data-testid="for-partners">
      <div className="mx-auto max-w-6xl px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <Reveal className="lg:col-span-5">
          <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-gold-foreground/80">
            {t("home.partners.eyebrow")}
          </p>
          <h2 className="mt-3 text-display-3 text-balance">
            {t("home.partners.title")}
          </h2>
          <p className="mt-5 text-lg text-muted-foreground leading-relaxed text-pretty">
            {t("home.partners.subtitle")}
          </p>
          <div className="mt-7 flex flex-col sm:flex-row gap-3">
            <Button asChild size="lg" className="h-12 px-6 font-semibold">
              <Link href="/partner" data-testid="cta-partner">
                {t("home.partners.cta.apply")}
                <ArrowEnd className="ms-1" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-6 font-semibold">
              <Link href="/protocol" data-testid="cta-protocol">
                <FileText className="me-2 h-4 w-4" aria-hidden />
                {t("home.partners.cta.protocol")}
              </Link>
            </Button>
          </div>
        </Reveal>
        {/* A single stacked editorial column of audiences (not another 3-up
            grid) — each one a quiet rule-separated row beside the pitch. */}
        <Reveal delay={0.08} className="lg:col-span-7">
          <SurfaceCard variant="elevated" className="p-0 divide-y divide-border/50 overflow-hidden">
            {audiences.map(({ icon: Icon, key }) => (
              <div
                key={key}
                className="group flex items-start gap-4 p-5 sm:p-6 transition-colors hover:bg-muted/30"
                data-testid={`audience-${key}`}
              >
                <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" aria-hidden />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-semibold tracking-tight">
                    {t(`home.partners.${key}.title` as const)}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground leading-relaxed text-pretty">
                    {t(`home.partners.${key}.desc` as const)}
                  </p>
                </div>
              </div>
            ))}
          </SurfaceCard>
        </Reveal>
      </div>
    </section>
  );
}

function ClosingCTA() {
  const { isRtl } = useLanguage();
  const { data: sitrep, isFallback } = useSitrep();
  const paths = [
    { href: "/request-aid", icon: HandHeart, title: isRtl ? "أحتاج مساعدة" : "I need help", sub: isRtl ? "اطلب المساعدة في ٣٠ ثانية" : "Request aid in 30 seconds" },
    { href: "/for-partners", icon: Building2, title: isRtl ? "أُدير منظمة" : "I run an organization", sub: isRtl ? "اندمج كشريك موثّق" : "Integrate as a verified partner" },
    { href: "/trust-room", icon: ShieldCheck, title: isRtl ? "أدعم وأموّل" : "I fund this work", sub: isRtl ? "تتبّع أثر كل تبرّع" : "Track every donation's impact" },
  ];
  return (
    <section
      className="relative isolate overflow-hidden py-20 sm:py-28 text-center"
      style={{ backgroundColor: "hsl(196 46% 7%)" }}
      data-testid="closing-cta"
      aria-labelledby="closing-heading"
    >
      {/* Photo + EXACTLY two scrims (mirror the hero; the gold-glow layer is gone) */}
      <div
        aria-hidden
        className="absolute inset-0 -z-20 bg-cover bg-[position:50%_60%]"
        style={{ backgroundImage: `url(${CLOSING_IMG})` }}
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(to top, hsl(196 46% 5% / 0.94) 0%, hsl(196 46% 6% / 0.82) 42%, hsl(196 46% 7% / 0.5) 100%)",
        }}
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse 62% 52% at 50% 48%, transparent 30%, hsl(196 46% 5% / 0.5) 100%)",
        }}
      />

      <div className="relative z-10 mx-auto max-w-3xl px-5 sm:px-8 flex flex-col items-center">
        <Reveal delay={0}>
          <span className={`eyebrow-wide justify-center text-[hsl(40_30%_92%)]/70 ${isRtl ? "tracking-normal" : ""}`}>
            {isRtl ? "الخلاصة" : "The resolve"}
          </span>
        </Reveal>
        <Reveal delay={0.08}>
          <h2
            id="closing-heading"
            className={`mt-3 font-display font-semibold text-[hsl(40_30%_96%)] text-balance text-[clamp(2rem,4.5vw,3.25rem)] ${isRtl ? "leading-[1.4]" : "leading-[1.1]"}`}
          >
            {isRtl ? "رحمةٌ تُقاس — وتُذكَر." : "Mercy that can be measured — and remembered."}
          </h2>
        </Reveal>
        <Reveal delay={0.16}>
          <p className="mt-4 max-w-2xl text-[15px] sm:text-base text-[hsl(40_25%_94%)]/72 leading-relaxed text-pretty">
            {isRtl
              ? "تنتهي الصفحة كما بدأت: بالصدق. كلّ اسمٍ حفظناه باقٍ على سجلٍّ لا يُمحى — رحمةٌ تُطمئن القلب، ويُمكن التحقّق منها باليد."
              : "The page ends where it began — in honesty. Every name we held stays on a ledger that cannot be erased: mercy that comforts the heart, and that your own hand can verify."}
          </p>
        </Reveal>

        {/* The ONE gold moment — the sacred figure, bookending the hero's */}
        <Reveal delay={0.24} className="mt-8 flex flex-col items-center gap-2">
          <span aria-hidden className="h-px w-14 origin-center bg-[hsl(44_96%_64%)]/35 rc-bar-grow" />
          <div className="flex items-baseline gap-3">
            <span
              dir="ltr"
              className="font-display font-semibold tabular-nums leading-none tracking-[-0.03em] text-[hsl(44_96%_64%)] text-[clamp(2.25rem,4.5vw,3.25rem)]"
            >
              {sitrep?.martyrs.totalVerified != null
                ? sitrep.martyrs.totalVerified.toLocaleString("en-US")
                : "—"}
            </span>
            <span className={`text-start font-mono text-[11px] font-semibold uppercase leading-tight text-[hsl(40_30%_92%)]/72 ${isRtl ? "tracking-normal" : "tracking-[0.2em]"}`}>
              {isFallback
                ? (isRtl ? "رقم توضيحي" : "demonstration figure")
                : (isRtl ? "اسمٌ نحفظه — بكرامة" : "names we keep — with dignity")}
            </span>
          </div>
        </Reveal>

        {/* Three calm cream paths — no gold, no arrows */}
        <div className="mt-9 grid w-full gap-3 sm:grid-cols-3 text-start" data-testid="closing-cta-paths">
          {paths.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              data-testid={`closing-path-${p.href.replace(/\//g, "")}`}
              className="group flex flex-col items-start gap-1.5 rounded-2xl border border-white/15 bg-white/[0.06] p-5 backdrop-blur transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/10 hover:border-white/30"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-[hsl(40_30%_92%)]">
                <p.icon className="h-5 w-5" />
              </span>
              <span className="mt-1 font-display text-base font-semibold text-[hsl(40_30%_96%)]">{p.title}</span>
              <span className="text-xs leading-relaxed text-[hsl(40_25%_94%)]/60">{p.sub}</span>
            </Link>
          ))}
        </div>

        {/* Honest footing — bookends the hero's footing line */}
        <Reveal delay={0.36} className="mt-10">
          <div className={`flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] font-medium uppercase text-[hsl(40_25%_94%)]/55 ${isRtl ? "tracking-normal" : "tracking-[0.14em]"}`}>
            <span>{isRtl ? "سجلٌّ علنيّ" : "Public ledger"}</span>
            <span aria-hidden className="text-white/25">·</span>
            <span>{isRtl ? "مراجعةٌ بشرية" : "Human-reviewed"}</span>
            <span aria-hidden className="text-white/25">·</span>
            <span>{isRtl ? "تدقيقٌ مستقل" : "Independently auditable"}</span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function SurvivalBanner() {
  const { isRtl } = useLanguage();
  return (
    <section
      className="border-b border-border bg-muted/40"
      data-testid="survival-banner"
      role="region"
      aria-label={isRtl ? "وصول الأزمة" : "Crisis access"}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-8 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center">
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
          <span className="absolute inline-flex h-full w-full rounded-full bg-[hsl(var(--gold))] opacity-40 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[hsl(var(--gold))]" />
        </span>
        <p className="text-sm leading-tight text-foreground/80">
          {isRtl
            ? "بِأَزمة الآن؟ اطلب صوتيًّا بأقلّ من ٣٠ ثانية — بدون تسجيل."
            : "In crisis now? Send a 30-second voice request — no sign-in."}
        </p>
        <Link
          href="/request-aid/voice"
          data-testid="survival-cta-voice"
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          <Mic className="h-3.5 w-3.5" aria-hidden />
          <span>{isRtl ? "اطلب صوتيًّا" : "Voice request"}</span>
        </Link>
        <Link
          href="/request-aid"
          data-testid="survival-cta-form"
          className="hidden sm:inline-flex shrink-0 items-center gap-1 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {isRtl ? "أو بالنموذج" : "or by form"}
        </Link>
      </div>
    </section>
  );
}

// The hero's headline figure — real "people reached" count with a verified
// trust line, replacing the old hardcoded "2,847" pulse-gradient placeholder.
function HeroImpactBadge() {
  const { isRtl } = useLanguage();
  const data = useImpactStats();
  const metric =
    (data ?? []).find((m) => m.id === "people_reached" && m.value > 0) ??
    (data ?? []).find((m) => m.value > 0) ??
    null;
  const counted = useCountUpAll(metric ? [metric.value] : []);

  if (!metric) {
    return (
      <div className="mt-8 inline-flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-7 py-3.5 backdrop-blur-sm">
        <span className="h-8 w-44 rounded-md bg-white/10 rc-shimmer" />
        <span className="h-3 w-28 rounded bg-white/5 rc-shimmer" />
      </div>
    );
  }

  return (
    <div className="mt-8 inline-flex flex-col items-center rounded-2xl border border-[hsl(42_92%_60%)]/25 bg-white/[0.04] px-7 py-3.5 backdrop-blur-sm">
      <div className="flex items-baseline gap-2 font-display tracking-tight">
        <span className="text-3xl font-extrabold tabular-nums text-[hsl(44_96%_64%)] sm:text-4xl">
          {(counted[0] ?? 0).toLocaleString("en-US")}
        </span>
        <span className="text-base font-bold text-white/90 sm:text-lg">
          {isRtl ? metric.labelAr : metric.labelEn}
        </span>
      </div>
      <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-white/70">
        <ShieldCheck className="h-3 w-3 text-[hsl(44_96%_64%)]" aria-hidden />
        {isRtl ? "موثّق على السجل السيادي" : "Verified on sovereign ledger"}
      </div>
    </div>
  );
}

// lucide icon names returned by /api/public-stats/impact → components.
const IMPACT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Users,
  HandHeart,
  ClipboardList,
  Handshake,
  Network,
  HeartPulse,
};

function ImpactCounterStrip() {
  const { isRtl } = useLanguage();
  const data = useImpactStats();

  // Only advertise metrics that actually have a value — never show a "0".
  const visible = (data ?? []).filter((m) => m.value > 0);
  const counted = useCountUpAll(visible.map((m) => m.value));
  const heading = isRtl ? "الأثر الموثّق" : "Verified impact";

  // Loading / unreachable → dignified skeleton on the same deep canvas.
  if (!data || visible.length === 0) {
    return (
      <section
        aria-label={heading}
        className="canvas-deep relative w-full overflow-hidden py-12 sm:py-16"
        data-testid="impact-strip"
      >
        <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8">
          <div className="grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-3" aria-hidden>
                <span className="h-11 w-11 rounded-xl bg-white/10 rc-shimmer" />
                <span className="h-12 w-28 rounded-lg bg-white/10 rc-shimmer" />
                <span className="h-3 w-24 rounded-md bg-white/5 rc-shimmer" />
              </div>
            ))}
          </div>
        </div>
        <span className="sr-only">{isRtl ? "جارٍ تحميل مؤشرات الأثر…" : "Loading impact metrics…"}</span>
        <ProofLoopLinks />
      </section>
    );
  }

  // A MONUMENTAL impact band — the "we are infrastructure, not a flyer"
  // statement, right after the hero: huge gold figures on the deep canvas.
  return (
    <section
      aria-label={heading}
      className="canvas-deep relative w-full overflow-hidden py-12 sm:py-16"
      data-testid="impact-strip"
    >
      <div className="ambient-glow" aria-hidden />
      <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8">
        <div className="text-center">
          <span className="eyebrow-wide text-[hsl(44_96%_66%)]">{heading}</span>
        </div>
        <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-4">
          {visible.slice(0, 4).map((m, idx) => {
            const Icon = IMPACT_ICONS[m.icon] ?? Heart;
            return (
              <div key={m.id} className="flex flex-col items-center text-center">
                <span className="mb-4 grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[hsl(42_92%_60%)]/12 text-[hsl(44_96%_64%)] ring-1 ring-[hsl(42_92%_60%)]/25">
                  <Icon className="h-5 w-5" />
                </span>
                <span
                  dir="ltr"
                  className="font-display font-bold tabular-nums leading-none tracking-tight text-[hsl(44_96%_64%)] text-[clamp(2.5rem,5.5vw,4.25rem)] drop-shadow-[0_2px_20px_rgba(0,0,0,0.4)]"
                >
                  {(counted[idx] ?? 0).toLocaleString("en-US")}
                </span>
                <span className="mt-3 max-w-[13rem] text-xs font-semibold uppercase leading-snug tracking-[0.16em] text-[hsl(40_36%_88%)]/80">
                  {isRtl ? m.labelAr : m.labelEn}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <ProofLoopLinks />
    </section>
  );
}

// The donor proof loop — closes the trust circle that the verified-impact band
// opens: it states the figures, then offers the two ways to follow a gift all
// the way to a signed outcome. Sits on the same dark teal canvas as the band;
// light-on-dark for AA. Purely additive presentational links.
function ProofLoopLinks() {
  const { isRtl } = useLanguage();
  const links = [
    {
      href: "/your-impact",
      icon: HandHeart,
      label: isRtl ? "تتبّع تبرّعك" : "Track your gift",
    },
    {
      href: "/transparency",
      icon: HandCoins,
      label: isRtl ? "إلى أين تذهب التبرّعات" : "Where every gift goes",
    },
    {
      href: "/ledger",
      icon: ShieldCheck,
      label: isRtl ? "تحقّق على السجلّ العلنيّ" : "Verify on the public ledger",
    },
    {
      href: "/support",
      icon: Heart,
      label: isRtl ? "ادعم الاستجابة" : "Support the response",
    },
  ];
  return (
    <div className="relative z-20 mt-4 flex flex-col items-center gap-2.5 px-6 sm:flex-row sm:justify-center sm:gap-3">
      <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[hsl(40_36%_88%)]/55">
        {isRtl ? "كلّ هديّة قابلة للتتبّع" : "Every gift is traceable"}
      </span>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            data-testid={`proof-loop-${l.href.replace(/\//g, "")}`}
            className="group inline-flex items-center gap-1.5 rounded-full border border-[hsl(42_92%_60%)]/25 bg-white/[0.06] px-3.5 py-1.5 text-[12px] font-semibold text-[hsl(40_36%_88%)] backdrop-blur transition-colors hover:border-[hsl(42_92%_60%)]/45 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(44_96%_64%)]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(196_46%_8%)]"
          >
            <l.icon className="h-3.5 w-3.5 text-[hsl(44_96%_64%)]" aria-hidden />
            {l.label}
            <ArrowEnd className="opacity-60 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
          </Link>
        ))}
      </div>
    </div>
  );
}

// Documentary strip — closes the "visual documentation" gap using the project's
// own field imagery (voice + coordination), told the full-bleed way: photo + tag
// + bold title over a bottom scrim. FieldPhotoCard is asset-ready, so swapping in
// newer photos is a one-line change. Sits in the dark flow just before the light
// partners band, so the dark→light rhythm is preserved.
function FieldDocumentary() {
  const { isRtl } = useLanguage();
  return (
    <section
      className="relative bg-[hsl(196_46%_7%)] border-b border-white/10 overflow-hidden"
      style={{ paddingBlock: "clamp(3.5rem, 8vh, 6rem)" }}
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <Reveal className="mb-8 max-w-2xl">
          <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-[hsl(44_96%_64%)]">
            {isRtl ? "من الميدان" : "From the ground"}
          </span>
          <h2
            className="mt-3 font-display font-bold text-white"
            style={{ fontSize: "clamp(1.6rem, 3.4vw, 2.4rem)", letterSpacing: "-0.02em", lineHeight: 1.15 }}
          >
            {isRtl ? "صوتٌ يُسجَّل. خريطةٌ تُرسَم. أثرٌ يُوثَّق." : "A voice recorded. A map drawn. An impact logged."}
          </h2>
        </Reveal>
        <div className="grid gap-5 sm:grid-cols-2">
          <FieldPhotoCard
            image={`${BASE}home/voice.webp`}
            category={isRtl ? "أصوات ورسائل" : "Voices & letters"}
            title={isRtl ? "أصواتٌ من غزّة، تُسجَّل وتُصان" : "Gaza's voices, recorded and kept"}
            description={isRtl ? "كلّ رسالة وكلّ صوت يُوثَّق على سجلٍّ يمكن تدقيقه." : "Every message and voice, logged on an auditable record."}
            href="/voices-from-gaza"
            isRtl={isRtl}
          />
          <FieldPhotoCard
            image={`${BASE}home/services.webp`}
            category={isRtl ? "تنسيق العمليات" : "Field coordination"}
            title={isRtl ? "تنسيقٌ ميدانيّ، محافظةً بمحافظة" : "Coordination, governorate by governorate"}
            description={isRtl ? "من الخريطة إلى التسليم — كلّ خطوة موثّقة." : "From the map to delivery — every step documented."}
            href="/protocol"
            isRtl={isRtl}
          />
        </div>
      </div>
    </section>
  );
}

const PARTNER_TYPE_AR: Record<string, string> = { un_body: "هيئة أُممية", ngo: "منظمة غير حكومية", charity: "جمعية خيرية", hospital: "مستشفى", clinic: "عيادة", government: "جهة حكومية", community_kitchen: "تكية خيرية", shelter: "مركز إيواء", logistics: "لوجستيات", other: "منظمة موثَّقة" };
const PARTNER_TYPE_EN: Record<string, string> = { un_body: "UN body", ngo: "NGO", charity: "Charity", hospital: "Hospital", clinic: "Clinic", government: "Government", community_kitchen: "Community kitchen", shelter: "Shelter", logistics: "Logistics", other: "Verified org" };

function PartnerShowcase() {
  const { isRtl } = useLanguage();
  const [orgs, setOrgs] = useState<{ id: string; nameAr: string; nameEn: string; type: string }[]>([]);
  useEffect(() => {
    let alive = true;
    fetch("/api/orgs")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setOrgs(Array.isArray(d?.organizations) ? d.organizations : []); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Real verified orgs only — no fabricated partner names (previously this
  // marquee hardcoded MSF/UNRWA/etc. as "partners", which they are not).
  const partners = orgs.map((o) => ({
    name: isRtl ? o.nameAr : o.nameEn,
    type: isRtl ? (PARTNER_TYPE_AR[o.type] ?? "منظمة موثَّقة") : (PARTNER_TYPE_EN[o.type] ?? "Verified org"),
  }));

  // The one deliberate LIGHT band — a warm neutral break in the dark flow so the
  // page reads with rhythm (dark hero/metrics → light partners → dark state-of-
  // Gaza) instead of one continuous block. Forced-light regardless of theme;
  // content colors are set explicitly for AA on the light surface.
  return (
    <section className="py-14 bg-[hsl(40_20%_95%)] border-y border-black/[0.07] overflow-hidden">
      <Reveal className="mx-auto max-w-6xl px-5 sm:px-8 mb-6 text-center">
        <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-[hsl(158_54%_26%)]">
          {isRtl ? "شبكة المنظمات الموثَّقة" : "Verified organization network"}
        </span>
      </Reveal>
      {partners.length === 0 ? (
        <div className="mx-auto max-w-2xl px-5 text-center text-[13px] leading-relaxed text-[hsl(196_16%_42%)]">
          {isRtl ? "الشبكة تنمو — كلّ منظمة تظهر هنا بعد أن تُوثَّق فعليًّا." : "The network is growing — each organization appears here after it is actually verified."}
        </div>
      ) : (
      <div className="relative w-full overflow-hidden py-2 bg-gradient-to-r from-transparent via-black/[0.03] to-transparent">
        <div className="flex animate-marquee-right gap-6 items-center whitespace-nowrap">
          {[...partners, ...partners].map((partner, idx) => (
            <div
              key={idx}
              className="inline-flex items-center gap-3 bg-white border border-black/10 rounded-2xl px-5 py-3.5 shadow-sm hover:border-[hsl(158_54%_36%)]/40 transition-all cursor-pointer"
            >
              <div className="h-6 w-6 rounded-lg bg-[hsl(158_54%_26%)]/12 text-[hsl(158_54%_26%)] flex items-center justify-center font-bold text-xs shrink-0">
                {partner.name.charAt(0)}
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[hsl(196_46%_12%)] block truncate">{partner.name}</span>
                <span className="text-[9px] text-[hsl(196_16%_42%)] flex items-center gap-1 font-semibold uppercase tracking-wider mt-0.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[hsl(158_54%_36%)] shrink-0" />
                  {partner.type}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
      )}
    </section>
  );
}

// A single full-bleed dark "State of Gaza" interruption — the somber, honest
// counterweight to the optimistic impact metrics, and the page's designed
// emotional low point before the closing CTA lifts away from it. Static (no
// motion beyond the reduced-motion-gated reveal); uses the shared lit-canvas
// token language so it reads as one composition with the hero.
function StateOfGazaSection() {
  const { isRtl } = useLanguage();
  const { data: sitrep, isFallback } = useSitrep();
  const fig = (v: number | undefined) => (v != null ? v.toLocaleString("en-US") : "—");
  const items = [
    { v: sitrep?.medical.criticalOpen, label: isRtl ? "إخلاء طبّي حرج ينتظر" : "critical medical evacuations waiting" },
    { v: sitrep?.cases.inProgress, label: isRtl ? "عائلة تنتظر المساعدة" : "families still awaiting aid" },
    { v: sitrep?.martyrs.addedToday, label: isRtl ? "اسمٌ وُثّق اليوم" : "names verified today" },
  ];
  return (
    <section
      className="relative overflow-hidden py-12 sm:py-16 text-white isolate"
      data-testid="state-of-gaza"
      aria-labelledby="state-of-gaza-heading"
    >
      {/* Full-bleed image + heavy scrim — the second dark crescendo that brackets
          the page (hero opens dark, this closes dark before the CTA). */}
      <div
        aria-hidden
        className="absolute inset-0 -z-20 bg-cover bg-center"
        style={{ backgroundImage: `url(${STATE_IMG})` }}
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(to bottom, hsl(196 46% 5% / 0.9) 0%, hsl(196 46% 6% / 0.82) 45%, hsl(196 46% 4% / 0.95) 100%)",
        }}
      />
      <div className="ambient-glow" aria-hidden />
      <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8 text-center">
        {isFallback ? (
          <div className="inline-flex items-center justify-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.3em] text-white/70">
            {isRtl ? "بيانات توضيحية" : "Demonstration data"}
          </div>
        ) : (
          <div className="inline-flex items-center justify-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.3em] text-[hsl(44_96%_70%)]">
            <span className="relative flex h-2 w-2" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[hsl(44_96%_64%)] opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[hsl(44_96%_64%)]" />
            </span>
            {isRtl ? "الحجم الآن — بيانات حيّة" : "the scale right now — live"}
          </div>
        )}
        <h2 id="state-of-gaza-heading" className="mt-6 text-display-2 text-white text-balance">
          {isRtl ? "هذه ليست أرقامًا. هذه غزة الآن." : "These are not numbers. This is Gaza, now."}
        </h2>
        <div className="mt-14 grid grid-cols-1 gap-10 sm:grid-cols-3">
          {items.map((it, i) => (
            <div key={i} className={`rc-fade-up rc-stagger-${i + 1}`}>
              <div className="font-display text-5xl sm:text-6xl font-light tabular-nums leading-none text-white">
                {fig(it.v)}
              </div>
              <div className="mt-3 text-sm leading-snug text-white/70">{it.label}</div>
            </div>
          ))}
        </div>
        <p className="mt-14 mx-auto max-w-2xl text-sm leading-relaxed text-white/70">
          {isFallback
            ? (isRtl
                ? "هذه أرقام توضيحية تُعرض عند تعذّر الوصول إلى البيانات الحيّة."
                : "These are demonstration figures, shown while live data is unavailable.")
            : (isRtl
                ? "كلّ رقمٍ هنا اسمٌ وبيتٌ وحكاية. نعرضه بصدق، حيًّا، وموثّقًا على سجلٍّ لا يُحذف."
                : "Every figure here is a name, a home, a story — shown honestly, live, and recorded on a ledger that cannot be erased.")}
        </p>
      </div>
    </section>
  );
}

export default function Home() {
  const { isRtl } = useLanguage();
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <Hero />
        {/* Honest capability signals, right under the hero */}
        <TrustBar />
        {/* The hero's exhale — what Rahma Care IS + where to begin (the Definition
            beat), paper-light to contrast the dark hero, BEFORE any metrics wall. */}
        <Pillars />
        {/* Proof crescendo — the two metric bands read as ONE dark moment */}
        <ImpactCounterStrip />
        <GlobalMetricsSection />
        <FieldDocumentary />
        <PartnerShowcase />
        <FromGazaSection />
        {/* Somber full-bleed counterweight — the page's designed emotional low point */}
        <StateOfGazaSection />
        <FeaturedBridgeShowcase />
        <HumanitarianSuiteSection />
        <GlobalCommandHUD />
        {/* Competitive differentiation */}
        <TechComparisonSection />
        {/* Big image-led split — a single confident photograph beats many
            thumbnails; breaks the cream second-half stretch. */}
        <SplitFeature
          data-testid="split-responders"
          image={RESPONDERS_IMG}
          imageSide="end"
          eyebrow={isRtl ? "شبكة ميدانية موثّقة" : "Verified field network"}
          title={isRtl ? "مستجيبون حقيقيون. موثّقون، لا شائعات." : "Real responders. Verified, not viral."}
          description={
            isRtl
              ? "كل مستجيب على بنّاؤو فلسطين مُتحقَّق منه، وكل إجراء مختوم بزمنه على سجلّ غير قابل للتعديل يمكنك تفقّده — لتصل المساعدة بالدليل."
              : "Every responder on BuildersPalestine is vetted and every action is timestamped on an append-only ledger you can inspect — so help reaches people, with proof."
          }
          cta={{ label: isRtl ? "ادخل غرفة الثقة" : "Open the Trust Room", href: "/trust-room" }}
        />
        <IntelligenceSystemSection />
        {/* Social proof from field */}
        <TestimonialsSection />
        {/* Honest, illustrative system-flow scenarios (no names/faces, [DEMO]-labelled) */}
        <StoriesSection />
        <HowItWorks />
        {/* Second split — alternating image side, soft surface — the donor proof story. */}
        <SplitFeature
          data-testid="split-ledger"
          image={LEDGER_IMG}
          imageSide="start"
          tone="soft"
          eyebrow={isRtl ? "إلى أين يذهب كل تبرّع" : "Where every gift goes"}
          title={isRtl ? "تابع تبرّعك حتى نتيجة موقّعة." : "Follow your gift to a signed outcome."}
          description={
            isRtl
              ? "تُخصَّص التبرّعات وتُسلَّم وتُؤكَّد على سجلّ عام قابل للتدقيق — تتبّع أي دولار من الوعد حتى العائلة التي وصلته."
              : "Donations are allocated, delivered, and confirmed on a public, auditable ledger — trace any dollar from pledge to the family it reached."
          }
          cta={{ label: isRtl ? "شاهد لوحة الشفافية" : "See the transparency dashboard", href: "/transparency" }}
        />
        {/* Ecosystem trust signals */}
        <EcosystemSection />
        {/* Partnership + newsletter CTA */}
        <PartnershipCTASection />
        <ForPartners />
        <ClosingCTA />
      </main>
      <Footer />
    </div>
  );
}
