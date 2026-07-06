import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: false }),
}));

vi.mock("wouter", () => ({
  Link: ({
    children,
    href,
    className,
    "data-testid": dataTestId,
  }: {
    children: React.ReactNode;
    href: string;
    className?: string;
    "data-testid"?: string;
  }) => (
    <a href={href} className={className} data-testid={dataTestId}>
      {children}
    </a>
  ),
}));

const mockState = {
  me: undefined as { id?: string } | undefined,
  responders: [] as Array<{ id?: string; userId?: string | null }>,
  assignments: [] as Array<{
    caseId?: string;
    responderId?: string;
    status?: string;
  }>,
  cases: { cases: [] as any[] },
};

vi.mock("@workspace/api-client-react", () => ({
  useGetMe: () => ({ data: mockState.me }),
  useListResponders: () => ({ data: mockState.responders }),
  useListAssignments: (_args?: unknown) => ({ data: mockState.assignments }),
  useListCases: (_args?: unknown) => ({ data: mockState.cases }),
}));

import WaitingForMeWidget from "../WaitingForMeWidget";

const HOUR_AGO = new Date(Date.now() - 60 * 60 * 1000).toISOString();
const FOUR_DAYS_AGO = new Date(
  Date.now() - 4 * 24 * 60 * 60 * 1000,
).toISOString();

describe("WaitingForMeWidget", () => {
  beforeEach(() => {
    mockState.me = { id: "user-mine" };
    mockState.responders = [
      { id: "r-mine", userId: "user-mine" },
      { id: "r-other", userId: "user-other" },
    ];
    mockState.assignments = [
      { caseId: "case-A", responderId: "r-mine", status: "active" },
      { caseId: "case-B", responderId: "r-mine", status: "active" },
      { caseId: "case-C", responderId: "r-other", status: "active" },
    ];
    mockState.cases = {
      cases: [
        
        {
          id: "case-A",
          status: "under_review",
          createdAt: HOUR_AGO,
          updatedAt: HOUR_AGO,
        },
        
        {
          id: "case-B",
          status: "assigned",
          createdAt: FOUR_DAYS_AGO,
          updatedAt: FOUR_DAYS_AGO,
        },
        
        {
          id: "case-C",
          status: "verified",
          createdAt: HOUR_AGO,
          updatedAt: HOUR_AGO,
        },
      ],
    };
  });

  afterEach(() => cleanup());

  it("counts only my cases per bucket and excludes other responders", () => {
    const { getByTestId, queryByTestId } = render(<WaitingForMeWidget />);
    
    expect(getByTestId("waiting-for-me-total").textContent).toBe("2");
    
    expect(getByTestId("waiting-for-me-count-verification").textContent).toBe(
      "1",
    );
    
    expect(getByTestId("waiting-for-me-count-assignment").textContent).toBe(
      "0",
    );
    
    expect(getByTestId("waiting-for-me-count-referral").textContent).toBe("1");
    
    expect(getByTestId("waiting-for-me-count-followup").textContent).toBe("1");
    
    expect(queryByTestId("waiting-for-me-empty")).toBeNull();
  });

  it("each bucket links into the queue with bucket and my=1 params", () => {
    const { getByTestId } = render(<WaitingForMeWidget />);
    const verifyLink = getByTestId(
      "waiting-for-me-bucket-verification",
    ) as HTMLAnchorElement;
    expect(verifyLink.getAttribute("href")).toBe(
      "/dashboard/queue?bucket=verification&my=1",
    );
    const referLink = getByTestId(
      "waiting-for-me-bucket-referral",
    ) as HTMLAnchorElement;
    expect(referLink.getAttribute("href")).toBe(
      "/dashboard/queue?bucket=referral&my=1",
    );
    const open = getByTestId(
      "waiting-for-me-open-queue",
    ) as HTMLAnchorElement;
    expect(open.getAttribute("href")).toBe("/dashboard/queue?my=1");
  });

  it("shows the empty-state copy (no fake counts) when nothing is mine", () => {
    mockState.assignments = [
      
      { caseId: "case-C", responderId: "r-other", status: "active" },
    ];
    mockState.cases = {
      cases: [
        {
          id: "case-C",
          status: "verified",
          createdAt: HOUR_AGO,
          updatedAt: HOUR_AGO,
        },
      ],
    };
    const { getByTestId, queryByTestId } = render(<WaitingForMeWidget />);
    expect(getByTestId("waiting-for-me-total").textContent).toBe("0");
    expect(getByTestId("waiting-for-me-empty")).toBeTruthy();
    
    expect(queryByTestId("waiting-for-me-bucket-verification")).toBeNull();
  });

  it("renders nothing for users without a responder profile (no personal queue)", () => {
    mockState.me = { id: "user-pure-admin" };
    mockState.responders = [{ id: "r-mine", userId: "user-mine" }];
    const { container } = render(<WaitingForMeWidget />);
    expect(container.firstChild).toBeNull();
  });
});
