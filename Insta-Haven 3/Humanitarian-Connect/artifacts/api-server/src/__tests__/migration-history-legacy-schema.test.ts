import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getMigrationHistory, pool } from "@workspace/db";

// ---------------------------------------------------------------------------
// Locks in the schema-drift fallback in getMigrationHistory(): a database
// that hasn't yet had the migrator run after the per-statement / resolution
// columns shipped is missing those columns. The query helper is supposed to
// detect each missing column independently and degrade to NULL placeholders
// so the diagnostics page still loads. Without this test, a future tweak to
// the column-detection block could silently bring back the "column does not
// exist" 500s that admins saw on the legacy databases this fallback was
// written for.
// ---------------------------------------------------------------------------

// Columns the diagnostics-tooling has accreted onto __rahma_migration_failures
// over time. getMigrationHistory must tolerate any subset of these being
// absent (older databases).
const FAILURE_NEW_COLUMNS = [
  "statement_index",
  "statement_count",
  "statement_snippet",
  "statement_text",
  "error_position",
  "resolved_at",
  "resolved_by_user_id",
  "resolution_history",
] as const;

// Column on __rahma_migration_boots that older databases may also lack.
const BOOTS_NEW_COLUMNS = ["finished_at"] as const;

const seededBootIds: number[] = [];

async function ensureBaseTables(): Promise<void> {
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
      `CREATE TABLE IF NOT EXISTS "drizzle"."__rahma_migration_failures" (
        id SERIAL PRIMARY KEY,
        boot_id integer NOT NULL REFERENCES "drizzle"."__rahma_migration_boots"(id) ON DELETE CASCADE,
        tag text NOT NULL,
        error_message text NOT NULL,
        failed_at timestamptz NOT NULL DEFAULT now()
      )`,
    );
  } finally {
    c.release();
  }
}

async function dropNewColumns(): Promise<void> {
  const c = await pool.connect();
  try {
    for (const col of FAILURE_NEW_COLUMNS) {
      await c.query(
        `ALTER TABLE "drizzle"."__rahma_migration_failures" DROP COLUMN IF EXISTS ${col}`,
      );
    }
    for (const col of BOOTS_NEW_COLUMNS) {
      await c.query(
        `ALTER TABLE "drizzle"."__rahma_migration_boots" DROP COLUMN IF EXISTS ${col}`,
      );
    }
  } finally {
    c.release();
  }
}

async function restoreNewColumns(): Promise<void> {
  // Re-add every newer column with the same definition the migrator uses
  // in ensureFailuresTable(), so subsequent tests in the same run see the
  // schema they expect. Existing rows get NULL/defaults.
  const c = await pool.connect();
  try {
    await c.query(
      `ALTER TABLE "drizzle"."__rahma_migration_failures"
         ADD COLUMN IF NOT EXISTS statement_index integer,
         ADD COLUMN IF NOT EXISTS statement_count integer,
         ADD COLUMN IF NOT EXISTS statement_snippet text,
         ADD COLUMN IF NOT EXISTS statement_text text,
         ADD COLUMN IF NOT EXISTS error_position integer,
         ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
         ADD COLUMN IF NOT EXISTS resolved_by_user_id varchar(36),
         ADD COLUMN IF NOT EXISTS resolution_history jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );
    await c.query(
      `ALTER TABLE "drizzle"."__rahma_migration_boots"
         ADD COLUMN IF NOT EXISTS finished_at timestamptz`,
    );
  } finally {
    c.release();
  }
}

describe("getMigrationHistory legacy-schema fallback", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL must be set for this test");
    }
    await ensureBaseTables();
  });

  afterAll(async () => {
    // Always restore the schema, even if the test failed mid-way, so other
    // test files in the same run see the columns they expect.
    await restoreNewColumns();
    if (seededBootIds.length > 0) {
      const c = await pool.connect();
      try {
        await c.query(
          `DELETE FROM "drizzle"."__rahma_migration_boots" WHERE id = ANY($1::int[])`,
          [seededBootIds],
        );
      } finally {
        c.release();
      }
    }
  });

  it("returns failure rows with NULL placeholders when newer columns are absent", async () => {
    await dropNewColumns();
    try {
      // Seed one boot and one failure using only the legacy column set.
      const c = await pool.connect();
      let bootId: number;
      try {
        const ins = await c.query<{ id: number }>(
          `INSERT INTO "drizzle"."__rahma_migration_boots" (max_migration_id_before)
           VALUES (0) RETURNING id`,
        );
        bootId = ins.rows[0]!.id;
        seededBootIds.push(bootId);
        await c.query(
          `INSERT INTO "drizzle"."__rahma_migration_failures"
             (boot_id, tag, error_message)
           VALUES ($1, $2, $3)`,
          [bootId, "0000_legacy_failure", "legacy boom"],
        );
      } finally {
        c.release();
      }

      const history = await getMigrationHistory(pool);
      const boot = history.boots.find((b) => b.id === bootId);
      expect(boot).toBeDefined();
      // finished_at column is gone, so duration must degrade to null
      // rather than NaN or a 1970 date.
      expect(boot!.finishedAt).toBeNull();
      expect(boot!.durationMs).toBeNull();

      expect(boot!.failures.length).toBe(1);
      const failure = boot!.failures[0]!;
      expect(failure.tag).toBe("0000_legacy_failure");
      expect(failure.errorMessage).toBe("legacy boom");
      // Every newer column should be NULL/empty in the returned shape so
      // the diagnostics UI's existing "fall back gracefully" branches stay
      // exercised.
      expect(failure.statementIndex).toBeNull();
      expect(failure.statementCount).toBeNull();
      expect(failure.statementSnippet).toBeNull();
      expect(failure.statementText).toBeNull();
      expect(failure.errorPosition).toBeNull();
      expect(failure.resolvedAt).toBeNull();
      expect(failure.resolvedByUserId).toBeNull();
      expect(failure.resolvedByName).toBeNull();
      expect(failure.resolutionHistory).toEqual([]);
    } finally {
      await restoreNewColumns();
    }
  });

  it("tolerates a partially-drifted schema where only some new columns exist", async () => {
    // Drop everything, then add back just statement_index + statement_count
    // so we exercise the per-column detection in the SELECT builder.
    await dropNewColumns();
    const c = await pool.connect();
    try {
      await c.query(
        `ALTER TABLE "drizzle"."__rahma_migration_failures"
           ADD COLUMN statement_index integer,
           ADD COLUMN statement_count integer`,
      );
    } finally {
      c.release();
    }

    try {
      const c2 = await pool.connect();
      let bootId: number;
      try {
        const ins = await c2.query<{ id: number }>(
          `INSERT INTO "drizzle"."__rahma_migration_boots" (max_migration_id_before)
           VALUES (0) RETURNING id`,
        );
        bootId = ins.rows[0]!.id;
        seededBootIds.push(bootId);
        await c2.query(
          `INSERT INTO "drizzle"."__rahma_migration_failures"
             (boot_id, tag, error_message, statement_index, statement_count)
           VALUES ($1, $2, $3, $4, $5)`,
          [bootId, "0000_partial_drift", "drifted boom", 3, 5],
        );
      } finally {
        c2.release();
      }

      const history = await getMigrationHistory(pool);
      const boot = history.boots.find((b) => b.id === bootId);
      expect(boot).toBeDefined();
      expect(boot!.failures.length).toBe(1);
      const failure = boot!.failures[0]!;
      // Present columns surface their real values...
      expect(failure.statementIndex).toBe(3);
      expect(failure.statementCount).toBe(5);
      // ...while the still-absent newer columns degrade to NULL/empty.
      expect(failure.statementSnippet).toBeNull();
      expect(failure.statementText).toBeNull();
      expect(failure.errorPosition).toBeNull();
      expect(failure.resolvedAt).toBeNull();
      expect(failure.resolvedByUserId).toBeNull();
      expect(failure.resolvedByName).toBeNull();
      expect(failure.resolutionHistory).toEqual([]);
    } finally {
      await restoreNewColumns();
    }
  });
});
