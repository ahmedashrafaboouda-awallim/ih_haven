import { describe, expect, it } from "vitest";
import { pool } from "@workspace/db";

// ---------------------------------------------------------------------------
// Regression guard for audit R2-1 / R2-24.
//
// Six org/plan tables (org_workspaces, org_goals, org_workspace_messages,
// org_staff_permissions, org_attendance_logs, plan_features) were originally
// created via `drizzle-kit push` and recorded ONLY in snapshot metadata — no
// journaled migration ever issued their DDL. As a result a fresh, journaled
// build (`runMigrations`, the same path used by production deploys and DR
// restores) produced a schema MISSING all six tables.
//
// The catch-up migration 0067_create_pushonly_org_tables now issues the
// CREATE TABLE DDL on the journaled path. This test runs against the live
// test database, which is built by `runMigrations` in global-setup (i.e. the
// journaled path, identical to prod/DR — never `push`). It asserts each of the
// six tables physically exists in the public schema.
//
// This must PASS now that 0067 exists, and would have FAILED before it. It is
// a real query against the migrated database, not a stub.
// ---------------------------------------------------------------------------

const PUSH_ONLY_ORG_TABLES = [
  "org_workspaces",
  "org_goals",
  "org_workspace_messages",
  "org_staff_permissions",
  "org_attendance_logs",
  "plan_features",
] as const;

describe("fresh journaled DB schema (audit R2-1 / R2-24)", () => {
  it("includes every previously push-only org/plan table in the public schema", async () => {
    const result = await pool.query<{ table_name: string }>(
      `SELECT table_name
         FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = ANY($1::text[])
        ORDER BY table_name`,
      [PUSH_ONLY_ORG_TABLES as unknown as string[]],
    );

    const present = new Set(result.rows.map((r) => r.table_name));

    // Assert each table individually so a failure names exactly which
    // table(s) the journaled build is missing.
    for (const table of PUSH_ONLY_ORG_TABLES) {
      expect(present.has(table), `expected public.${table} to exist on the journaled-only build`).toBe(true);
    }

    // And assert the full set, so an unexpected extra/missing row is loud too.
    expect([...present].sort()).toEqual([...PUSH_ONLY_ORG_TABLES].sort());
  });
});
