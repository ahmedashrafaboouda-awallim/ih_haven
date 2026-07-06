import { Router } from "express";
import rateLimit from "express-rate-limit";
import { and, desc, eq } from "drizzle-orm";
import { db, organizationsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import {
  getOrComputeTrustScore,
  recomputeAndStore,
  TRUST_SCORE_MAX_TOTAL,
  TRUST_SCORE_AXES,
} from "../lib/trust-score.js";

const router = Router();

const publicLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

// ---------------------------------------------------------------------------
// GET /api/trust-score/:slug — public, live compute with 1h cache stored on
// the organizations row (trust_score, trust_score_breakdown,
// trust_score_updated_at).
// ---------------------------------------------------------------------------
router.get("/:slug", publicLimiter, async (req, res) => {
  const slug = String(req.params.slug ?? "").trim();
  if (!slug) {
    res.status(400).json({ error: "BadRequest", message: "Slug required" });
    return;
  }
  const [org] = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.slug, slug))
    .limit(1);
  if (!org) {
    res.status(404).json({ error: "NotFound", message: "Organization not found" });
    return;
  }
  try {
    const { breakdown, cached } = await getOrComputeTrustScore(org);
    res.set("Cache-Control", "public, max-age=300");
    res.json({
      org: {
        id: org.id,
        slug: org.slug,
        nameAr: org.nameAr,
        nameEn: org.nameEn,
        verificationStatus: org.verificationStatus,
        subscriptionTier: org.subscriptionTier,
      },
      score: breakdown.total,
      maxScore: breakdown.maxTotal,
      breakdown,
      cached,
      axes: TRUST_SCORE_AXES,
      maxTotal: TRUST_SCORE_MAX_TOTAL,
    });
  } catch (err) {
    res.status(500).json({
      error: "TrustScoreError",
      message: err instanceof Error ? err.message : "Compute failed",
    });
  }
});

// ---------------------------------------------------------------------------
// POST /api/trust-score/recompute/:slug — super_admin only. Bypasses cache,
// recomputes from scratch, and writes the result back to the org row.
// ---------------------------------------------------------------------------
router.post(
  "/recompute/:slug",
  requireAuth,
  requireRole("super_admin"),
  async (req, res) => {
    const slug = String(req.params.slug ?? "").trim();
    const [org] = await db
      .select()
      .from(organizationsTable)
      .where(eq(organizationsTable.slug, slug))
      .limit(1);
    if (!org) {
      res.status(404).json({ error: "NotFound", message: "Organization not found" });
      return;
    }
    try {
      const breakdown = await recomputeAndStore(org);
      res.json({ ok: true, score: breakdown.total, breakdown });
    } catch (err) {
      res.status(500).json({
        error: "TrustScoreError",
        message: err instanceof Error ? err.message : "Compute failed",
      });
    }
  },
);

// ---------------------------------------------------------------------------
// GET /api/trust/leaderboard — public, top-N orgs by cached trust_score.
// Mounted by routes/index.ts under /api/trust/leaderboard.
// ---------------------------------------------------------------------------
const leaderboardRouter = Router();

leaderboardRouter.get("/", publicLimiter, async (req, res) => {
  const limit = Math.min(
    100,
    Math.max(1, parseInt(String(req.query.limit ?? "50"), 10) || 50),
  );
  const tier = typeof req.query.tier === "string" ? req.query.tier.trim() : "";

  const where = tier
    ? and(
        eq(organizationsTable.isActive, true),
        eq(organizationsTable.subscriptionTier, tier),
      )
    : eq(organizationsTable.isActive, true);

  const rows = await db
    .select({
      id: organizationsTable.id,
      slug: organizationsTable.slug,
      nameAr: organizationsTable.nameAr,
      nameEn: organizationsTable.nameEn,
      type: organizationsTable.type,
      logoUrl: organizationsTable.logoUrl,
      verificationStatus: organizationsTable.verificationStatus,
      subscriptionTier: organizationsTable.subscriptionTier,
      trustScore: organizationsTable.trustScore,
      trustScoreUpdatedAt: organizationsTable.trustScoreUpdatedAt,
    })
    .from(organizationsTable)
    .where(where)
    .orderBy(desc(organizationsTable.trustScore))
    .limit(limit);

  res.set("Cache-Control", "public, max-age=300");
  res.json({
    items: rows.map((r, i) => ({ ...r, rank: i + 1 })),
    maxScore: TRUST_SCORE_MAX_TOTAL,
    total: rows.length,
  });
});

export { leaderboardRouter };
export default router;
