import { db, ledgerEventsTable, type LedgerEventType } from "@workspace/db";
import { sql, desc } from "drizzle-orm";
import { generateId } from "../id.js";
import { logger } from "../logger.js";
import { publishEvent } from "../events.js";
import { chainHash, GENESIS_HASH, signHex } from "./crypto.js";
import { getActivePlatformKey } from "./keys.js";

export interface EmitInput {
  type: LedgerEventType;
  actorOrgId?: string | null;
  actorOrgSlug?: string | null;
  // Public-safe payload. Caller is responsible for stripping PII —
  // beneficiary names, exact phone numbers, raw addresses. The whole point
  // of the public ledger is that this jsonb is meant to be read by anyone.
  subject: Record<string, unknown>;
}

export interface EmittedEvent {
  id: string;
  sequenceNumber: number;
  type: string;
  actorOrgId: string | null;
  actorOrgSlug: string | null;
  subject: Record<string, unknown>;
  previousHash: string;
  hash: string;
  signature: string;
  signingKeyId: string;
  createdAt: string;
}

// Single advisory lock key used to serialize emit() calls. The lock is
// taken inside the transaction (pg_advisory_xact_lock) so it's released
// automatically on COMMIT/ROLLBACK and survives crashes.
//
// Why a lock at all? bigserial guarantees a unique sequence number, but
// the chain hash must reference the previous row's hash. Two concurrent
// emits could both read the same "latest hash", chain off it, and produce
// two events with different sequence numbers but the same previousHash —
// breaking the linear chain. The lock ensures emits are linearizable.
const EMIT_ADVISORY_LOCK_KEY = 0x4c44_4752n; // "LDGR" in ASCII

export async function emit(input: EmitInput): Promise<EmittedEvent> {
  const key = await getActivePlatformKey();
  const id = generateId();

  // We do everything inside a single transaction so the advisory lock
  // covers the entire read-then-write window.
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${EMIT_ADVISORY_LOCK_KEY}::bigint)`);

    // 1. Reserve the next sequence number atomically.
    const seqResult = await tx.execute<{ next: string }>(
      sql`SELECT nextval('ledger_events_sequence_number_seq') AS next`,
    );
    const sequenceNumber = Number(seqResult.rows[0]?.next ?? 0);
    if (!Number.isFinite(sequenceNumber) || sequenceNumber <= 0) {
      throw new Error("Failed to allocate ledger sequence number");
    }

    // 2. Read the previous head — the row with the largest sequence we
    //    just allocated above. We're inside the advisory lock so no other
    //    emit can have inserted between our nextval() and this select.
    const prevRows = await tx
      .select({ hash: ledgerEventsTable.hash })
      .from(ledgerEventsTable)
      .orderBy(desc(ledgerEventsTable.sequenceNumber))
      .limit(1);
    const previousHash = prevRows[0]?.hash ?? GENESIS_HASH;

    // 3. Compute the chain hash + sign it.
    const hash = chainHash({
      sequenceNumber,
      type: input.type,
      actorOrgId: input.actorOrgId ?? null,
      subject: input.subject,
      previousHash,
    });
    const signature = await signHex(key.privateKeyHex, hash);

    // 4. Insert the row. We pass the explicit sequence number so the
    //    previously-allocated value is consumed (rather than the default
    //    bigserial calling nextval again).
    await tx.insert(ledgerEventsTable).values({
      id,
      sequenceNumber,
      type: input.type,
      actorOrgId: input.actorOrgId ?? null,
      actorOrgSlug: input.actorOrgSlug ?? null,
      subject: input.subject,
      previousHash,
      hash,
      signature,
      signingKeyId: key.id,
    });

    const emitted: EmittedEvent = {
      id,
      sequenceNumber,
      type: input.type,
      actorOrgId: input.actorOrgId ?? null,
      actorOrgSlug: input.actorOrgSlug ?? null,
      subject: input.subject,
      previousHash,
      hash,
      signature,
      signingKeyId: key.id,
      createdAt: new Date().toISOString(),
    };

    // 5. Broadcast on the in-process bus. Topic = ledger.<type> so the
    //    /api/events/stream public SSE endpoint forwards it (we add
    //    "ledger." to the public-topic whitelist) and the dedicated
    //    /api/ledger/stream endpoint can filter on the prefix.
    publishEvent(`ledger.${input.type}`, emitted as unknown as Record<string, unknown>);

    return emitted;
  });

  if (result.type === "aid_distribution" && result.actorOrgId) {
    import("../webhooks.js")
      .then((m) => {
        m.triggerWebhook(result.actorOrgId!, "distribution.logged", {
          eventId: result.id,
          sequenceNumber: result.sequenceNumber,
          subject: result.subject,
          hash: result.hash,
          createdAt: result.createdAt,
        });
      })
      .catch((err) => {
        logger.error({ err, orgId: result.actorOrgId }, "Failed to trigger distribution.logged webhook");
      });
  }

  return result;
}

// Convenience: server-side hash recomputation for /api/ledger/:id/verify.
// Returns the recomputed hash so the caller can compare it against the
// stored hash. If they differ, the row was tampered with at the DB layer
// (which would also have required disabling the append-only trigger).
export function recomputeHash(row: {
  sequenceNumber: number;
  type: string;
  actorOrgId: string | null;
  subject: unknown;
  previousHash: string;
}): string {
  return chainHash(row);
}

// Fire-and-forget wrapper for hot paths that shouldn't fail if the ledger
// is momentarily unavailable. Errors are logged but not thrown.
export function emitSafe(input: EmitInput): void {
  emit(input).catch((err) => {
    logger.error({ err, type: input.type }, "Ledger emit failed (non-fatal)");
  });
}
