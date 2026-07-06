import { sha256Hex } from "./crypto.js";

// Binary Merkle tree over leaf hashes.
//
// Leaves are the per-event `hash` strings (already 64-hex sha256). At each
// level, sibling pairs are concatenated lexicographically and re-hashed.
// Odd-count levels duplicate the last leaf to pair (RFC 6962 style).
//
// The "lex-min || lex-max" pairing means proofs do not need to encode
// left/right position — a verifier just sorts the two strings and hashes.
// This is slightly less efficient than positional Merkle but much smaller
// and simpler to verify in the browser.

export interface InclusionProof {
  // Each step is the sibling hash to combine with the running hash. The
  // verifier walks bottom-up: running = sha256(min(running, sibling) || ":" || max(running, sibling))
  steps: string[];
}

export function buildMerkleRoot(leafHashes: string[]): string {
  if (leafHashes.length === 0) return "0".repeat(64);
  let level = leafHashes.slice();
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const a = level[i]!;
      const b = i + 1 < level.length ? level[i + 1]! : a;
      next.push(combine(a, b));
    }
    level = next;
  }
  return level[0]!;
}

export function buildInclusionProof(leafHashes: string[], targetIndex: number): InclusionProof {
  if (targetIndex < 0 || targetIndex >= leafHashes.length) {
    throw new Error(`buildInclusionProof: index ${targetIndex} out of range [0, ${leafHashes.length})`);
  }
  const steps: string[] = [];
  let level = leafHashes.slice();
  let idx = targetIndex;
  while (level.length > 1) {
    const sibIdx = idx % 2 === 0 ? idx + 1 : idx - 1;
    const sibling = sibIdx < level.length ? level[sibIdx]! : level[idx]!;
    steps.push(sibling);
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const a = level[i]!;
      const b = i + 1 < level.length ? level[i + 1]! : a;
      next.push(combine(a, b));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  return { steps };
}

export function verifyInclusion(
  leafHash: string,
  proof: InclusionProof,
  expectedRoot: string,
): boolean {
  let running = leafHash;
  for (const sib of proof.steps) {
    running = combine(running, sib);
  }
  return running === expectedRoot;
}

function combine(a: string, b: string): string {
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  return sha256Hex(`${lo}:${hi}`);
}
