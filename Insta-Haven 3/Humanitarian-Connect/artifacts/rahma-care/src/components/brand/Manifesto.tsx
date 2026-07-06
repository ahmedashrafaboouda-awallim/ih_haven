import React from "react";
import { useLanguage } from "@/lib/i18n";

const COPY = {
  en: {
    eyebrow: "Manifesto",
    line1: "Identity is the first",
    line2: "form of dignity.",
    body: "Before food, before shelter, before the convoy and the clinic — the person needs to be seen as a person, with a name, a history, and the right to consent. BuildersPalestine exists so that recognition arrives before help, and stays after the cameras leave.",
    sig: "BuildersPalestine · Manifesto · 2025",
    place: "Drafted in Gaza · 31.5°N · 34.4°E · Mediterranean coast",
  },
  ar: {
    eyebrow: "البيان",
    line1: "الهويّةُ أوّلُ صورةٍ",
    line2: "من صور الكرامة.",
    body: "قبل الطعام، قبل المأوى، قبل القافلة والعيادة — الإنسانُ يحتاج أن يُرى إنساناً: باسمٍ، وتاريخٍ، وحقٍّ في الموافقة. وُجد بنّاؤو فلسطين ليصل الاعترافُ قبل المساعدة، ويبقى بعد أن تَرحل الكاميرات.",
    sig: "بنّاؤو فلسطين · بيان · 2025",
    place: "كُتب في غزّة · 31.5° شمال · 34.4° شرق · ساحل المتوسّط",
  },
} as const;

export default function Manifesto() {
  const { language } = useLanguage();
  const t = COPY[language === "ar" ? "ar" : "en"];

  return (
    <section
      id="manifesto"
      aria-labelledby="manifesto-title"
      className="relative overflow-hidden border-y border-border bg-foreground text-background"
    >
      {/* archival grid backdrop */}
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full text-background/15 pointer-events-none"
        preserveAspectRatio="xMidYMid slice"
        viewBox="0 0 1200 600"
        fill="none"
      >
        <defs>
          <pattern id="man-grid" width="64" height="64" patternUnits="userSpaceOnUse">
            <path d="M64 0H0V64" fill="none" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1" />
          </pattern>
          <linearGradient id="man-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0" />
            <stop offset="0.5" stopColor="currentColor" stopOpacity="0.18" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="1200" height="600" fill="url(#man-grid)" />
        <rect width="1200" height="600" fill="url(#man-fade)" />
        {/* a single distant coastline arc, evoking the horizon */}
        <path
          d="M -40 420 Q 280 360 560 380 T 1240 320"
          stroke="currentColor"
          strokeOpacity="0.55"
          strokeWidth="1.25"
          fill="none"
        />
        <path
          d="M -40 442 Q 300 386 580 406 T 1240 348"
          stroke="currentColor"
          strokeOpacity="0.30"
          strokeWidth="1"
          strokeDasharray="2 6"
          fill="none"
        />
      </svg>

      <div className="relative container mx-auto max-w-6xl px-5 lg:px-8 py-28 lg:py-40">
        <div className="flex items-center gap-3">
          <span className="h-px w-10 bg-background/40" aria-hidden="true" />
          <span
            className="font-mono text-[10.5px] tracking-[0.32em] uppercase text-background/70"
            dir="ltr"
          >
            {t.eyebrow} · 001
          </span>
        </div>

        <h2
          id="manifesto-title"
          className="font-display font-semibold tracking-tightest leading-[0.98] text-balance mt-7"
          style={{ fontSize: "clamp(2.75rem, 9vw, 7.5rem)" }}
        >
          <span className="block">{t.line1}</span>
          <span className="block text-background/60">{t.line2}</span>
        </h2>

        <p className="mt-12 max-w-2xl text-lg lg:text-xl leading-relaxed text-background/80 text-pretty">
          {t.body}
        </p>

        <div className="mt-16 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6 border-t border-background/15 pt-6">
          <div>
            <p className="font-display text-base text-background/90">{t.sig}</p>
            <p className="mt-1 font-mono text-[11px] tracking-[0.18em] uppercase text-background/55" dir="ltr">
              {t.place}
            </p>
          </div>
          <div className="flex items-center gap-2 text-background/55">
            <span className="h-1.5 w-1.5 rounded-full bg-background/70" />
            <span className="h-1.5 w-1.5 rounded-full bg-background/40" />
            <span className="h-1.5 w-1.5 rounded-full bg-background/20" />
          </div>
        </div>
      </div>
    </section>
  );
}
