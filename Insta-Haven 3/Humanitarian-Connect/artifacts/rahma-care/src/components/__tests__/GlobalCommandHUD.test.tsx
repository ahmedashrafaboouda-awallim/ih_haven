import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";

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

import GlobalCommandHUD from "../home/GlobalCommandHUD";

describe("GlobalCommandHUD", () => {
  afterEach(() => cleanup());

  it("renders with global HUD telemetry status cleanly", () => {
    const { getByTestId, getByText } = render(<GlobalCommandHUD />);
    const root = getByTestId("global-command-hud-section");
    expect(root).toBeTruthy();
    expect(getByText("SYSTEM: ACTIVE")).toBeTruthy();
    expect(getByText("Live Command Centre & Protocol Simulator")).toBeTruthy();
  });

  it("allows switching tabs between different simulation modes", () => {
    const { getByText, queryByText } = render(<GlobalCommandHUD />);
    
    // Switch to Satellite Sync tab
    const syncTabButton = getByText("Satellite Sync Engine");
    expect(syncTabButton).toBeTruthy();
    
    fireEvent.click(syncTabButton);
    expect(getByText("Asynchronous Camp Clinic Sync Simulator")).toBeTruthy();
    
    // Switch to Public Financial Ledger tab
    const ledgerTabButton = getByText("Public Financial Ledger");
    expect(ledgerTabButton).toBeTruthy();
    
    fireEvent.click(ledgerTabButton);
    expect(getByText("Real-time Public Ledger Multi-Currency Audit")).toBeTruthy();
  });

  it("can run a mock identity verification scan with state updates", () => {
    vi.useFakeTimers();
    const { getByText, queryByText } = render(<GlobalCommandHUD />);
    
    // Switch to Howeity tab first
    const howeityTabButton = getByText("Identity Verification VC");
    fireEvent.click(howeityTabButton);
    
    // Check initial state
    expect(getByText("Run Cryptographic Check")).toBeTruthy();
    
    const verifyButton = getByText("Run Cryptographic Check");
    fireEvent.click(verifyButton);
    
    // Assert transition loading state
    expect(getByText("Verifying Cryptography...")).toBeTruthy();
    
    // Advance timers to trigger state updates
    act(() => {
      vi.advanceTimersByTime(6500);
    });
    
    expect(getByText("Integrity seal matched perfectly. Public key signed.")).toBeTruthy();
    vi.useRealTimers();
  });
});
