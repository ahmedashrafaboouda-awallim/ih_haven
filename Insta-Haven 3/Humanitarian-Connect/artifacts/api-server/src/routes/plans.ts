import { Router } from "express";
import { randomUUID } from "node:crypto";
import { db, organizationsTable, planFeaturesTable, orgWorkspacesTable, organizationMembersTable } from "@workspace/db";
import { and, eq, sql, desc, inArray } from "drizzle-orm";
import { z } from "zod/v4";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";

const router = Router();

const featureToggleSchema = z.object({
  tier: z.string().trim().min(2),
  featureKey: z.string().trim().min(2),
  featureNameAr: z.string().trim(),
  featureNameEn: z.string().trim(),
  isEnabled: z.boolean(),
  limitValue: z.number().optional(),
});

const forceTierSchema = z.object({
  subscriptionTier: z.string().trim().min(2),
});

async function requireSuperAdmin(req: AuthedRequest, res: any, next: any) {
  if (req.user.role !== "super_admin") {
    res.status(403).json({ error: "Only platform super admins can access this route" });
    return;
  }
  next();
}

async function loadOrgBySlug(slug: string) {
  const rows = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.slug, slug.toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}

// GET /api/orgs/:slug/features — check active features for an organization based on their tier
router.get("/orgs/:slug/features", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    const tier = org.subscriptionTier;
    
    // Find all custom feature overrides for this tier
    const features = await db
      .select()
      .from(planFeaturesTable)
      .where(eq(planFeaturesTable.tier, tier));

    // Construct a features status map
    const defaultFeatures: Record<string, { enabled: boolean; limit: number; nameAr: string; nameEn: string }> = {
      workspace_creation: {
        enabled: tier !== "initiator",
        limit: tier === "local_org" ? 3 : tier === "national_ngo" ? 10 : -1,
        nameAr: "إنشاء مساحات العمل",
        nameEn: "Workspace Creation",
      },
      employee_management: {
        enabled: true,
        limit: tier === "initiator" ? 3 : tier === "local_org" ? 10 : tier === "national_ngo" ? 50 : -1,
        nameAr: "إدارة الموظفين والفرق",
        nameEn: "Employee & Team Management",
      },
      goals_tracking: {
        enabled: tier !== "initiator",
        limit: -1,
        nameAr: "تتبع الأهداف والـ KPIs",
        nameEn: "Goal Tracking & KPIs",
      },
      ai_assistant: {
        enabled: ["national_ngo", "international", "sovereign"].includes(tier),
        limit: -1,
        nameAr: "مساعد الذكاء الاصطناعي أثير Ather-AI",
        nameEn: "Ather-AI Copilot",
      },
      custom_branding: {
        enabled: ["international", "sovereign"].includes(tier),
        limit: -1,
        nameAr: "تخصيص الهوية والشعار الخاص",
        nameEn: "Custom Branding & Logos",
      },
    };

    // Override with DB values if present
    for (const f of features) {
      if (defaultFeatures[f.featureKey]) {
        defaultFeatures[f.featureKey].enabled = f.isEnabled;
        defaultFeatures[f.featureKey].limit = f.limitValue;
        defaultFeatures[f.featureKey].nameAr = f.featureNameAr;
        defaultFeatures[f.featureKey].nameEn = f.featureNameEn;
      } else {
        defaultFeatures[f.featureKey] = {
          enabled: f.isEnabled,
          limit: f.limitValue,
          nameAr: f.featureNameAr,
          nameEn: f.featureNameEn,
        };
      }
    }

    res.json({
      tier,
      features: defaultFeatures,
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch organization features");
    res.status(500).json({ error: "Failed to fetch features" });
  }
});

// SUPER ADMIN ONLY ENDPOINTS BELOW

// GET /api/super/plans — list all subscription plans and their feature status
router.get("/super/plans", requireAuth, requireSuperAdmin, async (req: AuthedRequest, res) => {
  try {
    const dbFeatures = await db.select().from(planFeaturesTable);
    res.json({ planFeatures: dbFeatures });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch plans catalog");
    res.status(500).json({ error: "Failed to fetch plans catalog" });
  }
});

// POST /api/super/plans/features — create or toggle feature for a plan tier
router.post("/super/plans/features", requireAuth, requireSuperAdmin, async (req: AuthedRequest, res) => {
  const parsed = featureToggleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }

  const { tier, featureKey, featureNameAr, featureNameEn, isEnabled, limitValue } = parsed.data;

  try {
    // Check if feature already exists for this tier
    const existing = await db
      .select()
      .from(planFeaturesTable)
      .where(and(eq(planFeaturesTable.tier, tier), eq(planFeaturesTable.featureKey, featureKey)))
      .limit(1);

    if (existing.length) {
      await db
        .update(planFeaturesTable)
        .set({
          featureNameAr,
          featureNameEn,
          isEnabled,
          limitValue: limitValue ?? -1,
          updatedAt: new Date(),
        })
        .where(eq(planFeaturesTable.id, existing[0].id));
    } else {
      await db.insert(planFeaturesTable).values({
        id: randomUUID(),
        tier,
        featureKey,
        featureNameAr,
        featureNameEn,
        isEnabled,
        limitValue: limitValue ?? -1,
      });
    }

    res.json({ ok: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to toggle plan feature");
    res.status(500).json({ error: "Failed to update feature" });
  }
});

// GET /api/super/orgs — get all organizations with their subscription tier, verification status, and spaces/members count
router.get("/super/orgs", requireAuth, requireSuperAdmin, async (req: AuthedRequest, res) => {
  try {
    // Optional pagination. When no `limit` is supplied we preserve the prior
    // behaviour (return every org) so the existing super-admin console keeps
    // working; when it is supplied we page. `total` is always returned so the
    // client can adopt paging without a second round-trip. Bounds the former
    // unbounded `SELECT *` for the day the org table grows large.
    const hasLimit = req.query.limit !== undefined;
    const limit = hasLimit ? Math.min(Math.max(Number(req.query.limit) || 0, 1), 200) : null;
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const [totalRow] = await db
      .select({ count: sql<number>`count(*)` })
      .from(organizationsTable);
    const total = Number(totalRow?.count ?? 0);

    const orgs = limit != null
      ? await db.select().from(organizationsTable).orderBy(desc(organizationsTable.createdAt)).limit(limit).offset(offset)
      : await db.select().from(organizationsTable).orderBy(desc(organizationsTable.createdAt));

    // Collapse the former 2-queries-per-org (2N) fan-out into two grouped
    // aggregates over just the returned page's org ids, then join in memory —
    // O(1) round-trips instead of O(N). Identical output shape.
    const orgIds = orgs.map((o) => o.id);
    const workspaceCounts = new Map<string, number>();
    const memberCounts = new Map<string, number>();
    if (orgIds.length > 0) {
      const wsRows = await db
        .select({ orgId: orgWorkspacesTable.organizationId, count: sql<number>`count(*)` })
        .from(orgWorkspacesTable)
        .where(inArray(orgWorkspacesTable.organizationId, orgIds))
        .groupBy(orgWorkspacesTable.organizationId);
      for (const r of wsRows) workspaceCounts.set(r.orgId, Number(r.count));

      const memberRows = await db
        .select({ orgId: organizationMembersTable.organizationId, count: sql<number>`count(*)` })
        .from(organizationMembersTable)
        .where(and(inArray(organizationMembersTable.organizationId, orgIds), eq(organizationMembersTable.status, "active")))
        .groupBy(organizationMembersTable.organizationId);
      for (const r of memberRows) memberCounts.set(r.orgId, Number(r.count));
    }

    const enriched = orgs.map((org) => ({
      ...org,
      workspacesCount: workspaceCounts.get(org.id) ?? 0,
      membersCount: memberCounts.get(org.id) ?? 0,
    }));

    res.json({ organizations: enriched, total });
  } catch (err) {
    req.log?.error({ err }, "Failed to list platform organizations");
    res.status(500).json({ error: "Failed to list organizations" });
  }
});

// POST /api/super/orgs/:slug/tier — override/force change organization subscription tier
router.post("/super/orgs/:slug/tier", requireAuth, requireSuperAdmin, async (req: AuthedRequest, res) => {
  const parsed = forceTierSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }

  const { subscriptionTier } = parsed.data;

  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    await db
      .update(organizationsTable)
      .set({
        subscriptionTier,
        updatedAt: new Date(),
      })
      .where(eq(organizationsTable.id, org.id));

    // Record in tier history
    const { tierHistoryTable } = await import("@workspace/db");
    await db.insert(tierHistoryTable).values({
      id: randomUUID(),
      organizationId: org.id,
      fromTier: org.subscriptionTier,
      toTier: subscriptionTier,
      reason: "super_admin_manual_override",
      actorUserId: req.user.id,
    });

    res.json({ ok: true, tier: subscriptionTier });
  } catch (err) {
    req.log?.error({ err }, "Failed to override organization subscription tier");
    res.status(500).json({ error: "Failed to update subscription" });
  }
});

export default router;
