import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, fireEvent, cleanup, screen, act } from "@testing-library/react";
import ReportsCenter from "../ReportsCenter";

vi.mock("@/components/layout/DashboardLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-layout">{children}</div>
  ),
}));

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    t: (_ar: string, en?: string) => en ?? _ar,
    isRtl: false,
    language: "en",
    setLanguage: () => {},
  }),
}));

vi.mock("wouter", () => ({
  useLocation: () => ["/dashboard/reports", () => {}] as const,
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@workspace/api-client-react", () => ({
  useGetMe: () => ({
    data: { name: "Test User", email: "test@example.com", role: "super_admin" },
    isLoading: false,
  }),
  useLogout: () => ({ mutate: () => {} }),
  useListCases: () => ({ data: [] }),
}));

describe("ReportsCenter Component Tests", () => {
  afterEach(() => cleanup());

  it("renders the dashboard layout wrapper and correct headers", () => {
    const { getByTestId, getByText } = render(<ReportsCenter />);
    expect(getByTestId("dashboard-layout")).toBeTruthy();
    expect(getByText("Executive Reports Hub")).toBeTruthy();
  });

  it("renders all the default executive report templates", () => {
    const { getByText } = render(<ReportsCenter />);
    expect(getByText("Q2 Financial Audit & Allocations")).toBeTruthy();
    expect(getByText("Reconstruction Material Logistics")).toBeTruthy();
    expect(getByText("Chain-of-Custody & Audit Logs")).toBeTruthy();
  });

  it("successfully displays the compilation and preview modal after loading", () => {
    vi.useFakeTimers();
    const { getAllByText, getByText, queryByText } = render(<ReportsCenter />);

    // Click Compile & Preview for Q2 Financial Audit
    const compileButtons = getAllByText("Compile & Preview");
    fireEvent.click(compileButtons[0]);

    // Check that we see the loading progress bar message initially
    expect(queryByText("Executive Statement Print Preview")).toBeNull();

    // Fast-forward simulated loading time inside act
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    // The print preview modal should now render
    expect(getByText("Executive Statement Print Preview")).toBeTruthy();
    expect(getAllByText("Q2 Financial Audit & Allocations").length).toBeGreaterThan(1);

    // Click close/dismiss button
    const closeBtn = screen.getByText("Print / Save PDF").nextSibling as HTMLElement;
    fireEvent.click(closeBtn);

    // Check modal is closed
    expect(queryByText("Executive Statement Print Preview")).toBeNull();

    vi.useRealTimers();
  });
});
