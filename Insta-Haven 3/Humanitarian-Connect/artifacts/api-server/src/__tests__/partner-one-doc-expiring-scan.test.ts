import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
} from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import {
  PARTNER_ONE_DOC_EXPIRING_ALERT_ACTION,
  runPartnerOneDocExpiringScan,
} from "../lib/partnerOneDocExpiringScan.js";

// Task #238: scheduled scan that warns admins when an approved
// partner's only verification document is past or near its expiry date.
//
// Mirrors the verification-document-flow test setup: real Express
// handlers via supertest against the dev DB, with globalThis.fetch
// mocked so Resend calls are captured locally.

interface CapturedEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  from: string;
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
          from: typeof body.from === "string" ? body.from : "",
        });
      } catch {
        // ignore body parse error
      }
      return new Response(JSON.stringify({ id: "test-msg-id" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.startsWith("https://verify-docs.test.local/")) {
      return new Response(null, {
        status: 200,
        headers: {
          "content-type": "application/pdf",
          "content-length": "1024",
        },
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

const TEST_TAG = `one-doc-exp-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdPartnerIds: string[] = [];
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

async function silenceOtherAdmins(allowedIds: string[]) {
  const rows = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(inArray(usersTable.role, ["super_admin", "org_admin"]));
  const targets = rows.map((r) => r.id).filter((id) => !allowedIds.includes(id));
  if (targets.length === 0) return;
  await db
    .update(usersTable)
    .set({
      notificationPreferences: JSON.stringify({
        partner_one_doc_expiring: false,
        partner_one_document: false,
        partner_no_documents: false,
        audit_alert: false,
      }),
      updatedAt: new Date(),
    })
    .where(inArray(usersTable.id, targets));
}

async function restorePreExistingAdmins() {
  for (const [id, prefs] of preExistingAdminPrefs) {
    await db
      .update(usersTable)
      .set({ notificationPreferences: prefs, updatedAt: new Date() })
      .where(eq(usersTable.id, id));
  }
}

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreatePartnerInput {
  label: string;
  verificationStatus?: "pending" | "approved" | "rejected";
  isActive?: boolean;
  verificationDocuments?: Array<{
    url: string;
    filename?: string;
    contentType?: string;
    size?: number | null;
    expiresAt?: string | null;
  }>;
}

async function createPartner(input: CreatePartnerInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test Partner ${input.label}`,
    role: "org_admin",
    isActive: input.isActive ?? true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    partnerType: "ngo",
    verificationStatus: input.verificationStatus ?? "approved",
    organizationName: `Org ${input.label}`,
    verificationDocuments: input.verificationDocuments
      ? JSON.stringify(input.verificationDocuments)
      : "[]",
  });
  createdUserIds.push(id);
  createdPartnerIds.push(id);
  return { id, email, password };
}

interface CreateAdminInput {
  label: string;
  notificationPreferences?: Record<string, boolean>;
}

async function createAdmin(input: CreateAdminInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test Admin ${input.label}`,
    role: "super_admin",
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify(input.notificationPreferences ?? {}),
    verificationStatus: "approved",
  });
  createdUserIds.push(id);
  return { id, email, password };
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

function expiringAlertsTo(email: string): CapturedEmail[] {
  return captured.filter(
    (e) =>
      e.to === email &&
      (/only verification document/.test(e.subject) ||
        /وثيقة التحقّق الوحيدة/.test(e.subject)),
  );
}

beforeAll(async () => {
  installFetchMock();
  await snapshotPreExistingAdmins();
});

afterAll(async () => {
  restoreFetch();
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const allTestIds = Array.from(
    new Set([...createdUserIds, ...tagged.map((r) => r.id)]),
  );
  if (allTestIds.length > 0) {
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, allTestIds));
    // Also clear scan-emitted logs (actorId = null) referencing test partners.
    const allRows = await db
      .select({ id: activityLogsTable.id, metadata: activityLogsTable.metadata, action: activityLogsTable.action })
      .from(activityLogsTable)
      .where(
        inArray(activityLogsTable.action, [
          PARTNER_ONE_DOC_EXPIRING_ALERT_ACTION,
          "partner_one_doc_expiring_scan",
        ]),
      );
    const toDelete: string[] = [];
    for (const row of allRows) {
      if (!row.metadata) continue;
      try {
        const parsed = JSON.parse(row.metadata) as { partnerId?: string };
        if (parsed?.partnerId && allTestIds.includes(parsed.partnerId)) {
          toDelete.push(row.id);
        } else if (row.action === "partner_one_doc_expiring_scan") {
          // Scan summary rows are not test-specific; drop them anyway since
          // we created them while scanning a test-only DB state.
          toDelete.push(row.id);
        }
      } catch {
        // ignore
      }
    }
    if (toDelete.length > 0) {
      await db.delete(activityLogsTable).where(inArray(activityLogsTable.id, toDelete));
    }
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, allTestIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
  await restorePreExistingAdmins();
});

beforeEach(async () => {
  captured.length = 0;
  // Tests in this file share a single dev DB. Deactivate any partners
  // created by previous tests so the scan doesn't pick them up and
  // generate cross-test alerts. Admins are left active so they remain
  // candidates for receiving alerts in subsequent tests (the
  // `silenceOtherAdmins` helper still mutes them per-test).
  if (createdPartnerIds.length > 0) {
    await db
      .update(usersTable)
      .set({ isActive: false, updatedAt: new Date() })
      .where(inArray(usersTable.id, createdPartnerIds));
  }
});

function isoInDays(now: Date, days: number): string {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

describe("partner one-doc-expiring scan", () => {
  it("alerts admins when an approved partner's only document is within the warning window", async () => {
    const admin = await createAdmin({ label: "alert" });
    await silenceOtherAdmins([admin.id]);
    const now = new Date("2026-04-27T00:00:00Z");
    const partner = await createPartner({
      label: "warn",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/license.pdf",
          filename: "license.pdf",
          contentType: "application/pdf",
          // 10 days from "now" — well within the 30-day window.
          expiresAt: isoInDays(now, 10),
        },
      ],
    });

    const result = await runPartnerOneDocExpiringScan({ now });

    expect(result.alertsSent).toBe(1);
    expect(result.alertsSkippedAlreadyNotified).toBe(0);
    const alerts = expiringAlertsTo(admin.email);
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(alerts[0]?.subject).toMatch(/expiring soon/i);
    expect(alerts[0]?.text).toContain("expires in 10 day");

    // Activity log row recorded.
    const logs = await db
      .select()
      .from(activityLogsTable)
      .where(eq(activityLogsTable.action, PARTNER_ONE_DOC_EXPIRING_ALERT_ACTION));
    const ours = logs.filter((l) => l.metadata?.includes(partner.id));
    expect(ours.length).toBe(1);
  });

  it("is idempotent — a second scan does not re-send the same alert", async () => {
    const admin = await createAdmin({ label: "idem" });
    await silenceOtherAdmins([admin.id]);
    const now = new Date("2026-05-01T00:00:00Z");
    await createPartner({
      label: "once",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/permit.pdf",
          filename: "permit.pdf",
          contentType: "application/pdf",
          expiresAt: isoInDays(now, 5),
        },
      ],
    });

    const first = await runPartnerOneDocExpiringScan({ now });
    expect(first.alertsSent).toBeGreaterThanOrEqual(1);
    captured.length = 0;

    const second = await runPartnerOneDocExpiringScan({ now });
    expect(second.alertsSent).toBe(0);
    expect(second.alertsSkippedAlreadyNotified).toBeGreaterThanOrEqual(1);
    expect(expiringAlertsTo(admin.email)).toHaveLength(0);
  });

  it("flags past-expiry documents with the expired wording", async () => {
    const admin = await createAdmin({ label: "past" });
    await silenceOtherAdmins([admin.id]);
    const now = new Date("2026-06-01T00:00:00Z");
    await createPartner({
      label: "past",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/old.pdf",
          filename: "old.pdf",
          contentType: "application/pdf",
          expiresAt: isoInDays(now, -3),
        },
      ],
    });

    const result = await runPartnerOneDocExpiringScan({ now });

    expect(result.alertsSent).toBeGreaterThanOrEqual(1);
    const alerts = expiringAlertsTo(admin.email);
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(alerts[0]?.subject).toMatch(/has expired/i);
    expect(alerts[0]?.text).toContain("expired 3 day");
  });

  it("skips partners with two or more documents", async () => {
    const admin = await createAdmin({ label: "two" });
    await silenceOtherAdmins([admin.id]);
    const now = new Date("2026-07-01T00:00:00Z");
    await createPartner({
      label: "two-docs",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/a.pdf",
          filename: "a.pdf",
          contentType: "application/pdf",
          expiresAt: isoInDays(now, 5),
        },
        {
          url: "https://verify-docs.test.local/b.pdf",
          filename: "b.pdf",
          contentType: "application/pdf",
          expiresAt: isoInDays(now, 7),
        },
      ],
    });

    const result = await runPartnerOneDocExpiringScan({ now });

    expect(result.alertsSent).toBe(0);
    expect(expiringAlertsTo(admin.email)).toHaveLength(0);
  });

  it("skips when the only doc has no expiry recorded", async () => {
    const admin = await createAdmin({ label: "noexp" });
    await silenceOtherAdmins([admin.id]);
    const now = new Date("2026-08-01T00:00:00Z");
    await createPartner({
      label: "noexp",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/perm.pdf",
          filename: "perm.pdf",
          contentType: "application/pdf",
        },
      ],
    });

    const result = await runPartnerOneDocExpiringScan({ now });

    expect(result.alertsSent).toBe(0);
    expect(expiringAlertsTo(admin.email)).toHaveLength(0);
  });

  it("skips when the doc expires beyond the warning window", async () => {
    const admin = await createAdmin({ label: "far" });
    await silenceOtherAdmins([admin.id]);
    const now = new Date("2026-09-01T00:00:00Z");
    await createPartner({
      label: "far",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/far.pdf",
          filename: "far.pdf",
          contentType: "application/pdf",
          expiresAt: isoInDays(now, 90),
        },
      ],
    });

    const result = await runPartnerOneDocExpiringScan({ now });

    expect(result.alertsSent).toBe(0);
    expect(expiringAlertsTo(admin.email)).toHaveLength(0);
  });

  it("skips admins who opted out of partner_one_doc_expiring", async () => {
    const optedOut = await createAdmin({
      label: "out",
      notificationPreferences: { partner_one_doc_expiring: false },
    });
    await silenceOtherAdmins([optedOut.id]);
    const now = new Date("2026-10-01T00:00:00Z");
    await createPartner({
      label: "opt",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/opt.pdf",
          filename: "opt.pdf",
          contentType: "application/pdf",
          expiresAt: isoInDays(now, 7),
        },
      ],
    });

    await runPartnerOneDocExpiringScan({ now });

    expect(expiringAlertsTo(optedOut.email)).toHaveLength(0);
  });

  it("does not burn idempotency when zero admins are subscribed — re-alerts once an admin opts back in", async () => {
    const admin = await createAdmin({
      label: "rejoin",
      notificationPreferences: { partner_one_doc_expiring: false },
    });
    const now = new Date("2026-10-15T00:00:00Z");
    const partner = await createPartner({
      label: "rejoin",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/rejoin.pdf",
          filename: "rejoin.pdf",
          contentType: "application/pdf",
          expiresAt: isoInDays(now, 5),
        },
      ],
    });
    // Test partners share role=org_admin (matching the existing
    // verification-document-flow test pattern), so the recipient query
    // for admin alerts treats them like any other admin. Silence them
    // alongside the rest so the only notification toggle in play is
    // the rejoin admin's.
    await silenceOtherAdmins([admin.id]);
    await db
      .update(usersTable)
      .set({
        notificationPreferences: JSON.stringify({ partner_one_doc_expiring: false }),
        updatedAt: new Date(),
      })
      .where(eq(usersTable.id, partner.id));

    // First scan: nobody is subscribed → no email and crucially no
    // activity-log row, so future scans can still alert.
    const first = await runPartnerOneDocExpiringScan({ now });
    expect(first.alertsSent).toBe(0);
    expect(expiringAlertsTo(admin.email)).toHaveLength(0);
    const logsAfterFirst = await db
      .select()
      .from(activityLogsTable)
      .where(eq(activityLogsTable.action, PARTNER_ONE_DOC_EXPIRING_ALERT_ACTION));
    expect(logsAfterFirst.some((l) => l.metadata?.includes(partner.id))).toBe(false);

    // Admin re-enables the toggle. Re-running the scan should now fire.
    await db
      .update(usersTable)
      .set({
        notificationPreferences: JSON.stringify({ partner_one_doc_expiring: true }),
        updatedAt: new Date(),
      })
      .where(eq(usersTable.id, admin.id));

    const second = await runPartnerOneDocExpiringScan({ now });
    expect(second.alertsSent).toBeGreaterThanOrEqual(1);
    expect(expiringAlertsTo(admin.email).length).toBeGreaterThanOrEqual(1);
  });

  it("skips non-approved partners", async () => {
    const admin = await createAdmin({ label: "pending" });
    await silenceOtherAdmins([admin.id]);
    const now = new Date("2026-11-01T00:00:00Z");
    await createPartner({
      label: "pending",
      verificationStatus: "pending",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/pending.pdf",
          filename: "pending.pdf",
          contentType: "application/pdf",
          expiresAt: isoInDays(now, 5),
        },
      ],
    });

    const result = await runPartnerOneDocExpiringScan({ now });

    expect(result.alertsSent).toBe(0);
    expect(expiringAlertsTo(admin.email)).toHaveLength(0);
  });

  it("re-alerts when the doc URL changes (renewal upload) — fresh idempotency key", async () => {
    const admin = await createAdmin({ label: "renew" });
    await silenceOtherAdmins([admin.id]);
    const now = new Date("2026-12-01T00:00:00Z");
    const partner = await createPartner({
      label: "renew",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/old-license.pdf",
          filename: "old-license.pdf",
          contentType: "application/pdf",
          expiresAt: isoInDays(now, 5),
        },
      ],
    });

    const first = await runPartnerOneDocExpiringScan({ now });
    expect(first.alertsSent).toBeGreaterThanOrEqual(1);
    captured.length = 0;

    // Simulate the partner uploading a renewal: same single-doc state but
    // different URL + different expiry date.
    const futureExpiry = isoInDays(now, 20);
    await db
      .update(usersTable)
      .set({
        verificationDocuments: JSON.stringify([
          {
            url: "https://verify-docs.test.local/new-license.pdf",
            filename: "new-license.pdf",
            contentType: "application/pdf",
            expiresAt: futureExpiry,
          },
        ]),
        updatedAt: new Date(),
      })
      .where(eq(usersTable.id, partner.id));

    const second = await runPartnerOneDocExpiringScan({ now });
    expect(second.alertsSent).toBeGreaterThanOrEqual(1);
    expect(expiringAlertsTo(admin.email).length).toBeGreaterThanOrEqual(1);
  });
});

describe("PATCH /api/users/me/verification-documents/:index", () => {
  it("updates the document expiry and records an activity log row", async () => {
    const partner = await createPartner({
      label: "patch",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/license.pdf",
          filename: "license.pdf",
          contentType: "application/pdf",
        },
      ],
    });
    const token = await loginAs(partner.email, partner.password);
    const expiresAt = "2026-12-31T00:00:00.000Z";

    const res = await request(app)
      .patch("/api/users/me/verification-documents/0")
      .set("Authorization", `Bearer ${token}`)
      .send({ expiresAt });

    expect(res.status).toBe(200);
    expect(res.body.verificationDocuments).toHaveLength(1);
    expect(res.body.verificationDocuments[0].expiresAt).toBe(expiresAt);

    const [row] = await db.select().from(usersTable).where(eq(usersTable.id, partner.id));
    const stored = JSON.parse(row!.verificationDocuments || "[]") as Array<{ expiresAt?: string }>;
    expect(stored[0]?.expiresAt).toBe(expiresAt);

    const logs = await db
      .select()
      .from(activityLogsTable)
      .where(eq(activityLogsTable.actorId, partner.id));
    expect(logs.some((l) => l.action === "verification_document_expiry_updated")).toBe(true);
  });

  it("clears the expiry when expiresAt is null", async () => {
    const partner = await createPartner({
      label: "clear",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/file.pdf",
          filename: "file.pdf",
          contentType: "application/pdf",
          expiresAt: "2026-12-31T00:00:00.000Z",
        },
      ],
    });
    const token = await loginAs(partner.email, partner.password);

    const res = await request(app)
      .patch("/api/users/me/verification-documents/0")
      .set("Authorization", `Bearer ${token}`)
      .send({ expiresAt: null });

    expect(res.status).toBe(200);
    expect(res.body.verificationDocuments[0].expiresAt).toBeNull();
  });

  it("rejects invalid date strings with 400", async () => {
    const partner = await createPartner({
      label: "bad",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/x.pdf",
          filename: "x.pdf",
          contentType: "application/pdf",
        },
      ],
    });
    const token = await loginAs(partner.email, partner.password);

    const res = await request(app)
      .patch("/api/users/me/verification-documents/0")
      .set("Authorization", `Bearer ${token}`)
      .send({ expiresAt: "not-a-date" });

    expect(res.status).toBe(400);
  });

  it("rejects non-partner accounts with 403", async () => {
    const admin = await createAdmin({ label: "non-partner" });
    const token = await loginAs(admin.email, admin.password);

    const res = await request(app)
      .patch("/api/users/me/verification-documents/0")
      .set("Authorization", `Bearer ${token}`)
      .send({ expiresAt: null });

    expect(res.status).toBe(403);
  });

  it("returns 404 for an out-of-range index", async () => {
    const partner = await createPartner({
      label: "404",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/y.pdf",
          filename: "y.pdf",
          contentType: "application/pdf",
        },
      ],
    });
    const token = await loginAs(partner.email, partner.password);

    const res = await request(app)
      .patch("/api/users/me/verification-documents/5")
      .set("Authorization", `Bearer ${token}`)
      .send({ expiresAt: null });

    expect(res.status).toBe(404);
  });
});
