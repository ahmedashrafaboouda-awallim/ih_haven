import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, donationsTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import app from "../app.js";

// ---------------------------------------------------------------------------
// Stripe donation webhook + markDonationPaid idempotency.
//
// Exercises POST /api/giving/webhook (giving.ts):
//   (a) an INVALID Stripe-Signature is rejected (400) and never flips a row;
//   (b) a VALID checkout.session.completed (payment_status 'paid',
//       client_reference_id = our GIVE-* reference) flips the 'pending' donation
//       to 'paid' (200);
//   (c) the SAME event again is still accepted (200) but is IDEMPOTENT — the row
//       stays 'paid' and no second effect occurs.
//
// The webhook only does real work when stripeLiveEnabled() is true, i.e.
// STRIPE_SECRET_KEY is set AND BILLING_MOCK !== "true". giving.ts reads both at
// REQUEST time, so setting them in beforeAll (after app import) is sufficient;
// signature verification uses STRIPE_WEBHOOK_SECRET. We compute the signature
// exactly as verifyStripeSignature/billing.ts does: HMAC-SHA256 over
// `${timestamp}.${rawBody}` with the secret, header `t=<ts>,v1=<hmac>`.
// ---------------------------------------------------------------------------

const WEBHOOK_SECRET = `whsec_test_${crypto.randomBytes(8).toString("hex")}`;
const createdReferences: string[] = [];

// Snapshot + restore env so this suite never leaks live-billing flags into
// sibling suites (which assume mock/no-Stripe defaults).
let prevStripeKey: string | undefined;
let prevWebhookSecret: string | undefined;
let prevBillingMock: string | undefined;

beforeAll(() => {
  prevStripeKey = process.env.STRIPE_SECRET_KEY;
  prevWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  prevBillingMock = process.env.BILLING_MOCK;

  process.env.STRIPE_SECRET_KEY = "sk_test_fake_key_for_webhook_suite";
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
  // stripeLiveEnabled() requires BILLING_MOCK !== "true".
  delete process.env.BILLING_MOCK;
});

afterAll(async () => {
  if (prevStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
  else process.env.STRIPE_SECRET_KEY = prevStripeKey;
  if (prevWebhookSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
  else process.env.STRIPE_WEBHOOK_SECRET = prevWebhookSecret;
  if (prevBillingMock === undefined) delete process.env.BILLING_MOCK;
  else process.env.BILLING_MOCK = prevBillingMock;

  if (createdReferences.length > 0) {
    await db.delete(donationsTable).where(inArray(donationsTable.reference, createdReferences));
  }
});

// Insert a fresh 'pending' Stripe-path donation with a known GIVE-* reference.
async function insertPendingDonation(): Promise<{ reference: string; sessionId: string }> {
  const reference = `GIVE-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const sessionId = `cs_test_${crypto.randomBytes(8).toString("hex")}`;
  await db.insert(donationsTable).values({
    reference,
    designation: "general",
    frequency: "one_time",
    amountUsd: 50,
    quantity: 1,
    donorName: "Webhook Test Donor",
    anonymous: false,
    stripeSessionId: sessionId,
    status: "pending",
    paymentProvider: "stripe",
  });
  createdReferences.push(reference);
  return { reference, sessionId };
}

async function getStatus(reference: string): Promise<string | undefined> {
  const [row] = await db
    .select({ status: donationsTable.status })
    .from(donationsTable)
    .where(eq(donationsTable.reference, reference))
    .limit(1);
  return row?.status;
}

async function countByReference(reference: string): Promise<number> {
  const rows = await db
    .select({ id: donationsTable.id })
    .from(donationsTable)
    .where(eq(donationsTable.reference, reference));
  return rows.length;
}

// Build a checkout.session.completed event body for a given reference/session.
function buildEvent(reference: string, sessionId: string): string {
  return JSON.stringify({
    id: `evt_${crypto.randomBytes(8).toString("hex")}`,
    type: "checkout.session.completed",
    data: {
      object: {
        id: sessionId,
        object: "checkout.session",
        payment_status: "paid",
        status: "complete",
        client_reference_id: reference,
        metadata: { reference },
      },
    },
  });
}

// Sign exactly as verifyStripeSignature expects: `${ts}.${rawBody}` HMAC-SHA256.
function signStripeHeader(rawBody: string, secret: string, ts?: number): string {
  const t = ts ?? Math.floor(Date.now() / 1000);
  const hmac = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return `t=${t},v1=${hmac}`;
}

// POST the raw event with a literal string body so express.raw (mounted on
// /api/giving/webhook before express.json) receives the EXACT bytes we signed.
function postWebhook(rawBody: string, signature: string) {
  return request(app)
    .post("/api/giving/webhook")
    .set("Content-Type", "application/json")
    .set("Stripe-Signature", signature)
    .send(rawBody);
}

describe("Giving Stripe webhook + markDonationPaid idempotency", () => {
  it("(a) rejects an event with an INVALID signature and does not flip the row", async () => {
    const { reference, sessionId } = await insertPendingDonation();
    const rawBody = buildEvent(reference, sessionId);

    // A correct shape but WRONG secret → signature must not verify.
    const badSig = signStripeHeader(rawBody, "whsec_wrong_secret");
    const res = await postWebhook(rawBody, badSig);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_signature");
    // No flip happened.
    expect(await getStatus(reference)).toBe("pending");
  });

  it("(b) flips a pending donation to paid for a VALID checkout.session.completed", async () => {
    const { reference, sessionId } = await insertPendingDonation();
    const rawBody = buildEvent(reference, sessionId);
    const sig = signStripeHeader(rawBody, WEBHOOK_SECRET);

    const res = await postWebhook(rawBody, sig);

    expect(res.status).toBe(200);
    expect(res.body.received).toBe(true);
    expect(await getStatus(reference)).toBe("paid");
  });

  it("(c) is idempotent: replaying the SAME event keeps the row paid with no double effect", async () => {
    const { reference, sessionId } = await insertPendingDonation();
    const rawBody = buildEvent(reference, sessionId);
    const sig = signStripeHeader(rawBody, WEBHOOK_SECRET);

    // First delivery flips pending -> paid.
    const first = await postWebhook(rawBody, sig);
    expect(first.status).toBe(200);
    expect(await getStatus(reference)).toBe("paid");
    expect(await countByReference(reference)).toBe(1);

    // Replay the identical event. The `status = 'pending'` guard in
    // markDonationPaid means zero rows change the second time.
    const replay = await postWebhook(rawBody, sig);
    expect(replay.status).toBe(200);
    expect(replay.body.received).toBe(true);

    // Still exactly one row, still 'paid' — no duplicate insert, no revert.
    expect(await getStatus(reference)).toBe("paid");
    expect(await countByReference(reference)).toBe(1);
  });
});
