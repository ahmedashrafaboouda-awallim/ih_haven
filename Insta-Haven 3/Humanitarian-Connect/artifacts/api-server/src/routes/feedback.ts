import { Router } from "express";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  beneficiaryFeedbackTable,
  casesTable,
  organizationsTable,
} from "@workspace/db";
import { hashFeedbackToken } from "../lib/feedback-token.js";
import { crisisAwareLimiter } from "../lib/crisis-aware-limiter.js";
import { publishEvent } from "../lib/events.js";

const router: Router = Router();

// Public limiter: feedback links are anonymous so we keep the ceiling tight.
const readLimiter = crisisAwareLimiter({ baseMax: 60 });
const writeLimiter = crisisAwareLimiter({ baseMax: 10 });

// GET /api/feedback/:token — public. Used by the landing page to render the
// case + org context before the family submits a rating.
router.get("/feedback/:token", readLimiter, async (req, res) => {
  try {
    const raw = String(req.params.token || "");
    if (raw.length < 16 || raw.length > 200) {
      res.status(400).json({ error: "invalid_token" });
      return;
    }
    const tokenHash = hashFeedbackToken(raw);
    const rows = await db
      .select({
        id: beneficiaryFeedbackTable.id,
        caseId: beneficiaryFeedbackTable.caseId,
        organizationId: beneficiaryFeedbackTable.organizationId,
        rating: beneficiaryFeedbackTable.rating,
        note: beneficiaryFeedbackTable.note,
        submittedAt: beneficiaryFeedbackTable.submittedAt,
        tokenExpiresAt: beneficiaryFeedbackTable.tokenExpiresAt,
        caseTrackingCode: casesTable.caseId,
        caseStatus: casesTable.status,
        caseFullName: casesTable.fullName,
      })
      .from(beneficiaryFeedbackTable)
      .leftJoin(casesTable, eq(casesTable.id, beneficiaryFeedbackTable.caseId))
      .where(eq(beneficiaryFeedbackTable.tokenHash, tokenHash))
      .limit(1);
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: "token_not_found" });
      return;
    }
    if (row.tokenExpiresAt.getTime() < Date.now()) {
      res.status(410).json({ error: "token_expired" });
      return;
    }
    let org: Record<string, unknown> | null = null;
    if (row.organizationId) {
      const o = await db
        .select({
          slug: organizationsTable.slug,
          nameAr: organizationsTable.nameAr,
          nameEn: organizationsTable.nameEn,
          logoUrl: organizationsTable.logoUrl,
        })
        .from(organizationsTable)
        .where(eq(organizationsTable.id, row.organizationId))
        .limit(1);
      org = o[0] ?? null;
    }
    res.json({
      feedback: {
        id: row.id,
        caseTrackingCode: row.caseTrackingCode,
        caseStatus: row.caseStatus,
        beneficiaryDisplayName: redactName(row.caseFullName),
        rating: row.rating,
        note: row.note,
        submittedAt: row.submittedAt,
        tokenExpiresAt: row.tokenExpiresAt,
        alreadySubmitted: row.submittedAt !== null,
      },
      organization: org,
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to load feedback link");
    res.status(500).json({ error: "Failed to load feedback link" });
  }
});

const submitSchema = z.object({
  rating: z.number().int().min(1).max(5),
  note: z.string().trim().max(280).default(""),
});

// POST /api/feedback/:token — public submit.
router.post("/feedback/:token", writeLimiter, async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  try {
    const raw = String(req.params.token || "");
    const tokenHash = hashFeedbackToken(raw);
    const rows = await db
      .select()
      .from(beneficiaryFeedbackTable)
      .where(eq(beneficiaryFeedbackTable.tokenHash, tokenHash))
      .limit(1);
    const fb = rows[0];
    if (!fb) {
      res.status(404).json({ error: "token_not_found" });
      return;
    }
    if (fb.tokenExpiresAt.getTime() < Date.now()) {
      res.status(410).json({ error: "token_expired" });
      return;
    }
    if (fb.submittedAt) {
      res.status(409).json({ error: "already_submitted" });
      return;
    }
    // Atomic single-submit: the isNull(submittedAt) precondition makes this a
    // compare-and-set, so a double-submit race can't both pass the pre-check
    // above and write — the loser matches no row and gets 409.
    const updated = await db
      .update(beneficiaryFeedbackTable)
      .set({
        rating: parsed.data.rating,
        note: parsed.data.note,
        submittedAt: new Date(),
      })
      .where(and(eq(beneficiaryFeedbackTable.id, fb.id), isNull(beneficiaryFeedbackTable.submittedAt)))
      .returning({ id: beneficiaryFeedbackTable.id });
    if (updated.length === 0) {
      res.status(409).json({ error: "already_submitted" });
      return;
    }

    // Trigger an idempotent recompute by clearing the cache freshness via
    // the trust score endpoint's natural TTL. Direct mutation is intentionally
    // avoided here so beneficiary submissions never race with verifier writes.
    if (fb.organizationId) {
      publishEvent("network.feedback_submitted", {
        organizationId: fb.organizationId,
        rating: parsed.data.rating,
      });
      // Mark trust score as stale so the next /api/trust-score read recomputes.
      await db.execute(
        sql`UPDATE organizations SET trust_score_updated_at = NULL WHERE id = ${fb.organizationId}`,
      );

      import("../lib/webhooks.js")
        .then((m) => {
          m.triggerWebhook(fb.organizationId!, "feedback.submitted", {
            feedbackId: fb.id,
            caseId: fb.caseId,
            rating: parsed.data.rating,
            note: parsed.data.note,
            submittedAt: new Date().toISOString(),
          });
        })
        .catch((err) => {
          req.log?.error({ err, feedbackId: fb.id }, "Failed to trigger feedback.submitted webhook");
        });
    }

    req.log?.info(
      { feedbackId: fb.id, rating: parsed.data.rating },
      "Beneficiary feedback submitted",
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to submit feedback");
    res.status(500).json({ error: "Failed to submit feedback" });
  }
});

// GET /api/orgs/:slug/feedback-summary — public summary with last-30d trend.
router.get("/orgs/:slug/feedback-summary", readLimiter, async (req, res) => {
  try {
    const slug = String(req.params.slug || "").toLowerCase();
    const orgRows = await db
      .select({ id: organizationsTable.id, slug: organizationsTable.slug })
      .from(organizationsTable)
      .where(eq(organizationsTable.slug, slug))
      .limit(1);
    const org = orgRows[0];
    if (!org) {
      res.status(404).json({ error: "organization_not_found" });
      return;
    }
    const aggAll = await db
      .select({
        count: sql<number>`cast(count(*) as int)`,
        avg: sql<number>`coalesce(avg(${beneficiaryFeedbackTable.rating})::float, 0)`,
      })
      .from(beneficiaryFeedbackTable)
      .where(
        and(
          eq(beneficiaryFeedbackTable.organizationId, org.id),
          sql`${beneficiaryFeedbackTable.submittedAt} IS NOT NULL`,
        ),
      );
    const agg30 = await db
      .select({
        count: sql<number>`cast(count(*) as int)`,
        avg: sql<number>`coalesce(avg(${beneficiaryFeedbackTable.rating})::float, 0)`,
      })
      .from(beneficiaryFeedbackTable)
      .where(
        and(
          eq(beneficiaryFeedbackTable.organizationId, org.id),
          sql`${beneficiaryFeedbackTable.submittedAt} > NOW() - INTERVAL '30 days'`,
        ),
      );
    // Public summary is AGGREGATE ONLY. We deliberately do NOT expose
    // individual notes — even truncated ones — because a humanitarian
    // family's free-text comments can leak case context (location,
    // medical condition, family composition). The ratings histogram
    // gives donors enough trend signal without exposing PII.
    const histogramRows = await db
      .select({
        rating: beneficiaryFeedbackTable.rating,
        count: sql<number>`cast(count(*) as int)`,
      })
      .from(beneficiaryFeedbackTable)
      .where(
        and(
          eq(beneficiaryFeedbackTable.organizationId, org.id),
          sql`${beneficiaryFeedbackTable.submittedAt} IS NOT NULL`,
        ),
      )
      .groupBy(beneficiaryFeedbackTable.rating);
    const histogram: Record<1 | 2 | 3 | 4 | 5, number> = {
      1: 0, 2: 0, 3: 0, 4: 0, 5: 0,
    };
    for (const r of histogramRows) {
      const k = Number(r.rating) as 1 | 2 | 3 | 4 | 5;
      if (k >= 1 && k <= 5) histogram[k] = Number(r.count);
    }
    res.json({
      orgSlug: org.slug,
      total: aggAll[0]?.count ?? 0,
      averageRating: round1(aggAll[0]?.avg ?? 0),
      last30Days: {
        count: agg30[0]?.count ?? 0,
        averageRating: round1(agg30[0]?.avg ?? 0),
      },
      histogram,
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to load feedback summary");
    res.status(500).json({ error: "Failed to load feedback summary" });
  }
});

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function redactName(name: string | null | undefined): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0]!.slice(0, 2) + "***";
  return parts[0]! + " " + (parts[parts.length - 1]?.[0] ?? "") + ".";
}

export default router;
