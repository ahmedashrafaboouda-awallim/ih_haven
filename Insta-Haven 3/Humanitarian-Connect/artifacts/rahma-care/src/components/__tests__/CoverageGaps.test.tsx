import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

// Stub i18n so tests assert on stable keys + rendered substitutions.
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    isRtl: false,
    t: (k: string) => {
      const dict: Record<string, string> = {
        "dashboard.coverage_gaps.title": "Coverage gaps",
        "dashboard.coverage_gaps.subtitle": "Lowest-coverage combos",
        "dashboard.coverage_gaps.summary_with_zero": "{zero} of {total} cells with no coverage",
        "dashboard.coverage_gaps.summary_no_zero": "All {total} cells covered",
        "dashboard.coverage_gaps.active_responders": "{n} active",
        "dashboard.coverage_gaps.recruit_cta": "Recruit",
        "dashboard.coverage_gaps.no_coverage_pill": "No coverage",
        "dashboard.coverage_gaps.row_aria": "{count} provide {support} in {gov}",
        "dashboard.coverage_gaps.error": "Could not load coverage gaps",
        "gov.gaza_city": "Gaza City",
        "gov.north_gaza": "North Gaza",
        "gov.rafah": "Rafah",
        "gov.khan_yunis": "Khan Yunis",
        "gov.central_gaza": "Central Gaza",
        "services.support.medical": "Medical",
        "services.support.food": "Food",
        "services.support.water": "Water",
        "services.support.shelter": "Shelter",
        "services.support.psychosocial": "Psychosocial",
      };
      return dict[k] ?? k;
    },
  }),
}));

// The hook is only invoked when no `override` prop is supplied — but it
// (plus the queryKey helper) still must be importable. Provide no-op stubs.
vi.mock("@workspace/api-client-react", () => ({
  useGetResponderCoverageGaps: () => ({ data: undefined, isLoading: false, isError: false }),
  getGetResponderCoverageGapsQueryKey: () => ["coverage-gaps", { limit: 5 }],
}));

// `wouter`'s <Link> renders a normal anchor; the real module is fine to use,
// but mocking keeps the test self-contained without a Router provider.
vi.mock("wouter", () => ({
  Link: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import CoverageGaps from "../CoverageGaps";

const SAMPLE = {
  generatedAt: "2026-04-26T12:00:00.000Z",
  totalActiveResponders: 7,
  totalCells: 40,
  zeroCoverageCells: 2,
  gaps: [
    { governorate: "North Gaza", support: "psychosocial", count: 0, isZero: true },
    { governorate: "Rafah", support: "shelter", count: 0, isZero: true },
    { governorate: "Khan Yunis", support: "medical", count: 1, isZero: false },
    { governorate: "Gaza City", support: "food", count: 3, isZero: false },
  ],
};

describe("CoverageGaps", () => {
  afterEach(() => cleanup());

  it("renders one row per gap with gov + support labels and a recruit CTA", () => {
    const { getByTestId, getAllByText } = render(<CoverageGaps override={SAMPLE} />);
    expect(getByTestId("coverage-gaps")).toBeTruthy();
    const list = getByTestId("coverage-gaps-list");
    expect(list.querySelectorAll("li")).toHaveLength(4);
    // Spot-check each row's gov/support labels.
    expect(getByTestId("coverage-gap-north_gaza-psychosocial").textContent).toContain("North Gaza");
    expect(getByTestId("coverage-gap-north_gaza-psychosocial").textContent).toContain("Psychosocial");
    expect(getByTestId("coverage-gap-gaza_city-food").textContent).toContain("Gaza City");
    expect(getByTestId("coverage-gap-gaza_city-food").textContent).toContain("Food");
    // The CTA renders on every row.
    expect(getAllByText("Recruit").length).toBe(4);
  });

  it("links each row to /dashboard/responders with recruit context query params", () => {
    const { getByTestId } = render(<CoverageGaps override={SAMPLE} />);
    const row = getByTestId("coverage-gap-rafah-shelter");
    const anchor = row.querySelector("a");
    expect(anchor).toBeTruthy();
    const href = anchor!.getAttribute("href");
    expect(href).toBe("/dashboard/responders?recruit=1&gov=Rafah&support=shelter");
  });

  it("URL-encodes governorate values that contain spaces", () => {
    const { getByTestId } = render(<CoverageGaps override={SAMPLE} />);
    const row = getByTestId("coverage-gap-north_gaza-psychosocial");
    const href = row.querySelector("a")!.getAttribute("href")!;
    // "North Gaza" → "North%20Gaza"
    expect(href).toContain("gov=North%20Gaza");
    expect(href).toContain("support=psychosocial");
  });

  it("flags zero-coverage rows with the destructive pill and data-zero=1", () => {
    const { getByTestId } = render(<CoverageGaps override={SAMPLE} />);
    const zeroRow = getByTestId("coverage-gap-rafah-shelter");
    expect(zeroRow.getAttribute("data-zero")).toBe("1");
    expect(zeroRow.textContent).toContain("No coverage");
    const nonZero = getByTestId("coverage-gap-gaza_city-food");
    expect(nonZero.getAttribute("data-zero")).toBe("0");
    expect(nonZero.textContent).not.toContain("No coverage");
  });

  it("shows the count badge per row", () => {
    const { getByTestId } = render(<CoverageGaps override={SAMPLE} />);
    expect(getByTestId("coverage-gap-count-rafah-shelter").textContent).toBe("0");
    expect(getByTestId("coverage-gap-count-khan_yunis-medical").textContent).toBe("1");
    expect(getByTestId("coverage-gap-count-gaza_city-food").textContent).toBe("3");
  });

  it("renders the summary with both zero-coverage and active-responder counts", () => {
    const { getByTestId } = render(<CoverageGaps override={SAMPLE} />);
    const summary = getByTestId("coverage-gaps-summary").textContent ?? "";
    expect(summary).toContain("2 of 40");
    expect(summary).toContain("7 active");
  });

  it("uses the no-zero summary phrasing when every cell has at least one provider", () => {
    const allCovered = {
      generatedAt: "2026-04-26T12:00:00.000Z",
      totalActiveResponders: 12,
      totalCells: 40,
      zeroCoverageCells: 0,
      gaps: [{ governorate: "Gaza City", support: "food", count: 1, isZero: false }],
    };
    const { getByTestId } = render(<CoverageGaps override={allCovered} />);
    const summary = getByTestId("coverage-gaps-summary").textContent ?? "";
    expect(summary).toContain("All 40 cells covered");
    expect(summary).not.toContain("of 40 cells with no coverage");
  });

  it("sets a descriptive aria-label on each row link for screen readers", () => {
    const { getByTestId } = render(<CoverageGaps override={SAMPLE} />);
    const link = getByTestId("coverage-gap-khan_yunis-medical").querySelector("a")!;
    expect(link.getAttribute("aria-label")).toBe("1 provide Medical in Khan Yunis");
  });

  it("renders nothing when the gaps list is empty (degraded but non-fatal)", () => {
    const { container } = render(
      <CoverageGaps
        override={{
          generatedAt: "2026-04-26T12:00:00.000Z",
          totalActiveResponders: 0,
          totalCells: 40,
          zeroCoverageCells: 40,
          gaps: [],
        }}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});
