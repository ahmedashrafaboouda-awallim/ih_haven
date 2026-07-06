import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  organizationsTable,
  organizationMembersTable,
  orgIntakeSubmissionsTable,
  orgApiKeysTable,
  casesTable,
} from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ─── Test Suite: GET /api/orgs/:slug/activity ─────────────────────────────────
//
// Verifies the org-scoped activity stream:
//  1. 200 with filtered activity for an org ADMIN.
//  2. Activity from member actions is included.
//  3. Activity linked to intake cases is included.
//  4. 403 for a plain (non-admin) member — the stream leaks co-member
//     email + login IP, so it is restricted to org_admin / super_admin.
//  5. 403 for authenticated non-members.
//  6. 404 for unknown org slugs.
//  7. super_admin bypasses membership requirement.
//  8. The response is projected through a safe allowlist: no metadata field,
//     and emails / IPs in descriptions are redacted.

const TEST_TAG = `org-activity-${crypto.randomBytes(4).toString("hex")}`;

const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];
const createdCaseIds: string[] = [];
const createdLogIds: string[] = [];
const createdIntakeIds: string[] = [];
const createdKeyIds: string[] = [];

function makeEmail(label: string) {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createUser(
  role: "super_admin" | "field_officer" | "applicant" | "org_admin",
  label: string,
) {
  const id = crypto.randomUUID();
  const email = makeEmail(label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `User ${label}`,
    role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: "approved",
  });
  createdUserIds.push(id);
  return { id, email, password };
}

async function createOrg(name: string) {
  const id = crypto.randomUUID();
  const slug = `org-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(organizationsTable).values({
    id,
    nameAr: name,
    nameEn: name,
    slug,
    subscriptionTier: "local_org",
    subscriptionStatus: "active",
    verificationStatus: "approved",
  });
  createdOrgIds.push(id);
  return { id, slug };
}

async function joinOrg(userId: string, orgId: string, orgRole = "coordinator") {
  await db.insert(organizationMembersTable).values({
    id: crypto.randomUUID(),
    organizationId: orgId,
    userId,
    orgRole: orgRole as any,
    status: "active",
  });
}

async function seedLog(
  actorId: string,
  caseId: string | null,
  action: string,
  desc: string,
  metadata: string | null = null,
) {
  const id = crypto.randomUUID();
  await db.insert(activityLogsTable).values({
    id,
    actorId,
    actorName: `actor-${actorId.slice(0, 6)}`,
    caseId,
    action,
    description: desc,
    metadata,
  });
  createdLogIds.push(id);
  return id;
}

async function createCase() {
  const id = crypto.randomUUID();
  const caseId = `CS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  await db.insert(casesTable).values({
    id,
    caseId,
    fullName: "Test Family",
    phone: "+970-599-000000",
    governorate: "Gaza",
    area: "North",
    familySize: 4,
    childrenCount: 2,
    urgencyLevel: "high",
    needTypes: '["food"]',
    description: "Test case for activity audit",
    contactMethod: "whatsapp",
    consentGiven: true,
    status: "new",
  });
  createdCaseIds.push(id);
  return id;
}

async function linkIntake(orgId: string, caseId: string) {
  const id = crypto.randomUUID();
  await db.insert(orgIntakeSubmissionsTable).values({
    id,
    organizationId: orgId,
    caseId,
    sourcePath: "/r/test",
    submitterIpHash: "abc123",
    userAgentExcerpt: "test",
  });
  createdIntakeIds.push(id);
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status}`);
  return res.body.token as string;
}

// ─── Main setup ───────────────────────────────────────────────────────────────

let org: { id: string; slug: string };
let admin: { id: string; email: string; password: string };
let plainMember: { id: string; email: string; password: string };
let outsider: { id: string; email: string; password: string };
let superAdmin: { id: string; email: string; password: string };
let adminToken: string;
let plainMemberToken: string;
let outsiderToken: string;
let superAdminToken: string;

// A log created by the admin actor
let memberLogId: string;
// A log created by an outsider but linked to an intake case of the org
let intakeCaseId: string;
let intakeLinkedLogId: string;
// A log whose description + metadata embed PII (co-member email + login IP)
let piiLogId: string;
const LEAKED_EMAIL = "co-member-secret@victim.example";
const LEAKED_IP = "203.0.113.47";

beforeAll(async () => {
  org = await createOrg("Activity Audit Test Org");
  admin = await createUser("field_officer", "act-admin");
  plainMember = await createUser("field_officer", "act-plain");
  outsider = await createUser("field_officer", "act-outsider");
  superAdmin = await createUser("super_admin", "act-sa");

  await joinOrg(admin.id, org.id, "org_admin");
  // A plain member (default-ish role) must NOT be able to read the audit stream.
  await joinOrg(plainMember.id, org.id, "viewer");

  // Seed: admin does an action
  memberLogId = await seedLog(admin.id, null, "case_updated", "Member updated a case");

  // Seed: an intake case and a log referencing that case
  intakeCaseId = await createCase();
  await linkIntake(org.id, intakeCaseId);
  intakeLinkedLogId = await seedLog(outsider.id, intakeCaseId, "case_created", "Case via intake");

  // Seed: a log that mirrors how auth.ts writes login events — raw email in the
  // description and the login IP / userId in metadata. The endpoint must redact
  // these and drop metadata entirely.
  piiLogId = await seedLog(
    admin.id,
    null,
    "user_login",
    `User ${LEAKED_EMAIL} logged in from ${LEAKED_IP}`,
    JSON.stringify({ ip: LEAKED_IP, userId: admin.id }),
  );

  // Seed: a completely unrelated log (should NOT appear)
  await seedLog(outsider.id, null, "case_closed", "Unrelated action by outsider");

  adminToken = await loginAs(admin.email, admin.password);
  plainMemberToken = await loginAs(plainMember.email, plainMember.password);
  outsiderToken = await loginAs(outsider.email, outsider.password);
  superAdminToken = await loginAs(superAdmin.email, superAdmin.password);
});

afterAll(async () => {
  // Delete in FK-safe order
  if (createdIntakeIds.length > 0) {
    await db.delete(orgIntakeSubmissionsTable).where(inArray(orgIntakeSubmissionsTable.id, createdIntakeIds));
  }
  if (createdKeyIds.length > 0) {
    await db.delete(orgApiKeysTable).where(inArray(orgApiKeysTable.id, createdKeyIds));
  }
  if (createdCaseIds.length > 0) {
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.caseId, createdCaseIds));
    await db.delete(casesTable).where(inArray(casesTable.id, createdCaseIds));
  }
  if (createdLogIds.length > 0) {
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.id, createdLogIds));
  }
  // Minting an org API key auto-provisions a deterministic shared "system user"
  // + org_admin membership per org; remove those too.
  if (createdOrgIds.length > 0) {
    const sysUserIds = createdOrgIds.map((orgId) => {
      const sysHash = crypto.createHash("md5").update(orgId).digest("hex");
      return `${sysHash.slice(0, 8)}-${sysHash.slice(8, 12)}-${sysHash.slice(12, 16)}-${sysHash.slice(16, 20)}-${sysHash.slice(20)}`;
    });
    await db.delete(organizationMembersTable).where(inArray(organizationMembersTable.userId, sysUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, sysUserIds));
  }
  if (createdUserIds.length > 0) {
    await db.delete(organizationMembersTable).where(inArray(organizationMembersTable.userId, createdUserIds));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
  if (createdOrgIds.length > 0) {
    await db.delete(organizationsTable).where(inArray(organizationsTable.id, createdOrgIds));
  }
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("GET /api/orgs/:slug/activity", () => {
  it("returns 200 and activities array for an org admin", async () => {
    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.activities)).toBe(true);
  });

  it("includes activity log entries where the actor is a member of the org", async () => {
    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const ids = res.body.activities.map((a: { id: string }) => a.id);
    expect(ids).toContain(memberLogId);
  });

  it("includes activity log entries for cases submitted via org intake", async () => {
    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const ids = res.body.activities.map((a: { id: string }) => a.id);
    expect(ids).toContain(intakeLinkedLogId);
  });

  it("returns results sorted by createdAt descending (newest first)", async () => {
    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const dates = res.body.activities.map((a: { createdAt: string }) => new Date(a.createdAt).getTime());
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i - 1]).toBeGreaterThanOrEqual(dates[i]);
    }
  });

  it("returns 403 for a plain (non-admin) member of the org", async () => {
    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("Authorization", `Bearer ${plainMemberToken}`);
    expect(res.status).toBe(403);
  });

  it("returns 403 for an authenticated user who is NOT a member of the org", async () => {
    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(res.status).toBe(403);
  });

  it("returns 401 for unauthenticated requests", async () => {
    const res = await request(app).get(`/api/orgs/${org.slug}/activity`);
    expect(res.status).toBe(401);
  });

  it("returns 404 for a non-existent org slug", async () => {
    const res = await request(app)
      .get(`/api/orgs/slug-that-does-not-exist-xyz999/activity`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });

  it("allows super_admin to access org activity without being a member", async () => {
    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("Authorization", `Bearer ${superAdminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.activities)).toBe(true);
  });

  it("does not include unrelated activity from non-members without an intake link", async () => {
    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    // The "Unrelated action by outsider" log has no caseId and actor is not a member
    const descriptions = res.body.activities.map((a: { description: string }) => a.description);
    expect(descriptions).not.toContain("Unrelated action by outsider");
  });

  it("projects rows through a safe allowlist and drops the metadata field", async () => {
    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const entry = res.body.activities.find((a: { id: string }) => a.id === piiLogId);
    expect(entry).toBeDefined();
    // Allowlist only — no metadata / actorId / caseId leaked.
    expect(entry).not.toHaveProperty("metadata");
    expect(entry).not.toHaveProperty("actorId");
    expect(entry).not.toHaveProperty("caseId");
    expect(Object.keys(entry).sort()).toEqual(
      ["action", "actorName", "createdAt", "description", "id"],
    );
  });

  it("redacts co-member email addresses and login IPs from descriptions", async () => {
    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const serialized = JSON.stringify(res.body);
    // The PII embedded in description + metadata must never reach the wire.
    expect(serialized).not.toContain(LEAKED_EMAIL);
    expect(serialized).not.toContain(LEAKED_IP);
    const entry = res.body.activities.find((a: { id: string }) => a.id === piiLogId);
    expect(entry.description).toContain("[email redacted]");
    expect(entry.description).toContain("[ip redacted]");
  });

  // The activity stream is ensureCanManage-gated, which rejects read_only API
  // keys outright (even on this GET). This locks in that denial so a read_only
  // integration key can never read other members' login email/IP audit trail.
  it("returns 403 for a read_only org API key (x-api-key)", async () => {
    // Mint a read_only-scoped key via the admin's org_admin membership.
    const mintRes = await request(app)
      .post(`/api/orgs/${org.slug}/api-keys`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Activity Read-Only Key", scope: "read_only" });
    expect(mintRes.status).toBe(201);
    expect(mintRes.body.key.scope).toBe("read_only");
    createdKeyIds.push(mintRes.body.key.id);
    const readOnlyRawKey = mintRes.body.rawKey as string;

    const res = await request(app)
      .get(`/api/orgs/${org.slug}/activity`)
      .set("x-api-key", readOnlyRawKey);
    expect(res.status).toBe(403);
  });
});
