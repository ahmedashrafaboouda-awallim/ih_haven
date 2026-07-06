import { Router } from "express";
import rateLimit from "express-rate-limit";
import { eq, sql, desc, and } from "drizzle-orm";
import {
  db,
  organizationsTable,
  federationsTable,
  federationMembersTable,
  marketplaceOffersTable,
  councilProposalsTable,
  crisisEventsTable,
  aidDistributionsTable,
} from "@workspace/db";
import { getCrisisModeSummary } from "../lib/crisis-mode.js";

const router: Router = Router();
const readLimiter = rateLimit({ windowMs: 60_000, max: 120 });

// /api/network is hammered by the public landing page polling every 15s.
// Aggregate counts don't need per-second freshness, so we cache the full
// payload for 30s with inflight dedup to absorb traffic spikes.
type NetworkPayload = Record<string, unknown>;
let payloadCache: { payload: NetworkPayload; expiresAt: number } | null = null;
let payloadInflight: Promise<NetworkPayload> | null = null;
const PAYLOAD_TTL_MS = 30_000;

async function buildNetworkPayload(): Promise<NetworkPayload> {
  // These reads have no data dependency on one another (each is an independent
  // aggregation / lookup), so fan them out with a single Promise.all instead of
  // awaiting strictly sequentially. Output/semantics are identical; only the
  // wall-clock latency improves under the public landing page's 15s polling.
  const [
    [orgStats],
    [fedStats],
    [fedMemberStats],
    [offerStats],
    [proposalStats],
    crisis,
    [ledgerStats],
    tierBreakdown,
    recentOrgs,
  ] = await Promise.all([
    db
      .select({
        total: sql<number>`cast(count(*) as int)`,
        verified: sql<number>`cast(count(*) filter (where ${organizationsTable.verificationStatus} = 'verified') as int)`,
        trustSum: sql<number>`coalesce(sum(${organizationsTable.trustScore})::int, 0)`,
        trustAvg: sql<number>`coalesce(avg(${organizationsTable.trustScore})::int, 0)`,
      })
      .from(organizationsTable),
    db
      .select({
        total: sql<number>`cast(count(*) as int)`,
      })
      .from(federationsTable)
      .where(eq(federationsTable.status, "active")),
    db
      .select({
        total: sql<number>`cast(count(*) as int)`,
      })
      .from(federationMembersTable)
      .where(eq(federationMembersTable.status, "active")),
    db
      .select({
        total: sql<number>`cast(count(*) as int)`,
      })
      .from(marketplaceOffersTable)
      .where(eq(marketplaceOffersTable.status, "active")),
    db
      .select({
        open: sql<number>`cast(count(*) filter (where ${councilProposalsTable.status} = 'open') as int)`,
        decided: sql<number>`cast(count(*) filter (where ${councilProposalsTable.status} in ('passed','rejected')) as int)`,
      })
      .from(councilProposalsTable),
    getCrisisModeSummary(),
    db
      .select({
        total: sql<number>`cast(count(*) as int)`,
      })
      .from(aidDistributionsTable),
    db
      .select({
        tier: organizationsTable.subscriptionTier,
        count: sql<number>`cast(count(*) as int)`,
      })
      .from(organizationsTable)
      .groupBy(organizationsTable.subscriptionTier),
    db
      .select({
        slug: organizationsTable.slug,
        nameAr: organizationsTable.nameAr,
        nameEn: organizationsTable.nameEn,
        tier: organizationsTable.subscriptionTier,
        trustScore: organizationsTable.trustScore,
      })
      .from(organizationsTable)
      .where(
        and(
          eq(organizationsTable.verificationStatus, "verified"),
        ),
      )
      .orderBy(desc(organizationsTable.trustScore))
      .limit(6),
  ]);

  return {
    generatedAt: new Date().toISOString(),
    organizations: {
      total: orgStats?.total ?? 0,
      verified: orgStats?.verified ?? 0,
      trustSum: orgStats?.trustSum ?? 0,
      trustAvg: orgStats?.trustAvg ?? 0,
    },
    federations: {
      total: fedStats?.total ?? 0,
      members: fedMemberStats?.total ?? 0,
    },
    marketplace: { activeOffers: offerStats?.total ?? 0 },
    council: {
      openProposals: proposalStats?.open ?? 0,
      decidedProposals: proposalStats?.decided ?? 0,
    },
    ledger: { totalDistributions: ledgerStats?.total ?? 0 },
    crisis,
    tiers: tierBreakdown.reduce<Record<string, number>>((acc, t) => {
      acc[t.tier ?? "initiator"] = t.count;
      return acc;
    }, {}),
    topOrgs: recentOrgs,
  };
}

async function getNetworkPayload(): Promise<NetworkPayload> {
  const now = Date.now();
  if (payloadCache && payloadCache.expiresAt > now) return payloadCache.payload;
  if (payloadInflight) return payloadInflight;
  payloadInflight = (async () => {
    try {
      const payload = await buildNetworkPayload();
      payloadCache = { payload, expiresAt: Date.now() + PAYLOAD_TTL_MS };
      return payload;
    } finally {
      payloadInflight = null;
    }
  })();
  return payloadInflight;
}

router.get("/", readLimiter, async (req, res) => {
  try {
    const payload = await getNetworkPayload();
    res.json(payload);
  } catch (err) {
    req.log?.error({ err }, "Failed to load network stats");
    res.status(500).json({ error: "Failed to load network stats" });
  }
});

export default router;
