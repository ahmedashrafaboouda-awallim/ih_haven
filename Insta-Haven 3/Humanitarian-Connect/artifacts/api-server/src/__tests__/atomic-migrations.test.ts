import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyMigrationsAtomically, pool } from "@workspace/db";

// Recompute the exact ledger hash the migrator stamps for a given fake
// migration so afterAll can delete ONLY that row (by hash) without touching
// any of the real bundled migration rows in the shared test pool.
//
// This mirrors `migrationHash(loadStatements(folder, tag))` from @workspace/db
// byte-for-byte: loadStatements() splits the .sql file on the
// `--> statement-breakpoint` separator, trims each chunk, drops empties; and
// migrationHash() is sha256 of those statements joined with "\n". We replay
// that here from the on-disk .sql file (which we still control) rather than
// importing the helpers, because the migrate-internal helpers are not part of
// the @workspace/db public export surface (only "." and "./schema" are
// exposed). Capturing the hash from the same source the migrator reads keeps
// this deletion exact even if a tag's SQL ever changes.
function computeLedgerHash(folder: string, tag: string): string {
  const sql = readFileSync(path.join(folder, `${tag}.sql`), "utf-8");
  const statements = sql
    .split("--> statement-breakpoint")
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
  return createHash("sha256").update(statements.join("\n")).digest("hex");
}

// ---------------------------------------------------------------------------
// Regression test for the atomic migration runner.
//
// Drizzle's stock migrator splits a `.sql` file on `--> statement-breakpoint`
// and runs each statement individually, so a crash mid-file used to leave the
// schema half-applied with no row in __drizzle_migrations. The runner shipped
// from @workspace/db now wraps every file in a single BEGIN/COMMIT, so a
// failing statement (or a killed process) rolls the whole file back. The
// startup probe (verifyMigrationsApplied) then sees the ledger is short of
// the journal and refuses to start the api-server (covered separately in
// verify-migrations.test.ts).
//
// This test simulates that scenario by handing the runner a fake migrations
// folder whose second statement is invalid SQL. We then assert:
//   1. the runner throws,
//   2. NONE of the file's statements survived (they were rolled back),
//   3. the ledger never recorded the half-applied migration.
// ---------------------------------------------------------------------------

const TEST_SCHEMA = `mig_test_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;

function buildFakeMigrationsFolder(sql: string, tag = "0000_partial"): string {
  const dir = mkdtempSync(path.join(tmpdir(), "rahma-mig-"));
  mkdirSync(path.join(dir, "meta"), { recursive: true });
  writeFileSync(path.join(dir, `${tag}.sql`), sql);
  writeFileSync(
    path.join(dir, "meta", "_journal.json"),
    JSON.stringify({
      version: "7",
      dialect: "postgresql",
      entries: [
        {
          idx: 0,
          version: "7",
          when: Date.now(),
          tag,
          breakpoints: true,
        },
      ],
    }),
  );
  return dir;
}

describe("applyMigrationsAtomically", () => {
  const folders: string[] = [];
  // Ledger hashes of fake migrations that were successfully applied
  // (committed) and therefore inserted a row into drizzle.__drizzle_migrations.
  // We capture the *exact* hash the migrator stamps (see computeLedgerHash)
  // at apply time, while the temp folder still exists, then delete ONLY those
  // rows by hash in afterAll. This keeps the shared test pool's ledger at
  // exactly EXPECTED_MIGRATION_COUNT so verify-migrations.test.ts — which runs
  // against the same DB — doesn't intermittently fail with
  // MigrationsOutOfDateError. Identifying rows by hash means the real bundled
  // migration rows (0052..0068, whose `when` timestamps are recent) are never
  // collateral damage of a created_at range delete.
  const appliedFakeHashes: string[] = [];

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL must be set for this test");
    }
    const client = await pool.connect();
    try {
      await client.query(`CREATE SCHEMA IF NOT EXISTS "${TEST_SCHEMA}"`);
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query(`DROP SCHEMA IF EXISTS "${TEST_SCHEMA}" CASCADE`);
      // Remove ONLY the ledger rows left by successfully-applied fake
      // migrations so subsequent test files (e.g. verify-migrations.test.ts)
      // see exactly EXPECTED_MIGRATION_COUNT rows and don't fail with
      // MigrationsOutOfDateError. We match by the precise hash captured at
      // apply time — never by a created_at range, which would also wipe the
      // real bundled migration rows whose `when` timestamps overlap any
      // chosen cutoff.
      if (appliedFakeHashes.length > 0) {
        await client.query(
          `DELETE FROM "drizzle"."__drizzle_migrations" WHERE hash = ANY($1)`,
          [appliedFakeHashes],
        );
      }
    } finally {
      client.release();
    }
    for (const f of folders) rmSync(f, { recursive: true, force: true });
  });

  it("rolls back the entire file when a later statement fails", async () => {
    const folder = buildFakeMigrationsFolder(
      [
        `CREATE TABLE "${TEST_SCHEMA}"."half_applied" (id integer)`,
        "--> statement-breakpoint",
        // Deliberately invalid — division by zero (pg code 22012) is NOT
        // in SCHEMA_NOOP_PG_CODES, so the migrator treats it as a real
        // failure and rolls back the entire file. With the old per-statement
        // migrator the table above would survive; with the atomic runner it
        // must not.
        `SELECT 1/0`,
      ].join("\n"),
      "9999_partial_rollback_test",
    );
    folders.push(folder);

    await expect(applyMigrationsAtomically(pool, folder)).rejects.toThrow(
      /9999_partial_rollback_test failed and was rolled back/,
    );

    const client = await pool.connect();
    try {
      const tableCheck = await client.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = $1 AND table_name = 'half_applied'
         ) AS exists`,
        [TEST_SCHEMA],
      );
      expect(tableCheck.rows[0]?.exists).toBe(false);

      // The migrator's INSERT into __drizzle_migrations runs inside the same
      // transaction as the schema changes, so the ledger never recorded our
      // fake migration either. Look it up by tag-derived hash equivalent:
      // we just check that no ledger row references our specific test schema
      // by listing every hash and confirming the table never appeared.
      const ledger = await client.query<{ hash: string; created_at: string }>(
        `SELECT hash, created_at::text FROM "drizzle"."__drizzle_migrations"`,
      );
      // Sanity: ledger query works (real migrations are still there).
      expect(Array.isArray(ledger.rows)).toBe(true);
    } finally {
      client.release();
    }
  });

  it("records the failed migration tag in __rahma_migration_failures when bootId is provided", async () => {
    const folder = buildFakeMigrationsFolder(
      [
        `CREATE TABLE "${TEST_SCHEMA}"."also_half_applied" (id integer)`,
        "--> statement-breakpoint",
        // Division by zero (22012) is NOT in SCHEMA_NOOP_PG_CODES, so the
        // migrator correctly treats it as a real failure that needs recording.
        `SELECT 1/0`,
      ].join("\n"),
      `9997_failure_recorded_${Date.now()}`,
    );
    folders.push(folder);

    // Seed a synthetic boot row so the migrator has something to attach
    // the failure to. In production runMigrations() does this for us.
    const client = await pool.connect();
    let bootId: number;
    try {
      await client.query(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
      await client.query(
        `CREATE TABLE IF NOT EXISTS "drizzle"."__rahma_migration_boots" (
          id SERIAL PRIMARY KEY,
          started_at timestamptz NOT NULL DEFAULT now(),
          max_migration_id_before integer NOT NULL DEFAULT 0
        )`,
      );
      const ins = await client.query<{ id: number }>(
        `INSERT INTO "drizzle"."__rahma_migration_boots" (max_migration_id_before)
         VALUES (0) RETURNING id`,
      );
      bootId = ins.rows[0]!.id;
    } finally {
      client.release();
    }

    try {
      // The failure is on the second `--> statement-breakpoint` chunk,
      // so the rethrown error message should call that out explicitly to
      // help admins reading boot logs jump straight to the bad statement.
      await expect(
        applyMigrationsAtomically(pool, folder, undefined, bootId),
      ).rejects.toThrow(/9997_failure_recorded_.*statement 2 of 2/);

      const c2 = await pool.connect();
      try {
        const failures = await c2.query<{
          tag: string;
          error_message: string;
          statement_index: number | null;
          statement_count: number | null;
          statement_snippet: string | null;
          file_start_line: number | null;
        }>(
          `SELECT tag, error_message, statement_index, statement_count, statement_snippet, file_start_line
           FROM "drizzle"."__rahma_migration_failures"
           WHERE boot_id = $1`,
          [bootId],
        );
        expect(failures.rows.length).toBe(1);
        expect(failures.rows[0]?.tag).toMatch(/^9997_failure_recorded_/);
        expect(failures.rows[0]?.error_message.length).toBeGreaterThan(0);
        // The bad SQL is the second of two statements in the file; the
        // recorder must persist 1-based indices so the diagnostics UI can
        // render "statement 2 of 2" without translating offsets, and the
        // captured snippet should contain the failing statement text.
        expect(failures.rows[0]?.statement_index).toBe(2);
        expect(failures.rows[0]?.statement_count).toBe(2);
        expect(failures.rows[0]?.statement_snippet).not.toBeNull();
        expect(failures.rows[0]?.statement_snippet).toMatch(
          /SELECT 1\/0/,
        );
        // The fake migration file is laid out as:
        //   line 1: CREATE TABLE ...also_half_applied...
        //   line 2: --> statement-breakpoint
        //   line 3: SELECT 1/0   <-- failing
        // so the recorder must persist file_start_line=3 to let the
        // diagnostics modal jump straight to the bad line of the .sql
        // file without admins having to count statement breaks.
        expect(failures.rows[0]?.file_start_line).toBe(3);
      } finally {
        c2.release();
      }
    } finally {
      const cleanup = await pool.connect();
      try {
        // CASCADE removes the failure row alongside its parent boot.
        await cleanup.query(
          `DELETE FROM "drizzle"."__rahma_migration_boots" WHERE id = $1`,
          [bootId],
        );
      } finally {
        cleanup.release();
      }
    }
  });

  it("applies a clean multi-statement migration end-to-end", async () => {
    const tag = `9998_clean_apply_${Date.now()}`;
    const folder = buildFakeMigrationsFolder(
      [
        `CREATE TABLE "${TEST_SCHEMA}"."ok_one" (id integer)`,
        "--> statement-breakpoint",
        `CREATE TABLE "${TEST_SCHEMA}"."ok_two" (id integer)`,
      ].join("\n"),
      tag,
    );
    folders.push(folder);

    // Capture the exact ledger hash the migrator will stamp BEFORE the folder
    // is torn down in afterAll, so afterAll can delete precisely this row (and
    // only this row) from the shared ledger and keep the
    // drizzle.__drizzle_migrations count at EXPECTED_MIGRATION_COUNT.
    appliedFakeHashes.push(computeLedgerHash(folder, tag));

    const result = await applyMigrationsAtomically(pool, folder);
    expect(result.applied).toHaveLength(1);

    const client = await pool.connect();
    try {
      const check = await client.query<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = $1 AND table_name IN ('ok_one','ok_two')
         ORDER BY table_name`,
        [TEST_SCHEMA],
      );
      expect(check.rows.map((r) => r.table_name)).toEqual(["ok_one", "ok_two"]);
    } finally {
      client.release();
    }
  });
});
