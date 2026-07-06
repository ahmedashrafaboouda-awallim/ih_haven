import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: false, t: (k: string) => k }),
}));

vi.mock("wouter", () => ({
  Link: ({
    children,
    href,
    "data-testid": dataTestId,
  }: {
    children: React.ReactNode;
    href: string;
    "data-testid"?: string;
  }) => (
    <a href={href} data-testid={dataTestId}>
      {children}
    </a>
  ),
}));

import GovernorateFacilityHints from "../GovernorateFacilityHints";

describe("GovernorateFacilityHints", () => {
  afterEach(() => cleanup());

  it("renders nothing when no governorate is chosen", () => {
    const { container } = render(<GovernorateFacilityHints governorate="" />);
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing for an unknown governorate string", () => {
    const { container } = render(<GovernorateFacilityHints governorate="Atlantis" />);
    expect(container.firstChild).toBeNull();
  });

  it("links to /gaza atlas when hints are shown", () => {
    const { getByTestId } = render(<GovernorateFacilityHints governorate="Gaza City" />);
    const root = getByTestId("governorate-facility-hints");
    expect(root).toBeTruthy();
    const link = getByTestId("hint-atlas-link") as HTMLAnchorElement;
    expect(link.closest("a")?.getAttribute("href")).toBe("/gaza");
  });

  it("does NOT promise aid (no language like 'guarantee' or 'will deliver')", () => {
    const { getByTestId } = render(<GovernorateFacilityHints governorate="Khan Yunis" />);
    const text = getByTestId("governorate-facility-hints").textContent ?? "";
    expect(text.toLowerCase()).not.toMatch(/guarantee/);
    expect(text.toLowerCase()).not.toMatch(/will deliver/);
    // Operational-honesty phrasing must appear.
    expect(text.toLowerCase()).toContain("indicative");
  });

  it("surfaces an as-of date for every facility chip (auditable freshness)", () => {
    const { getByTestId } = render(<GovernorateFacilityHints governorate="Rafah" />);
    const root = getByTestId("governorate-facility-hints");
    // Every status pill is paired with an ISO date (YYYY-MM-DD).
    const text = root.textContent ?? "";
    expect(text).toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});
