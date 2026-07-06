import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import { useGenerateCaseAiAuditorSummary } from "@workspace/api-client-react";
import AiGroundingChips, { type GroundingRef } from "@/components/AiGroundingChips";
import AiGroundingQualityBadge from "@/components/AiGroundingQualityBadge";

interface AiAuditorSummaryData {
  summaryAr: string;
  summaryEn: string;
  keyEvents: string[];
  openQuestions: string[];
}

// Shape we read off the orval-generated mutation error. Kept narrow on
// purpose — we only inspect the HTTP status and a server-supplied message.
interface MutationErrorLike {
  response?: { status?: number; data?: { message?: string } };
  message?: string;
}

interface Props {
  caseId: string;
  caseRowId: string;
  canGenerate: boolean;
  summary: AiAuditorSummaryData | null;
  generatedAt: string | null;
  model: string | null;
  /** Optional grounding chunks; see AiTriagePanel docstring. */
  groundingChunks?: GroundingRef[];
  onChanged: () => void;
}

export default function AiAuditorSummaryPanel({
  caseId,
  caseRowId,
  canGenerate,
  summary,
  generatedAt,
  model,
  groundingChunks,
  onChanged,
}: Props) {
  const { isRtl } = useLanguage();
  const generateMutation = useGenerateCaseAiAuditorSummary();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerate = () => {
    setErrorMsg(null);
    generateMutation.mutate(
      { id: caseRowId },
      {
        onSuccess: () => onChanged(),
        onError: (rawErr: unknown) => {
          const err = rawErr as MutationErrorLike;
          const status = err?.response?.status;
          const msg = err?.response?.data?.message || err?.message || "";
          if (status === 503) {
            setErrorMsg(
              isRtl
                ? "تكامل الذكاء الاصطناعي غير مُهيّأ على هذا الخادم."
                : "AI integration is not configured on this server.",
            );
          } else if (status === 502) {
            setErrorMsg(
              isRtl
                ? "النموذج أعطى ردّاً غير مفهوم. حاول مرّة أخرى."
                : "The AI model returned an unparseable response. Please try again.",
            );
          } else {
            setErrorMsg(
              isRtl
                ? `تعذّر إنشاء الملخّص. ${msg}`
                : `Could not generate summary. ${msg}`,
            );
          }
        },
      },
    );
  };

  if (!canGenerate && !summary) return null;

  return (
    <div
      className="bg-card rounded-xl border-2 border-primary/30 shadow-sm p-5"
      data-testid="ai-auditor-summary-panel"
    >
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div>
          <h3 className="font-semibold text-foreground flex items-center gap-2">
            <span className="text-lg">🧾</span>
            <span>
              {isRtl
                ? "ملخّص المدقّق بمساعدة الذكاء الاصطناعي"
                : "AI-Assisted Auditor Summary"}
            </span>
            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-primary/40 text-primary bg-primary/5">
              {isRtl ? "للمراجعة" : "Review"}
            </span>
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {isRtl
              ? "ملخّص تنفيذي مولّد آلياً من سجل الحالة الكامل. اقرأه كأداة قراءة سريعة فقط — القرار النهائي يبقى للمدقّق."
              : "An auto-generated executive summary of the full case timeline. Use it as a reading aid only — the final judgement stays with the auditor."}
          </p>
          {generatedAt && model && (
            <p
              className="text-[11px] text-muted-foreground mt-1 font-mono"
              dir="ltr"
            >
              {model} · {new Date(generatedAt).toLocaleString()}
            </p>
          )}
        </div>
        {canGenerate && (
          <Button
            size="sm"
            variant={summary ? "outline" : "default"}
            onClick={handleGenerate}
            disabled={generateMutation.isPending}
            data-testid="ai-auditor-summary-generate"
          >
            {generateMutation.isPending ? (
              <span className="inline-flex items-center gap-2">
                <span className="rc-dots" aria-hidden>
                  <span /><span /><span />
                </span>
                <span>{isRtl ? "جارٍ التلخيص…" : "Summarising…"}</span>
              </span>
            ) : summary ? (
              isRtl ? "إعادة التلخيص" : "Regenerate"
            ) : (
              isRtl ? "إنشاء ملخّص" : "Generate summary"
            )}
          </Button>
        )}
      </div>

      {errorMsg && (
        <div
          className="text-sm text-destructive bg-destructive/5 border border-destructive/20 rounded-md px-3 py-2 mb-3"
          role="alert"
        >
          {errorMsg}
        </div>
      )}

      {!summary && !generateMutation.isPending && (
        <p className="text-sm text-muted-foreground italic">
          {isRtl
            ? "لم يُنشأ ملخّص بعد. اضغط «إنشاء ملخّص» ليقرأ النموذج سجلّ الحالة كاملاً ويعطيك ملخّصاً قصيراً."
            : "No summary yet. Click 'Generate summary' to have the model read the full case timeline and return a short executive summary."}
        </p>
      )}

      {summary && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2" data-testid="ai-auditor-grounding">
            <AiGroundingQualityBadge count={groundingChunks?.length ?? 0} variant="reference" />
            {groundingChunks && groundingChunks.length > 0 && (
              <AiGroundingChips chunks={groundingChunks} variant="reference" />
            )}
          </div>
          <div
            className="text-sm text-foreground bg-muted/30 border rounded-md px-3 py-3 leading-relaxed whitespace-pre-wrap"
            dir={isRtl ? "rtl" : "ltr"}
            data-testid="ai-auditor-summary-text"
          >
            {isRtl ? summary.summaryAr : summary.summaryEn}
          </div>

          {summary.keyEvents.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                {isRtl ? "أحداث رئيسية" : "Key events"}
              </h4>
              <ul
                className="text-sm text-foreground space-y-1.5 list-disc list-inside"
                dir="ltr"
                data-testid="ai-auditor-summary-events"
              >
                {summary.keyEvents.map((ev, i) => (
                  <li key={i} className="leading-relaxed">{ev}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.openQuestions.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300 mb-2">
                {isRtl ? "أسئلة مفتوحة للمدقّق" : "Open questions for the auditor"}
              </h4>
              <ul
                className="text-sm text-amber-800 dark:text-amber-200 bg-amber-500/5 border border-amber-500/20 rounded-md px-3 py-2 space-y-1.5 list-disc list-inside"
                dir="ltr"
                data-testid="ai-auditor-summary-questions"
              >
                {summary.openQuestions.map((q, i) => (
                  <li key={i} className="leading-relaxed">{q}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div
        className="text-[10px] text-muted-foreground/70 mt-4 pt-3 border-t italic"
        dir={isRtl ? "rtl" : "ltr"}
      >
        {caseId}
      </div>
    </div>
  );
}
