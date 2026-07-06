import { useLanguage } from "@/lib/i18n";

export type HonestyStatus = "live" | "partial" | "roadmap";

const META: Record<HonestyStatus, {
  ar: string;
  en: string;
  pillClass: string;
  dotClass: string;
  pulse: boolean;
}> = {
  live: {
    ar: "مُتاح",
    en: "Live",
    pillClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900",
    dotClass: "bg-emerald-500",
    pulse: true,
  },
  partial: {
    ar: "جُزئيّ",
    en: "Partial",
    pillClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900",
    dotClass: "bg-amber-500",
    pulse: false,
  },
  roadmap: {
    ar: "ضِمن الخارِطة",
    en: "Roadmap",
    pillClass: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-700",
    dotClass: "bg-slate-400",
    pulse: false,
  },
};

interface HonestyBadgeProps {
  status: HonestyStatus;
  label?: { ar: string; en: string };
  size?: "sm" | "md";
  className?: string;
}

export default function HonestyBadge({ status, label, size = "md", className = "" }: HonestyBadgeProps) {
  const { isRtl } = useLanguage();
  const meta = META[status];
  const text = label ? (isRtl ? label.ar : label.en) : (isRtl ? meta.ar : meta.en);
  const sz =
    size === "sm"
      ? "px-2 py-0.5 text-[10.5px]"
      : "px-2.5 py-0.5 text-[11px]";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${sz} ${meta.pillClass} ${className}`}
      data-testid={`honesty-badge-${status}`}
      title={isRtl ? `حالة الميزة: ${text}` : `Feature status: ${text}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.dotClass} ${meta.pulse ? "animate-pulse" : ""}`}
        aria-hidden
      />
      {text}
    </span>
  );
}
