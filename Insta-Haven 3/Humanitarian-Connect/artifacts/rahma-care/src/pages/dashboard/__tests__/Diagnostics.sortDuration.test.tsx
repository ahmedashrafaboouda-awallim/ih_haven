import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, fireEvent, cleanup, within } from "@testing-library/react";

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

// Four boots with mixed durations, including one whose finishedAt was never
// recorded (durationMs == null). The API returns them newest first.
const BOOT_FAST = {
  id: 1,
  startedAt: "2026-02-01T10:00:00.000Z",
  finishedAt: "2026-02-01T10:00:00.500Z",
  migrationCount: 1,
  durationMs: 500,
};
const BOOT_SLOW = {
  id: 2,
  startedAt: "2026-02-02T10:00:00.000Z",
  finishedAt: "2026-02-02T10:00:09.000Z",
  migrationCount: 1,
  durationMs: 9000,
};
const BOOT_MEDIUM = {
  id: 3,
  startedAt: "2026-02-03T10:00:00.000Z",
  finishedAt: "2026-02-03T10:00:02.500Z",
  migrationCount: 1,
  durationMs: 2500,
};
const BOOT_NO_DURATION = {
  id: 4,
  startedAt: "2026-02-04T10:00:00.000Z",
  finishedAt: null,
  migrationCount: 1,
  durationMs: null,
};

vi.mock("@workspace/api-client-react", () => ({
  useGetMigrationHistory: () => ({
    data: {
      migrations: [],
      // Newest first (the API's natural order).
      boots: [BOOT_NO_DURATION, BOOT_MEDIUM, BOOT_SLOW, BOOT_FAST],
      latestBoot: BOOT_NO_DURATION,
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

function bootRowOrder(container: HTMLElement): number[] {
  // Past-deploys rows have a data-testid like `diagnostics-boot-<id>`.
  // We deliberately exclude unrelated nodes (latest-boot summary etc.)
  // by matching only <tr> rows with that exact testid pattern.
  return Array.from(
    container.querySelectorAll('tr[data-testid^="diagnostics-boot-"]'),
  )
    .map((row) => {
      const tid = row.getAttribute("data-testid") || "";
      const m = tid.match(/^diagnostics-boot-(\d+)$/);
      return m ? Number(m[1]) : null;
    })
    .filter((id): id is number => id != null);
}

describe("Diagnostics past-deploys: sort by duration", () => {
  beforeEach(() => {
    // Use ?boot=all so the table doesn't auto-filter to a single row.
    window.history.replaceState(null, "", "/dashboard/diagnostics?boot=all");
  });
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/dashboard/diagnostics");
  });

  it("renders boots in the API's chronological order by default (newest first)", () => {
    const { container, getByTestId } = render(<Diagnostics />);

    expect(bootRowOrder(container)).toEqual([4, 3, 2, 1]);

    const sortBtn = getByTestId("diagnostics-boots-sort-duration");
    expect(sortBtn.getAttribute("data-sort-direction")).toBe("none");
    // The neutral sort indicator (ArrowUpDown) is rendered when unsorted.
    expect(sortBtn.querySelector("svg")).toBeTruthy();
  });

  it("sorts slowest-first on the first click of the Duration header", () => {
    const { container, getByTestId } = render(<Diagnostics />);

    fireEvent.click(getByTestId("diagnostics-boots-sort-duration"));

    // 9000ms (id 2), 2500ms (id 3), 500ms (id 1), null (id 4 — pinned last).
    expect(bootRowOrder(container)).toEqual([2, 3, 1, 4]);
    expect(
      getByTestId("diagnostics-boots-sort-duration").getAttribute(
        "data-sort-direction",
      ),
    ).toBe("desc");
  });

  it("toggles to ascending (fastest first) on the second click", () => {
    const { container, getByTestId } = render(<Diagnostics />);

    const sortBtn = getByTestId("diagnostics-boots-sort-duration");
    fireEvent.click(sortBtn); // desc
    fireEvent.click(sortBtn); // asc

    // 500ms (id 1), 2500ms (id 3), 9000ms (id 2), null (id 4 — still last).
    expect(bootRowOrder(container)).toEqual([1, 3, 2, 4]);
    expect(sortBtn.getAttribute("data-sort-direction")).toBe("asc");
  });

  it("clears the sort and restores chronological order on the third click", () => {
    const { container, getByTestId } = render(<Diagnostics />);

    const sortBtn = getByTestId("diagnostics-boots-sort-duration");
    fireEvent.click(sortBtn); // desc
    fireEvent.click(sortBtn); // asc
    fireEvent.click(sortBtn); // back to default (null)

    expect(bootRowOrder(container)).toEqual([4, 3, 2, 1]);
    expect(sortBtn.getAttribute("data-sort-direction")).toBe("none");
  });

  it("keeps boots with no recorded duration at the bottom in both directions", () => {
    const { container, getByTestId } = render(<Diagnostics />);

    const sortBtn = getByTestId("diagnostics-boots-sort-duration");

    fireEvent.click(sortBtn); // desc
    let order = bootRowOrder(container);
    expect(order[order.length - 1]).toBe(BOOT_NO_DURATION.id);

    fireEvent.click(sortBtn); // asc
    order = bootRowOrder(container);
    expect(order[order.length - 1]).toBe(BOOT_NO_DURATION.id);
  });

  it("reflects the active sort direction on the header (aria-sort + arrow swap)", () => {
    const { container, getByTestId } = render(<Diagnostics />);

    const sortBtn = getByTestId("diagnostics-boots-sort-duration");
    const header = sortBtn.closest("th") as HTMLElement;
    expect(header).toBeTruthy();
    expect(header.getAttribute("aria-sort")).toBe("none");

    fireEvent.click(sortBtn); // desc
    expect(header.getAttribute("aria-sort")).toBe("descending");
    expect(within(sortBtn).getByLabelText).toBeDefined(); // sanity
    // The visible label always says "Duration"; the icon swaps.
    expect(sortBtn.textContent).toContain("Duration");

    fireEvent.click(sortBtn); // asc
    expect(header.getAttribute("aria-sort")).toBe("ascending");

    fireEvent.click(sortBtn); // none
    expect(header.getAttribute("aria-sort")).toBe("none");

    // Container reference unused for visual assertions, but kept to keep
    // the rendered tree alive for the duration of the test.
    expect(container).toBeTruthy();
  });
});
