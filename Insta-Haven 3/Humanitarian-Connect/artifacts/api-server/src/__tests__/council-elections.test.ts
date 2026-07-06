import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  organizationsTable,
  organizationMembersTable,
  councilProposalsTable,
  councilVotesTable,
  activityLogsTable,
} from "@workspace/db";
import { and, eq, inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

const TEST_TAG = `council-el-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];
const createdProposalIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createOrg(name: string, tier: string = "local_org") {
  const id = crypto.randomUUID();
  const slug = `org-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(organizationsTable).values({
    id,
    nameAr: name,
    nameEn: name,
    slug,
    subscriptionTier: tier as any,
    subscriptionStatus: "active",
    verificationStatus: "approved",
    isActive: true,
  });
  createdOrgIds.push(id);
  return { id, slug };
}

async function createUser(role: "super_admin" | "field_officer" | "org_admin", label: string) {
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

async function joinOrg(userId: string, orgId: string, role: string) {
  await db.insert(organizationMembersTable).values({
    id: crypto.randomUUID(),
    organizationId: orgId,
    userId,
    orgRole: role as any,
    status: "active",
  });
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app)
    .post("/api/auth/login")
    .send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}`);
  }
  return res.body.token as string;
}

afterAll(async () => {
  // Cleanup in order
  if (createdProposalIds.length > 0) {
    await db.delete(councilVotesTable).where(inArray(councilVotesTable.proposalId, createdProposalIds));
    await db.delete(councilProposalsTable).where(inArray(councilProposalsTable.id, createdProposalIds));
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

describe("Decentralized Council Elections & Proposal Privileges", () => {
  it("verifies the seat application workflow and council-only policy creation", async () => {
    // 1. Create a qualified organization and its admin
    const { id: orgId, slug: orgSlug } = await createOrg("Gaza Relief Foundation", "local_org");
    const orgAdmin = await createUser("org_admin", "grf-admin");
    await joinOrg(orgAdmin.id, orgId, "org_admin");
    const orgAdminToken = await loginAs(orgAdmin.email, orgAdmin.password);

    // 2. Try to create a policy proposal before election (should fail with 403 Forbidden)
    const policySlug1 = `policy-${crypto.randomBytes(4).toString("hex")}`;
    const failPolicyRes = await request(app)
      .post("/api/council/proposals")
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .send({
        slug: policySlug1,
        kind: "policy",
        titleAr: "سياستنا الجديدة",
        titleEn: "Our New Policy",
        summaryAr: "ملخص",
        summaryEn: "Summary",
        bodyAr: "تفاصيل",
        bodyEn: "Details",
        closesInDays: 7,
      });

    expect(failPolicyRes.status).toBe(403);
    expect(failPolicyRes.body.error).toBe("forbidden");

    // 3. Create a seat application proposal on behalf of the org (should succeed)
    const seatSlug = `seat-${crypto.randomBytes(4).toString("hex")}`;
    const applyRes = await request(app)
      .post("/api/council/proposals")
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .send({
        slug: seatSlug,
        kind: "council_seat_application",
        titleAr: "ترشح إغاثة غزة للمجلس",
        titleEn: "Gaza Relief Seat Application",
        summaryAr: "ملخص طلب مقعد المجلس",
        summaryEn: "Summary of seat application",
        bodyAr: "تفاصيل الترشح الكاملة",
        bodyEn: "Details of council candidacy",
        targetOrgSlug: orgSlug,
        closesInDays: 7,
      });

    expect(applyRes.status).toBe(201);
    expect(applyRes.body.proposal.slug).toBe(seatSlug);
    createdProposalIds.push(applyRes.body.proposal.id);

    // 4. Log in as super_admin to close and pass the election
    const superAdmin = await createUser("super_admin", "super");
    const superToken = await loginAs(superAdmin.email, superAdmin.password);

    const closeRes = await request(app)
      .post(`/api/council/proposals/${seatSlug}/close`)
      .set("Authorization", `Bearer ${superToken}`)
      .send({
        decision: "passed",
        reasonAr: "تم القبول بالأغلبية",
        reasonEn: "Approved by majority vote",
      });

    expect(closeRes.status).toBe(200);

    // 5. Verify the organization is now marked as a council member in the database
    const [updatedOrg] = await db
      .select({ isCouncilMember: organizationsTable.isCouncilMember })
      .from(organizationsTable)
      .where(eq(organizationsTable.id, orgId))
      .limit(1);

    expect(updatedOrg.isCouncilMember).toBe(true);

    // 6. Now the organization admin should be able to create a policy proposal successfully
    const policySlug2 = `policy-${crypto.randomBytes(4).toString("hex")}`;
    const successPolicyRes = await request(app)
      .post("/api/council/proposals")
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .send({
        slug: policySlug2,
        kind: "policy",
        titleAr: "سياستنا الجديدة المعتمدة",
        titleEn: "Our Approved New Policy",
        summaryAr: "ملخص جديد",
        summaryEn: "Summary new",
        bodyAr: "تفاصيل جديدة",
        bodyEn: "Details new",
        closesInDays: 7,
      });

    expect(successPolicyRes.status).toBe(201);
    expect(successPolicyRes.body.proposal.slug).toBe(policySlug2);
    createdProposalIds.push(successPolicyRes.body.proposal.id);
  });
});
