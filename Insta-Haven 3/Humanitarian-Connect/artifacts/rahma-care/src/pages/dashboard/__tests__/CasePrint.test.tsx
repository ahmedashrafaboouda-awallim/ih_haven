import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("wouter", () => ({
  useParams: () => ({ id: "case-row-1" }),
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const useGetCaseMock = vi.fn();
const useGetMeMock = vi.fn();

vi.mock("@workspace/api-client-react", () => ({
  useGetCase: (...args: unknown[]) => useGetCaseMock(...args),
  useGetMe: (...args: unknown[]) => useGetMeMock(...args),
}));

import CasePrint from "../CasePrint";

const BASE_CASE = {
  id: "case-row-1",
  caseId: "RC-2026-00042",
  fullName: "Beneficiary Name",
  phone: "+970599000000",
  governorate: "Gaza",
  area: "Test Area",
  description: "Family of four needs urgent food aid.",
  contactMethod: "phone",
  shelterCondition: null,
  status: "under_review",
  priorityScore: 65,
  familySize: 4,
  childrenCount: 2,
  elderlyCount: 0,
  disabilityCount: 0,
  hasPregnancy: false,
  hasChronicIllness: false,
  needTypes: ["food", "water"],
  priorityReasons: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

describe("CasePrint page", () => {
  let printSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    printSpy = vi.fn();
    Object.defineProperty(window, "print", {
      configurable: true,
      writable: true,
      value: printSpy,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("renders the bilingual auditor summary section for an auditor when one is stored", async () => {
    useGetMeMock.mockReturnValue({
      data: { id: "me", role: "auditor" },
      isLoading: false,
    });
    useGetCaseMock.mockReturnValue({
      data: {
        ...BASE_CASE,
        aiAuditorSummary: {
          summaryAr: "نصّ ملخّص المدقّق بالعربية",
          summaryEn: "Auditor summary text in English",
          keyEvents: ["Filed", "Verified"],
          openQuestions: ["Confirm shelter status?"],
        },
        aiAuditorSummaryGeneratedAt: "2026-04-01T08:30:00.000Z",
        aiAuditorSummaryModel: "claude-haiku-4-5",
      },
      isLoading: false,
      isError: false,
    });

    const { getByTestId, queryByTestId } = render(<CasePrint />);

    expect(getByTestId("case-report-auditor-summary")).toBeTruthy();
    expect(getByTestId("case-report-auditor-summary-en").textContent).toContain(
      "Auditor summary text in English",
    );
    expect(getByTestId("case-report-auditor-summary-ar").textContent).toContain(
      "نصّ ملخّص المدقّق بالعربية",
    );
    expect(getByTestId("case-report-auditor-summary-model").textContent).toBe(
      "claude-haiku-4-5",
    );
    expect(getByTestId("case-report-ai-assisted-badge").textContent).toContain(
      "AI-Assisted",
    );
    expect(queryByTestId("case-report-auditor-summary-events")?.textContent).toContain(
      "Filed",
    );
  });

  it("hides the auditor summary section when no summary is stored (no empty heading)", () => {
    useGetMeMock.mockReturnValue({
      data: { id: "me", role: "auditor" },
      isLoading: false,
    });
    useGetCaseMock.mockReturnValue({
      data: {
        ...BASE_CASE,
        aiAuditorSummary: null,
        aiAuditorSummaryGeneratedAt: null,
        aiAuditorSummaryModel: null,
      },
      isLoading: false,
      isError: false,
    });

    const { queryByTestId, getByTestId } = render(<CasePrint />);
    expect(getByTestId("case-print-root")).toBeTruthy();
    expect(queryByTestId("case-report-auditor-summary")).toBeNull();
  });

  it("hides the auditor summary section for non-allowed roles even when one is stored", () => {
    useGetMeMock.mockReturnValue({
      data: { id: "me", role: "field_officer" },
      isLoading: false,
    });
    useGetCaseMock.mockReturnValue({
      data: {
        ...BASE_CASE,
        aiAuditorSummary: {
          summaryAr: "نص",
          summaryEn: "leak text MUST NOT show",
          keyEvents: [],
          openQuestions: [],
        },
        aiAuditorSummaryGeneratedAt: "2026-04-01T08:30:00.000Z",
        aiAuditorSummaryModel: "claude-haiku-4-5",
      },
      isLoading: false,
      isError: false,
    });

    const { container, queryByTestId } = render(<CasePrint />);
    expect(queryByTestId("case-report-auditor-summary")).toBeNull();
    expect(container.textContent ?? "").not.toContain("leak text MUST NOT show");
  });

  it("waits for both case data AND viewer identity before auto-printing", async () => {
    useGetMeMock.mockReturnValue({ data: undefined, isLoading: true });
    useGetCaseMock.mockReturnValue({
      data: { ...BASE_CASE, aiAuditorSummary: null },
      isLoading: false,
      isError: false,
    });

    const { rerender } = render(<CasePrint />);
    await vi.advanceTimersByTimeAsync(1000);
    expect(printSpy).not.toHaveBeenCalled();

    useGetMeMock.mockReturnValue({
      data: { id: "me", role: "auditor" },
      isLoading: false,
    });
    rerender(<CasePrint />);
    await vi.advanceTimersByTimeAsync(1000);

    expect(printSpy).toHaveBeenCalledTimes(1);
  });
});
