import { describe, it, expect } from "vitest";
import { buildEmptyCopy } from "../cleanupCopy";

const NEAREST_RUN = { ranAt: "2026-01-01T00:00:00.000Z" };

describe("buildEmptyCopy", () => {
  describe("no date filter", () => {
    it("returns the default English empty copy when no filters are active", () => {
      expect(
        buildEmptyCopy({
          isRtl: false,
          sourceFilter: "all",
          hasDateFilter: false,
          nearestRun: null,
          daysSinceNearest: null,
        }),
      ).toBe("No cleanup runs have been recorded yet.");
    });

    it("returns the default Arabic empty copy when no filters are active", () => {
      expect(
        buildEmptyCopy({
          isRtl: true,
          sourceFilter: "all",
          hasDateFilter: false,
          nearestRun: null,
          daysSinceNearest: null,
        }),
      ).toBe("لا توجد عمليات تنظيف سابقة بعد.");
    });

    it("falls back to the filters-active copy when only the source filter is set (English)", () => {
      expect(
        buildEmptyCopy({
          isRtl: false,
          sourceFilter: "manual",
          hasDateFilter: false,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 3,
        }),
      ).toBe("No cleanup runs match the current filters.");
    });

    it("falls back to the filters-active copy when only the source filter is set (Arabic)", () => {
      expect(
        buildEmptyCopy({
          isRtl: true,
          sourceFilter: "scheduled",
          hasDateFilter: false,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 3,
        }),
      ).toBe("لا توجد عمليات تنظيف تطابق الفلاتر الحالية.");
    });
  });

  describe("dirty filters with no nearest run", () => {
    it("uses the generic 'no matches' copy in English when there is no nearest run", () => {
      expect(
        buildEmptyCopy({
          isRtl: false,
          sourceFilter: "all",
          hasDateFilter: true,
          nearestRun: null,
          daysSinceNearest: null,
        }),
      ).toBe("No cleanup runs match the current filters.");
    });

    it("uses the generic 'no matches' copy in Arabic when there is no nearest run", () => {
      expect(
        buildEmptyCopy({
          isRtl: true,
          sourceFilter: "manual",
          hasDateFilter: true,
          nearestRun: null,
          daysSinceNearest: null,
        }),
      ).toBe("لا توجد عمليات تنظيف تطابق الفلاتر الحالية.");
    });

    it("uses the generic copy when daysSinceNearest cannot be computed", () => {
      expect(
        buildEmptyCopy({
          isRtl: false,
          sourceFilter: "scheduled",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: null,
        }),
      ).toBe("No cleanup runs match the current filters.");
    });
  });

  describe("nearest run today", () => {
    it("formats today's hint in English for the all-source filter", () => {
      expect(
        buildEmptyCopy({
          isRtl: false,
          sourceFilter: "all",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 0,
        }),
      ).toBe("No runs in this range — last run was today.");
    });

    it("formats today's hint in English for the manual-source filter", () => {
      expect(
        buildEmptyCopy({
          isRtl: false,
          sourceFilter: "manual",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 0,
        }),
      ).toBe("No manual runs in this range — last manual run was today.");
    });

    it("formats today's hint in English for the scheduled-source filter", () => {
      expect(
        buildEmptyCopy({
          isRtl: false,
          sourceFilter: "scheduled",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 0,
        }),
      ).toBe(
        "No scheduled runs in this range — last scheduled run was today.",
      );
    });

    it("formats today's hint in Arabic for the all-source filter", () => {
      expect(
        buildEmptyCopy({
          isRtl: true,
          sourceFilter: "all",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 0,
        }),
      ).toBe("لا توجد عمليات تنظيف في هذا النطاق — آخر عملية تنظيف كانت اليوم.");
    });

    it("formats today's hint in Arabic for the manual-source filter", () => {
      expect(
        buildEmptyCopy({
          isRtl: true,
          sourceFilter: "manual",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 0,
        }),
      ).toBe(
        "لا توجد عمليات تنظيف يدوية في هذا النطاق — آخر عملية تنظيف يدوية كانت اليوم.",
      );
    });

    it("formats today's hint in Arabic for the scheduled-source filter", () => {
      expect(
        buildEmptyCopy({
          isRtl: true,
          sourceFilter: "scheduled",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 0,
        }),
      ).toBe(
        "لا توجد عمليات تنظيف مجدوَلة في هذا النطاق — آخر عملية تنظيف مجدوَلة كانت اليوم.",
      );
    });
  });

  describe("nearest run N days ago", () => {
    it("uses the singular 'day' form in English for 1 day ago", () => {
      expect(
        buildEmptyCopy({
          isRtl: false,
          sourceFilter: "all",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 1,
        }),
      ).toBe("No runs in this range — last run was 1 day ago.");
    });

    it("uses the plural 'days' form in English for 5 days ago (manual)", () => {
      expect(
        buildEmptyCopy({
          isRtl: false,
          sourceFilter: "manual",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 5,
        }),
      ).toBe(
        "No manual runs in this range — last manual run was 5 days ago.",
      );
    });

    it("uses the plural 'days' form in English for 12 days ago (scheduled)", () => {
      expect(
        buildEmptyCopy({
          isRtl: false,
          sourceFilter: "scheduled",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 12,
        }),
      ).toBe(
        "No scheduled runs in this range — last scheduled run was 12 days ago.",
      );
    });

    it("uses the dedicated 'one day ago' form in Arabic for 1 day ago", () => {
      expect(
        buildEmptyCopy({
          isRtl: true,
          sourceFilter: "all",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 1,
        }),
      ).toBe(
        "لا توجد عمليات تنظيف في هذا النطاق — آخر عملية تنظيف كانت قبل يوم واحد.",
      );
    });

    it("uses the multi-day Arabic form for 5 days ago (manual)", () => {
      expect(
        buildEmptyCopy({
          isRtl: true,
          sourceFilter: "manual",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 5,
        }),
      ).toBe(
        "لا توجد عمليات تنظيف يدوية في هذا النطاق — آخر عملية تنظيف يدوية كانت قبل 5 يومًا.",
      );
    });

    it("uses the multi-day Arabic form for 12 days ago (scheduled)", () => {
      expect(
        buildEmptyCopy({
          isRtl: true,
          sourceFilter: "scheduled",
          hasDateFilter: true,
          nearestRun: NEAREST_RUN,
          daysSinceNearest: 12,
        }),
      ).toBe(
        "لا توجد عمليات تنظيف مجدوَلة في هذا النطاق — آخر عملية تنظيف مجدوَلة كانت قبل 12 يومًا.",
      );
    });
  });
});
