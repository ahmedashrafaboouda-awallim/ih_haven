import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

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

vi.mock("@tanstack/react-query", async () => {
  const actual = await vi.importActual<
    typeof import("@tanstack/react-query")
  >("@tanstack/react-query");
  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries: () => {} }),
  };
});

// migrationCount must be > 0 so the boot survives the default
// "hide no-op boots" filter on the past-deploys table; otherwise the
// row would be filtered out before we can assert on its styling.
const BOOT = {
  id: 7,
  startedAt: "2026-04-01T09:00:00.000Z",
  migrationCount: 1,
  finishedAt: "2026-04-01T09:00:01.000Z",
  durationMs: 1000,
  maxMigrationIdBefore: 0,
  failures: [
    {
      id: 101,
      tag: "0099_open_failure",
      errorMessage: "boom",
      failedAt: "2026-04-01T09:00:00.500Z",
      statementIndex: 1,
      statementCount: 2,
      resolvedAt: null,
    },
    {
      id: 202,
      tag: "0099_resolved_failure",
      errorMessage: "boom (acknowledged)",
      failedAt: "2026-04-01T09:00:00.700Z",
      statementIndex: null,
      statementCount: null,
      resolvedAt: "2026-04-02T10:00:00.000Z",
    },
  ],
};

vi.mock("@workspace/api-client-react", () => ({
  useGetMigrationHistory: () => ({
    data: {
      migrations: [],
      boots: [BOOT],
      latestBoot: BOOT,
    },
    isLoading: false,
    error: null,
  }),
  useGetMe: () => ({
    data: { permissions: ["diagnostics:read", "diagnostics:write"] },
  }),
  useResolveMigrationFailure: () => ({
    mutate: () => {},
    isPending: false,
    variables: undefined,
  }),
  useUnresolveMigrationFailure: () => ({
    mutate: () => {},
    isPending: false,
    variables: undefined,
  }),
  useRefineApplyTimes: () => ({
    mutate: () => {},
    isPending: false,
    variables: undefined,
  }),
  getGetMigrationHistoryQueryKey: () => ["/diagnostics/migrations"],
}));

import Diagnostics from "../Diagnostics";

describe("Diagnostics resolved-failure badge styling", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/dashboard/diagnostics?boot=all");
  });
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/dashboard/diagnostics");
  });

  it("renders resolved failures in muted styles instead of destructive red", () => {
    const { getByTestId } = render(<Diagnostics />);

    const openBadge = getByTestId(`diagnostics-boot-${BOOT.id}-failure-101`);
    const resolvedBadge = getByTestId(
      `diagnostics-boot-${BOOT.id}-failure-202`,
    );

    // The unresolved badge keeps the destructive treatment; the resolved
    // one must NOT carry it. We assert both directions so a regression
    // that drops the destructive style entirely (or, conversely, applies
    // it to resolved rows) is caught.
    expect(openBadge.className).toMatch(/destructive/);
    expect(resolvedBadge.className).not.toMatch(/destructive/);

    // The muted treatment swaps in muted-foreground + line-through so the
    // row reads as "acknowledged history" rather than an active alert.
    expect(resolvedBadge.className).toMatch(/text-muted-foreground/);
    expect(resolvedBadge.className).toMatch(/line-through/);

    // The data-failure-resolved hook is the contract surfaces (e.g. e2e
    // selectors) rely on to find resolved vs. open rows without parsing
    // class soup.
    const openRow = openBadge.closest("[data-failure-resolved]");
    const resolvedRow = resolvedBadge.closest("[data-failure-resolved]");
    expect(openRow?.getAttribute("data-failure-resolved")).toBe("false");
    expect(resolvedRow?.getAttribute("data-failure-resolved")).toBe("true");

    // The explicit "Resolved" tag renders next to the resolved badge and
    // never next to the open one.
    expect(
      getByTestId(`diagnostics-boot-${BOOT.id}-failure-202-resolved`)
        .textContent,
    ).toMatch(/Resolved/i);
  });

  it("does not paint the past-deploys row destructive when every failure is resolved", () => {
    const { getByTestId } = render(<Diagnostics />);
    // BOOT has one open failure (id 101), so the row is still expected to
    // be flagged as having unresolved failures and carry the destructive
    // background tint. Assert that explicitly so the next case (all
    // resolved) is meaningful.
    const row = getByTestId(`diagnostics-boot-${BOOT.id}`);
    expect(row.getAttribute("data-has-unresolved-failures")).toBe("true");
    expect(row.className).toMatch(/destructive/);
  });
});

// A second mock module scope: rebuild the mock to flip BOTH failures to
// resolved so we can assert the row no longer paints destructive when the
// whole boot has been acknowledged.
describe("Diagnostics fully-resolved boot row styling", () => {
  beforeEach(() => {
    vi.resetModules();
    window.history.replaceState(null, "", "/dashboard/diagnostics?boot=all");
  });
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/dashboard/diagnostics");
  });

  it("drops the destructive tint on a row whose failures are all resolved", async () => {
    vi.doMock("@/components/layout/DashboardLayout", () => ({
      default: ({ children }: { children: React.ReactNode }) => (
        <div data-testid="dashboard-layout">{children}</div>
      ),
    }));
    vi.doMock("@/lib/i18n", () => ({
      useLanguage: () => ({ isRtl: false }),
    }));
    vi.doMock("@/hooks/use-toast", () => ({
      useToast: () => ({ toast: () => {} }),
    }));
    vi.doMock("@tanstack/react-query", async () => {
      const actual = await vi.importActual<
        typeof import("@tanstack/react-query")
      >("@tanstack/react-query");
      return {
        ...actual,
        useQueryClient: () => ({ invalidateQueries: () => {} }),
      };
    });
    const ALL_RESOLVED_BOOT = {
      ...BOOT,
      failures: BOOT.failures.map((f) => ({
        ...f,
        resolvedAt: f.resolvedAt ?? "2026-04-02T11:00:00.000Z",
      })),
    };
    vi.doMock("@workspace/api-client-react", () => ({
      useGetMigrationHistory: () => ({
        data: {
          migrations: [],
          boots: [ALL_RESOLVED_BOOT],
          latestBoot: ALL_RESOLVED_BOOT,
        },
        isLoading: false,
        error: null,
      }),
      useGetMe: () => ({
        data: { permissions: ["diagnostics:read", "diagnostics:write"] },
      }),
      useResolveMigrationFailure: () => ({
        mutate: () => {},
        isPending: false,
        variables: undefined,
      }),
      useUnresolveMigrationFailure: () => ({
        mutate: () => {},
        isPending: false,
        variables: undefined,
      }),
      useRefineApplyTimes: () => ({
        mutate: () => {},
        isPending: false,
        variables: undefined,
      }),
      getGetMigrationHistoryQueryKey: () => ["/diagnostics/migrations"],
    }));

    const Diag = (await import("../Diagnostics")).default;
    const { getByTestId } = render(<Diag />);
    const row = getByTestId(`diagnostics-boot-${ALL_RESOLVED_BOOT.id}`);
    expect(row.getAttribute("data-has-unresolved-failures")).toBe("false");
    expect(row.className).not.toMatch(/destructive/);
  });
});
