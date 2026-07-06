import { randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { db, civilRegistryNoncesTable } from "@workspace/db";

/**
 * Challenge-nonce lifecycle for sovereign-identity signed writes.
 *
 * Flow: client POSTs /api/civil-registry/challenge { did } -> { nonce } (this
 * module's issueNonce). The client then signs the canonical payload
 * `${action}:${did}:${nonce}` with its Ed25519 key and submits it with the
 * write. The server atomically consumes the nonce (single-use, DID-bound, TTL)
 * and verifies the signature (see did-verify.ts). Using a fixed action string
 * per endpoint avoids any JSON-canonicalization mismatch between client/server.
 */

const NONCE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export type ChallengeAction =
  | "recover"
  | "biometrics"
  | "services"
  | "profile"
  | "file_access"
  // Impact-Loop Phase 3b — OPTIONAL sovereign anchoring of an aid request.
  // "case_submit" proves DID control at public-submit time so an unverified DID
  // is never stored. "case_manage" gates the owner-only "my cases" list and the
  // grant/withdraw referral-consent writes (POST /api/cases/mine, /consent).
  | "case_submit"
  | "case_manage";

/** The exact string the client signs and the server reconstructs. */
export function canonicalPayload(
  action: ChallengeAction,
  did: string,
  nonce: string,
): string {
  return `${action}:${did}:${nonce}`;
}

/** Issue a fresh single-use nonce bound to `did`. */
export async function issueNonce(
  did: string,
  nowMs: number,
): Promise<{ nonce: string; expiresAt: Date }> {
  const nonce = randomBytes(32).toString("hex");
  const expiresAt = new Date(nowMs + NONCE_TTL_MS);
  await db.insert(civilRegistryNoncesTable).values({ nonce, did, expiresAt });
  return { nonce, expiresAt };
}

/**
 * Atomically consume a nonce: succeeds only if it exists, is bound to `did`,
 * is unexpired, and has not been consumed yet. The single UPDATE makes
 * double-spend impossible even under concurrent requests.
 */
export async function consumeNonce(
  did: string,
  nonce: string,
  nowMs: number,
): Promise<boolean> {
  if (!nonce || !did) return false;
  const consumedRows = await db
    .update(civilRegistryNoncesTable)
    .set({ consumed: true })
    .where(
      and(
        eq(civilRegistryNoncesTable.nonce, nonce),
        eq(civilRegistryNoncesTable.did, did),
        eq(civilRegistryNoncesTable.consumed, false),
        gt(civilRegistryNoncesTable.expiresAt, new Date(nowMs)),
      ),
    )
    .returning({ nonce: civilRegistryNoncesTable.nonce });
  return consumedRows.length > 0;
}

/** Best-effort cleanup of expired nonces (call opportunistically). */
export async function purgeExpiredNonces(nowMs: number): Promise<void> {
  await db
    .delete(civilRegistryNoncesTable)
    .where(lt(civilRegistryNoncesTable.expiresAt, new Date(nowMs)));
}
