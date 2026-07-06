import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyMigrationsAtomically, pool } from "@workspace/db";

// ---------------------------------------------------------------------------
// Locks in the contract that the migrator's catch handler persists for every
// failed migration: tag, error message, 1-based statement index/count, the
// short snippet shown in the diagnostics tooltip, and the *full* statement
// text shown in the diagnostics modal. Without this test, a future refactor
// of recordMigrationFailure() could silently regress the per-statement
// columns and we wouldn't notice until an admin opened the diagnostics page
// after a real failed deploy.
// ---------------------------------------------------------------------------

const TEST_SCHEMA = `mig_fail_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;

function buildFakeMigrationsFolder(sql: string, tag: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), "rahma-mig-fail-"));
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

describe("migration failure recording contract", () => {
  const folders: string[] = [];
  const seededBootIds: number[] = [];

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
      if (seededBootIds.length > 0) {
        // CASCADE removes the failure rows alongside their parent boots.
        await client.query(
          `DELETE FROM "drizzle"."__rahma_migration_boots" WHERE id = ANY($1::int[])`,
          [seededBootIds],
        );
      }
    } finally {
      client.release();
    }
    for (const f of folders) rmSync(f, { recursive: true, force: true });
  });

  async function seedBoot(): Promise<number> {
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
      const ins = await client.query<{ id: number }>(
        `INSERT INTO "drizzle"."__rahma_migration_boots" (max_migration_id_before)
         VALUES (0) RETURNING id`,
      );
      const id = ins.rows[0]!.id;
      seededBootIds.push(id);
      return id;
    } finally {
      client.release();
    }
  }

  it("persists statement_text and error_position alongside index, count, and snippet", async () => {
    // Postgres reports a 1-based character index into the query string at
    // the start of the offending token. We craft the statement so the
    // bogus identifier lives at a known offset, letting the assertion pin
    // error_position exactly. (loadStatements() trims leading whitespace
    // before executing, so we can't pad the front — instead we put a
    // legal prefix in front of the bad function call.)
    const prefix = "SELECT 1, "; // 10 chars; bogus token starts at column 11
    const failingStatement = `${prefix}FOR;`;
    const expectedErrorPosition = prefix.length + 1; // 1-based
    const tag = `9996_full_text_${Date.now()}`;
    const folder = buildFakeMigrationsFolder(
      [
        `CREATE TABLE "${TEST_SCHEMA}"."pre_${Date.now()}" (id integer)`,
        "--> statement-breakpoint",
        failingStatement,
      ].join("\n"),
      tag,
    );
    folders.push(folder);

    const bootId = await seedBoot();

    await expect(
      applyMigrationsAtomically(pool, folder, undefined, bootId),
    ).rejects.toThrow(/statement 2 of 2/);

    const c = await pool.connect();
    try {
      const res = await c.query<{
        tag: string;
        error_message: string;
        statement_index: number | null;
        statement_count: number | null;
        statement_snippet: string | null;
        statement_text: string | null;
        error_position: number | null;
      }>(
        `SELECT tag, error_message, statement_index, statement_count,
                statement_snippet, statement_text, error_position
         FROM "drizzle"."__rahma_migration_failures"
         WHERE boot_id = $1`,
        [bootId],
      );
      expect(res.rows.length).toBe(1);
      const row = res.rows[0]!;
      expect(row.tag).toBe(tag);
      expect(row.error_message.length).toBeGreaterThan(0);
      expect(row.statement_index).toBe(2);
      expect(row.statement_count).toBe(2);
      // Snippet is the collapsed-whitespace short form; full text is the
      // verbatim statement we passed to client.query() so the diagnostics
      // modal can reproduce the exact DDL without re-reading the .sql file.
      expect(row.statement_snippet).toMatch(/FOR/);
      expect(row.statement_text).toBe(failingStatement);
      // The pg driver lifts postgres's `position` field off the wire-format
      // error and the migrator persists it verbatim. Anchoring the
      // failing token at column (leading.length + 1) means we can pin
      // the recorded value exactly. If pg ever stops surfacing position
      // for "function does not exist" errors this assertion should be
      // relaxed to a not-null + in-range check.
      expect(row.error_position).toBe(expectedErrorPosition);
    } finally {
      c.release();
    }
  });

  it("populates statement_snippet and statement_text from the same currentStatement when the very first statement fails", async () => {
    // When the failure happens on statement #1, both snippet and text
    // must be populated together (the migrator sources both from the
    // same `currentStatement` variable in the catch block). This locks
    // in that invariant: a future refactor that nulled out one but not
    // the other would silently break the diagnostics modal even though
    // the tooltip kept rendering.
    const tag = `9995_snippet_text_pair_${Date.now()}`;
    const failingStatement = `SELECT 1, FOR;`;
    const folder = buildFakeMigrationsFolder(failingStatement, tag);
    folders.push(folder);

    const bootId = await seedBoot();
    await expect(
      applyMigrationsAtomically(pool, folder, undefined, bootId),
    ).rejects.toThrow(/statement 1 of 1/);

    const c = await pool.connect();
    try {
      const res = await c.query<{
        statement_index: number | null;
        statement_count: number | null;
        statement_snippet: string | null;
        statement_text: string | null;
      }>(
        `SELECT statement_index, statement_count, statement_snippet, statement_text
         FROM "drizzle"."__rahma_migration_failures"
         WHERE boot_id = $1`,
        [bootId],
      );
      expect(res.rows.length).toBe(1);
      const row = res.rows[0]!;
      expect(row.statement_index).toBe(1);
      expect(row.statement_count).toBe(1);
      // snippet and text are sourced from the same currentStatement so
      // they must be populated together — never one without the other.
      expect(row.statement_snippet).not.toBeNull();
      expect(row.statement_text).toBe(failingStatement);
      expect(row.statement_snippet).toContain("FOR");
    } finally {
      c.release();
    }
  });
});
