import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: false }),
}));

import ReferralReadinessIndicator from "../ReferralReadinessIndicator";
import {
  parseLatestVerificationDetails,
  parseLatestVerification,
} from "../VerificationProgressBadge";

// Note format mirrors VerificationChecklistPanel.buildNoteText output

// to fix the parser, which is the contract we want.
const PARTIAL_NOTE = `Verification checklist (3/7) — case RC-2026-00123

✅ Applicant identity matches the name on file
✅ Contact channel works (call or message reply) — confirmed by phone
⬜ Declared location is consistent and plausible
⬜ Household composition and dependents look consistent
✅ Stated need type matches the description
⬜ No clear duplicate request with the same details
⬜ Referral scope is understood and confirmed (if any)`;

const FULL_NOTE = `Verification checklist (7/7) — case RC-2026-00123

✅ Applicant identity matches the name on file
✅ Contact channel works (call or message reply)
✅ Declared location is consistent and plausible
✅ Household composition and dependents look consistent
✅ Stated need type matches the description
✅ No clear duplicate request with the same details
✅ Referral scope is understood and confirmed (if any)`;

describe("parseLatestVerificationDetails", () => {
  it("returns the per-item label and done flag in source order", () => {
    const parsed = parseLatestVerificationDetails([
      { id: "n1", content: PARTIAL_NOTE, createdAt: new Date().toISOString() },
    ]);
    expect(parsed).not.toBeNull();
    expect(parsed!.done).toBe(3);
    expect(parsed!.total).toBe(7);
    expect(parsed!.items.length).toBe(7);
    expect(parsed!.items.filter((i) => i.done).length).toBe(3);
    expect(parsed!.items.filter((i) => !i.done).map((i) => i.label)).toEqual([
      "Declared location is consistent and plausible",
      "Household composition and dependents look consistent",
      "No clear duplicate request with the same details",
      "Referral scope is understood and confirmed (if any)",
    ]);
  });

  it("strips the staff free-text note after the em-dash separator", () => {
    const parsed = parseLatestVerificationDetails([
      { id: "n1", content: PARTIAL_NOTE, createdAt: new Date().toISOString() },
    ]);
    const contact = parsed!.items.find(
      (i) => i.label === "Contact channel works (call or message reply)",
    );
    expect(contact).toBeTruthy();
    expect(contact!.done).toBe(true);
    // The free-text note "confirmed by phone" must NOT bleed into the label.
    expect(
      parsed!.items.some((i) => /confirmed by phone/i.test(i.label)),
    ).toBe(false);
  });

  it("preserves the legacy parseLatestVerification API (counts only)", () => {
    const legacy = parseLatestVerification([
      { id: "n1", content: PARTIAL_NOTE, createdAt: new Date().toISOString() },
    ]);
    expect(legacy).toEqual(
      expect.objectContaining({ done: 3, total: 7 }),
    );
    
    // new helper.
    expect(("items" as keyof typeof legacy) in (legacy ?? {})).toBe(false);
  });
});

describe("ReferralReadinessIndicator missing-items rendering", () => {
  afterEach(() => cleanup());

  it("names each missing item by label when verification is partial", () => {
    const { getByTestId, queryAllByTestId } = render(
      <ReferralReadinessIndicator
        notes={[
          {
            id: "n1",
            content: PARTIAL_NOTE,
            createdAt: new Date().toISOString(),
          },
        ]}
        caseStatus={null}
      />,
    );
    expect(getByTestId("referral-readiness-indicator").getAttribute(
      "data-state",
    )).toBe("partial");
    const items = queryAllByTestId(/^referral-readiness-missing-item-/);
    expect(items.length).toBe(4);
    expect(items[0]?.textContent).toContain(
      "Declared location is consistent and plausible",
    );
    expect(items[3]?.textContent).toContain(
      "Referral scope is understood and confirmed",
    );
  });

  it("hides the missing-items list entirely when verification is fully done", () => {
    const { getByTestId, queryByTestId } = render(
      <ReferralReadinessIndicator
        notes={[
          {
            id: "n1",
            content: FULL_NOTE,
            createdAt: new Date().toISOString(),
          },
        ]}
        caseStatus={null}
      />,
    );
    expect(getByTestId("referral-readiness-indicator").getAttribute(
      "data-state",
    )).toBe("ready");
    expect(queryByTestId("referral-readiness-missing-list")).toBeNull();
  });

  it("falls back to typical-checks copy (no per-item ids) when no checklist note exists", () => {
    const { getByTestId, queryAllByTestId } = render(
      <ReferralReadinessIndicator notes={[]} caseStatus={null} />,
    );
    expect(getByTestId("referral-readiness-indicator").getAttribute(
      "data-state",
    )).toBe("not_started");
    
    // testids — that distinguishes "we know exactly what's missing" from
    // "we're showing a generic preview".
    expect(getByTestId("referral-readiness-missing-list")).toBeTruthy();
    expect(queryAllByTestId(/^referral-readiness-missing-item-/).length).toBe(
      0,
    );
  });
});
