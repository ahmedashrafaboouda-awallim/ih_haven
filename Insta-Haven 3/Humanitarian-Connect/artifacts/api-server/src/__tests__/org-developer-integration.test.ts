import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  organizationsTable,
  organizationMembersTable,
  orgApiKeysTable,
} from "@workspace/db";
import { eq, and, inArray, or } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

const TEST_TAG = `org-dev-${crypto.randomBytes(4).toString("hex")}`;

const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];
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

describe("Organization Developer Integration & API Keys", () => {
  let org: { id: string; slug: string };
  let adminUser: { id: string; email: string; password: string };
  let outsiderUser: { id: string; email: string; password: string };
  let adminToken: string;
  let outsiderToken: string;

  beforeAll(async () => {
    org = await createOrg("Dev Integration Test Org");
    adminUser = await createUser("org_admin", "dev-admin");
    outsiderUser = await createUser("field_officer", "dev-outsider");

    await joinOrg(adminUser.id, org.id, "org_admin");
    // Outsider is not part of this org

    adminToken = await loginAs(adminUser.email, adminUser.password);
    outsiderToken = await loginAs(outsiderUser.email, outsiderUser.password);
  });

  afterAll(async () => {
    // Delete keys
    if (createdKeyIds.length > 0) {
      await db.delete(orgApiKeysTable).where(inArray(orgApiKeysTable.id, createdKeyIds));
    }
    // Delete system users and memberships
    if (createdOrgIds.length > 0) {
      const sysUserIds = createdOrgIds.map((orgId) => {
        const sysHash = crypto.createHash("md5").update(orgId).digest("hex");
        return `${sysHash.slice(0, 8)}-${sysHash.slice(8, 12)}-${sysHash.slice(12, 16)}-${sysHash.slice(16, 20)}-${sysHash.slice(20)}`;
      });
      await db.delete(organizationMembersTable).where(
        or(
          inArray(organizationMembersTable.userId, sysUserIds),
          inArray(organizationMembersTable.userId, createdUserIds),
        ),
      );
      await db.delete(usersTable).where(inArray(usersTable.id, sysUserIds));
    }
    // Delete test users and profiles
    if (createdUserIds.length > 0) {
      await db.delete(organizationMembersTable).where(inArray(organizationMembersTable.userId, createdUserIds));
      await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
      await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
    }
    // Delete test orgs
    if (createdOrgIds.length > 0) {
      await db.delete(organizationsTable).where(inArray(organizationsTable.id, createdOrgIds));
    }
  });

  describe("API Key CRUD Operations", () => {
    let createdKeyId: string;
    let rawApiKey: string;

    it("allows an org admin to generate a new API key", async () => {
      const res = await request(app)
        .post(`/api/orgs/${org.slug}/api-keys`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Test API Key 1",
          whitelistedDomains: ["https://mysaasapp.com"],
        });

      if (res.status !== 201) {
        console.error("Failed to generate API Key, status:", res.status, "body:", res.body, "text:", res.text);
      }

      expect(res.status).toBe(201);
      expect(res.body.key).toBeDefined();
      expect(res.body.rawKey).toBeDefined();
      expect(res.body.rawKey).toMatch(/^rc_live_[a-f0-9]{48}$/);
      expect(res.body.key.name).toBe("Test API Key 1");
      expect(res.body.key.whitelistedDomains).toContain("https://mysaasapp.com");

      createdKeyId = res.body.key.id;
      rawApiKey = res.body.rawKey;
      createdKeyIds.push(createdKeyId);

      // Verify DB system user provisioning
      const sysHash = crypto.createHash("md5").update(org.id).digest("hex");
      const sysUserId = `${sysHash.slice(0, 8)}-${sysHash.slice(8, 12)}-${sysHash.slice(12, 16)}-${sysHash.slice(16, 20)}-${sysHash.slice(20)}`;
      const [sysUser] = await db.select().from(usersTable).where(eq(usersTable.id, sysUserId)).limit(1);
      expect(sysUser).toBeDefined();
      expect(sysUser.role).toBe("org_admin");

      const [membership] = await db
        .select()
        .from(organizationMembersTable)
        .where(
          and(
            eq(organizationMembersTable.userId, sysUserId),
            eq(organizationMembersTable.organizationId, org.id),
          ),
        )
        .limit(1);
      expect(membership).toBeDefined();
      expect(membership.orgRole).toBe("org_admin");
    });

    it("prevents non-members/outsiders from generating keys", async () => {
      const res = await request(app)
        .post(`/api/orgs/${org.slug}/api-keys`)
        .set("Authorization", `Bearer ${outsiderToken}`)
        .send({
          name: "Hacker Key",
        });

      expect(res.status).toBe(403);
    });

    it("allows listing of API keys by org admin", async () => {
      const res = await request(app)
        .get(`/api/orgs/${org.slug}/api-keys`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.keys)).toBe(true);
      expect(res.body.keys.length).toBeGreaterThanOrEqual(1);

      const foundKey = res.body.keys.find((k: { id: string }) => k.id === createdKeyId);
      expect(foundKey).toBeDefined();
      expect(foundKey.name).toBe("Test API Key 1");
      expect(foundKey.whitelistedDomains).toContain("https://mysaasapp.com");
    });

    it("prevents outsiders from listing API keys", async () => {
      const res = await request(app)
        .get(`/api/orgs/${org.slug}/api-keys`)
        .set("Authorization", `Bearer ${outsiderToken}`);

      expect(res.status).toBe(403);
    });

    it("allows updating of API key attributes", async () => {
      const res = await request(app)
        .patch(`/api/orgs/${org.slug}/api-keys/${createdKeyId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Updated API Key Name",
          whitelistedDomains: ["https://mysaasapp.com", "https://another-domain.com"],
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify in DB/listing
      const listRes = await request(app)
        .get(`/api/orgs/${org.slug}/api-keys`)
        .set("Authorization", `Bearer ${adminToken}`);
      
      const foundKey = listRes.body.keys.find((k: { id: string }) => k.id === createdKeyId);
      expect(foundKey.name).toBe("Updated API Key Name");
      expect(foundKey.whitelistedDomains).toContain("https://another-domain.com");
    });

    it("authenticates correctly using the raw key header", async () => {
      // Use the newly created API key header on a requireAuth route (e.g. GET API keys)
      const res = await request(app)
        .get(`/api/orgs/${org.slug}/api-keys`)
        .set("x-api-key", rawApiKey);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.keys)).toBe(true);
    });

    it("denies access with an invalid API key", async () => {
      const res = await request(app)
        .get(`/api/orgs/${org.slug}/api-keys`)
        .set("x-api-key", "rc_live_some_fake_nonexistent_key_string_abc");

      expect(res.status).toBe(401);
    });

    it("denies access if API key is deactivated", async () => {
      // Deactivate key
      await request(app)
        .patch(`/api/orgs/${org.slug}/api-keys/${createdKeyId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ isActive: false });

      // Use it
      const res = await request(app)
        .get(`/api/orgs/${org.slug}/api-keys`)
        .set("x-api-key", rawApiKey);

      expect(res.status).toBe(401);

      // Reactivate for further tests
      await request(app)
        .patch(`/api/orgs/${org.slug}/api-keys/${createdKeyId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ isActive: true });
    });

    it("allows revoking (deleting) an API key", async () => {
      const res = await request(app)
        .delete(`/api/orgs/${org.slug}/api-keys/${createdKeyId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Try using deleted key
      const deletedRes = await request(app)
        .get(`/api/orgs/${org.slug}/api-keys`)
        .set("x-api-key", rawApiKey);
      expect(deletedRes.status).toBe(401);
    });
  });

  describe("Dynamic CORS and CSP Overrides", () => {
    let rawApiKey: string;

    beforeAll(async () => {
      // Create a fresh active key with whitelisted domains
      const res = await request(app)
        .post(`/api/orgs/${org.slug}/api-keys`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "CORS CSP Test Key",
          whitelistedDomains: ["https://trustedsaas.com", "https://another-trusted.net"],
        });
      rawApiKey = res.body.rawKey;
      createdKeyIds.push(res.body.key.id);
    });

    it("includes allowed origin in CORS headers for whitelisted domain requests", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Origin", "https://trustedsaas.com");

      // Note: express CORS middleware sets Access-Control-Allow-Origin: origin if origin matches corsOriginResolver.
      expect(res.headers["access-control-allow-origin"]).toBe("https://trustedsaas.com");
      expect(res.headers["access-control-allow-credentials"]).toBe("true");
    });

    it("rejects/omits allowed origin in CORS for unauthorized domains", async () => {
      // Note: Supertest / superagent throws an error or fails if CORS middleware returns an error callback.
      // Since corsOriginResolver uses callback(new Error('Not allowed by CORS')) for invalid domains,
      // it returns a 500 error or cors error. Let's verify that.
      const res = await request(app)
        .get("/api/auth/me")
        .set("Origin", "https://malicioussaas.com");

      expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    });

    it("includes the authorized origin in CSP frame-ancestors when Origin/Referer is present", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Origin", "https://trustedsaas.com");

      // Verify that CSP contains frame-ancestors including the origin
      const csp = res.headers["content-security-policy"];
      expect(csp).toBeDefined();
      expect(csp).toContain("frame-ancestors 'self' https://trustedsaas.com");
    });

    it("falls back to frame-ancestors 'self' for unauthorized domains", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Referer", "https://malicioussaas.com");

      const csp = res.headers["content-security-policy"];
      expect(csp).toBeDefined();
      expect(csp).toContain("frame-ancestors 'self'");
      expect(csp).not.toContain("https://malicioussaas.com");
    });
  });

  describe("Read-only API key scope (server-wide write chokepoint)", () => {
    let readOnlyRawKey: string;

    beforeAll(async () => {
      // Mint a read_only-scoped key (admin token mints it; the key itself is
      // what we then exercise via x-api-key).
      const res = await request(app)
        .post(`/api/orgs/${org.slug}/api-keys`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Read Only Key", scope: "read_only" });

      if (res.status !== 201) {
        console.error("Failed to mint read_only key, status:", res.status, "body:", res.body);
      }
      expect(res.status).toBe(201);
      expect(res.body.key.scope).toBe("read_only");
      readOnlyRawKey = res.body.rawKey;
      createdKeyIds.push(res.body.key.id);
    });

    // (a) A read_only key is genuinely authorized for permission-gated reads.
    //
    // NOTE: org-management reads (GET api-keys / webhooks / etc.) are
    // ensureCanManage-gated, which now denies read_only keys (their shared
    // system-user keeps org_admin membership, but ensureCanManage shortcuts on
    // req.apiKeyScope==='read_only'), so they return 403 — see the dedicated
    // 403 assertion below. To prove a real authorized read path we instead hit
    // a route gated by requirePermission, not ensureCanManage. A read_only key's
    // synthesized user is downgraded to role 'auditor' (rbac.ts), which holds
    // 'dashboard:read', so GET /api/dashboard/summary is reachable; it's a GET,
    // so the server-wide write chokepoint also lets it through. The endpoint
    // returns global counts (numbers), so it succeeds regardless of seeded data.
    it("allows a permission-gated GET (dashboard summary) with a read_only key", async () => {
      const res = await request(app)
        .get(`/api/dashboard/summary`)
        .set("x-api-key", readOnlyRawKey);

      expect(res.status).toBe(200);
      expect(typeof res.body.totalCases).toBe("number");
    });

    // (a.2) Conversely, org-management reads are ensureCanManage-gated and so a
    // read_only key is denied them (403) — read_only keys cannot read the
    // org-management surface (API keys / webhooks / SSO / etc.).
    it("denies an org-management GET (list API keys) for a read_only key (403)", async () => {
      const res = await request(app)
        .get(`/api/orgs/${org.slug}/api-keys`)
        .set("x-api-key", readOnlyRawKey);

      expect(res.status).toBe(403);
    });

    // (b) Representative writes are all 403 thanks to the requireAuth chokepoint.

    // org-management write: creating another API key.
    it("blocks creating another API key with a read_only key (403)", async () => {
      const res = await request(app)
        .post(`/api/orgs/${org.slug}/api-keys`)
        .set("x-api-key", readOnlyRawKey)
        .send({ name: "Should Not Exist", scope: "admin" });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Forbidden");
    });

    // org-management write: PATCH an API key.
    it("blocks PATCH of an API key with a read_only key (403)", async () => {
      const res = await request(app)
        .patch(`/api/orgs/${org.slug}/api-keys/${createdKeyIds[0]}`)
        .set("x-api-key", readOnlyRawKey)
        .send({ name: "Hijacked Name" });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Forbidden");
    });

    // org-management write: DELETE an API key.
    it("blocks DELETE of an API key with a read_only key (403)", async () => {
      const res = await request(app)
        .delete(`/api/orgs/${org.slug}/api-keys/${createdKeyIds[0]}`)
        .set("x-api-key", readOnlyRawKey);

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Forbidden");
    });

    // NON-org-management org write #1: staff permissions PUT (staff.ts router).
    // This router authorizes off the shared system-user's org_admin membership,
    // so it would have allowed the write before the R2-2 chokepoint.
    it("blocks a staff permissions PUT (non-org-management write) with a read_only key (403)", async () => {
      const res = await request(app)
        .put(`/api/orgs/${org.slug}/staff/permissions/${adminUser.id}`)
        .set("x-api-key", readOnlyRawKey)
        .send({ title: "Hacked", orgRole: "viewer", rolePreset: "custom", permissions: {} });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Forbidden");
    });

    // NON-org-management org write #2: webhook create (org-webhooks via
    // org-management router is org-management; pick a webhook create which the
    // shared system-user membership would otherwise have authorized).
    it("blocks a webhook create with a read_only key (403)", async () => {
      const res = await request(app)
        .post(`/api/orgs/${org.slug}/webhooks`)
        .set("x-api-key", readOnlyRawKey)
        .send({
          name: "RO Hook",
          url: "https://example.com/hook",
          events: ["case.created"],
        });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Forbidden");
    });
  });

  // R2-11: PUT /api/orgs/:slug/staff/permissions/:userId guards.
  // Driven with a Bearer admin/super-admin JWT (NOT an x-api-key) so the
  // read_only write chokepoint never masks the route's own 400/403 logic.
  describe("Staff permissions PUT guards (R2-11)", () => {
    let staffOrg: { id: string; slug: string };
    let staffSuperAdmin: { id: string; email: string; password: string };
    let staffSuperAdminToken: string;
    let staffOrgAdmin: { id: string; email: string; password: string };
    let staffOrgAdminToken: string;
    let staffSecondAdmin: { id: string; email: string; password: string };
    let staffSuperAdminMember: { id: string; email: string; password: string };

    beforeAll(async () => {
      staffOrg = await createOrg("Staff Perm Guard Org");

      // A platform super_admin to act as the privileged actor.
      staffSuperAdmin = await createUser("super_admin", "staff-sa");
      // A plain org_admin actor (org_admin membership, non-super platform role).
      staffOrgAdmin = await createUser("org_admin", "staff-admin");
      // A second org_admin member so the org has 2 active admins (lets us demote
      // one of them without tripping the last-admin guard where we don't want to).
      staffSecondAdmin = await createUser("org_admin", "staff-admin2");
      // A member whose PLATFORM role is super_admin (the protected target).
      staffSuperAdminMember = await createUser("super_admin", "staff-sa-member");

      await joinOrg(staffOrgAdmin.id, staffOrg.id, "org_admin");
      await joinOrg(staffSecondAdmin.id, staffOrg.id, "org_admin");
      await joinOrg(staffSuperAdminMember.id, staffOrg.id, "viewer");

      staffSuperAdminToken = await loginAs(staffSuperAdmin.email, staffSuperAdmin.password);
      staffOrgAdminToken = await loginAs(staffOrgAdmin.email, staffOrgAdmin.password);
    });

    // (a) Unknown orgRole -> 400 (zod enum rejects before any DB work).
    it("rejects an unknown orgRole with 400", async () => {
      const res = await request(app)
        .put(`/api/orgs/${staffOrg.slug}/staff/permissions/${staffSecondAdmin.id}`)
        .set("Authorization", `Bearer ${staffSuperAdminToken}`)
        .send({ title: "Bad Role", orgRole: "root", rolePreset: "custom", permissions: {} });

      expect(res.status).toBe(400);
    });

    // (b) A non-super-admin actor cannot target a super_admin member -> 403.
    it("blocks a non-super-admin actor from modifying a super_admin member (403)", async () => {
      const res = await request(app)
        .put(`/api/orgs/${staffOrg.slug}/staff/permissions/${staffSuperAdminMember.id}`)
        .set("Authorization", `Bearer ${staffOrgAdminToken}`)
        .send({ title: "Demote", orgRole: "viewer", rolePreset: "custom", permissions: {} });

      expect(res.status).toBe(403);
    });

    // (c) Demoting the last active org_admin -> 400. Uses a fresh org seeded with
    // exactly one org_admin so the guard fires deterministically.
    it("blocks demoting the last active org_admin with 400", async () => {
      const soloOrg = await createOrg("Solo Admin Org");
      const soloAdmin = await createUser("org_admin", "solo-admin");
      await joinOrg(soloAdmin.id, soloOrg.id, "org_admin");

      const res = await request(app)
        .put(`/api/orgs/${soloOrg.slug}/staff/permissions/${soloAdmin.id}`)
        .set("Authorization", `Bearer ${staffSuperAdminToken}`)
        .send({ title: "Last Admin", orgRole: "viewer", rolePreset: "custom", permissions: {} });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("cannot demote last admin");
    });
  });
});
