import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, donationsTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import app from "../app.js";

// ---------------------------------------------------------------------------
// Stripe donation webhook — refund / dispute / expiry handling (R3-13).
//
// Companion to giving-webhook.test.ts (which covers the pending→paid flip +
// idempotency). This suite exercises the money-LEAVES paths added so public
// /stats|/recent|/wall never overstate real money after a refund/dispute, and
// the sweep of abandoned sessions:
//
//   (a) checkout.session.completed CAPTURES payment_intent (pi_…) on the paid
//       donation so refund/dispute events can later map back to it;
//   (b) charge.refunded flips the matching PAID donation to 'cancelled';
//   (c) charge.dispute.created likewise flips a paid donation to 'cancelled';
//   (d) replaying a refund is IDEMPOTENT (row already 'cancelled', no revert);
//   (e) checkout.session.expired sweeps a still-'pending' donation to
//       'cancelled', and never touches an already-paid one.
//
// The webhook only does real work when stripeLiveEnabled() is true (STRIPE_
// SECRET_KEY set AND BILLING_MOCK !== "true"); giving.ts reads both at REQUEST
// time, so setting them in beforeAll (after app import) is sufficient. Signature
// is computed exactly as verifyStripeSignature expects: HMAC-SHA256 over
// `${ts}.${rawBody}` with STRIPE_WEBHOOK_SECRET, header `t=<ts>,v1=<hmac>`.
// ---------------------------------------------------------------------------

const WEBHOOK_SECRET = `whsec_test_${crypto.randomBytes(8).toString("hex")}`;
const createdReferences: string[] = [];

let prevStripeKey: string | undefined;
let prevWebhookSecret: string | undefined;
let prevBillingMock: string | undefined;

beforeAll(() => {
  prevStripeKey = process.env.STRIPE_SECRET_KEY;
  prevWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  prevBillingMock = process.env.BILLING_MOCK;

  process.env.STRIPE_SECRET_KEY = "sk_test_fake_key_for_refund_suite";
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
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

function newReference(): string {
  return `GIVE-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

// Insert a 'pending' Stripe-path donation with a known reference + session id.
async function insertPendingDonation(): Promise<{ reference: string; sessionId: string }> {
  const reference = newReference();
  const sessionId = `cs_test_${crypto.randomBytes(8).toString("hex")}`;
  await db.insert(donationsTable).values({
    reference,
    designation: "general",
    frequency: "one_time",
    amountUsd: 75,
    quantity: 1,
    donorName: "Refund Test Donor",
    anonymous: false,
    stripeSessionId: sessionId,
    status: "pending",
    paymentProvider: "stripe",
  });
  createdReferences.push(reference);
  return { reference, sessionId };
}

async function getRow(reference: string) {
  const [row] = await db
    .select({
      status: donationsTable.status,
      stripePaymentIntentId: donationsTable.stripePaymentIntentId,
    })
    .from(donationsTable)
    .where(eq(donationsTable.reference, reference))
    .limit(1);
  return row;
}

function signStripeHeader(rawBody: string, secret: string, ts?: number): string {
  const t = ts ?? Math.floor(Date.now() / 1000);
  const hmac = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return `t=${t},v1=${hmac}`;
}

function postWebhook(rawBody: string, signature: string) {
  return request(app)
    .post("/api/giving/webhook")
    .set("Content-Type", "application/json")
    .set("Stripe-Signature", signature)
    .send(rawBody);
}

// Deliver a signed event built from an event object; returns the supertest res.
function deliver(eventObj: unknown) {
  const rawBody = JSON.stringify(eventObj);
  const sig = signStripeHeader(rawBody, WEBHOOK_SECRET);
  return postWebhook(rawBody, sig);
}

function completedSessionEvent(reference: string, sessionId: string, paymentIntentId: string) {
  return {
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
        payment_intent: paymentIntentId,
      },
    },
  };
}

function chargeRefundedEvent(paymentIntentId: string) {
  return {
    id: `evt_${crypto.randomBytes(8).toString("hex")}`,
    type: "charge.refunded",
    data: {
      object: {
        id: `ch_${crypto.randomBytes(8).toString("hex")}`,
        object: "charge",
        refunded: true,
        payment_intent: paymentIntentId,
      },
    },
  };
}

function disputeCreatedEvent(paymentIntentId: string) {
  return {
    id: `evt_${crypto.randomBytes(8).toString("hex")}`,
    type: "charge.dispute.created",
    data: {
      object: {
        id: `dp_${crypto.randomBytes(8).toString("hex")}`,
        object: "dispute",
        charge: `ch_${crypto.randomBytes(8).toString("hex")}`,
        payment_intent: paymentIntentId,
      },
    },
  };
}

function sessionExpiredEvent(reference: string, sessionId: string) {
  return {
    id: `evt_${crypto.randomBytes(8).toString("hex")}`,
    type: "checkout.session.expired",
    data: {
      object: {
        id: sessionId,
        object: "checkout.session",
        status: "expired",
        client_reference_id: reference,
        metadata: { reference },
      },
    },
  };
}

// Confirm a pending donation and assert the pi_… was captured. Shared setup.
async function payAndCapture(): Promise<{ reference: string; paymentIntentId: string }> {
  const { reference, sessionId } = await insertPendingDonation();
  const paymentIntentId = `pi_test_${crypto.randomBytes(8).toString("hex")}`;
  const res = await deliver(completedSessionEvent(reference, sessionId, paymentIntentId));
  expect(res.status).toBe(200);
  const row = await getRow(reference);
  expect(row?.status).toBe("paid");
  expect(row?.stripePaymentIntentId).toBe(paymentIntentId);
  return { reference, paymentIntentId };
}

describe("Giving Stripe webhook — refund / dispute / expiry", () => {
  it("(a) captures payment_intent on the paid flip from checkout.session.completed", async () => {
    await payAndCapture();
  });

  it("(b) charge.refunded flips the matching paid donation to cancelled", async () => {
    const { reference, paymentIntentId } = await payAndCapture();

    const res = await deliver(chargeRefundedEvent(paymentIntentId));
    expect(res.status).toBe(200);
    expect(res.body.received).toBe(true);
    expect((await getRow(reference))?.status).toBe("cancelled");
  });

  it("(c) charge.dispute.created flips the matching paid donation to cancelled", async () => {
    const { reference, paymentIntentId } = await payAndCapture();

    const res = await deliver(disputeCreatedEvent(paymentIntentId));
    expect(res.status).toBe(200);
    expect((await getRow(reference))?.status).toBe("cancelled");
  });

  it("(d) replaying charge.refunded is idempotent (stays cancelled, no revert)", async () => {
    const { reference, paymentIntentId } = await payAndCapture();

    const first = await deliver(chargeRefundedEvent(paymentIntentId));
    expect(first.status).toBe(200);
    expect((await getRow(reference))?.status).toBe("cancelled");

    // Replay with a fresh charge event for the SAME payment_intent — the
    // PAID_STATUSES guard means the already-cancelled row is untouched.
    const replay = await deliver(chargeRefundedEvent(paymentIntentId));
    expect(replay.status).toBe(200);
    expect(replay.body.received).toBe(true);
    expect((await getRow(reference))?.status).toBe("cancelled");
  });

  it("(e) checkout.session.expired sweeps a still-pending donation to cancelled", async () => {
    const { reference, sessionId } = await insertPendingDonation();

    const res = await deliver(sessionExpiredEvent(reference, sessionId));
    expect(res.status).toBe(200);
    expect(res.body.received).toBe(true);
    expect((await getRow(reference))?.status).toBe("cancelled");
  });

  it("(e2) checkout.session.expired NEVER reverts an already-paid donation", async () => {
    const { reference, sessionId } = await insertPendingDonation();
    const paymentIntentId = `pi_test_${crypto.randomBytes(8).toString("hex")}`;

    // Pay it first.
    const paid = await deliver(completedSessionEvent(reference, sessionId, paymentIntentId));
    expect(paid.status).toBe(200);
    expect((await getRow(reference))?.status).toBe("paid");

    // A late/duplicate expired event for the same session must be a no-op.
    const expired = await deliver(sessionExpiredEvent(reference, sessionId));
    expect(expired.status).toBe(200);
    expect((await getRow(reference))?.status).toBe("paid");
  });

  it("(f) a refund whose payment_intent matches NO donation is a harmless no-op", async () => {
    const orphanPi = `pi_test_${crypto.randomBytes(8).toString("hex")}`;
    const res = await deliver(chargeRefundedEvent(orphanPi));
    expect(res.status).toBe(200);
    expect(res.body.received).toBe(true);
  });
});
