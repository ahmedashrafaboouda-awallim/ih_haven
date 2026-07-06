import React from "react";

export interface CaseReportAuditorSummaryData {
  summaryAr: string;
  summaryEn: string;
  keyEvents: string[];
  openQuestions: string[];
}

interface Props {
  summary: CaseReportAuditorSummaryData | null | undefined;
  generatedAt: string | null | undefined;
  model: string | null | undefined;
}

export default function CaseReportAuditorSummarySection({
  summary,
  generatedAt,
  model,
}: Props) {
  if (!summary) return null;

  const hasEnglish = !!summary.summaryEn?.trim();
  const hasArabic = !!summary.summaryAr?.trim();
  const hasKeyEvents = Array.isArray(summary.keyEvents) && summary.keyEvents.length > 0;
  const hasOpenQuestions =
    Array.isArray(summary.openQuestions) && summary.openQuestions.length > 0;

  if (!hasEnglish && !hasArabic && !hasKeyEvents && !hasOpenQuestions) {
    return null;
  }

  const generatedAtLabel = generatedAt
    ? new Date(generatedAt).toLocaleString()
    : null;

  return (
    <section
      className="rounded-lg border-2 border-primary/40 bg-primary/[0.02] p-5 print:border print:border-black print:bg-white print:p-3"
      data-testid="case-report-auditor-summary"
    >
      <header className="mb-3 flex flex-wrap items-center gap-2 border-b border-primary/20 pb-2">
        <span className="text-base">🧾</span>
        <h2 className="text-base font-semibold text-foreground print:text-black">
          AI-Assisted Auditor Summary / ملخّص المدقّق بمساعدة الذكاء الاصطناعي
        </h2>
        <span
          className="rounded-full border border-primary/40 bg-primary/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary print:border-black print:bg-white print:text-black"
          data-testid="case-report-ai-assisted-badge"
        >
          AI-Assisted
        </span>
      </header>

      {(model || generatedAtLabel) && (
        <p
          className="mb-3 font-mono text-[11px] text-muted-foreground print:text-black"
          dir="ltr"
          data-testid="case-report-auditor-summary-meta"
        >
          {model ? <span data-testid="case-report-auditor-summary-model">{model}</span> : null}
          {model && generatedAtLabel ? " · " : null}
          {generatedAtLabel ? (
            <span data-testid="case-report-auditor-summary-generated-at">
              {generatedAtLabel}
            </span>
          ) : null}
        </p>
      )}

      <p className="mb-4 text-xs italic text-muted-foreground print:text-black">
        Auto-generated reading aid — the final judgement stays with the auditor.
      </p>

      {hasEnglish && (
        <div className="mb-4">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground print:text-black">
            Summary (English)
          </h3>
          <p
            className="whitespace-pre-wrap text-sm leading-relaxed text-foreground print:text-black"
            dir="ltr"
            data-testid="case-report-auditor-summary-en"
          >
            {summary.summaryEn}
          </p>
        </div>
      )}

      {hasArabic && (
        <div className="mb-4">
          <h3
            className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground print:text-black"
            dir="rtl"
          >
            الملخّص (العربية)
          </h3>
          <p
            className="whitespace-pre-wrap text-sm leading-relaxed text-foreground print:text-black"
            dir="rtl"
            data-testid="case-report-auditor-summary-ar"
          >
            {summary.summaryAr}
          </p>
        </div>
      )}

      {hasKeyEvents && (
        <div className="mb-4">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground print:text-black">
            Key events
          </h3>
          <ul
            className="list-inside list-disc space-y-1 text-sm leading-relaxed text-foreground print:text-black"
            dir="ltr"
            data-testid="case-report-auditor-summary-events"
          >
            {summary.keyEvents.map((ev, i) => (
              <li key={i}>{ev}</li>
            ))}
          </ul>
        </div>
      )}

      {hasOpenQuestions && (
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-amber-700 print:text-black">
            Open questions for the auditor
          </h3>
          <ul
            className="list-inside list-disc space-y-1 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm leading-relaxed text-amber-900 print:border-black print:bg-white print:text-black"
            dir="ltr"
            data-testid="case-report-auditor-summary-questions"
          >
            {summary.openQuestions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
