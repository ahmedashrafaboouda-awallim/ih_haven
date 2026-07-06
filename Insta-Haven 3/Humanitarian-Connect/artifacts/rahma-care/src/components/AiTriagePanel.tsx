import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import {
  useGenerateCaseAiTriage,
  useApplyCaseAiTriage,
} from "@workspace/api-client-react";
import AiGroundingChips, { type GroundingRef } from "@/components/AiGroundingChips";
import AiGroundingQualityBadge from "@/components/AiGroundingQualityBadge";

interface AiTriageSuggestion {
  suggestedNeedTypes: string[];
  suggestedUrgency: "critical" | "high" | "medium" | "low";
  riskFlags: string[];
  reasoningAr: string;
  reasoningEn: string;
}

interface Props {
  caseId: string;
  caseRowId: string;
  canEdit: boolean;
  currentNeedTypes: string[];
  currentUrgency: string;
  suggestion: AiTriageSuggestion | null;
  generatedAt: string | null;
  model: string | null;
  /**
   * Optional grounding chunks the model used. When the backend extends the
   * triage response to include retrieved sources, pass them here. The badge
   * still renders in its honest "Not grounded" state when the array is empty
   * — never silently hidden — so reviewers always see the trust signal.
   */
  groundingChunks?: GroundingRef[];
  onChanged: () => void;
}

const URGENCY_COLORS: Record<string, string> = {
  critical: "bg-red-500/10 text-red-700 border-red-500/30 dark:text-red-300",
  high: "bg-orange-500/10 text-orange-700 border-orange-500/30 dark:text-orange-300",
  medium: "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300",
  low: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-300",
};

function arrayEqualUnordered(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
}

export default function AiTriagePanel({
  caseId,
  caseRowId,
  canEdit,
  currentNeedTypes,
  currentUrgency,
  suggestion,
  generatedAt,
  model,
  groundingChunks,
  onChanged,
}: Props) {
  const { t, isRtl } = useLanguage();
  const generateMutation = useGenerateCaseAiTriage();
  const applyMutation = useApplyCaseAiTriage();
  const [applyNeedTypes, setApplyNeedTypes] = useState(true);
  const [applyUrgency, setApplyUrgency] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const needTypesDiffers = useMemo(
    () =>
      suggestion
        ? !arrayEqualUnordered(suggestion.suggestedNeedTypes, currentNeedTypes)
        : false,
    [suggestion, currentNeedTypes],
  );
  const urgencyDiffers = suggestion
    ? suggestion.suggestedUrgency !== currentUrgency
    : false;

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
                ? `تعذّر إنشاء الاقتراح. ${msg}`
                : `Could not generate suggestion. ${msg}`,
            );
          }
        },
      },
    );
  };

  const handleApply = () => {
    setErrorMsg(null);
    if (!applyNeedTypes && !applyUrgency) return;
    if (!generatedAt) return;
    applyMutation.mutate(
      {
        id: caseRowId,
        data: { applyNeedTypes, applyUrgency, expectedGeneratedAt: generatedAt },
      },
      {
        onSuccess: () => onChanged(),
        onError: (err: any) => {
          const status = err?.response?.status;
          const msg = err?.response?.data?.message || err?.message || "";
          if (status === 409) {
            setErrorMsg(
              isRtl
                ? "الاقتراح تغيّر منذ أن فتحت هذه الحالة. أعد تحميل الصفحة وراجع الاقتراح الجديد."
                : "The suggestion changed since you opened this case. Reload and review the new one.",
            );
          } else {
            setErrorMsg(
              isRtl ? `تعذّر تطبيق الاقتراح. ${msg}` : `Could not apply suggestion. ${msg}`,
            );
          }
        },
      },
    );
  };

  if (!canEdit && !suggestion) return null;

  return (
    <div
      className="bg-card rounded-xl border-2 border-primary/30 shadow-sm p-5"
      data-testid="ai-triage-panel"
    >
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div>
          <h3 className="font-semibold text-foreground flex items-center gap-2">
            <span className="text-lg">🤖</span>
            <span>
              {isRtl ? "فرز ذكي مساعد بالذكاء الاصطناعي" : "AI-Assisted Triage"}
            </span>
            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-primary/40 text-primary bg-primary/5">
              {isRtl ? "اقتراح" : "Suggestion"}
            </span>
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {isRtl
              ? "اقتراح من نموذج لغوي. يجب على موظف بشري مراجعته قبل تطبيقه على الحالة."
              : "Suggestion from a language model. A human must review before applying it to the case."}
          </p>
          {generatedAt && model && (
            <p className="text-[11px] text-muted-foreground mt-1 font-mono" dir="ltr">
              {model} · {new Date(generatedAt).toLocaleString()}
            </p>
          )}
        </div>
        {canEdit && (
          <Button
            size="sm"
            variant={suggestion ? "outline" : "default"}
            onClick={handleGenerate}
            disabled={generateMutation.isPending}
            data-testid="ai-triage-generate"
          >
            {generateMutation.isPending ? (
              <span className="inline-flex items-center gap-2">
                <span className="rc-dots" aria-hidden>
                  <span /><span /><span />
                </span>
                <span>{isRtl ? "جارٍ التحليل…" : "Analysing…"}</span>
              </span>
            ) : suggestion ? (
              isRtl ? "إعادة إنشاء" : "Regenerate"
            ) : (
              isRtl ? "إنشاء اقتراح" : "Generate suggestion"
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

      {!suggestion && !generateMutation.isPending && (
        <p className="text-sm text-muted-foreground italic">
          {isRtl
            ? "لا يوجد اقتراح بعد. اضغط «إنشاء اقتراح» ليقرأ النموذج بيانات الحالة ويقترح نوع الاحتياج والإلحاح."
            : "No suggestion yet. Click 'Generate suggestion' to have the model read this case and propose need types + urgency."}
        </p>
      )}

      {suggestion && (
        <div className="space-y-4">
          {/* Trust signal — always shown when there's an AI result, even if
              the backend hasn't wired retrieval yet (red "Not grounded" state). */}
          <div className="flex flex-wrap items-center gap-2" data-testid="ai-triage-grounding">
            <AiGroundingQualityBadge count={groundingChunks?.length ?? 0} variant="reference" />
            {groundingChunks && groundingChunks.length > 0 && (
              <AiGroundingChips chunks={groundingChunks} variant="reference" />
            )}
          </div>

          {/* Suggested urgency */}
          <div>
            <div className="text-xs font-medium text-muted-foreground mb-1">
              {isRtl ? "مستوى الإلحاح المقترح" : "Suggested urgency"}
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <span
                className={`text-xs px-2 py-1 rounded-full border font-medium ${URGENCY_COLORS[suggestion.suggestedUrgency]}`}
                data-testid="ai-suggested-urgency"
              >
                {t(`priority.${suggestion.suggestedUrgency}`)}
              </span>
              <span className="text-xs text-muted-foreground">
                {isRtl ? "الحالي:" : "Current:"} {t(`priority.${currentUrgency}`)}
              </span>
              {urgencyDiffers && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  {isRtl ? "مختلف" : "differs"}
                </span>
              )}
            </div>
          </div>

          {/* Suggested need types */}
          <div>
            <div className="text-xs font-medium text-muted-foreground mb-1">
              {isRtl ? "أنواع الاحتياج المقترحة" : "Suggested need types"}
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestion.suggestedNeedTypes.length === 0 ? (
                <span className="text-xs text-muted-foreground italic">
                  {isRtl ? "(لا شيء)" : "(none)"}
                </span>
              ) : (
                suggestion.suggestedNeedTypes.map((n) => (
                  <span
                    key={n}
                    className="text-xs bg-primary/10 text-primary border border-primary/20 px-2 py-1 rounded-full"
                  >
                    {t(`need.${n}`) || n}
                  </span>
                ))
              )}
              {needTypesDiffers && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 self-center">
                  {isRtl ? "مختلف عن الحالي" : "differs from current"}
                </span>
              )}
            </div>
          </div>

          {/* Risk flags */}
          {suggestion.riskFlags.length > 0 && (
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">
                {isRtl ? "علامات تحذير" : "Risk flags"}
              </div>
              <div className="flex flex-wrap gap-2">
                {suggestion.riskFlags.map((f, i) => (
                  <span
                    key={`${f}-${i}`}
                    className="text-xs bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/30 px-2 py-0.5 rounded-full font-mono"
                    dir="ltr"
                  >
                    ⚠ {f}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Reasoning */}
          <div>
            <div className="text-xs font-medium text-muted-foreground mb-1">
              {isRtl ? "تعليل النموذج" : "Model reasoning"}
            </div>
            <p
              className="text-sm text-foreground bg-muted/30 border rounded-md px-3 py-2 leading-relaxed"
              dir={isRtl ? "rtl" : "ltr"}
            >
              {isRtl ? suggestion.reasoningAr : suggestion.reasoningEn}
            </p>
          </div>

          {/* Apply controls */}
          {canEdit && (needTypesDiffers || urgencyDiffers) && (
            <div className="border-t pt-4 space-y-2">
              <div className="text-xs font-medium text-muted-foreground">
                {isRtl ? "اختر ما تريد تطبيقه:" : "Choose what to apply:"}
              </div>
              <div className="flex flex-wrap gap-4">
                {needTypesDiffers && (
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyNeedTypes}
                      onChange={(e) => setApplyNeedTypes(e.target.checked)}
                      className="h-4 w-4"
                      data-testid="apply-need-types"
                    />
                    {isRtl ? "أنواع الاحتياج" : "Need types"}
                  </label>
                )}
                {urgencyDiffers && (
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyUrgency}
                      onChange={(e) => setApplyUrgency(e.target.checked)}
                      className="h-4 w-4"
                      data-testid="apply-urgency"
                    />
                    {isRtl ? "مستوى الإلحاح" : "Urgency level"}
                  </label>
                )}
              </div>
              <Button
                size="sm"
                onClick={handleApply}
                disabled={
                  applyMutation.isPending ||
                  (!applyNeedTypes && !applyUrgency) ||
                  (!needTypesDiffers && !urgencyDiffers)
                }
                data-testid="ai-triage-apply"
              >
                {applyMutation.isPending ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="rc-dots" aria-hidden>
                      <span /><span /><span />
                    </span>
                    <span>{isRtl ? "جارٍ التطبيق…" : "Applying…"}</span>
                  </span>
                ) : (
                  isRtl ? "تطبيق المُحدَّد" : "Apply selected"
                )}
              </Button>
            </div>
          )}

          {!needTypesDiffers && !urgencyDiffers && (
            <div className="text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/5 border border-emerald-500/20 rounded-md px-3 py-2">
              {isRtl
                ? "✓ الحقول الحالية مطابقة لاقتراح النموذج."
                : "✓ Current fields already match the model's suggestion."}
            </div>
          )}
        </div>
      )}
      <div className="text-[10px] text-muted-foreground/70 mt-4 pt-3 border-t italic" dir={isRtl ? "rtl" : "ltr"}>
        {caseId}
      </div>
    </div>
  );
}
