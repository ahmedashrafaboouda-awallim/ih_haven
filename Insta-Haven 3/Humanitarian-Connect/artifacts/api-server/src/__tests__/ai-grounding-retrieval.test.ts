import { describe, it, expect } from "vitest";
import {
  retrieveRelevantChunks,
  buildModeSystemPrompt,
  GROUNDING_CHUNKS,
} from "../lib/ai-grounding.js";

describe("ai-grounding retrieval (BM25-lite keyword scoring)", () => {
  it("exposes a non-trivial chunked corpus across all three sources", () => {
    expect(GROUNDING_CHUNKS.length).toBeGreaterThanOrEqual(15);
    const sources = new Set(GROUNDING_CHUNKS.map((c) => c.source));
    expect(sources.has("trust")).toBe(true);
    expect(sources.has("system")).toBe(true);
    expect(sources.has("protocol")).toBe(true);
    for (const c of GROUNDING_CHUNKS) {
      expect(c.id).toMatch(/^(trust|system|protocol):/);
      expect(c.body.length).toBeGreaterThan(20);
    }
  });

  it("retrieves consent-related chunks for a consent question", () => {
    const got = retrieveRelevantChunks(
      "If a beneficiary asks to withdraw consent, what do we do?",
      "explain_policy",
      4,
    );
    expect(got.length).toBeGreaterThan(0);
    const ids = got.map((c) => c.id);
    expect(ids.some((id) => id.includes("trust:P02") || id.includes("system:layer5"))).toBe(true);
    // top result should have a positive score
    expect(got[0].score).toBeGreaterThan(0);
  });

  it("retrieves the lifecycle chunk for a status-transition question", () => {
    const got = retrieveRelevantChunks(
      "What does it mean when a case is under_review vs verified?",
      "explain_policy",
      3,
    );
    expect(got[0].id).toBe("protocol:case-lifecycle");
  });

  it("retrieves the no-AI-decisions chunk when staff asks about eligibility", () => {
    const got = retrieveRelevantChunks(
      "Can you tell me if this case qualifies for medical aid?",
      "next_step",
      3,
    );
    const ids = got.map((c) => c.id);
    expect(ids).toContain("protocol:eligibility-no-ai-decisions");
  });

  it("retrieves the sensitive-identifiers chunk for PII pastes", () => {
    const got = retrieveRelevantChunks(
      "Should I paste the national ID and GPS coordinates from the file?",
      "summarize_case",
      3,
    );
    const ids = got.map((c) => c.id);
    expect(ids).toContain("protocol:sensitive-identifiers");
  });

  it("works for Arabic queries — consent / referral wording", () => {
    const got = retrieveRelevantChunks(
      "ما هي سياسة الإحالة إلى الشركاء؟",
      "explain_policy",
      4,
    );
    const ids = got.map((c) => c.id);
    expect(
      ids.includes("protocol:referrals-to-partners") ||
        ids.includes("system:layer5-swift"),
    ).toBe(true);
  });

  it("falls back to mode-default chunks for an empty query", () => {
    const got = retrieveRelevantChunks("", "summarize_case", 4);
    expect(got.length).toBeGreaterThan(0);
    // summarize_case prefers protocol + trust
    const sources = new Set(got.map((c) => c.source));
    expect(sources.has("protocol") || sources.has("trust")).toBe(true);
  });

  it("never returns more than k chunks", () => {
    const k = 2;
    const got = retrieveRelevantChunks(
      "audit log retention case lifecycle consent referral partner privacy",
      "explain_policy",
      k,
    );
    expect(got.length).toBeLessThanOrEqual(k);
  });

  it("buildModeSystemPrompt embeds retrieved chunks with provenance markers", () => {
    const prompt = buildModeSystemPrompt(
      "explain_policy",
      "BASE_PROMPT_PLACEHOLDER",
      { userQuery: "How long is email delivery history kept?" },
    );
    expect(prompt).toContain("BASE_PROMPT_PLACEHOLDER");
    expect(prompt).toContain("Mode instruction");
    // The retention chunk should match this query.
    expect(prompt).toContain("trust:P04-retention");
    // Should NOT inject every single chunk every time.
    const allInjected = GROUNDING_CHUNKS.every((c) => prompt.includes(c.id));
    expect(allInjected).toBe(false);
  });

  it("buildModeSystemPrompt still works with no userQuery (back-compat)", () => {
    const prompt = buildModeSystemPrompt("general", "BASE", {});
    expect(prompt).toContain("BASE");
    expect(prompt).toContain("Grounding context");
    expect(prompt.length).toBeGreaterThan(200);
  });
});
