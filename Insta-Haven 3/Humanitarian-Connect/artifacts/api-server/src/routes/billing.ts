import { Router, type Request, type Response, type NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import {
  db,
  organizationsTable,
  organizationMembersTable,
  tierHistoryTable,
  SUBSCRIPTION_TIERS,
  type SubscriptionTier,
} from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";

const router: Router = Router();

const readLimiter = rateLimit({ windowMs: 60_000, max: 120 });
const writeLimiter = rateLimit({ windowMs: 60_000, max: 20 });

const STRIPE_API_BASE = "https://api.stripe.com/v1";

function stripeEnabled(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY) || process.env.BILLING_MOCK === "true";
}

function billingDisabledResponse(res: Response) {
  res.status(503).json({
    error: "billing_disabled",
    messageEn:
      "Billing is not configured for this deployment. Set STRIPE_SECRET_KEY (and related env vars) to enable subscriptions.",
    messageAr:
      "الفوترة غير مُفعَّلة في هذا النشر. اضبط STRIPE_SECRET_KEY (والمتغيرات ذات الصلة) لتفعيل الاشتراكات.",
  });
}

function appBaseUrl(): string {
  return (
    process.env.APP_URL?.trim() ||
    process.env.APP_BASE_URL?.trim() ||
    (process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : "") ||
    "http://localhost:5173"
  );
}

// Mirrors the TIER_RANK used by council/federations/marketplace so the
// downgrade paths here can reason about whether an org still clears the
// council/governance bar (local_org). Keep in sync with those files.
const TIER_RANK: Record<SubscriptionTier, number> = {
  initiator: 0,
  verified_initiator: 1,
  local_org: 2,
  national_ngo: 3,
  international: 4,
  sovereign: 5,
};

// The default/free tier an org reverts to when its paid subscription stops
// paying. Matches the subscription.deleted downgrade target below.
const FREE_TIER: SubscriptionTier = "initiator";

// Stripe subscription statuses that represent a genuinely-paying (or
// trial-active) subscription and therefore justify granting the paid tier.
// Every OTHER status — 'past_due', 'unpaid', 'incomplete',
// 'incomplete_expired', 'paused', 'canceled' — is treated as NOT paying:
// the paid tier is withheld and, if previously granted, reverted to free.
const PAYING_SUBSCRIPTION_STATUSES = new Set(["active", "trialing"]);

const TIER_PRICE_ENV: Record<SubscriptionTier, string | null> = {
  initiator: null,
  verified_initiator: null,
  local_org: "STRIPE_PRICE_LOCAL_ORG",
  national_ngo: "STRIPE_PRICE_NATIONAL_NGO",
  international: "STRIPE_PRICE_INTERNATIONAL",
  sovereign: "STRIPE_PRICE_SOVEREIGN",
};

function priceIdForTier(tier: SubscriptionTier): string | null {
  if (process.env.BILLING_MOCK === "true") {
    if (tier === "initiator" || tier === "verified_initiator") return null;
    return `mock_price_${tier}`;
  }
  const key = TIER_PRICE_ENV[tier];
  if (!key) return null;
  return process.env[key] ?? null;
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

async function loadOrg(slug: string) {
  const rows = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.slug, slug.toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}

async function isOrgAdminOrSuper(req: AuthedRequest, orgId: string): Promise<boolean> {
  if (req.user.role === "super_admin") return true;
  const rows = await db
    .select({ id: organizationMembersTable.id })
    .from(organizationMembersTable)
    .where(
      and(
        eq(organizationMembersTable.organizationId, orgId),
        eq(organizationMembersTable.userId, req.user.id),
        eq(organizationMembersTable.status, "active"),
        eq(organizationMembersTable.orgRole, "org_admin"),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function recordTierChange(orgId: string, fromTier: string | null, toTier: string, reason: string, actorUserId?: string) {
  await db.insert(tierHistoryTable).values({
    id: randomUUID(),
    organizationId: orgId,
    fromTier: fromTier ?? null,
    toTier,
    reason,
    actorUserId: actorUserId ?? null,
  });
}

router.get("/status", readLimiter, requireAuth, async (req, res) => {
  const slug = String(req.query.slug || "").trim();
  if (!slug) {
    res.status(400).json({ error: "slug_required" });
    return;
  }
  const org = await loadOrg(slug);
  if (!org) {
    res.status(404).json({ error: "org_not_found" });
    return;
  }
  const authed = req as AuthedRequest;
  const allowed = await isOrgAdminOrSuper(authed, org.id);
  if (!allowed) {
    res.status(403).json({ error: "forbidden" });
    return;
  }
  res.json({
    enabled: stripeEnabled(),
    tier: org.subscriptionTier,
    status: org.subscriptionStatus,
    stripeCustomerId: org.stripeCustomerId,
    stripeAccountId: org.stripeAccountId,
    stripeSubscriptionId: org.stripeSubscriptionId,
    availableTiers: SUBSCRIPTION_TIERS,
    paidTiers: SUBSCRIPTION_TIERS.filter((t) => priceIdForTier(t)),
  });
});

router.post("/checkout/:tier", writeLimiter, requireAuth, async (req, res) => {
  if (!stripeEnabled()) {
    billingDisabledResponse(res);
    return;
  }
  const tier = req.params.tier as SubscriptionTier;
  if (!SUBSCRIPTION_TIERS.includes(tier)) {
    res.status(400).json({ error: "invalid_tier" });
    return;
  }
  const priceId = priceIdForTier(tier);
  if (!priceId) {
    res.status(400).json({
      error: "tier_not_purchasable",
      messageEn: "This tier is free or not yet configured for checkout.",
      messageAr: "هذه الخطة مجانية أو غير مُهيأة للشراء بعد.",
    });
    return;
  }
  const slug = String(req.body?.slug || "").trim();
  if (!slug) {
    res.status(400).json({ error: "slug_required" });
    return;
  }
  const org = await loadOrg(slug);
  if (!org) {
    res.status(404).json({ error: "org_not_found" });
    return;
  }
  const authed = req as AuthedRequest;
  const allowed = await isOrgAdminOrSuper(authed, org.id);
  if (!allowed) {
    res.status(403).json({ error: "forbidden" });
    return;
  }
  const base = appBaseUrl();
  const successUrl = `${base}/org/${encodeURIComponent(org.slug)}/admin/billing?checkout=success&tier=${encodeURIComponent(tier)}`;
  const cancelUrl = `${base}/org/${encodeURIComponent(org.slug)}/admin/billing?checkout=cancelled`;

  if (process.env.BILLING_MOCK === "true") {
    await db
      .update(organizationsTable)
      .set({
        subscriptionTier: tier,
        subscriptionStatus: "active",
        stripeSubscriptionId: `mock_sub_${randomUUID()}`,
        stripeCustomerId: `mock_cust_${randomUUID()}`,
        updatedAt: new Date(),
      })
      .where(eq(organizationsTable.id, org.id));
    await recordTierChange(org.id, org.subscriptionTier, tier, "mock_checkout", authed.user.id);
    res.json({ url: successUrl, sessionId: `mock_sess_${randomUUID()}` });
    return;
  }

  const params: Record<string, string> = {
    mode: "subscription",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    success_url: successUrl,
    cancel_url: cancelUrl,
    "metadata[organization_id]": org.id,
    "metadata[organization_slug]": org.slug,
    "metadata[target_tier]": tier,
    "subscription_data[metadata][organization_id]": org.id,
    "subscription_data[metadata][target_tier]": tier,
    client_reference_id: org.id,
  };
  if (org.stripeCustomerId) params.customer = org.stripeCustomerId;
  else if (org.contactEmail) params.customer_email = org.contactEmail;

  const out = await stripeRequest("/checkout/sessions", params);
  if (!out.ok) {
    logger.error({ status: out.status, data: out.data }, "billing.checkout.failed");
    res.status(502).json({ error: "stripe_error", detail: out.data?.error?.message ?? null });
    return;
  }
  res.json({ url: out.data.url, sessionId: out.data.id });
});

router.post("/connect/onboarding-link", writeLimiter, requireAuth, async (req, res) => {
  if (!stripeEnabled()) {
    billingDisabledResponse(res);
    return;
  }
  const slug = String(req.body?.slug || "").trim();
  if (!slug) {
    res.status(400).json({ error: "slug_required" });
    return;
  }
  const org = await loadOrg(slug);
  if (!org) {
    res.status(404).json({ error: "org_not_found" });
    return;
  }
  const authed = req as AuthedRequest;
  const allowed = await isOrgAdminOrSuper(authed, org.id);
  if (!allowed) {
    res.status(403).json({ error: "forbidden" });
    return;
  }
  let accountId = org.stripeAccountId;

  if (process.env.BILLING_MOCK === "true") {
    if (!accountId) {
      accountId = `acct_mock_${randomUUID().slice(0, 12)}`;
      await db
        .update(organizationsTable)
        .set({ stripeAccountId: accountId, updatedAt: new Date() })
        .where(eq(organizationsTable.id, org.id));
    }
    const base = appBaseUrl();
    const returnUrl = `${base}/org/${encodeURIComponent(org.slug)}/admin/billing?connect=return`;
    res.json({ url: returnUrl, expiresAt: Math.floor(Date.now() / 1000) + 3600 });
    return;
  }

  if (!accountId) {
    const acct = await stripeRequest("/accounts", {
      type: "express",
      "capabilities[transfers][requested]": "true",
      email: org.contactEmail ?? undefined,
      "metadata[organization_id]": org.id,
      "metadata[organization_slug]": org.slug,
    });
    if (!acct.ok) {
      logger.error({ status: acct.status, data: acct.data }, "billing.connect.account.failed");
      res.status(502).json({ error: "stripe_error", detail: acct.data?.error?.message ?? null });
      return;
    }
    accountId = acct.data.id as string;
    await db
      .update(organizationsTable)
      .set({ stripeAccountId: accountId, updatedAt: new Date() })
      .where(eq(organizationsTable.id, org.id));
  }
  const base = appBaseUrl();
  const link = await stripeRequest("/account_links", {
    account: accountId,
    refresh_url: `${base}/org/${encodeURIComponent(org.slug)}/admin/billing?connect=refresh`,
    return_url: `${base}/org/${encodeURIComponent(org.slug)}/admin/billing?connect=return`,
    type: "account_onboarding",
  });
  if (!link.ok) {
    logger.error({ status: link.status, data: link.data }, "billing.connect.link.failed");
    res.status(502).json({ error: "stripe_error", detail: link.data?.error?.message ?? null });
    return;
  }
  res.json({ url: link.data.url, expiresAt: link.data.expires_at });
});

function verifyStripeSignature(rawBody: string, header: string | undefined, secret: string): boolean {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.trim());
  const tsPart = parts.find((p) => p.startsWith("t="));
  const sigPart = parts.find((p) => p.startsWith("v1="));
  if (!tsPart || !sigPart) return false;
  const ts = tsPart.slice(2);
  const sig = sigPart.slice(3);
  const signed = `${ts}.${rawBody}`;
  const expected = createHmac("sha256", secret).update(signed).digest("hex");
  try {
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(sig, "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function applyTierFromStripe(
  organizationId: string,
  targetTier: SubscriptionTier,
  status: string,
  subscriptionId?: string,
  customerId?: string,
) {
  const rows = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.id, organizationId))
    .limit(1);
  const org = rows[0];
  if (!org) {
    logger.warn({ organizationId }, "billing.webhook.org_not_found");
    return;
  }
  const update: Record<string, unknown> = {
    subscriptionStatus: status,
    updatedAt: new Date(),
  };
  if (subscriptionId) update.stripeSubscriptionId = subscriptionId;
  if (customerId) update.stripeCustomerId = customerId;

  // R3-14: only grant/raise the paid tier when Stripe reports the subscription
  // is genuinely paying ('active'/'trialing'). For non-paying statuses
  // ('past_due'/'unpaid'/'incomplete'/'incomplete_expired'/'paused'/...), do
  // NOT confer the paid tier. If the org currently holds the paid tier from
  // THIS subscription, revert it to the free/default tier (mirror the
  // subscription.deleted downgrade path) so unpaid orgs don't keep paid
  // features. Legitimately-paying orgs are unaffected.
  const prior = org.subscriptionTier as SubscriptionTier;
  let effectiveTier: SubscriptionTier = prior;
  if (PAYING_SUBSCRIPTION_STATUSES.has(status)) {
    effectiveTier = targetTier;
  } else if (
    org.stripeSubscriptionId &&
    subscriptionId &&
    org.stripeSubscriptionId === subscriptionId &&
    !PAYING_SUBSCRIPTION_STATUSES.has(org.subscriptionStatus ?? "")
  ) {
    // Non-paying status on the subscription that is the source of this org's
    // current tier → downgrade to free. Only revert when (a) we can attribute
    // the current tier to this very subscription (avoids clobbering a tier set
    // by a different/manual path), AND (b) the org's LAST-KNOWN status was also
    // non-paying. Guard (b) means a single stale/out-of-order/redelivered
    // non-paying event can't strip a currently active/trialing org of its tier
    // and council seat; a genuine lapse still reverts once the org's own stored
    // status is no longer paying (Stripe dunning sends repeated past_due/unpaid
    // events). Stripe guarantees neither ordering nor exactly-once delivery.
    effectiveTier = FREE_TIER;
  }

  if (org.subscriptionTier !== effectiveTier) {
    update.subscriptionTier = effectiveTier;
    await recordTierChange(org.id, org.subscriptionTier, effectiveTier, `stripe:${status}`);
  }

  // R3-15: when the effective tier falls below the council bar (local_org),
  // strip any governance seat the org holds. Idempotent: already-false stays
  // false. Applies to the R3-14 revert-to-free path and any tier drop.
  if (TIER_RANK[effectiveTier] < TIER_RANK.local_org) {
    update.isCouncilMember = false;
  }

  await db.update(organizationsTable).set(update).where(eq(organizationsTable.id, org.id));
}

const rawBodyCapture = (req: Request, _res: Response, buf: Buffer) => {
  (req as Request & { rawBody?: string }).rawBody = buf.toString("utf8");
};

router.post(
  "/webhooks/stripe",
  (req: Request, res: Response, next: NextFunction) => {
    if ((req as Request & { rawBody?: string }).rawBody !== undefined) return next();
    let data = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      data += chunk;
    });
    req.on("end", () => {
      (req as Request & { rawBody?: string }).rawBody = data;
      try {
        req.body = data ? JSON.parse(data) : {};
      } catch {
        req.body = {};
      }
      next();
    });
    req.on("error", next);
  },
  async (req, res) => {
    if (!stripeEnabled()) {
      billingDisabledResponse(res);
      return;
    }
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    const sigHeader = req.headers["stripe-signature"];
    const sigHeaderStr = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
    const raw = (req as Request & { rawBody?: string }).rawBody ?? "";
    if (!secret) {
      logger.error("billing.webhook.no_secret_configured — refusing event (fail-closed)");
      res.status(503).json({
        error: "billing_misconfigured",
        message: "Webhook secret is not configured. Webhooks rejected to prevent forgery.",
      });
      return;
    }
    const ok = verifyStripeSignature(raw, sigHeaderStr, secret);
    if (!ok) {
      res.status(400).json({ error: "invalid_signature" });
      return;
    }
    let event: any = req.body;
    if (!event && raw) {
      try {
        event = JSON.parse(raw);
      } catch {
        res.status(400).json({ error: "invalid_payload" });
        return;
      }
    }
    const type = event?.type as string | undefined;
    const obj = event?.data?.object ?? {};
    try {
      if (type === "checkout.session.completed") {
        const orgId = obj.metadata?.organization_id ?? obj.client_reference_id;
        const targetTier = (obj.metadata?.target_tier as SubscriptionTier | undefined) ?? null;
        // Do NOT grant a paid tier for a session whose payment is still 'unpaid'
        // (failed/pending). 'paid' and 'no_payment_required' (trials) are fine,
        // and any legit subscription is also granted by the subscription.created/
        // updated handler below once it is actually active.
        const paymentStatus = obj.payment_status as string | undefined;
        if (orgId && targetTier && SUBSCRIPTION_TIERS.includes(targetTier)) {
          if (paymentStatus === "unpaid") {
            logger.warn({ orgId, targetTier }, "checkout.session.completed ignored: payment_status=unpaid");
          } else {
            await applyTierFromStripe(orgId, targetTier, "active", obj.subscription, obj.customer);
          }
        }
      } else if (type === "customer.subscription.updated" || type === "customer.subscription.created") {
        const orgId = obj.metadata?.organization_id;
        const targetTier = (obj.metadata?.target_tier as SubscriptionTier | undefined) ?? null;
        const status = obj.status as string;
        if (orgId && targetTier && SUBSCRIPTION_TIERS.includes(targetTier)) {
          await applyTierFromStripe(orgId, targetTier, status, obj.id, obj.customer);
        }
      } else if (type === "customer.subscription.deleted") {
        const orgId = obj.metadata?.organization_id;
        if (orgId) {
          // Capture the real prior tier BEFORE the downgrade UPDATE overwrites it
          // (the UPDATE sets subscriptionTier to 'initiator', so .returning()
          // would surface the new value, not the old one). This records the
          // actual fromTier in the audit row — matching applyTierFromStripe and
          // the checkout call sites — instead of losing it as null.
          const priorRows = await db
            .select({ subscriptionTier: organizationsTable.subscriptionTier })
            .from(organizationsTable)
            .where(eq(organizationsTable.id, orgId))
            .limit(1);
          const fromTier = priorRows[0]?.subscriptionTier ?? null;
          // R3-15: the deletion downgrades to the free tier (initiator), which
          // sits below the council bar (local_org), so any governance seat must
          // be revoked alongside the tier drop. Idempotent for orgs that never
          // held a seat.
          await db
            .update(organizationsTable)
            .set({
              subscriptionStatus: "canceled",
              subscriptionTier: FREE_TIER,
              isCouncilMember: false,
              updatedAt: new Date(),
            })
            .where(eq(organizationsTable.id, orgId));
          // Only record an audit row for a real downgrade. A redelivered
          // customer.subscription.deleted webhook (org already FREE) must not
          // append a spurious no-op FREE→FREE tier-change row.
          if (fromTier !== FREE_TIER) {
            await recordTierChange(orgId, fromTier, FREE_TIER, "stripe:subscription_deleted");
          }
        }
      } else if (type === "invoice.payment_failed") {
        const orgId = obj.subscription_details?.metadata?.organization_id ?? obj.metadata?.organization_id;
        if (orgId) {
          await db
            .update(organizationsTable)
            .set({ subscriptionStatus: "past_due", updatedAt: new Date() })
            .where(eq(organizationsTable.id, orgId));
        }
      }
    } catch (err) {
      logger.error({ err, type }, "billing.webhook.handler_error");
      res.status(500).json({ error: "handler_error" });
      return;
    }
    res.json({ received: true });
  },
);

export { rawBodyCapture };
export default router;
