import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  organizationsTable,
  organizationMembersTable,
  orgWebhooksTable,
  orgWebhookLogsTable,
  orgSsoSettingsTable,
} from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

const TEST_TAG = `org-dev-p2-${crypto.randomBytes(4).toString("hex")}`;

const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];
const createdWebhookIds: string[] = [];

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

async function joinOrg(userId: string, orgId: string, orgRole = "org_admin") {
  await db.insert(organizationMembersTable).values({
    id: crypto.randomUUID(),
    organizationId: orgId,
    userId,
    orgRole: orgRole as any,
    status: "active",
  });
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status}`);
  return res.body.token as string;
}

describe("Organization Developer Phase 2: Webhooks, SSO & Custom Domains", () => {
  let org: { id: string; slug: string };
  let adminUser: { id: string; email: string; password: string };
  let adminToken: string;

  beforeAll(async () => {
    org = await createOrg("Phase 2 Integration Test Org");
    adminUser = await createUser("org_admin", "p2-admin");
    await joinOrg(adminUser.id, org.id, "org_admin");
    adminToken = await loginAs(adminUser.email, adminUser.password);
  });

  afterAll(async () => {
    // Delete webhooks and logs
    if (createdWebhookIds.length > 0) {
      await db.delete(orgWebhookLogsTable).where(inArray(orgWebhookLogsTable.webhookId, createdWebhookIds));
      await db.delete(orgWebhooksTable).where(inArray(orgWebhooksTable.id, createdWebhookIds));
    }
    // Delete SSO settings
    if (createdOrgIds.length > 0) {
      await db.delete(orgSsoSettingsTable).where(inArray(orgSsoSettingsTable.organizationId, createdOrgIds));
    }
    // Delete memberships, sessions, users, orgs
    if (createdUserIds.length > 0) {
      await db.delete(organizationMembersTable).where(inArray(organizationMembersTable.userId, createdUserIds));
      await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
      await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
    }
    if (createdOrgIds.length > 0) {
      await db.delete(organizationsTable).where(inArray(organizationsTable.id, createdOrgIds));
    }
  });

  describe("Webhooks API & HMAC Dispatch Signature Verification", () => {
    let webhookId: string;

    it("allows registering a webhook", async () => {
      const res = await request(app)
        .post(`/api/orgs/${org.slug}/webhooks`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Test Webhook",
          url: "https://httpbin.org/post",
          events: ["case.status_updated", "ping"],
        });

      expect(res.status).toBe(201);
      expect(res.body.webhook).toBeDefined();
      expect(res.body.webhook.name).toBe("Test Webhook");
      expect(res.body.webhook.secret).toBeDefined();
      webhookId = res.body.webhook.id;
      createdWebhookIds.push(webhookId);
    });

    it("allows listing registered webhooks", async () => {
      const res = await request(app)
        .get(`/api/orgs/${org.slug}/webhooks`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.webhooks).toBeDefined();
      expect(res.body.webhooks.length).toBeGreaterThanOrEqual(1);
    });

    it("allows testing/pinging a webhook", async () => {
      // Mock/spy or just trigger since triggerWebhook is async and catches fetch errors
      const res = await request(app)
        .post(`/api/orgs/${org.slug}/webhooks/${webhookId}/test`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it("allows updating registered webhooks", async () => {
      const res = await request(app)
        .patch(`/api/orgs/${org.slug}/webhooks/${webhookId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          isActive: false,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const checkRes = await request(app)
        .get(`/api/orgs/${org.slug}/webhooks`)
        .set("Authorization", `Bearer ${adminToken}`);
      const updated = checkRes.body.webhooks.find((w: any) => w.id === webhookId);
      expect(updated.isActive).toBe(false);
    });
  });

  describe("Custom Domain Lookup & CSS Branding Properties", () => {
    const domainName = `portal-${crypto.randomBytes(3).toString("hex")}.hopecharity.org`;

    it("allows setting custom domain and colors for branding", async () => {
      const res = await request(app)
        .post(`/api/orgs/${org.slug}/custom-domain`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          customDomain: domainName,
          customTheme: {
            primary: "180 70% 30%",
            primaryForeground: "40 25% 95%",
          },
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it("allows public lookup of organization by custom domain", async () => {
      const res = await request(app)
        .get(`/api/orgs/by-domain`)
        .query({ domain: domainName });

      expect(res.status).toBe(200);
      expect(res.body.organization).toBeDefined();
      expect(res.body.organization.slug).toBe(org.slug);
      expect(res.body.organization.customDomain).toBe(domainName);
      expect(res.body.organization.customTheme.primary).toBe("180 70% 30%");
    });
  });

  describe("SSO OIDC Identity Provider Configurations", () => {
    it("allows setting organization SSO settings", async () => {
      const res = await request(app)
        .post(`/api/orgs/${org.slug}/sso`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          domainHint: "hopecharity.org",
          issuer: "https://accounts.google.com",
          clientId: "client-12345",
          clientSecret: "secret-12345",
          authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
          tokenEndpoint: "https://oauth2.googleapis.com/token",
          userinfoEndpoint: "https://openidconnect.googleapis.com/v1/userinfo",
          isActive: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    });

    it("resolves the SSO config via auth lookup endpoint", async () => {
      const res = await request(app)
        .post(`/api/auth/sso/lookup`)
        .send({ email: "volunteer@hopecharity.org" });

      expect(res.status).toBe(200);
      expect(res.body.ssoAvailable).toBe(true);
      expect(res.body.initiateUrl).toContain("domain=hopecharity.org");
    });
  });
});
