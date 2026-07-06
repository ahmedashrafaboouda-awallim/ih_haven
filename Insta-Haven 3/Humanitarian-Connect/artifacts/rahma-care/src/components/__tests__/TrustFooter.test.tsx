import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: false }),
}));

vi.mock("wouter", () => ({
  Link: ({
    children,
    href,
    "data-testid": dataTestId,
    className,
  }: {
    children: React.ReactNode;
    href: string;
    "data-testid"?: string;
    className?: string;
  }) => (
    <a href={href} data-testid={dataTestId} className={className}>
      {children}
    </a>
  ),
}));

import TrustFooter from "../TrustFooter";

describe("TrustFooter", () => {
  afterEach(() => cleanup());

  it("links to the privacy and trust pages with correct hrefs", () => {
    const { getByTestId } = render(<TrustFooter />);
    const root = getByTestId("track-trust-footer");
    expect(root).toBeTruthy();
    const privacy = getByTestId("track-trust-footer-privacy") as HTMLAnchorElement;
    const trust = getByTestId("track-trust-footer-trust") as HTMLAnchorElement;
    expect(privacy.getAttribute("href")).toBe("/privacy");
    expect(trust.getAttribute("href")).toBe("/trust");
  });

  it("includes a calm privacy promise (no aid promise)", () => {
    const { getByTestId } = render(<TrustFooter />);
    const text = getByTestId("track-trust-footer").textContent ?? "";
    // Promises confidentiality, NEVER promises aid delivery / approval.
    expect(text.toLowerCase()).toContain("confidence");
    expect(text.toLowerCase()).not.toMatch(/guarantee.*aid|will deliver/);
  });
});
