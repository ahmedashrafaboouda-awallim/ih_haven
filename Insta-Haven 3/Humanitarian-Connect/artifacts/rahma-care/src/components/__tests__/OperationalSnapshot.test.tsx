import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: false, t: (k: string) => k }),
}));

// The component depends on this hook; in injected-data mode it shouldn't
// hit the network, but we still need the import to resolve.
vi.mock("@workspace/api-client-react", () => ({
  useListCases: () => ({ data: { cases: [] }, isLoading: false, isError: false }),
}));

import OperationalSnapshot, { computeSnapshot } from "../OperationalSnapshot";

const SAMPLE_CASES: Array<{ governorate: string; status: string; needTypes: string[]; priorityScore: number }> = [
  { governorate: "Gaza City", status: "new", needTypes: ["food", "water"], priorityScore: 60 },
  { governorate: "Gaza City", status: "verified", needTypes: ["food"], priorityScore: 40 },
  { governorate: "Khan Yunis", status: "assigned", needTypes: ["medical"], priorityScore: 75 },
  { governorate: "Rafah", status: "resolved", needTypes: ["shelter"], priorityScore: 30 },
  { governorate: "Atlantis", status: "new", needTypes: ["food"], priorityScore: 20 }, // unmapped
];

describe("computeSnapshot", () => {
  it("counts active vs total correctly", () => {
    const s = computeSnapshot(SAMPLE_CASES);
    expect(s.total).toBe(5);
    // active = new + verified + assigned + new(unmapped) = 4 (resolved is terminal)
    expect(s.active).toBe(4);
  });

  it("buckets cases by canonical governorate and tracks active sub-counts", () => {
    const s = computeSnapshot(SAMPLE_CASES);
    const gaza = s.byGovernorate.find((g) => g.gov.code === "gaza_city")!;
    expect(gaza.count).toBe(2);
    expect(gaza.activeCount).toBe(2);
    const khan = s.byGovernorate.find((g) => g.gov.code === "khan_yunis")!;
    expect(khan.count).toBe(1);
    expect(khan.activeCount).toBe(1);
    const rafah = s.byGovernorate.find((g) => g.gov.code === "rafah")!;
    expect(rafah.count).toBe(1);
    expect(rafah.activeCount).toBe(0);
  });

  it("isolates unmapped governorates so staff see the gap", () => {
    const s = computeSnapshot(SAMPLE_CASES);
    expect(s.unmappedGovernorate).toBe(1);
  });

  it("returns top needs sorted by frequency", () => {
    const s = computeSnapshot(SAMPLE_CASES);
    expect(s.topNeeds[0]).toEqual({ key: "food", count: 3 });
  });

  it("tolerates JSON-string needTypes (legacy API shape)", () => {
    const rows = [
      { governorate: "Gaza City", status: "new", needTypes: '["food","water"]', priorityScore: 50 },
    ];
    const s = computeSnapshot(rows);
    expect(s.topNeeds.find((n) => n.key === "food")?.count).toBe(1);
    expect(s.topNeeds.find((n) => n.key === "water")?.count).toBe(1);
  });

  it("ignores unparseable needTypes without crashing", () => {
    const rows = [
      { governorate: "Gaza City", status: "new", needTypes: "not-json", priorityScore: 50 },
    ];
    const s = computeSnapshot(rows);
    expect(s.topNeeds).toHaveLength(0);
  });
});

describe("OperationalSnapshot (rendered)", () => {
  afterEach(() => cleanup());

  it("renders all 5 governorate tiles with counts", () => {
    const stamp = new Date(2026, 3, 25, 14, 30);
    const { getByTestId } = render(<OperationalSnapshot cases={SAMPLE_CASES} stampOverride={stamp} />);
    expect(getByTestId("snapshot-gov-north_gaza-count").textContent).toBe("0");
    expect(getByTestId("snapshot-gov-gaza_city-count").textContent).toBe("2");
    expect(getByTestId("snapshot-gov-khan_yunis-count").textContent).toBe("1");
    expect(getByTestId("snapshot-gov-rafah-count").textContent).toBe("1");
  });

  it("flags the unmapped governorate row when one exists", () => {
    const { getByTestId } = render(<OperationalSnapshot cases={SAMPLE_CASES} />);
    expect(getByTestId("snapshot-unmapped").textContent).toContain("1");
  });

  it("renders status chips for all known statuses (zero counts allowed)", () => {
    const { getByTestId } = render(<OperationalSnapshot cases={SAMPLE_CASES} />);
    expect(getByTestId("snapshot-status-new")).toBeTruthy();
    expect(getByTestId("snapshot-status-verified")).toBeTruthy();
    expect(getByTestId("snapshot-status-assigned")).toBeTruthy();
    expect(getByTestId("snapshot-status-resolved")).toBeTruthy();
    expect(getByTestId("snapshot-status-rejected")).toBeTruthy();
  });

  it("does not surface PII-shaped fields in the rendered DOM", () => {
    const richer = [
      ...SAMPLE_CASES,
      { governorate: "Gaza City", status: "new", fullName: "Reporter Name", phone: "+970-59-1234567", needTypes: ["food"], priorityScore: 50 } as any,
    ];
    const { getByTestId } = render(<OperationalSnapshot cases={richer} />);
    const text = getByTestId("operational-snapshot").textContent ?? "";
    expect(text).not.toContain("Reporter Name");
    expect(text).not.toContain("970-59");
  });
});
