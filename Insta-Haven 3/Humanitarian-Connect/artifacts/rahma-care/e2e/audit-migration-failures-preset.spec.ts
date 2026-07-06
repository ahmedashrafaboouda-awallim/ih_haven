import { randomBytes, randomUUID, scryptSync } from "node:crypto";

import { type Page, type Request } from "@playwright/test";
import { Client } from "pg";

import { test, expect } from "./fixtures/console-errors";

// E2E coverage for the "Migration failures" preset inside the "Quick filters"
// dropdown on /dashboard/audit.
//
// The preset is a combined filter that narrows the log to just the two action
// codes the diagnostics resolve / unresolve buttons emit:
//   - migration_failure_resolved
//   - migration_failure_unresolved
//
// We boot a real React UI against a live API and assert that:
//   - selecting the preset fires GET /api/audit?action=<both codes joined>,
//   - the resulting table only shows rows whose action is one of those two,
//   - selecting "None" clears the filter back to "show everything",
//   - the single-action dropdown resets to "All actions" while a preset is active.

const PASSWORD = "Password123!";

const DATABASE_URL = process.env.DATABASE_URL;
const API_BASE_URL =
  process.env.E2E_API_BASE_URL ??
  process.env.API_BASE_URL ??
  "http://localhost:5000";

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

interface SeedResult {
  tag: string;
  email: string;
  userId: string;
  resolvedLogId: string;
  unresolvedLogId: string;
  unrelatedLogId: string;
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

async function seed(): Promise<SeedResult> {
  const tag = `e2e_audit_migpreset_${randomBytes(4).toString("hex")}`;
  const email = `${tag}-admin@example.com`;
  const userId = randomUUID();
  const resolvedLogId = randomUUID();
  const unresolvedLogId = randomUUID();
  const unrelatedLogId = randomUUID();

  await withDb(async (db) => {
    await db.query(
      `INSERT INTO users
        (id, email, password_hash, name, role,
         is_active, must_change_password, preferred_language,
         verification_status)
       VALUES ($1, $2, $3, $4, 'super_admin', true, false, 'en', 'approved')`,
      [userId, email, hashPassword(PASSWORD), `${tag} admin`],
    );
    // Seed two migration-failure toggle rows plus one unrelated row, all
    // attributed to our seeded admin so cleanup is trivial. The unrelated
    // row proves the preset filters it out — without it, a passing test could
    // be hiding a "filter does nothing because nothing else exists" bug.
    await db.query(
      `INSERT INTO activity_logs
        (id, action, description, actor_id, actor_name, metadata)
       VALUES
        ($1, 'migration_failure_resolved', $2, $3, $4, '{}'),
        ($5, 'migration_failure_unresolved', $6, $3, $4, '{}'),
        ($7, 'login', $8, $3, $4, '{}')`,
      [
        resolvedLogId,
        `[${tag}] resolved migration failure`,
        userId,
        `${tag} admin`,
        unresolvedLogId,
        `[${tag}] reopened migration failure`,
        unrelatedLogId,
        `[${tag}] admin signed in`,
      ],
    );
  });

  return {
    tag,
    email,
    userId,
    resolvedLogId,
    unresolvedLogId,
    unrelatedLogId,
  };
}

async function cleanup(s: Pick<SeedResult, "userId" | "email">) {
  await withDb(async (db) => {
    await db
      .query(`DELETE FROM activity_logs WHERE actor_id = $1`, [s.userId])
      .catch(() => {});
    await db
      .query(`DELETE FROM sessions WHERE user_id = $1`, [s.userId])
      .catch(() => {});
    await db.query(`DELETE FROM users WHERE email = $1`, [s.email]);
  });
}

async function login(page: Page, email: string) {
  const loginResp = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!loginResp.ok) {
    throw new Error(
      `login failed: ${loginResp.status} ${await loginResp.text()}`,
    );
  }
  const loginJson = (await loginResp.json()) as { token?: string };
  const token = loginJson.token;
  if (!token) throw new Error("login did not return a token");
  await page.addInitScript((t: string) => {
    window.localStorage.setItem("rahma_token", t);
  }, token);
}

function isAuditListRequest(req: Request): boolean {
  if (req.method() !== "GET") return false;
  const u = new URL(req.url());
  return u.pathname.endsWith("/api/audit");
}

test.describe("audit page: Migration failures preset in Quick filters dropdown", () => {
  let seeded: SeedResult;

  test.beforeEach(async () => {
    seeded = await seed();
  });

  test.afterEach(async () => {
    if (seeded) {
      await cleanup(seeded);
    }
  });

  test("selecting the preset filters the audit log to just migration-failure toggles", async ({
    page,
  }) => {
    await login(page, seeded.email);
    await page.goto("/dashboard/audit");

    const quickFilter = page.getByTestId("audit-quick-filter");
    await expect(quickFilter).toBeVisible();
    await expect(quickFilter).toHaveValue("");

    // Sanity check: with no filter active, all three of our seeded rows
    // are visible (the two migration toggles AND the unrelated login row).
    const resolvedRow = page.getByTestId(`audit-row-${seeded.resolvedLogId}`);
    const unresolvedRow = page.getByTestId(
      `audit-row-${seeded.unresolvedLogId}`,
    );
    const unrelatedRow = page.getByTestId(`audit-row-${seeded.unrelatedLogId}`);
    await expect(resolvedRow).toBeVisible();
    await expect(unresolvedRow).toBeVisible();
    await expect(unrelatedRow).toBeVisible();

    // Select the preset and assert the page sends the expected combined-action
    // request. We compare query params explicitly because the comma in the
    // value gets percent-encoded when serialised into the URL.
    const requestPromise = page.waitForRequest(
      (req) =>
        isAuditListRequest(req) &&
        new URL(req.url()).searchParams.get("action") ===
          "migration_failure_resolved,migration_failure_unresolved",
    );
    await quickFilter.selectOption("migration_failures");
    await requestPromise;

    await expect(quickFilter).toHaveValue("migration_failures");

    // Both migration-toggle rows must remain visible; the unrelated login
    // row must be filtered out by the server-side `action` filter.
    await expect(resolvedRow).toBeVisible();
    await expect(unresolvedRow).toBeVisible();
    await expect(unrelatedRow).toHaveCount(0);

    // The single-action dropdown should reset to "All actions" while the
    // multi-action preset is the source of truth.
    await expect(page.getByTestId("audit-action-filter")).toHaveValue("");

    // Selecting "None" clears the preset and brings the unrelated row back.
    const clearPromise = page.waitForRequest(
      (req) =>
        isAuditListRequest(req) &&
        new URL(req.url()).searchParams.get("action") === null,
    );
    await quickFilter.selectOption("");
    await clearPromise;

    await expect(quickFilter).toHaveValue("");
    await expect(unrelatedRow).toBeVisible();
  });

  test("selecting an unrelated single-action filter overrides the preset", async ({
    page,
  }) => {
    await login(page, seeded.email);
    await page.goto("/dashboard/audit");

    const quickFilter = page.getByTestId("audit-quick-filter");
    const dropdown = page.getByTestId("audit-action-filter");
    await expect(quickFilter).toBeVisible();
    await expect(dropdown).toBeVisible();

    // Activate the preset first, then pick a different single action from
    // the dropdown — the quick-filter must reset to "None" because the
    // dropdown's value is now the single source of truth for the filter.
    await quickFilter.selectOption("migration_failures");
    await expect(quickFilter).toHaveValue("migration_failures");

    await dropdown.selectOption("login");
    await expect(quickFilter).toHaveValue("");
    await expect(dropdown).toHaveValue("login");

    // The migration-failure rows must disappear under the single "login"
    // filter; the seeded login row remains.
    await expect(page.getByTestId(`audit-row-${seeded.unrelatedLogId}`)).toBeVisible();
    await expect(
      page.getByTestId(`audit-row-${seeded.resolvedLogId}`),
    ).toHaveCount(0);
    await expect(
      page.getByTestId(`audit-row-${seeded.unresolvedLogId}`),
    ).toHaveCount(0);
  });
});
