import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, donationsTable, caseOutcomesTable, casesTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";

// ---------------------------------------------------------------------------
// Public financial-transparency aggregate — GET /api/transparency (transparency.ts).
//
// Asserts:
//   (1) the endpoint returns PII-FREE aggregates only — NO donor names/emails/
//       countries and NO per-gift rows appear anywhere in the response;
//   (2) the money→impact math is honest: our seeded paid gifts are reflected in
//       totalRaisedUsd / paidGiftCount; allocatedUsd & confirmedDeliveredUsd
//       account for our allocated/confirmed gifts; pctAllocated & pctConfirmed
//       equal the clamped/rounded ratio of those sums to the total actually
//       returned (robust against any other rows in the shared test DB);
//   (3) only PAID_STATUSES count as raised — a 'pending' and a 'cancelled' gift
//       we seed do NOT move the totals;
//   (4) verified, need-met case outcomes feed needsMetCount /
//       estimatedValueDeliveredUsd / confirmedOutcomeCount;
//   (5) the designation breakdown carries our seeded designations.
//
// The endpoint aggregates over the WHOLE dataset (it's a public site-wide
// figure), so rather than assert exact totals — fragile in the shared test DB —
// we capture a BASELINE before seeding and assert the DELTA equals our seed, and
// that the percentages are internally consistent with the returned sums.
// ---------------------------------------------------------------------------

const TAG = `transparency-${crypto.randomBytes(4).toString("hex")}`;
const createdReferences: string[] = [];
const caseRowIds: string[] = [];

// Distinctive PII strings we seed onto donor records — none must ever surface in
// the aggregate response.
const DONOR_NAME = `${TAG}-Generous-Donor`;
const DONOR_EMAIL = `${TAG}-donor@secret.test`;
const DONOR_COUNTRY = "PS";

type TransparencyBody = {
  ok: boolean;
  totalRaisedUsd: number;
  paidGiftCount: number;
  allocatedUsd: number;
  confirmedDeliveredUsd: number;
  pctAllocated: number;
  pctConfirmed: number;
  byDesignation: Array<{ designation: string; usd: number; count: number }>;
  confirmedOutcomeCount: number;
  estimatedValueDeliveredUsd: number;
  needsMetCount: number;
  generatedAt: string;
  isLikelyDemo?: boolean;
};

async function fetchTransparency(): Promise<TransparencyBody> {
  const res = await request(app).get("/api/transparency");
  expect(res.status).toBe(200);
  return res.body as TransparencyBody;
}

// Seed a paid donation directly (bypasses the donate route so we control
// allocation_status precisely). Carries PII so we can assert it never leaks.
async function insertDonation(opts: {
  amountUsd: number;
  designation: string;
  status: "paid" | "pending" | "cancelled";
  allocationStatus: "unallocated" | "allocated" | "delivered" | "confirmed";
}): Promise<string> {
  const reference = `GIVE-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  await db.insert(donationsTable).values({
    reference,
    designation: opts.designation,
    frequency: "one_time",
    amountUsd: opts.amountUsd,
    quantity: 1,
    donorName: DONOR_NAME,
    donorEmail: DONOR_EMAIL,
    donorCountry: DONOR_COUNTRY,
    anonymous: false,
    dedication: "",
    allocationStatus: opts.allocationStatus,
    status: opts.status,
    paymentProvider: "mock",
  });
  createdReferences.push(reference);
  return reference;
}

async function insertCase(): Promise<string> {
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
    status: "resolved",
    priorityScore: 50,
    priorityLevel: "medium",
    priorityReasons: JSON.stringify([]),
  });
  caseRowIds.push(id);
  return id;
}

// Captured before seeding so we can assert DELTAS in the shared DB.
let baseline: TransparencyBody;

beforeAll(async () => {
  baseline = await fetchTransparency();

  // Two PAID gifts: one unallocated, one confirmed. Plus a paid 'allocated' one.
  //   • $100 general, unallocated  → raised only
  //   • $200 medical, allocated    → raised + allocated
  //   • $300 family,  confirmed    → raised + allocated + confirmed-delivered
  await insertDonation({ amountUsd: 100, designation: "general", status: "paid", allocationStatus: "unallocated" });
  await insertDonation({ amountUsd: 200, designation: "medical", status: "paid", allocationStatus: "allocated" });
  await insertDonation({ amountUsd: 300, designation: "family", status: "paid", allocationStatus: "confirmed" });

  // A 'pending' and a 'cancelled' gift — MUST NOT count toward raised.
  await insertDonation({ amountUsd: 999, designation: "general", status: "pending", allocationStatus: "unallocated" });
  await insertDonation({ amountUsd: 777, designation: "general", status: "cancelled", allocationStatus: "confirmed" });

  // A verified, need-met case outcome with an estimated delivered value.
  const caseRowId = await insertCase();
  await db.insert(caseOutcomesTable).values({
    caseId: caseRowId,
    deliveredCategory: "food",
    deliveredSummaryAr: "",
    deliveredSummaryEn: "",
    quantity: 1,
    estimatedValueUsd: 250,
    metNeed: true,
    confirmedBy: "beneficiary",
    confirmedAt: new Date(),
  });
});

afterAll(async () => {
  if (createdReferences.length > 0) {
    await db.delete(donationsTable).where(inArray(donationsTable.reference, createdReferences));
  }
  if (caseRowIds.length > 0) {
    // case_outcomes cascades on case delete, but delete explicitly for clarity.
    await db.delete(caseOutcomesTable).where(inArray(caseOutcomesTable.caseId, caseRowIds));
    await db.delete(casesTable).where(inArray(casesTable.id, caseRowIds));
  }
});

describe("GET /api/transparency — PII-free money→impact aggregates", () => {
  it("(1) returns ok and the documented aggregate shape", async () => {
    const body = await fetchTransparency();
    expect(body.ok).toBe(true);
    expect(typeof body.totalRaisedUsd).toBe("number");
    expect(typeof body.paidGiftCount).toBe("number");
    expect(typeof body.allocatedUsd).toBe("number");
    expect(typeof body.confirmedDeliveredUsd).toBe("number");
    expect(typeof body.pctAllocated).toBe("number");
    expect(typeof body.pctConfirmed).toBe("number");
    expect(Array.isArray(body.byDesignation)).toBe(true);
    expect(typeof body.generatedAt).toBe("string");
  });

  it("(2) leaks NO PII — no donor name/email/country and no per-gift rows", async () => {
    const res = await request(app).get("/api/transparency");
    expect(res.status).toBe(200);
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain(DONOR_NAME);
    expect(raw).not.toContain(DONOR_EMAIL);
    expect(raw).not.toContain(DONOR_COUNTRY);
    // No per-gift rows: our seeded GIVE-* references must never appear.
    for (const ref of createdReferences) {
      expect(raw).not.toContain(ref);
    }
    // No donor-identifying keys anywhere in the response.
    expect(raw).not.toContain("donorName");
    expect(raw).not.toContain("donorEmail");
    expect(raw).not.toContain("reference");
  });

  it("(3) only PAID gifts count as raised — pending/cancelled are excluded", async () => {
    const body = await fetchTransparency();
    // We added exactly 3 PAID gifts totalling $600 over the baseline.
    expect(body.totalRaisedUsd - baseline.totalRaisedUsd).toBe(600);
    expect(body.paidGiftCount - baseline.paidGiftCount).toBe(3);
    // The $999 pending and $777 cancelled gifts did NOT move the total.
    expect(body.totalRaisedUsd - baseline.totalRaisedUsd).not.toBe(600 + 999);
    expect(body.totalRaisedUsd - baseline.totalRaisedUsd).not.toBe(600 + 777);
  });

  it("(4) allocated and confirmed-delivered sums reflect the seeded lifecycle", async () => {
    const body = await fetchTransparency();
    // allocated = allocated($200) + confirmed($300) = $500 over baseline.
    expect(body.allocatedUsd - baseline.allocatedUsd).toBe(500);
    // confirmed-delivered = just the confirmed gift ($300) over baseline.
    // The $777 'cancelled' gift, though allocation_status='confirmed', is NOT
    // paid money so it must NOT appear here.
    expect(body.confirmedDeliveredUsd - baseline.confirmedDeliveredUsd).toBe(300);
  });

  it("(5) percentages are the clamped, rounded ratio of the returned sums", async () => {
    const body = await fetchTransparency();
    const expectedAllocated = body.totalRaisedUsd > 0
      ? Math.max(0, Math.min(100, Math.round((body.allocatedUsd / body.totalRaisedUsd) * 100)))
      : 0;
    const expectedConfirmed = body.totalRaisedUsd > 0
      ? Math.max(0, Math.min(100, Math.round((body.confirmedDeliveredUsd / body.totalRaisedUsd) * 100)))
      : 0;
    expect(body.pctAllocated).toBe(expectedAllocated);
    expect(body.pctConfirmed).toBe(expectedConfirmed);
    // Honest bounds: every percentage is within 0-100.
    expect(body.pctAllocated).toBeGreaterThanOrEqual(0);
    expect(body.pctAllocated).toBeLessThanOrEqual(100);
    expect(body.pctConfirmed).toBeGreaterThanOrEqual(0);
    expect(body.pctConfirmed).toBeLessThanOrEqual(100);
    // confirmed is a subset of allocated, so its percentage cannot exceed it.
    expect(body.pctConfirmed).toBeLessThanOrEqual(body.pctAllocated);
  });

  it("(6) verified need-met outcomes feed needsMetCount / estimatedValueDeliveredUsd", async () => {
    const body = await fetchTransparency();
    expect(body.needsMetCount - baseline.needsMetCount).toBe(1);
    expect(body.confirmedOutcomeCount - baseline.confirmedOutcomeCount).toBe(1);
    expect(body.estimatedValueDeliveredUsd - baseline.estimatedValueDeliveredUsd).toBe(250);
  });

  it("(7) the designation breakdown includes our seeded paid designations", async () => {
    const body = await fetchTransparency();
    const byDesig = new Map(body.byDesignation.map((d) => [d.designation, d]));
    const medical = byDesig.get("medical");
    const family = byDesig.get("family");
    expect(medical).toBeDefined();
    expect(family).toBeDefined();
    // Each carries at least our seeded gift's money + count.
    expect(medical!.usd).toBeGreaterThanOrEqual(200);
    expect(family!.usd).toBeGreaterThanOrEqual(300);
    expect(medical!.count).toBeGreaterThanOrEqual(1);
    expect(family!.count).toBeGreaterThanOrEqual(1);
  });
});
