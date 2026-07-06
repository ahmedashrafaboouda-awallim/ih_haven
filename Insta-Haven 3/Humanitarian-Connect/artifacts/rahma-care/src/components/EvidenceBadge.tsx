import React from "react";
import { CheckCircle2, Clock, Link2, FileWarning } from "lucide-react";

// EvidenceBadge — Proof-of-Reality inline badge for public data cards.
//
// Honest, never-overstated provenance signal. Only renders what is true:
//   - status:         derived from publication state only — does NOT claim
//                     editorial fact-check unless such a signal exists in
//                     the schema. "published" means "released by editorial
//                     desk" (the desk's act of publishing), nothing more.
//   - sources:        count of source URLs attached to the record
//   - lastUpdated:    rounded-to-day to avoid implying real-time precision
//
// The component never asserts certainty about the underlying field reality;
// it only surfaces what the system already knows about the record itself.

export type EvidenceStatus = "published" | "draft" | "archived" | "estimate";

export interface EvidenceBadgeProps {
  status: EvidenceStatus;
  sourceCount: number;
  lastUpdated?: string | null; // ISO timestamp
  size?: "sm" | "md";
  isRtl?: boolean;
  className?: string;
}

const STATUS_TEXT: Record<
  EvidenceStatus,
  { ar: string; en: string; tone: string; Icon: typeof CheckCircle2 }
> = {
  published: {
    ar: "مَنشور",
    en: "Published",
    tone:
      "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    Icon: CheckCircle2,
  },
  draft: {
    ar: "غَير مَنشور",
    en: "Unpublished",
    tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
    Icon: FileWarning,
  },
  archived: {
    ar: "مُؤَرشَف",
    en: "Archived",
    tone: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30",
    Icon: FileWarning,
  },
  estimate: {
    ar: "تَقدير مُجَمَّع",
    en: "Aggregated estimate",
    tone: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30",
    Icon: FileWarning,
  },
};

function fmtUpdated(iso: string, isRtl: boolean): string {
  try {
    const d = new Date(iso);
    const ms = Date.now() - d.getTime();
    const hours = Math.floor(ms / 3_600_000);
    if (hours < 24) return isRtl ? "اليوم" : "today";
    const days = Math.floor(hours / 24);
    if (days < 30) return isRtl ? `قَبل ${days} يوم` : `${days}d ago`;
    return d.toLocaleDateString(isRtl ? "ar-EG" : "en-GB", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

export default function EvidenceBadge({
  status,
  sourceCount,
  lastUpdated,
  size = "sm",
  isRtl = false,
  className = "",
}: EvidenceBadgeProps) {
  const cfg = STATUS_TEXT[status];
  const StatusIcon = cfg.Icon;
  const padding = size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";
  const updatedText = lastUpdated ? fmtUpdated(lastUpdated, isRtl) : "";
  const sourcesLabel = isRtl
    ? `${sourceCount} مَصدَر`
    : `${sourceCount} source${sourceCount === 1 ? "" : "s"}`;

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}
      data-testid="evidence-badge"
      aria-label={isRtl ? "شارة دَليل المَصدَر" : "Evidence badge"}
    >
      <span
        className={`inline-flex items-center gap-1 rounded-full border ${cfg.tone} ${padding} font-medium`}
      >
        <StatusIcon className="h-3 w-3" aria-hidden />
        {isRtl ? cfg.ar : cfg.en}
      </span>
      <span
        className={`inline-flex items-center gap-1 rounded-full border border-border bg-background/60 text-muted-foreground ${padding}`}
      >
        <Link2 className="h-3 w-3" aria-hidden />
        {sourcesLabel}
      </span>
      {updatedText && (
        <span
          className={`inline-flex items-center gap-1 rounded-full border border-border bg-background/60 text-muted-foreground ${padding}`}
        >
          <Clock className="h-3 w-3" aria-hidden />
          {updatedText}
        </span>
      )}
    </div>
  );
}
