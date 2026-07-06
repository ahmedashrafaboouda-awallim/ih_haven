import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  organizationsTable,
  organizationMembersTable,
} from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// R3-16: the global in-memory Dawri queue used to let any active org member
// check in / resolve ANY ticket (and read the beneficiary's name+phone), and
// fired the checkin webhook to orgs[0] instead of the relevant clinic. These
// tests pin the org-scoped behaviour: a ticket is bound to its booked clinic
// org, only that org's staff (or a super_admin) may act on or see its PII, the
// public board exposes no phone, and an unknown clinic slug is rejected.

const TAG = `dawri-scope-${crypto.randomBytes(4).toString("hex")}`;
const userIds: string[] = [];
const orgIds: string[] = [];

function makeEmail(label: string): string {
  // Lowercase: the login handler looks the user up by email.toLowerCase().trim(),
  // and Postgres varchar comparison is case-sensitive — a mixed-case label
  // (e.g. "staffA") would otherwise be stored mixed-case and never match.
  return `${TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`.toLowerCase();
}

async function createOrg(name: string): Promise<{ id: string; slug: string }> {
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
  orgIds.push(id);
  return { id, slug };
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
  userIds.push(id);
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
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.token as string;
}

afterAll(async () => {
  if (userIds.length > 0) {
    await db.delete(organizationMembersTable).where(inArray(organizationMembersTable.userId, userIds));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, userIds));
    await db.delete(usersTable).where(inArray(usersTable.id, userIds));
  }
  if (orgIds.length > 0) {
    await db.delete(organizationsTable).where(inArray(organizationsTable.id, orgIds));
  }
});

describe("Dawri org-scoped queue (R3-16)", () => {
  let clinicA: { id: string; slug: string };
  let clinicB: { id: string; slug: string };
  let staffAToken: string;
  let staffBToken: string;

  beforeAll(async () => {
    clinicA = await createOrg("Clinic A");
    clinicB = await createOrg("Clinic B");

    const staffA = await createUser("org_admin", "staffA");
    await joinOrg(staffA.id, clinicA.id, "org_admin");
    staffAToken = await loginAs(staffA.email, staffA.password);

    const staffB = await createUser("org_admin", "staffB");
    await joinOrg(staffB.id, clinicB.id, "org_admin");
    staffBToken = await loginAs(staffB.email, staffB.password);
  });

  it("binds a booked ticket to the selected clinic org", async () => {
    const res = await request(app).post("/api/dawri/queue/book").send({
      name: "سلمى عبد الله",
      phone: "+970599887766",
      purpose: "clinic",
      orgSlug: clinicA.slug,
    });
    expect(res.status).toBe(201);
    expect(res.body.orgId).toBe(clinicA.id);
  });

  it("rejects booking against an unknown clinic slug (no silent global fallback)", async () => {
    const res = await request(app).post("/api/dawri/queue/book").send({
      name: "اختبار",
      phone: "+970590000000",
      purpose: "clinic",
      orgSlug: "no-such-clinic-xyz",
    });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("ClinicNotFound");
  });

  it("hides beneficiary phone (and full name) on the PUBLIC board", async () => {
    const book = await request(app).post("/api/dawri/queue/book").send({
      name: "سلمى عبد الله",
      phone: "+970599887766",
      purpose: "clinic",
      orgSlug: clinicA.slug,
    });
    const ticketId = book.body.id;

    const pub = await request(app).get("/api/dawri/queue");
    expect(pub.status).toBe(200);
    const row = pub.body.activeQueue.find((q: any) => q.id === ticketId);
    expect(row).toBeDefined();
    // No phone field at all, and the surname is masked off the public label.
    expect(row.phone).toBeUndefined();
    expect(row.name).not.toContain("عبد الله");
    // The whole serialized board never contains the raw phone.
    expect(JSON.stringify(pub.body)).not.toContain("970599887766");
  });

  it("403s a different clinic's staff on checkin and leaks no PII", async () => {
    const book = await request(app).post("/api/dawri/queue/book").send({
      name: "كريم زياد",
      phone: "+970591112233",
      purpose: "clinic",
      orgSlug: clinicA.slug,
    });
    const ticketId = book.body.id;

    const cross = await request(app)
      .post(`/api/dawri/queue/${ticketId}/checkin`)
      .set("Authorization", `Bearer ${staffBToken}`);
    expect(cross.status).toBe(403);
    expect(JSON.stringify(cross.body)).not.toContain("970591112233");
    expect(JSON.stringify(cross.body)).not.toContain("كريم زياد");

    // The cross-tenant 403 must not have transitioned the ticket either.
    const pub = await request(app).get("/api/dawri/queue");
    const row = pub.body.activeQueue.find((q: any) => q.id === ticketId);
    expect(row.status).toBe("waiting");
  });

  it("excludes another clinic's tickets from /queue/manage but includes own + unassigned", async () => {
    const bookA = await request(app).post("/api/dawri/queue/book").send({
      name: "هدى سمير",
      phone: "+970592223344",
      purpose: "clinic",
      orgSlug: clinicA.slug,
    });
    const bookUnassigned = await request(app).post("/api/dawri/queue/book").send({
      name: "زائر مجهول",
      phone: "+970593334455",
      purpose: "supplies",
    });

    const manage = await request(app)
      .get("/api/dawri/queue/manage")
      .set("Authorization", `Bearer ${staffAToken}`);
    expect(manage.status).toBe(200);
    const ids = manage.body.activeQueue.map((q: any) => q.id);
    expect(ids).toContain(bookA.body.id); // own clinic ticket
    expect(ids).toContain(bookUnassigned.body.id); // unassigned ticket is shared

    // Staff A's manage view DOES carry full PII for their own clinic ticket.
    const ownRow = manage.body.activeQueue.find((q: any) => q.id === bookA.body.id);
    expect(ownRow.phone).toBe("+970592223344");
    expect(ownRow.ticketSecret).toBeUndefined();

    // Staff B's manage view must NOT contain clinic A's ticket.
    const manageB = await request(app)
      .get("/api/dawri/queue/manage")
      .set("Authorization", `Bearer ${staffBToken}`);
    expect(manageB.status).toBe(200);
    expect(manageB.body.activeQueue.some((q: any) => q.id === bookA.body.id)).toBe(false);
  });

  it("requires staff auth for /queue/manage", async () => {
    const res = await request(app).get("/api/dawri/queue/manage");
    expect(res.status).toBe(401);
  });

  it("lets the OWNING clinic's staff check in their ticket and see the phone", async () => {
    const book = await request(app).post("/api/dawri/queue/book").send({
      name: "نور حسين",
      phone: "+970594445566",
      purpose: "clinic",
      orgSlug: clinicA.slug,
    });
    const ticketId = book.body.id;

    const checkin = await request(app)
      .post(`/api/dawri/queue/${ticketId}/checkin`)
      .set("Authorization", `Bearer ${staffAToken}`);
    expect(checkin.status).toBe(200);
    expect(checkin.body.ticket.status).toBe("serving");
    expect(checkin.body.ticket.phone).toBe("+970594445566");
    expect(checkin.body.ticket.ticketSecret).toBeUndefined();
  });

  it("lets any active staff serve an UNASSIGNED ticket (anonymous happy path preserved)", async () => {
    const book = await request(app).post("/api/dawri/queue/book").send({
      name: "ضيف",
      phone: "+970595556677",
      purpose: "supplies",
    });
    expect(book.body.orgId).toBeNull();

    const checkin = await request(app)
      .post(`/api/dawri/queue/${book.body.id}/checkin`)
      .set("Authorization", `Bearer ${staffBToken}`);
    expect(checkin.status).toBe(200);
    expect(checkin.body.ticket.status).toBe("serving");
  });
});
