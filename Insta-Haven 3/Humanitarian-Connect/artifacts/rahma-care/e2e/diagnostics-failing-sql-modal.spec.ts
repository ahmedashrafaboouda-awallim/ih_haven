import { randomBytes, randomUUID, scryptSync } from "node:crypto";

import { type Page } from "@playwright/test";
import { Client } from "pg";

import { test, expect } from "./fixtures/console-errors";

// Mirrors lib/auth.ts hashPassword: scrypt with a per-user salt joined by
// a colon. Seeding admins via SQL avoids /auth/register, which is for
// partner registrations and demands organizationName/partnerType/etc.
function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

const FULL_SQL = `CREATE TABLE e2e_failing_sql_demo (
  id SERIAL PRIMARY KEY,
  name text NOT NULL,
  invalid_constraint CHECK (length(name) > 0)
);`;

const PASSWORD = "Password123!";

const DATABASE_URL = process.env.DATABASE_URL;
const API_BASE_URL =
  process.env.E2E_API_BASE_URL ??
  process.env.API_BASE_URL ??
  "http://localhost:5000";

type SeedResult = {
  tag: string;
  bootId: number;
  failureWithSqlId: number;
  legacyFailureId: number;
  userId: string;
  email: string;
};

async function withDb<T>(fn: (db: Client) => Promise<T>): Promise<T> {
  if (!DATABASE_URL) {
    throw new Error("DATABASE_URL is required to run this e2e test");
  }
  const db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end().catch(() => {});
  }
}

async function ensureSchema(db: Client) {
  await db.query(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS "drizzle"."__rahma_migration_boots" (
      id SERIAL PRIMARY KEY,
      started_at timestamptz NOT NULL DEFAULT now(),
      max_migration_id_before integer NOT NULL DEFAULT 0
    )
  `);
  await db.query(`
    ALTER TABLE "drizzle"."__rahma_migration_boots"
      ADD COLUMN IF NOT EXISTS finished_at timestamptz
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS "drizzle"."__rahma_migration_failures" (
      id SERIAL PRIMARY KEY,
      boot_id integer NOT NULL REFERENCES "drizzle"."__rahma_migration_boots"(id) ON DELETE CASCADE,
      tag text NOT NULL,
      error_message text NOT NULL,
      failed_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  for (const ddl of [
    `ALTER TABLE "drizzle"."__rahma_migration_failures" ADD COLUMN IF NOT EXISTS statement_index integer`,
    `ALTER TABLE "drizzle"."__rahma_migration_failures" ADD COLUMN IF NOT EXISTS statement_count integer`,
    `ALTER TABLE "drizzle"."__rahma_migration_failures" ADD COLUMN IF NOT EXISTS statement_snippet text`,
    `ALTER TABLE "drizzle"."__rahma_migration_failures" ADD COLUMN IF NOT EXISTS statement_text text`,
    `ALTER TABLE "drizzle"."__rahma_migration_failures" ADD COLUMN IF NOT EXISTS resolved_at timestamptz`,
    `ALTER TABLE "drizzle"."__rahma_migration_failures" ADD COLUMN IF NOT EXISTS resolved_by_user_id varchar(36)`,
    `ALTER TABLE "drizzle"."__rahma_migration_failures" ADD COLUMN IF NOT EXISTS resolution_history jsonb NOT NULL DEFAULT '[]'::jsonb`,
  ]) {
    await db.query(ddl);
  }
}

async function seed(): Promise<SeedResult> {
  const tag = `e2e_failsql_${randomBytes(4).toString("hex")}`;
  const email = `${tag}-admin@example.com`;
  const userId = randomUUID();

  const seedResult = await withDb(async (db) => {
    await ensureSchema(db);

    const boot = await db.query<{ id: number }>(
      `INSERT INTO "drizzle"."__rahma_migration_boots"
         (max_migration_id_before, started_at, finished_at)
       VALUES (0, now() - interval '500 milliseconds', now())
       RETURNING id`,
    );
    const bootId = boot.rows[0].id;

    const withSql = await db.query<{ id: number }>(
      `INSERT INTO "drizzle"."__rahma_migration_failures"
         (boot_id, tag, error_message, statement_index, statement_count, statement_snippet, statement_text)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        bootId,
        `${tag}_with_sql`,
        'duplicate column "name"',
        2,
        3,
        "CREATE TABLE e2e_failing_sql_demo (...)",
        FULL_SQL,
      ],
    );

    const legacy = await db.query<{ id: number }>(
      `INSERT INTO "drizzle"."__rahma_migration_failures"
         (boot_id, tag, error_message, statement_index, statement_count, statement_snippet, statement_text)
       VALUES ($1, $2, $3, NULL, NULL, NULL, NULL)
       RETURNING id`,
      [bootId, `${tag}_legacy`, "legacy boom no SQL captured"],
    );

    return {
      bootId,
      failureWithSqlId: withSql.rows[0].id,
      legacyFailureId: legacy.rows[0].id,
    };
  });

  await withDb((db) =>
    db.query(
      `INSERT INTO users
         (id, email, password_hash, name, role,
          is_active, must_change_password, preferred_language,
          verification_status)
       VALUES ($1, $2, $3, $4, 'super_admin', true, false, 'en', 'approved')`,
      [
        userId,
        email,
        hashPassword(PASSWORD),
        `${tag} admin`,
      ],
    ),
  );

  return { tag, email, userId, ...seedResult };
}

async function cleanup(seedResult: Pick<SeedResult, "bootId" | "userId" | "email">) {
  await withDb(async (db) => {
    await db.query(
      `DELETE FROM "drizzle"."__rahma_migration_boots" WHERE id = $1`,
      [seedResult.bootId],
    );
    await db
      .query(`DELETE FROM sessions WHERE user_id = $1`, [seedResult.userId])
      .catch(() => {});
    await db.query(`DELETE FROM users WHERE email = $1`, [seedResult.email]);
  });
}

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await Promise.all([
    page.waitForURL((url) => /\/dashboard|\/change-password/.test(url.pathname)),
    page.locator('button[type="submit"]').click(),
  ]);

  if (page.url().includes("/change-password")) {
    const newPwd = "Password456!Different";
    const inputs = page.locator('input[type="password"]');
    const count = await inputs.count();
    for (let i = 0; i < count; i += 1) {
      await inputs.nth(i).fill(newPwd);
    }
    await Promise.all([
      page.waitForURL((url) => url.pathname.startsWith("/dashboard")),
      page.locator('button[type="submit"]').click(),
    ]);
  }
}

test.describe("/dashboard/diagnostics failing-SQL modal", () => {
  let seeded: SeedResult;

  test.beforeAll(async () => {
    seeded = await seed();
  });

  test.afterAll(async () => {
    if (seeded) {
      await cleanup(seeded);
    }
  });

  test("shows full statement_text plus statement N of M, and falls back when statement_text is NULL", async ({
    page,
  }) => {
    const { tag, bootId, failureWithSqlId, legacyFailureId, email } = seeded;

    await login(page, email);

    await page.addInitScript(() => {
      window.localStorage.setItem(
        "rahma_diagnostics_hide_noop_boots",
        "false",
      );
    });
    await page.goto("/dashboard/diagnostics?boot=all");

    const bootRow = page.locator(`[data-testid="diagnostics-boot-${bootId}"]`);
    await expect(bootRow).toBeVisible();

    const withSqlBadge = page.locator(
      `[data-testid="diagnostics-boot-${bootId}-failure-${failureWithSqlId}"]`,
    );
    const legacyBadge = page.locator(
      `[data-testid="diagnostics-boot-${bootId}-failure-${legacyFailureId}"]`,
    );
    await expect(withSqlBadge).toBeVisible();
    await expect(legacyBadge).toBeVisible();

    await withSqlBadge.click();
    const modal = page.locator(
      '[data-testid="diagnostics-failure-sql-modal"]',
    );
    await expect(modal).toBeVisible();

    const meta = page.locator(
      '[data-testid="diagnostics-failure-sql-modal-meta"]',
    );
    await expect(meta).toContainText(`${tag}_with_sql`);
    // Either the English "statement 2 of 3" copy or the Arabic equivalent is
    // acceptable depending on the active locale.
    await expect(meta).toContainText(/statement 2 of 3|العبارة 2 من 3/);

    const statement = page.locator(
      '[data-testid="diagnostics-failure-sql-modal-statement"]',
    );
    await expect(statement).toBeVisible();
    const statementText = await statement.innerText();
    expect(statementText).toContain("CREATE TABLE e2e_failing_sql_demo");
    expect(statementText).toContain("id SERIAL PRIMARY KEY");
    expect(statementText).toContain(
      "invalid_constraint CHECK (length(name) > 0)",
    );

    await expect(
      page.locator(
        '[data-testid="diagnostics-failure-sql-modal-statement-missing"]',
      ),
    ).toHaveCount(0);

    const errorPre = page.locator(
      '[data-testid="diagnostics-failure-sql-modal-error"]',
    );
    await expect(errorPre).toContainText("duplicate column");

    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();

    await legacyBadge.click();
    await expect(modal).toBeVisible();

    await expect(meta).toContainText(`${tag}_legacy`);
    await expect(meta).not.toContainText(/statement \d+ of \d+/);

    await expect(
      page.locator(
        '[data-testid="diagnostics-failure-sql-modal-statement-missing"]',
      ),
    ).toBeVisible();
    await expect(
      page.locator('[data-testid="diagnostics-failure-sql-modal-statement"]'),
    ).toHaveCount(0);
    await expect(errorPre).toContainText("legacy boom");
  });

});

// Independent suite for the boot-selection persistence introduced when the
// Diagnostics page started caching the active row in localStorage. Seeds
// its own admin via SQL (so it doesn't share state with the failing-SQL
// modal seed) and exercises both the happy path (saved id is still
// present) and the stale-id fallback path.
test.describe("/dashboard/diagnostics boot-selection persistence", () => {
  const PASSWORD_PERSIST = "Password123!";
  let persistTag: string;
  let persistEmail: string;
  let persistUserId: string;
  let olderBootId: number;
  let newerBootId: number;

  test.beforeAll(async () => {
    persistTag = `e2e_diag_persist_${randomBytes(4).toString("hex")}`;
    persistEmail = `${persistTag}-admin@example.com`;
    persistUserId = randomUUID();

    await withDb(async (db) => {
      await ensureSchema(db);

      // Seeded as super_admin because only super_admin has the "diagnostics:read"
      // permission in the system.
      await db.query(
        `INSERT INTO users
           (id, email, password_hash, name, role,
            is_active, must_change_password, preferred_language,
            verification_status)
         VALUES ($1, $2, $3, $4, 'super_admin', true, false, 'en', 'approved')`,
        [
          persistUserId,
          persistEmail,
          hashPassword(PASSWORD_PERSIST),
          `${persistTag} admin`,
        ],
      );

      const olderBoot = await db.query<{ id: number }>(
        `INSERT INTO "drizzle"."__rahma_migration_boots"
           (max_migration_id_before, started_at, finished_at)
         VALUES (0, now() - interval '2 days', now() - interval '2 days')
         RETURNING id`,
      );
      olderBootId = olderBoot.rows[0].id;

      const newerBoot = await db.query<{ id: number }>(
        `INSERT INTO "drizzle"."__rahma_migration_boots"
           (max_migration_id_before, started_at, finished_at)
         VALUES (0, now() - interval '1 hour', now() - interval '59 minutes')
         RETURNING id`,
      );
      newerBootId = newerBoot.rows[0].id;
    });
  });

  test.afterAll(async () => {
    await withDb(async (db) => {
      if (olderBootId) {
        await db
          .query(
            `DELETE FROM "drizzle"."__rahma_migration_boots" WHERE id = $1`,
            [olderBootId],
          )
          .catch(() => {});
      }
      if (newerBootId) {
        await db
          .query(
            `DELETE FROM "drizzle"."__rahma_migration_boots" WHERE id = $1`,
            [newerBootId],
          )
          .catch(() => {});
      }
      if (persistUserId) {
        await db
          .query(`DELETE FROM sessions WHERE user_id = $1`, [persistUserId])
          .catch(() => {});
      }
      if (persistEmail) {
        await db
          .query(`DELETE FROM users WHERE email = $1`, [persistEmail])
          .catch(() => {});
      }
    });
  });

  // Local login that uses the persistence-suite admin. Submits the
  // /login form so the SPA cookie/token bootstrap matches a real user
  // session (a pure bearer-token init script proved racy on the
  // permissioned `/dashboard/diagnostics` route, even though it works
  // on permission-free routes like `/dashboard/settings`). We poll the
  // URL after submit because wouter's pushState navigation never fires
  // the `load` event that page.waitForURL waits for by default.
  async function loginPersist(page: Page, email: string) {
    await page.goto("/login");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(PASSWORD_PERSIST);
    await page.locator('button[type="submit"]').click();
    await expect
      .poll(() => new URL(page.url()).pathname, { timeout: 15_000 })
      .toMatch(/^\/dashboard/);
  }

  test("remembers the selected boot row across reloads and falls back when stale", async ({
    page,
  }) => {
    await loginPersist(page, persistEmail);

    // Land on the diagnostics page once and prime localStorage from the
    // page context. We deliberately do NOT use page.addInitScript here:
    // those scripts run on every navigation including page.reload(),
    // which would wipe the saved selection between the click and the
    // reload — exactly the value we're trying to verify persists.
    await page.goto("/dashboard/diagnostics");
    await page.evaluate(() => {
      window.localStorage.setItem(
        "rahma_diagnostics_hide_noop_boots",
        "false",
      );
      window.localStorage.removeItem("rahma_diagnostics_selected_boot");
    });
    await page.reload();

    const olderRow = page.locator(
      `[data-testid="diagnostics-boot-${olderBootId}"]`,
    );
    await expect(olderRow).toBeVisible();

    // Click the older boot row so it becomes the active selection.
    await olderRow.click();
    await expect(olderRow).toHaveAttribute("data-selected", "true");

    // Drop the URL ?boot= filter so the next load can only rely on
    // localStorage to restore the selection.
    await page.evaluate(() => {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.hash,
      );
    });

    await page.reload();
    await expect(olderRow).toBeVisible();
    await expect(olderRow).toHaveAttribute("data-selected", "true");

    const storedAfterReload = await page.evaluate(() =>
      window.localStorage.getItem("rahma_diagnostics_selected_boot"),
    );
    expect(storedAfterReload).toBe(String(olderBootId));

    // Now simulate a stale saved selection pointing at a deploy that no
    // longer exists. The page should silently fall back to the most
    // recent boot in the data instead of leaving the table empty, and
    // the localStorage value should be rewritten to a real boot id.
    const stalePersistedId = olderBootId + 999_000;
    await page.evaluate((staleId) => {
      window.localStorage.setItem(
        "rahma_diagnostics_selected_boot",
        String(staleId),
      );
    }, stalePersistedId);

    await page.goto("/dashboard/diagnostics");

    await expect(olderRow).toHaveAttribute("data-selected", "false");
    const selectedRow = page.locator(
      '[data-testid^="diagnostics-boot-"][data-selected="true"]',
    );
    await expect(selectedRow).toHaveCount(1);
    const storedAfterFallback = await page.evaluate(() =>
      window.localStorage.getItem("rahma_diagnostics_selected_boot"),
    );
    expect(storedAfterFallback).not.toBe(String(stalePersistedId));
    expect(storedAfterFallback).not.toBeNull();
    expect(Number.parseInt(storedAfterFallback ?? "0", 10)).toBeGreaterThan(0);
  });
});
