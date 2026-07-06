import { describe, expect, it } from "vitest";
import type pg from "pg";
import {
  EXPECTED_MIGRATION_COUNT,
  MigrationsHashMismatchError,
  MigrationsOutOfDateError,
  pool,
  verifyMigrationsApplied,
} from "@workspace/db";

// ---------------------------------------------------------------------------
// Smoke check for the startup probe that guards against deploys booting the
// api-server on a stale schema. The probe compares the bundled migration
// journal against the rows in drizzle.__drizzle_migrations and refuses to
// start when the deploy skipped `pnpm --filter @workspace/db migrate`
// (e.g. devDependencies got pruned, the filter typo'd, etc.).
//
// This test runs against the live test database, which has migrations
// applied via the same `pnpm --filter @workspace/db migrate` command the
// deploy uses. If the journal ever drifts away from what's in the ledger
// (or the ledger is missing), this test fails loudly the same way the
// startup probe does.
// ---------------------------------------------------------------------------

describe("verifyMigrationsApplied", () => {
  it("expects at least one migration in the journal", () => {
    expect(EXPECTED_MIGRATION_COUNT).toBeGreaterThan(0);
  });

  it("succeeds against the live database (migrations have been applied)", async () => {
    await expect(verifyMigrationsApplied(pool)).resolves.toBeUndefined();
  });

  it("rejects a ledger whose hash drifted from the bundled migration files", async () => {
    // Simulate a ledger that has the right number of rows but at least one
    // row's hash no longer matches the bundled migration SQL — e.g. because
    // someone hand-edited drizzle.__drizzle_migrations or regenerated a
    // migration file in place after it had already been applied. The probe
    // must refuse to start in that case, not just count rows.
    const released: boolean[] = [];
    const fakeRows = Array.from(
      { length: EXPECTED_MIGRATION_COUNT },
      (_, i) => ({
        hash:
          i === 0
            ? "deadbeef".repeat(8)
            : `0000000000000000000000000000000000000000000000000000000000000000`,
      }),
    );
    const fakeClient = {
      query: async (sql: string) => {
        if (sql.includes("information_schema.tables")) {
          return { rows: [{ exists: true }] };
        }
        if (sql.includes("__drizzle_migrations")) {
          return { rows: fakeRows };
        }
        throw new Error(`Unexpected query: ${sql}`);
      },
      release: () => {
        released.push(true);
      },
    };
    const fakePool = {
      connect: async () => fakeClient,
    } as unknown as pg.Pool;

    await expect(verifyMigrationsApplied(fakePool)).rejects.toBeInstanceOf(
      MigrationsHashMismatchError,
    );
    expect(released).toHaveLength(1);
  });

  it("rejects a ledger that has more rows than the bundled journal", async () => {
    // Simulate a ledger with extra rows that don't correspond to any
    // bundled migration file — e.g. a migration was deleted from the repo
    // after being applied, or a row was inserted by hand. The probe must
    // refuse to start because the database no longer matches the bundled
    // schema, even if the rows that DO match line up.
    const released: boolean[] = [];
    const fakeRows = [
      ...Array.from({ length: EXPECTED_MIGRATION_COUNT }, () => ({
        // Use a placeholder hash; the count check fires before any hash
        // comparison so the value is irrelevant.
        hash: "0".repeat(64),
      })),
      { hash: "1".repeat(64) },
    ];
    const fakeClient = {
      query: async (sql: string) => {
        if (sql.includes("information_schema.tables")) {
          return { rows: [{ exists: true }] };
        }
        if (sql.includes("__drizzle_migrations")) {
          return { rows: fakeRows };
        }
        throw new Error(`Unexpected query: ${sql}`);
      },
      release: () => {
        released.push(true);
      },
    };
    const fakePool = {
      connect: async () => fakeClient,
    } as unknown as pg.Pool;

    await expect(verifyMigrationsApplied(fakePool)).rejects.toBeInstanceOf(
      MigrationsOutOfDateError,
    );
    expect(released).toHaveLength(1);
  });
});
