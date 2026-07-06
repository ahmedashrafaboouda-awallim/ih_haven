import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import {
  useGenerateCaseAiResponderMatch,
  useListResponders,
} from "@workspace/api-client-react";
import AiGroundingChips, { type GroundingRef } from "@/components/AiGroundingChips";
import AiGroundingQualityBadge from "@/components/AiGroundingQualityBadge";

interface AiResponderMatchEntry {
  responderId: string;
  fitScore: number;
  reasonAr: string;
  reasonEn: string;
  matchedSupportTypes: string[];
  coversGovernorate: boolean;
  cautions: string[];
}

interface AiResponderMatchResult {
  matches: AiResponderMatchEntry[];
  conclusionAr: string;
  conclusionEn: string;
}

interface Props {
  caseId: string;
  caseRowId: string;
  canEdit: boolean;
  result: AiResponderMatchResult | null;
  generatedAt: string | null;
  model: string | null;
  /** Optional grounding chunks; see AiTriagePanel docstring. */
  groundingChunks?: GroundingRef[];
  onChanged: () => void;
  onSelectResponder?: (responderId: string) => void;
}

function scoreColor(score: number): string {
  if (score >= 80) return "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-300";
  if (score >= 60) return "bg-sky-500/10 text-sky-700 border-sky-500/30 dark:text-sky-300";
  return "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300";
}

export default function AiResponderMatchPanel({
  caseId,
  caseRowId,
  canEdit,
  result,
  generatedAt,
  model,
  groundingChunks,
  onChanged,
  onSelectResponder,
}: Props) {
  const { isRtl } = useLanguage();
  const generateMutation = useGenerateCaseAiResponderMatch();
  const { data: respondersRaw = [] } = useListResponders();
  const responders: any[] = Array.isArray(respondersRaw) ? respondersRaw : [];
  const responderById = new Map<string, any>(responders.map((r) => [r.id, r]));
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
                ? `تعذّر اقتراح المستجيبين. ${msg}`
                : `Could not suggest responders. ${msg}`,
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
      data-testid="ai-responder-match-panel"
    >
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div>
          <h3 className="font-semibold text-foreground flex items-center gap-2">
            <span className="text-lg">🤖</span>
            <span>
              {isRtl
                ? "اقتراح المستجيبين بمساعدة الذكاء الاصطناعي"
                : "AI-Assisted Responder Match"}
            </span>
            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-primary/40 text-primary bg-primary/5">
              {isRtl ? "اقتراح" : "Suggestion"}
            </span>
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {isRtl
              ? "ترتيب من نموذج لغوي حسب نوع الدعم والمنطقة. منسّق بشري يجب أن يؤكّد الإسناد النهائي."
              : "A language-model ranking by support type and coverage. A human coordinator must confirm any final assignment."}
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
            data-testid="ai-responder-match-generate"
          >
            {generateMutation.isPending ? (
              <span className="inline-flex items-center gap-2">
                <span className="rc-dots" aria-hidden>
                  <span /><span /><span />
                </span>
                <span>{isRtl ? "جارٍ الترتيب…" : "Ranking…"}</span>
              </span>
            ) : result ? (
              isRtl ? "إعادة الاقتراح" : "Re-suggest"
            ) : (
              isRtl ? "اقتراح مستجيبين" : "Suggest responders"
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
            ? "لم يُجرَ اقتراح بعد. اضغط «اقتراح مستجيبين» ليرشّح النظام أنسب الشركاء/المتطوّعين لهذه الحالة."
            : "No suggestion has been generated yet. Click 'Suggest responders' to shortlist the best-fitting partners/volunteers for this case."}
        </p>
      )}

      {result && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2" data-testid="ai-match-grounding">
            <AiGroundingQualityBadge count={groundingChunks?.length ?? 0} variant="reference" />
            {groundingChunks && groundingChunks.length > 0 && (
              <AiGroundingChips chunks={groundingChunks} variant="reference" />
            )}
          </div>
          {result.matches.length === 0 ? (
            <div
              className="text-sm text-amber-700 dark:text-amber-300 bg-amber-500/5 border border-amber-500/30 rounded-md px-3 py-3"
              data-testid="ai-responder-match-empty"
            >
              ⚠ {isRtl ? result.conclusionAr : result.conclusionEn}
            </div>
          ) : (
            <>
              <div
                className="text-sm text-foreground bg-muted/30 border rounded-md px-3 py-2 leading-relaxed"
                dir={isRtl ? "rtl" : "ltr"}
                data-testid="ai-responder-match-conclusion"
              >
                {isRtl ? result.conclusionAr : result.conclusionEn}
              </div>
              <div className="space-y-3" data-testid="ai-responder-matches">
                {result.matches.map((m) => {
                  const r = responderById.get(m.responderId);
                  const name = r?.name ?? m.responderId;
                  const type = r?.type;
                  return (
                    <div
                      key={m.responderId}
                      className="border rounded-lg p-3 bg-muted/10"
                      data-testid="ai-responder-match"
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-xs px-2 py-1 rounded-full border font-mono font-semibold ${scoreColor(m.fitScore)}`}
                          >
                            {Math.round(m.fitScore)}%
                          </span>
                          <span className="text-sm font-semibold text-foreground">
                            {name}
                          </span>
                          {type && (
                            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border bg-background text-muted-foreground">
                              {type}
                            </span>
                          )}
                          {m.coversGovernorate ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 dark:text-emerald-300">
                              {isRtl ? "يغطّي المنطقة" : "Covers area"}
                            </span>
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 border border-amber-500/20 dark:text-amber-300">
                              {isRtl ? "خارج التغطية" : "Outside coverage"}
                            </span>
                          )}
                        </div>
                        {canEdit && onSelectResponder && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onSelectResponder(m.responderId)}
                            data-testid="ai-responder-match-select"
                          >
                            {isRtl ? "اختَر للإسناد" : "Choose for assignment"}
                          </Button>
                        )}
                      </div>
                      {m.matchedSupportTypes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {m.matchedSupportTypes.map((s, i) => (
                            <span
                              key={`${s}-${i}`}
                              className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-mono"
                              dir="ltr"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      )}
                      <p
                        className="text-sm text-muted-foreground leading-relaxed"
                        dir={isRtl ? "rtl" : "ltr"}
                      >
                        {isRtl ? m.reasonAr : m.reasonEn}
                      </p>
                      {m.cautions.length > 0 && (
                        <ul className="mt-2 text-[11px] text-amber-700 dark:text-amber-300 list-disc list-inside space-y-0.5">
                          {m.cautions.map((c, i) => (
                            <li key={i} dir="ltr">{c}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground italic">
                {isRtl
                  ? "ملاحظة: لا يتم إنشاء إسناد تلقائياً. الاختيار يبقى للمنسّق البشري عبر نموذج الإسناد المعتاد."
                  : "Note: no assignment is created automatically. A human coordinator selects via the regular assignment form."}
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
