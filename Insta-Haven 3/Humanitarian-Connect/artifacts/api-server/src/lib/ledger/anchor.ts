import { db, ledgerEventsTable, merkleAnchorsTable } from "@workspace/db";
import { and, asc, gte, lt, sql } from "drizzle-orm";
import { generateId } from "../id.js";
import { logger } from "../logger.js";
import { signHex } from "./crypto.js";
import { getActivePlatformKey } from "./keys.js";
import { buildMerkleRoot } from "./merkle.js";

// Build (or skip if exists) the Merkle anchor for a single UTC date.
export async function anchorDate(dateIso: string): Promise<{ created: boolean; rootHash: string | null }> {
  const existing = await db.execute<{ root_hash: string }>(
    sql`SELECT root_hash FROM merkle_anchors WHERE anchor_date = ${dateIso}::date LIMIT 1`,
  );
  if (existing.rows[0]) {
    return { created: false, rootHash: existing.rows[0].root_hash };
  }

  const start = new Date(`${dateIso}T00:00:00.000Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60_000);

  const events = await db
    .select({
      hash: ledgerEventsTable.hash,
      sequenceNumber: ledgerEventsTable.sequenceNumber,
    })
    .from(ledgerEventsTable)
    .where(
      and(
        gte(ledgerEventsTable.createdAt, start),
        lt(ledgerEventsTable.createdAt, end),
      ),
    )
    .orderBy(asc(ledgerEventsTable.sequenceNumber));

  if (events.length === 0) {
    return { created: false, rootHash: null };
  }

  const leaves = events.map((e) => e.hash);
  const rootHash = buildMerkleRoot(leaves);
  const key = await getActivePlatformKey();
  const signature = await signHex(key.privateKeyHex, rootHash);

  // Conflict-tolerant: a concurrent admin build (or the boot/scheduler pass)
  // may have sealed this same UTC date between our SELECT above and this
  // INSERT. The uniq_merkle_anchors_date index makes the second writer's INSERT
  // a no-op rather than a unique-violation throw; we then re-read and return the
  // winner's anchor so callers see a stable result regardless of who raced.
  const inserted = await db
    .insert(merkleAnchorsTable)
    .values({
      id: generateId(),
      anchorDate: dateIso,
      rootHash,
      eventCount: events.length,
      firstSequence: events[0]!.sequenceNumber,
      lastSequence: events[events.length - 1]!.sequenceNumber,
      signature,
      signingKeyId: key.id,
    })
    .onConflictDoNothing({ target: merkleAnchorsTable.anchorDate })
    .returning({ rootHash: merkleAnchorsTable.rootHash });

  if (inserted.length === 0) {
    // Lost the race: another writer already anchored this date. Re-SELECT the
    // existing anchor and report it as not freshly created by us.
    const winner = await db.execute<{ root_hash: string }>(
      sql`SELECT root_hash FROM merkle_anchors WHERE anchor_date = ${dateIso}::date LIMIT 1`,
    );
    return { created: false, rootHash: winner.rows[0]?.root_hash ?? null };
  }

  logger.info(
    { dateIso, rootHash, eventCount: events.length },
    "Sealed daily Merkle anchor",
  );
  return { created: true, rootHash };
}

// Anchor *yesterday* (UTC). Called from the daily scheduler.
export async function anchorYesterday(): Promise<void> {
  const now = new Date();
  const yesterday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const iso = yesterday.toISOString().slice(0, 10);
  try {
    await anchorDate(iso);
  } catch (err) {
    logger.error({ err, iso }, "anchorYesterday failed");
  }
}

// Daily scheduler. Runs once at boot to fill any gap (e.g. server was
// down at 00:05 UTC) then every 24h. The unique constraint on anchor_date
// makes re-runs idempotent.
let anchorInterval: ReturnType<typeof setInterval> | null = null;

export function startMerkleAnchorScheduler(): void {
  // Idempotent: a second call must not stack a second interval (which would
  // double every anchor pass).
  if (anchorInterval) return;
  // Initial pass at boot.
  anchorYesterday().catch((err) => logger.error({ err }, "Initial anchor pass failed"));
  anchorInterval = setInterval(() => {
    anchorYesterday().catch((err) => logger.error({ err }, "Scheduled anchor pass failed"));
  }, 24 * 60 * 60_000);
  // Don't keep the event loop alive solely for this timer.
  anchorInterval.unref();
  logger.info("Merkle anchor scheduler started (24h interval)");
}

export function stopMerkleAnchorScheduler(): void {
  if (anchorInterval) {
    clearInterval(anchorInterval);
    anchorInterval = null;
  }
}
