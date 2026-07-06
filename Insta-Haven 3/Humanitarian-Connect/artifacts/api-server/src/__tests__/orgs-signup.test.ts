import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  organizationsTable,
  organizationMembersTable,
  tierHistoryTable,
} from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ─── Test Suite: POST /api/orgs/signup ────────────────────────────────────────
//
// Locks in the wave-4 hardening: the three signup inserts (org + creator's
// org_admin membership + tier-history) must commit ATOMICALLY in one
// transaction, and a unique-slug race must surface as a clean 409 — never an
// orphan org or an uncaught 500. Also pins the input/auth/reserved-slug guards.

const TEST_TAG = `orgs-signup-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];

function uniqueSlug() {
  // kebab-case, starts with a letter, passes the route's slug regex.
  return `t-${crypto.randomBytes(6).toString("hex")}`;
}

function makeEmail(label: string) {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createUser(label: string) {
  const id = crypto.randomUUID();
  const email = makeEmail(label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `User ${label}`,
    role: "applicant",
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

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status}`);
  return res.body.token as string;
}

function validBody(slug: string) {
  return {
    slug,
    nameAr: "منظمة اختبار",
    nameEn: "Test Org",
    type: "ngo",
    descriptionAr: "وصف",
    descriptionEn: "desc",
    contactEmail: "contact@test.local",
    tier: "initiator",
    acceptTos: true,
  };
}

let founder: { id: string; email: string; password: string };
let rival: { id: string; email: string; password: string };
let founderToken: string;
let rivalToken: string;
const primarySlug = uniqueSlug();

beforeAll(async () => {
  founder = await createUser("founder");
  rival = await createUser("rival");
  founderToken = await loginAs(founder.email, founder.password);
  rivalToken = await loginAs(rival.email, rival.password);
});

afterAll(async () => {
  // FK-safe order: tier-history + memberships reference the org.
  if (createdOrgIds.length > 0) {
    await db.delete(tierHistoryTable).where(inArray(tierHistoryTable.organizationId, createdOrgIds));
    await db.delete(organizationMembersTable).where(inArray(organizationMembersTable.organizationId, createdOrgIds));
    await db.delete(organizationsTable).where(inArray(organizationsTable.id, createdOrgIds));
  }
  if (createdUserIds.length > 0) {
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
});

describe("POST /api/orgs/signup", () => {
  it("creates org + org_admin membership + tier-history atomically (201)", async () => {
    const res = await request(app)
      .post("/api/orgs/signup")
      .set("Authorization", `Bearer ${founderToken}`)
      .send(validBody(primarySlug));

    expect(res.status).toBe(201);
    expect(res.body.organization.slug).toBe(primarySlug);
    expect(res.body.organization.verificationStatus).toBe("pending");
    expect(res.body.organization.tier).toBe("initiator");

    const orgId = res.body.organization.id as string;
    createdOrgIds.push(orgId);

    // All three rows from the transaction must be present together.
    const [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.id, orgId)).limit(1);
    expect(org).toBeDefined();
    expect(org.createdById).toBe(founder.id);
    expect(org.subscriptionTier).toBe("initiator");

    const members = await db
      .select()
      .from(organizationMembersTable)
      .where(eq(organizationMembersTable.organizationId, orgId));
    expect(members).toHaveLength(1);
    expect(members[0].userId).toBe(founder.id);
    expect(members[0].orgRole).toBe("org_admin");
    expect(members[0].status).toBe("active");

    const history = await db
      .select()
      .from(tierHistoryTable)
      .where(eq(tierHistoryTable.organizationId, orgId));
    expect(history).toHaveLength(1);
    expect(history[0].toTier).toBe("initiator");
    expect(history[0].fromTier).toBeNull();
    expect(history[0].reason).toBe("self_signup");
    expect(history[0].actorUserId).toBe(founder.id);
  });

  it("rejects a duplicate slug with 409 slug_taken and creates no second org", async () => {
    const res = await request(app)
      .post("/api/orgs/signup")
      .set("Authorization", `Bearer ${rivalToken}`)
      .send(validBody(primarySlug));

    expect(res.status).toBe(409);
    expect(res.body.error).toBe("slug_taken");

    // Exactly one org must own the slug — no orphan/duplicate from the loser.
    const orgs = await db.select().from(organizationsTable).where(eq(organizationsTable.slug, primarySlug));
    expect(orgs).toHaveLength(1);
  });

  it("rejects a reserved slug with 409 slug_reserved", async () => {
    const res = await request(app)
      .post("/api/orgs/signup")
      .set("Authorization", `Bearer ${founderToken}`)
      .send(validBody("admin"));
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("slug_reserved");
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res = await request(app).post("/api/orgs/signup").send(validBody(uniqueSlug()));
    expect(res.status).toBe(401);
  });

  it("rejects invalid input (bad slug) with 400", async () => {
    const res = await request(app)
      .post("/api/orgs/signup")
      .set("Authorization", `Bearer ${founderToken}`)
      .send({ ...validBody("Bad_Slug!"), slug: "Bad_Slug!" });
    expect(res.status).toBe(400);
  });

  it("rejects missing ToS acceptance with 400", async () => {
    const body = validBody(uniqueSlug());
    delete (body as { acceptTos?: unknown }).acceptTos;
    const res = await request(app)
      .post("/api/orgs/signup")
      .set("Authorization", `Bearer ${founderToken}`)
      .send(body);
    expect(res.status).toBe(400);
  });
});
