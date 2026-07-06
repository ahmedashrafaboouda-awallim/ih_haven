import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: false, dir: "ltr" }),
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

import HumanitarianSuiteSection from "../home/HumanitarianSuiteSection";

describe("HumanitarianSuiteSection", () => {
  afterEach(() => cleanup());

  it("renders the systems grid and title cleanly", () => {
    const { getByTestId, getByText } = render(<HumanitarianSuiteSection />);
    const root = getByTestId("humanitarian-suite-section");
    expect(root).toBeTruthy();
    
    // Check that English texts display
    expect(getByText("World-Class Coordination & Clinical Systems")).toBeTruthy();
    expect(getByText("Howeity (Decentralized Identity)")).toBeTruthy();
    expect(getByText("Dawaee (Clinical Medication System)")).toBeTruthy();
    expect(getByText("Dawri (Queue & Patient Flow)")).toBeTruthy();
  });
});
