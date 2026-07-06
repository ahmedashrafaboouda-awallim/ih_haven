import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  casesTable,
  caseEventsTable,
  caseNotesTable,
  caseOutcomesTable,
  donationsTable,
  ledgerEventsTable,
  activityLogsTable,
} from "@workspace/db";
import { eq, inArray, sql } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ---------------------------------------------------------------------------
// Impact-loop spine (Phase 1): give → case → verified outcome → causal ledger.
//
// End-to-end trace at the data layer:
//   1. A MOCK (dev) paid donation emits PII-free, amount-BUCKETED
//      'donation_received' + 'receipt_issued' ledger events.
//   2. A donation allocated to a case persists allocatedCaseId/allocationStatus
//      and emits 'donation_allocated'.
//   3. Closing a case WITH a verified outcome (as a field officer) writes a
//      case_outcomes row, appends an 'outcome' case_events row (so TrackCase
//      shows it), emits 'outcome_verified', and flips the linked donation to
//      allocationStatus 'confirmed'.
//   4. Closing a case WITHOUT an outcome (and without the override) is rejected
//      with 400 for a non-oversight role.
//   5. Ledger subjects carry NO PII and the gift amount is bucketed.
//
// Mock path requires: STRIPE not live (no STRIPE_SECRET_KEY) + NODE_ENV !=
// production. The throwaway test DB auto-mints an ephemeral ledger key, so
// emits succeed. emitSafe is fire-and-forget, so we poll for ledger rows.
// ---------------------------------------------------------------------------

const TAG = `impact-loop-${crypto.randomBytes(4).toString("hex")}`;
const userIds: string[] = [];
const caseRowIds: string[] = [];
// Public tracking codes (UPPERCASE) of the cases we create — case_events key on
// the tracking code, not the internal id, so teardown deletes them by code.
const caseTrackingCodes: string[] = [];
const giftRefs: string[] = [];

function makeEmail(label: string): string {
  // Lowercase: the login handler looks the user up by email.toLowerCase().trim().
  return `${TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`.toLowerCase();
}

let prevStripeKey: string | undefined;
let prevBillingMock: string | undefined;

beforeAll(() => {
  // Force the honest MOCK donate path: no live Stripe.
  prevStripeKey = process.env.STRIPE_SECRET_KEY;
  prevBillingMock = process.env.BILLING_MOCK;
  delete process.env.STRIPE_SECRET_KEY;
  process.env.BILLING_MOCK = "true";
});

afterAll(async () => {
  if (prevStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
  else process.env.STRIPE_SECRET_KEY = prevStripeKey;
  if (prevBillingMock === undefined) delete process.env.BILLING_MOCK;
  else process.env.BILLING_MOCK = prevBillingMock;

  // NOTE: ledger_events is append-only — a BEFORE DELETE trigger (migration
  // 0045) RAISES on any delete, so we deliberately do NOT clean up the emitted
  // ledger rows here (they are harmless, PII-free, and the established pattern
  // for ledger-emitting tests is to leave them). We only clean the donations.
  if (giftRefs.length > 0) {
    await db.delete(donationsTable).where(inArray(donationsTable.reference, giftRefs));
  }
  if (caseRowIds.length > 0) {
    // case_notes reference cases.id AND users.id with NO onDelete cascade, so
    // they must be removed explicitly BEFORE the cases/users below — otherwise
    // `delete cases` throws on the FK, the teardown aborts, and this suite's
    // users leak into the shared test DB and break later files' global
    // `delete from users`. (The super_admin administrative force-close in test
    // 4c records a case_note from its `note`.)
    await db.delete(caseNotesTable).where(inArray(caseNotesTable.caseId, caseRowIds));
    // case_outcomes cascades on case delete, but delete explicitly for clarity.
    await db.delete(caseOutcomesTable).where(inArray(caseOutcomesTable.caseId, caseRowIds));
    // case_events key on the short tracking code (stored UPPERCASE), so delete
    // them by the codes we recorded at create time — not via a raw `= ANY(...)`
    // over the internal ids (drizzle expands a JS array to a tuple, and
    // `ANY((tuple))` is a Postgres type error that would abort this teardown).
    if (caseTrackingCodes.length > 0) {
      await db.delete(caseEventsTable).where(inArray(caseEventsTable.trackingCode, caseTrackingCodes));
    }
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.caseId, caseRowIds));
    await db.delete(casesTable).where(inArray(casesTable.id, caseRowIds));
  }
  if (userIds.length > 0) {
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, userIds));
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, userIds));
    await db.delete(usersTable).where(inArray(usersTable.id, userIds));
  }
});

async function createUser(role: "super_admin" | "field_officer", label: string) {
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

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status}`);
  return res.body.token as string;
}

async function createCase(): Promise<{ id: string; caseId: string }> {
  const id = crypto.randomUUID();
  const caseId = `CASE-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  await db.insert(casesTable).values({
    id,
    caseId,
    fullName: `${TAG} Beneficiary`,
    phone: "+970599000000",
    governorate: "Gaza",
    area: "Test Area",
    familySize: 4,
    childrenCount: 2,
    elderlyCount: 0,
    disabilityCount: 0,
    urgencyLevel: "high",
    needTypes: JSON.stringify(["food"]),
    description: `${TAG} seed case`,
    contactMethod: "phone",
    hasPregnancy: false,
    hasChronicIllness: false,
    consentGiven: true,
    status: "new",
    priorityScore: 50,
    priorityLevel: "medium",
    priorityReasons: JSON.stringify([]),
  });
  caseRowIds.push(id);
  caseTrackingCodes.push(caseId.toUpperCase());
  return { id, caseId };
}

async function ledgerEventsForGift(giftRef: string) {
  return db
    .select()
    .from(ledgerEventsTable)
    .where(sql`${ledgerEventsTable.subject} ->> 'giftRef' = ${giftRef}`)
    .orderBy(ledgerEventsTable.sequenceNumber);
}

// emitSafe is fire-and-forget; poll until the expected event types appear.
async function waitForLedgerTypes(giftRef: string, types: string[], timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const rows = await ledgerEventsForGift(giftRef);
    const present = new Set(rows.map((r) => r.type));
    if (types.every((t) => present.has(t))) return rows;
    if (Date.now() > deadline) return rows;
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function waitForOutcomeLedger(caseRef: string, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const rows = await db
      .select()
      .from(ledgerEventsTable)
      .where(
        sql`${ledgerEventsTable.type} = 'outcome_verified' AND ${ledgerEventsTable.subject} ->> 'caseRef' = ${caseRef}`,
      )
      .limit(1);
    if (rows.length > 0) return rows[0];
    if (Date.now() > deadline) return null;
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe("Impact-loop spine: give → case → verified outcome → ledger", () => {
  it("(1) a mock paid donation emits donation_received + receipt_issued with NO PII and a bucketed amount", async () => {
    const res = await request(app)
      .post("/api/giving/donate")
      .send({
        amountUsd: 120,
        designation: "food_parcel",
        donorName: "Generous Donor",
        donorEmail: "donor@test.local",
      });
    expect(res.status).toBe(201);
    expect(res.body.mock).toBe(true);
    const ref = res.body.reference as string;
    expect(ref).toMatch(/^GIVE-/);
    giftRefs.push(ref);

    const rows = await waitForLedgerTypes(ref, ["donation_received", "receipt_issued"]);
    const types = rows.map((r) => r.type);
    expect(types).toContain("donation_received");
    expect(types).toContain("receipt_issued");

    const received = rows.find((r) => r.type === "donation_received")!;
    const subj = received.subject as Record<string, unknown>;
    // Amount BUCKETED, never the exact 120.
    expect(subj.amountBucket).toBe("100-250");
    expect(subj.provider).toBe("mock");
    expect(subj.designation).toBe("food_parcel");
    // PII-free: no donor name/email anywhere in any subject.
    const allSubjects = JSON.stringify(rows.map((r) => r.subject));
    expect(allSubjects).not.toContain("Generous Donor");
    expect(allSubjects).not.toContain("donor@test.local");
    expect(allSubjects).not.toContain("120");
  });

  it("(2) allocating a donation to a case persists the columns + emits donation_allocated", async () => {
    const { id: caseRowId } = await createCase();
    const res = await request(app)
      .post("/api/giving/donate")
      .send({
        amountUsd: 600,
        designation: "family",
        allocatedCaseId: caseRowId,
      });
    expect(res.status).toBe(201);
    const ref = res.body.reference as string;
    giftRefs.push(ref);

    const [row] = await db
      .select()
      .from(donationsTable)
      .where(eq(donationsTable.reference, ref))
      .limit(1);
    expect(row.allocatedCaseId).toBe(caseRowId);
    expect(row.allocationStatus).toBe("allocated");

    const rows = await waitForLedgerTypes(ref, ["donation_received", "donation_allocated"]);
    const allocated = rows.find((r) => r.type === "donation_allocated")!;
    expect(allocated).toBeDefined();
    const subj = allocated.subject as Record<string, unknown>;
    expect(subj.amountBucket).toBe("500-1000");
    // The public, signed chain carries only the TARGET KIND — never the internal
    // case primary key. The donor's private GET /:ref re-derives the exact case.
    expect(subj.target).toBe("case");
    expect(subj.allocatedCaseId).toBeUndefined();
    expect(JSON.stringify(subj)).not.toContain(caseRowId);
  });

  it("(3) closing a case WITH an outcome writes case_outcomes, appends a timeline row, emits outcome_verified, and flips linked donations to confirmed", async () => {
    const { id: caseRowId, caseId } = await createCase();

    // Allocate a gift to this case.
    const giftRes = await request(app)
      .post("/api/giving/donate")
      .send({ amountUsd: 300, designation: "medical", allocatedCaseId: caseRowId });
    expect(giftRes.status).toBe(201);
    const giftRef = giftRes.body.reference as string;
    giftRefs.push(giftRef);

    // Field officer closes the case WITH a verified outcome.
    const fo = await createUser("field_officer", "fo");
    const foToken = await loginAs(fo.email, fo.password);

    const closeRes = await request(app)
      .patch(`/api/cases/${caseRowId}`)
      .set("Authorization", `Bearer ${foToken}`)
      .send({
        status: "resolved",
        outcome: {
          deliveredCategory: "medicine",
          deliveredSummary: "Delivered a month of insulin and dressings.",
          metNeed: true,
          confirmedBy: "beneficiary",
          quantity: 1,
          estimatedValueUsd: 250,
        },
      });
    expect(closeRes.status).toBe(200);

    // case_outcomes row written in the same transaction.
    const [outcome] = await db
      .select()
      .from(caseOutcomesTable)
      .where(eq(caseOutcomesTable.caseId, caseRowId))
      .limit(1);
    expect(outcome).toBeDefined();
    expect(outcome.deliveredCategory).toBe("medicine");
    expect(outcome.metNeed).toBe(true);
    expect(outcome.confirmedBy).toBe("beneficiary");
    expect(outcome.confirmedAt).not.toBeNull();

    // An 'outcome' kind timeline row was appended (so TrackCase shows it).
    const events = await db
      .select()
      .from(caseEventsTable)
      .where(eq(caseEventsTable.trackingCode, caseId.toUpperCase()));
    expect(events.some((e) => e.kind === "outcome")).toBe(true);

    // The linked donation is flipped to 'confirmed'.
    const [gift] = await db
      .select({ allocationStatus: donationsTable.allocationStatus })
      .from(donationsTable)
      .where(eq(donationsTable.reference, giftRef))
      .limit(1);
    expect(gift.allocationStatus).toBe("confirmed");

    // outcome_verified emitted, PII-free, naming the linked gift ref.
    const led = await waitForOutcomeLedger(caseId);
    expect(led).not.toBeNull();
    const subj = led!.subject as Record<string, unknown>;
    expect(subj.caseRef).toBe(caseId);
    expect(subj.deliveredCategory).toBe("medicine");
    expect(subj.metNeed).toBe(true);
    expect(Array.isArray(subj.linkedGiftRefs)).toBe(true);
    expect(subj.linkedGiftRefs as string[]).toContain(giftRef);
    // PII-free: never the beneficiary name nor the free-text summary.
    const subjStr = JSON.stringify(subj);
    expect(subjStr).not.toContain(`${TAG} Beneficiary`);
    expect(subjStr).not.toContain("insulin");

    // The donor trace endpoint stitches it together.
    const trace = await request(app).get(`/api/giving/${giftRef}`);
    expect(trace.status).toBe(200);
    expect(trace.body.gift.allocationStatus).toBe("confirmed");
    expect(trace.body.outcome).not.toBeNull();
    expect(trace.body.outcome.deliveredCategory).toBe("medicine");
    expect(trace.body.ledgerEvents.length).toBeGreaterThanOrEqual(2);
  });

  it("(4) closing a case WITHOUT an outcome (non-oversight role, no override) is rejected", async () => {
    const { id: caseRowId } = await createCase();
    const fo = await createUser("field_officer", "fo-reject");
    const foToken = await loginAs(fo.email, fo.password);

    const res = await request(app)
      .patch(`/api/cases/${caseRowId}`)
      .set("Authorization", `Bearer ${foToken}`)
      .send({ status: "resolved", note: "no outcome here" });
    expect(res.status).toBe(400);

    // The case must NOT have been flipped to resolved.
    const [c] = await db
      .select({ status: casesTable.status })
      .from(casesTable)
      .where(eq(casesTable.id, caseRowId))
      .limit(1);
    expect(c.status).toBe("new");
  });

  it("(4b) a field officer is FORBIDDEN from force-closing without an outcome", async () => {
    const { id: caseRowId } = await createCase();
    const fo = await createUser("field_officer", "fo-force");
    const foToken = await loginAs(fo.email, fo.password);

    const res = await request(app)
      .patch(`/api/cases/${caseRowId}`)
      .set("Authorization", `Bearer ${foToken}`)
      .send({ status: "resolved", closeWithoutOutcome: true });
    expect(res.status).toBe(403);
  });

  it("(4c) an oversight admin MAY administratively close without an outcome (no outcome row)", async () => {
    const { id: caseRowId } = await createCase();
    const admin = await createUser("super_admin", "admin-force");
    const adminToken = await loginAs(admin.email, admin.password);

    const res = await request(app)
      .patch(`/api/cases/${caseRowId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "resolved", note: "duplicate — closing administratively" });
    expect(res.status).toBe(200);

    const outcomes = await db
      .select()
      .from(caseOutcomesTable)
      .where(eq(caseOutcomesTable.caseId, caseRowId));
    expect(outcomes.length).toBe(0);
  });
});
