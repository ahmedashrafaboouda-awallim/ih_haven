import { Router } from "express";
import { sql } from "drizzle-orm";
import rateLimit from "express-rate-limit";
import { db } from "@workspace/db";
import { logger } from "../lib/logger.js";

// ---------------------------------------------------------------------------
// Public financial-transparency surface — "where your money goes".
//
// Returns PII-FREE AGGREGATES ONLY. NO donor names/emails/countries, NO
// per-gift rows, NO exact-amount-per-donor leakage — every figure is a
// count/sum/group-by computed in SQL over the whole dataset. It powers the
// public /transparency page that makes the impact loop legible in aggregate:
//
//   RAISED (paid gifts)
//     → ALLOCATED (allocation_status in allocated/delivered/confirmed)
//       → CONFIRMED DELIVERED (allocation_status = 'confirmed', i.e. tied to a
//         verified, closed-case outcome)
//
// RUTHLESS HONESTY: money raised is counted ONLY over PAID_STATUSES (the same
// confirmed-money set the rest of giving.ts uses); we NEVER fabricate overhead
// ratios, admin-cost percentages, or any figure the platform does not actually
// track. The only percentages we expose are pctAllocated / pctConfirmed, both
// honestly derived from the allocation lifecycle and clamped to 0-100.
// ---------------------------------------------------------------------------

const router = Router();

// Statuses that represent real, confirmed money — mirrors giving.ts. Only these
// rows count as money "raised"; 'pending' (an opened-but-unconfirmed Stripe
// session) and 'cancelled' (abandoned/refunded/disputed) are excluded so stale
// or returned money never inflates the public transparency totals.
const PAID_STATUSES = ["paid", "received", "completed"] as const;

// allocation_status values that mean a paid gift has been DIRECTED at a concrete
// case/family (the second link of the loop) — allocated/delivered/confirmed.
// 'confirmed' is the strict subset that is also DELIVERED + verified via a
// closed-case outcome (the third link). Inlined as literals in the SQL FILTERs
// below rather than parameterized, mirroring giving.ts's hand-written aggregate.

const readLimiter = rateLimit({ windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false });

// Short in-memory public cache: the figures move slowly and the page is public,
// so a brief cache keeps the hot path cheap without ever serving meaningfully
// stale numbers. Mirrors the public-stats / giving stats caching pattern.
// Disabled under NODE_ENV=test so integration tests always read fresh aggregates
// (a 60s memo would otherwise mask a just-seeded delta).
const CACHE_TTL_MS = 60_000;
const CACHE_ENABLED = process.env.NODE_ENV !== "test";
type TransparencyData = {
  ok: true;
  generatedAt: string;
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
  isLikelyDemo: boolean;
};
let cache: { data: TransparencyData; expiresAt: number } | null = null;

// Clamp a percentage to a sane, honest 0-100 integer. Defensive: even though
// the numerator is a subset of the denominator, rounding + any future query
// drift must never let the bar read >100% or negative.
function pct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  const raw = Math.round((numerator / denominator) * 100);
  return Math.max(0, Math.min(100, raw));
}

async function buildTransparency(): Promise<TransparencyData> {
  // Parameterized list of confirmed-money statuses, derived from the single
  // PAID_STATUSES source of truth, so the "what counts as raised" rule is stated
  // exactly once and the same fragment gates every money query below.
  const paidStatuses = sql.join(
    PAID_STATUSES.map((s) => sql`${s}`),
    sql`, `,
  );

  // One aggregate pass over confirmed-money donations. All sums/counts are
  // computed with SQL FILTER so a single scan yields raised / allocated /
  // confirmed totals. provider counts feed the cheap isLikelyDemo inference.
  const totalsRow = await db.execute(sql`
    SELECT
      COALESCE(SUM(amount_usd), 0)::bigint AS total_raised,
      COUNT(*)::bigint AS paid_gift_count,
      COALESCE(SUM(amount_usd) FILTER (
        WHERE allocation_status IN ('allocated', 'delivered', 'confirmed')
      ), 0)::bigint AS allocated_usd,
      COALESCE(SUM(amount_usd) FILTER (
        WHERE allocation_status = 'confirmed'
      ), 0)::bigint AS confirmed_usd,
      COUNT(*) FILTER (WHERE payment_provider = 'mock')::bigint AS mock_count,
      COUNT(*) FILTER (WHERE payment_provider = 'stripe')::bigint AS stripe_count
    FROM donations
    WHERE status IN (${paidStatuses})
  `);
  const t = (totalsRow.rows[0] ?? {}) as Record<string, string>;
  const totalRaisedUsd = Number(t.total_raised ?? 0);
  const paidGiftCount = Number(t.paid_gift_count ?? 0);
  const allocatedUsd = Number(t.allocated_usd ?? 0);
  const confirmedDeliveredUsd = Number(t.confirmed_usd ?? 0);
  const mockCount = Number(t.mock_count ?? 0);
  const stripeCount = Number(t.stripe_count ?? 0);

  // Designation breakdown (paid money only), descending by amount. This is the
  // honest "where the money is directed" cut — general/food_parcel/medical/…
  const desigRows = await db.execute(sql`
    SELECT
      designation,
      COALESCE(SUM(amount_usd), 0)::bigint AS usd,
      COUNT(*)::bigint AS count
    FROM donations
    WHERE status IN (${paidStatuses})
    GROUP BY designation
    ORDER BY usd DESC, count DESC
  `);
  const byDesignation = desigRows.rows.map((r) => {
    const x = r as { designation: string; usd: string; count: string };
    return { designation: x.designation, usd: Number(x.usd), count: Number(x.count) };
  });

  // Verified outcomes: the "money → real result" proof. We count CLOSED-case
  // outcomes where the need was actually met and sum their estimated delivered
  // value. estimated_value_usd is nullable, so COALESCE/SUM ignores nulls.
  const outcomeRow = await db.execute(sql`
    SELECT
      COUNT(*)::bigint AS confirmed_outcome_count,
      COUNT(*) FILTER (WHERE met_need)::bigint AS needs_met_count,
      COALESCE(SUM(estimated_value_usd) FILTER (WHERE met_need), 0)::bigint
        AS estimated_value_delivered
    FROM case_outcomes
  `);
  const o = (outcomeRow.rows[0] ?? {}) as Record<string, string>;
  const confirmedOutcomeCount = Number(o.confirmed_outcome_count ?? 0);
  const needsMetCount = Number(o.needs_met_count ?? 0);
  const estimatedValueDeliveredUsd = Number(o.estimated_value_delivered ?? 0);

  // Cheap demo-data inference: in this environment dev/demo gifts are recorded
  // via the 'mock' payment provider, while real money flows through 'stripe'.
  // If there ARE paid gifts and none of them came through a real Stripe charge,
  // the dataset is (almost certainly) seed/demo data. The frontend uses this to
  // show a dignified "demonstration data" note. We never imply real money here.
  const isLikelyDemo = paidGiftCount > 0 && stripeCount === 0 && mockCount > 0;

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    totalRaisedUsd,
    paidGiftCount,
    allocatedUsd,
    confirmedDeliveredUsd,
    pctAllocated: pct(allocatedUsd, totalRaisedUsd),
    pctConfirmed: pct(confirmedDeliveredUsd, totalRaisedUsd),
    byDesignation,
    confirmedOutcomeCount,
    estimatedValueDeliveredUsd,
    needsMetCount,
    isLikelyDemo,
  };
}

// GET /api/transparency — PII-free aggregate "where your money goes".
router.get("/", readLimiter, async (_req, res) => {
  try {
    const now = Date.now();
    if (CACHE_ENABLED && cache && cache.expiresAt > now) {
      // Public, cacheable, no PII — let edges/browsers cache it briefly too.
      res.set("Cache-Control", "public, max-age=60");
      res.json({ ...cache.data, cached: true });
      return;
    }
    const data = await buildTransparency();
    if (CACHE_ENABLED) {
      cache = { data, expiresAt: now + CACHE_TTL_MS };
      res.set("Cache-Control", "public, max-age=60");
    } else {
      res.set("Cache-Control", "no-store");
    }
    res.json({ ...data, cached: false });
  } catch (err) {
    logger.error({ err }, "[transparency] failed");
    res.status(500).json({ error: "AggregationFailed", message: "Could not load transparency figures." });
  }
});

export default router;
