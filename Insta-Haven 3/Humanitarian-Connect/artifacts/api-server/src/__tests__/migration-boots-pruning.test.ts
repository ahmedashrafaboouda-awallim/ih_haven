import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool, pruneBootHistory } from "@workspace/db";

// ---------------------------------------------------------------------------
// Verifies that drizzle.__rahma_migration_boots is pruned to a configurable
// retention window so it can't grow unbounded across months of frequent
// deploys. We seed a known set of synthetic boot rows, run the pruning
// helper with a small retention, and assert only the most recent rows
// survive. The seeded rows are cleaned up afterwards regardless of outcome.
// ---------------------------------------------------------------------------

const SEEDED = 25;
const RETAIN = 5;
const seededIds: number[] = [];

beforeAll(async () => {
  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
    await client.query(
      `CREATE TABLE IF NOT EXISTS "drizzle"."__rahma_migration_boots" (
        id SERIAL PRIMARY KEY,
        started_at timestamptz NOT NULL DEFAULT now(),
        max_migration_id_before integer NOT NULL DEFAULT 0
      )`,
    );
    for (let i = 0; i < SEEDED; i++) {
      const res = await client.query<{ id: number }>(
        `INSERT INTO "drizzle"."__rahma_migration_boots" (max_migration_id_before)
         VALUES (0) RETURNING id`,
      );
      const id = res.rows[0]?.id;
      if (id != null) seededIds.push(id);
    }
  } finally {
    client.release();
  }
});

afterAll(async () => {
  if (seededIds.length === 0) return;
  const client = await pool.connect();
  try {
    await client.query(
      `DELETE FROM "drizzle"."__rahma_migration_boots" WHERE id = ANY($1::int[])`,
      [seededIds],
    );
  } finally {
    client.release();
  }
});

describe("pruneBootHistory", () => {
  it("retains only the most recent N boot rows", async () => {
    const survivorsBefore = await pool.query<{ id: number }>(
      `SELECT id FROM "drizzle"."__rahma_migration_boots" ORDER BY id DESC LIMIT $1`,
      [RETAIN],
    );
    const expectedSurvivors = new Set(survivorsBefore.rows.map((r) => r.id));

    await pruneBootHistory(pool, RETAIN);

    const after = await pool.query<{ id: number }>(
      `SELECT id FROM "drizzle"."__rahma_migration_boots" ORDER BY id DESC`,
    );
    expect(after.rows.length).toBe(RETAIN);
    for (const row of after.rows) {
      expect(expectedSurvivors.has(row.id)).toBe(true);
    }

    // The earliest seeded rows should have been deleted.
    const earliest = seededIds.slice(0, SEEDED - RETAIN);
    const stillThere = await pool.query<{ id: number }>(
      `SELECT id FROM "drizzle"."__rahma_migration_boots" WHERE id = ANY($1::int[])`,
      [earliest],
    );
    expect(stillThere.rows.length).toBe(0);

    // Track which seeded ids are gone so afterAll only cleans survivors.
    for (let i = seededIds.length - 1; i >= 0; i--) {
      const id = seededIds[i];
      if (id != null && !expectedSurvivors.has(id)) {
        seededIds.splice(i, 1);
      }
    }
  });

  it("is a no-op when retain is 0", async () => {
    const before = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "drizzle"."__rahma_migration_boots"`,
    );
    const deleted = await pruneBootHistory(pool, 0);
    expect(deleted).toBe(0);
    const after = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "drizzle"."__rahma_migration_boots"`,
    );
    expect(after.rows[0]?.count).toBe(before.rows[0]?.count);
  });
});
