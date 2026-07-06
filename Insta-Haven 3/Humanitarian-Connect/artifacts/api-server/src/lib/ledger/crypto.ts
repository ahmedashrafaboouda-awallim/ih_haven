import { createHash, randomBytes } from "node:crypto";
import * as ed from "@noble/ed25519";

// ----------------------------------------------------------------------------
// Canonical JSON.
//
// Two systems must produce byte-identical bytes for the same logical
// object. We achieve that by:
//   - sorting object keys lexicographically at every depth
//   - rejecting non-finite numbers (NaN/Infinity have no canonical form)
//   - stable string escape via JSON.stringify (UTF-16 code-point order is
//     deterministic across Node versions)
//   - arrays preserve insertion order
//
// This is intentionally a small, self-contained implementation rather than
// a dependency: the canonical form is a security primitive and we want to
// be able to audit every line of it.
// ----------------------------------------------------------------------------
export function canonicalize(value: unknown): string {
  return JSON.stringify(canonicalSort(value));
}

function canonicalSort(value: unknown): unknown {
  if (value === null) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("canonicalize: non-finite numbers have no canonical form");
    }
    return value;
  }
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalSort);
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const out: Record<string, unknown> = {};
  for (const k of keys) out[k] = canonicalSort(obj[k]);
  return out;
}

// ----------------------------------------------------------------------------
// Hashing.
// ----------------------------------------------------------------------------
export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256")
    .update(typeof data === "string" ? Buffer.from(data, "utf8") : Buffer.from(data))
    .digest("hex");
}

export const GENESIS_HASH = "0".repeat(64);

// ----------------------------------------------------------------------------
// Ed25519 — node-side wrapper.
//
// We use @noble/ed25519 (pure JS, no native bindings, browser-safe) so the
// exact same verification code can run in the user's browser when they
// click "Verify" on a published event.
// ----------------------------------------------------------------------------
export function generatePrivateKeyHex(): string {
  return Buffer.from(randomBytes(32)).toString("hex");
}

// @noble/ed25519 v3 takes raw Uint8Array bytes, not hex strings, so we
// convert at every boundary. The hex form is what we persist + transmit
// over JSON; bytes are an internal-only representation.
function hexToBytes(hex: string): Uint8Array {
  const clean = hex.toLowerCase();
  if (!/^[0-9a-f]*$/.test(clean) || clean.length % 2 !== 0) {
    throw new Error(`hexToBytes: invalid hex (length=${clean.length})`);
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

export async function publicKeyHexFromPrivate(privateKeyHex: string): Promise<string> {
  const pub = await ed.getPublicKeyAsync(hexToBytes(privateKeyHex));
  return bytesToHex(pub);
}

// We sign and verify the message as raw bytes — the message we're signing
// is the chain hash (already 32 bytes of sha256), passed in as hex.
export async function signHex(privateKeyHex: string, messageHex: string): Promise<string> {
  const sig = await ed.signAsync(hexToBytes(messageHex), hexToBytes(privateKeyHex));
  return bytesToHex(sig);
}

export async function verifyHex(
  publicKeyHex: string,
  signatureHex: string,
  messageHex: string,
): Promise<boolean> {
  try {
    return await ed.verifyAsync(
      hexToBytes(signatureHex),
      hexToBytes(messageHex),
      hexToBytes(publicKeyHex),
    );
  } catch {
    return false;
  }
}

// ----------------------------------------------------------------------------
// Chain hash.
//
// hash_n = sha256( sequence_n || ":" || canonical(subject_n) || ":" || previous_hash_n )
//
// The colons are inert separators that prevent ambiguity between a long
// sequence digit run colliding with the next field.
// ----------------------------------------------------------------------------
export function chainHash(input: {
  sequenceNumber: number;
  type: string;
  actorOrgId: string | null;
  subject: unknown;
  previousHash: string;
}): string {
  const payload = canonicalize({
    sequenceNumber: input.sequenceNumber,
    type: input.type,
    actorOrgId: input.actorOrgId,
    subject: input.subject,
  });
  const material = `${input.sequenceNumber}:${payload}:${input.previousHash}`;
  return sha256Hex(material);
}
