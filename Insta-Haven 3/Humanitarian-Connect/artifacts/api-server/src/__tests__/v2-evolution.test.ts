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
import { inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

const TEST_TAG = `v2-test-${crypto.randomBytes(4).toString("hex")}`;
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

describe("RahmaCare OS (V2) Integration Test Suite", () => {
  let adminUser: any;
  let adminToken: string;
  let orgId: string;
  let orgAdminUser: any;
  let orgAdminToken: string;
  let requestId: string;

  beforeAll(async () => {
    adminUser = await createUser("super_admin", "v2super");
    adminToken = await loginAs(adminUser.email, adminUser.password);

    orgId = await createOrg("V2 Reconstruction Org");

    orgAdminUser = await createUser("org_admin", "v2orgadmin");
    await joinOrg(orgAdminUser.id, orgId, "org_admin");
    orgAdminToken = await loginAs(orgAdminUser.email, orgAdminUser.password);
  });

  // 1. VulneraMind tests
  it("VulneraMind priority calculation incorporates age, children, chronic illness, and loss of income", async () => {
    const res = await request(app)
      .post("/api/rebuild/requests")
      .send({
        requesterName: "Rami Al-Saleh",
        requesterPhone: "+97059999911",
        governorate: "Khan Yunis",
        area: "Al-Amal",
        block: "C5",
        buildingType: "family_home",
        damageType: "roof_walls",
        damageDescription: "The house walls are cracked and partially collapsed.",
        familySize: 8,
        urgencyLevel: "critical",
        imageUrl: "http://example.com/damage2.jpg",
        ageOver60: 2,
        childrenUnder5: 3,
        chronicConditions: true,
        lossOfIncome: true
      });

    expect(res.status).toBe(201);
    expect(res.body.priorityScore).toBeDefined();
    // Composite priority score should be high due to all vulnerability flags
    expect(res.body.priorityScore).toBeGreaterThanOrEqual(75);
    expect(res.body.aiAnalysis.vulnerabilityScore).toBeDefined();
    expect(res.body.aiAnalysis.vulnerabilityFactors.ageOver60).toBe(2);
    expect(res.body.aiAnalysis.vulnerabilityFactors.chronicConditions).toBe(true);

    requestId = res.body.id;
    createdRebuildIds.push(requestId);
  });

  // 2. Double-delivery warning tests
  it("flags duplicate deliveries in the same block within a 7-day window", async () => {
    // 1st delivery
    const delivery1 = await request(app)
      .post("/api/rebuild/deliveries")
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .send({
        donorName: "UNRWA",
        organizationId: orgId,
        governorate: "Khan Yunis",
        area: "Al-Amal",
        block: "C5",
        materialCategory: "cement_bags",
        quantity: 10,
        unit: "bags",
        deliveryDate: new Date().toISOString().split("T")[0],
        rebuildRequestId: requestId,
        notes: "Primary construction dispatch"
      });

    expect(delivery1.status).toBe(201);
    createdDeliveryIds.push(delivery1.body.id);

    // 2nd delivery (duplicate same category, block, and date)
    const delivery2 = await request(app)
      .post("/api/rebuild/deliveries")
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .send({
        donorName: "Red Cross",
        organizationId: orgId,
        governorate: "Khan Yunis",
        area: "Al-Amal",
        block: "C5",
        materialCategory: "cement_bags",
        quantity: 15,
        unit: "bags",
        deliveryDate: new Date().toISOString().split("T")[0],
        rebuildRequestId: requestId,
        notes: "Emergency topup"
      });

    expect(delivery2.status).toBe(201);
    expect(delivery2.body.notes).toContain("[DUPLICATE_WARNING]");
    createdDeliveryIds.push(delivery2.body.id);
  });

  // 3. Ather AI note structuring tests
  it("structures raw doctor vocal notes asynchronously", async () => {
    const res = await request(app)
      .post("/api/ather-ai/process")
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .send({
        notes: "المريض رامي يعاني من سكري وارتفاع في ضغط الدم، يحتاج ميتفورمين 850 وأملوديبين 5 بالإضافة لسلة غذائية صحية"
      });

    expect(res.status).toBe(200);
    expect(res.body.patientName).toBe("رامي");
    expect(res.body.actionItems).toBeDefined();
    expect(res.body.tickets).toBeDefined();
    expect(res.body.tickets.length).toBeGreaterThan(0);
  });

  // 4. Dawri Queue tests
  it("manages dynamic clinic queuing reservations", async () => {
    // 1. Get queue status
    const statusRes = await request(app).get("/api/dawri/queue");
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.totalWaiting).toBeDefined();

    // 2. Book a slot
    const bookRes = await request(app)
      .post("/api/dawri/queue/book")
      .send({
        name: "خليل إبراهيم",
        phone: "+970591234567",
        purpose: "clinic"
      });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.queueNumber).toBeDefined();
    expect(bookRes.body.qrData).toBeDefined();
    expect(bookRes.body.estWaitMin).toBeDefined();
    // R2-29: book returns an opaque per-ticket secret required to self-cancel.
    expect(bookRes.body.ticketSecret).toBeDefined();
    // The self-cancel secret must never ride along on the public qrData payload.
    expect(bookRes.body.qrData).not.toContain(bookRes.body.ticketSecret);

    // 3a. Self-cancel WITHOUT the ticket secret is rejected (a guessable id is
    // not enough to cancel a stranger's ticket).
    const cancelNoSecret = await request(app)
      .delete(`/api/dawri/queue/${bookRes.body.id}`);
    expect(cancelNoSecret.status).toBe(403);

    // 3b. Self-cancel WITH the secret (header form) succeeds.
    const cancelRes = await request(app)
      .delete(`/api/dawri/queue/${bookRes.body.id}`)
      .set("x-dawri-ticket-secret", bookRes.body.ticketSecret);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.success).toBe(true);
  });

  // 5. VulneraMind local damage assessor fallback test
  it("VulneraMind localDamageAssessor fallback triggers correctly based on description keywords", async () => {
    const res = await request(app)
      .post("/api/rebuild/requests")
      .send({
        requesterName: "Ahmed Ali",
        requesterPhone: "+97059999912",
        governorate: "Gaza City",
        area: "Al-Rimal",
        block: "A1",
        buildingType: "family_home",
        damageType: "total_destruction",
        damageDescription: "انهيار كامل وجدران مدمرة بالكامل بسبب الانفجار",
        familySize: 4,
        urgencyLevel: "high",
        ageOver60: 0,
        childrenUnder5: 0,
        chronicConditions: false,
        lossOfIncome: false
      });

    expect(res.status).toBe(201);
    expect(res.body.aiAnalysis.severity).toBe("catastrophic");
    expect(res.body.aiAnalysis.safetyRisk).toBe("high");
    expect(res.body.priorityScore).toBeDefined();
    expect(res.body.priorityReasons).toContain("دمار هيكلي كامل");
    createdRebuildIds.push(res.body.id);
  });

  // 6. Ather AI database persistence and reports list tests
  it("Ather AI saves structured reports in database and allows retrieval by ID and list", async () => {
    // 1. Process notes (saves to database)
    const processRes = await request(app)
      .post("/api/ather-ai/process")
      .set("Authorization", `Bearer ${orgAdminToken}`)
      .send({
        notes: "المريض سمير يعاني من التهاب رئوي حاد ويحتاج مضاد حيوي مناسب"
      });

    expect(processRes.status).toBe(200);
    const reportId = processRes.body.id;
    expect(reportId).toBeDefined();
    expect(processRes.body.patientName).toBe("سمير");

    // 2. Fetch list of reports
    const listRes = await request(app)
      .get("/api/ather-ai/reports")
      .set("Authorization", `Bearer ${orgAdminToken}`);

    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body)).toBe(true);
    const found = listRes.body.find((r: any) => r.id === reportId);
    expect(found).toBeDefined();
    expect(found.patientName).toBe("سمير");

    // 3. Fetch report details by ID
    const detailRes = await request(app)
      .get(`/api/ather-ai/reports/${reportId}`)
      .set("Authorization", `Bearer ${orgAdminToken}`);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.patientName).toBe("سمير");
    expect(detailRes.body.transcript).toBe("المريض سمير يعاني من التهاب رئوي حاد ويحتاج مضاد حيوي مناسب");
  });

  // 7. Dawri Queue check-in and resolve status transition tests
  it("manages Dawri queue ticket status transitions (waiting -> serving -> resolved)", async () => {
    // 1. Book a slot (initially 'waiting')
    const bookRes = await request(app)
      .post("/api/dawri/queue/book")
      .send({
        name: "يوسف حسن",
        phone: "+970597654321",
        purpose: "clinic"
      });

    expect(bookRes.status).toBe(201);
    const ticketId = bookRes.body.id;
    expect(bookRes.body.status).toBe("waiting");

    // R2-29: checkin/resolve are clinic-staff actions now gated behind
    // requireAuth + active org membership. An UNAUTHENTICATED checkin is
    // rejected before any state transition.
    const checkinNoAuth = await request(app)
      .post(`/api/dawri/queue/${ticketId}/checkin`);
    expect(checkinNoAuth.status).toBe(401);

    // 2. Check-in as authenticated org staff (waiting -> serving). orgAdminToken
    // is an active member of orgId, so authorizeStaff resolves an acting org.
    const checkinRes = await request(app)
      .post(`/api/dawri/queue/${ticketId}/checkin`)
      .set("Authorization", `Bearer ${orgAdminToken}`);

    expect(checkinRes.status).toBe(200);
    expect(checkinRes.body.ticket.status).toBe("serving");
    // The beneficiary self-cancel secret must never leak on the staff surface.
    expect(checkinRes.body.ticket.ticketSecret).toBeUndefined();

    // 3. Resolve as authenticated org staff (serving -> resolved).
    const resolveRes = await request(app)
      .post(`/api/dawri/queue/${ticketId}/resolve`)
      .set("Authorization", `Bearer ${orgAdminToken}`);

    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.ticket.status).toBe("resolved");
  });
});
