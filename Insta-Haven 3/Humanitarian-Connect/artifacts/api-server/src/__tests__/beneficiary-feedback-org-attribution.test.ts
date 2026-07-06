import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  casesTable,
  respondersTable,
  assignmentsTable,
  organizationMembersTable,
  organizationsTable,
  beneficiaryFeedbackTable,
  activityLogsTable,
  feedbackDispatchesTable,
  caseNotesTable,
  caseEventsTable,
} from "@workspace/db";
import { and, eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

const TEST_TAG = `fb-attr-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];
const createdCaseIds: string[] = [];
const createdCaseCodes: string[] = [];
const createdResponderIds: string[] = [];
const createdAssignmentIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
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
  return id;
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

async function createResponder(name: string, userId: string) {
  const id = crypto.randomUUID();
  await db.insert(respondersTable).values({
    id,
    name,
    type: "volunteer",
    coverageAreas: "[]",
    supportTypes: "[]",
    contactName: name,
    contactEmail: "test@responder.local",
    contactPhone: "1234567890",
    userId,
    isActive: true,
  });
  createdResponderIds.push(id);
  return id;
}

async function createCase(name: string) {
  const id = crypto.randomUUID();
  const caseId = `CS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  await db.insert(casesTable).values({
    id,
    caseId,
    fullName: name,
    phone: "+123456789",
    governorate: "Gaza",
    area: "North",
    familySize: 5,
    childrenCount: 2,
    urgencyLevel: "high",
    needTypes: '["food"]',
    description: "Urgent need for food and shelter",
    contactMethod: "whatsapp",
    consentGiven: true,
    status: "new",
  });
  createdCaseIds.push(id);
  createdCaseCodes.push(caseId);
  return { id, caseId };
}

async function assignCase(caseId: string, responderId: string, responderName: string, assignedByUserId: string) {
  const id = crypto.randomUUID();
  await db.insert(assignmentsTable).values({
    id,
    caseId,
    responderId,
    responderName,
    assignedById: assignedByUserId,
    assignedByName: "Assigner",
    status: "active",
  });
  createdAssignmentIds.push(id);
  return id;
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
  // Delete created entities in proper FK order
  if (createdAssignmentIds.length > 0) {
    await db.delete(assignmentsTable).where(inArray(assignmentsTable.id, createdAssignmentIds));
  }
  if (createdCaseIds.length > 0) {
    if (createdCaseCodes.length > 0) {
      await db.delete(caseEventsTable).where(inArray(caseEventsTable.trackingCode, createdCaseCodes));
    }
    await db.delete(caseNotesTable).where(inArray(caseNotesTable.caseId, createdCaseIds));
    await db.delete(feedbackDispatchesTable).where(inArray(feedbackDispatchesTable.caseId, createdCaseIds));
    await db.delete(beneficiaryFeedbackTable).where(inArray(beneficiaryFeedbackTable.caseId, createdCaseIds));
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.caseId, createdCaseIds));
    await db.delete(casesTable).where(inArray(casesTable.id, createdCaseIds));
  }
  if (createdResponderIds.length > 0) {
    await db.delete(respondersTable).where(inArray(respondersTable.id, createdResponderIds));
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

describe("Beneficiary Feedback Organization Attribution", () => {
  it("attributes beneficiary feedback to the assigned responder's organization when closed by a super admin", async () => {
    // 1. Create Org
    const partnerOrgId = await createOrg("Partner Org A");

    // 2. Create Responder User + Associate with Org
    const responderUser = await createUser("field_officer", "responder-u");
    await joinOrg(responderUser.id, partnerOrgId, "field_responder");

    // 3. Create Responder Entry
    const responderId = await createResponder("Responder Field A", responderUser.id);

    // 4. Create Super Admin (the one who closes the case)
    const adminUser = await createUser("super_admin", "admin-closer");
    const adminToken = await loginAs(adminUser.email, adminUser.password);

    // 5. Create Case and Assign it to Responder
    const { id: caseRowId } = await createCase("Family in need");
    await assignCase(caseRowId, responderId, "Responder Field A", adminUser.id);

    // 6. Close the case using the super admin token
    const patchRes = await request(app)
      .patch(`/api/cases/${caseRowId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "resolved", note: "Case resolved successfully" });

    expect(patchRes.status).toBe(200);

    // 7. Verify the minted beneficiary feedback row
    const [feedback] = await db
      .select()
      .from(beneficiaryFeedbackTable)
      .where(eq(beneficiaryFeedbackTable.caseId, caseRowId))
      .limit(1);

    expect(feedback).toBeDefined();
    // The feedback should be attributed to the partner organization that actually did the work
    expect(feedback.organizationId).toBe(partnerOrgId);
  });

  it("falls back to the closer's organization if the case has no active assignment", async () => {
    // 1. Create Org for Closer
    const closerOrgId = await createOrg("Closer Org B");

    // 2. Create Org Admin User (the closer) + Associate with Closer Org
    const closerUser = await createUser("org_admin", "closer-u");
    await joinOrg(closerUser.id, closerOrgId, "org_admin");
    const closerToken = await loginAs(closerUser.email, closerUser.password);

    // 3. Create Case (unassigned)
    const { id: caseRowId } = await createCase("Another family");

    // 4. Close the case
    const patchRes = await request(app)
      .patch(`/api/cases/${caseRowId}`)
      .set("Authorization", `Bearer ${closerToken}`)
      .send({ status: "resolved", note: "Case resolved directly by org admin" });

    expect(patchRes.status).toBe(200);

    // 5. Verify the feedback row
    const [feedback] = await db
      .select()
      .from(beneficiaryFeedbackTable)
      .where(eq(beneficiaryFeedbackTable.caseId, caseRowId))
      .limit(1);

    expect(feedback).toBeDefined();
    // Fallback: assigned to the closer's organization
    expect(feedback.organizationId).toBe(closerOrgId);
  });

  it("records organization_id directly on assignment table via POST /api/assignments and attributes it on case close", async () => {
    // 1. Create Org
    const partnerOrgId = await createOrg("Partner Org C");

    // 2. Create Responder User + Associate with Org
    const responderUser = await createUser("field_officer", "responder-c");
    await joinOrg(responderUser.id, partnerOrgId, "field_responder");

    // 3. Create Responder Entry
    const responderId = await createResponder("Responder Field C", responderUser.id);

    // 4. Create Admin User
    const adminUser = await createUser("super_admin", "admin-assigner-c");
    const adminToken = await loginAs(adminUser.email, adminUser.password);

    // 5. Create Case
    const { id: caseRowId } = await createCase("Case C");

    // 6. Assign Case via REST API POST /api/assignments
    const assignRes = await request(app)
      .post("/api/assignments")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ caseId: caseRowId, responderId });

    expect(assignRes.status).toBe(201);
    const assignmentId = assignRes.body.id;
    createdAssignmentIds.push(assignmentId);

    // Verify organizationId is stored on the assignment row
    const [assignment] = await db
      .select()
      .from(assignmentsTable)
      .where(eq(assignmentsTable.id, assignmentId))
      .limit(1);
    expect(assignment.organizationId).toBe(partnerOrgId);

    // 7. Close the case
    const patchRes = await request(app)
      .patch(`/api/cases/${caseRowId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "resolved", note: "Case C resolved" });

    expect(patchRes.status).toBe(200);

    // 8. Verify the beneficiary feedback attribution
    const [feedback] = await db
      .select()
      .from(beneficiaryFeedbackTable)
      .where(eq(beneficiaryFeedbackTable.caseId, caseRowId))
      .limit(1);

    expect(feedback).toBeDefined();
    expect(feedback.organizationId).toBe(partnerOrgId);
  });

  it("attributes organization_id to the historical assignment if the assignment is completed/inactive before case resolution", async () => {
    // 1. Create Org
    const partnerOrgId = await createOrg("Partner Org D");

    // 2. Create Responder User + Associate with Org
    const responderUser = await createUser("field_officer", "responder-d");
    await joinOrg(responderUser.id, partnerOrgId, "field_responder");

    // 3. Create Responder Entry
    const responderId = await createResponder("Responder Field D", responderUser.id);

    // 4. Create Admin User
    const adminUser = await createUser("super_admin", "admin-assigner-d");
    const adminToken = await loginAs(adminUser.email, adminUser.password);

    // 5. Create Case
    const { id: caseRowId } = await createCase("Case D");

    // 6. Assign Case via REST API POST /api/assignments
    const assignRes = await request(app)
      .post("/api/assignments")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ caseId: caseRowId, responderId });

    expect(assignRes.status).toBe(201);
    const assignmentId = assignRes.body.id;
    createdAssignmentIds.push(assignmentId);

    // 7. Complete/deactivate the assignment (so status is no longer 'active')
    const updateRes = await request(app)
      .patch(`/api/assignments/${assignmentId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "completed" });

    expect(updateRes.status).toBe(200);

    // 8. Close the case (at this point, the case has no active assignments)
    const patchRes = await request(app)
      .patch(`/api/cases/${caseRowId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "resolved", note: "Case D resolved" });

    expect(patchRes.status).toBe(200);

    // 9. Verify the beneficiary feedback attribution falls back to the completed assignment's organization
    const [feedback] = await db
      .select()
      .from(beneficiaryFeedbackTable)
      .where(eq(beneficiaryFeedbackTable.caseId, caseRowId))
      .limit(1);

    expect(feedback).toBeDefined();
    expect(feedback.organizationId).toBe(partnerOrgId);
  });
});
