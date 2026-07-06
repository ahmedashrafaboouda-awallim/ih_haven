import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  backfillAppliedAtFromBootHistory,
  getMigrationHistory,
  pool,
} from "@workspace/db";

// ---------------------------------------------------------------------------
// Verifies the one-shot backfill that infers `applied_at` for older ledger
// rows from drizzle.__rahma_migration_boots:
//   - Each NULL row picks up the started_at of the boot whose window
//     covers its id (the boot with the largest max_id_before still less
//     than the row's id).
//   - The chosen rows are flagged `applied_at_source = 'approximate'`
//     so the diagnostics UI can warn admins they're inferred.
//   - Rows that already have `applied_at` are never touched (idempotent).
//   - Rows that fall outside every recorded boot window stay NULL.
//   - The flag round-trips through getMigrationHistory() as
//     `appliedAtSource: 'exact' | 'approximate' | null`.
// ---------------------------------------------------------------------------

const seededLedgerIds: number[] = [];
const seededBootIds: number[] = [];

async function ensureTables(): Promise<void> {
  const c = await pool.connect();
  try {
    await c.query(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
    await c.query(
      `CREATE TABLE IF NOT EXISTS "drizzle"."__rahma_migration_boots" (
        id SERIAL PRIMARY KEY,
        started_at timestamptz NOT NULL DEFAULT now(),
        max_migration_id_before integer NOT NULL DEFAULT 0
      )`,
    );
    await c.query(
      `CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint
      )`,
    );
    await c.query(
      `ALTER TABLE "drizzle"."__drizzle_migrations"
         ADD COLUMN IF NOT EXISTS applied_at timestamptz`,
    );
    await c.query(
      `ALTER TABLE "drizzle"."__drizzle_migrations"
         ADD COLUMN IF NOT EXISTS applied_at_source text`,
    );
  } finally {
    c.release();
  }
}

beforeAll(async () => {
  await ensureTables();
});

afterEach(async () => {
  if (seededLedgerIds.length > 0) {
    await pool.query(
      `DELETE FROM "drizzle"."__drizzle_migrations" WHERE id = ANY($1::int[])`,
      [seededLedgerIds],
    );
    seededLedgerIds.length = 0;
  }
  if (seededBootIds.length > 0) {
    await pool.query(
      `DELETE FROM "drizzle"."__rahma_migration_boots" WHERE id = ANY($1::int[])`,
      [seededBootIds],
    );
    seededBootIds.length = 0;
  }
});

async function seedBoot(opts: {
  startedAtIso: string;
  maxBefore: number;
}): Promise<number> {
  const res = await pool.query<{ id: number }>(
    `INSERT INTO "drizzle"."__rahma_migration_boots"
       (started_at, max_migration_id_before)
     VALUES ($1::timestamptz, $2) RETURNING id`,
    [opts.startedAtIso, opts.maxBefore],
  );
  const id = res.rows[0]!.id;
  seededBootIds.push(id);
  return id;
}

async function seedLedgerRow(opts: {
  hash: string;
  appliedAt?: string | null;
  appliedAtSource?: "exact" | "approximate" | null;
}): Promise<number> {
  const res = await pool.query<{ id: number }>(
    `INSERT INTO "drizzle"."__drizzle_migrations"
       (hash, created_at, applied_at, applied_at_source)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      opts.hash,
      Date.now(),
      opts.appliedAt ?? null,
      opts.appliedAtSource ?? null,
    ],
  );
  const id = res.rows[0]!.id;
  seededLedgerIds.push(id);
  return id;
}

async function fetchLedgerRow(id: number): Promise<{
  applied_at: Date | null;
  applied_at_source: string | null;
}> {
  const res = await pool.query<{
    applied_at: Date | null;
    applied_at_source: string | null;
  }>(
    `SELECT applied_at, applied_at_source FROM "drizzle"."__drizzle_migrations"
     WHERE id = $1`,
    [id],
  );
  return res.rows[0]!;
}

describe("backfillAppliedAtFromBootHistory", () => {
  it("stamps approximate applied_at from the surrounding boot window", async () => {
    // Two boots that observed the ledger growing over time.
    //   boot A @ 2024-01-01 saw max_id_before = 0 (ledger empty at boot)
    //   boot B @ 2024-02-01 saw max_id_before = m1 (m1 already applied)
    // Then we seed two NULL ledger rows m1 and m2.
    // Expected after backfill:
    //   m1 -> boot A's started_at (m1 was applied during A's window)
    //   m2 -> boot B's started_at (m2 was applied during B's window)
    const bootAStartedAt = "2024-01-01T00:00:00.000Z";
    const bootBStartedAt = "2024-02-01T00:00:00.000Z";

    // Insert ledger rows FIRST so we know their ids, then insert boots
    // referencing those ids.
    const m1Id = await seedLedgerRow({
      hash: "h1-backfill-window",
      appliedAt: null,
    });
    const m2Id = await seedLedgerRow({
      hash: "h2-backfill-window",
      appliedAt: null,
    });

    await seedBoot({ startedAtIso: bootAStartedAt, maxBefore: m1Id - 1 });
    await seedBoot({ startedAtIso: bootBStartedAt, maxBefore: m1Id });

    const updated = await backfillAppliedAtFromBootHistory(pool);
    expect(updated).toBeGreaterThanOrEqual(2);

    const m1After = await fetchLedgerRow(m1Id);
    expect(m1After.applied_at?.toISOString()).toBe(bootAStartedAt);
    expect(m1After.applied_at_source).toBe("approximate");

    const m2After = await fetchLedgerRow(m2Id);
    expect(m2After.applied_at?.toISOString()).toBe(bootBStartedAt);
    expect(m2After.applied_at_source).toBe("approximate");
  });

  it("picks the latest boot when several share the same max_migration_id_before", async () => {
    // It's common for multiple deploys to go out without applying any new
    // migrations — every such boot records the same max_migration_id_before.
    // For a row that was applied during the *next* growth window, the
    // tightest lower bound is the latest boot in that equal-max run, not
    // the earliest. Picking the earliest would shift the inferred
    // applied_at many deploy windows into the past, breaking the
    // "off by up to one deploy window" contract the diagnostics UI
    // advertises. This test locks in the tie-break.
    //
    // Setup:
    //   * 3 consecutive boots all with max_id_before = m.id - 1
    //     (no growth across that span — same max for each)
    //   * the row m has applied_at = NULL
    // Expected: backfill stamps m.applied_at to the LATEST of the three
    // boots' started_at, not the earliest or middle.
    const earlyBootStart = "2024-05-01T00:00:00.000Z";
    const middleBootStart = "2024-05-15T00:00:00.000Z";
    const latestBootStart = "2024-05-30T00:00:00.000Z";

    const m = await seedLedgerRow({
      hash: "h-tiebreak-same-max",
      appliedAt: null,
    });
    // Insert in non-monotonic time order so the test doesn't accidentally
    // pass just because rows were already in id order.
    await seedBoot({ startedAtIso: middleBootStart, maxBefore: m - 1 });
    await seedBoot({ startedAtIso: earlyBootStart, maxBefore: m - 1 });
    await seedBoot({ startedAtIso: latestBootStart, maxBefore: m - 1 });

    await backfillAppliedAtFromBootHistory(pool);

    // Look up which of our seeded boot rows is actually the largest by
    // id (the tie-break key); that's the one whose started_at the
    // backfill should have chosen. Boot ids are auto-incremented in
    // insertion order, so the third insert above is the largest id.
    const latestBootId = seededBootIds[seededBootIds.length - 1]!;
    const latestBootRow = await pool.query<{ started_at: Date }>(
      `SELECT started_at FROM "drizzle"."__rahma_migration_boots" WHERE id = $1`,
      [latestBootId],
    );
    const expectedStart = latestBootRow.rows[0]!.started_at.toISOString();

    const after = await fetchLedgerRow(m);
    expect(after.applied_at_source).toBe("approximate");
    expect(after.applied_at?.toISOString()).toBe(expectedStart);
    // And explicitly NOT the earlier candidates — guards against a future
    // tie-break regression where ASC ordering creeps back in.
    expect(after.applied_at?.toISOString()).not.toBe(earlyBootStart);
    expect(after.applied_at?.toISOString()).not.toBe(middleBootStart);
  });

  it("never overwrites rows that already have an applied_at value", async () => {
    // An exact row + an approximate row + a null row. After backfill, only
    // the null row should change; the other two must keep their existing
    // value AND existing source so a stray re-run can't downgrade an
    // exact stamp to an approximate one.
    const exactStamp = "2024-03-15T12:00:00.000Z";
    const approxStamp = "2024-04-20T08:30:00.000Z";

    const exactId = await seedLedgerRow({
      hash: "h-exact",
      appliedAt: exactStamp,
      appliedAtSource: "exact",
    });
    const approxId = await seedLedgerRow({
      hash: "h-approx",
      appliedAt: approxStamp,
      appliedAtSource: "approximate",
    });
    const nullId = await seedLedgerRow({
      hash: "h-null",
      appliedAt: null,
    });

    // Boot whose window covers all three ids.
    const bootStart = "2024-06-01T00:00:00.000Z";
    await seedBoot({ startedAtIso: bootStart, maxBefore: exactId - 1 });

    const updated = await backfillAppliedAtFromBootHistory(pool);
    // Only the null row should have been touched.
    expect(updated).toBe(1);

    const exactAfter = await fetchLedgerRow(exactId);
    expect(exactAfter.applied_at?.toISOString()).toBe(exactStamp);
    expect(exactAfter.applied_at_source).toBe("exact");

    const approxAfter = await fetchLedgerRow(approxId);
    expect(approxAfter.applied_at?.toISOString()).toBe(approxStamp);
    expect(approxAfter.applied_at_source).toBe("approximate");

    const nullAfter = await fetchLedgerRow(nullId);
    expect(nullAfter.applied_at?.toISOString()).toBe(bootStart);
    expect(nullAfter.applied_at_source).toBe("approximate");
  });

  it("is idempotent when called repeatedly", async () => {
    // First call backfills; subsequent calls must report 0 updates and
    // leave the row unchanged. Guards against a future regression where
    // re-runs might re-stamp rows with a different (later) boot window.
    const id = await seedLedgerRow({
      hash: "h-idempotent",
      appliedAt: null,
    });
    await seedBoot({
      startedAtIso: "2024-07-01T00:00:00.000Z",
      maxBefore: id - 1,
    });

    const first = await backfillAppliedAtFromBootHistory(pool);
    expect(first).toBeGreaterThanOrEqual(1);
    const afterFirst = await fetchLedgerRow(id);

    const second = await backfillAppliedAtFromBootHistory(pool);
    expect(second).toBe(0);
    const afterSecond = await fetchLedgerRow(id);

    expect(afterSecond.applied_at?.toISOString()).toBe(
      afterFirst.applied_at?.toISOString(),
    );
    expect(afterSecond.applied_at_source).toBe("approximate");
  });

  it("leaves rows outside every boot window untouched", async () => {
    // Rows whose id is <= every recorded boot's max_id_before predate the
    // boot tracker entirely — no boot tells us when they were applied, so
    // the backfill must leave them NULL rather than picking an arbitrary
    // stamp. We isolate this property by snapshotting & temporarily
    // removing every existing boot, since other tests in the suite leave
    // synthetic boots (with max_before = 0) that would otherwise match
    // any seeded row's id.
    const existing = await pool.query<{
      id: number;
      started_at: Date;
      max_migration_id_before: number;
    }>(
      `SELECT id, started_at, max_migration_id_before
       FROM "drizzle"."__rahma_migration_boots"`,
    );
    await pool.query(`DELETE FROM "drizzle"."__rahma_migration_boots"`);
    try {
      const preHistoryId = await seedLedgerRow({
        hash: "h-pre-history",
        appliedAt: null,
      });
      // Boot whose max_id_before == preHistoryId means the row was already
      // in the ledger when this boot started, so the boot tells us nothing
      // about when it was applied. With this as the only boot, the
      // backfill has no window that covers the row.
      await seedBoot({
        startedAtIso: "2024-08-01T00:00:00.000Z",
        maxBefore: preHistoryId,
      });

      const updated = await backfillAppliedAtFromBootHistory(pool);
      expect(updated).toBe(0);

      const after = await fetchLedgerRow(preHistoryId);
      expect(after.applied_at).toBeNull();
      expect(after.applied_at_source).toBeNull();
    } finally {
      // Restore the previously-existing boots so concurrent / later tests
      // in the same file (and any other test files sharing this DB) see
      // their original setup. We re-insert with explicit ids so foreign
      // keys from __rahma_migration_failures (ON DELETE CASCADE) keep
      // pointing at the right rows.
      for (const row of existing.rows) {
        await pool.query(
          `INSERT INTO "drizzle"."__rahma_migration_boots"
             (id, started_at, max_migration_id_before)
           VALUES ($1, $2, $3)`,
          [row.id, row.started_at, row.max_migration_id_before],
        );
      }
      // Bump the SERIAL sequence past the largest restored id so future
      // INSERTs don't collide with restored rows.
      await pool.query(
        `SELECT setval(
           pg_get_serial_sequence('drizzle.__rahma_migration_boots', 'id'),
           GREATEST(COALESCE((SELECT MAX(id) FROM "drizzle"."__rahma_migration_boots"), 0), 1),
           true
         )`,
      );
    }
  });

  it("surfaces appliedAtSource through getMigrationHistory()", async () => {
    // Round-trip the source flag through the public read API so the
    // diagnostics page (which consumes that shape) can rely on it. We
    // only assert on the rows we just seeded — other tests in the suite
    // may have left rows in the ledger.
    const exactStamp = "2024-09-10T10:00:00.000Z";
    const exactId = await seedLedgerRow({
      hash: "h-history-exact",
      appliedAt: exactStamp,
      appliedAtSource: "exact",
    });
    const approxId = await seedLedgerRow({
      hash: "h-history-approx",
      appliedAt: null,
    });
    await seedBoot({
      startedAtIso: "2024-09-20T10:00:00.000Z",
      maxBefore: approxId - 1,
    });

    await backfillAppliedAtFromBootHistory(pool);

    const history = await getMigrationHistory(pool);
    const exactRow = history.migrations.find((m) => m.id === exactId);
    const approxRow = history.migrations.find((m) => m.id === approxId);
    expect(exactRow?.appliedAtSource).toBe("exact");
    expect(approxRow?.appliedAtSource).toBe("approximate");
    // appliedAt should be a parseable ISO string in both cases.
    expect(typeof exactRow?.appliedAt).toBe("string");
    expect(typeof approxRow?.appliedAt).toBe("string");
  });
});
