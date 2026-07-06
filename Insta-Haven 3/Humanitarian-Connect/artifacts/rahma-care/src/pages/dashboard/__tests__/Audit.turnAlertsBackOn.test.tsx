import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, fireEvent, cleanup, act } from "@testing-library/react";
import type { HighRiskAuditEvent } from "@workspace/api-client-react";

// ---------------------------------------------------------------------------
// Component test for the inline "Turn alerts back on" button on the Audit
// page's muted banner. This locks in the three properties that were verified
// manually but previously had no automated coverage:
//   (a) the button renders only when the master `audit_alert` toggle is off
//       (per-event-only mutes must NOT show the master button)
//   (b) clicking the button calls the preferences mutation with the exact
//       payload `{ audit_alert: true }`
//   (c) the muted banner disappears once the preferences query data flips to
//       master-on, simulating the success-path query invalidation
//
// The Audit page reads its data through generated React Query hooks and a
// few cross-cutting concerns (DashboardLayout, toast, i18n, dashboard SSE).
// We mock those with the minimum surface the component touches so the test
// stays focused on the muted-banner branch.
// ---------------------------------------------------------------------------

// Stateful preferences fixture so a single test can drive the banner from
// "master muted" to "master on" by mutating this object and re-rendering.
// The mocked `useGetMyNotificationPreferences` returns a fresh response built
// from this on every call — that mirrors what the real query hook does after
// invalidation in the component (returns the updated server snapshot).
const EVENTS: HighRiskAuditEvent[] = [
  {
    action: "user_created",
    labelEn: "New admin user created",
    labelAr: "إنشاء مستخدم مسؤول جديد",
    descriptionEn: "Fires when an admin creates a new account.",
    descriptionAr: "يُنشَأ عند قيام المسؤول بإنشاء حساب جديد.",
  },
  {
    action: "password_reset",
    labelEn: "Password reset",
    labelAr: "إعادة تعيين كلمة المرور",
    descriptionEn: "Fires when an admin resets a password.",
    descriptionAr: "يُنشَأ عند إعادة تعيين كلمة المرور.",
  },
];

const prefsState: { preferences: Record<string, boolean> } = {
  preferences: {},
};

// `useUpdateMyNotificationPreferences().mutate` is captured here so each test
// can assert exactly which payload was sent and drive the success callback to
// simulate the React Query "invalidate -> refetch -> banner disappears" flow.
const updateMock = vi.fn();

vi.mock("@/components/layout/DashboardLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-layout">{children}</div>
  ),
}));

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: false }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: () => {} }),
}));

// PartnerNoteHistory pulls in additional UI dependencies we don't need; the
// muted banner branch never opens the partner profile dialog so a stub keeps
// the test surface small.
vi.mock("@/components/dashboard/PartnerNoteHistory", () => ({
  PartnerNoteHistory: () => null,
}));

// The component subscribes to dashboard SSE on mount to invalidate audit-log
// queries when other admins record activity. The test never emits SSE frames,
// so a no-op subscribe with a closeable handle is enough.
vi.mock("@/lib/dashboardEvents", () => ({
  subscribeToDashboardEvents: () => ({ close: () => {} }),
}));

vi.mock("@tanstack/react-query", async () => {
  const actual = await vi.importActual<
    typeof import("@tanstack/react-query")
  >("@tanstack/react-query");
  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries: () => {} }),
  };
});

vi.mock("@workspace/api-client-react", () => ({
  useListAuditLogs: () => ({ data: [], isLoading: false }),
  useGetMyNotificationPreferences: () => ({
    data: {
      types: [],
      auditAlertEvents: EVENTS,
      preferences: { ...prefsState.preferences },
    },
  }),
  useUpdateMyNotificationPreferences: () => ({
    mutate: updateMock,
    isPending: false,
    variables: undefined,
  }),
  getGetMyNotificationPreferencesQueryKey: () => [
    "/auth/me/notification-preferences",
  ],
  getListAuditLogsQueryKey: () => ["/audit/logs"],
}));

import Audit from "../Audit";

beforeEach(() => {
  updateMock.mockReset();
  prefsState.preferences = {};
  window.history.replaceState(null, "", "/dashboard/audit");
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/dashboard/audit");
});

describe("Audit muted banner — Turn alerts back on", () => {
  it("shows the master enable button only when the master audit_alert is off, and sends `{ audit_alert: true }` on click", () => {
    // Master OFF → banner should render with the inline enable button.
    prefsState.preferences = { audit_alert: false };

    const { getByTestId, queryByTestId, rerender } = render(<Audit />);

    expect(getByTestId("audit-muted-banner")).toBeTruthy();
    const button = getByTestId("audit-muted-banner-enable") as HTMLButtonElement;
    expect(button.textContent).toMatch(/Turn alerts back on/i);

    fireEvent.click(button);

    // The mutation must be invoked exactly once with the canonical payload —
    // any extra fields would risk overwriting unrelated per-event keys.
    expect(updateMock).toHaveBeenCalledTimes(1);
    const [payload, options] = updateMock.mock.calls[0];
    expect(payload).toEqual({ data: { audit_alert: true } });
    expect(typeof options?.onSuccess).toBe("function");

    // Simulate the React Query "preferences refetched after invalidation"
    // step: flip the fixture to master-on and re-render. The banner must
    // disappear, proving the masterMuted-driven UI is wired to the query
    // data and not to a stale local state.
    act(() => {
      options.onSuccess();
    });
    prefsState.preferences = { audit_alert: true };
    rerender(<Audit />);

    expect(queryByTestId("audit-muted-banner")).toBeNull();
    expect(queryByTestId("audit-muted-banner-enable")).toBeNull();
  });

  it("does NOT show the master enable button when only per-event mutes are present (master is on)", () => {
    // Master ON, but one event individually muted. The banner should still
    // render (so admins can see what's silenced and unmute per-event), but
    // the master button is intentionally hidden because clicking it would
    // be a no-op against an already-on master.
    prefsState.preferences = {
      audit_alert: true,
      "audit_alert:user_created": false,
    };

    const { getByTestId, queryByTestId } = render(<Audit />);

    // Banner must be visible because there is at least one muted event.
    expect(getByTestId("audit-muted-banner")).toBeTruthy();
    // The per-event chip's individual unmute "x" should be present...
    expect(getByTestId("audit-muted-event-unmute-user_created")).toBeTruthy();
    // ...but the master "Turn alerts back on" button must be absent.
    expect(queryByTestId("audit-muted-banner-enable")).toBeNull();
  });
});
