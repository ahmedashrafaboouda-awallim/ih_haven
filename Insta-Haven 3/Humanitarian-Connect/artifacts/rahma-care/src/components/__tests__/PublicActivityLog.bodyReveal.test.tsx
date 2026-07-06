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
  cleanup,
  waitFor,
} from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: false }),
}));

import PublicActivityLog from "../PublicActivityLog";

interface FakeEvent {
  id: string;
  kind: string | null;
  titleAr: string | null;
  titleEn: string | null;
  bodyAr?: string | null;
  bodyEn?: string | null;
  bodyIsPublic?: boolean;
  createdAt: string;
}

function mockFetchOnce(events: FakeEvent[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(JSON.stringify({ events }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
}

describe("PublicActivityLog body-reveal allowlist behavior", () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders the body snippet for an audited-safe event (bodyIsPublic=true)", async () => {
    mockFetchOnce([
      {
        id: "ev-1",
        kind: "need_posted",
        titleAr: "تَمّ نَشر الاحتِياج",
        titleEn: "Need posted",
        bodyAr: "حَفَّاضات لِأَطفال تَحت سَنَتَين.",
        bodyEn: "Diapers for children under 2 years.",
        bodyIsPublic: true,
        createdAt: new Date().toISOString(),
      },
    ]);

    const { findByTestId } = render(<PublicActivityLog trackingCode="RC-ABCD1234" />);
    const body = await findByTestId("public-activity-log-body");
    expect(body.textContent).toContain("Diapers for children under 2 years.");
  });

  it("does NOT render any body when the server scrubbed it (bodyIsPublic=false)", async () => {
    mockFetchOnce([
      {
        id: "ev-2",
        kind: "status_change",
        titleAr: "تَحديث",
        titleEn: "Update",
        // Server sends nulls for unsafe kinds; client must respect the flag.
        bodyAr: null,
        bodyEn: null,
        bodyIsPublic: false,
        createdAt: new Date().toISOString(),
      },
    ]);

    const { queryByTestId, findByText } = render(
      <PublicActivityLog trackingCode="RC-XYZ99999" />,
    );
    // Wait for the title to confirm render finished.
    await findByText("Update");
    expect(queryByTestId("public-activity-log-body")).toBeNull();
  });

  it("does NOT render a body when bodyIsPublic flag is missing entirely (defensive default)", async () => {
    mockFetchOnce([
      {
        id: "ev-3",
        kind: "case_verified",
        titleAr: "تَمّ التَحَقُّق",
        titleEn: "Verified",
        bodyAr: "نص داخلي",
        bodyEn: "internal text",
        // bodyIsPublic intentionally omitted — older API shape.
        createdAt: new Date().toISOString(),
      },
    ]);

    const { queryByTestId, findByText } = render(
      <PublicActivityLog trackingCode="RC-ZZZZ0000" />,
    );
    await findByText("Verified");
    expect(queryByTestId("public-activity-log-body")).toBeNull();
  });

  it("truncates long safe bodies with an ellipsis", async () => {
    const longBody = "X".repeat(400);
    mockFetchOnce([
      {
        id: "ev-4",
        kind: "reunification_match",
        titleAr: "اقتِراح",
        titleEn: "Possible match",
        bodyAr: longBody,
        bodyEn: longBody,
        bodyIsPublic: true,
        createdAt: new Date().toISOString(),
      },
    ]);

    const { findByTestId } = render(<PublicActivityLog trackingCode="RC-LONGBODY1" />);
    const body = await findByTestId("public-activity-log-body");
    expect(body.textContent?.endsWith("…")).toBe(true);
    expect((body.textContent ?? "").length).toBeLessThan(longBody.length);
  });
});
