import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { z } from "zod/v4";
import rateLimit from "express-rate-limit";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  db,
  donationsTable,
  caseOutcomesTable,
  casesTable,
  ledgerEventsTable,
  DONATION_DESIGNATIONS,
  DONATION_FREQUENCIES,
} from "@workspace/db";
import { logger } from "../lib/logger.js";
import { sendBareEmail, normalizeLanguage } from "../lib/notifications.js";
import { emitSafe } from "../lib/ledger/service.js";

const router = Router();

// Statuses that represent real, confirmed money for the public aggregates.
// `paid` is the canonical confirmed state; `received`/`completed` are legacy
// synonyms kept so rows written before the honest-lifecycle change still count.
// Everything else — notably `pending` (a Stripe session opened but whose
// payment is unconfirmed, abandoned, or still in flight) — is excluded from the
// public wall and stats, so stale unpaid sessions never inflate the totals.
const PAID_STATUSES = ["paid", "received", "completed"] as const;

const readLimiter = rateLimit({ windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false });
const donateLimiter = rateLimit({ windowMs: 60_000, max: 12, standardHeaders: true, legacyHeaders: false });
// Dedicated, tight limiter for the receipt-resend endpoint: it SENDS an email,
// so it is far more abusable than a read. 3/hour/IP is generous for a donor who
// genuinely lost their receipt but stops it being used to spray mail at an
// address an attacker is probing — and the endpoint's anti-enumeration generic
// 200 already means a limited attacker learns nothing either way.
const resendReceiptLimiter = rateLimit({ windowMs: 60 * 60_000, max: 3, standardHeaders: true, legacyHeaders: false });

// Per-recipient receipt throttle: /donate sends a best-effort receipt to the
// donor-entered email, so without a per-recipient cap the endpoint can be used
// to email-bomb an arbitrary address (the per-IP limiter alone allows 12/min to
// one victim). In-memory sliding window (dev-grade, mirrors the vault per-code
// limiter). The donation itself ALWAYS succeeds — only the best-effort receipt
// is skipped once the cap is hit, so a real donor is never blocked from giving.
const RECEIPT_WINDOW_MS = 60 * 60_000;
const RECEIPT_MAX_PER_EMAIL = 5;
const receiptSendLog = new Map<string, number[]>();
function canSendReceiptTo(email: string): boolean {
  const now = Date.now();
  const key = email.toLowerCase().trim();
  const recent = (receiptSendLog.get(key) ?? []).filter((t) => now - t < RECEIPT_WINDOW_MS);
  if (recent.length >= RECEIPT_MAX_PER_EMAIL) {
    receiptSendLog.set(key, recent);
    return false;
  }
  recent.push(now);
  receiptSendLog.set(key, recent);
  return true;
}

// Public, shareable reference: GIVE-XXXXXXXX (Crockford-ish base32, no ambiguous chars).
const REF_ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
function makeReference(): string {
  const bytes = crypto.randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) out += REF_ALPHABET[bytes[i]! % REF_ALPHABET.length];
  return `GIVE-${out}`;
}

// Coarse, NON-reversible amount band for the PUBLIC ledger. The ledger subject
// is world-readable, so we never write a donor's exact gift size; a bucket
// preserves the "small vs. large gift" signal for transparency without exposing
// an amount that could help re-identify a donor. Boundaries are inclusive of the
// lower bound, exclusive of the upper: [0,50) [50,100) [100,250) [250,500)
// [500,1000) [1000,∞).
export function bucketAmount(amountUsd: number): string {
  if (amountUsd < 50) return "0-50";
  if (amountUsd < 100) return "50-100";
  if (amountUsd < 250) return "100-250";
  if (amountUsd < 500) return "250-500";
  if (amountUsd < 1000) return "500-1000";
  return "1000+";
}

// ---------------------------------------------------------------------------
// Stripe Checkout — mirrors the fetch-based pattern in billing.ts (no SDK dep;
// hits the Stripe REST API directly with the secret key). Only used when a
// real key is present AND BILLING_MOCK !== "true". Any failure falls back to
// the honest mock path so the donor flow never hard-fails.
// ---------------------------------------------------------------------------
const STRIPE_API_BASE = "https://api.stripe.com/v1";

function stripeLiveEnabled(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY) && process.env.BILLING_MOCK !== "true";
}

function appBaseUrl(): string {
  return (
    process.env.APP_URL?.trim() ||
    process.env.APP_BASE_URL?.trim() ||
    (process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : "") ||
    "http://localhost:5173"
  ).replace(/\/$/, "");
}

async function stripeRequest(
  path: string,
  params: Record<string, string | number | undefined>,
): Promise<{ ok: boolean; status: number; data: any }> {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    body.append(k, String(v));
  }
  const r = await fetch(`${STRIPE_API_BASE}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });
  let data: any = null;
  try {
    data = await r.json();
  } catch {
    data = null;
  }
  return { ok: r.ok, status: r.status, data };
}

const DESIGNATION_LABELS: Record<string, { en: string; ar: string }> = {
  general: { en: "General gift", ar: "تبرّع عام" },
  food_parcel: { en: "Food parcel", ar: "طرد غذائي" },
  student: { en: "Sponsor a student", ar: "كفالة طالب" },
  family: { en: "Sponsor a family", ar: "كفالة عائلة" },
  medical: { en: "Medical relief", ar: "إغاثة طبية" },
  rebuild: { en: "Rebuild a home", ar: "إعمار بيت" },
  orphan: { en: "Sponsor an orphan", ar: "كفالة يتيم" },
  zakat: { en: "Zakat", ar: "زكاة" },
  sadaqa: { en: "Sadaqah", ar: "صدقة" },
};

// Best-effort bilingual donation receipt. Honest about mock vs. real charge.
function buildReceiptEmail(params: {
  reference: string;
  amountUsd: number;
  designation: string;
  frequency: string;
  isLive: boolean;
}): { subject: string; html: string; text: string } {
  const { reference, amountUsd, designation, frequency, isLive } = params;
  const label = DESIGNATION_LABELS[designation] ?? { en: designation, ar: designation };
  const amount = `$${amountUsd.toLocaleString("en-US")}`;
  const recurringEn = frequency === "monthly" ? " per month" : "";
  const recurringAr = frequency === "monthly" ? " شهريًا" : "";
  // Honest wording: in mock mode no real charge has occurred.
  const chargeNoteEn = isLive
    ? "Your payment has been initiated securely through Stripe."
    : "This is a record of your pledge. No payment has been charged in this environment.";
  const chargeNoteAr = isLive
    ? "تمّت معالجة دفعتك بأمان عبر Stripe."
    : "هذا سجلّ لتعهّدك بالتبرّع. لم تتم أي عملية دفع فعلية في هذه البيئة.";
  const subject = `Rahma Care — Donation receipt ${reference} · إيصال تبرّع`;
  const text = [
    `Thank you for your generosity 🤍`,
    ``,
    `Reference: ${reference}`,
    `Designation: ${label.en}`,
    `Amount: ${amount}${recurringEn}`,
    chargeNoteEn,
    ``,
    `———`,
    ``,
    `شكرًا لكرمك 🤍`,
    ``,
    `المرجع: ${reference}`,
    `الوجهة: ${label.ar}`,
    `المبلغ: ${amount}${recurringAr}`,
    chargeNoteAr,
    ``,
    `Rahma Care · رحمة كير`,
  ].join("\n");
  const html =
    `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;line-height:1.6;max-width:520px;margin:0 auto;">` +
    `<h2 style="color:#0d9488;margin:0 0 4px;">Thank you for your generosity 🤍</h2>` +
    `<p style="margin:0 0 16px;color:#475569;">A record of your gift to Rahma Care.</p>` +
    `<table style="width:100%;border-collapse:collapse;font-size:14px;">` +
    `<tr><td style="padding:6px 0;color:#64748b;">Reference</td><td style="padding:6px 0;text-align:right;font-family:monospace;font-weight:700;color:#0d9488;">${reference}</td></tr>` +
    `<tr><td style="padding:6px 0;color:#64748b;">Designation</td><td style="padding:6px 0;text-align:right;">${label.en}</td></tr>` +
    `<tr><td style="padding:6px 0;color:#64748b;">Amount</td><td style="padding:6px 0;text-align:right;font-weight:700;">${amount}${recurringEn}</td></tr>` +
    `</table>` +
    `<p style="margin:16px 0 0;font-size:13px;color:#64748b;">${chargeNoteEn}</p>` +
    `<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;"/>` +
    `<div dir="rtl" style="text-align:right;">` +
    `<h2 style="color:#0d9488;margin:0 0 4px;">شكرًا لكرمك 🤍</h2>` +
    `<p style="margin:0 0 16px;color:#475569;">سجلّ بتبرّعك لرحمة كير.</p>` +
    `<table style="width:100%;border-collapse:collapse;font-size:14px;">` +
    `<tr><td style="padding:6px 0;color:#64748b;">المرجع</td><td style="padding:6px 0;text-align:left;font-family:monospace;font-weight:700;color:#0d9488;">${reference}</td></tr>` +
    `<tr><td style="padding:6px 0;color:#64748b;">الوجهة</td><td style="padding:6px 0;text-align:left;">${label.ar}</td></tr>` +
    `<tr><td style="padding:6px 0;color:#64748b;">المبلغ</td><td style="padding:6px 0;text-align:left;font-weight:700;">${amount}${recurringAr}</td></tr>` +
    `</table>` +
    `<p style="margin:16px 0 0;font-size:13px;color:#64748b;">${chargeNoteAr}</p>` +
    `</div>` +
    `<p style="margin:24px 0 0;font-size:12px;color:#94a3b8;text-align:center;">Rahma Care · رحمة كير</p>` +
    `</div>`;
  return { subject, html, text };
}

const donateSchema = z.object({
  amountUsd: z.number().int().min(1).max(1_000_000),
  designation: z.enum(DONATION_DESIGNATIONS).default("general"),
  frequency: z.enum(DONATION_FREQUENCIES).default("one_time"),
  quantity: z.number().int().min(1).max(100_000).default(1),
  donorName: z.string().trim().max(120).optional(),
  donorEmail: z.string().email().max(255).optional(),
  donorCountry: z.string().trim().length(2).toUpperCase().optional(),
  anonymous: z.boolean().default(false),
  dedication: z.string().trim().max(500).optional(),
  targetRef: z.string().trim().max(36).optional(),
  // Impact-loop allocation: optionally earmark this gift to a specific case or
  // family at gift time. Polymorphic ids (no FK) — see donations schema. When
  // present the gift is persisted with allocationStatus 'allocated' so it can
  // later be flipped to 'confirmed' when the linked case closes with an outcome.
  allocatedCaseId: z.string().trim().max(36).optional(),
  allocatedFamilyId: z.string().trim().max(36).optional(),
  // Preferred language for the (best-effort) email receipt.
  language: z.enum(["en", "ar"]).optional(),
});

// POST /api/giving/donate — record a gift.
//
// Two paths, with an HONEST lifecycle (public totals only ever reflect money
// that has actually been confirmed):
//   • STRIPE-READY (live): when STRIPE_SECRET_KEY is set AND BILLING_MOCK !==
//     "true", we open a real Stripe Checkout Session (one-time → mode
//     'payment', monthly → mode 'subscription'), persist the donation as
//     status 'pending' (NOT yet counted as raised) tagged with the 'stripe'
//     provider + the session id, and return { ok, checkoutUrl, reference } so
//     the client can redirect the donor to Stripe. The donation is only flipped
//     to 'paid' later, idempotently, by the Stripe webhook below once payment
//     is confirmed.
//   • MOCK/dev: otherwise we persist a simulated completed demo donation as
//     status 'paid' immediately (so dev/demo shows real non-zero numbers
//     without a webhook) and return a reference with mock:true. No real charge
//     occurs.
// Any Stripe error falls back to the mock path (logged) so the donor flow
// never hard-fails.
router.post("/donate", donateLimiter, async (req, res) => {
  const parsed = donateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "BadRequest", message: parsed.error.message });
    return;
  }
  const d = parsed.data;
  const reference = makeReference();
  const donorName = d.anonymous ? "" : (d.donorName ?? "");

  // ---- Attempt a real Stripe Checkout Session when live billing is on. ----
  let checkoutUrl: string | null = null;
  let stripeSessionId: string | null = null;
  if (stripeLiveEnabled()) {
    try {
      const base = appBaseUrl();
      const label = DESIGNATION_LABELS[d.designation] ?? { en: d.designation };
      const mode = d.frequency === "monthly" ? "subscription" : "payment";
      const params: Record<string, string> = {
        mode,
        success_url: `${base}/support?gift=success&ref=${encodeURIComponent(reference)}`,
        cancel_url: `${base}/support?gift=cancelled`,
        client_reference_id: reference,
        "metadata[reference]": reference,
        "metadata[designation]": d.designation,
        "metadata[quantity]": String(d.quantity),
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": "usd",
        // Stripe expects the smallest currency unit (cents).
        "line_items[0][price_data][unit_amount]": String(d.amountUsd * 100),
        "line_items[0][price_data][product_data][name]": `Rahma Care — ${label.en}`,
      };
      if (mode === "subscription") {
        params["line_items[0][price_data][recurring][interval]"] = "month";
      }
      if (d.donorEmail) params.customer_email = d.donorEmail;

      const out = await stripeRequest("/checkout/sessions", params);
      if (out.ok && out.data?.url) {
        checkoutUrl = out.data.url as string;
        stripeSessionId = (out.data.id as string) ?? null;
      } else {
        logger.error(
          { status: out.status, data: out.data },
          "giving.donate.stripe_checkout_failed — falling back to mock",
        );
      }
    } catch (err) {
      logger.error({ err }, "giving.donate.stripe_checkout_error — falling back to mock");
    }
  }

  const usingStripe = checkoutUrl !== null;

  // ---- Integrity gate (prod): never fake a successful donation. ----------
  // In production, falling through to the mock/synthetic-success path means
  // either Stripe is not configured (no STRIPE_SECRET_KEY) or the Stripe call
  // errored into the fallback. Persisting a 'received' record + emailing a
  // receipt here would show a real donor a success page for a payment that
  // never happened. Mirror billing.ts's billingDisabledResponse and fail with
  // 503 instead. Dev/demo keeps the honest mock path below (mock:true).
  if (!usingStripe && process.env.NODE_ENV === "production") {
    logger.error(
      { reference, stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY) },
      "giving.donate.unavailable_in_prod — refusing to record a synthetic donation",
    );
    res.status(503).json({
      error: "DonationsUnavailable",
      messageEn:
        "Online donations are temporarily unavailable. No payment was taken and no charge was made. Please try again shortly.",
      messageAr:
        "التبرّع عبر الإنترنت غير متاح مؤقتًا. لم تتم أي عملية دفع ولم يُخصم أي مبلغ. يُرجى المحاولة مرة أخرى بعد قليل.",
    });
    return;
  }

  // HONEST lifecycle:
  //   • live Stripe path → 'pending' (payment not yet confirmed; the webhook
  //     flips it to 'paid'). It does NOT count as money raised until then.
  //   • mock/dev path → 'paid' (a simulated completed demo donation) so the
  //     Support wall/stats show real non-zero numbers without a webhook.
  const initialStatus = usingStripe ? "pending" : "paid";

  // Impact-loop allocation: a gift earmarked for a case/family at gift time is
  // 'allocated'; an unrestricted gift is 'unallocated'.
  const allocatedCaseId = d.allocatedCaseId ?? null;
  const allocatedFamilyId = d.allocatedFamilyId ?? null;
  const allocationStatus =
    allocatedCaseId || allocatedFamilyId ? "allocated" : "unallocated";

  try {
    await db.insert(donationsTable).values({
      reference,
      designation: d.designation,
      frequency: d.frequency,
      amountUsd: d.amountUsd,
      quantity: d.quantity,
      donorName,
      donorEmail: d.donorEmail ?? null,
      donorCountry: d.donorCountry ?? null,
      anonymous: d.anonymous,
      dedication: d.dedication ?? "",
      targetRef: d.targetRef ?? null,
      allocatedCaseId,
      allocatedFamilyId,
      allocationStatus,
      // Stripe session id (cs_…) on the live path — kept in its own column so
      // it doesn't overflow targetRef's narrow width and so the webhook can
      // match a 'pending' row by session id (fallback to client_reference_id).
      stripeSessionId: stripeSessionId ?? null,
      status: initialStatus,
      paymentProvider: usingStripe ? "stripe" : "mock",
    });
  } catch (err) {
    logger.error({ err }, "donation insert failed");
    res.status(500).json({ error: "Internal", message: "Could not record the gift." });
    return;
  }

  // Public ledger: the mock/dev path records the gift 'paid' immediately, so it
  // IS confirmed money now — emit 'donation_received' here. (The live Stripe
  // path stays 'pending' until the webhook confirms payment; that path emits
  // 'donation_received' in the webhook's pending→paid flip instead, so the
  // ledger only ever reflects money that has actually been confirmed.) Subject
  // is PII-free + amount-BUCKETED: no donor name/email/country, no exact amount.
  // emitSafe so a ledger hiccup never breaks the donor flow.
  if (!usingStripe) {
    emitSafe({
      type: "donation_received",
      subject: {
        giftRef: reference,
        designation: d.designation,
        amountBucket: bucketAmount(d.amountUsd),
        provider: "mock",
      },
    });
    // If the gift was earmarked at creation time, record the allocation on the
    // ledger too so the give→case link is provable from the chain.
    if (allocatedCaseId || allocatedFamilyId) {
      emitSafe({
        type: "donation_allocated",
        subject: {
          giftRef: reference,
          designation: d.designation,
          amountBucket: bucketAmount(d.amountUsd),
          // Only the TARGET KIND goes on the public, signed, immutable chain —
          // never the internal case/family primary key. The donor's private
          // GET /api/giving/:ref re-derives the exact allocation from the
          // donations row, and the public give→case link is proven at close
          // time by outcome_verified.linkedGiftRefs ↔ caseRef.
          target: allocatedCaseId ? "case" : "family",
        },
      });
    }
  }

  // ---- Best-effort bilingual receipt. Never block or fail the response. ----
  // Throttled per recipient so /donate can't email-bomb an arbitrary address.
  if (d.donorEmail && canSendReceiptTo(d.donorEmail)) {
    const receipt = buildReceiptEmail({
      reference,
      amountUsd: d.amountUsd,
      designation: d.designation,
      frequency: d.frequency,
      isLive: usingStripe,
    });
    void sendBareEmail({
      to: d.donorEmail,
      subject: receipt.subject,
      html: receipt.html,
      text: receipt.text,
      language: normalizeLanguage(d.language),
    }).catch((err) => {
      logger.warn({ err, reference }, "giving.donate.receipt_email_failed (non-fatal)");
    });
    // Public ledger: record that a receipt was issued for this gift. PII-free —
    // the donor email is NEVER put on the ledger; only the gift reference + a
    // flag for whether a real charge backs it. emitSafe = non-fatal.
    emitSafe({
      type: "receipt_issued",
      subject: { giftRef: reference, designation: d.designation, isLive: usingStripe },
    });
  }

  res.status(201).json({
    ok: true,
    reference,
    // Present only on the real Stripe path; the client redirects to it.
    checkoutUrl,
    donation: {
      reference,
      amountUsd: d.amountUsd,
      designation: d.designation,
      frequency: d.frequency,
      quantity: d.quantity,
      // Honest: 'pending' until Stripe confirms payment via the webhook; 'paid'
      // immediately on the simulated mock/dev demo path. Never claims a real
      // charge succeeded before it has.
      status: initialStatus,
    },
    // Honest: true whenever no real charge was created (mock mode / fallback).
    mock: !usingStripe,
  });
});

// GET /api/giving/recent — anonymized "wall of generosity".
router.get("/recent", readLimiter, async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 12, 1), 40);
  try {
    const rows = await db
      .select({
        reference: donationsTable.reference,
        designation: donationsTable.designation,
        frequency: donationsTable.frequency,
        amountUsd: donationsTable.amountUsd,
        donorName: donationsTable.donorName,
        donorCountry: donationsTable.donorCountry,
        anonymous: donationsTable.anonymous,
        dedication: donationsTable.dedication,
        createdAt: donationsTable.createdAt,
      })
      .from(donationsTable)
      // Only confirmed gifts on the public wall — never unpaid 'pending'
      // Stripe sessions.
      .where(inArray(donationsTable.status, [...PAID_STATUSES]))
      .orderBy(desc(donationsTable.createdAt))
      .limit(limit);
    res.json({
      ok: true,
      donations: rows.map((r) => ({
        reference: r.reference,
        designation: r.designation,
        frequency: r.frequency,
        amountUsd: r.amountUsd,
        name: r.anonymous || !r.donorName ? null : r.donorName,
        country: r.donorCountry,
        dedication: r.dedication || null,
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    logger.error({ err }, "recent donations failed");
    res.status(500).json({ error: "Internal", message: "Could not load recent gifts." });
  }
});

// GET /api/giving/stats — aggregate impact for the Support hub.
let statsCache: { data: unknown; expiresAt: number } | null = null;
// Generation counter (mirrors network.ts): bumped by the webhook whenever it
// nulls statsCache. /stats captures the generation BEFORE its DB read and only
// writes the cache back if the generation is unchanged afterward — so a stale
// in-flight aggregation that started before a webhook confirmation can't
// repopulate the cache with pre-confirmation numbers and hide a just-paid gift.
let statsGeneration = 0;
router.get("/stats", readLimiter, async (_req, res) => {
  try {
    const now = Date.now();
    if (statsCache && statsCache.expiresAt > now) {
      res.json(statsCache.data);
      return;
    }
    const generationAtRead = statsGeneration;
    const row = await db.execute(sql`
      SELECT
        COALESCE(SUM(amount_usd), 0)::bigint AS total_raised,
        COUNT(*)::bigint AS gift_count,
        COALESCE(SUM(amount_usd) FILTER (WHERE frequency = 'monthly'), 0)::bigint AS monthly_recurring,
        COALESCE(SUM(quantity) FILTER (WHERE designation = 'food_parcel'), 0)::bigint AS parcels_funded,
        COALESCE(SUM(quantity) FILTER (WHERE designation = 'student'), 0)::bigint AS students_sponsored,
        COALESCE(SUM(quantity) FILTER (WHERE designation = 'orphan'), 0)::bigint AS orphans_sponsored,
        COUNT(*) FILTER (WHERE designation = 'family')::bigint AS family_gifts,
        COUNT(*) FILTER (WHERE designation = 'zakat')::bigint AS zakat_gifts,
        COUNT(*) FILTER (WHERE designation = 'rebuild')::bigint AS rebuild_gifts
      FROM donations
      -- Public fundraising totals reflect ONLY confirmed money: never 'pending'
      -- Stripe sessions whose payment was abandoned or not yet completed.
      WHERE status IN ('paid', 'received', 'completed')
    `);
    const t = (row.rows[0] ?? {}) as Record<string, string>;
    const data = {
      ok: true,
      generatedAt: new Date().toISOString(),
      totalRaisedUsd: Number(t.total_raised ?? 0),
      giftCount: Number(t.gift_count ?? 0),
      monthlyRecurringUsd: Number(t.monthly_recurring ?? 0),
      parcelsFunded: Number(t.parcels_funded ?? 0),
      studentsSponsored: Number(t.students_sponsored ?? 0),
      orphansSponsored: Number(t.orphans_sponsored ?? 0),
      familyGifts: Number(t.family_gifts ?? 0),
      zakatGifts: Number(t.zakat_gifts ?? 0),
      rebuildGifts: Number(t.rebuild_gifts ?? 0),
    };
    // Only repopulate the cache if no webhook invalidated stats while this
    // aggregation was in flight; otherwise our numbers may predate a
    // just-confirmed gift and we'd hide it for the cache's lifetime. The
    // response itself is always served (this read is still as-fresh-as-any).
    if (statsGeneration === generationAtRead) {
      statsCache = { data, expiresAt: now + 60_000 };
    }
    res.json(data);
  } catch (err) {
    logger.error({ err }, "giving stats failed");
    res.status(500).json({ error: "Internal", message: "Could not load giving stats." });
  }
});

// Only GIVE-* references are valid lookups — bounds the :ref param and stops it
// shadowing any future literal /api/giving/* GET route with a non-GIVE prefix.
const GIVE_REF_RE = /^GIVE-[A-Z0-9]{4,16}$/;

// GET /api/giving/:ref — the donor-facing impact TRACE for one gift.
//
// Returns a PII-SAFE projection of the donation (never donor name/email/country
// — those are not selected at all) plus the linked verified case outcome (if
// the gift was allocated to a case that has since closed with one) and the
// public ledger events that reference this gift (donation_received /
// receipt_issued / donation_allocated, matched by the giftRef stored in their
// PII-free subject jsonb). This is the read side of the give→case→outcome→ledger
// spine: a donor with their GIVE-* reference can see exactly where their gift
// went, all the way to the signed, hash-chained proof on the public ledger.
//
// Registered AFTER /recent and /stats so those literal GET routes win; the
// regex guard rejects anything that isn't a GIVE-* reference with a 404 (same
// shape as a missing gift), so we never leak whether some other id exists.
router.get("/:ref", readLimiter, async (req, res) => {
  const ref = String(req.params.ref || "").trim().toUpperCase();
  if (!GIVE_REF_RE.test(ref)) {
    res.status(404).json({ error: "NotFound", message: "Gift not found." });
    return;
  }
  try {
    const [donation] = await db
      .select({
        reference: donationsTable.reference,
        designation: donationsTable.designation,
        amountUsd: donationsTable.amountUsd,
        // Recurring cadence (one_time | monthly). PII-free — it only tells the
        // donor whether THEIR gift repeats; the donor surface shows a "monthly"
        // badge + an honest "how to change it" note from this.
        frequency: donationsTable.frequency,
        status: donationsTable.status,
        allocationStatus: donationsTable.allocationStatus,
        allocatedCaseId: donationsTable.allocatedCaseId,
        allocatedFamilyId: donationsTable.allocatedFamilyId,
        createdAt: donationsTable.createdAt,
      })
      .from(donationsTable)
      .where(eq(donationsTable.reference, ref))
      .limit(1);
    if (!donation) {
      res.status(404).json({ error: "NotFound", message: "Gift not found." });
      return;
    }

    // Resolve the gift's case allocation to the PUBLIC tracking code — never
    // expose the internal case primary key, even on this ref-gated endpoint.
    // The donor surface deep-links to /track/:caseRef (the public passport),
    // which keys on the tracking code, so the internal UUID has no donor utility.
    let caseRef: string | null = null;
    if (donation.allocatedCaseId) {
      const [c] = await db
        .select({ caseId: casesTable.caseId })
        .from(casesTable)
        .where(eq(casesTable.id, donation.allocatedCaseId))
        .limit(1);
      caseRef = c?.caseId ?? null;
    }

    // Linked verified outcome: only when the gift was allocated to a case AND
    // that case has been closed with a recorded outcome. PII-free projection —
    // the case primary key is internal, so we expose the delivered category,
    // bilingual summary, metNeed, and who confirmed it, not the case id.
    let outcome: {
      deliveredCategory: string;
      deliveredSummaryAr: string;
      deliveredSummaryEn: string;
      quantity: number | null;
      estimatedValueUsd: number | null;
      metNeed: boolean;
      confirmedBy: string | null;
      confirmedAt: string | null;
    } | null = null;
    if (donation.allocatedCaseId) {
      const [row] = await db
        .select({
          deliveredCategory: caseOutcomesTable.deliveredCategory,
          deliveredSummaryAr: caseOutcomesTable.deliveredSummaryAr,
          deliveredSummaryEn: caseOutcomesTable.deliveredSummaryEn,
          quantity: caseOutcomesTable.quantity,
          estimatedValueUsd: caseOutcomesTable.estimatedValueUsd,
          metNeed: caseOutcomesTable.metNeed,
          confirmedBy: caseOutcomesTable.confirmedBy,
          confirmedAt: caseOutcomesTable.confirmedAt,
        })
        .from(caseOutcomesTable)
        .where(eq(caseOutcomesTable.caseId, donation.allocatedCaseId))
        .orderBy(desc(caseOutcomesTable.createdAt))
        .limit(1);
      if (row) {
        outcome = {
          deliveredCategory: row.deliveredCategory,
          deliveredSummaryAr: row.deliveredSummaryAr,
          deliveredSummaryEn: row.deliveredSummaryEn,
          quantity: row.quantity,
          estimatedValueUsd: row.estimatedValueUsd,
          metNeed: row.metNeed,
          confirmedBy: row.confirmedBy,
          confirmedAt: row.confirmedAt ? row.confirmedAt.toISOString() : null,
        };
      }
    }

    // Public ledger events whose PII-free subject names this gift. Matched on
    // the `giftRef` jsonb key (->>), oldest→newest so the UI renders the journey
    // in order. Each row is already public-safe by construction (we only ever
    // emit bucketed, PII-free subjects for these types).
    const ledgerRows = await db
      .select({
        id: ledgerEventsTable.id,
        sequenceNumber: ledgerEventsTable.sequenceNumber,
        type: ledgerEventsTable.type,
        subject: ledgerEventsTable.subject,
        hash: ledgerEventsTable.hash,
        createdAt: ledgerEventsTable.createdAt,
      })
      .from(ledgerEventsTable)
      .where(sql`${ledgerEventsTable.subject} ->> 'giftRef' = ${ref}`)
      .orderBy(ledgerEventsTable.sequenceNumber);

    res.set("Cache-Control", "no-store");
    res.json({
      ok: true,
      gift: {
        reference: donation.reference,
        designation: donation.designation,
        amountUsd: donation.amountUsd,
        // 'one_time' | 'monthly' — lets the donor surface flag a recurring gift.
        frequency: donation.frequency,
        status: donation.status,
        allocationStatus: donation.allocationStatus,
        // Public tracking code (not the internal case PK) so the donor surface
        // can deep-link to the case passport; a flag (not the internal id) for
        // family-sponsorship gifts.
        caseRef,
        allocatedToFamily: donation.allocatedFamilyId != null,
        createdAt: donation.createdAt,
      },
      outcome,
      ledgerEvents: ledgerRows.map((r) => ({
        id: r.id,
        sequenceNumber: r.sequenceNumber,
        type: r.type,
        subject: r.subject,
        hash: r.hash,
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    logger.error({ err, ref }, "giving gift trace failed");
    res.status(500).json({ error: "Internal", message: "Could not load the gift trace." });
  }
});

// POST /api/giving/:ref/resend-receipt — re-send the emailed donation receipt
// for a gift, ref-gated, with NO account and NO PII on the wire/logs/ledger.
//
// A donor who still has their GIVE-* reference (a secret, like a case tracking
// code) can ask us to re-send the receipt to whatever email is already on file
// for that gift. We never accept an email in the request and never reveal one.
//
// ANTI-ENUMERATION — this is the whole point of the endpoint's shape:
//   • Bad ref SHAPE → 404 (identical to GET /:ref, leaks nothing new — only
//     that the string isn't a GIVE-* reference at all, which the format already
//     tells you).
//   • A well-formed ref → ALWAYS the SAME generic 200 { ok: true }, whether or
//     not the ref exists, and whether or not it has an email on file. We never
//     reveal gift existence, donor email, or send status. So a caller probing
//     references learns nothing, and a caller probing an address learns nothing.
// The send itself is best-effort + non-fatal (exactly like the donate path):
// an email failure never changes the response and never blocks. Nothing about
// the donor (email, name, send outcome) is ever written to a log line or the
// ledger — we deliberately do NOT emit a 'receipt_issued' event here (that would
// put the gift ref on the public chain on demand and reveal existence). A tight
// dedicated limiter (resendReceiptLimiter, 3/hour/IP) caps abuse since this
// sends mail. Cache-Control no-store so a generic 200 is never cached.
router.post("/:ref/resend-receipt", resendReceiptLimiter, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const ref = String(req.params.ref || "").trim().toUpperCase();
  // Bad shape → 404 (same as GET /:ref). For a well-formed ref we ALWAYS fall
  // through to the generic 200 below, regardless of what we find.
  if (!GIVE_REF_RE.test(ref)) {
    res.status(404).json({ error: "NotFound", message: "Gift not found." });
    return;
  }
  try {
    const [donation] = await db
      .select({
        reference: donationsTable.reference,
        designation: donationsTable.designation,
        amountUsd: donationsTable.amountUsd,
        frequency: donationsTable.frequency,
        donorEmail: donationsTable.donorEmail,
        paymentProvider: donationsTable.paymentProvider,
      })
      .from(donationsTable)
      .where(eq(donationsTable.reference, ref))
      .limit(1);

    // Only do real work when the gift exists AND has an email on file. In every
    // other case we silently fall through to the SAME generic 200 below — never
    // revealing whether the ref exists or whether it has an email.
    if (donation && donation.donorEmail) {
      const receipt = buildReceiptEmail({
        reference: donation.reference,
        amountUsd: donation.amountUsd,
        designation: donation.designation,
        frequency: donation.frequency,
        // Honest about mock vs. real charge — a real charge only on the live
        // Stripe path (paymentProvider 'stripe'); the mock/dev path is a pledge.
        isLive: donation.paymentProvider === "stripe",
      });
      // Best-effort, non-fatal — mirrors the donate path. The catch logs only
      // the gift ref (never the email, name, or any PII) so a failed resend is
      // diagnosable without leaking the recipient.
      void sendBareEmail({
        to: donation.donorEmail,
        subject: receipt.subject,
        html: receipt.html,
        text: receipt.text,
        // No donor language is stored on the gift, and the receipt body is fully
        // bilingual, so default the transport language.
        language: normalizeLanguage(undefined),
      }).catch((err) => {
        logger.warn({ err, reference: ref }, "giving.resend_receipt.email_failed (non-fatal)");
      });
    }

    // Anti-enumeration: identical generic response in all (well-formed-ref)
    // cases. No body field ever differs by existence/email/send outcome.
    res.json({ ok: true });
  } catch (err) {
    // Even an internal error must not become an enumeration oracle. Log the ref
    // only (never PII) and still return the SAME generic 200 a happy path would.
    logger.error({ err, ref }, "giving.resend_receipt.failed");
    res.json({ ok: true });
  }
});

// ---------------------------------------------------------------------------
// Stripe webhook — confirms real payment and flips the matching donation from
// 'pending' → 'paid' IDEMPOTENTLY. Mirrors the verification pattern in
// billing.ts (Stripe-Signature header + STRIPE_WEBHOOK_SECRET + raw body).
//
// Mounted at POST /api/giving/webhook with express.raw in app.ts so the raw
// payload is available for signature verification (express.json's body would
// have been re-stringified and could differ byte-for-byte). The raw bytes are
// read off req.body (a Buffer) here.
// ---------------------------------------------------------------------------
function verifyStripeSignature(rawBody: string, header: string | undefined, secret: string): boolean {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.trim());
  const tsPart = parts.find((p) => p.startsWith("t="));
  const sigPart = parts.find((p) => p.startsWith("v1="));
  if (!tsPart || !sigPart) return false;
  const ts = tsPart.slice(2);
  const sig = sigPart.slice(3);
  const signed = `${ts}.${rawBody}`;
  const expected = crypto.createHmac("sha256", secret).update(signed).digest("hex");
  try {
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(sig, "hex");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

// Flip a still-'pending' donation to 'paid', matching first on the GIVE-*
// reference (client_reference_id / metadata) then falling back to the stored
// Stripe session id. The `status = 'pending'` guard makes this idempotent:
// duplicate webhook deliveries (or a session.completed followed by a
// payment_intent.succeeded for the same gift) affect zero rows the second time,
// and we never revert an already-paid or cancelled row. Returns rows changed.
//
// We ALSO persist the Stripe PaymentIntent id (pi_…) on the paid flip when the
// completed session carries it (checkout.session.completed.payment_intent), so
// later refund/dispute events — which are keyed on the payment_intent / charge,
// NOT the cs_… session — can map back to this donation. `paymentIntentId` is
// folded into the SET so a re-delivery that DOES carry it can still backfill the
// column on a row first confirmed by a delivery that didn't (e.g. a
// payment_intent.succeeded that flipped the row before the session event landed).
// The rows actually flipped pending→paid by a single webhook delivery. We
// return the PII-free fields the ledger needs (reference/designation/amount) so
// the caller can emit 'donation_received' for exactly the gifts that just became
// confirmed money — and, thanks to the `status = 'pending'` guard, only ever
// once per gift (a duplicate delivery flips zero rows → emits nothing).
type PaidDonationRow = {
  reference: string;
  designation: string;
  amountUsd: number;
  allocatedCaseId: string | null;
  allocatedFamilyId: string | null;
};

async function markDonationPaid(opts: {
  reference?: string | null;
  sessionId?: string | null;
  paymentIntentId?: string | null;
}): Promise<PaidDonationRow[]> {
  const ref = opts.reference?.trim() || null;
  const sessionId = opts.sessionId?.trim() || null;
  const paymentIntentId = opts.paymentIntentId?.trim() || null;
  if (!ref && !sessionId) return [];
  const matcher = ref
    ? eq(donationsTable.reference, ref)
    : eq(donationsTable.stripeSessionId, sessionId!);
  const set: { status: "paid"; paymentProvider: "stripe"; stripePaymentIntentId?: string } = {
    status: "paid",
    paymentProvider: "stripe",
  };
  if (paymentIntentId) set.stripePaymentIntentId = paymentIntentId;
  const updated = await db
    .update(donationsTable)
    .set(set)
    .where(and(matcher, eq(donationsTable.status, "pending")))
    .returning({
      reference: donationsTable.reference,
      designation: donationsTable.designation,
      amountUsd: donationsTable.amountUsd,
      allocatedCaseId: donationsTable.allocatedCaseId,
      allocatedFamilyId: donationsTable.allocatedFamilyId,
    });
  return updated;
}

// Flip a still-'pending' donation to 'cancelled' — used to SWEEP an abandoned
// Stripe Checkout session (checkout.session.expired) so a never-completed
// session stops sitting around as 'pending'. The `status = 'pending'` guard
// keeps it idempotent (a re-delivery affects zero rows) and direction-safe: it
// can never touch a 'paid' row (a session can't both complete and expire) nor
// re-cancel a cancelled one. Matches on reference then session id, like the
// paid flip. Returns rows changed.
async function cancelPendingDonation(opts: {
  reference?: string | null;
  sessionId?: string | null;
}): Promise<number> {
  const ref = opts.reference?.trim() || null;
  const sessionId = opts.sessionId?.trim() || null;
  if (!ref && !sessionId) return 0;
  const matcher = ref
    ? eq(donationsTable.reference, ref)
    : eq(donationsTable.stripeSessionId, sessionId!);
  const updated = await db
    .update(donationsTable)
    .set({ status: "cancelled" })
    .where(and(matcher, eq(donationsTable.status, "pending")))
    .returning({ reference: donationsTable.reference });
  return updated.length;
}

// Flip a confirmed-money donation to 'cancelled' because the money was returned
// (charge.refunded) or pulled into dispute (charge.dispute.created /
// charge.dispute.funds_withdrawn). Refund/dispute events are keyed on the
// PaymentIntent / charge — NOT the cs_… session — so we match on the
// stripePaymentIntentId captured at the paid flip. The guard restricts the
// update to currently-counting statuses (PAID_STATUSES): so a re-delivery (the
// row is already 'cancelled') is a no-op, and we never un-cancel or revert to
// 'pending'. Once flipped, the gift drops out of the paid-only /stats|/recent|
// /wall aggregates so refunded/disputed money no longer counts. Returns rows
// changed. A blank paymentIntentId matches nothing (returns 0) by design.
async function cancelDonationByPaymentIntent(paymentIntentId: string | null): Promise<number> {
  const pi = paymentIntentId?.trim() || null;
  if (!pi) return 0;
  const updated = await db
    .update(donationsTable)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(donationsTable.stripePaymentIntentId, pi),
        inArray(donationsTable.status, [...PAID_STATUSES]),
      ),
    )
    .returning({ reference: donationsTable.reference });
  return updated.length;
}

router.post("/webhook", async (req: Request, res: Response) => {
  // Mirror billing.ts: only meaningful when Stripe is the live provider. In
  // mock mode donations are already recorded 'paid' on creation, so there is
  // no pending row for a webhook to confirm.
  if (!stripeLiveEnabled()) {
    res.status(503).json({
      error: "billing_disabled",
      message: "Live donations are not configured for this deployment.",
    });
    return;
  }
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    // Fail-closed: never accept an unauthenticated webhook (forgery risk).
    logger.error("giving.webhook.no_secret_configured — refusing event (fail-closed)");
    res.status(503).json({
      error: "billing_misconfigured",
      message: "Webhook secret is not configured. Webhooks rejected to prevent forgery.",
    });
    return;
  }
  // app.ts mounts this route with express.raw, so req.body is a Buffer.
  const raw = Buffer.isBuffer(req.body)
    ? req.body.toString("utf8")
    : ((req as Request & { rawBody?: string }).rawBody ?? "");
  const sigHeader = req.headers["stripe-signature"];
  const sigHeaderStr = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
  if (!verifyStripeSignature(raw, sigHeaderStr, secret)) {
    res.status(400).json({ error: "invalid_signature" });
    return;
  }
  let event: any;
  try {
    event = raw ? JSON.parse(raw) : {};
  } catch {
    res.status(400).json({ error: "invalid_payload" });
    return;
  }
  const type = event?.type as string | undefined;
  const obj = event?.data?.object ?? {};
  try {
    let changed = 0;
    // Gifts this delivery actually flipped pending→paid — emitted to the public
    // ledger as 'donation_received' AFTER the transaction commits (below). The
    // `status = 'pending'` guard in markDonationPaid means a duplicate delivery
    // flips zero rows, so each gift is emitted at most once.
    let paidRows: PaidDonationRow[] = [];
    if (type === "checkout.session.completed") {
      // Only count a completed session if Stripe says it was actually paid.
      const paymentOk =
        obj.payment_status === "paid" ||
        obj.payment_status === "no_payment_required" ||
        // Subscriptions: the session is complete once the first invoice is paid.
        obj.status === "complete";
      if (paymentOk) {
        // Capture the PaymentIntent id (pi_…) carried by the completed session
        // so later refund/dispute events — keyed on the payment_intent, not the
        // cs_… session — can map back to this exact donation. May be a bare id
        // (string) or, if Stripe expanded it, an object with an `id`.
        const paymentIntentId =
          typeof obj.payment_intent === "string"
            ? obj.payment_intent
            : (obj.payment_intent?.id ?? null);
        paidRows = await markDonationPaid({
          reference: obj.client_reference_id ?? obj.metadata?.reference ?? null,
          sessionId: obj.id ?? null,
          paymentIntentId,
        });
        changed = paidRows.length;
      }
    } else if (type === "payment_intent.succeeded") {
      // Secondary/best-effort signal. checkout.session.completed (above) is the
      // authoritative event and carries client_reference_id; a Checkout-created
      // PaymentIntent's id is `pi_…` (NOT the `cs_…` session id we store) and
      // does not inherit the session metadata, so we can only match here if the
      // PaymentIntent itself carries our GIVE-* reference in metadata. If it
      // doesn't, no row matches (changed stays 0) and that's fine — the session
      // event already confirmed the gift idempotently. When we DO match by
      // reference, persist this pi_… id so refund/dispute events can map back.
      paidRows = await markDonationPaid({
        reference: obj.metadata?.reference ?? null,
        sessionId: null,
        paymentIntentId: obj.id ?? null,
      });
      changed = paidRows.length;
    } else if (
      type === "charge.refunded" ||
      type === "charge.dispute.created" ||
      type === "charge.dispute.funds_withdrawn"
    ) {
      // Money was returned (refund) or pulled into dispute. These events are
      // keyed on the charge / payment_intent, so map back to the donation via
      // the PaymentIntent id captured at the paid flip and flip it to
      // 'cancelled' so the (now-returned) money stops counting in /stats|/recent.
      //   • charge.refunded: object is the Charge → obj.payment_intent (pi_…).
      //   • charge.dispute.*: object is the Dispute → obj.payment_intent (pi_…),
      //     with obj.charge as a secondary handle.
      // Idempotent + direction-safe via the PAID_STATUSES guard in the helper:
      // a re-delivery (row already 'cancelled') is a no-op and we never revert
      // to 'pending' or un-cancel. Partial refunds are treated like full ones
      // here — once any money is returned the public total shouldn't claim it.
      const paymentIntentId =
        typeof obj.payment_intent === "string"
          ? obj.payment_intent
          : (obj.payment_intent?.id ?? null);
      changed = await cancelDonationByPaymentIntent(paymentIntentId);
    } else if (type === "checkout.session.expired") {
      // Sweep an abandoned Checkout session: the donor opened it but never paid,
      // so flip the still-'pending' row to 'cancelled'. The 'pending' guard makes
      // this idempotent and means it can never touch an already-paid gift.
      changed = await cancelPendingDonation({
        reference: obj.client_reference_id ?? obj.metadata?.reference ?? null,
        sessionId: obj.id ?? null,
      });
    }
    // Invalidate the cached /stats payload so a change in confirmed money (a new
    // paid gift OR a refund/dispute/expiry that just dropped one out) shows
    // promptly. Bump the generation alongside nulling the cache so a /stats
    // aggregation that's still in flight (started before this change) can't write
    // its now-stale numbers back over the freshly invalidated cache.
    if (changed > 0) {
      statsCache = null;
      statsGeneration++;
      logger.info({ type, changed }, "giving.webhook.donation_status_changed");
    }
    // Public ledger: emit 'donation_received' for each gift this delivery just
    // confirmed (pending→paid). Done after the DB work, PII-free + bucketed —
    // no donor identity, no exact amount. emitSafe so the webhook still returns
    // 200 to Stripe even if the ledger is momentarily unavailable. The pending
    // guard upstream means a duplicate delivery yields no rows here, so the
    // ledger is never double-written for the same gift.
    for (const row of paidRows) {
      emitSafe({
        type: "donation_received",
        subject: {
          giftRef: row.reference,
          designation: row.designation,
          amountBucket: bucketAmount(row.amountUsd),
          provider: "stripe",
        },
      });
      if (row.allocatedCaseId || row.allocatedFamilyId) {
        emitSafe({
          type: "donation_allocated",
          subject: {
            giftRef: row.reference,
            designation: row.designation,
            amountBucket: bucketAmount(row.amountUsd),
            // Only the TARGET KIND on the public chain — never the internal
            // case/family primary key (see the mock-path emit above).
            target: row.allocatedCaseId ? "case" : "family",
          },
        });
      }
    }
  } catch (err) {
    logger.error({ err, type }, "giving.webhook.handler_error");
    res.status(500).json({ error: "handler_error" });
    return;
  }
  res.json({ received: true });
});

export default router;
