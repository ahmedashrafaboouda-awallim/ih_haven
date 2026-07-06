import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import { db, usersTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import { hashPassword } from "../lib/auth.js";
import { notifyAdminsOfStaleSchemaDeploy } from "../lib/notifications.js";

// ---------------------------------------------------------------------------
// Confirms that the stale-schema deploy alert path still works end-to-end:
// the alert dispatched from `index.ts` when the migration verifier throws
// at startup must reach opted-in admins out-of-band, name the failing
// artifact, include the expected vs. applied counts, and link to the
// recovery runbook.
//
// We exercise the helper directly (rather than booting a fresh process)
// because the verifier itself is covered by `verify-migrations.test.ts`;
// what's at risk here is the hand-off between the catch block in
// `artifacts/api-server/src/index.ts` and `notifyAdminsOfStaleSchemaDeploy`.
// ---------------------------------------------------------------------------

interface CapturedEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

const captured: CapturedEmail[] = [];
let originalFetch: typeof globalThis.fetch | undefined;

function urlOf(input: Parameters<typeof globalThis.fetch>[0]): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return (input as Request).url;
}

function installFetchMock() {
  originalFetch = globalThis.fetch;
  const mockFetch: typeof globalThis.fetch = async (input, init) => {
    const url = urlOf(input);
    if (url.startsWith("https://api.resend.com")) {
      try {
        const rawBody = init?.body;
        const body = typeof rawBody === "string" ? JSON.parse(rawBody) : {};
        captured.push({
          to: String(body.to ?? ""),
          subject: String(body.subject ?? ""),
          html: typeof body.html === "string" ? body.html : "",
          text: typeof body.text === "string" ? body.text : "",
        });
      } catch {
        // ignore parse failures — the assertions below would fail anyway
      }
      return new Response(JSON.stringify({ id: "test-msg-id" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (originalFetch) return originalFetch(input, init);
    throw new Error(`Unexpected fetch in test: ${url}`);
  };
  globalThis.fetch = vi.fn(mockFetch) as typeof globalThis.fetch;
}

function restoreFetch() {
  if (originalFetch) globalThis.fetch = originalFetch;
}

const TEST_TAG = `stale-schema-alert-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const preExistingAdminPrefs = new Map<string, string>();

async function snapshotPreExistingAdmins() {
  const rows = await db
    .select({ id: usersTable.id, prefs: usersTable.notificationPreferences })
    .from(usersTable)
    .where(inArray(usersTable.role, ["super_admin", "org_admin"]));
  preExistingAdminPrefs.clear();
  for (const row of rows) {
    preExistingAdminPrefs.set(row.id, row.prefs);
  }
}

// Silence any pre-existing admins so they don't receive test alerts. Tests
// create their own admins after this hook with explicit prefs.
async function silenceAllExistingAdmins() {
  await db
    .update(usersTable)
    .set({
      notificationPreferences: JSON.stringify({ stale_schema_alert: false }),
      updatedAt: new Date(),
    })
    .where(inArray(usersTable.role, ["super_admin", "org_admin"]));
}

async function restorePreExistingAdmins() {
  for (const [id, prefs] of preExistingAdminPrefs) {
    await db
      .update(usersTable)
      .set({ notificationPreferences: prefs, updatedAt: new Date() })
      .where(inArray(usersTable.id, [id]));
  }
}

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateAdminInput {
  role: "super_admin" | "org_admin";
  preferredLanguage?: "en" | "ar";
  notificationPreferences?: Record<string, boolean>;
}

async function createAdmin(input: CreateAdminInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.role);
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${input.role}`,
    role: input.role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword("Password123!"),
    preferredLanguage: input.preferredLanguage ?? "en",
    notificationPreferences: JSON.stringify(input.notificationPreferences ?? {}),
    verificationStatus: "approved",
  });
  createdUserIds.push(id);
  return { id, email };
}

beforeAll(async () => {
  installFetchMock();
  await snapshotPreExistingAdmins();
});

afterAll(async () => {
  restoreFetch();
  if (createdUserIds.length > 0) {
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
  await restorePreExistingAdmins();
});

beforeEach(async () => {
  captured.length = 0;
  await silenceAllExistingAdmins();
});

function staleSchemaAlertsTo(email: string): CapturedEmail[] {
  return captured.filter((e) => e.to === email);
}

describe("notifyAdminsOfStaleSchemaDeploy", () => {
  it("emails opted-in admins with the artifact name, counts, and runbook link", async () => {
    const optedIn = await createAdmin({
      role: "super_admin",
      // No prefs set at all — opt-out is explicit `false`, so default-on
      // applies and this admin should still receive the alert.
    });
    const optedInExplicit = await createAdmin({
      role: "org_admin",
      notificationPreferences: { stale_schema_alert: true },
    });
    const optedOut = await createAdmin({
      role: "super_admin",
      notificationPreferences: { stale_schema_alert: false },
    });

    await notifyAdminsOfStaleSchemaDeploy({
      artifact: "api-server",
      reason: "ledger_mismatch",
      expectedMigrationCount: 42,
      appliedMigrationCount: 41,
      errorMessage:
        "Database migration ledger does not match the bundled migration files: expected exactly 42 applied migration(s), found 41.",
      occurredAt: new Date("2026-04-01T12:00:00Z"),
    });

    const recipients = captured.map((e) => e.to).sort();
    expect(recipients).toEqual([optedIn.email, optedInExplicit.email].sort());
    expect(recipients).not.toContain(optedOut.email);

    const sample = staleSchemaAlertsTo(optedIn.email)[0]!;
    expect(sample.subject).toBe(
      "Deploy alert: stale database schema on api-server",
    );
    // The body must surface the expected vs. applied counts so an admin
    // reading the email knows immediately whether the deploy was short
    // or long on migrations.
    expect(sample.html).toContain("Expected migrations:</strong> 42");
    expect(sample.html).toContain("Applied migrations:</strong> 41");
    expect(sample.text).toContain("Expected migrations: 42");
    expect(sample.text).toContain("Applied migrations: 41");
    // And the recovery runbook link.
    expect(sample.html).toContain("RUNBOOKS/stale-schema-deploy.md");
    expect(sample.text).toContain("RUNBOOKS/stale-schema-deploy.md");
  });

  it("excludes inactive admins and non-admin roles even when their preference is on", async () => {
    const optedIn = await createAdmin({
      role: "super_admin",
      notificationPreferences: { stale_schema_alert: true },
    });
    // Insert an inactive admin and a non-admin manually (createAdmin
    // forces isActive=true and the admin roles).
    const inactiveId = crypto.randomUUID();
    const inactiveEmail = makeEmail("inactive");
    await db.insert(usersTable).values({
      id: inactiveId,
      email: inactiveEmail,
      name: "Inactive admin",
      role: "super_admin",
      isActive: false,
      mustChangePassword: false,
      passwordHash: hashPassword("Password123!"),
      preferredLanguage: "en",
      notificationPreferences: JSON.stringify({ stale_schema_alert: true }),
      verificationStatus: "approved",
    });
    createdUserIds.push(inactiveId);

    const fieldOfficerId = crypto.randomUUID();
    const fieldOfficerEmail = makeEmail("field");
    await db.insert(usersTable).values({
      id: fieldOfficerId,
      email: fieldOfficerEmail,
      name: "Field officer",
      role: "field_officer",
      isActive: true,
      mustChangePassword: false,
      passwordHash: hashPassword("Password123!"),
      preferredLanguage: "en",
      notificationPreferences: JSON.stringify({ stale_schema_alert: true }),
      verificationStatus: "approved",
    });
    createdUserIds.push(fieldOfficerId);

    await notifyAdminsOfStaleSchemaDeploy({
      artifact: "api-server",
      reason: "hash_mismatch",
      expectedMigrationCount: 42,
      appliedMigrationCount: 42,
      errorMessage: "hash mismatch on tag 0007_foo",
      occurredAt: new Date(),
    });

    const recipients = captured.map((e) => e.to);
    expect(recipients).toEqual([optedIn.email]);
    expect(recipients).not.toContain(inactiveEmail);
    expect(recipients).not.toContain(fieldOfficerEmail);
    // Hash mismatch reason should appear in the body.
    expect(captured[0]?.html).toContain("hash");
  });

  it("renders an Arabic alert for admins who prefer Arabic", async () => {
    const arabicAdmin = await createAdmin({
      role: "org_admin",
      preferredLanguage: "ar",
      notificationPreferences: { stale_schema_alert: true },
    });

    await notifyAdminsOfStaleSchemaDeploy({
      artifact: "api-server",
      reason: "migration_apply_failed",
      expectedMigrationCount: 42,
      appliedMigrationCount: null,
      errorMessage: "syntax error in 0099_broken.sql",
      occurredAt: new Date(),
    });

    const sample = staleSchemaAlertsTo(arabicAdmin.email)[0]!;
    expect(sample.subject).toContain("تنبيه نشر");
    expect(sample.subject).toContain("api-server");
    // When applied count is unknown the body should omit that line
    // rather than render `null`.
    expect(sample.text).not.toContain("null");
    expect(sample.html).not.toContain("null");
  });
});
