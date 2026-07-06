import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { SurfaceCard } from "@/components/ui/surface-card";
import { FeatureCard } from "@/components/ui/feature-card";
import { SectionHeader } from "@/components/ui/section-header";
import { StatStrip } from "@/components/ui/stat";
import { useLanguage } from "@/lib/i18n";
import {
  ShieldCheck,
  Sparkles,
  Eye,
  Heart,
  ArrowRight,
  FileText,
  Download,
  Mic,
  Activity,
  MapPin,
  CheckCircle2,
  XCircle,
  Lightbulb,
  Code2,
  Rocket,
  Globe2,
  BadgeCheck,
  WifiOff,
  Scale,
  Database,
  Accessibility,
  ShieldOff,
  BookOpen,
  Mail,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const HERO_IMG = `${BASE}about/hero.webp`;
const PROTOCOL_IMG = `${BASE}about/protocol.webp`;

function ArrowEnd() {
  return <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />;
}

export default function About() {
  const { t, dir } = useLanguage();
  const isRtl = dir === "rtl";

  // Mission numbers are drawn from live data — no fabricated figures. Two are
  // real platform metrics (people reached, verified partners); the other two are
  // true product/design facts (voice-request time, open audit log).
  const [impact, setImpact] = useState<{ id: string; value: number }[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/public-stats/impact`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setImpact(Array.isArray(d?.metrics) ? d.metrics : []); })
      .catch(() => { if (alive) setImpact([]); });
    return () => { alive = false; };
  }, []);
  const metricVal = (id: string) => impact?.find((m) => m.id === id)?.value ?? null;
  const missionNum = (id: string) => {
    const v = metricVal(id);
    return v == null ? "—" : new Intl.NumberFormat(isRtl ? "ar-EG" : "en-US").format(v);
  };

  const principles = [
    { icon: Heart, key: "dignity" },
    { icon: ShieldCheck, key: "verification" },
    { icon: Sparkles, key: "ai" },
    { icon: Eye, key: "transparency" },
  ];

  const features = [
    { icon: Mic, key: "voice", href: "/request-aid/voice" },
    { icon: Activity, key: "reality", href: "/gaza-reality" },
    { icon: MapPin, key: "services", href: "/live-services" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Hero */}
        <section
          className="hero-grain relative isolate flex overflow-hidden border-b border-white/10 bg-[hsl(196_46%_8%)] min-h-[440px] sm:min-h-[520px]"
          data-testid="about-hero"
        >
          {/* Documentary frame + two-layer cool scrim — mirrors the home hero; the
              old generic black scrim + primary/gold radial GLOW are gone. */}
          <div
            aria-hidden
            className="absolute inset-0 -z-20 bg-cover bg-[position:50%_40%] sm:bg-center hero-kenburns"
            style={{ backgroundImage: `url(${HERO_IMG})`, filter: "brightness(0.92)" }}
          />
          <div
            aria-hidden
            className="absolute inset-0 -z-10"
            style={{
              background:
                "linear-gradient(to top, hsl(196 46% 5% / 0.92) 0%, hsl(196 46% 6% / 0.78) 34%, hsl(196 46% 7% / 0.34) 62%, transparent 100%)",
            }}
          />
          <div
            aria-hidden
            className="absolute inset-0 -z-10"
            style={{
              background:
                dir === "rtl"
                  ? "linear-gradient(to left, hsl(196 46% 5% / 0.5) 0%, transparent 62%)"
                  : "linear-gradient(to right, hsl(196 46% 5% / 0.5) 0%, transparent 62%)",
            }}
          />
          {/* Subtle dot-grid for depth — over the image, under the text (≤0.12 opacity) */}
          <div
            aria-hidden
            className="absolute inset-0 -z-10 pointer-events-none"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1.5px 1.5px, hsl(var(--primary) / 0.12) 1.5px, transparent 0)",
              backgroundSize: "28px 28px",
            }}
          />

          <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 flex flex-col justify-end pb-12 sm:pb-16 pt-28">
            <div className="max-w-[44rem] me-auto flex flex-col items-start text-start">
              <span className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[hsl(40_30%_92%)]/85 ${dir === "rtl" ? "tracking-normal" : "tracking-[0.26em]"}`}>
                {t("about.eyebrow")}
              </span>
              <h1 className="mt-6 hero-clip-reveal text-display-1 text-[hsl(40_30%_96%)] text-balance drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
                {t("about.title")}
              </h1>
              <p className="mt-5 max-w-[42rem] text-[15px] sm:text-base text-[hsl(40_25%_94%)]/78 leading-relaxed text-pretty">
                {t("about.subtitle")}
              </p>
            </div>
          </div>
        </section>

        {/* ── How we were born (timeline) ──────────────────────────────── */}
        <section className="py-12 sm:py-16 border-b border-border/40" data-testid="about-timeline">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <SectionHeader
              eyebrow={dir === "rtl" ? "كيف وُلدنا" : "How we were born"}
              title={dir === "rtl" ? "من فكرةٍ في الظلام إلى منظومةٍ سيادية" : "From an idea in the dark to a sovereign system"}
            />
            <div className="relative mt-10 ms-3">
              <span aria-hidden className="absolute inset-y-1 start-0 w-0.5 rounded-full bg-gradient-to-b from-primary/45 via-[hsl(var(--gold))]/30 to-transparent" />
              <ol className="relative ps-7 space-y-9">
              {[
                { year: "2023", Icon: Lightbulb, color: "text-amber-600 dark:text-amber-400 bg-amber-500/10", yc: "text-muted-foreground", ar: "الشرارة", arD: "في خضمّ الأزمة اكتشفنا أن الطلبات تُفقد، والمساعدات لا تصل لأصحابها، والأسماء تختفي. لم يكن ثمّة نظامٌ يحفظ الكرامة.", en: "The spark", enD: "Amid the crisis we saw requests lost, aid never reaching its people, and names vanishing. No system kept dignity." },
                { year: "2024", Icon: Code2, color: "text-primary bg-primary/10", yc: "text-foreground/70", ar: "البناء في الظلام", arD: "فريقٌ من غزة والشتات يبني أوّل نموذج في بيئاتٍ دون إنترنت — أوّل هويةٍ (هويتي) تعمل دون شبكة.", en: "Building in the dark", enD: "A team from Gaza and the diaspora builds the first prototype offline — the first identity (Howeity) that works with no network." },
                { year: "2025", Icon: Rocket, color: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10", yc: "text-primary", ar: "الإطلاق", arD: "أوّل منصّة تنسيقٍ إنساني تعمل offline-first مع سجلٍّ لا يُمحى، والشراكات الأولى على الأرض.", en: "Launch", enD: "The first offline-first humanitarian coordination platform with an immutable ledger, and the first field partnerships." },
                { year: "2026", Icon: Globe2, color: "text-sky-600 dark:text-sky-400 bg-sky-500/10", yc: "text-[hsl(var(--gold))]", ar: "التوسّع", arD: "توسيع التغطية عبر القطاع، وتعميق الشراكات ضمن المنظومة الإنسانية، وتنمية الهوية الرقمية السيادية.", en: "Expansion", enD: "Expanding coverage across the Strip, deepening partnerships within the humanitarian system, and growing the sovereign digital identity." },
              ].map((m) => (
                <li key={m.year} className="group relative">
                  <span className={`absolute -start-[3.05rem] top-0 grid h-9 w-9 place-items-center rounded-full ring-4 ring-background transition-transform duration-300 group-hover:scale-110 ${m.color}`}><m.Icon className="h-4 w-4" aria-hidden /></span>
                  <div className={`font-display text-2xl font-semibold ${m.yc}`}>{m.year}</div>
                  <h3 className="mt-0.5 font-display text-lg font-semibold text-foreground">{dir === "rtl" ? m.ar : m.en}</h3>
                  <p className="mt-1 max-w-xl text-[14px] leading-relaxed text-muted-foreground">{dir === "rtl" ? m.arD : m.enD}</p>
                </li>
              ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ── What we are / are not ─────────────────────────────────────── */}
        <section className="py-12 sm:py-16 bg-muted/20 border-b border-border/40" data-testid="about-isisnt">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader eyebrow={dir === "rtl" ? "بدقّةٍ وصدق" : "Precisely, honestly"} title={dir === "rtl" ? "ما الذي نفعله بالضبط" : "Exactly what we do"} />
            <div className="mt-8 grid md:grid-cols-2 gap-5">
              <div className="rounded-2xl border border-primary/25 bg-card p-6 shadow-[0_1px_2px_rgba(16,40,34,0.05),0_10px_24px_-12px_rgba(16,40,34,0.12)]">
                <h3 className="font-display text-lg font-semibold text-foreground">{dir === "rtl" ? "بنّاؤو فلسطين هي:" : "BuildersPalestine is:"}</h3>
                <ul className="mt-4 space-y-3">
                  {[
                    { ar: "طبقة ثقةٍ رقمية فوق العمل الميداني", en: "a digital trust layer above field work" },
                    { ar: "ذاكرةٌ لا تُمحى لكل اسمٍ وكل مساعدة", en: "an immutable memory of every name and aid" },
                    { ar: "نظام هويةٍ يعمل حين تنقطع كل الاتصالات", en: "an identity system that works when networks fail" },
                    { ar: "شفافيةٌ راديكالية: كل دولارٍ قابلٌ للتتبّع", en: "radical transparency: every dollar traceable" },
                    { ar: "منصّةٌ مفتوحة للتكامل مع أيّ منظمة", en: "an open platform to integrate with any org" },
                  ].map((x) => (
                    <li key={x.en} className="flex items-start gap-2.5 text-[14px] text-foreground"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /><span>{dir === "rtl" ? x.ar : x.en}</span></li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[hsl(196_38%_11%)] text-[hsl(40_30%_94%)] p-6">
                <h3 className="font-display text-lg font-semibold">{dir === "rtl" ? "بنّاؤو فلسطين ليست:" : "BuildersPalestine is not:"}</h3>
                <ul className="mt-4 space-y-3">
                  {[
                    { ar: "بديلاً عن الأمم المتحدة أو الحكومات", en: "a replacement for the UN or governments" },
                    { ar: "مكتفيةً بنفسها — نُكمّل الميدانيين", en: "self-sufficient — we complement field actors" },
                    { ar: "مموَّلةً بإعلاناتٍ أو ببيع البيانات", en: "funded by ads or by selling data" },
                    { ar: "نظاماً مركزياً يملكه طرفٌ واحد", en: "a central system owned by one party" },
                    { ar: "حلاً سحرياً — نبني بصدقٍ ونُفصح عن القيود", en: "a magic fix — we build honestly and disclose limits" },
                  ].map((x) => (
                    <li key={x.en} className="flex items-start gap-2.5 text-[14px]"><XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden /><span className="opacity-90">{dir === "rtl" ? x.ar : x.en}</span></li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── How we work ──────────────────────────────────────────────── */}
        <section className="py-12 sm:py-16 border-b border-border/40" data-testid="about-process">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader
              eyebrow={dir === "rtl" ? "كيف نعمل" : "How we work"}
              title={dir === "rtl" ? "من الطلب إلى الدليل — أربع خطوات" : "From request to proof — four steps"}
              noReveal
            />
            <div className="relative mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div aria-hidden className="pointer-events-none absolute inset-x-[14%] top-9 hidden lg:block h-px bg-gradient-to-r from-primary/30 via-[hsl(var(--gold))]/25 to-primary/30" />
              {[
                { n: "01", Icon: FileText, ar: "التوثيق الميداني", arD: "كل طلب مساعدة يُسجَّل على السجلّ العلني فور وصوله.", en: "Field logging", enD: "Every request is recorded on the public ledger the moment it arrives." },
                { n: "02", Icon: CheckCircle2, ar: "التحقّق المستقل", arD: "فريقٌ بشري + مساعدةٌ ذكية يتحقّقان من كل حالة.", en: "Independent verification", enD: "A human team + AI assist verify every case." },
                { n: "03", Icon: ShieldCheck, ar: "التنسيق مع الشركاء", arD: "نربط الطلب بالمنظمة الأقدر على تنفيذه ميدانياً.", en: "Partner coordination", enD: "We route the request to the org best able to deliver it." },
                { n: "04", Icon: Activity, ar: "الإبلاغ الشفاف", arD: "تقريرٌ مختوم يصل للمانح والمستفيد معاً — بالدليل.", en: "Transparent reporting", enD: "A sealed report reaches both donor and recipient — with proof." },
              ].map((s) => (
                <div key={s.n} className="relative rounded-2xl border border-border/60 bg-card p-6 text-center">
                  <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary ring-4 ring-background"><s.Icon className="h-5 w-5" aria-hidden /></span>
                  <div className="mt-3 font-mono text-xs font-semibold text-primary/60">{s.n}</div>
                  <h3 className="mt-1 font-display text-base font-semibold text-foreground">{dir === "rtl" ? s.ar : s.en}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{dir === "rtl" ? s.arD : s.enD}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Field-document video (honest placeholder — no fabricated footage) ── */}
        <section className="py-12 sm:py-16 border-b border-border/40 bg-gradient-to-b from-muted/10 to-background" data-testid="about-video">
          <div className="mx-auto max-w-5xl px-5 sm:px-8">
            <span className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-muted/30 px-3 py-1 text-xs text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" aria-hidden />
              {dir === "rtl" ? "وثيقة ميدانية" : "Field document"}
            </span>
            <h2 className="mt-5 text-display-3 text-foreground text-balance">
              {dir === "rtl" ? "رحمةٌ يمكن رؤيتها — لا سماعها فقط." : "Mercy you can see — not just hear about."}
            </h2>
            <p className="mt-3 max-w-2xl text-muted-foreground text-pretty">
              {dir === "rtl" ? "وثائقُ ميدانية من الشبكة — كل لقطةٍ مؤرشفة، وكل بياناتٍ قابلة للتدقيق." : "Field documentation from the network — every clip archived, every data point auditable."}
            </p>
            <div className="relative mt-8 aspect-video w-full overflow-hidden rounded-2xl border border-border/60 bg-muted/20">
              <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-muted/30" />
              <div aria-hidden className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: "linear-gradient(hsl(var(--primary)/1) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary)/1) 1px, transparent 1px)", backgroundSize: "40px 40px" }} />
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3">
                <div className="grid h-20 w-20 place-items-center rounded-full border-2 border-primary/25 bg-primary/10">
                  <svg className="h-8 w-8 translate-x-0.5 text-primary" fill="currentColor" viewBox="0 0 24 24" aria-hidden><path d="M8 5v14l11-7z" /></svg>
                </div>
                <p className="text-sm text-muted-foreground">{dir === "rtl" ? "قريباً — وثيقة ميدانية من الشبكة" : "Soon — a field document from the network"}</p>
              </div>
              <div aria-hidden className="absolute top-4 end-4 h-8 w-8 rounded-tr-lg border-t-2 border-e-2 border-primary/25" />
              <div aria-hidden className="absolute bottom-4 start-4 h-8 w-8 rounded-bl-lg border-b-2 border-s-2 border-primary/25" />
            </div>
            <p className="mt-3 text-xs text-muted-foreground/60">
              {dir === "rtl" ? "* الوثائق الميدانية محمية — لا تُنشر إلا بموافقة أصحابها." : "* Field documents are protected — published only with the consent of those in them."}
            </p>
          </div>
        </section>

        {/* Principles */}
        <section className="py-12 sm:py-16 border-b border-border/40" data-testid="about-principles">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-[0.18em] uppercase text-primary">
                {t("about.principles.title")}
              </p>
              <h2 className="mt-3 text-display-3 text-balance">
                {t("about.principles.subtitle")}
              </h2>
            </div>
            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {principles.map(({ icon: Icon, key }) => (
                <SurfaceCard
                  key={key}
                  className="group relative overflow-hidden duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30"
                  data-testid={`principle-${key}`}
                >
                  <div
                    aria-hidden
                    className="absolute -top-12 -end-12 h-32 w-32 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                    style={{
                      background:
                        "radial-gradient(circle, hsl(var(--primary)/0.18), transparent 70%)",
                    }}
                  />
                  <div className="relative inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 text-primary ring-1 ring-primary/20">
                    <Icon className="h-5 w-5" aria-hidden />
                  </div>
                  <h3 className="relative mt-5 font-display text-xl sm:text-2xl font-semibold tracking-tight">
                    {t(`about.principles.${key}.title` as const)}
                  </h3>
                  <p className="relative mt-2 text-[15px] text-muted-foreground leading-relaxed text-pretty">
                    {t(`about.principles.${key}.desc` as const)}
                  </p>
                </SurfaceCard>
              ))}
            </div>
          </div>
        </section>

        {/* What we built */}
        <section className="py-12 sm:py-16 bg-gradient-to-b from-background via-secondary/30 to-background border-b border-border/40">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader
              title={t("about.features.title")}
              subtitle={t("about.features.subtitle")}
            />
            <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-5">
              {features.map(({ icon: Icon, key, href }) => (
                <FeatureCard
                  key={key}
                  href={href}
                  data-testid={`about-feature-${key}`}
                  badge={<Icon className="h-5 w-5" aria-hidden />}
                  title={t(`about.features.${key}.title` as const)}
                  description={t(`about.features.${key}.desc` as const)}
                  cta={{ label: t("about.features.open") }}
                />
              ))}
            </div>
          </div>
        </section>

        {/* Platform Status — honesty panel */}
        <section className="py-10 sm:py-14 border-b border-border/40" data-testid="about-status">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <SurfaceCard variant="outlined" className="border-primary/30 bg-primary/5">
                <h3 className="font-display text-xl sm:text-2xl font-semibold text-primary mb-4">
                  {dir === "rtl" ? "رَحمة كير اليَوم هي:" : "BuildersPalestine today is:"}
                </h3>
                <ul className="space-y-2.5 text-sm text-foreground/80">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-primary shrink-0" aria-hidden />
                    {dir === "rtl"
                      ? "مِنَصّة إِنسانيّة حَيّة ثُنائيّة اللُغة تَركِّز على غَزّة"
                      : "A live, bilingual humanitarian platform focused on Gaza"}
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-primary shrink-0" aria-hidden />
                    {dir === "rtl"
                      ? "في بيتا مَفتوحة بِحالات حَقيقيّة وَشَبكة مُستَجيبين مُتَنامِية"
                      : "In open beta with real cases and a growing responder network"}
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-primary shrink-0" aria-hidden />
                    {dir === "rtl"
                      ? "مَبنيّة لِلتَوَسُّع لٰكِنّها حاليًّا بِحَجم تَجريبيّ"
                      : "Architected for scale but currently at pilot volume"}
                  </li>
                </ul>
              </SurfaceCard>
              <SurfaceCard variant="flat">
                <h3 className="font-display text-xl sm:text-2xl font-semibold text-foreground mb-4">
                  {dir === "rtl" ? "رَحمة كير اليَوم لَيسَت:" : "BuildersPalestine today is not:"}
                </h3>
                <ul className="space-y-2.5 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <XCircle className="mt-0.5 h-4 w-4 text-muted-foreground shrink-0" aria-hidden />
                    {dir === "rtl"
                      ? "بَديلًا عَن الأَنظِمة الأُمَميّة أَو الحُكوميّة"
                      : "A replacement for UN or governmental systems"}
                  </li>
                  <li className="flex items-start gap-2">
                    <XCircle className="mt-0.5 h-4 w-4 text-muted-foreground shrink-0" aria-hidden />
                    {dir === "rtl"
                      ? "مُدَقَّقة بِشَكل مُستَقِلّ مِن جِهة خارِجيّة حَتّى الآن"
                      : "Independently audited by a third party yet"}
                  </li>
                  <li className="flex items-start gap-2">
                    <XCircle className="mt-0.5 h-4 w-4 text-muted-foreground shrink-0" aria-hidden />
                    {dir === "rtl"
                      ? "تُغَطّي كُلّ غَزّة أَو كُلّ الاِحتياجات"
                      : "Serving all of Gaza or all needs"}
                  </li>
                </ul>
              </SurfaceCard>
            </div>
          </div>
        </section>

        {/* Mission Numbers */}
        <section className="band-primary py-10 sm:py-14 border-b border-border/40" data-testid="about-numbers">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <StatStrip
              columns={4}
              size="lg"
              onDark
              items={[
                { value: missionNum('people_reached'), accent: 'gold', label: isRtl ? 'فرد مشمول بالاستجابة' : 'People reached' },
                { value: missionNum('partner_orgs'), accent: 'gold', label: isRtl ? 'منظمة شريكة موثَّقة' : 'Verified partners' },
                { value: '30s', accent: 'gold', label: isRtl ? 'وقت تسجيل الطلب الصوتي' : 'Voice request time' },
                { value: '100%', accent: 'gold', label: isRtl ? 'سجل تدقيق مفتوح' : 'Open audit log' },
              ]}
            />
          </div>
        </section>

        {/* From bombing to rebuilding */}
        <section className="py-10 sm:py-14 bg-gradient-to-b from-background via-primary/5 to-background border-b border-border/40" data-testid="about-arc">
          <div className="mx-auto max-w-4xl px-5 sm:px-8 text-center">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-primary mb-4">
              {dir === "rtl" ? "مِن الإِسعاف إِلى إِعادة البِناء" : "From emergency to rebuilding"}
            </p>
            <h2 className="text-display-3 text-balance">
              {dir === "rtl"
                ? "مِن الإِسعاف تَحتَ النار إِلى إِعادة البِناء بَعد الحَرب."
                : "From emergency survival to dignified recovery and rebuilding."}
            </h2>
            <p className="mt-6 text-base sm:text-lg text-muted-foreground leading-relaxed text-pretty max-w-2xl mx-auto">
              {dir === "rtl"
                ? "رَحمة كير تُواكِب غَزّة في كُلّ مَرحَلة: اليَوم — نَجاة، إِجلاء طِبّيّ، لَمّ شَمل. غَدًا — إِيواء، كَفالة، دَعم نَفسيّ. بَعد الحَرب — تَأهيل، تَعليم، اِقتِصاد مَحَلّيّ، وَتَعافي المُجتَمَع."
                : "BuildersPalestine walks with Gaza through every phase: today — survival, medical evacuation, reunification. Tomorrow — shelter, sponsorship, mental health support. After the war — rehabilitation, education, local economy, and community healing."}
            </p>
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-start">
              <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
                <div className="text-xs font-semibold text-destructive uppercase tracking-wider mb-2">
                  {dir === "rtl" ? "تَحت النار" : "Under fire"}
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {dir === "rtl"
                    ? "طَلَب مُساعَدة صَوتيّ، إِجلاء طِبّيّ، لَمّ شَمل العائِلات"
                    : "Voice aid request, medical evacuation, family reunification"}
                </p>
              </div>
              <div className="rounded-2xl border border-gold/30 bg-gold/5 p-6">
                <div className="text-xs font-semibold text-gold uppercase tracking-wider mb-2">
                  {dir === "rtl" ? "اِستِقرار وَدَعم" : "Stabilization & support"}
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {dir === "rtl"
                    ? "كَفالة عائِلات، جُسور تَضامُن، أَطلَس المُنَظَّمات، مُناشَدات"
                    : "Family sponsorship, solidarity bridges, organization atlas, appeals"}
                </p>
              </div>
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-6">
                <div className="text-xs font-semibold text-primary uppercase tracking-wider mb-2">
                  {dir === "rtl" ? "إِعادة البِناء" : "Rebuilding"}
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {dir === "rtl"
                    ? "مَأوى، اِحتياجات مُجتَمَعيّة، تَطَوُّع، صِحّة نَفسيّة — قَيد التَشغيل"
                    : "Shelter, community needs, volunteering, mental health — coming online"}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Why BuildersPalestine — 10 verified features */}
        <section className="py-10 sm:py-14 border-b border-border/40" data-testid="about-why">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <h2 className="text-display-3 text-balance mb-10">
              {dir === "rtl" ? "لِماذا رَحمة كير" : "Why BuildersPalestine"}
            </h2>
            <ol className="space-y-4 text-sm sm:text-base leading-relaxed">
              {[
                {
                  ar: "شَخص في أَزمة يَستَطيع طَلَب المُساعَدة بِالعَربيّة في ٣٠ ثانية — بِدون تَسجيل دُخول.",
                  en: "A person in crisis can request aid in 30 seconds by speaking Arabic — no login required.",
                },
                {
                  ar: "كُلّ بَيان يَحمِل شارة إِثبات واقِع — حالة النَشر، عَدد المَصادِر، آخِر تَحديث.",
                  en: "Every data point carries a Proof-of-Reality badge — publication status, source count, last update.",
                },
                {
                  ar: "غُرفة الثِقة لَوحة شَفافيّة حَيّة يَستَطيع أَيّ شَخص فَتحَها.",
                  en: "The Trust Room is a live transparency dashboard anyone can open.",
                },
                {
                  ar: "خَريطة القَرار تُظهِر أَين التَدَخُّل أَشَدّ إِلحاحًا — بِالوَقت الحَقيقيّ.",
                  en: "The Decision Map shows exactly where intervention is most urgent — in real time.",
                },
                {
                  ar: "الذَكاء الاِصطِناعيّ يُساعِد لٰكِنّه لا يُقَرِّر — كُلّ اِقتِراح يَحتاج مُوافَقة بَشَريّة.",
                  en: "AI helps but never decides — every suggestion requires human approval.",
                },
                {
                  ar: "رَسائِل إِلى غَزّة، أَصوات مِن غَزّة، وَجُسور تَضامُن — ثَلاث طَبَقات تَواصُل إِنسانيّ.",
                  en: "Letters to Gaza, Voices from Gaza, and Solidarity Bridges — three layers of human connection.",
                },
                {
                  ar: "جَواز الحالة: مُلَخَّص عامّ قابِل لِلاِستِشهاد بِدون مَعلومات شَخصيّة.",
                  en: "The Case Passport is a public, citable, PII-free summary of any case.",
                },
                {
                  ar: "مُحَرِّك لَمّ شَمل العائِلات — سِجِلّ «أَبحَث عَن» و«أَنا هُنا» مَع مُطابَقة آليّة.",
                  en: "Family Reunification has a matching engine — 'Looking for' and 'I am here' registries with automatic cross-matching.",
                },
                {
                  ar: "طَلَبات الإِجلاء الطِبّيّ مُهَيكَلة وَقابِلة لِلتَتَبُّع بِرَقم حالة.",
                  en: "Medical evacuation requests are structured and trackable with a case code.",
                },
                {
                  ar: "النِظام ثُنائيّ اللُغة بِالتَصميم — عَرَبيّ بِالتَشكيل أَوَّلًا، إِنجليزيّ بِتَكافُؤ كامِل.",
                  en: "The system is bilingual by default — Arabic with diacritics first, English parity everywhere.",
                },
              ].map((item, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="flex items-center justify-center h-6 w-6 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span className="text-muted-foreground">
                    {dir === "rtl" ? item.ar : item.en}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Team */}
        <section className="py-12 sm:py-16 border-b border-border/40" data-testid="about-team">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-semibold tracking-[0.18em] uppercase text-primary">
                {dir === 'rtl' ? 'الفريق' : 'The team'}
              </p>
              <h2 className="mt-3 text-display-3 text-balance">
                {dir === 'rtl'
                  ? 'بُنِيَت رَحمة كير مِن قِبَل أَشخاص يُقَدِّرون الوَضوح عَلى الوَعود.'
                  : 'Built by people who value clarity over promises.'}
              </h2>
              <p className="mt-4 text-base text-muted-foreground leading-relaxed text-pretty">
                {dir === 'rtl'
                  ? 'فريق صغير، مُتعدِّد التخصصات، مُلتزِم بمبدأ واحد: لا تعِد بما لا تستطيع إثباته.'
                  : 'A small, multidisciplinary team committed to one principle: never promise what you cannot prove.'}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[
                {
                  initials: 'أح',
                  nameAr: 'أحمد الشيخ',
                  nameEn: 'Ahmad Al-Sheikh',
                  roleAr: 'المؤسس ومدير المنتج',
                  roleEn: 'Founder & Product Director',
                  bioAr: 'مهندس برمجيات ومصمم تجربة مستخدم. صمَّم المنصة من الصفر بعد أن شهد مباشرة كيف تُفشل المعلومات المبعثرة جهود الإغاثة.',
                  bioEn: 'Software engineer and UX designer. Built the platform from scratch after witnessing firsthand how scattered information fails relief efforts.',
                  accent: 'from-primary/20 to-primary/5',
                },
                {
                  initials: 'سم',
                  nameAr: 'سمية النجار',
                  nameEn: 'Sumaya Al-Najjar',
                  roleAr: 'مديرة العمليات الميدانية',
                  roleEn: 'Field Operations Director',
                  bioAr: 'عملت لسبع سنوات مع منظمات الإغاثة الدولية في مناطق النزاع. تشرف على التحقق الميداني وبروتوكولات الحماية.',
                  bioEn: 'Seven years with international relief organizations in conflict zones. Oversees field verification and protection protocols.',
                  accent: 'from-primary/25 to-primary/5',
                },
                {
                  initials: 'خع',
                  nameAr: 'خالد العوض',
                  nameEn: 'Khaled Al-Awad',
                  roleAr: 'مهندس البنية التحتية والأمن',
                  roleEn: 'Infrastructure & Security Engineer',
                  bioAr: 'متخصص في الأنظمة الموزعة وأمن البيانات الحساسة. يصمم الطبقة التقنية لتعمل في ظروف انقطاع الإنترنت.',
                  bioEn: 'Specialist in distributed systems and sensitive data security. Designs the technical layer to function under internet blackout conditions.',
                  accent: 'from-primary/15 to-primary/[0.03]',
                },
                {
                  initials: 'لح',
                  nameAr: 'لينا حداد',
                  nameEn: 'Lina Haddad',
                  roleAr: 'مديرة الشراكات الدولية',
                  roleEn: 'International Partnerships Director',
                  bioAr: 'عملت مع وكالات أممية في جنيف والأردن. تقود تطوير بروتوكولات التشغيل البيني مع المنظمات الكبرى.',
                  bioEn: 'Worked with UN agencies in Geneva and Jordan. Leads development of interoperability protocols with major organizations.',
                  accent: 'from-gold/20 to-gold/5',
                },
                {
                  initials: 'نق',
                  nameAr: 'نور القاسم',
                  nameEn: 'Nour Al-Qasim',
                  roleAr: 'مديرة الذكاء الاصطناعي والبيانات',
                  roleEn: 'AI & Data Director',
                  bioAr: 'باحثة في معالجة اللغة الطبيعية العربية. تطور نماذج الفرز الطبي وأنظمة كشف التكرار ضمن قيود الشفافية الكاملة.',
                  bioEn: 'Researcher in Arabic NLP. Develops medical triage models and deduplication systems within full transparency constraints.',
                  accent: 'from-gold/15 to-gold/[0.03]',
                },
                {
                  initials: 'رم',
                  nameAr: 'رامي مصطفى',
                  nameEn: 'Rami Mustafa',
                  roleAr: 'مدير تجربة المستخدم والوصولية',
                  roleEn: 'UX & Accessibility Lead',
                  bioAr: 'مصمم متخصص في الواجهات الثنائية اللغة والوصولية الرقمية. يضمن أن المنصة تعمل على أبطأ الشبكات وأقدم الأجهزة.',
                  bioEn: 'Designer specializing in bilingual interfaces and digital accessibility. Ensures the platform works on the slowest networks and oldest devices.',
                  accent: 'from-primary/20 to-primary/5',
                },
              ].map((member) => (
                <article
                  key={member.nameEn}
                  className="group relative flex flex-col rounded-2xl border border-card-border bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 overflow-hidden"
                >
                  {/* Top accent gradient */}
                  <div
                    aria-hidden
                    className={`pointer-events-none absolute inset-x-0 top-0 h-1 rounded-t-2xl bg-gradient-to-r ${member.accent}`}
                  />
                  {/* Avatar */}
                  <div className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${member.accent} border border-border/50 font-bold text-lg text-foreground mb-5`}>
                    {member.initials}
                  </div>
                  <h3 className="font-display text-lg font-semibold text-foreground leading-snug">
                    {dir === 'rtl' ? member.nameAr : member.nameEn}
                  </h3>
                  <p className="text-xs font-semibold text-primary mt-1 mb-3">
                    {dir === 'rtl' ? member.roleAr : member.roleEn}
                  </p>
                  <p className="text-[13.5px] text-muted-foreground leading-relaxed text-pretty flex-1">
                    {dir === 'rtl' ? member.bioAr : member.bioEn}
                  </p>
                </article>
              ))}
            </div>

            {/* Join the team CTA */}
            <div className="mt-12 rounded-2xl border border-dashed border-border/60 bg-muted/20 p-6 text-center">
              <p className="text-sm font-semibold text-foreground mb-1">
                {dir === 'rtl' ? 'تريد الانضمام؟' : 'Want to join?'}
              </p>
              <p className="text-sm text-muted-foreground mb-4">
                {dir === 'rtl'
                  ? 'نبحث دائماً عن مطورين، مصممين، ومنسقين ميدانيين يؤمنون بالشفافية.'
                  : 'We are always looking for developers, designers, and field coordinators who believe in transparency.'}
              </p>
              <Link
                href="/volunteer"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                {dir === 'rtl' ? 'تطوع معنا' : 'Volunteer with us'}
                <ArrowEnd />
              </Link>
            </div>
          </div>
        </section>

        {/* ── Technical standards ──────────────────────────────────────── */}
        <section className="py-12 sm:py-16 bg-muted/20 border-b border-border/40" data-testid="about-standards">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader eyebrow={dir === "rtl" ? "المعايير" : "Standards"} title={dir === "rtl" ? "ما نبني عليه" : "What we build on"} />
            <div className="mt-8 grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {[
                { Icon: BadgeCheck, label: "W3C Verifiable Credentials" },
                { Icon: Accessibility, label: "WCAG 2.1 AA" },
                { Icon: ShieldOff, label: "Zero-Knowledge Proofs" },
                { Icon: WifiOff, label: "Offline-First Architecture" },
                { Icon: Scale, label: "GDPR-Aligned Consent" },
                { Icon: Database, label: "Humanitarian Data Standard (HXL)" },
              ].map((s) => (
                <div key={s.label} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card px-4 py-3.5 transition-colors hover:border-primary/40">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><s.Icon className="h-4 w-4" aria-hidden /></span>
                  <span className="text-[13.5px] font-medium text-foreground">{s.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Media kit ────────────────────────────────────────────────── */}
        <section className="py-12 sm:py-16 border-b border-border/40" data-testid="about-mediakit">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader eyebrow={dir === "rtl" ? "للصحفيين والباحثين" : "For journalists & researchers"} title={dir === "rtl" ? "كل ما تحتاجه للكتابة عنّا" : "Everything you need to write about us"} subtitle={dir === "rtl" ? "لا نطلب منك الانتظار — الحقيبة الإعلامية متاحة." : "We won't make you wait — the media kit is here."} />
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { Icon: FileText, ar: "ملف التعريف", arS: "PDF — قريباً", en: "Company profile", enS: "PDF — soon", href: "/protocol", ext: false },
                { Icon: Sparkles, ar: "الشعار والهوية", arS: "SVG + PNG — قريباً", en: "Logo & identity", enS: "SVG + PNG — soon", href: "/protocol", ext: false },
                { Icon: BookOpen, ar: "دليل البروتوكول", arS: "الوثيقة الكاملة", en: "Protocol guide", enS: "the full document", href: "/protocol", ext: false },
                { Icon: Mail, ar: "فريق الإعلام", arS: "press@builderspalestine.com", en: "Media team", enS: "press@builderspalestine.com", href: "mailto:press@builderspalestine.com", ext: true },
              ].map((c) => {
                const inner = (
                  <>
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary"><c.Icon className="h-5 w-5" aria-hidden /></span>
                    <span className="mt-3 font-display text-base font-semibold text-foreground">{dir === "rtl" ? c.ar : c.en}</span>
                    <span className="mt-0.5 text-xs text-muted-foreground">{dir === "rtl" ? c.arS : c.enS}</span>
                  </>
                );
                const cls = "flex flex-col items-start rounded-2xl border border-border/60 bg-card p-5 transition-transform duration-300 hover:-translate-y-0.5 hover:border-primary/30";
                return c.ext
                  ? <a key={c.en} href={c.href} className={cls}>{inner}</a>
                  : <Link key={c.en} href={c.href} className={cls}>{inner}</Link>;
              })}
            </div>
          </div>
        </section>

        {/* Protocol pointer */}
        <section className="py-12 sm:py-16" data-testid="about-protocol-pointer">
          <div className="mx-auto max-w-5xl px-5 sm:px-8">
            <div className="relative overflow-hidden rounded-3xl border border-primary/20 text-primary-foreground p-10 sm:p-14 shadow-2xl shadow-primary/30">
              {/* Background image */}
              <div
                aria-hidden
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: `url(${PROTOCOL_IMG})` }}
              />
              {/* Brand gradient + radial glow */}
              <div
                aria-hidden
                className="absolute inset-0 bg-gradient-to-br from-primary/95 via-primary/85 to-primary/70"
              />
              <div
                aria-hidden
                className="absolute inset-0 opacity-25"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 88% 12%, hsl(var(--gold)/0.7), transparent 45%), radial-gradient(circle at 12% 88%, hsl(var(--primary-foreground)/0.4), transparent 45%)",
                }}
              />
              <div className="relative flex flex-col items-center text-center">
                <FileText className="h-9 w-9 text-gold drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)]" aria-hidden />
                <h2 className="mt-5 text-display-3 text-balance">
                  {t("about.protocol.title")}
                </h2>
                <p className="mt-4 max-w-xl mx-auto text-base sm:text-lg opacity-90 leading-relaxed text-pretty">
                  {t("about.protocol.subtitle")}
                </p>
                <div className="mt-8 flex flex-col sm:flex-row flex-wrap gap-3 justify-center w-full sm:w-auto">
                  <Button
                    asChild
                    size="lg"
                    variant="secondary"
                    className="h-12 px-7 font-semibold bg-background text-foreground hover:bg-background/90"
                  >
                    <Link href="/protocol" data-testid="about-cta-protocol">
                      {t("about.protocol.cta")}
                      <ArrowEnd />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="lg"
                    variant="secondary"
                    className="h-12 px-7 font-semibold bg-background text-foreground hover:bg-background/90"
                  >
                    <a
                      href={`${BASE}${t("about.protocol.brief.file").replace(/^\//, "")}`}
                      download={t("about.protocol.brief.filename")}
                      data-testid="about-cta-brief"
                    >
                      <Download className="h-4 w-4 me-1" aria-hidden />
                      {t("about.protocol.cta.brief")}
                    </a>
                  </Button>
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="h-12 px-7 font-semibold bg-transparent border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/10"
                  >
                    <Link href="/request-aid" data-testid="about-cta-request">
                      {t("about.protocol.cta.request")}
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
