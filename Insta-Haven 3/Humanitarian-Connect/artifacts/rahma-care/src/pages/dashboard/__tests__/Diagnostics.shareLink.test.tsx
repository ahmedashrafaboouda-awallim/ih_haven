import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, fireEvent, cleanup, within, act } from "@testing-library/react";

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
    appliedThisBoot: false,
  },
  {
    id: 12,
    tag: "0012_gamma",
    hash: "cccccccccccccccccccc",
    createdAt: 1700000200000,
    appliedAt: 1700000201000,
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

describe("Diagnostics share-link URL sync", () => {
  beforeEach(() => {
    setUrl("");
  });
  afterEach(() => {
    cleanup();
    setUrl("");
    window.localStorage.clear();
  });

  it("pre-filters the migrations table when ?boot=<id> is present on first load", () => {
    setUrl("?boot=2");
    const { getByTestId, queryByTestId } = render(<Diagnostics />);

    expect(queryByTestId("diagnostics-migration-10")).toBeNull();
    expect(getByTestId("diagnostics-migration-11")).toBeTruthy();
    expect(getByTestId("diagnostics-migration-12")).toBeTruthy();

    const indicator = getByTestId("diagnostics-filter-indicator");
    expect(indicator.textContent).toContain("boot #2");
    expect(indicator.textContent).toContain(
      new Date(BOOT_B.startedAt).toLocaleString(),
    );

    const selectedRow = getByTestId("diagnostics-boot-2");
    expect(selectedRow.getAttribute("data-selected")).toBe("true");
  });

  it("updates the URL to ?boot=<id> when an admin clicks a past-deploys row", () => {
    const { getByTestId } = render(<Diagnostics />);

    // Default selection is the latest boot (id 2). Click the older boot.
    const olderRow = getByTestId("diagnostics-boot-1");
    fireEvent.click(olderRow);

    expect(window.location.search).toBe("?boot=1");
    expect(getByTestId("diagnostics-boot-1").getAttribute("data-selected")).toBe(
      "true",
    );
  });

  it("pushes a new history entry when an admin clicks a different past-deploys row", () => {
    setUrl("?boot=2");
    const initialLength = window.history.length;
    const { getByTestId } = render(<Diagnostics />);

    fireEvent.click(getByTestId("diagnostics-boot-1"));

    expect(window.location.search).toBe("?boot=1");
    // pushState bumps history.length; replaceState would not.
    expect(window.history.length).toBe(initialLength + 1);
  });

  it("does not push a new history entry for the implicit default-to-latest boot", () => {
    // No ?boot param → component defaults to latest boot via replaceState.
    const initialLength = window.history.length;
    render(<Diagnostics />);

    expect(window.location.search).toBe("?boot=2");
    expect(window.history.length).toBe(initialLength);
  });

  it("supports browser Back to return to the previously selected boot filter", () => {
    setUrl("?boot=2");
    const { getByTestId } = render(<Diagnostics />);

    expect(getByTestId("diagnostics-boot-2").getAttribute("data-selected")).toBe(
      "true",
    );

    // Admin drills into boot 1 → pushes ?boot=1 onto history.
    fireEvent.click(getByTestId("diagnostics-boot-1"));
    expect(window.location.search).toBe("?boot=1");
    expect(getByTestId("diagnostics-boot-1").getAttribute("data-selected")).toBe(
      "true",
    );

    // Simulate browser Back: rewind URL and fire popstate the way the
    // browser would when the user clicks the Back button.
    act(() => {
      setUrl("?boot=2");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    expect(window.location.search).toBe("?boot=2");
    expect(getByTestId("diagnostics-boot-2").getAttribute("data-selected")).toBe(
      "true",
    );
    expect(getByTestId("diagnostics-boot-1").getAttribute("data-selected")).toBe(
      "false",
    );
  });

  it("supports browser Forward to re-apply a filter the admin navigated away from", () => {
    setUrl("?boot=2");
    const { getByTestId } = render(<Diagnostics />);

    fireEvent.click(getByTestId("diagnostics-boot-1"));
    expect(window.location.search).toBe("?boot=1");

    // Back to boot 2.
    act(() => {
      setUrl("?boot=2");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(getByTestId("diagnostics-boot-2").getAttribute("data-selected")).toBe(
      "true",
    );

    // Forward to boot 1.
    act(() => {
      setUrl("?boot=1");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(getByTestId("diagnostics-boot-1").getAttribute("data-selected")).toBe(
      "true",
    );
  });

  it("sets the URL to ?boot=all and shows every migration when 'Clear filter' is clicked", () => {
    setUrl("?boot=2");
    const { getByTestId, queryByTestId } = render(<Diagnostics />);

    // Sanity: starts pre-filtered.
    expect(queryByTestId("diagnostics-migration-10")).toBeNull();

    fireEvent.click(getByTestId("diagnostics-clear-filter"));

    expect(window.location.search).toBe("?boot=all");
    expect(getByTestId("diagnostics-migration-10")).toBeTruthy();
    expect(getByTestId("diagnostics-migration-11")).toBeTruthy();
    expect(getByTestId("diagnostics-migration-12")).toBeTruthy();

    const indicator = getByTestId("diagnostics-filter-indicator");
    expect(within(indicator).getByText("Showing all migrations.")).toBeTruthy();
  });
});
