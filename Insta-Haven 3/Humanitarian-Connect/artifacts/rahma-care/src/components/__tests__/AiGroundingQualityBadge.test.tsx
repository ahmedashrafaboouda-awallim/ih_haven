import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: false }),
}));

import AiGroundingQualityBadge from "../AiGroundingQualityBadge";

describe("AiGroundingQualityBadge", () => {
  afterEach(() => cleanup());

  it("shows the honest 'Not grounded' state when count is 0", () => {
    const { getByTestId } = render(<AiGroundingQualityBadge count={0} />);
    const el = getByTestId("ai-grounding-quality-badge");
    expect(el.getAttribute("data-grounding-count")).toBe("0");
    expect(el.textContent).toContain("Not grounded");
    // Red tone class is present.
    expect(el.className).toContain("text-red-700");
  });

  it("shows 'Limited grounding' (amber) for 1–2 sources", () => {
    const { getByTestId } = render(<AiGroundingQualityBadge count={1} />);
    const el = getByTestId("ai-grounding-quality-badge");
    expect(el.getAttribute("data-grounding-count")).toBe("1");
    expect(el.textContent).toContain("Limited grounding");
    expect(el.textContent).toContain("1 source");
    expect(el.className).toContain("text-amber-700");
  });

  it("shows 'Well-grounded' (emerald) for 3+ sources", () => {
    const { getByTestId } = render(<AiGroundingQualityBadge count={4} />);
    const el = getByTestId("ai-grounding-quality-badge");
    expect(el.getAttribute("data-grounding-count")).toBe("4");
    expect(el.textContent).toContain("Well-grounded");
    expect(el.textContent).toContain("4 sources");
    expect(el.className).toContain("text-emerald-700");
  });

  it("renders compact mode without the long label", () => {
    const { getByTestId } = render(<AiGroundingQualityBadge count={2} compact />);
    const el = getByTestId("ai-grounding-quality-badge");
    expect(el.textContent).toContain("2");
    expect(el.textContent).not.toContain("Limited grounding");
  });
});
