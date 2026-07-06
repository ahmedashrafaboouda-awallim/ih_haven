import { describe, it, expect } from "vitest";
import {
  fileExtensionOf,
  normalizeReplacementStem,
  pairReplacements,
  REPLACEMENT_EXTENSION_NEAR_MS,
  REPLACEMENT_NEAR_MS,
  type ReplacementCandidate,
} from "../lib/documentReplacementPairing.js";

// Pure-function coverage for the renewal-pairing heuristic shared by the
// dashboard widget (`/api/users/document-updates`) and the audit log
// endpoint (`/api/audit`). The integration test in
// `document-updates-pair-fields.test.ts` exercises the same logic
// end-to-end via HTTP; this file pins down each individual rule so a
// future tweak to the regexes/time windows trips an obvious red light
// instead of silently changing real behaviour.

const T0 = Date.parse("2026-04-01T12:00:00.000Z");

function ts(offsetMs: number): string {
  return new Date(T0 + offsetMs).toISOString();
}

function added(filename: string | null, atMs = 0, url: string | null = null): ReplacementCandidate {
  return { filename, url, at: ts(atMs) };
}
function removed(filename: string | null, atMs = 0, url: string | null = null): ReplacementCandidate {
  return { filename, url, at: ts(atMs) };
}

describe("normalizeReplacementStem", () => {
  it("returns null for null/empty/whitespace input", () => {
    expect(normalizeReplacementStem(null)).toBeNull();
    expect(normalizeReplacementStem("")).toBeNull();
    expect(normalizeReplacementStem("   ")).toBeNull();
  });

  it("strips year-suffixed dates so renewals match across years", () => {
    expect(normalizeReplacementStem("permit-2024.pdf")).toBe(
      normalizeReplacementStem("permit-2025.pdf"),
    );
    expect(normalizeReplacementStem("permit-2024.pdf")).toBe("permit");
  });

  it("strips ISO-style dates inside the filename", () => {
    expect(normalizeReplacementStem("contract-2024-01-15.pdf")).toBe(
      normalizeReplacementStem("contract-2025-03-09.pdf"),
    );
  });

  it("treats v1/v2 numeric version suffixes as the same stem (digits get stripped)", () => {
    // Note: "v" by itself is in the marker list, but "\bv\b" doesn't fire
    // when "v" is glued to a digit (e.g. "v1") because there's no word
    // boundary between a letter and a digit. The leading "v" therefore
    // survives — but it survives in BOTH "v1" and "v2" because the digit
    // is what differs and the digit is removed by the trailing \d+ rule.
    // The end result is identical stems.
    expect(normalizeReplacementStem("license v1.pdf")).toBe(
      normalizeReplacementStem("license v2.pdf"),
    );
  });

  it("strips standalone 'version' / 'rev' / 'revised' markers", () => {
    expect(normalizeReplacementStem("license version 3.pdf")).toBe(
      normalizeReplacementStem("license rev 4.pdf"),
    );
    expect(normalizeReplacementStem("license revised.pdf")).toBe("license");
  });

  it("treats expires/renewed/renewal/exp markers as noise", () => {
    expect(normalizeReplacementStem("passport-expires.pdf")).toBe(
      normalizeReplacementStem("passport-renewed.pdf"),
    );
    expect(normalizeReplacementStem("passport-expires.pdf")).toBe(
      normalizeReplacementStem("passport-renewal.pdf"),
    );
    expect(normalizeReplacementStem("passport-exp.pdf")).toBe("passport");
  });

  it("treats final/copy/updated/new markers as noise", () => {
    expect(normalizeReplacementStem("MOU-final.pdf")).toBe(
      normalizeReplacementStem("MOU-updated.pdf"),
    );
    expect(normalizeReplacementStem("MOU-new.pdf")).toBe(
      normalizeReplacementStem("MOU-copy.pdf"),
    );
  });

  it("normalises separator differences (space, underscore, dash)", () => {
    expect(normalizeReplacementStem("partner agreement.pdf")).toBe(
      normalizeReplacementStem("partner_agreement.pdf"),
    );
    expect(normalizeReplacementStem("partner-agreement.pdf")).toBe(
      normalizeReplacementStem("partner agreement.pdf"),
    );
  });

  it("does not collapse genuinely different filenames", () => {
    expect(normalizeReplacementStem("permit.pdf")).not.toBe(
      normalizeReplacementStem("passport.pdf"),
    );
    expect(normalizeReplacementStem("shelter-license.pdf")).not.toBe(
      normalizeReplacementStem("medical-supplies.pdf"),
    );
  });

  it("returns null when the cleaned stem is shorter than 2 characters", () => {
    // Only digits + version markers leaves nothing meaningful behind.
    expect(normalizeReplacementStem("v1-2024.pdf")).toBeNull();
    // A single character base name is not a useful match key.
    expect(normalizeReplacementStem("a.pdf")).toBeNull();
  });
});

describe("fileExtensionOf", () => {
  it("returns the lower-cased extension from a filename", () => {
    expect(fileExtensionOf("Permit.PDF", null)).toBe("pdf");
    expect(fileExtensionOf("scan.JPG", null)).toBe("jpg");
  });

  it("falls back to the URL when no filename is provided", () => {
    expect(fileExtensionOf(null, "https://example.test/path/foo.pdf")).toBe("pdf");
  });

  it("strips query string and fragment before reading the URL extension", () => {
    expect(
      fileExtensionOf(null, "https://example.test/foo.pdf?token=abc&x=1"),
    ).toBe("pdf");
    expect(fileExtensionOf(null, "https://example.test/foo.png#preview")).toBe(
      "png",
    );
  });

  it("returns null when nothing has an extension", () => {
    expect(fileExtensionOf("permit", null)).toBeNull();
    expect(fileExtensionOf(null, null)).toBeNull();
    expect(fileExtensionOf(null, "https://example.test/path/")).toBeNull();
  });

  it("rejects suspicious extensions (too long or non-alphanumeric)", () => {
    expect(fileExtensionOf("file.verylongext", null)).toBeNull();
    expect(fileExtensionOf("file.pdf!", null)).toBeNull();
    expect(fileExtensionOf("file.", null)).toBeNull();
    // Leading-dot files (e.g. ".env") have dot at index 0, which is rejected.
    expect(fileExtensionOf(".env", null)).toBeNull();
  });
});

describe("pairReplacements", () => {
  it("pairs same-filename renewals with reason=filename even when years differ", () => {
    const pairs = pairReplacements(
      [added("permit-2025.pdf", 5_000)],
      [removed("permit-2024.pdf", 0)],
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.reason).toBe("filename");
    expect(pairs[0]!.addedIndex).toBe(0);
    expect(pairs[0]!.removedIndex).toBe(0);
    expect(pairs[0]!.pairId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("pairs v1/v2 renamed uploads with reason=filename", () => {
    const pairs = pairReplacements(
      [added("license v2.pdf", 10_000)],
      [removed("license v1.pdf", 0)],
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.reason).toBe("filename");
  });

  it("pairs expires/renewed marker variants with reason=filename", () => {
    const pairs = pairReplacements(
      [added("passport-renewed.pdf", 60_000)],
      [removed("passport-expires.pdf", 0)],
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.reason).toBe("filename");
  });

  it("does NOT pair totally unrelated filenames with different extensions", () => {
    const pairs = pairReplacements(
      [added("dog-photo.png", 60_000)],
      [removed("permit.pdf", 0)],
    );
    expect(pairs).toEqual([]);
  });

  it("falls back to extension matching inside the 2-hour window", () => {
    const within = REPLACEMENT_EXTENSION_NEAR_MS - 60_000;
    const pairs = pairReplacements(
      [added("fresh-upload.pdf", within)],
      [removed("old-scan-9482.pdf", 0)],
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.reason).toBe("extension");
  });

  it("does NOT use extension fallback outside the 2-hour window (even within 24h)", () => {
    const outside = REPLACEMENT_EXTENSION_NEAR_MS + 60_000;
    expect(outside).toBeLessThan(REPLACEMENT_NEAR_MS);
    const pairs = pairReplacements(
      [added("fresh-upload.pdf", outside)],
      [removed("old-scan-9482.pdf", 0)],
    );
    expect(pairs).toEqual([]);
  });

  it("does NOT pair anything past the 24-hour window even if filenames match", () => {
    const beyond = REPLACEMENT_NEAR_MS + 60_000;
    const pairs = pairReplacements(
      [added("permit-2025.pdf", beyond)],
      [removed("permit-2024.pdf", 0)],
    );
    expect(pairs).toEqual([]);
  });

  it("each added entry pairs with at most one removed entry", () => {
    // Two removals both look like renewals of the same single addition.
    // Only the first one (closest in iteration order, here both equally
    // close) should claim the addition; the other must be left unpaired.
    const pairs = pairReplacements(
      [added("permit-2025.pdf", 10_000)],
      [
        removed("permit-2024.pdf", 0),
        removed("permit-2023.pdf", 5_000),
      ],
    );
    expect(pairs).toHaveLength(1);
    const usedAdded = new Set(pairs.map((p) => p.addedIndex));
    expect(usedAdded.size).toBe(1);
    expect(usedAdded.has(0)).toBe(true);
  });

  it("prefers a filename match over an extension match when both are eligible", () => {
    // added[0] is just the same extension; added[1] is a real filename
    // match. The removal must claim added[1] (filename wins) and leave
    // added[0] unclaimed.
    const pairs = pairReplacements(
      [
        added("unrelated-upload.pdf", 30_000),
        added("permit-2025.pdf", 60_000),
      ],
      [removed("permit-2024.pdf", 0)],
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.addedIndex).toBe(1);
    expect(pairs[0]!.reason).toBe("filename");
  });

  it("prefers the closest-in-time match when several candidates qualify", () => {
    const pairs = pairReplacements(
      [
        added("permit-2025.pdf", 60 * 60 * 1000), // 1 hour later
        added("permit-2026.pdf", 5_000), // 5 seconds later — should win
      ],
      [removed("permit-2024.pdf", 0)],
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.addedIndex).toBe(1);
  });

  it("skips a candidate pair when the rejection predicate returns true and falls back to the next match", () => {
    const calls: Array<{ addedIndex: number; removedIndex: number }> = [];
    const pairs = pairReplacements(
      [
        added("permit-2025.pdf", 10_000),
        added("permit-2026.pdf", 20_000),
      ],
      [removed("permit-2024.pdf", 0)],
      (_a, _r, ctx) => {
        calls.push(ctx);
        // Reject the closer-in-time match; pairing must fall through to
        // the second candidate rather than giving up.
        return ctx.addedIndex === 0;
      },
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.addedIndex).toBe(1);
    expect(calls.length).toBeGreaterThan(0);
  });

  it("returns an empty array when there is nothing to pair", () => {
    expect(pairReplacements([], [])).toEqual([]);
    expect(
      pairReplacements([added("permit.pdf", 0)], []),
    ).toEqual([]);
    expect(
      pairReplacements([], [removed("permit.pdf", 0)]),
    ).toEqual([]);
  });

  it("ignores entries with non-finite timestamps without crashing", () => {
    const pairs = pairReplacements(
      [{ filename: "permit-2025.pdf", url: null, at: "not-a-date" }],
      [removed("permit-2024.pdf", 0)],
    );
    expect(pairs).toEqual([]);
  });
});
