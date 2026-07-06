import React from "react";
import { useLanguage } from "@/lib/i18n";

interface Props {
  /** Number of grounding chunks. Meaning depends on `variant`. Pass 0 for "none". */
  count: number;
  /** Optional compact mode renders the dot + count only (for tight headers). */
  compact?: boolean;
  /**
   * Source of the chunks:
   *   - "used"      → chunks were injected into the model prompt (Staff Copilot).
   *   - "reference" → chunks are deterministic policy/protocol refs surfaced
   *                   AFTER the model run for the human reviewer to cross-check.
   *                   Used by the four case panels (triage / duplicates /
   *                   responder match / auditor summary).
   * Defaults to "used" for back-compat with the existing Staff Copilot.
   */
  variant?: "used" | "reference";
}

/**
 * Single trust signal we surface across every AI surface (Assistant, Triage,
 * Duplicates, Responder Match, Auditor Summary). It tells staff at a glance
 * how many internal sources back the answer — green ≥3, amber 1–2, red 0.
 * The red "Not grounded" state is intentional honesty: if a panel runs an AI
 * call without retrieval today, we say so out loud rather than decorate the
 * result with a fake confidence pill.
 *
 * The wording differs by `variant` so we never claim the model actually used
 * chunks that were only retrieved post-hoc as a human cross-check aid.
 *
 * Bilingual labels with تَشكيل on the Arabic side. No emojis.
 */
export default function AiGroundingQualityBadge({
  count,
  compact = false,
  variant = "used",
}: Props) {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const tone =
    count >= 3
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900"
      : count >= 1
      ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900"
      : "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-300 dark:border-red-900";

  const dot =
    count >= 3
      ? "bg-emerald-500"
      : count >= 1
      ? "bg-amber-500"
      : "bg-red-500";

  const isRef = variant === "reference";

  const labelAr = isRef
    ? count >= 3
      ? `${count} مَراجِع لِلتَدقيق`
      : count >= 1
      ? `${count} ${count === 1 ? "مَرجِع" : "مَرجِعان"} لِلتَدقيق`
      : "بِدون مَراجِع لِلتَدقيق"
    : count >= 3
    ? `إِجابة مُسنَدة جَيِّدًا · ${count} مَصادِر`
    : count >= 1
    ? `إِسناد مَحدود · ${count} ${count === 1 ? "مَصدَر" : "مَصدَران"}`
    : "بِدون إِسناد داخِليّ";

  const labelEn = isRef
    ? count >= 3
      ? `${count} refs to cross-check`
      : count >= 1
      ? `${count} ${count === 1 ? "ref" : "refs"} to cross-check`
      : "No refs to cross-check"
    : count >= 3
    ? `Well-grounded · ${count} sources`
    : count >= 1
    ? `Limited grounding · ${count} ${count === 1 ? "source" : "sources"}`
    : "Not grounded";

  const tipAr = isRef
    ? "مَراجِع سِياسات/بُروتوكولات تُظهَر لِلمُراجِع البَشَريّ لِيُقاطِعَها مَع اِقتِراح النَموذج. لَم تُحقَن في برومبت النَموذج هُنا."
    : "كَم مَصدَرًا داخِليًّا (وُعود، نِظام، بُروتوكولات) استَخدَمَهُ النَموذج لِبِناء هٰذِه الإِجابة. كُلَّما زاد العَدَد، زادَت قابِليّة التَحَقُّق.";
  const tipEn = isRef
    ? "Policy / protocol references shown to the human reviewer to cross-check against the model's suggestion. They were NOT injected into this panel's prompt."
    : "How many internal sources (promises, system, protocols) the model used to build this answer. More sources = more verifiable.";

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[10.5px] px-1.5 py-0.5 rounded-full border ${tone}`}
        title={t(tipAr, tipEn)}
        data-testid="ai-grounding-quality-badge"
        data-grounding-count={count}
      >
        <span className={`inline-block h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
        <span className="font-mono">{count}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[10.5px] px-2 py-0.5 rounded-full border ${tone}`}
      title={t(tipAr, tipEn)}
      data-testid="ai-grounding-quality-badge"
      data-grounding-count={count}
    >
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
      <span>{t(labelAr, labelEn)}</span>
    </span>
  );
}
