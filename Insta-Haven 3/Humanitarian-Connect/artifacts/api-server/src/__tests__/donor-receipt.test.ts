import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, donationsTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";

// ---------------------------------------------------------------------------
// Donor "account-lite" — frequency on the trace + ref-gated receipt resend.
//
// Two additive, no-login, ref-gated behaviours on giving.ts:
//   1. GET /api/giving/:ref now includes `gift.frequency` (one_time | monthly)
//      so the donor surface can flag a recurring gift.
//   2. POST /api/giving/:ref/resend-receipt re-sends the emailed receipt to the
//      email already on file for the gift — with strict ANTI-ENUMERATION:
//        • a well-formed ref ALWAYS returns the SAME generic 200 { ok: true },
//          whether or not the gift exists or has an email (no oracle);
//        • a bad-shape ref returns 404 (identical to GET /:ref);
//        • the response NEVER reveals existence, the donor email, or send state.
//
// Forces the honest MOCK donate path (no live Stripe + NODE_ENV != production)
// so creating a gift via POST /api/giving/donate persists it 'paid' immediately
// with the donorEmail we pass — giving us a real ref WITH an email to resend to.
// Email send is mock (saved to scratch) so resend never hits a real provider.
// ---------------------------------------------------------------------------

const giftRefs: string[] = [];

let prevStripeKey: string | undefined;
let prevBillingMock: string | undefined;
let prevEmailMock: string | undefined;

beforeAll(() => {
  // Honest MOCK donate path: no live Stripe.
  prevStripeKey = process.env.STRIPE_SECRET_KEY;
  prevBillingMock = process.env.BILLING_MOCK;
  prevEmailMock = process.env.EMAIL_MOCK;
  delete process.env.STRIPE_SECRET_KEY;
  process.env.BILLING_MOCK = "true";
  // Receipt email goes to the local scratch mock (never a real provider).
  process.env.EMAIL_MOCK = "true";
});

afterAll(async () => {
  if (prevStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
  else process.env.STRIPE_SECRET_KEY = prevStripeKey;
  if (prevBillingMock === undefined) delete process.env.BILLING_MOCK;
  else process.env.BILLING_MOCK = prevBillingMock;
  if (prevEmailMock === undefined) delete process.env.EMAIL_MOCK;
  else process.env.EMAIL_MOCK = prevEmailMock;

  if (giftRefs.length > 0) {
    await db.delete(donationsTable).where(inArray(donationsTable.reference, giftRefs));
  }
});

// The resend endpoint is guarded by a tight 3/hour/IP limiter (it sends mail).
// app.ts sets `trust proxy = 1`, so express derives req.ip from X-Forwarded-For
// and express-rate-limit keys on req.ip — so giving each resend request its own
// source IP keeps every test well under the cap regardless of run order. A small
// counter makes each IP unique within the suite.
let ipCounter = 0;
function freshIp(): string {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

// Create a real MOCK 'paid' gift (with an email on file) via the donate route.
async function createGift(opts: {
  amountUsd?: number;
  designation?: string;
  frequency?: "one_time" | "monthly";
  donorEmail?: string | null;
}): Promise<string> {
  const body: Record<string, unknown> = {
    amountUsd: opts.amountUsd ?? 75,
    designation: opts.designation ?? "general",
    frequency: opts.frequency ?? "one_time",
  };
  if (opts.donorEmail !== null) body.donorEmail = opts.donorEmail ?? "donor-receipt@test.local";
  const res = await request(app).post("/api/giving/donate").send(body);
  expect(res.status).toBe(201);
  expect(res.body.mock).toBe(true);
  const ref = res.body.reference as string;
  expect(ref).toMatch(/^GIVE-/);
  giftRefs.push(ref);
  return ref;
}

describe("Donor receipt resend + frequency on the gift trace", () => {
  it("(1) GET /:ref now includes gift.frequency (monthly)", async () => {
    const ref = await createGift({ frequency: "monthly", designation: "food_parcel" });
    const res = await request(app).get(`/api/giving/${ref}`);
    expect(res.status).toBe(200);
    expect(res.body.gift.frequency).toBe("monthly");
  });

  it("(1b) GET /:ref includes gift.frequency (one_time) for a non-recurring gift", async () => {
    const ref = await createGift({ frequency: "one_time" });
    const res = await request(app).get(`/api/giving/${ref}`);
    expect(res.status).toBe(200);
    expect(res.body.gift.frequency).toBe("one_time");
  });

  it("(2) resend-receipt returns the generic 200 { ok: true } for a real ref WITH an email — and leaks no PII", async () => {
    const email = `secret-${crypto.randomBytes(3).toString("hex")}@test.local`;
    const ref = await createGift({ donorEmail: email });

    const res = await request(app)
      .post(`/api/giving/${ref}/resend-receipt`)
      .set("X-Forwarded-For", freshIp())
      .send({});
    expect(res.status).toBe(200);
    // EXACTLY the generic shape — nothing about the email or send outcome.
    expect(res.body).toEqual({ ok: true });
    expect(JSON.stringify(res.body)).not.toContain(email);
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("(3) anti-enumeration: a NONEXISTENT (well-formed) ref returns the SAME generic 200 — no existence oracle", async () => {
    const real = `secret-${crypto.randomBytes(3).toString("hex")}@test.local`;
    const realRef = await createGift({ donorEmail: real });
    // A well-formed GIVE-* ref that does not exist in the DB.
    const ghostRef = `GIVE-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;

    const hit = await request(app)
      .post(`/api/giving/${realRef}/resend-receipt`)
      .set("X-Forwarded-For", freshIp())
      .send({});
    const miss = await request(app)
      .post(`/api/giving/${ghostRef}/resend-receipt`)
      .set("X-Forwarded-For", freshIp())
      .send({});

    // Identical status AND body — the response is not an existence oracle.
    expect(hit.status).toBe(200);
    expect(miss.status).toBe(200);
    expect(hit.body).toEqual({ ok: true });
    expect(miss.body).toEqual(hit.body);
  });

  it("(3b) anti-enumeration: a real ref with NO email on file returns the SAME generic 200", async () => {
    const ref = await createGift({ donorEmail: null });
    const res = await request(app)
      .post(`/api/giving/${ref}/resend-receipt`)
      .set("X-Forwarded-For", freshIp())
      .send({});
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it("(4) a BAD-SHAPE ref returns 404 (identical to GET /:ref), not the generic 200", async () => {
    const res = await request(app)
      .post(`/api/giving/not-a-ref/resend-receipt`)
      .set("X-Forwarded-For", freshIp())
      .send({});
    expect(res.status).toBe(404);
  });
});
