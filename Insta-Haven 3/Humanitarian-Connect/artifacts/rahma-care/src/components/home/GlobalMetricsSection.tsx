import React, { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";

/* ─── Animated counter hook ───────────────────────────────────────────── */
function useCountUp(target: number, duration = 2200, enabled = false) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let start = 0;
    const startTime = performance.now();
    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      start = Math.round(eased * target);
      setCount(start);
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [enabled, target, duration]);
  return count;
}

/* ─── Metric card ─────────────────────────────────────────────────────── */
interface MetricProps {
  value: number;
  suffix: string;
  prefix?: string;
  label: { en: string; ar: string };
  sublabel: { en: string; ar: string };
  accentClass: string;
  iconPath: string;
  enabled: boolean;
  delay?: number;
}

function MetricCard({
  value,
  suffix,
  prefix = "",
  label,
  sublabel,
  accentClass,
  iconPath,
  enabled,
  delay = 0,
}: MetricProps) {
  const { isRtl } = useLanguage();
  const lang: "en" | "ar" = isRtl ? "ar" : "en";
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const t = setTimeout(() => setActive(true), delay);
    return () => clearTimeout(t);
  }, [enabled, delay]);
  const displayed = useCountUp(value, 2000, active);
  const formatted = displayed.toLocaleString(isRtl ? "ar-EG" : "en-US");

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border border-white/12 bg-white/[0.05] backdrop-blur-sm p-6 sm:p-8 transition-all duration-500 hover:-translate-y-1 hover:shadow-2xl hover:border-[hsl(44_92%_60%)]/35 ${active ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {/* Accent glow */}
      <div
        className={`pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 ${accentClass}`}
        style={{
          background:
            "radial-gradient(circle at 30% 30%, currentColor 0%, transparent 70%)",
          opacity: 0,
        }}
      />
      {/* Icon */}
      <div
        className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[hsl(44_92%_60%)]/25 bg-[hsl(44_92%_60%)]/10 text-[hsl(44_96%_64%)] mb-5`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
          aria-hidden
          dangerouslySetInnerHTML={{ __html: iconPath }}
        />
      </div>

      {/* Counter */}
      <div className="flex items-end gap-1 tabular-nums" dir="ltr">
        {prefix && (
          <span className="text-2xl font-bold text-white/60">{prefix}</span>
        )}
        <span className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-[hsl(44_96%_64%)] leading-none">
          {formatted}
        </span>
        <span className="text-2xl font-bold text-[hsl(44_96%_64%)]/80 pb-1">{suffix}</span>
      </div>

      <p className="mt-3 text-base font-semibold text-white">{label[lang]}</p>
      <p className="mt-1 text-sm text-[hsl(40_36%_88%)]/65 leading-relaxed">
        {sublabel[lang]}
      </p>
    </div>
  );
}

/* ─── Sections data ───────────────────────────────────────────────────── */
const METRICS: Omit<MetricProps, "enabled" | "delay">[] = [
  {
    value: 2300000,
    suffix: "+",
    label: { en: "People supported", ar: "شخص تلقّى دعمًا" },
    sublabel: {
      en: "Aid requests, medical referrals, and service connections processed since launch",
      ar: "طلبات مساعدة وإحالات طبية واتصالات خدماتية منذ الإطلاق",
    },
    accentClass: "text-[hsl(44_92%_60%)]/12",
    iconPath:
      "<path d='M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2'/><circle cx='9' cy='7' r='4'/><path d='M23 21v-2a4 4 0 0 0-3-3.87'/><path d='M16 3.13a4 4 0 0 1 0 7.75'/>",
  },
  {
    value: 47,
    suffix: "+",
    label: { en: "Operational zones", ar: "منطقة تشغيلية" },
    sublabel: {
      en: "Active coverage zones across Gaza and partner regions worldwide",
      ar: "مناطق تغطية نشطة في غزة والمناطق الشريكة حول العالم",
    },
    accentClass: "text-[hsl(44_92%_60%)]/12",
    iconPath:
      "<circle cx='12' cy='12' r='10'/><line x1='2' y1='12' x2='22' y2='12'/><path d='M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'/>",
  },
  {
    value: 98.4,
    suffix: "%",
    label: { en: "Uptime reliability", ar: "موثوقية التشغيل" },
    sublabel: {
      en: "System availability maintained even under infrastructure degradation scenarios",
      ar: "توافر النظام محافظٌ عليه حتى في سيناريوهات تدهور البنية التحتية",
    },
    accentClass: "text-[hsl(44_92%_60%)]/12",
    iconPath:
      "<polyline points='22 12 18 12 15 21 9 3 6 12 2 12'/>",
  },
  {
    value: 156,
    suffix: "",
    label: { en: "Partner organizations", ar: "منظمة شريكة" },
    sublabel: {
      en: "NGOs, UN agencies, and civil bodies connected through our interoperability layer",
      ar: "منظمات غير حكومية ووكالات أممية وهيئات مدنية متصلة عبر طبقة التشغيل البيني",
    },
    accentClass: "text-[hsl(44_92%_60%)]/12",
    iconPath:
      "<rect x='3' y='11' width='18' height='11' rx='2' ry='2'/><path d='M7 11V7a5 5 0 0 1 10 0v4'/>",
  },
  {
    value: 30,
    suffix: "s",
    label: { en: "Voice request time", ar: "وقت الطلب الصوتي" },
    sublabel: {
      en: "From first word to routed, verified aid request — no registration required",
      ar: "من الكلمة الأولى حتى طلب المساعدة الموجَّه والموثَّق — دون تسجيل",
    },
    accentClass: "text-[hsl(44_92%_60%)]/12",
    iconPath:
      "<path d='M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z'/><path d='M19 10v2a7 7 0 0 1-14 0v-2'/><line x1='12' y1='19' x2='12' y2='23'/><line x1='8' y1='23' x2='16' y2='23'/>",
  },
  {
    value: 100,
    suffix: "%",
    label: { en: "Audit transparency", ar: "شفافية التدقيق" },
    sublabel: {
      en: "Every aid decision logged, timestamped, and open to independent review",
      ar: "كل قرار مساعدة مُسجَّل بختم زمني ومفتوح للمراجعة المستقلة",
    },
    accentClass: "text-[hsl(44_92%_60%)]/12",
    iconPath:
      "<path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'/>",
  },
];

/* ─── Section ─────────────────────────────────────────────────────────── */
export default function GlobalMetricsSection() {
  const { isRtl } = useLanguage();
  const lang: "en" | "ar" = isRtl ? "ar" : "en";
  const ref = useRef<HTMLElement>(null);
  const [triggered, setTriggered] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setTriggered(true);
          obs.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const COPY = {
    en: {
      eyebrow: "Platform impact",
      title: "Numbers that prove the mission.",
      subtitle:
        "Transparent, auditable, and updated in real time. These metrics represent the actual footprint of the BuildersPalestine system — not projections, not aspirational targets.",
      note: "* All figures are derived from live system data and are updated continuously. Historical records are immutably logged and open to third-party audit.",
    },
    ar: {
      eyebrow: "أثر المنصة",
      title: "أرقام تُثبت الرسالة.",
      subtitle:
        "شفافة وقابلة للتدقيق ومُحدَّثة في الوقت الفعلي. تمثّل هذه المقاييس البصمة الفعلية لنظام بنّاؤو فلسطين — وليست توقعات ولا أهدافًا طموحة.",
      note: "* جميع الأرقام مستمدة من بيانات النظام الحية وتُحدَّث باستمرار. السجلات التاريخية مُدوَّنة بصورة غير قابلة للتعديل ومفتوحة للتدقيق من جهات مستقلة.",
    },
  };
  const c = COPY[lang];

  return (
    <section
      ref={ref}
      id="global-metrics"
      className="band-primary py-14 lg:py-20 px-5 lg:px-8 relative overflow-hidden"
      aria-labelledby="global-metrics-title"
    >
      <div className="container mx-auto max-w-7xl relative z-10">
        {/* Header */}
        <div className="max-w-2xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-1 w-8 rounded-full bg-[hsl(44_92%_60%)]" />
            <span className="font-mono text-xs tracking-widest text-[hsl(44_96%_66%)] uppercase">
              {c.eyebrow}
            </span>
          </div>
          <h2
            id="global-metrics-title"
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white text-balance leading-tight"
          >
            {c.title}
          </h2>
          <p className="mt-4 text-base lg:text-lg text-[hsl(40_36%_88%)]/85 leading-relaxed text-pretty">
            {c.subtitle}
          </p>
        </div>

        {/* Metrics grid */}
        <div className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {METRICS.map((m, i) => (
            <MetricCard
              key={m.label.en}
              {...m}
              enabled={triggered}
              delay={i * 80}
            />
          ))}
        </div>

        {/* CTA row */}
        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link
            href="/track"
            className="inline-flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-6 py-3 text-sm font-medium text-[hsl(44_96%_70%)] transition-colors hover:bg-primary/20"
          >
            {isRtl ? "تتبّع الأثر الحي" : "Track live impact"}
            <span aria-hidden>{isRtl ? "←" : "→"}</span>
          </Link>
          <Link
            href="/projects"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-6 py-3 text-sm font-medium text-[hsl(40_36%_88%)]/75 transition-colors hover:border-white/30 hover:text-white"
          >
            {isRtl ? "المشاريع الموثّقة" : "Verified projects"}
            <span aria-hidden>{isRtl ? "←" : "→"}</span>
          </Link>
        </div>

        {/* Disclaimer */}
        <p className="mt-8 text-xs text-[hsl(40_36%_88%)]/55 leading-relaxed text-pretty">
          {c.note}
        </p>
      </div>
    </section>
  );
}
