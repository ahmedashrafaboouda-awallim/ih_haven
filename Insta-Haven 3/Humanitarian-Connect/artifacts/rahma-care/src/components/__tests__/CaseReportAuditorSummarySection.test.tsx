import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";

import CaseReportAuditorSummarySection from "../CaseReportAuditorSummarySection";

describe("CaseReportAuditorSummarySection", () => {
  afterEach(() => cleanup());

  it("renders nothing when there is no summary", () => {
    const { container } = render(
      <CaseReportAuditorSummarySection
        summary={null}
        generatedAt={null}
        model={null}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing when summary fields are all empty", () => {
    const { container } = render(
      <CaseReportAuditorSummarySection
        summary={{
          summaryAr: "",
          summaryEn: "   ",
          keyEvents: [],
          openQuestions: [],
        }}
        generatedAt="2026-01-01T00:00:00.000Z"
        model="claude-test"
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders both Arabic and English summaries in the export", () => {
    const { getByTestId } = render(
      <CaseReportAuditorSummarySection
        summary={{
          summaryAr: "ملخّص عربي للمدقّق",
          summaryEn: "English auditor summary line",
          keyEvents: ["Event one"],
          openQuestions: ["Question one?"],
        }}
        generatedAt="2026-01-01T12:34:56.000Z"
        model="claude-haiku-4-5"
      />,
    );

    const root = getByTestId("case-report-auditor-summary");
    expect(root).toBeTruthy();

    expect(getByTestId("case-report-auditor-summary-en").textContent).toContain(
      "English auditor summary line",
    );
    expect(getByTestId("case-report-auditor-summary-ar").textContent).toContain(
      "ملخّص عربي للمدقّق",
    );
    expect(getByTestId("case-report-auditor-summary-ar").getAttribute("dir")).toBe(
      "rtl",
    );
    expect(getByTestId("case-report-auditor-summary-en").getAttribute("dir")).toBe(
      "ltr",
    );
  });

  it("labels the section as AI-Assisted with model and timestamp", () => {
    const { getByTestId } = render(
      <CaseReportAuditorSummarySection
        summary={{
          summaryAr: "ملخّص",
          summaryEn: "Summary",
          keyEvents: [],
          openQuestions: [],
        }}
        generatedAt="2026-01-01T12:34:56.000Z"
        model="claude-haiku-4-5"
      />,
    );

    expect(getByTestId("case-report-ai-assisted-badge").textContent).toContain(
      "AI-Assisted",
    );
    expect(getByTestId("case-report-auditor-summary-model").textContent).toBe(
      "claude-haiku-4-5",
    );
    expect(
      getByTestId("case-report-auditor-summary-generated-at").textContent,
    ).toBeTruthy();
  });

  it("omits key events and open questions when their lists are empty", () => {
    const { queryByTestId } = render(
      <CaseReportAuditorSummarySection
        summary={{
          summaryAr: "",
          summaryEn: "Just a summary",
          keyEvents: [],
          openQuestions: [],
        }}
        generatedAt={null}
        model={null}
      />,
    );
    expect(queryByTestId("case-report-auditor-summary-events")).toBeNull();
    expect(queryByTestId("case-report-auditor-summary-questions")).toBeNull();
    expect(queryByTestId("case-report-auditor-summary-meta")).toBeNull();
  });

  it("includes key events and open questions when present", () => {
    const { getByTestId } = render(
      <CaseReportAuditorSummarySection
        summary={{
          summaryAr: "ملخّص",
          summaryEn: "Summary",
          keyEvents: ["First event", "Second event"],
          openQuestions: ["Why X?", "Why Y?"],
        }}
        generatedAt="2026-01-01T12:34:56.000Z"
        model="claude-haiku-4-5"
      />,
    );
    const events = getByTestId("case-report-auditor-summary-events");
    expect(events.textContent).toContain("First event");
    expect(events.textContent).toContain("Second event");
    const qs = getByTestId("case-report-auditor-summary-questions");
    expect(qs.textContent).toContain("Why X?");
    expect(qs.textContent).toContain("Why Y?");
  });
});
