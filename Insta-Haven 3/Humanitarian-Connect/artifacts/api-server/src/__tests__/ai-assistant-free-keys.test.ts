import { describe, it, expect } from "vitest";
import { fetchLatestKeys } from "../lib/ai-assistant.js";

describe("ai-assistant free keys resolver", () => {
  // Security regression guard. The resolver MUST source keys from env only and
  // MUST NOT fetch them from a third party. The previous implementation scraped
  // a public GitHub README at runtime (an attacker-controlled key + endpoint
  // source) and shipped staff-chat PII to it; that path is removed.
  it("returns env-sourced keys only and never scrapes a third party", async () => {
    const keys = await fetchLatestKeys(true);
    expect(keys).toBeInstanceOf(Array);
    // FREE_LLM_API_KEYS is unset in the test env, so the pool is empty and the
    // local sovereign mock is used instead of any external LLM.
    expect(keys).toEqual([]);
  });
});
