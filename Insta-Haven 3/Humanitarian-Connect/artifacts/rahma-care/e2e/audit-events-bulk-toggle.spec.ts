import { randomBytes, randomUUID, scryptSync } from "node:crypto";

import { type Page, type Request } from "@playwright/test";
import { Client } from "pg";

import { test, expect } from "./fixtures/console-errors";

// E2E coverage for the "Mute all" / "Enable all" bulk-toggle buttons in the
// audit-event subscriptions card on /dashboard/settings.
//
// The buttons are the only place in the UI that send a single PATCH body
// containing EVERY `audit_alert:<event>` key at once. These tests drive a
// fully booted React UI against a live API so we catch regressions in:
//   - the data-testids the buttons and per-event switches expose,
//   - the disabled state of the bulk buttons (mutually exclusive with the
//     current "all on" / "all off" state),
//   - the request body actually sent by the bulk handler — i.e. that the
//     handler doesn't fall back to one-PATCH-per-event or accidentally
//     omit keys that are already in the desired state.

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
}

// Mirrors lib/auth.ts hashPassword: scrypt with a per-user salt, joined by
// a colon. Seeding via SQL avoids the public /auth/register endpoint, which
// is for partner registrations and demands organizationName/partnerType/etc.
function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

async function seed(): Promise<SeedResult> {
  const tag = `e2e_audit_bulk_${randomBytes(4).toString("hex")}`;
  const email = `${tag}-admin@example.com`;
  const userId = randomUUID();

  await withDb(async (db) => {
    // notification_preferences is left as the row default ("{}") so every
    // audit event toggle starts in the enabled state and the bulk Mute/
    // Enable buttons land in the expected initial disabled/enabled config.
    await db.query(
      `INSERT INTO users
        (id, email, password_hash, name, role,
         is_active, must_change_password, preferred_language,
         verification_status)
       VALUES ($1, $2, $3, $4, 'org_admin', true, false, 'en', 'approved')`,
      [userId, email, hashPassword(PASSWORD), `${tag} admin`],
    );
  });

  return { tag, email, userId };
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
  // Authenticate against the API directly and pre-seed localStorage with
  // the resulting bearer token. This skips the dashboard landing page —
  // some unrelated widgets there can race with the seeded user state and
  // throw a React render error that masks the audit-event card we're
  // actually testing. The page itself only needs `rahma_token` set when
  // it boots, so a one-shot init script is enough.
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

const PATCH_PATH = "/api/auth/me/notification-preferences";

function isPrefsPatch(req: Request): boolean {
  return req.method() === "PATCH" && req.url().endsWith(PATCH_PATH);
}

async function readAuditEventActions(page: Page): Promise<string[]> {
  const switches = page.locator('[data-testid^="switch-audit-"]');
  // Wait for the audit subscriptions card to populate before we sample
  // the per-event switches.
  await expect
    .poll(async () => switches.count(), { timeout: 15_000 })
    .toBeGreaterThan(0);
  const testids = await switches.evaluateAll((els) =>
    els.map((el) => el.getAttribute("data-testid") ?? ""),
  );
  return testids
    .map((id) => id.replace(/^switch-audit-/, ""))
    .filter((s) => s.length > 0);
}

async function expectAllSwitchesState(
  page: Page,
  actions: string[],
  state: "checked" | "unchecked",
) {
  for (const action of actions) {
    await expect(
      page.getByTestId(`switch-audit-${action}`),
      `switch-audit-${action} should be ${state}`,
    ).toHaveAttribute("data-state", state);
  }
}

test.describe("audit-event subscriptions: Mute all / Enable all bulk toggle", () => {
  let seeded: SeedResult;

  test.beforeEach(async () => {
    seeded = await seed();
  });

  test.afterEach(async () => {
    if (seeded) {
      await cleanup(seeded);
    }
  });

  test('"Mute all" disables every switch with a single PATCH carrying every audit_alert:<event> key set to false', async ({
    page,
  }) => {
    await login(page, seeded.email);
    await page.goto("/dashboard/settings");

    const card = page.getByTestId("audit-event-subscriptions");
    await expect(card).toBeVisible();

    const actions = await readAuditEventActions(page);
    expect(actions.length).toBeGreaterThan(0);

    // Sanity: with a fresh user every switch starts checked, so "Enable
    // all" must be disabled and "Mute all" must be the active button.
    await expectAllSwitchesState(page, actions, "checked");
    const muteAll = page.getByTestId("audit-events-mute-all");
    const enableAll = page.getByTestId("audit-events-enable-all");
    await expect(muteAll).toBeEnabled();
    await expect(enableAll).toBeDisabled();

    // Track every PATCH the page fires while we click the bulk button so
    // we can prove it sends exactly ONE request — not one per event.
    const patches: Request[] = [];
    const onRequest = (req: Request) => {
      if (isPrefsPatch(req)) patches.push(req);
    };
    page.on("request", onRequest);

    const patchPromise = page.waitForRequest(isPrefsPatch);
    await muteAll.click();
    const patch = await patchPromise;

    const body = JSON.parse(patch.postData() ?? "{}") as Record<string, unknown>;
    const expectedKeys = actions.map((a) => `audit_alert:${a}`).sort();
    expect(Object.keys(body).sort()).toEqual(expectedKeys);
    for (const key of expectedKeys) {
      expect(body[key]).toBe(false);
    }
    // Master `audit_alert` toggle must NOT be in the bulk body — the bulk
    // buttons only flip per-event subscriptions.
    expect(body).not.toHaveProperty("audit_alert");

    // After the response, every per-event switch should flip to
    // unchecked. We poll because state updates after the network round-trip.
    await expectAllSwitchesState(page, actions, "unchecked");

    // The bulk buttons swap their disabled state once everything is off.
    await expect(muteAll).toBeDisabled();
    await expect(enableAll).toBeEnabled();

    // Give the page one extra tick to fire any spurious follow-up PATCH
    // requests (e.g. a per-event handler reacting to the bulk update).
    await page.waitForTimeout(500);
    page.off("request", onRequest);
    expect(
      patches.length,
      `expected exactly one PATCH for the bulk mute, got ${patches.length}`,
    ).toBe(1);
  });

  test('"Enable all" turns every switch back on with a single PATCH carrying every audit_alert:<event> key set to true', async ({
    page,
  }) => {
    await login(page, seeded.email);
    await page.goto("/dashboard/settings");

    const card = page.getByTestId("audit-event-subscriptions");
    await expect(card).toBeVisible();

    const actions = await readAuditEventActions(page);
    expect(actions.length).toBeGreaterThan(0);

    // Drive the page into the "all off" state via the Mute all button
    // first — this is the precondition under which Enable all is the
    // bulk button users actually click.
    const muteAll = page.getByTestId("audit-events-mute-all");
    const enableAll = page.getByTestId("audit-events-enable-all");
    await expect(muteAll).toBeEnabled();
    {
      const patchPromise = page.waitForRequest(isPrefsPatch);
      await muteAll.click();
      await patchPromise;
    }
    await expectAllSwitchesState(page, actions, "unchecked");
    await expect(enableAll).toBeEnabled();
    await expect(muteAll).toBeDisabled();

    // Now exercise the Enable all flow and capture its PATCH separately.
    const patches: Request[] = [];
    const onRequest = (req: Request) => {
      if (isPrefsPatch(req)) patches.push(req);
    };
    page.on("request", onRequest);

    const patchPromise = page.waitForRequest(isPrefsPatch);
    await enableAll.click();
    const patch = await patchPromise;

    const body = JSON.parse(patch.postData() ?? "{}") as Record<string, unknown>;
    const expectedKeys = actions.map((a) => `audit_alert:${a}`).sort();
    expect(Object.keys(body).sort()).toEqual(expectedKeys);
    for (const key of expectedKeys) {
      expect(body[key]).toBe(true);
    }
    expect(body).not.toHaveProperty("audit_alert");

    await expectAllSwitchesState(page, actions, "checked");
    await expect(enableAll).toBeDisabled();
    await expect(muteAll).toBeEnabled();

    await page.waitForTimeout(500);
    page.off("request", onRequest);
    expect(
      patches.length,
      `expected exactly one PATCH for the bulk enable, got ${patches.length}`,
    ).toBe(1);
  });
});
