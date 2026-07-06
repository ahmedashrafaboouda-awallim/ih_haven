import { describe, it, expect } from "vitest";
import {
  retrieveChunksForCase,
  type CasePanelKind,
  type CaseLikeForGrounding,
} from "../lib/ai-grounding.js";

const baseCase: CaseLikeForGrounding = {
  needTypes: ["food", "shelter"],
  urgencyLevel: "high",
  governorate: "Gaza",
  area: "Rimal",
  hasPregnancy: false,
  hasChronicIllness: true,
  status: "under_review",
  fullName: null,
  phone: null,
};

const panels: CasePanelKind[] = [
  "triage",
  "duplicates",
  "responder_match",
  "auditor",
];

describe("retrieveChunksForCase", () => {
  it("returns chunks for every panel kind", () => {
    for (const p of panels) {
      const out = retrieveChunksForCase(p, baseCase);
      expect(Array.isArray(out)).toBe(true);
      expect(out.length).toBeGreaterThan(0);
      expect(out.length).toBeLessThanOrEqual(4);
      for (const ch of out) {
        expect(typeof ch.id).toBe("string");
        expect(["trust", "system", "protocol"]).toContain(ch.source);
        expect(typeof ch.title).toBe("string");
      }
    }
  });

  it("respects the k cap", () => {
    const out = retrieveChunksForCase("triage", baseCase, 2);
    expect(out.length).toBeLessThanOrEqual(2);
  });

  it("is deterministic for identical input", () => {
    const a = retrieveChunksForCase("auditor", baseCase).map((c) => c.id);
    const b = retrieveChunksForCase("auditor", baseCase).map((c) => c.id);
    expect(a).toEqual(b);
  });

  it("never leaks PII fields back into the chunk metadata", () => {
    const piiCase: CaseLikeForGrounding = {
      ...baseCase,
      fullName: "Khalid Al-Najjar",
      phone: "+970599123456",
    };
    const out = retrieveChunksForCase("duplicates", piiCase);
    const dump = JSON.stringify(out);
    expect(dump).not.toContain("Khalid");
    expect(dump).not.toContain("+970599");
  });

  it("handles empty / null input gracefully", () => {
    const empty: CaseLikeForGrounding = {
      needTypes: [],
      urgencyLevel: null,
      governorate: null,
      area: null,
      hasPregnancy: null,
      hasChronicIllness: null,
      status: null,
    };
    for (const p of panels) {
      const out = retrieveChunksForCase(p, empty);
      expect(Array.isArray(out)).toBe(true);
    }
  });
});
