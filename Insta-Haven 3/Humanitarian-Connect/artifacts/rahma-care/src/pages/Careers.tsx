import { useState, useMemo } from "react";
import type { LucideIcon } from "lucide-react";
import { Link } from "wouter";
import {
  ArrowLeft, ArrowRight, Briefcase, MapPin, BarChart3,
  BadgeCheck, Code2, Globe2, Clock, TrendingUp, Users, HeartHandshake,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { SectionHeader } from "@/components/ui/section-header";
import { Button } from "@/components/ui/button";

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const HERO_IMG = `${BASE}partners/hero.webp`;
const APPLY = "mailto:careers@builderspalestine.com";

const REASONS: { icon: LucideIcon; ar: string; arD: string; en: string; enD: string }[] = [
  { icon: BadgeCheck, ar: "أثرٌ حقيقي يُرى", arD: "كل مساهمةٍ مُسجَّلة وقابلة للتتبّع على السجلّ العلني.", en: "Impact you can see", enD: "Every contribution logged and traceable on the public ledger." },
  { icon: Code2, ar: "تقنية لم تُبنَ قبلاً", arD: "W3C VC + ZKP + Offline-first في بيئة أزمةٍ حقيقية.", en: "Tech never built before", enD: "W3C VC + ZKP + offline-first in a real crisis." },
  { icon: Globe2, ar: "فريقٌ متعدّد الجنسيات", arD: "غزة، بيروت، إسطنبول، لندن، برلين — نبني معًا.", en: "A multinational team", enD: "Gaza, Beirut, Istanbul, London, Berlin — building together." },
  { icon: Clock, ar: "مرونةٌ كاملة", arD: "عمل عن بُعد مع مهام ميدانية اختيارية. الإنجاز يُقاس لا الساعات.", en: "Full flexibility", enD: "Remote with optional field missions. Output measured, not hours." },
  { icon: TrendingUp, ar: "نموٌّ حقيقي", arD: "مساراتٌ واضحة من مبتدئ إلى قائد. نستثمر في ناسنا.", en: "Real growth", enD: "Clear paths from junior to lead. We invest in our people." },
  { icon: Users, ar: "مجتمعٌ قبل وظيفة", arD: "نبني مع بعضنا لا لبعضنا. القرارات والأثر مشتركان.", en: "Community before a job", enD: "We build with each other. Decisions and impact are shared." },
];

type Cat = "tech" | "field" | "design" | "media" | "data";
type Urgency = "urgent" | "normal";

/** Warm per-department accent for the job-card top bar. */
const CAT_ACCENT: Record<Cat, string> = {
  tech: "#8b5cf6",
  field: "#22c55e",
  media: "#f59e0b",
  design: "#ec4899",
  data: "#3b82f6",
};
interface Job { titleAr: string; titleEn: string; cat: Cat; catAr: string; catEn: string; levelAr: string; levelEn: string; locAr: string; locEn: string; urgency: Urgency; skills: string[]; descAr: string; descEn: string }

const JOBS: Job[] = [
  { titleAr: "مطوّر واجهات أمامية", titleEn: "Frontend Developer", cat: "tech", catAr: "تقنية", catEn: "Tech", levelAr: "متوسط–خبير", levelEn: "Mid–Senior", locAr: "عن بُعد", locEn: "Remote", urgency: "urgent", skills: ["React", "TypeScript", "Tailwind", "RTL", "Vite"], descAr: "بناء وتطوير واجهات المنصّة بمعايير WCAG 2.1 لملايين المستخدمين في بيئاتٍ صعبة.", descEn: "Build the platform's interfaces to WCAG 2.1 for millions in hard conditions." },
  { titleAr: "مطوّر خلفية وبروتوكول", titleEn: "Backend & Protocol Engineer", cat: "tech", catAr: "تقنية", catEn: "Tech", levelAr: "خبير", levelEn: "Senior", locAr: "عن بُعد", locEn: "Remote", urgency: "urgent", skills: ["Node.js", "PostgreSQL", "W3C VC", "ZKP", "API"], descAr: "بناء طبقة البروتوكول والـAPI للتكامل مع منظماتٍ أممية وميدانية.", descEn: "Build the protocol layer + API for UN and field-org integration." },
  { titleAr: "منسّق ميداني", titleEn: "Field Coordinator", cat: "field", catAr: "ميدانية", catEn: "Field", levelAr: "متوسط", levelEn: "Mid", locAr: "غزة / مصر", locEn: "Gaza / Egypt", urgency: "urgent", skills: ["إدارة عمليات", "عربي", "English", "تنسيق"], descAr: "تنسيق العمليات الميدانية وربط المستجيبين الموثَّقين بالمنصّة.", descEn: "Coordinate field ops and link verified responders to the platform." },
  { titleAr: "مصمّم UX/UI", titleEn: "Product Designer", cat: "design", catAr: "تصميم", catEn: "Design", levelAr: "متوسط", levelEn: "Mid", locAr: "عن بُعد", locEn: "Remote", urgency: "normal", skills: ["Figma", "RTL Design", "WCAG", "Arabic Type"], descAr: "تصميم تجارب مستخدم تحترم الكرامة وتعمل في بيئات الأزمات.", descEn: "Design dignified experiences that work in crisis conditions." },
  { titleAr: "منتج إعلامي", titleEn: "Field Storyteller", cat: "media", catAr: "إعلام", catEn: "Media", levelAr: "مبتدئ–متوسط", levelEn: "Junior–Mid", locAr: "هجين", locEn: "Hybrid", urgency: "normal", skills: ["تصوير", "مونتاج", "Copywriting", "Social"], descAr: "توثيق العمل الميداني وترجمته لمحتوى يُغيّر القرارات والتبرّعات.", descEn: "Document field work into content that changes decisions and giving." },
  { titleAr: "محلّل بيانات إنسانية", titleEn: "Humanitarian Data Analyst", cat: "data", catAr: "بيانات", catEn: "Data", levelAr: "متوسط", levelEn: "Mid", locAr: "عن بُعد", locEn: "Remote", urgency: "normal", skills: ["Python", "SQL", "HXL", "Data Viz"], descAr: "تحليل بيانات الأثر وبناء لوحات KPI الحيّة ودعم قرارات الاستجابة.", descEn: "Analyse impact data, build live KPI dashboards, support response." },
];

const CATS: { key: Cat | "all"; ar: string; en: string }[] = [
  { key: "all", ar: "الكل", en: "All" }, { key: "tech", ar: "تقنية", en: "Tech" },
  { key: "field", ar: "ميدانية", en: "Field" }, { key: "design", ar: "تصميم", en: "Design" },
  { key: "media", ar: "إعلام", en: "Media" }, { key: "data", ar: "بيانات", en: "Data" },
];

const STEPS = [
  { num: "01", ar: "أرسل ملفّك", arD: "CV + رابط عمل سابق على: careers@builderspalestine.com", en: "Send your profile", enD: "CV + portfolio to careers@builderspalestine.com" },
  { num: "02", ar: "مقابلة تعارف", arD: "30 دقيقة — نتعرّف عليك ونحكي بصدق", en: "Intro interview", enD: "30 min — we meet you and talk honestly" },
  { num: "03", ar: "تحدٍّ صغير", arD: "3 ساعات عملٍ فعلي — مدفوع ومحترم", en: "A small challenge", enD: "3 hours of real, paid, respected work" },
  { num: "04", ar: "قرارٌ خلال 5 أيام", arD: "لا انتظار طويل. نحترم وقتك", en: "Decision in 5 days", enD: "No long waits. We respect your time" },
];

export default function Careers() {
  const { isRtl, dir } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const [cat, setCat] = useState<Cat | "all">("all");
  const filtered = useMemo(() => (cat === "all" ? JOBS : JOBS.filter((j) => j.cat === cat)), [cat]);
  const pill = (a: boolean) => `inline-flex items-center rounded-full px-3.5 h-8 text-[13px] font-medium transition-colors ${a ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted"}`;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section className="hero-grain relative isolate flex overflow-hidden border-b border-white/10 bg-[hsl(196_46%_8%)] min-h-[420px] sm:min-h-[480px]" data-testid="careers-hero">
          <div aria-hidden className="absolute inset-0 -z-20 bg-cover bg-center hero-kenburns" style={{ backgroundImage: `url(${HERO_IMG})`, filter: "brightness(0.9)" }} />
          <div aria-hidden className="absolute inset-0 -z-10" style={{ background: "linear-gradient(to top, hsl(196 46% 5% / 0.92) 0%, hsl(196 46% 6% / 0.78) 34%, hsl(196 46% 7% / 0.34) 62%, transparent 100%)" }} />
          <div aria-hidden className="absolute inset-0 -z-10" style={{ background: dir === "rtl" ? "linear-gradient(to left, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" : "linear-gradient(to right, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" }} />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 flex flex-col justify-end pb-12 sm:pb-14 pt-28">
            <div className="max-w-[44rem] me-auto flex flex-col items-start text-start">
              <span className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[hsl(40_30%_92%)]/85 ${isRtl ? "tracking-normal" : "tracking-[0.26em]"}`}>
                <Briefcase className="h-3.5 w-3.5 text-[hsl(40_30%_92%)]/85" aria-hidden />
                {isRtl ? "الوظائف والفرص" : "Careers & opportunities"}
              </span>
              <h1 className="mt-6 hero-clip-reveal text-display-1 text-[hsl(40_30%_96%)] text-balance drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
                {isRtl ? "ابنِ المستقبل من الداخل." : "Build the future from within."}
              </h1>
              <p className="mt-5 max-w-[40rem] text-[15px] sm:text-base text-[hsl(40_25%_94%)]/78 leading-relaxed text-pretty">
                {isRtl ? "بنّاؤو فلسطين ليست مجرّد وظيفة — بل مساهمةٌ في بنية حياة ملايين الناس. كل مساهمةٍ مُسجَّلة على السجلّ العلني." : "BuildersPalestine isn't just a job — it's a stake in the life-infrastructure of millions. Every contribution is logged on the public ledger."}
              </p>
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[hsl(40_25%_94%)]/70">
                <span>{isRtl ? "وُلدت في غزّة" : "Born in Gaza"}</span><span aria-hidden className="text-white/25">·</span>
                <span>{isRtl ? "طبقة رقمية مفتوحة" : "Open digital layer"}</span><span aria-hidden className="text-white/25">·</span>
                <span>{isRtl ? "كل مساهمة على السجلّ" : "Every contribution on the ledger"}</span>
              </div>
            </div>
          </div>
        </section>

        {/* ── Why ──────────────────────────────────────────────────────── */}
        <section className="py-12 sm:py-16 border-b border-border/40" data-testid="careers-why">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader eyebrow={isRtl ? "لماذا بنّاؤو فلسطين" : "Why BuildersPalestine"} title={isRtl ? "نبني شيئًا يستحقّ عمرك" : "We're building something worth your time"} noReveal />
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {REASONS.map((r) => { const Icon = r.icon; return (
                <div key={r.en} className="rounded-2xl border border-border/60 bg-card p-6 shadow-[0_1px_2px_rgba(16,40,34,0.05),0_10px_24px_-12px_rgba(16,40,34,0.12)]">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20"><Icon className="h-5 w-5" aria-hidden /></span>
                  <h3 className="mt-4 font-display text-lg font-semibold text-foreground">{isRtl ? r.ar : r.en}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">{isRtl ? r.arD : r.enD}</p>
                </div>
              ); })}
            </div>
          </div>
        </section>

        {/* ── Jobs ─────────────────────────────────────────────────────── */}
        <section className="py-12 sm:py-16 bg-muted/20 border-b border-border/40" data-testid="careers-jobs">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader eyebrow={isRtl ? "الوظائف المتاحة" : "Open roles"} title={isRtl ? "انضمّ إلى الفريق" : "Join the team"} noReveal />
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {CATS.map((c) => <button key={c.key} onClick={() => setCat(c.key)} className={pill(cat === c.key)}>{isRtl ? c.ar : c.en}</button>)}
            </div>
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((j) => (
                <div key={j.titleEn} data-testid={`job-${j.cat}-${j.titleEn.replace(/\s/g, "-")}`} style={{ borderTopWidth: "4px", borderTopColor: CAT_ACCENT[j.cat] }} className="flex flex-col rounded-2xl border border-border/60 bg-card p-5 shadow-[0_1px_2px_rgba(16,40,34,0.05),0_10px_24px_-12px_rgba(16,40,34,0.12)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">{isRtl ? j.catAr : j.catEn}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${j.urgency === "urgent" ? "bg-rose-500/10 text-rose-600 dark:text-rose-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400"}`}>{j.urgency === "urgent" ? (isRtl ? "عاجل" : "Urgent") : (isRtl ? "طبيعي" : "Open")}</span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-semibold text-foreground">{isRtl ? j.titleAr : j.titleEn}</h3>
                  <span className="text-xs text-muted-foreground">{isRtl ? j.titleEn : j.titleAr}</span>
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden />{isRtl ? j.locAr : j.locEn}</span>
                    <span className="inline-flex items-center gap-1"><BarChart3 className="h-3.5 w-3.5" aria-hidden />{isRtl ? j.levelAr : j.levelEn}</span>
                  </div>
                  <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">{isRtl ? j.descAr : j.descEn}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {j.skills.map((s) => <span key={s} className="rounded-md border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground">{s}</span>)}
                  </div>
                  <a href={APPLY} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline underline-offset-4">{isRtl ? "قدّم الآن" : "Apply now"}<Arrow className="h-3.5 w-3.5" aria-hidden /></a>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Process ──────────────────────────────────────────────────── */}
        <section className="py-12 sm:py-16" data-testid="careers-process">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader eyebrow={isRtl ? "كيف نوظّف" : "How we hire"} title={isRtl ? "عمليةٌ تحترم وقتك" : "A process that respects your time"} noReveal />
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {STEPS.map((s) => (
                <div key={s.num} className="rounded-2xl border border-border/60 bg-card p-5">
                  <span className="font-mono text-xs font-semibold text-primary/60">{s.num}</span>
                  <h3 className="mt-2 font-display text-base font-semibold text-foreground">{isRtl ? s.ar : s.en}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{isRtl ? s.arD : s.enD}</p>
                </div>
              ))}
            </div>
            {/* Volunteer banner */}
            <div className="mt-12 rounded-3xl border border-border/60 bg-muted/30 p-8 sm:p-10 text-center">
              <HeartHandshake className="mx-auto h-8 w-8 text-primary" aria-hidden />
              <p className="mt-3 text-lg text-foreground">{isRtl ? "ليس لديك وقتٌ كامل؟ ساعتان في الأسبوع تصنع فرقًا." : "No time for a full role? Two hours a week makes a difference."}</p>
              <Button asChild size="lg" className="mt-5 h-12 px-7 text-base font-semibold"><Link href="/volunteer" data-testid="careers-volunteer">{isRtl ? "تطوّع معنا" : "Volunteer with us"}<Arrow className="ms-1.5 h-4 w-4" aria-hidden /></Link></Button>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
