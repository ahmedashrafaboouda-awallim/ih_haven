import { useCallback, useEffect, useState } from "react";
import { Link } from "wouter";
import { AlertTriangle, ArrowRight, X, Radio } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { useServerEvents } from "@/hooks/useServerEvents";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

interface CrisisItem {
  slug: string;
  regionAr: string;
  regionEn: string;
  headlineAr: string;
  headlineEn: string;
  severity: number;
}

const DISMISS_KEY = "rahma_crisis_banner_dismissed";

export default function CrisisBanner() {
  const { isRtl } = useLanguage();
  const [crises, setCrises] = useState<CrisisItem[]>([]);
  const [dismissed, setDismissed] = useState<Record<string, number>>({});

  const refetch = useCallback(async () => {
    try {
      const r = await fetch(`${apiBase}/crisis`);
      if (!r.ok) return;
      const j = await r.json();
      setCrises(j.events ?? []);
    } catch {
      // ignore network errors
    }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DISMISS_KEY);
      if (raw) setDismissed(JSON.parse(raw));
    } catch {
      // ignore parse errors
    }
    void refetch();
  }, [refetch]);

  useServerEvents(
    (topic, data) => {
      if (topic === "crisis.created" || topic === "crisis.updated") {
        const incoming = data as Partial<CrisisItem> | undefined;
        if (incoming?.slug) {
          setCrises((prev) => {
            const without = prev.filter((c) => c.slug !== incoming.slug);
            return [
              {
                slug: incoming.slug!,
                regionAr: incoming.regionAr ?? "",
                regionEn: incoming.regionEn ?? "",
                headlineAr: incoming.headlineAr ?? "",
                headlineEn: incoming.headlineEn ?? "",
                severity: incoming.severity ?? 1,
              },
              ...without,
            ];
          });
        }
        void refetch();
      }
    },
    { topics: ["crisis.created", "crisis.updated"] },
  );

  const visible = crises.filter((c) => {
    const d = dismissed[c.slug];
    if (!d) return true;
    return Date.now() - d > 24 * 60 * 60 * 1000;
  });
  if (visible.length === 0) return null;
  const top = visible.reduce((a, b) => (b.severity > a.severity ? b : a), visible[0]);

  const dismiss = () => {
    const next = { ...dismissed, [top.slug]: Date.now() };
    setDismissed(next);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const isHigh = top.severity >= 4;

  return (
    <div
      className={`relative border-b rc-fade-down overflow-hidden ${
        isHigh ? "crisis-banner-glass-rose" : "crisis-banner-glass-amber"
      } text-white`}
      dir={isRtl ? "rtl" : "ltr"}
      role="status"
      aria-live="polite"
      data-testid="crisis-banner"
    >
      {/* Severity side bar */}
      <div
        className={`absolute inset-y-0 start-0 w-1 ${
          isHigh ? "bg-rose-300" : "bg-amber-300"
        }`}
        aria-hidden
      />
      <div className="container mx-auto max-w-7xl px-5 py-2.5 flex items-center gap-3 text-sm">
        {/* Pulsing radio icon */}
        <span className="relative flex items-center shrink-0" aria-hidden>
          <span className={`absolute h-5 w-5 rounded-full opacity-40 animate-ping ${
            isHigh ? "bg-rose-300" : "bg-amber-300"
          }`} />
          <Radio className="relative h-4 w-4" />
        </span>
        {/* Severity badge */}
        <span
          className={`hidden sm:inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
            isHigh
              ? "bg-rose-500/30 border-rose-300/40 text-rose-100"
              : "bg-amber-500/30 border-amber-300/40 text-amber-100"
          }`}
        >
          SEV-{top.severity}
        </span>
        <span className="font-semibold shrink-0">
          {isRtl ? "وَضع أَزَمة نَشِط" : "Crisis mode active"}
        </span>
        <span className="text-white/85 truncate flex-1 min-w-0">
          {isRtl ? top.headlineAr || top.headlineEn : top.headlineEn || top.headlineAr}
          {" · "}
          {isRtl ? top.regionAr || top.regionEn : top.regionEn || top.regionAr}
        </span>
        <Link
          href="/crisis-mode"
          className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white/20 hover:bg-white/30 transition-colors px-3 py-1 text-xs font-semibold"
        >
          {isRtl ? "تَفاصيل" : "Details"}
          <ArrowRight className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
        </Link>
        <button
          onClick={dismiss}
          aria-label={isRtl ? "إِخفاء" : "Dismiss"}
          className="rounded-full p-1 hover:bg-white/20 transition-colors"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
