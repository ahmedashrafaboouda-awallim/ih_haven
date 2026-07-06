import { Router } from "express";
import { randomUUID } from "node:crypto";
import { db, organizationsTable, orgWorkspacesTable, planFeaturesTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";
import { z } from "zod/v4";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";

const router = Router();

// Zod schemas for validation
const workspaceCreateSchema = z.object({
  nameAr: z.string().trim().min(2).max(100),
  nameEn: z.string().trim().min(2).max(100),
  descriptionAr: z.string().trim().max(1000).optional(),
  descriptionEn: z.string().trim().max(1000).optional(),
  color: z.string().trim().max(20).optional(),
});

const workspaceUpdateSchema = z.object({
  nameAr: z.string().trim().min(2).max(100).optional(),
  nameEn: z.string().trim().min(2).max(100).optional(),
  descriptionAr: z.string().trim().max(1000).optional(),
  descriptionEn: z.string().trim().max(1000).optional(),
  color: z.string().trim().max(20).optional(),
  status: z.enum(["active", "archived"]).optional(),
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
    if (featureKey === "workspace_creation") {
      return tier !== "initiator"; // initiator has no workspaces
    }
    return true;
  }
  return features[0].isEnabled;
}

// GET /api/orgs/:slug/workspaces
router.get("/:slug/workspaces", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    if (req.user.role !== "super_admin" && !(await isOrgMember(org.id, req.user.id))) {
      res.status(403).json({ error: "Only members can access workspaces" });
      return;
    }

    const workspaces = await db
      .select()
      .from(orgWorkspacesTable)
      .where(eq(orgWorkspacesTable.organizationId, org.id))
      .orderBy(desc(orgWorkspacesTable.createdAt));

    res.json({ workspaces });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch workspaces");
    res.status(500).json({ error: "Failed to fetch workspaces" });
  }
});

// POST /api/orgs/:slug/workspaces
router.post("/:slug/workspaces", requireAuth, async (req: AuthedRequest, res) => {
  const parsed = workspaceCreateSchema.safeParse(req.body);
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
      res.status(403).json({ error: "Only organization admins can create workspaces" });
      return;
    }

    const canCreate = await checkFeatureEnabled(org.id, org.subscriptionTier, "workspace_creation");
    if (!canCreate) {
      res.status(403).json({
        error: "feature_locked",
        messageAr: "إنشاء مساحات العمل غير متوفر في خطتك الحالية. يرجى الترقية.",
        messageEn: "Workspace creation is locked in your current plan. Please upgrade.",
      });
      return;
    }

    const id = randomUUID();
    const data = parsed.data;

    await db.insert(orgWorkspacesTable).values({
      id,
      organizationId: org.id,
      nameAr: data.nameAr,
      nameEn: data.nameEn,
      descriptionAr: data.descriptionAr ?? "",
      descriptionEn: data.descriptionEn ?? "",
      color: data.color ?? "#0d9488",
      status: "active",
    });

    const newWorkspace = await db
      .select()
      .from(orgWorkspacesTable)
      .where(eq(orgWorkspacesTable.id, id))
      .limit(1);

    res.status(201).json({ workspace: newWorkspace[0] });
  } catch (err) {
    req.log?.error({ err }, "Failed to create workspace");
    res.status(500).json({ error: "Failed to create workspace" });
  }
});

// PATCH /api/orgs/:slug/workspaces/:id
router.patch("/:slug/workspaces/:id", requireAuth, async (req: AuthedRequest, res) => {
  const parsed = workspaceUpdateSchema.safeParse(req.body);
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
      res.status(403).json({ error: "Only organization admins can edit workspaces" });
      return;
    }

    const rows = await db
      .select()
      .from(orgWorkspacesTable)
      .where(and(eq(orgWorkspacesTable.id, req.params.id), eq(orgWorkspacesTable.organizationId, org.id)))
      .limit(1);

    if (!rows.length) {
      res.status(404).json({ error: "Workspace not found" });
      return;
    }

    const data = parsed.data;
    const updates: Record<string, any> = { updatedAt: new Date() };
    if (data.nameAr !== undefined) updates.nameAr = data.nameAr;
    if (data.nameEn !== undefined) updates.nameEn = data.nameEn;
    if (data.descriptionAr !== undefined) updates.descriptionAr = data.descriptionAr;
    if (data.descriptionEn !== undefined) updates.descriptionEn = data.descriptionEn;
    if (data.color !== undefined) updates.color = data.color;
    if (data.status !== undefined) updates.status = data.status;

    await db.update(orgWorkspacesTable).set(updates).where(eq(orgWorkspacesTable.id, req.params.id));

    const updated = await db
      .select()
      .from(orgWorkspacesTable)
      .where(eq(orgWorkspacesTable.id, req.params.id))
      .limit(1);

    res.json({ workspace: updated[0] });
  } catch (err) {
    req.log?.error({ err }, "Failed to update workspace");
    res.status(500).json({ error: "Failed to update workspace" });
  }
});

// DELETE /api/orgs/:slug/workspaces/:id
router.delete("/:slug/workspaces/:id", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    if (req.user.role !== "super_admin" && !(await isOrgAdmin(org.id, req.user.id))) {
      res.status(403).json({ error: "Only organization admins can delete workspaces" });
      return;
    }

    const rows = await db
      .select()
      .from(orgWorkspacesTable)
      .where(and(eq(orgWorkspacesTable.id, req.params.id), eq(orgWorkspacesTable.organizationId, org.id)))
      .limit(1);

    if (!rows.length) {
      res.status(404).json({ error: "Workspace not found" });
      return;
    }

    // Hard delete workspace
    await db.delete(orgWorkspacesTable).where(eq(orgWorkspacesTable.id, req.params.id));

    res.json({ ok: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to delete workspace");
    res.status(500).json({ error: "Failed to delete workspace" });
  }
});

export default router;
