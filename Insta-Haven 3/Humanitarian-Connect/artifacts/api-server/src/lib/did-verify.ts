import { createHash } from "node:crypto";
import * as ed from "@noble/ed25519";
import { eq } from "drizzle-orm";
import { db, civilRegistryTable } from "@workspace/db";
import "./ed25519.js"; // wires synchronous sha512 onto @noble/ed25519
import { logger } from "./logger.js";

/**
 * Shared Ed25519 verifier for sovereign-identity (Howeity) signatures.
 *
 * This replaces three copy-pasted, SUBTLY BROKEN verifiers (formerly in
 * rebuild.ts and dawri.ts). The client signs the SHA-256 *digest* of the
 * payload (rahma-care `signWithMnemonic`: subtle.digest("SHA-256", utf8) then
 * ed.sign). The old server verifiers verified the RAW payload bytes, so every
 * legitimate signature failed verification — harmless only because both call
 * sites treated the result as an advisory flag and never blocked. The moment a
 * signature gates a write (civil-registry redesign), the server MUST hash the
 * payload the same way the client does, or every real write is rejected.
 *
 * Key model (kept compatible with the existing client + seed):
 *   privateKey      = SHA-256(mnemonic)            (32 bytes)
 *   publicKey       = ed25519.getPublicKey(priv)   (32 bytes)
 *   publicKeyMultibase = "z" + hex(publicKey)      (NON-standard "z"+hex)
 *   signature       = ed25519.sign(SHA-256(payload), priv), hex-encoded
 */

/** Decode the "z"+hex publicKeyMultibase used across the app into raw bytes. */
export function decodePublicKeyMultibase(publicKeyMultibase: string): Uint8Array {
  const hex = publicKeyMultibase.startsWith("z")
    ? publicKeyMultibase.slice(1)
    : publicKeyMultibase;
  return new Uint8Array(Buffer.from(hex, "hex"));
}

/**
 * Verify a signature against an EXPLICIT public key (used at register time,
 * before any row exists — proof of possession of the key being registered).
 * Hashes the payload with SHA-256 first, matching the client.
 */
export async function verifySignatureWithPublicKey(
  publicKeyMultibase: string,
  signatureHex: string,
  payload: string,
): Promise<boolean> {
  try {
    if (!publicKeyMultibase || !signatureHex) return false;
    const pubKeyBytes = decodePublicKeyMultibase(publicKeyMultibase);
    const sigBytes = new Uint8Array(Buffer.from(signatureHex, "hex"));
    const msgHash = new Uint8Array(
      createHash("sha256").update(payload, "utf8").digest(),
    );
    return await ed.verifyAsync(sigBytes, msgHash, pubKeyBytes);
  } catch (err) {
    logger.error({ err }, "[did-verify] signature verification error");
    return false;
  }
}

/**
 * Resolve a citizen's stored public key by DID (directly from the DB — no
 * self-HTTP round-trip) and verify the signature over `payload`. Returns false
 * if the DID is unknown or the signature does not check out.
 */
export async function verifyDidSignature(
  did: string,
  signatureHex: string,
  payload: string,
): Promise<boolean> {
  try {
    if (!did) return false;
    const [record] = await db
      .select({ pk: civilRegistryTable.publicKeyMultibase })
      .from(civilRegistryTable)
      .where(eq(civilRegistryTable.did, did))
      .limit(1);
    if (!record?.pk) return false;
    return await verifySignatureWithPublicKey(record.pk, signatureHex, payload);
  } catch (err) {
    logger.error({ err }, "[did-verify] error resolving DID for verification");
    return false;
  }
}
