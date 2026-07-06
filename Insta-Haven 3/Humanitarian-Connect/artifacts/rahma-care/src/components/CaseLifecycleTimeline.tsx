import React from "react";
import { Check, Circle, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

type CaseStatus =
  | "new"
  | "under_review"
  | "verified"
  | "assigned"
  | "resolved"
  | "rejected"
  | "escalated";

const HAPPY_PATH: ReadonlyArray<{
  id: Exclude<CaseStatus, "rejected" | "escalated">;
  ar: string;
  en: string;
}> = [
  { id: "new",          ar: "أُرسِل الطَلَب",   en: "Submitted" },
  { id: "under_review", ar: "قَيد المُراجَعة",  en: "Under review" },
  { id: "verified",     ar: "تَمَّ التَحَقُّق",  en: "Verified" },
  { id: "assigned",     ar: "تَمَّ التَكليف",    en: "Assigned" },
  { id: "resolved",     ar: "اُكتُمِل",         en: "Resolved" },
];

function indexOfStatus(status: CaseStatus): number {
  switch (status) {
    case "new":          return 0;
    case "under_review": return 1;
    case "verified":     return 2;
    case "assigned":     return 3;
    case "resolved":     return 4;
    case "escalated":    return 1;  // shown sitting at the review stage
    case "rejected":     return -1; // handled separately
  }
}

interface Props {
  status: CaseStatus;
  className?: string;
}

/**
 * Visual case-lifecycle timeline shown on the public tracker.
 *
 * - HAPPY PATH (new → under_review → verified → assigned → resolved):
 *   prior stages get a green check, current stage is highlighted, future
 *   stages are muted.
 * - REJECTED: shows where the case stopped, with a red X marker and an
 *   explanatory note. We never invent a "reason" — the staff comment is
 *   shown elsewhere in the page if/when the API exposes it.
 * - ESCALATED: rendered at the review stage with an amber tone.
 *
 * Fully RTL-safe (uses logical CSS) and bilingual.
 */
export default function CaseLifecycleTimeline({ status, className = "" }: Props) {
  const { isRtl } = useLanguage();
  const isRejected = status === "rejected";
  const isEscalated = status === "escalated";
  const currentIdx = indexOfStatus(status);

  const heading = isRtl ? "مَسار حالَتِك" : "Your case journey";
  const sub = isRejected
    ? (isRtl
        ? "أُغلِق هذا الطَلَب. تَواصَل مَعَنا إِذا كانَت لَدَيك مُستَنَدات إِضافيّة."
        : "This request has been closed. Contact us if you have additional documents.")
    : (isRtl
        ? "هذِه المَراحِل تَنتَقِل مِن اليَمين إِلى اليَسار، ويَتَحَقَّقُها بَشَر — لا قَرارات آليّة."
        : "Stages advance left-to-right and are reviewed by humans — no automatic decisions.");

  return (
    <div
      className={`rounded-2xl border bg-card p-5 sm:p-6 shadow-sm ${className}`}
      data-testid="case-lifecycle-timeline"
      aria-label={heading}
    >
      <div className="mb-5">
        <h3 className="text-base font-semibold text-foreground">{heading}</h3>
        <p className="text-xs text-muted-foreground mt-1">{sub}</p>
      </div>

      {/* Desktop: horizontal */}
      <ol className="hidden sm:flex items-start justify-between gap-2 relative">
        {HAPPY_PATH.map((stage, idx) => {
          const reachedHappy = !isRejected && idx <= currentIdx;
          const isCurrentHappy = !isRejected && idx === currentIdx;
          const isReachedRejected = isRejected && idx === 0; // submitted always reached
          const reached = reachedHappy || isReachedRejected;
          const isLast = idx === HAPPY_PATH.length - 1;

          let dotClass = "bg-muted text-muted-foreground border-border";
          let lineClass = "bg-border";
          if (isRejected && idx === 0) {
            dotClass = "bg-red-100 text-red-700 border-red-300";
          } else if (isEscalated && idx === 1) {
            dotClass = "bg-amber-100 text-amber-700 border-amber-300";
          } else if (isCurrentHappy) {
            dotClass = "bg-primary text-primary-foreground border-primary ring-4 ring-primary/15";
          } else if (reached) {
            dotClass = "bg-emerald-100 text-emerald-700 border-emerald-300";
            lineClass = "bg-emerald-300";
          }

          return (
            <li
              key={stage.id}
              className="flex-1 flex flex-col items-center text-center relative"
              data-testid={`timeline-stage-${stage.id}`}
            >
              {/* connector line to NEXT step */}
              {!isLast && (
                <span
                  aria-hidden
                  className={`absolute top-4 h-0.5 ${lineClass}`}
                  style={
                    isRtl
                      ? { right: "calc(-50% + 1rem)", left: "auto", width: "calc(100% - 2rem)" }
                      : { left: "calc(50% + 1rem)", right: "auto", width: "calc(100% - 2rem)" }
                  }
                />
              )}
              <span
                className={`relative z-10 inline-flex items-center justify-center w-8 h-8 rounded-full border-2 ${dotClass}`}
              >
                {isRejected && idx === 0 ? (
                  <X className="h-4 w-4" aria-hidden />
                ) : reached && !isCurrentHappy ? (
                  <Check className="h-4 w-4" aria-hidden />
                ) : isCurrentHappy ? (
                  <span className="text-[11px] font-bold">{idx + 1}</span>
                ) : (
                  <Circle className="h-2 w-2 fill-current" aria-hidden />
                )}
              </span>
              <span
                className={`mt-2 text-xs font-medium leading-tight ${
                  reached || isCurrentHappy ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {isRtl ? stage.ar : stage.en}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Mobile: vertical */}
      <ol className="sm:hidden space-y-3">
        {HAPPY_PATH.map((stage, idx) => {
          const reachedHappy = !isRejected && idx <= currentIdx;
          const isCurrentHappy = !isRejected && idx === currentIdx;
          const reached = reachedHappy || (isRejected && idx === 0);

          let dotClass = "bg-muted text-muted-foreground border-border";
          if (isRejected && idx === 0) {
            dotClass = "bg-red-100 text-red-700 border-red-300";
          } else if (isCurrentHappy) {
            dotClass = "bg-primary text-primary-foreground border-primary";
          } else if (reached) {
            dotClass = "bg-emerald-100 text-emerald-700 border-emerald-300";
          }

          return (
            <li key={stage.id} className="flex items-center gap-3">
              <span
                className={`inline-flex items-center justify-center w-7 h-7 rounded-full border-2 flex-shrink-0 ${dotClass}`}
              >
                {isRejected && idx === 0 ? (
                  <X className="h-3.5 w-3.5" aria-hidden />
                ) : reached && !isCurrentHappy ? (
                  <Check className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <span className="text-[11px] font-bold">{idx + 1}</span>
                )}
              </span>
              <span
                className={`text-sm ${
                  reached || isCurrentHappy ? "text-foreground font-medium" : "text-muted-foreground"
                }`}
              >
                {isRtl ? stage.ar : stage.en}
              </span>
            </li>
          );
        })}
      </ol>

      {(isRejected || isEscalated) && (
        <div
          className={`mt-5 rounded-lg p-3 text-xs ${
            isRejected
              ? "bg-red-50 border border-red-200 text-red-700"
              : "bg-amber-50 border border-amber-200 text-amber-700"
          }`}
          role="note"
        >
          {isRejected
            ? isRtl
              ? "كُلّ قَرارات الرَفض تَمُرّ بِمُراجَعة بَشَريّة وتَحمِل سَبَبًا مَكتوبًا. لا قَرارات آليّة."
              : "Every rejection passes through a human and carries a written reason. No automatic decisions."
            : isRtl
              ? "تَمَّ تَصعيد الحالة لِلمُراجَعة الإِشرافيّة."
              : "This case was escalated for senior review."}
        </div>
      )}
    </div>
  );
}
