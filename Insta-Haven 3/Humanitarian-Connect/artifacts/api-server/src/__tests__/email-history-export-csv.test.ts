import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  emailDeliveriesTable,
} from "@workspace/db";
import { inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ---------------------------------------------------------------------------
// End-to-end coverage for GET /api/users/email-deliveries-export.csv
//
// The previous "Download CSV" affordance lived inside each EmailFailureRow
// drill-down and called /users/{id}/email-deliveries — so the resulting
// file only ever contained rows for a single partner, and even there the
// upstream listFailedDeliveries view collapses (recipient, kind) into the
// most recent attempt. Audits often need every send attempt across all
// partners in one file. This test seeds multiple partners with several
// attempts each (mix of sent + failed), then exercises the new dashboard-
// level export to assert that:
//
//   - every seeded attempt appears (no DISTINCT ON collapse)
//   - the rows are joined with the partner's name + organisation so the
//     CSV is human-readable without further lookups
//   - status / from / to query filters narrow the file
//   - the response carries text/csv with a download disposition
//   - non-admin callers without users:read are forbidden (403)
// ---------------------------------------------------------------------------

const TEST_TAG = `email-export-test-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdDeliveryIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  role: "super_admin" | "org_admin" | "applicant" | "auditor";
  organizationName?: string;
  name?: string;
}

async function createUser(input: CreateUserInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.role);
  await db.insert(usersTable).values({
    id,
    email,
    name: input.name ?? `Export Test ${input.role}`,
    role: input.role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword("Password123!"),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: "approved",
    organizationName: input.organizationName ?? null,
  });
  createdUserIds.push(id);
  return { id, email, name: input.name ?? `Export Test ${input.role}` };
}

async function loginAs(email: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({
    email,
    password: "Password123!",
  });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

interface SeedAttempt {
  targetUserId: string;
  recipientEmail: string;
  status: "sent" | "failed";
  attempts: number;
  lastAttemptAt: Date;
  lastError?: string | null;
  lastErrorStatus?: number | null;
  kind?: "registration_approved" | "registration_rejected";
}

async function seedAttempt(input: SeedAttempt): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(emailDeliveriesTable).values({
    id,
    targetUserId: input.targetUserId,
    kind: input.kind ?? "registration_approved",
    recipientEmail: input.recipientEmail,
    subject: input.kind === "registration_rejected" ? "Rejection email" : "Approval email",
    language: "en",
    status: input.status,
    attempts: input.attempts,
    lastError: input.lastError ?? null,
    lastErrorStatus: input.lastErrorStatus ?? null,
    lastAttemptAt: input.lastAttemptAt,
  });
  createdDeliveryIds.push(id);
  return id;
}

afterAll(async () => {
  if (createdDeliveryIds.length > 0) {
    await db
      .delete(emailDeliveriesTable)
      .where(inArray(emailDeliveriesTable.id, createdDeliveryIds));
  }
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const allTestIds = Array.from(
    new Set([...createdUserIds, ...tagged.map((r) => r.id)]),
  );
  if (allTestIds.length > 0) {
    await db
      .delete(emailDeliveriesTable)
      .where(inArray(emailDeliveriesTable.targetUserId, allTestIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
});

interface ParsedRow {
  timestamp: string;
  kind: string;
  status: string;
  attempts: string;
  recipient: string;
  partner_name: string;
  partner_organization: string;
  target_user_id: string;
  subject: string;
  language: string;
  last_error: string;
  last_error_status: string;
}

// Minimal CSV parser sufficient for the controlled rows produced by the
// endpoint (handles "...""..." quoting and embedded commas/CRLFs that the
// server escapes the same way our writer does).
function parseCsv(body: string): { headers: string[]; rows: ParsedRow[] } {
  const text = body.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (ch === "\r") continue;
    if (ch === "\n") {
      row.push(field);
      records.push(row);
      row = [];
      field = "";
      continue;
    }
    field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    records.push(row);
  }
  const headers = records.shift() ?? [];
  const rows: ParsedRow[] = records
    .filter((r) => r.length === headers.length && r.some((c) => c !== ""))
    .map((r) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = r[idx] ?? "";
      });
      return obj as unknown as ParsedRow;
    });
  return { headers, rows };
}

describe("GET /users/email-deliveries-export.csv", () => {
  it("includes every send attempt across all partners (not just the latest per recipient)", async () => {
    const admin = await createUser({ role: "super_admin", name: "Export Admin" });

    const partnerA = await createUser({
      role: "applicant",
      name: "Partner Alice",
      organizationName: "Acme Org",
    });
    const partnerB = await createUser({
      role: "applicant",
      name: "Partner Bob",
      organizationName: null as unknown as string,
    });

    // Three attempts for Partner A on the same (kind, recipient): two
    // failures then a successful resend. The legacy per-partner endpoint
    // collapses these into the latest row only — the new export must keep
    // all three.
    const a1 = await seedAttempt({
      targetUserId: partnerA.id,
      recipientEmail: partnerA.email,
      status: "failed",
      attempts: 1,
      lastError: "first boom",
      lastErrorStatus: 500,
      lastAttemptAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    });
    const a2 = await seedAttempt({
      targetUserId: partnerA.id,
      recipientEmail: partnerA.email,
      status: "failed",
      attempts: 2,
      lastError: "second boom",
      lastErrorStatus: 502,
      lastAttemptAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    });
    const a3 = await seedAttempt({
      targetUserId: partnerA.id,
      recipientEmail: partnerA.email,
      status: "sent",
      attempts: 3,
      lastAttemptAt: new Date(Date.now() - 60 * 60 * 1000),
    });
    // Partner B has a single successful attempt.
    const b1 = await seedAttempt({
      targetUserId: partnerB.id,
      recipientEmail: partnerB.email,
      status: "sent",
      attempts: 1,
      lastAttemptAt: new Date(Date.now() - 30 * 60 * 1000),
    });

    const token = await loginAs(admin.email);
    const res = await request(app)
      .get("/api/users/email-deliveries-export.csv")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.headers["content-disposition"]).toContain("attachment");
    expect(res.headers["content-disposition"]).toContain(".csv");

    const body = res.text;
    expect(body.startsWith("\uFEFF")).toBe(true);
    const { headers, rows } = parseCsv(body);
    expect(headers).toEqual([
      "timestamp",
      "kind",
      "status",
      "attempts",
      "recipient",
      "partner_name",
      "partner_organization",
      "target_user_id",
      "subject",
      "language",
      "last_error",
      "last_error_status",
    ]);

    const seededIds = new Set([a1, a2, a3, b1]);
    const partnerIds: string[] = [partnerA.id, partnerB.id];
    const seededRows = rows.filter((r) => partnerIds.includes(r.target_user_id));
    // All four attempts present — including the two older Partner A
    // failures the per-partner view would have hidden.
    expect(seededRows).toHaveLength(4);

    const partnerARows = seededRows.filter((r) => r.target_user_id === partnerA.id);
    expect(partnerARows).toHaveLength(3);
    expect(partnerARows.map((r) => r.status).sort()).toEqual(["failed", "failed", "sent"]);
    expect(partnerARows.map((r) => r.attempts).sort()).toEqual(["1", "2", "3"]);
    expect(new Set(partnerARows.map((r) => r.partner_name))).toEqual(
      new Set(["Partner Alice"]),
    );
    expect(new Set(partnerARows.map((r) => r.partner_organization))).toEqual(
      new Set(["Acme Org"]),
    );

    const partnerBRow = seededRows.find((r) => r.target_user_id === partnerB.id);
    expect(partnerBRow).toBeDefined();
    expect(partnerBRow!.partner_name).toBe("Partner Bob");
    expect(partnerBRow!.partner_organization).toBe("");

    // Sanity: the seededIds set is just to assert nothing got dropped.
    expect(seededIds.size).toBe(4);
  });

  it("honours status / from / to query filters", async () => {
    const admin = await createUser({ role: "super_admin", name: "Filter Admin" });
    const partner = await createUser({
      role: "applicant",
      name: "Partner Filter",
      organizationName: "Filter Org",
    });

    const old = new Date("2020-01-01T12:00:00Z");
    const recentFailed = new Date("2030-06-15T12:00:00Z");
    const recentSent = new Date("2030-06-16T12:00:00Z");

    await seedAttempt({
      targetUserId: partner.id,
      recipientEmail: partner.email,
      status: "failed",
      attempts: 1,
      lastError: "ancient",
      lastErrorStatus: 500,
      lastAttemptAt: old,
    });
    await seedAttempt({
      targetUserId: partner.id,
      recipientEmail: partner.email,
      status: "failed",
      attempts: 2,
      lastError: "recent boom",
      lastErrorStatus: 503,
      lastAttemptAt: recentFailed,
    });
    await seedAttempt({
      targetUserId: partner.id,
      recipientEmail: partner.email,
      status: "sent",
      attempts: 3,
      lastAttemptAt: recentSent,
    });

    const token = await loginAs(admin.email);

    const failedRes = await request(app)
      .get("/api/users/email-deliveries-export.csv")
      .query({ status: "failed" })
      .set("Authorization", `Bearer ${token}`);
    expect(failedRes.status).toBe(200);
    const failedRows = parseCsv(failedRes.text).rows.filter(
      (r) => r.target_user_id === partner.id,
    );
    expect(failedRows).toHaveLength(2);
    expect(failedRows.every((r) => r.status === "failed")).toBe(true);

    const windowedRes = await request(app)
      .get("/api/users/email-deliveries-export.csv")
      .query({ from: "2030-01-01T00:00:00Z", to: "2030-06-15T23:59:59Z" })
      .set("Authorization", `Bearer ${token}`);
    expect(windowedRes.status).toBe(200);
    const windowedRows = parseCsv(windowedRes.text).rows.filter(
      (r) => r.target_user_id === partner.id,
    );
    expect(windowedRows).toHaveLength(1);
    expect(windowedRows[0].status).toBe("failed");
    expect(windowedRows[0].attempts).toBe("2");
  });

  it("allows callers with users:read (e.g. auditor) and rejects callers without it", async () => {
    // Auditors are explicitly granted users:read in rbac.ts and are
    // already trusted with the per-partner /users/{id}/email-deliveries
    // endpoint, so they should likewise be able to export the full
    // history. The dashboard surface still hides the card from non-
    // super-admin roles, but the API itself only requires users:read so
    // the same permission gates both views consistently.
    const auditor = await createUser({ role: "auditor", name: "Auditor User" });
    const auditorToken = await loginAs(auditor.email);
    const auditorRes = await request(app)
      .get("/api/users/email-deliveries-export.csv")
      .set("Authorization", `Bearer ${auditorToken}`);
    expect(auditorRes.status).toBe(200);
    expect(auditorRes.headers["content-type"]).toContain("text/csv");

    // Applicants have no permissions in rbac.ts, so they must be denied.
    const applicant = await createUser({
      role: "applicant",
      name: "Applicant User",
      organizationName: "Random Org",
    });
    const applicantToken = await loginAs(applicant.email);
    const applicantRes = await request(app)
      .get("/api/users/email-deliveries-export.csv")
      .set("Authorization", `Bearer ${applicantToken}`);
    expect(applicantRes.status).toBe(403);
  });

  it("returns 400 on malformed status / from / to values", async () => {
    const admin = await createUser({ role: "super_admin", name: "Validation Admin" });
    const token = await loginAs(admin.email);

    const badStatus = await request(app)
      .get("/api/users/email-deliveries-export.csv")
      .query({ status: "weird" })
      .set("Authorization", `Bearer ${token}`);
    expect(badStatus.status).toBe(400);

    const badFrom = await request(app)
      .get("/api/users/email-deliveries-export.csv")
      .query({ from: "not-a-date" })
      .set("Authorization", `Bearer ${token}`);
    expect(badFrom.status).toBe(400);

    const badTo = await request(app)
      .get("/api/users/email-deliveries-export.csv")
      .query({ to: "still-not-a-date" })
      .set("Authorization", `Bearer ${token}`);
    expect(badTo.status).toBe(400);
  });
});
