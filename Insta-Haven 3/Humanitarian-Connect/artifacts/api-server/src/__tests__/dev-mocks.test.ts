import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, usersTable, sessionsTable, feedbackDispatchesTable, casesTable, beneficiaryFeedbackTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import { sendRegistrationApprovedEmail } from "../lib/notifications.js";
import { processFeedbackDispatchQueue } from "../lib/feedback-dispatch.js";

const TEST_TAG = `dev-mocks-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdCaseIds: string[] = [];
const createdFeedbackIds: string[] = [];
const createdDispatchIds: string[] = [];

beforeAll(async () => {
  process.env.EMAIL_MOCK = "true";
  process.env.NODE_ENV = "development";

  // Clean first
  await request(app).post("/api/dev/clean");
});

afterAll(async () => {
  // Clean first while NODE_ENV is still "development"
  await request(app).post("/api/dev/clean");

  delete process.env.EMAIL_MOCK;
  process.env.NODE_ENV = "test";

  // Cleanup test entities
  if (createdDispatchIds.length > 0) {
    await db.delete(feedbackDispatchesTable).where(inArray(feedbackDispatchesTable.id, createdDispatchIds));
  }
  if (createdFeedbackIds.length > 0) {
    await db.delete(beneficiaryFeedbackTable).where(inArray(beneficiaryFeedbackTable.id, createdFeedbackIds));
  }
  if (createdCaseIds.length > 0) {
    await db.delete(casesTable).where(inArray(casesTable.id, createdCaseIds));
  }
  if (createdUserIds.length > 0) {
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
});

async function createUser(role: "super_admin" | "org_admin", label: string) {
  const id = crypto.randomUUID();
  const email = `${TEST_TAG}-${label}@test.local`;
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

async function createCase(opts: { caseId: string; fullName: string }) {
  const id = crypto.randomUUID();
  await db.insert(casesTable).values({
    id,
    caseId: opts.caseId,
    fullName: opts.fullName,
    phone: "+970599000000",
    governorate: "Gaza",
    area: "Test Area",
    familySize: 4,
    childrenCount: 2,
    elderlyCount: 0,
    disabilityCount: 0,
    urgencyLevel: "high",
    needTypes: JSON.stringify(["food"]),
    description: `${TEST_TAG} seed case`,
    contactMethod: "phone",
    hasPregnancy: false,
    hasChronicIllness: false,
    consentGiven: true,
    status: "new",
    priorityScore: 50,
    priorityLevel: "medium",
    priorityReasons: JSON.stringify([]),
  });
  createdCaseIds.push(id);
  return id;
}

describe("Developer Mock Utilities API", () => {
  it("captures sent emails locally and serves them via dev endpoints", async () => {
    const user = await createUser("org_admin", "email-target");

    // Trigger an email send (this will write files to scratch/emails)
    await sendRegistrationApprovedEmail({
      to: user.email,
      name: "Test Receiver",
      targetUserId: user.id,
      organizationName: "Test Organization",
      notes: "Please welcome to RahmaCare!",
      language: "en",
    });

    // Check dev/emails list
    const resList = await request(app).get("/api/dev/emails");
    expect(resList.status).toBe(200);
    expect(resList.body).toBeInstanceOf(Array);
    
    const captured = resList.body.find((e: any) => e.to === user.email);
    expect(captured).toBeDefined();
    expect(captured.subject).toContain("partner account is active");

    // Fetch the html preview
    const resHtml = await request(app).get(`/api/dev/emails/${captured.id}/html`);
    expect(resHtml.status).toBe(200);
    expect(resHtml.headers["content-type"]).toContain("text/html");
    expect(resHtml.text).toContain("Please welcome to RahmaCare!");
  });

  it("captures feedback dispatches locally and serves them via dev/dispatches", async () => {
    // Create a mock case
    const caseRowId = await createCase({
      caseId: `CASE-MOCK-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
      fullName: "Test Beneficiary",
    });

    // Create a mock beneficiary feedback row
    const feedbackId = crypto.randomUUID();
    await db.insert(beneficiaryFeedbackTable).values({
      id: feedbackId,
      caseId: caseRowId,
      tokenHash: crypto.randomBytes(32).toString("hex"),
      tokenExpiresAt: new Date(Date.now() + 24 * 3600 * 1000),
    });
    createdFeedbackIds.push(feedbackId);

    // Insert a dispatch queue row
    const dispatchId = crypto.randomUUID();
    await db.insert(feedbackDispatchesTable).values({
      id: dispatchId,
      caseId: caseRowId,
      feedbackId: feedbackId,
      channel: "sms",
      recipient: "+19998887777",
      messagePreview: "Welcome! Here is your feedback link: https://test.local/f/mocked_token",
      attempts: 0,
      status: "queued",
      nextAttemptAt: new Date(),
    });
    createdDispatchIds.push(dispatchId);

    // Process the queue (uses ConsoleProvider under the hood, writing to scratch/sms)
    const result = await processFeedbackDispatchQueue();
    expect(result.sent).toBe(1);

    // Check dev/dispatches list
    const resDispatches = await request(app).get("/api/dev/dispatches");
    expect(resDispatches.status).toBe(200);
    expect(resDispatches.body).toBeInstanceOf(Array);

    const captured = resDispatches.body.find((d: any) => d.id === dispatchId);
    expect(captured).toBeDefined();
    expect(captured.recipient).toBe("+19998887777");
    expect(captured.messagePreview).toContain("mocked_token");
  });

  it("cleans up mock files on post to dev/clean", async () => {
    // Verify files exist before clean
    const resEmailsBefore = await request(app).get("/api/dev/emails");
    const resDispatchesBefore = await request(app).get("/api/dev/dispatches");
    expect(resEmailsBefore.body.length).toBeGreaterThan(0);
    expect(resDispatchesBefore.body.length).toBeGreaterThan(0);

    // Execute clean
    const resClean = await request(app).post("/api/dev/clean");
    expect(resClean.status).toBe(200);
    expect(resClean.body.ok).toBe(true);

    // Verify empty now
    const resEmailsAfter = await request(app).get("/api/dev/emails");
    const resDispatchesAfter = await request(app).get("/api/dev/dispatches");
    expect(resEmailsAfter.body.length).toBe(0);
    expect(resDispatchesAfter.body.length).toBe(0);
  });
});
