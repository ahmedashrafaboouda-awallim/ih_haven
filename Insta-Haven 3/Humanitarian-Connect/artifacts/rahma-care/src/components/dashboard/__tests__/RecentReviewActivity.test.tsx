import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, fireEvent, cleanup, act } from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: false }),
}));

const mockState = {
  reviews: [] as Array<{
    id: string;
    action: "registration_approved" | "registration_rejected";
    actorName?: string | null;
    targetOrganizationName?: string | null;
    targetName?: string | null;
    targetEmail?: string | null;
    createdAt: string;
  }>,
};

vi.mock("@workspace/api-client-react", () => ({
  useListRecentRegistrationReviews: () => ({ data: mockState.reviews }),
}));

vi.mock("@/components/ui/popover", () => {
  const Ctx = React.createContext<{
    open: boolean;
    onOpenChange: (next: boolean) => void;
  }>({ open: false, onOpenChange: () => {} });
  return {
    Popover: ({
      children,
      open,
      onOpenChange,
    }: {
      children: React.ReactNode;
      open: boolean;
      onOpenChange: (next: boolean) => void;
    }) =>
      React.createElement(Ctx.Provider, { value: { open, onOpenChange } }, children),
    PopoverTrigger: ({ children }: { children: React.ReactNode; asChild?: boolean }) => {
      const { open, onOpenChange } = React.useContext(Ctx);
      const child = React.Children.only(children) as React.ReactElement<any>;
      const existingOnClick = child.props.onClick;
      return React.cloneElement(child, {
        "data-state": open ? "open" : "closed",
        onClick: (e: React.MouseEvent) => {
          existingOnClick?.(e);
          onOpenChange(!open);
        },
      });
    },
    PopoverContent: ({
      children,
      ...rest
    }: React.HTMLAttributes<HTMLDivElement> & { align?: string }) => {
      const { open } = React.useContext(Ctx);
      if (!open) return null;
      const { align: _align, ...domProps } = rest as any;
      return React.createElement("div", domProps, children);
    },
  };
});

import RecentReviewActivity from "../RecentReviewActivity";

const SEEN_AT_KEY = "rahma_recent_reviews_seen_at";

const minutesAgo = (m: number) =>
  new Date(Date.now() - m * 60 * 1000).toISOString();

describe("RecentReviewActivity", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    mockState.reviews = [];
  });

  afterEach(() => cleanup());

  it("shows an unread badge when new reviews arrive", () => {
    mockState.reviews = [
      {
        id: "act-1",
        action: "registration_approved",
        actorName: "Alice",
        targetOrganizationName: "Crescent Aid",
        createdAt: minutesAgo(2),
      },
      {
        id: "act-2",
        action: "registration_rejected",
        actorName: "Bob",
        targetOrganizationName: "Other Org",
        createdAt: minutesAgo(5),
      },
    ];

    const { getByTestId } = render(<RecentReviewActivity />);
    const badge = getByTestId("recent-reviews-widget-badge");
    expect(badge.textContent).toBe("2");
  });

  it("clears the badge once the popover opens and persists across re-renders via sessionStorage", () => {
    const newest = minutesAgo(1);
    mockState.reviews = [
      {
        id: "act-1",
        action: "registration_approved",
        actorName: "Alice",
        targetOrganizationName: "Crescent Aid",
        createdAt: newest,
      },
      {
        id: "act-2",
        action: "registration_rejected",
        actorName: "Bob",
        targetOrganizationName: "Other Org",
        createdAt: minutesAgo(5),
      },
    ];

    const first = render(<RecentReviewActivity />);
    expect(first.getByTestId("recent-reviews-widget-badge").textContent).toBe(
      "2",
    );

    // Open the popover.
    act(() => {
      fireEvent.click(first.getByTestId("recent-reviews-widget-trigger"));
    });

    // Badge is gone for the now-mounted instance.
    expect(first.queryByTestId("recent-reviews-widget-badge")).toBeNull();

    // Persisted timestamp matches the newest item we saw.
    const stored = window.sessionStorage.getItem(SEEN_AT_KEY);
    expect(stored).not.toBeNull();
    expect(Number(stored)).toBe(new Date(newest).getTime());

    // Simulate navigating away and back: a fresh mount with the same data
    // should NOT show a badge because sessionStorage remembers what was seen.
    cleanup();
    const second = render(<RecentReviewActivity />);
    expect(second.queryByTestId("recent-reviews-widget-badge")).toBeNull();
  });

  it("renders the empty-state copy when there is no recent activity", () => {
    mockState.reviews = [];
    const { getByTestId, queryByTestId } = render(<RecentReviewActivity />);

    // No unread badge with no items.
    expect(queryByTestId("recent-reviews-widget-badge")).toBeNull();

    // Open the popover to reveal the empty state.
    act(() => {
      fireEvent.click(getByTestId("recent-reviews-widget-trigger"));
    });

    const empty = getByTestId("recent-reviews-widget-empty");
    expect(empty.textContent).toContain("No recent review activity.");
  });
});
