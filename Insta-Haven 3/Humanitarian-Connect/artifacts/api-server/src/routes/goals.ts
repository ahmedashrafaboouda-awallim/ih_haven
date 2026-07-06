import { Router } from "express";
import { randomUUID } from "node:crypto";
import { db, organizationsTable, orgGoalsTable, usersTable, planFeaturesTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";
import { z } from "zod/v4";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";

const router = Router();

const goalCreateSchema = z.object({
  workspaceId: z.string().trim().max(36).nullable().optional(),
  assigneeId: z.string().trim().max(36),
  titleAr: z.string().trim().min(2).max(200),
  titleEn: z.string().trim().min(2).max(200),
  descriptionAr: z.string().trim().max(2000).optional(),
  descriptionEn: z.string().trim().max(2000).optional(),
  targetDate: z.string().optional().nullable(),
});

const goalUpdateSchema = z.object({
  workspaceId: z.string().trim().max(36).nullable().optional(),
  assigneeId: z.string().trim().max(36).optional(),
  titleAr: z.string().trim().min(2).max(200).optional(),
  titleEn: z.string().trim().min(2).max(200).optional(),
  descriptionAr: z.string().trim().max(2000).optional(),
  descriptionEn: z.string().trim().max(2000).optional(),
  status: z.enum(["pending", "in_progress", "completed", "failed"]).optional(),
  progress: z.number().min(0).max(100).optional(),
  targetDate: z.string().optional().nullable(),
});

async function loadOrgBySlug(slug: string) {
  const rows = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.slug, slug.toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}

async function isOrgMember(orgId: string, userId: string): Promise<boolean> {
  const { organizationMembersTable } = await import("@workspace/db");
  const rows = await db
    .select()
    .from(organizationMembersTable)
    .where(
      and(
        eq(organizationMembersTable.organizationId, orgId),
        eq(organizationMembersTable.userId, userId),
        eq(organizationMembersTable.status, "active"),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function isOrgAdmin(orgId: string, userId: string): Promise<boolean> {
  const { organizationMembersTable } = await import("@workspace/db");
  const rows = await db
    .select()
    .from(organizationMembersTable)
    .where(
      and(
        eq(organizationMembersTable.organizationId, orgId),
        eq(organizationMembersTable.userId, userId),
        eq(organizationMembersTable.status, "active"),
        eq(organizationMembersTable.orgRole, "org_admin"),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function checkFeatureEnabled(orgId: string, tier: string, featureKey: string): Promise<boolean> {
  if (tier === "sovereign" || tier === "international") return true;
  const features = await db
    .select()
    .from(planFeaturesTable)
    .where(and(eq(planFeaturesTable.tier, tier), eq(planFeaturesTable.featureKey, featureKey)))
    .limit(1);
  if (!features.length) {
    if (featureKey === "goals_tracking") {
      return tier !== "initiator"; // initiator has no goals
    }
    return true;
  }
  return features[0].isEnabled;
}

// GET /api/orgs/:slug/goals
router.get("/:slug/goals", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    if (req.user.role !== "super_admin" && !(await isOrgMember(org.id, req.user.id))) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const { organizationMembersTable } = await import("@workspace/db");
    
    // Retrieve goals along with assignee user name and membership title
    const goals = await db
      .select({
        id: orgGoalsTable.id,
        workspaceId: orgGoalsTable.workspaceId,
        assigneeId: orgGoalsTable.assigneeId,
        titleAr: orgGoalsTable.titleAr,
        titleEn: orgGoalsTable.titleEn,
        descriptionAr: orgGoalsTable.descriptionAr,
        descriptionEn: orgGoalsTable.descriptionEn,
        status: orgGoalsTable.status,
        progress: orgGoalsTable.progress,
        targetDate: orgGoalsTable.targetDate,
        createdAt: orgGoalsTable.createdAt,
        updatedAt: orgGoalsTable.updatedAt,
        assigneeName: usersTable.name,
        assigneeEmail: usersTable.email,
        assigneeTitle: organizationMembersTable.title,
      })
      .from(orgGoalsTable)
      .innerJoin(usersTable, eq(orgGoalsTable.assigneeId, usersTable.id))
      .innerJoin(
        organizationMembersTable,
        and(
          eq(organizationMembersTable.userId, usersTable.id),
          eq(organizationMembersTable.organizationId, org.id)
        )
      )
      .where(eq(orgGoalsTable.organizationId, org.id))
      .orderBy(desc(orgGoalsTable.createdAt));

    res.json({ goals });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch goals");
    res.status(500).json({ error: "Failed to fetch goals" });
  }
});

// POST /api/orgs/:slug/goals
router.post("/:slug/goals", requireAuth, async (req: AuthedRequest, res) => {
  const parsed = goalCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }

  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    if (req.user.role !== "super_admin" && !(await isOrgAdmin(org.id, req.user.id))) {
      res.status(403).json({ error: "Only admins can assign goals" });
      return;
    }

    const canTrack = await checkFeatureEnabled(org.id, org.subscriptionTier, "goals_tracking");
    if (!canTrack) {
      res.status(403).json({
        error: "feature_locked",
        messageAr: "تتبع الأهداف و KPIs غير متوفر في خطتك الحالية. يرجى الترقية.",
        messageEn: "Goal tracking and KPIs are locked in your current plan. Please upgrade.",
      });
      return;
    }

    const data = parsed.data;
    // The assignee must be an ACTIVE member of this org — otherwise a goal can
    // reference a cross-org or non-existent user (orphaned/leaky assignment).
    if (!(await isOrgMember(org.id, data.assigneeId))) {
      res.status(400).json({ error: "BadRequest", message: "Assignee must be an active member of this organization" });
      return;
    }
    const id = randomUUID();

    await db.insert(orgGoalsTable).values({
      id,
      organizationId: org.id,
      workspaceId: data.workspaceId || null,
      assigneeId: data.assigneeId,
      titleAr: data.titleAr,
      titleEn: data.titleEn,
      descriptionAr: data.descriptionAr ?? "",
      descriptionEn: data.descriptionEn ?? "",
      status: "pending",
      progress: 0,
      targetDate: data.targetDate ? new Date(data.targetDate) : null,
    });

    const newGoal = await db
      .select()
      .from(orgGoalsTable)
      .where(eq(orgGoalsTable.id, id))
      .limit(1);

    res.status(201).json({ goal: newGoal[0] });
  } catch (err) {
    req.log?.error({ err }, "Failed to create goal");
    res.status(500).json({ error: "Failed to create goal" });
  }
});

// PATCH /api/orgs/:slug/goals/:id
router.patch("/:slug/goals/:id", requireAuth, async (req: AuthedRequest, res) => {
  const parsed = goalUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }

  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    // Both assignee and org admins can update goals, but assignee can only update progress/status
    const isOwnerAdmin = await isOrgAdmin(org.id, req.user.id);
    const existingGoal = await db
      .select()
      .from(orgGoalsTable)
      .where(and(eq(orgGoalsTable.id, req.params.id), eq(orgGoalsTable.organizationId, org.id)))
      .limit(1);

    if (!existingGoal.length) {
      res.status(404).json({ error: "Goal not found" });
      return;
    }

    const goal = existingGoal[0];
    const isAssignee = goal.assigneeId === req.user.id;

    if (req.user.role !== "super_admin" && !isOwnerAdmin && !isAssignee) {
      res.status(403).json({ error: "Not authorized to update this goal" });
      return;
    }

    const data = parsed.data;
    const updates: Record<string, any> = { updatedAt: new Date() };

    // Assignee can only update status/progress
    if (isAssignee && !isOwnerAdmin && req.user.role !== "super_admin") {
      if (data.status !== undefined) updates.status = data.status;
      if (data.progress !== undefined) updates.progress = data.progress;
    } else {
      // Admin can update everything
      if (data.workspaceId !== undefined) updates.workspaceId = data.workspaceId;
      if (data.assigneeId !== undefined) {
        // A goal can only be assigned to an active member of this org — mirrors
        // the POST guard so a reassignment can't point at an outside user.
        if (data.assigneeId !== null && !(await isOrgMember(org.id, data.assigneeId))) {
          res.status(400).json({ error: "Assignee must be an active member of this organization" });
          return;
        }
        updates.assigneeId = data.assigneeId;
      }
      if (data.titleAr !== undefined) updates.titleAr = data.titleAr;
      if (data.titleEn !== undefined) updates.titleEn = data.titleEn;
      if (data.descriptionAr !== undefined) updates.descriptionAr = data.descriptionAr;
      if (data.descriptionEn !== undefined) updates.descriptionEn = data.descriptionEn;
      if (data.status !== undefined) updates.status = data.status;
      if (data.progress !== undefined) updates.progress = data.progress;
      if (data.targetDate !== undefined) updates.targetDate = data.targetDate ? new Date(data.targetDate) : null;
    }

    // Auto-update status if progress is changed
    if (updates.progress !== undefined) {
      if (updates.progress === 100) {
        updates.status = "completed";
      } else if (updates.progress > 0 && goal.status === "pending") {
        updates.status = "in_progress";
      }
    }

    await db.update(orgGoalsTable).set(updates).where(eq(orgGoalsTable.id, req.params.id));

    const updated = await db
      .select()
      .from(orgGoalsTable)
      .where(eq(orgGoalsTable.id, req.params.id))
      .limit(1);

    res.json({ goal: updated[0] });
  } catch (err) {
    req.log?.error({ err }, "Failed to update goal");
    res.status(500).json({ error: "Failed to update goal" });
  }
});

// DELETE /api/orgs/:slug/goals/:id
router.delete("/:slug/goals/:id", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    if (req.user.role !== "super_admin" && !(await isOrgAdmin(org.id, req.user.id))) {
      res.status(403).json({ error: "Only admins can delete goals" });
      return;
    }

    const rows = await db
      .select()
      .from(orgGoalsTable)
      .where(and(eq(orgGoalsTable.id, req.params.id), eq(orgGoalsTable.organizationId, org.id)))
      .limit(1);

    if (!rows.length) {
      res.status(404).json({ error: "Goal not found" });
      return;
    }

    await db.delete(orgGoalsTable).where(eq(orgGoalsTable.id, req.params.id));

    res.json({ ok: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to delete goal");
    res.status(500).json({ error: "Failed to delete goal" });
  }
});

export default router;
