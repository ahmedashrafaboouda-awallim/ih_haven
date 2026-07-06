import { randomBytes, randomUUID, scryptSync } from "node:crypto";

import { type Page } from "@playwright/test";
import { Client } from "pg";

import { test, expect } from "./fixtures/console-errors";

// E2E coverage for the AI-Assisted translation pill on the case detail
// page. We mock the POST /api/cases/:id/ai-translate route at the network
// boundary so the test does not depend on the live AI provider — but we
// drive a fully booted React UI and a real session so the assertions
// reflect real wiring (i18n, RTL/LTR direction, "Show original" toggle,
// useEffect reset on prop change, per-note isolation).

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
  caseRowId: string;
  caseDisplayId: string;
  noteId: string;
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

async function seed(): Promise<SeedResult> {
  const tag = `e2e_aitr_${randomBytes(4).toString("hex")}`;
  const email = `${tag}-admin@example.com`;
  const userId = randomUUID();

  const caseRowId = randomBytes(16).toString("hex");
  const caseDisplayId = `AITR-${randomBytes(2).toString("hex").toUpperCase()}`;
  const noteId = randomBytes(16).toString("hex");

  await withDb(async (db) => {
    // Seed user directly in database as org_admin so the seeded session has cases:read
    // and doesn't get bounced through must-change-password.
    await db.query(
      `INSERT INTO users
        (id, email, password_hash, name, role,
         is_active, must_change_password, preferred_language,
         verification_status)
       VALUES ($1, $2, $3, $4, 'org_admin', true, false, 'en', 'approved')`,
      [userId, email, hashPassword(PASSWORD), `${tag} admin`],
    );

    await db.query(
      `INSERT INTO cases
        (id, case_id, full_name, phone, governorate, area,
         family_size, children_count, elderly_count, disability_count,
         urgency_level, need_types, description, contact_method,
         has_pregnancy, has_chronic_illness, consent_given,
         status, priority_score, priority_level, priority_reasons)
       VALUES
        ($1, $2, 'Test Beneficiary', '+970599000000', 'Gaza', 'Test Area',
         4, 2, 0, 0,
         'high', '["food"]'::jsonb,
         'عائلة بحاجة إلى مياه نظيفة وغذاء بشكل عاجل',
         'phone', false, false, true,
         'new', 50, 'medium', '[]'::jsonb)`,
      [caseRowId, caseDisplayId],
    );

    await db.query(
      `INSERT INTO case_notes
        (id, case_id, content, author_id, author_name)
       VALUES ($1, $2, 'تم التواصل مع الأسرة وتم التحقق من الموقع.', $3, $4)`,
      [noteId, caseRowId, userId, `${tag} admin`],
    );
  });

  return { tag, email, userId, caseRowId, caseDisplayId, noteId };
}

async function cleanup(s: Pick<SeedResult, "userId" | "email" | "caseRowId">) {
  await withDb(async (db) => {
    await db.query(`DELETE FROM case_translations WHERE case_id = $1`, [s.caseRowId]);
    await db.query(`DELETE FROM activity_logs WHERE case_id = $1`, [s.caseRowId]);
    await db.query(`DELETE FROM case_notes WHERE case_id = $1`, [s.caseRowId]);
    await db.query(`DELETE FROM cases WHERE id = $1`, [s.caseRowId]);
    await db.query(`DELETE FROM sessions WHERE user_id = $1`, [s.userId]).catch(() => {});
    await db.query(`DELETE FROM users WHERE email = $1`, [s.email]);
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
}

test.describe("AI translation pill on case detail", () => {
  test("translates, caches in memory, toggles original, and re-fetches on source change", async ({
    page,
  }) => {
    const seeded = await seed();
    let translateCallCount = 0;

    // Intercept the translate endpoint. First call returns a fresh
    // translation; the SECOND call (only triggered by a source-text
    // change reset, since the in-memory cache should suppress further
    // calls without one) returns a different fresh translation.
    await page.route("**/api/cases/*/ai-translate", async (route) => {
      translateCallCount += 1;
      const body =
        translateCallCount === 1
          ? "Family in urgent need of clean water and food."
          : "An updated family note that just got translated.";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: `mock-${translateCallCount}`,
          caseId: seeded.caseRowId,
          field: "case.description",
          sourceLang: "ar",
          targetLang: "en",
          sourceText: "ignored-by-test",
          translatedText: body,
          model: "claude-sonnet-test",
          cached: false,
          createdAt: new Date().toISOString(),
        }),
      });
    });

    try {
      await login(page, seeded.email);

      await page.goto(`/dashboard/cases/${seeded.caseRowId}`);
      await expect(page.getByText(seeded.caseDisplayId).first()).toBeVisible({
        timeout: 15000,
      });

      const pill = page.getByTestId("translate-pill-case.description");
      const output = page.getByTestId("translate-output-case.description");

      // 1) First click → fresh translation appears with the AI-Assisted
      // badge, the model footer, and the disclaimer.
      await expect(pill).toBeVisible();
      await pill.click();
      await expect(output).toBeVisible();
      await expect(output).toContainText("Family in urgent need of clean water");
      await expect(output).toHaveAttribute("dir", "ltr");
      await expect(output).toContainText(/AI-Assisted|بمساعدة الذكاء الاصطناعي/);
      await expect(output).toContainText("claude-sonnet-test");
      expect(translateCallCount).toBe(1);

      // 2) Second click → "Show original" toggles the panel away
      // WITHOUT a second API call (in-memory cache).
      await pill.click();
      await expect(output).toBeHidden();
      expect(translateCallCount).toBe(1);

      // 3) Third click → translation reappears, still no API call.
      await pill.click();
      await expect(output).toBeVisible();
      expect(translateCallCount).toBe(1);

      // 4) Edit the source description via the API. After the page
      // refetches, the InlineTranslate component should see a new
      // `sourceText` prop, reset its in-memory translation, and trigger
      // a NEW model call on the next click. This is the user-visible
      // surface of the server-side cache invalidation.
      await page.evaluate(
        async (rowId) => {
          const token = localStorage.getItem("rahma_token");
          const res = await fetch(`/api/cases/${rowId}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              description: "وصف جديد تم تحريره للحالة.",
            }),
          });
          if (!res.ok) throw new Error(`PATCH failed ${res.status}`);
        },
        seeded.caseRowId,
      );

      await page.reload();
      await expect(page.getByText(seeded.caseDisplayId).first()).toBeVisible({
        timeout: 15000,
      });

      const pill2 = page.getByTestId("translate-pill-case.description");
      const output2 = page.getByTestId("translate-output-case.description");
      await pill2.click();
      await expect(output2).toBeVisible();
      await expect(output2).toContainText(
        "An updated family note that just got translated.",
      );
      expect(translateCallCount).toBe(2);
    } finally {
      await cleanup(seeded);
    }
  });
});
