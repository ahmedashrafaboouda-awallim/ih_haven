import React from "react";
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import {
  render,
  fireEvent,
  cleanup,
} from "@testing-library/react";

vi.mock("@/components/layout/DashboardLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-layout">{children}</div>
  ),
}));

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    t: (_ar: string, en?: string) => en ?? _ar,
    isRtl: false,
  }),
}));

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const ME = { id: "user-mine", permissions: ["cases:read"] };

const RESPONDERS = [
  { id: "r-mine", userId: "user-mine" },
  { id: "r-other", userId: "user-other" },
];

const ASSIGNMENTS = [
  { caseId: "case-A", responderId: "r-mine", status: "active" },
  { caseId: "case-B", responderId: "r-mine", status: "completed" }, // not "mine" any more
  { caseId: "case-C", responderId: "r-other", status: "active" },
  // case-D belongs to a different responder, so it should NOT be "mine"
  // even though it lives in a different bucket (assignment).
  { caseId: "case-D", responderId: "r-other", status: "active" },
];

const NOW = new Date().toISOString();
const HOUR_AGO = new Date(Date.now() - 60 * 60 * 1000).toISOString();

const CASES = [
  {
    id: "case-A",
    caseId: "RC-CASEA",
    fullName: "Family A",
    governorate: "Gaza",
    status: "under_review",
    priorityLevel: "medium",
    priorityScore: 50,
    createdAt: HOUR_AGO,
    updatedAt: HOUR_AGO,
  },
  {
    id: "case-B",
    caseId: "RC-CASEB",
    fullName: "Family B",
    governorate: "Khan Younis",
    status: "under_review",
    priorityLevel: "low",
    priorityScore: 20,
    createdAt: HOUR_AGO,
    updatedAt: HOUR_AGO,
  },
  {
    id: "case-C",
    caseId: "RC-CASEC",
    fullName: "Family C",
    governorate: "Rafah",
    status: "under_review",
    priorityLevel: "high",
    priorityScore: 80,
    createdAt: HOUR_AGO,
    updatedAt: NOW,
  },
  {
    // Lives in the "assignment" bucket (status: verified). Used to prove that
    // when the bucket is non-empty but contains zero of my cases, we render
    // the dedicated empty-after-filter banner — not the generic empty bucket
    // copy that fires when the bucket itself has no cases.
    id: "case-D",
    caseId: "RC-CASED",
    fullName: "Family D",
    governorate: "North Gaza",
    status: "verified",
    priorityLevel: "medium",
    priorityScore: 40,
    createdAt: HOUR_AGO,
    updatedAt: HOUR_AGO,
  },
];

vi.mock("@workspace/api-client-react", () => ({
  useListCases: () => ({ data: CASES, isLoading: false, isError: false }),
  useGetMe: () => ({ data: ME }),
  useListResponders: () => ({ data: RESPONDERS }),
  useListAssignments: () => ({ data: ASSIGNMENTS }),
}));

import StaffQueue from "../StaffQueue";

describe("StaffQueue — 'My cases only' filter", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/dashboard/queue");
  });

  afterEach(() => {
    cleanup();
  });

  it("renders all under-review cases by default and exposes the toggle", () => {
    const { getByTestId, queryByText } = render(<StaffQueue />);
    // Default bucket is "verification" (under_review). All 3 cases should show.
    expect(queryByText("RC-CASEA")).toBeTruthy();
    expect(queryByText("RC-CASEB")).toBeTruthy();
    expect(queryByText("RC-CASEC")).toBeTruthy();

    const toggle = getByTestId("queue-my-cases-toggle");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("counts only active assignments where the responder.userId === me.id", () => {
    const { getByTestId } = render(<StaffQueue />);
    // r-mine has 2 assignments: case-A (active) + case-B (completed → ignored).
    // case-C belongs to r-other → ignored. So myCaseIds = { case-A } → count 1.
    expect(getByTestId("queue-my-cases-count").textContent).toBe("1");
  });

  it("filters the visible bucket to only my cases when the toggle is engaged", () => {
    const { getByTestId, queryByText } = render(<StaffQueue />);

    fireEvent.click(getByTestId("queue-my-cases-toggle"));
    expect(getByTestId("queue-my-cases-toggle").getAttribute("aria-pressed")).toBe(
      "true",
    );

    // Only case-A is mine and active.
    expect(queryByText("RC-CASEA")).toBeTruthy();
    expect(queryByText("RC-CASEB")).toBeNull();
    expect(queryByText("RC-CASEC")).toBeNull();
  });

  it("shows a friendly empty state in buckets where I have no assigned cases", () => {
    const { getByTestId, queryByTestId } = render(<StaffQueue />);

    fireEvent.click(getByTestId("queue-my-cases-toggle"));

    // The "assignment" bucket contains case-D (verified, owned by r-other),
    // so it is NON-empty in absolute terms, but contains zero of my cases.
    // That's exactly the situation where we want the dedicated banner.
    fireEvent.click(getByTestId("queue-bucket-assignment"));

    const empty = queryByTestId("queue-empty-after-filter");
    expect(empty).toBeTruthy();
    expect(empty!.textContent).toContain("No cases assigned to you in this bucket.");
  });
});
