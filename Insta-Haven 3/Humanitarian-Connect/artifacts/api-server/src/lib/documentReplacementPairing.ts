import crypto from "crypto";

// Pairing heuristic for partner verification-document add/remove events.
//
// The same logic is used in two places that need to render renewals as a
// single "old -> new" pairing rather than as two unrelated events:
//
//   * GET /api/users/document-updates — the dashboard widget that lists
//     partners with recent doc changes (uses pairs to show a "Replaces ..."
//     badge between the two file rows).
//   * GET /api/audit — the admin audit log, where the same pairing surfaces
//     a "Replaced by ..." / "Replaces ..." link between the matched
//     `verification_document_added` and `verification_document_removed`
//     activity rows.
//
// The heuristic considers an added entry and a removed entry a likely
// renewal when they either share the same normalised base filename, or
// share the same file extension AND have happened within a couple of hours
// of each other. Filename normalisation strips the extension, lower-cases,
// removes common version markers ("v", "rev", "final", "renewed", "copy",
// "updated", "new", "expires"), removes dates and any remaining digits,
// then collapses whitespace.
//
// Each added entry can only be paired with at most one removed entry.
// Filename matches always win over extension matches; among matches of the
// same kind, the closest in time wins. Anything we can't confidently pair
// is left alone so admins still see it as a standalone add/remove.

export const REPLACEMENT_NEAR_MS = 24 * 60 * 60 * 1000;
export const REPLACEMENT_EXTENSION_NEAR_MS = 2 * 60 * 60 * 1000;

export function normalizeReplacementStem(name: string | null): string | null {
  if (!name) return null;
  const trimmed = name.trim().toLowerCase();
  if (!trimmed) return null;
  const dot = trimmed.lastIndexOf(".");
  const stem = dot > 0 ? trimmed.slice(0, dot) : trimmed;
  const cleaned = stem
    .replace(/[\s_\-]+/g, " ")
    .replace(
      /\b(v|version|rev|revised|copy|final|new|updated|renewed|renewal|expires?|exp)\b/g,
      " ",
    )
    .replace(/\d{4}[-/]\d{1,2}([-/]\d{1,2})?/g, " ")
    .replace(/\d+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 2 ? cleaned : null;
}

export function fileExtensionOf(
  name: string | null,
  url: string | null,
): string | null {
  const src =
    name ??
    (url ? url.split("?")[0]!.split("#")[0]!.split("/").pop() ?? null : null);
  if (!src) return null;
  const dot = src.lastIndexOf(".");
  if (dot <= 0 || dot === src.length - 1) return null;
  const ext = src.slice(dot + 1).toLowerCase();
  if (ext.length > 8 || !/^[a-z0-9]+$/.test(ext)) return null;
  return ext;
}

export type ReplacementCandidate = {
  url: string | null;
  filename: string | null;
  at: string;
};

export type ReplacementPair = {
  pairId: string;
  reason: "filename" | "extension";
  addedIndex: number;
  removedIndex: number;
};

// Optional callback invoked while pairing to ask "has the viewing admin
// already rejected this specific (added, removed) pair as not-a-replacement?"
// Returning true causes pairReplacements to skip that combination entirely
// and look for a next-best match for both sides, so a rejected pair never
// silently re-appears just because the heuristic still likes it. The
// pairing routes pass a predicate keyed on the activity-log row ids of
// each candidate.
export type PairRejectionPredicate = (
  added: ReplacementCandidate,
  removed: ReplacementCandidate,
  context: { addedIndex: number; removedIndex: number },
) => boolean;

export function pairReplacements(
  added: ReplacementCandidate[],
  removed: ReplacementCandidate[],
  isRejected?: PairRejectionPredicate,
): ReplacementPair[] {
  const usedAdded = new Set<number>();
  const pairs: ReplacementPair[] = [];
  for (let ri = 0; ri < removed.length; ri++) {
    const rem = removed[ri]!;
    const remTime = new Date(rem.at).getTime();
    if (!Number.isFinite(remTime)) continue;
    const remStem = normalizeReplacementStem(rem.filename);
    const remExt = fileExtensionOf(rem.filename, rem.url);
    let bestIdx = -1;
    let bestReason: "filename" | "extension" | null = null;
    let bestScore = Infinity;
    for (let ai = 0; ai < added.length; ai++) {
      if (usedAdded.has(ai)) continue;
      const add = added[ai]!;
      const addTime = new Date(add.at).getTime();
      if (!Number.isFinite(addTime)) continue;
      const delta = Math.abs(addTime - remTime);
      if (delta > REPLACEMENT_NEAR_MS) continue;
      const addStem = normalizeReplacementStem(add.filename);
      const addExt = fileExtensionOf(add.filename, add.url);
      let reason: "filename" | "extension" | null = null;
      if (remStem && addStem && remStem === addStem) {
        reason = "filename";
      } else if (
        remExt &&
        addExt &&
        remExt === addExt &&
        delta <= REPLACEMENT_EXTENSION_NEAR_MS
      ) {
        reason = "extension";
      }
      if (!reason) continue;
      if (isRejected && isRejected(add, rem, { addedIndex: ai, removedIndex: ri })) {
        continue;
      }
      const score = (reason === "filename" ? 0 : 1e15) + delta;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = ai;
        bestReason = reason;
      }
    }
    if (bestIdx >= 0 && bestReason) {
      usedAdded.add(bestIdx);
      pairs.push({
        pairId: crypto.randomUUID(),
        reason: bestReason,
        addedIndex: bestIdx,
        removedIndex: ri,
      });
    }
  }
  return pairs;
}
