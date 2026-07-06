import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  organizationsTable,
  organizationMembersTable,
  rebuildRequestsTable,
  aidBlockDeliveriesTable,
} from "@workspace/db";
import { and, eq, inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

const TEST_TAG = `rebuild-test-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];
const createdRebuildIds: string[] = [];
const createdDeliveryIds: string[] = [];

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

async function createUser(role: "super_admin" | "org_admin" | "field_officer", label: string) {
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
  if (createdDeliveryIds.length > 0) {
    await db.delete(aidBlockDeliveriesTable).where(inArray(aidBlockDeliveriesTable.id, createdDeliveryIds));
  }
  if (createdRebuildIds.length > 0) {
    await db.delete(rebuildRequestsTable).where(inArray(rebuildRequestsTable.id, createdRebuildIds));
  }
  if (createdUserIds.length > 0) {
    await db.delete(organizationMembersTable).where(inArray(organizationMembersTable.userId, createdUserIds));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
  if (createdOrgIds.length > 0) {
    await db.delete(organizationsTable).where(inArray(organizationsTable.id, createdOrgIds));
  }
});

describe("Rebuild OS & Aid Tracking API Endpoints", () => {
  let adminUser: any;
  let adminToken: string;
  let orgId: string;
  let orgAdminUser: any;
  let orgAdminToken: string;
  let requestId: string;

  beforeAll(async () => {
    // 1. Create Super Admin
    adminUser = await createUser("super_admin", "super");
    adminToken = await loginAs(adminUser.email, adminUser.password);

    // 2. Create Organization
    orgId = await createOrg("Test Reconstruction Org");

    // 3. Create Org Admin
    orgAdminUser = await createUser("org_admin", "orgadmin");
    await joinOrg(orgAdminUser.id, orgId, "org_admin");
    orgAdminToken = await loginAs(orgAdminUser.email, orgAdminUser.password);
  });

  it("allows submitting a rebuild request publically and computes priority score", async () => {
    const res = await request(app)
      .post("/api/rebuild/requests")
      .send({
        requesterName: "Ahmed Al-Masri",
        requesterPhone: "+97059999999",
        governorate: "Gaza City",
        area: "Al-Rimal",
        block: "A2",
        buildingType: "residential_apartment",
        damageType: "roof_walls",
        damageDescription: "The upper roof collapsed and walls are cracked.",
        familySize: 6,
        urgencyLevel: "high",
        imageUrl: "http://example.com/damage1.jpg"
      });

    expect(res.status).toBe(201);
    expect(res.body.caseId).toBeDefined();
    expect(res.body.caseId).toMatch(/^RC-RB-\d{4}-[A-Z0-9]+$/);
    expect(res.body.requesterName).toBe("Ahmed Al-Masri");
    expect(res.body.priorityScore).toBeGreaterThan(0);
    expect(res.body.status).toBe("pending");
    expect(res.body.aiAnalysis).toBeDefined();

    requestId = res.body.id;
    createdRebuildIds.push(requestId);
  });

  it("rejects an unauthenticated rebuild request list (applicant PII lockdown)", async () => {
    const res = await request(app)
      .get("/api/rebuild/requests")
      .query({ governorate: "Gaza City", status: "pending" });

    expect(res.status).toBe(401);
  });

  it("fetches rebuild requests with filters for an authorized org member", async () => {
    const res = await request(app)
      .get("/api/rebuild/requests")
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .query({ governorate: "Gaza City", status: "pending" });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0].id).toBe(requestId);
  });

  it("gates status modification to authorized organization members", async () => {
    // Anonymous user cannot modify status
    const anonRes = await request(app)
      .patch(`/api/rebuild/requests/${requestId}`)
      .send({ status: "approved" });
    expect(anonRes.status).toBe(401);

    // Organization admin assigns request to their organization
    const assignRes = await request(app)
      .patch(`/api/rebuild/requests/${requestId}`)
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .send({ assignedOrgId: orgId });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.assignedOrgId).toBe(orgId);

    // Organization admin updates status to in_progress
    const statusRes = await request(app)
      .patch(`/api/rebuild/requests/${requestId}`)
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .send({ status: "in_progress" });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.status).toBe("in_progress");
  });

  it("allows logging a block-level aid shipment and filters shipments", async () => {
    const res = await request(app)
      .post("/api/rebuild/deliveries")
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .send({
        donorName: "UNICEF",
        organizationId: orgId,
        governorate: "Gaza City",
        area: "Al-Rimal",
        block: "A2",
        materialCategory: "shelter_materials",
        quantity: 50,
        unit: "bags of cement",
        deliveryDate: "2026-05-24",
        rebuildRequestId: requestId,
        notes: "Provided for building support"
      });

    expect(res.status).toBe(201);
    expect(res.body.id).toBeDefined();
    expect(res.body.donorName).toBe("UNICEF");
    expect(res.body.status).toBe("delivered");

    createdDeliveryIds.push(res.body.id);

    // Query deliveries
    const listRes = await request(app)
      .get("/api/rebuild/deliveries")
      .query({ governorate: "Gaza City", block: "A2" });

    expect(listRes.status).toBe(200);
    expect(listRes.body.length).toBeGreaterThan(0);
    expect(listRes.body[0].donorName).toBe("UNICEF");
  });

  it("returns rebuild OS statistics", async () => {
    const res = await request(app).get("/api/rebuild/stats");
    expect(res.status).toBe(200);
    expect(res.body.totalRequests).toBeGreaterThan(0);
    expect(res.body.totalDeliveries).toBeGreaterThan(0);
  });

  it("returns neighborhood recovery aggregations", async () => {
    const res = await request(app).get("/api/rebuild/neighborhoods");
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0].governorate).toBe("Gaza City");
    expect(res.body[0].area).toBe("Al-Rimal");
    expect(res.body[0].total).toBeGreaterThan(0);
  });
});
