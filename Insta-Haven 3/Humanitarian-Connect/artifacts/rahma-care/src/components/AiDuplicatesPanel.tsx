import React, { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import { useGenerateCaseAiDuplicateCheck } from "@workspace/api-client-react";
import AiGroundingChips, { type GroundingRef } from "@/components/AiGroundingChips";
import AiGroundingQualityBadge from "@/components/AiGroundingQualityBadge";

interface AiDuplicateMatch {
  candidateCaseId: string;
  similarityScore: number;
  reasonAr: string;
  reasonEn: string;
  matchedFields: string[];
}

interface AiDuplicatesResult {
  matches: AiDuplicateMatch[];
  conclusionAr: string;
  conclusionEn: string;
}

interface Props {
  caseId: string;
  caseRowId: string;
  canEdit: boolean;
  result: AiDuplicatesResult | null;
  generatedAt: string | null;
  model: string | null;
  /** Optional grounding chunks; see AiTriagePanel docstring. */
  groundingChunks?: GroundingRef[];
  onChanged: () => void;
}

function scoreColor(score: number): string {
  if (score >= 80) return "bg-red-500/10 text-red-700 border-red-500/30 dark:text-red-300";
  if (score >= 65) return "bg-orange-500/10 text-orange-700 border-orange-500/30 dark:text-orange-300";
  return "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300";
}

export default function AiDuplicatesPanel({
  caseId,
  caseRowId,
  canEdit,
  result,
  generatedAt,
  model,
  groundingChunks,
  onChanged,
}: Props) {
  const { isRtl } = useLanguage();
  const generateMutation = useGenerateCaseAiDuplicateCheck();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerate = () => {
    setErrorMsg(null);
    generateMutation.mutate(
      { id: caseRowId },
      {
        onSuccess: () => onChanged(),
        onError: (err: any) => {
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
                ? `تعذّر إجراء الفحص. ${msg}`
                : `Could not run the check. ${msg}`,
            );
          }
        },
      },
    );
  };

  if (!canEdit && !result) return null;

  return (
    <div
      className="bg-card rounded-xl border-2 border-primary/30 shadow-sm p-5"
      data-testid="ai-duplicates-panel"
    >
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div>
          <h3 className="font-semibold text-foreground flex items-center gap-2">
            <span className="text-lg">🤖</span>
            <span>
              {isRtl
                ? "كشف الطلبات المكررة بمساعدة الذكاء الاصطناعي"
                : "AI-Assisted Duplicate Check"}
            </span>
            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-primary/40 text-primary bg-primary/5">
              {isRtl ? "اقتراح" : "Suggestion"}
            </span>
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {isRtl
              ? "نتائج تحليل من نموذج لغوي. يجب على موظف بشري التحقق قبل اعتبار أي حالة مكررة."
              : "Results of a language-model analysis. A human must verify before any case is considered a duplicate."}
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
        {canEdit && (
          <Button
            size="sm"
            variant={result ? "outline" : "default"}
            onClick={handleGenerate}
            disabled={generateMutation.isPending}
            data-testid="ai-duplicates-generate"
          >
            {generateMutation.isPending ? (
              <span className="inline-flex items-center gap-2">
                <span className="rc-dots" aria-hidden>
                  <span /><span /><span />
                </span>
                <span>{isRtl ? "جارٍ الفحص…" : "Checking…"}</span>
              </span>
            ) : result ? (
              isRtl ? "إعادة الفحص" : "Re-check"
            ) : (
              isRtl ? "إجراء الفحص" : "Run check"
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

      {!result && !generateMutation.isPending && (
        <p className="text-sm text-muted-foreground italic">
          {isRtl
            ? "لم يُجرَ فحص بعد. اضغط «إجراء الفحص» ليبحث النظام عن طلبات سابقة قد تكون مكررة لهذه الحالة."
            : "No check has been run yet. Click 'Run check' to search for prior applications that may be duplicates of this case."}
        </p>
      )}

      {result && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2" data-testid="ai-duplicates-grounding">
            <AiGroundingQualityBadge count={groundingChunks?.length ?? 0} variant="reference" />
            {groundingChunks && groundingChunks.length > 0 && (
              <AiGroundingChips chunks={groundingChunks} variant="reference" />
            )}
          </div>
          {result.matches.length === 0 ? (
            <div
              className="text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-500/5 border border-emerald-500/30 rounded-md px-3 py-3"
              data-testid="ai-duplicates-empty"
            >
              ✓ {isRtl ? result.conclusionAr : result.conclusionEn}
            </div>
          ) : (
            <>
              <div
                className="text-sm text-foreground bg-muted/30 border rounded-md px-3 py-2 leading-relaxed"
                dir={isRtl ? "rtl" : "ltr"}
                data-testid="ai-duplicates-conclusion"
              >
                {isRtl ? result.conclusionAr : result.conclusionEn}
              </div>
              <div className="space-y-3" data-testid="ai-duplicates-matches">
                {result.matches.map((m) => (
                  <div
                    key={m.candidateCaseId}
                    className="border rounded-lg p-3 bg-muted/10"
                    data-testid="ai-duplicate-match"
                  >
                    <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs px-2 py-1 rounded-full border font-mono font-semibold ${scoreColor(m.similarityScore)}`}
                        >
                          {Math.round(m.similarityScore)}%
                        </span>
                        <Link
                          href={`/dashboard/cases/${encodeURIComponent(m.candidateCaseId)}`}
                          className="text-sm font-mono text-primary hover:underline"
                        >
                          <span dir="ltr">{m.candidateCaseId}</span>
                        </Link>
                      </div>
                      {m.matchedFields.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {m.matchedFields.map((f, i) => (
                            <span
                              key={`${f}-${i}`}
                              className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-mono"
                              dir="ltr"
                            >
                              {f}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <p
                      className="text-sm text-muted-foreground leading-relaxed"
                      dir={isRtl ? "rtl" : "ltr"}
                    >
                      {isRtl ? m.reasonAr : m.reasonEn}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground italic">
                {isRtl
                  ? "ملاحظة: هذه اقتراحات للمراجعة فقط. التحقق النهائي يتم بفتح كل حالة والمقارنة اليدوية."
                  : "Note: these are review suggestions only. Final verification is done by opening each case and comparing manually."}
              </p>
            </>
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
