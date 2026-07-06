import React from "react";
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import { render, fireEvent, cleanup, act } from "@testing-library/react";

vi.mock("@/components/layout/DashboardLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-layout">{children}</div>
  ),
}));

const i18nState: { isRtl: boolean } = { isRtl: false };
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: i18nState.isRtl }),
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

const BOOT_A = {
  id: 1,
  startedAt: "2026-02-01T10:00:00.000Z",
  migrationCount: 1,
};
const BOOT_B = {
  id: 2,
  startedAt: "2026-03-15T12:00:00.000Z",
  migrationCount: 2,
};

const MIGRATIONS = [
  {
    id: 10,
    tag: "0010_alpha",
    hash: "aaaaaaaaaaaaaaaaaaaa",
    createdAt: 1700000000000,
    appliedAt: 1700000001000,
    bootId: BOOT_A.id,
    appliedThisBoot: false,
  },
  {
    id: 11,
    tag: "0011_beta",
    hash: "bbbbbbbbbbbbbbbbbbbb",
    createdAt: 1700000100000,
    appliedAt: 1700000101000,
    bootId: BOOT_B.id,
    appliedThisBoot: true,
  },
];

vi.mock("@workspace/api-client-react", () => ({
  useGetMigrationHistory: () => ({
    data: {
      migrations: MIGRATIONS,
      boots: [BOOT_B, BOOT_A],
      latestBoot: BOOT_B,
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

function setUrl(search: string) {
  window.history.replaceState(null, "", "/dashboard/diagnostics" + search);
}

describe("Diagnostics document.title reflects active boot filter", () => {
  let originalTitle: string;

  beforeEach(() => {
    originalTitle = document.title;
    document.title = "Initial";
    i18nState.isRtl = false;
    setUrl("");
  });

  afterEach(() => {
    cleanup();
    setUrl("");
    document.title = originalTitle;
  });

  it("shows the boot id in the title when a specific boot is selected", () => {
    setUrl("?boot=2");
    render(<Diagnostics />);

    expect(document.title).toBe("Diagnostics — boot #2");
  });

  it("falls back to the most recent boot when no filter is in the URL", () => {
    render(<Diagnostics />);

    expect(document.title).toBe("Diagnostics — boot #2");
  });

  it("switches the title to 'all boots' when the filter is cleared", () => {
    setUrl("?boot=2");
    const { getByTestId } = render(<Diagnostics />);
    expect(document.title).toBe("Diagnostics — boot #2");

    fireEvent.click(getByTestId("diagnostics-clear-filter"));

    expect(document.title).toBe("Diagnostics — all boots");
  });

  it("updates the title when an admin clicks a different past-deploys row", () => {
    setUrl("?boot=2");
    const { getByTestId } = render(<Diagnostics />);
    expect(document.title).toBe("Diagnostics — boot #2");

    fireEvent.click(getByTestId("diagnostics-boot-1"));

    expect(document.title).toBe("Diagnostics — boot #1");
  });

  it("re-syncs the title on browser Back/Forward navigation", () => {
    setUrl("?boot=2");
    const { getByTestId } = render(<Diagnostics />);
    expect(document.title).toBe("Diagnostics — boot #2");

    fireEvent.click(getByTestId("diagnostics-boot-1"));
    expect(document.title).toBe("Diagnostics — boot #1");

    act(() => {
      setUrl("?boot=2");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(document.title).toBe("Diagnostics — boot #2");

    act(() => {
      setUrl("?boot=all");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(document.title).toBe("Diagnostics — all boots");
  });

  it("restores the previous document.title when the page unmounts", () => {
    document.title = "Outside Diagnostics";
    setUrl("?boot=2");
    const { unmount } = render(<Diagnostics />);
    expect(document.title).toBe("Diagnostics — boot #2");

    unmount();

    expect(document.title).toBe("Outside Diagnostics");
  });

  it("renders the title in Arabic when the UI is RTL", () => {
    i18nState.isRtl = true;
    setUrl("?boot=2");
    render(<Diagnostics />);

    expect(document.title).toBe("تشخيصات — الإقلاع رقم 2");
  });
});

// Additional describe blocks use vi.resetModules() + vi.doMock() so they
// can supply boots with failures without touching the top-level mock that
// the tests above depend on.

describe("Diagnostics document.title — unresolved failure count", () => {
  beforeEach(() => {
    vi.resetModules();
    document.title = "Initial";
    setUrl("");
  });

  afterEach(() => {
    cleanup();
    setUrl("");
    document.title = "Initial";
  });

  it("appends '(N failed)' when the selected boot has unresolved failures", async () => {
    vi.doMock("@/components/layout/DashboardLayout", () => ({
      default: ({ children }: { children: React.ReactNode }) => (
        <div>{children}</div>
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
    const BOOT_WITH_FAILURES = {
      id: 42,
      startedAt: "2026-04-01T09:00:00.000Z",
      migrationCount: 1,
      failures: [
        { id: 1, tag: "0001_foo", errorMessage: "boom", resolvedAt: null },
        { id: 2, tag: "0002_bar", errorMessage: "crash", resolvedAt: null },
      ],
    };
    vi.doMock("@workspace/api-client-react", () => ({
      useGetMigrationHistory: () => ({
        data: {
          migrations: [],
          boots: [BOOT_WITH_FAILURES],
          latestBoot: BOOT_WITH_FAILURES,
        },
        isLoading: false,
        error: null,
      }),
      useGetMe: () => ({ data: { permissions: [] } }),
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

    setUrl("?boot=42");
    const Diag = (await import("../Diagnostics")).default;
    render(<Diag />);

    expect(document.title).toBe("Diagnostics — boot #42 (2 failed)");
  });

  it("omits the failure marker when the selected boot has only resolved failures", async () => {
    vi.doMock("@/components/layout/DashboardLayout", () => ({
      default: ({ children }: { children: React.ReactNode }) => (
        <div>{children}</div>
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
    const BOOT_ALL_RESOLVED = {
      id: 7,
      startedAt: "2026-04-01T09:00:00.000Z",
      migrationCount: 1,
      failures: [
        {
          id: 9,
          tag: "0009_done",
          errorMessage: "old",
          resolvedAt: "2026-04-02T10:00:00.000Z",
        },
      ],
    };
    vi.doMock("@workspace/api-client-react", () => ({
      useGetMigrationHistory: () => ({
        data: {
          migrations: [],
          boots: [BOOT_ALL_RESOLVED],
          latestBoot: BOOT_ALL_RESOLVED,
        },
        isLoading: false,
        error: null,
      }),
      useGetMe: () => ({ data: { permissions: [] } }),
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

    setUrl("?boot=7");
    const Diag = (await import("../Diagnostics")).default;
    render(<Diag />);

    expect(document.title).toBe("Diagnostics — boot #7");
  });

  it("aggregates open failures across all boots in the 'all boots' view", async () => {
    vi.doMock("@/components/layout/DashboardLayout", () => ({
      default: ({ children }: { children: React.ReactNode }) => (
        <div>{children}</div>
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
    const BOOT_ONE = {
      id: 10,
      startedAt: "2026-03-01T09:00:00.000Z",
      migrationCount: 1,
      failures: [
        { id: 1, tag: "0001_a", errorMessage: "err", resolvedAt: null },
        {
          id: 2,
          tag: "0002_b",
          errorMessage: "err2",
          resolvedAt: "2026-03-02T00:00:00.000Z",
        },
      ],
    };
    const BOOT_TWO = {
      id: 11,
      startedAt: "2026-04-01T09:00:00.000Z",
      migrationCount: 1,
      failures: [
        { id: 3, tag: "0003_c", errorMessage: "err3", resolvedAt: null },
      ],
    };
    vi.doMock("@workspace/api-client-react", () => ({
      useGetMigrationHistory: () => ({
        data: {
          migrations: [],
          boots: [BOOT_TWO, BOOT_ONE],
          latestBoot: BOOT_TWO,
        },
        isLoading: false,
        error: null,
      }),
      useGetMe: () => ({ data: { permissions: [] } }),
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

    setUrl("?boot=all");
    const Diag = (await import("../Diagnostics")).default;
    render(<Diag />);

    // BOOT_ONE has 1 open + 1 resolved; BOOT_TWO has 1 open → 2 total open
    expect(document.title).toBe("Diagnostics — all boots (2 failed)");
  });

  it("omits the marker in 'all boots' view when every failure is resolved", async () => {
    vi.doMock("@/components/layout/DashboardLayout", () => ({
      default: ({ children }: { children: React.ReactNode }) => (
        <div>{children}</div>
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
    const CLEAN_BOOT = {
      id: 5,
      startedAt: "2026-05-01T09:00:00.000Z",
      migrationCount: 1,
      failures: [
        {
          id: 99,
          tag: "0099_old",
          errorMessage: "gone",
          resolvedAt: "2026-05-02T00:00:00.000Z",
        },
      ],
    };
    vi.doMock("@workspace/api-client-react", () => ({
      useGetMigrationHistory: () => ({
        data: {
          migrations: [],
          boots: [CLEAN_BOOT],
          latestBoot: CLEAN_BOOT,
        },
        isLoading: false,
        error: null,
      }),
      useGetMe: () => ({ data: { permissions: [] } }),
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

    setUrl("?boot=all");
    const Diag = (await import("../Diagnostics")).default;
    render(<Diag />);

    expect(document.title).toBe("Diagnostics — all boots");
  });

  it("restores the original pre-mount title on unmount even after boots updates", async () => {
    vi.doMock("@/components/layout/DashboardLayout", () => ({
      default: ({ children }: { children: React.ReactNode }) => (
        <div>{children}</div>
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
    const BOOT_WITH_OPEN = {
      id: 99,
      startedAt: "2026-04-01T09:00:00.000Z",
      migrationCount: 1,
      failures: [
        { id: 77, tag: "0077_fail", errorMessage: "err", resolvedAt: null },
      ],
    };
    vi.doMock("@workspace/api-client-react", () => ({
      useGetMigrationHistory: () => ({
        data: {
          migrations: [],
          boots: [BOOT_WITH_OPEN],
          latestBoot: BOOT_WITH_OPEN,
        },
        isLoading: false,
        error: null,
      }),
      useGetMe: () => ({ data: { permissions: [] } }),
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

    const preMountTitle = "Outside Diagnostics";
    document.title = preMountTitle;
    setUrl("?boot=99");
    const Diag = (await import("../Diagnostics")).default;
    const { unmount } = render(<Diag />);

    // Title should now include the failure marker.
    expect(document.title).toBe("Diagnostics — boot #99 (1 failed)");

    unmount();

    // Must restore the title that was set before the page mounted, not
    // any intermediate Diagnostics-specific value.
    expect(document.title).toBe(preMountTitle);
  });

  it("appends the Arabic failure marker when RTL and there are open failures", async () => {
    vi.doMock("@/components/layout/DashboardLayout", () => ({
      default: ({ children }: { children: React.ReactNode }) => (
        <div>{children}</div>
      ),
    }));
    vi.doMock("@/lib/i18n", () => ({
      useLanguage: () => ({ isRtl: true }),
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
    const BOOT_RTL = {
      id: 3,
      startedAt: "2026-04-01T09:00:00.000Z",
      migrationCount: 1,
      failures: [
        { id: 55, tag: "0055_rtl", errorMessage: "fail", resolvedAt: null },
      ],
    };
    vi.doMock("@workspace/api-client-react", () => ({
      useGetMigrationHistory: () => ({
        data: {
          migrations: [],
          boots: [BOOT_RTL],
          latestBoot: BOOT_RTL,
        },
        isLoading: false,
        error: null,
      }),
      useGetMe: () => ({ data: { permissions: [] } }),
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

    setUrl("?boot=3");
    const Diag = (await import("../Diagnostics")).default;
    render(<Diag />);

    expect(document.title).toBe("تشخيصات — الإقلاع رقم 3 (1 فشل)");
  });
});
