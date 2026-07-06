export type CleanupSourceFilter = "all" | "scheduled" | "manual";

export interface CleanupNearestRunInput {
  ranAt: string | null | undefined;
}

export interface BuildEmptyCopyInput {
  isRtl: boolean;
  sourceFilter: CleanupSourceFilter;
  hasDateFilter: boolean;
  nearestRun: CleanupNearestRunInput | null | undefined;
  daysSinceNearest: number | null;
}

export function buildEmptyCopy(input: BuildEmptyCopyInput): string {
  const { isRtl, sourceFilter, hasDateFilter, nearestRun, daysSinceNearest } =
    input;

  if (hasDateFilter && nearestRun && daysSinceNearest != null) {
    const days = daysSinceNearest;
    if (isRtl) {
      const sourceWord =
        sourceFilter === "manual"
          ? "يدوية"
          : sourceFilter === "scheduled"
            ? "مجدوَلة"
            : "";
      const sourcePart = sourceWord ? ` ${sourceWord}` : "";
      const ago =
        days === 0
          ? "اليوم"
          : days === 1
            ? "قبل يوم واحد"
            : `قبل ${days} يومًا`;
      return `لا توجد عمليات تنظيف${sourcePart} في هذا النطاق — آخر عملية تنظيف${sourcePart} كانت ${ago}.`;
    }
    const sourceWord =
      sourceFilter === "manual"
        ? "manual"
        : sourceFilter === "scheduled"
          ? "scheduled"
          : "";
    const sourcePart = sourceWord ? ` ${sourceWord}` : "";
    const ago =
      days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`;
    return `No${sourcePart} runs in this range — last${sourcePart} run was ${ago}.`;
  }

  const filtersDirty = hasDateFilter || sourceFilter !== "all";
  if (filtersDirty) {
    return isRtl
      ? "لا توجد عمليات تنظيف تطابق الفلاتر الحالية."
      : "No cleanup runs match the current filters.";
  }
  return isRtl
    ? "لا توجد عمليات تنظيف سابقة بعد."
    : "No cleanup runs have been recorded yet.";
}
