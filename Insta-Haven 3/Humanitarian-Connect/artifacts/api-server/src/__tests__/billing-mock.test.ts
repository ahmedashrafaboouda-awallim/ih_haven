import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  organizationsTable,
  organizationMembersTable,
  tierHistoryTable,
  activityLogsTable,
} from "@workspace/db";
import { and, eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

const TEST_TAG = `billing-mock-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];

// Force BILLING_MOCK=true during this test run
beforeAll(() => {
  process.env.BILLING_MOCK = "true";
});

afterAll(async () => {
  // Restore environment variable (just in case)
  delete process.env.BILLING_MOCK;

  // Cleanup test entities
  if (createdUserIds.length > 0) {
    await db.delete(organizationMembersTable).where(inArray(organizationMembersTable.userId, createdUserIds));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
  if (createdOrgIds.length > 0) {
    await db.delete(tierHistoryTable).where(inArray(tierHistoryTable.organizationId, createdOrgIds));
    await db.delete(organizationsTable).where(inArray(organizationsTable.id, createdOrgIds));
  }
});

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createOrg(name: string, slug: string) {
  const id = crypto.randomUUID();
  await db.insert(organizationsTable).values({
    id,
    nameAr: name,
    nameEn: name,
    slug: slug.toLowerCase(),
    subscriptionTier: "initiator",
    subscriptionStatus: "active",
    verificationStatus: "approved",
  });
  createdOrgIds.push(id);
  return id;
}

async function createUser(role: "super_admin" | "org_admin", label: string) {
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

describe("Billing Mock Mode (Development)", () => {
  it("enables billing status and shows all paid tiers when BILLING_MOCK=true", async () => {
    const slug = `org-status-${crypto.randomUUID().slice(0, 6)}`;
    const orgId = await createOrg("Test Status Org", slug);

    const admin = await createUser("org_admin", "admin-status");
    await joinOrg(admin.id, orgId, "org_admin");
    const token = await loginAs(admin.email, admin.password);

    const res = await request(app)
      .get("/api/billing/status")
      .query({ slug })
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.enabled).toBe(true);
    expect(res.body.tier).toBe("initiator");
    expect(res.body.paidTiers).toContain("local_org");
    expect(res.body.paidTiers).toContain("national_ngo");
    expect(res.body.paidTiers).toContain("international");
  });

  it("performs direct organization upgrade and registers tier history on checkout", async () => {
    const slug = `org-checkout-${crypto.randomUUID().slice(0, 6)}`;
    const orgId = await createOrg("Test Checkout Org", slug);

    const admin = await createUser("org_admin", "admin-checkout");
    await joinOrg(admin.id, orgId, "org_admin");
    const token = await loginAs(admin.email, admin.password);

    const res = await request(app)
      .post("/api/billing/checkout/local_org")
      .set("Authorization", `Bearer ${token}`)
      .send({ slug });

    expect(res.status).toBe(200);
    expect(res.body.url).toContain("checkout=success");
    expect(res.body.url).toContain("tier=local_org");
    expect(res.body.sessionId).toContain("mock_sess_");

    // Verify DB update
    const [updatedOrg] = await db
      .select()
      .from(organizationsTable)
      .where(eq(organizationsTable.id, orgId))
      .limit(1);

    expect(updatedOrg?.subscriptionTier).toBe("local_org");
    expect(updatedOrg?.subscriptionStatus).toBe("active");
    expect(updatedOrg?.stripeSubscriptionId).toContain("mock_sub_");

    // Verify Tier History entry
    const history = await db
      .select()
      .from(tierHistoryTable)
      .where(eq(tierHistoryTable.organizationId, orgId));

    expect(history).toHaveLength(1);
    expect(history[0].fromTier).toBe("initiator");
    expect(history[0].toTier).toBe("local_org");
    expect(history[0].reason).toBe("mock_checkout");
  });

  it("returns mock onboarding link and sets mock Stripe account ID", async () => {
    const slug = `org-connect-${crypto.randomUUID().slice(0, 6)}`;
    const orgId = await createOrg("Test Connect Org", slug);

    const admin = await createUser("org_admin", "admin-connect");
    await joinOrg(admin.id, orgId, "org_admin");
    const token = await loginAs(admin.email, admin.password);

    const res = await request(app)
      .post("/api/billing/connect/onboarding-link")
      .set("Authorization", `Bearer ${token}`)
      .send({ slug });

    expect(res.status).toBe(200);
    expect(res.body.url).toContain("connect=return");
    expect(res.body.expiresAt).toBeGreaterThan(Math.floor(Date.now() / 1000));

    // Verify DB update (stripeAccountId should be set)
    const [updatedOrg] = await db
      .select()
      .from(organizationsTable)
      .where(eq(organizationsTable.id, orgId))
      .limit(1);

    expect(updatedOrg?.stripeAccountId).toContain("acct_mock_");
  });
});
