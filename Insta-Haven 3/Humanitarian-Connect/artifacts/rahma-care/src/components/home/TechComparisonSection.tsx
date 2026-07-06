import React, { useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { Check, X, Minus } from "lucide-react";

/* ─── Types ───────────────────────────────────────────────────────────── */
type FeatureValue = true | false | "partial";

interface Feature {
  name: { en: string; ar: string };
  category: { en: string; ar: string };
  rahma: FeatureValue;
  spreadsheet: FeatureValue;
  legacy: FeatureValue;
  phoenix: FeatureValue;
}

/* ─── Feature list ────────────────────────────────────────────────────── */
const CATEGORIES = {
  en: ["Identity & Privacy", "Operations", "Intelligence", "Trust & Audit", "Resilience"],
  ar: ["الهوية والخصوصية", "العمليات", "الذكاء الاصطناعي", "الثقة والتدقيق", "المرونة"],
};

const FEATURES: Feature[] = [
  // Identity & Privacy
  {
    name: { en: "Consent-based data collection", ar: "جمع البيانات بموافقة صريحة" },
    category: { en: "Identity & Privacy", ar: "الهوية والخصوصية" },
    rahma: true,
    spreadsheet: false,
    legacy: "partial",
    phoenix: "partial",
  },
  {
    name: { en: "Zero-knowledge proof identity", ar: "إثبات الهوية بصفر معرفة" },
    category: { en: "Identity & Privacy", ar: "الهوية والخصوصية" },
    rahma: true,
    spreadsheet: false,
    legacy: false,
    phoenix: false,
  },
  {
    name: { en: "Portable identity across agencies", ar: "هوية محمولة بين الجهات" },
    category: { en: "Identity & Privacy", ar: "الهوية والخصوصية" },
    rahma: true,
    spreadsheet: false,
    legacy: "partial",
    phoenix: false,
  },
  {
    name: { en: "Right to data erasure", ar: "حق حذف البيانات" },
    category: { en: "Identity & Privacy", ar: "الهوية والخصوصية" },
    rahma: true,
    spreadsheet: false,
    legacy: "partial",
    phoenix: false,
  },
  // Operations
  {
    name: { en: "Voice-first aid requests (30s)", ar: "طلبات مساعدة صوتية (٣٠ ثانية)" },
    category: { en: "Operations", ar: "العمليات" },
    rahma: true,
    spreadsheet: false,
    legacy: false,
    phoenix: false,
  },
  {
    name: { en: "Real-time service routing", ar: "توجيه الخدمات في الوقت الفعلي" },
    category: { en: "Operations", ar: "العمليات" },
    rahma: true,
    spreadsheet: false,
    legacy: "partial",
    phoenix: "partial",
  },
  {
    name: { en: "Multi-agency coordination", ar: "تنسيق متعدد الجهات" },
    category: { en: "Operations", ar: "العمليات" },
    rahma: true,
    spreadsheet: "partial",
    legacy: "partial",
    phoenix: true,
  },
  {
    name: { en: "Offline-first with sync queue", ar: "عمل بلا إنترنت مع طابور المزامنة" },
    category: { en: "Operations", ar: "العمليات" },
    rahma: true,
    spreadsheet: false,
    legacy: false,
    phoenix: false,
  },
  // Intelligence
  {
    name: { en: "AI medical triage (AtherAI)", ar: "فرز طبي بالذكاء الاصطناعي (أثر)" },
    category: { en: "Intelligence", ar: "الذكاء الاصطناعي" },
    rahma: true,
    spreadsheet: false,
    legacy: false,
    phoenix: false,
  },
  {
    name: { en: "Predictive need forecasting", ar: "توقع الاحتياجات مسبقًا" },
    category: { en: "Intelligence", ar: "الذكاء الاصطناعي" },
    rahma: true,
    spreadsheet: false,
    legacy: false,
    phoenix: false,
  },
  {
    name: { en: "Duplicate detection (anti-fraud)", ar: "كشف التكرار (مكافحة الاحتيال)" },
    category: { en: "Intelligence", ar: "الذكاء الاصطناعي" },
    rahma: true,
    spreadsheet: false,
    legacy: "partial",
    phoenix: false,
  },
  // Trust & Audit
  {
    name: { en: "Immutable audit logs", ar: "سجلات تدقيق غير قابلة للتعديل" },
    category: { en: "Trust & Audit", ar: "الثقة والتدقيق" },
    rahma: true,
    spreadsheet: false,
    legacy: "partial",
    phoenix: "partial",
  },
  {
    name: { en: "Public transparency dashboard", ar: "لوحة شفافية عامة" },
    category: { en: "Trust & Audit", ar: "الثقة والتدقيق" },
    rahma: true,
    spreadsheet: false,
    legacy: false,
    phoenix: false,
  },
  {
    name: { en: "Third-party audit access", ar: "وصول المدقق المستقل" },
    category: { en: "Trust & Audit", ar: "الثقة والتدقيق" },
    rahma: true,
    spreadsheet: "partial",
    legacy: "partial",
    phoenix: "partial",
  },
  {
    name: { en: "Multi-currency financial ledger", ar: "دفتر مالي متعدد العملات" },
    category: { en: "Trust & Audit", ar: "الثقة والتدقيق" },
    rahma: true,
    spreadsheet: "partial",
    legacy: "partial",
    phoenix: false,
  },
  // Resilience
  {
    name: { en: "Satellite-sync backup", ar: "نسخ احتياطي بالأقمار الاصطناعية" },
    category: { en: "Resilience", ar: "المرونة" },
    rahma: true,
    spreadsheet: false,
    legacy: false,
    phoenix: false,
  },
  {
    name: { en: "Crisis mode (no-login 30s)", ar: "وضع الأزمة (بدون تسجيل ٣٠ث)" },
    category: { en: "Resilience", ar: "المرونة" },
    rahma: true,
    spreadsheet: false,
    legacy: false,
    phoenix: false,
  },
  {
    name: { en: "Redundant high-availability hosting", ar: "استضافة زائدة عالية التوفّر" },
    category: { en: "Resilience", ar: "المرونة" },
    rahma: true,
    spreadsheet: false,
    legacy: "partial",
    phoenix: "partial",
  },
];

/* ─── Value cell ──────────────────────────────────────────────────────── */
function ValueCell({ val }: { val: FeatureValue }) {
  if (val === true)
    return (
      <div
        className="flex items-center justify-center"
        aria-label="Yes"
        title="Yes"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden />
        </span>
      </div>
    );
  if (val === false)
    return (
      <div
        className="flex items-center justify-center"
        aria-label="No"
        title="No"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-destructive/10 text-destructive/70">
          <X className="h-4 w-4" strokeWidth={2.5} aria-hidden />
        </span>
      </div>
    );
  return (
    <div
      className="flex items-center justify-center"
      aria-label="Partial"
      title="Partial"
    >
      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
        <Minus className="h-4 w-4" strokeWidth={2.5} aria-hidden />
      </span>
    </div>
  );
}

/* ─── Section ─────────────────────────────────────────────────────────── */
export default function TechComparisonSection() {
  const { isRtl } = useLanguage();
  const lang: "en" | "ar" = isRtl ? "ar" : "en";
  const [activeCategory, setActiveCategory] = useState<string>("all");

  const COPY = {
    en: {
      eyebrow: "Competitive landscape",
      title: "Built different — not just better.",
      subtitle:
        "Most humanitarian response still runs on spreadsheets and disconnected field databases. BuildersPalestine is the first end-to-end operating system designed from day one for conflict-zone conditions.",
      col1: "BuildersPalestine",
      col2: "Spreadsheet era",
      col3: "Legacy NGO systems",
      col4: "Phoenix",
      all: "All features",
      legend: {
        full: "Full support",
        partial: "Partial / limited",
        none: "Not available",
      },
    },
    ar: {
      eyebrow: "المشهد التنافسي",
      title: "مختلف في جوهره — وليس مجرد أفضل.",
      subtitle:
        "لا تزال معظم الاستجابة الإنسانية تعمل عبر جداول بيانات وقواعد بيانات ميدانية منفصلة. بنّاؤو فلسطين هي نظام التشغيل الشامل الأول المصمَّم منذ اليوم الأول لظروف مناطق النزاع.",
      col1: "بنّاؤو فلسطين",
      col2: "حقبة الجداول",
      col3: "أنظمة المنظمات القديمة",
      col4: "فينكس",
      all: "جميع الميزات",
      legend: {
        full: "دعم كامل",
        partial: "جزئي / محدود",
        none: "غير متاح",
      },
    },
  };
  const c = COPY[lang];

  const cats = ["all", ...(lang === "ar" ? CATEGORIES.ar : CATEGORIES.en)];

  const filtered =
    activeCategory === "all"
      ? FEATURES
      : FEATURES.filter((f) => f.category[lang] === activeCategory);

  return (
    <section
      id="tech-comparison"
      className="py-14 lg:py-20 px-5 lg:px-8 border-b border-border"
      aria-labelledby="comparison-title"
    >
      <div className="container mx-auto max-w-7xl">
        {/* Header */}
        <div className="max-w-3xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-1 w-8 rounded-full bg-primary" />
            <span className="font-mono text-xs tracking-widest text-primary uppercase">
              {c.eyebrow}
            </span>
          </div>
          <h2
            id="comparison-title"
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground text-balance leading-tight"
          >
            {c.title}
          </h2>
          <p className="mt-4 text-base lg:text-lg text-muted-foreground leading-relaxed text-pretty">
            {c.subtitle}
          </p>
        </div>

        {/* Category filter */}
        <div
          className="mt-10 flex flex-wrap gap-2"
          role="tablist"
          aria-label={isRtl ? "فئات الميزات" : "Feature categories"}
        >
          {cats.map((cat) => (
            <button
              key={cat}
              role="tab"
              aria-selected={activeCategory === cat}
              onClick={() => setActiveCategory(cat)}
              className={`rounded-full border px-4 py-1.5 text-xs font-semibold tracking-wide transition-all ${
                activeCategory === cat
                  ? "border-primary bg-primary text-primary-foreground shadow"
                  : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
              }`}
            >
              {cat === "all" ? c.all : cat}
            </button>
          ))}
        </div>

        {/* Table */}
        <div className="mt-8 rounded-2xl border border-border overflow-x-auto shadow-sm">
          {/* Table header */}
          <div className="grid grid-cols-[1fr_5.5rem_5.5rem_5.5rem_5.5rem] sm:grid-cols-[1fr_8rem_8rem_8rem_8rem] min-w-[660px] border-b border-border bg-muted/40">
            <div className="px-5 py-4 text-xs font-semibold text-muted-foreground uppercase tracking-widest">
              {isRtl ? "الميزة" : "Feature"}
            </div>
            <div className="flex items-center justify-center px-3 py-4 text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                {c.col1}
              </span>
            </div>
            <div className="flex items-center justify-center px-3 py-4">
              <span className="text-xs font-semibold text-muted-foreground text-center">
                {c.col2}
              </span>
            </div>
            <div className="flex items-center justify-center px-3 py-4">
              <span className="text-xs font-semibold text-muted-foreground text-center">
                {c.col3}
              </span>
            </div>
            <div className="flex items-center justify-center px-3 py-4">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3b6ea5] text-center">
                <span aria-hidden>🦅</span>{c.col4}
              </span>
            </div>
          </div>

          {/* Rows */}
          {filtered.map((f, i) => (
            <div
              key={f.name.en}
              className={`grid grid-cols-[1fr_5.5rem_5.5rem_5.5rem_5.5rem] sm:grid-cols-[1fr_8rem_8rem_8rem_8rem] min-w-[660px] border-b last:border-0 border-border/50 transition-colors hover:bg-muted/20 ${
                i % 2 === 0 ? "" : "bg-muted/10"
              }`}
            >
              <div className="px-5 py-3.5 flex flex-col justify-center">
                <span className="text-[13px] font-medium text-foreground">
                  {f.name[lang]}
                </span>
                <span className="text-[11px] text-muted-foreground mt-0.5">
                  {f.category[lang]}
                </span>
              </div>
              <ValueCell val={f.rahma} />
              <ValueCell val={f.spreadsheet} />
              <ValueCell val={f.legacy} />
              <ValueCell val={f.phoenix} />
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="mt-5 flex flex-wrap items-center gap-5">
          {[
            { val: true as FeatureValue, label: c.legend.full },
            { val: "partial" as FeatureValue, label: c.legend.partial },
            { val: false as FeatureValue, label: c.legend.none },
          ].map(({ val, label }) => (
            <div key={label} className="flex items-center gap-2 text-xs text-muted-foreground">
              <ValueCell val={val} />
              <span>{label}</span>
            </div>
          ))}
        </div>

        {/* Honest, respectful note on Phoenix — complement, not compete */}
        <p className="mt-6 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {isRtl
            ? "فينكس شريكٌ ميداني نحترمه — يملك التنفيذ والعلاقات على الأرض. بنّاؤو فلسطين تُضيف ما يعجز عنه أيُّ مزوّدٍ ميداني: الهوية، والشفافية، والذاكرة التي لا تُمحى."
            : "Phoenix is a field partner we respect — it owns execution and relationships on the ground. BuildersPalestine adds what no field provider can: identity, transparency, and a memory that cannot be erased."}
        </p>
      </div>
    </section>
  );
}
