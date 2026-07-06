import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    t: (k: string) => k,
    language: "en",
    setLanguage: () => {},
    isRtl: false,
  }),
}));

vi.mock("wouter", () => ({
  Link: ({
    children,
    href,
    className,
  }: {
    children: React.ReactNode;
    href: string;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
  useLocation: () => ["/dashboard", () => {}] as const,
}));

const mockUser: {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
  mustChangePassword: boolean;
} = {
  id: "u-1",
  email: "admin@example.com",
  name: "Test Admin",
  role: "super_admin",
  permissions: [],
  mustChangePassword: false,
};

// Mutable session state so individual tests can simulate `useGetMe()`
// resolving across renders (loading → resolved). This is what reproduces
// the original "Rendered more hooks than during the previous render"
// crash when any hook below the early-return is called conditionally.
const sessionState: {
  data: typeof mockUser | undefined;
  isLoading: boolean;
  error: unknown;
} = { data: mockUser, isLoading: false, error: null };

// Track that every dependent hook still gets called on the loading
// render, which is the actual invariant we need to protect.
const useListCasesSpy = vi.fn();

vi.mock("@workspace/api-client-react", () => ({
  useGetMe: () => sessionState,
  useLogout: () => ({ mutate: () => {} }),
  useListCases: (_args?: unknown, _opts?: unknown) => {
    useListCasesSpy();
    return { data: { cases: [] } };
  },
}));

// Sentinel mock: lets us assert mounting without exercising the real widget.
vi.mock("@/components/dashboard/RecentReviewActivity", () => ({
  default: () => <div data-testid="recent-reviews-widget-mock" />,
}));

import DashboardLayout from "../DashboardLayout";

describe("DashboardLayout — RecentReviewActivity gating", () => {
  beforeEach(() => {
    mockUser.permissions = [];
    mockUser.role = "super_admin";
    sessionState.data = mockUser;
    sessionState.isLoading = false;
    sessionState.error = null;
    useListCasesSpy.mockClear();
  });

  afterEach(() => cleanup());

  it("mounts the recent-reviews widget for users with users:read", () => {
    mockUser.permissions = ["users:read", "dashboard:read"];

    const { queryAllByTestId } = render(
      <DashboardLayout>
        <div>child</div>
      </DashboardLayout>,
    );

    // The layout renders the widget in both the mobile and desktop headers,
    // so we expect at least one mounted instance.
    const mounted = queryAllByTestId("recent-reviews-widget-mock");
    expect(mounted.length).toBeGreaterThan(0);
  });

  it("does NOT mount the widget for users without users:read", () => {
    mockUser.permissions = ["dashboard:read", "cases:read"];

    const { queryAllByTestId } = render(
      <DashboardLayout>
        <div>child</div>
      </DashboardLayout>,
    );

    expect(queryAllByTestId("recent-reviews-widget-mock")).toHaveLength(0);
  });
});

// Regression coverage for task #259: when `useGetMe()` is still pending
// on first render, every other hook in DashboardLayout must still be
// called unconditionally. Otherwise, the moment the session resolves
// React throws "Rendered more hooks than during the previous render"
// and every /dashboard/* route renders its error boundary instead of
// the dashboard. This test re-renders the layout across the loading →
// resolved transition and asserts that (a) it does not throw and
// (b) the dependent `useListCases` hook is invoked on both renders.
describe("DashboardLayout — hook order across slow useGetMe", () => {
  beforeEach(() => {
    mockUser.permissions = ["dashboard:read", "cases:read", "users:read"];
    mockUser.role = "super_admin";
    sessionState.data = undefined;
    sessionState.isLoading = true;
    sessionState.error = null;
    useListCasesSpy.mockClear();
  });

  afterEach(() => cleanup());

  it("does not throw when useGetMe resolves after the first paint", () => {
    const { rerender } = render(
      <DashboardLayout>
        <div>child</div>
      </DashboardLayout>,
    );

    // Loading render must call every dependent hook so the next
    // render keeps the same hook order.
    expect(useListCasesSpy).toHaveBeenCalledTimes(1);

    // Now flip session state to resolved and re-render — this is the
    // exact transition that used to crash with "Rendered more hooks
    // than during the previous render".
    sessionState.data = mockUser;
    sessionState.isLoading = false;

    expect(() =>
      rerender(
        <DashboardLayout>
          <div>child</div>
        </DashboardLayout>,
      ),
    ).not.toThrow();

    expect(useListCasesSpy).toHaveBeenCalledTimes(2);
  });
});
