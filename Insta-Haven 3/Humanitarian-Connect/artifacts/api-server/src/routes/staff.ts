import { Router } from "express";
import { randomUUID } from "node:crypto";
import { db, organizationsTable, organizationMembersTable, orgStaffPermissionsTable, usersTable, ORG_MEMBER_ROLES } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";

const router = Router();

const updateStaffSchema = z.object({
  title: z.string().trim().nullable(),
  // Validate against the canonical org-member role set (same enum org-management
  // uses for PATCH /members/:userId) so an arbitrary/unknown orgRole can never be
  // persisted. Unknown values -> 400 below.
  orgRole: z.enum(ORG_MEMBER_ROLES),
  rolePreset: z.string().trim(),
  permissions: z.record(z.string(), z.boolean()),
});

async function loadOrgBySlug(slug: string) {
  const rows = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.slug, slug.toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}

async function isOrgAdmin(orgId: string, userId: string): Promise<boolean> {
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

// GET /api/orgs/:slug/staff/permissions
router.get("/:slug/staff/permissions", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    if (req.user.role !== "super_admin" && !(await isOrgAdmin(org.id, req.user.id))) {
      res.status(403).json({ error: "Forbidden: Only administrators can view permissions matrix" });
      return;
    }

    const members = await db
      .select({
        id: organizationMembersTable.id,
        userId: organizationMembersTable.userId,
        orgRole: organizationMembersTable.orgRole,
        status: organizationMembersTable.status,
        title: organizationMembersTable.title,
        name: usersTable.name,
        email: usersTable.email,
        rolePreset: orgStaffPermissionsTable.rolePreset,
        permissions: orgStaffPermissionsTable.permissions,
      })
      .from(organizationMembersTable)
      .innerJoin(usersTable, eq(organizationMembersTable.userId, usersTable.id))
      .leftJoin(
        orgStaffPermissionsTable,
        and(
          eq(orgStaffPermissionsTable.organizationId, org.id),
          eq(orgStaffPermissionsTable.userId, usersTable.id)
        )
      )
      .where(eq(organizationMembersTable.organizationId, org.id));

    res.json({ members });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch staff permissions");
    res.status(500).json({ error: "Failed to fetch staff details" });
  }
});

// PUT /api/orgs/:slug/staff/permissions/:userId
router.put("/:slug/staff/permissions/:userId", requireAuth, async (req: AuthedRequest, res) => {
  const parsed = updateStaffSchema.safeParse(req.body);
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
      res.status(403).json({ error: "Forbidden: Only administrators can update permissions" });
      return;
    }

    const targetUserId = req.params.userId;
    const { title, orgRole, rolePreset, permissions } = parsed.data;

    // Verify membership exists (and fetch the target's platform role so we can
    // protect super_admins). Mirrors org-management's PATCH /members/:userId.
    const memberRows = await db
      .select({
        member: organizationMembersTable,
        userRole: usersTable.role,
      })
      .from(organizationMembersTable)
      .innerJoin(usersTable, eq(organizationMembersTable.userId, usersTable.id))
      .where(and(eq(organizationMembersTable.organizationId, org.id), eq(organizationMembersTable.userId, targetUserId)))
      .limit(1);

    if (!memberRows.length) {
      res.status(404).json({ error: "Staff membership not found" });
      return;
    }
    const { member, userRole } = memberRows[0];

    // Cannot change a super_admin's role/permissions unless the actor is a
    // super_admin (mirrors org-management's PATCH guard).
    if (userRole === "super_admin" && req.user.role !== "super_admin") {
      res.status(403).json({ error: "Cannot modify a super admin's role" });
      return;
    }

    // Last-admin guard — atomic: lock all active org_admin rows for this org,
    // re-check count, then update inside the same transaction so concurrent
    // demote requests serialize and cannot both bypass the guard. Mirrors
    // org-management's PATCH /members/:userId.
    const isDemotingAdmin =
      member.orgRole === "org_admin" &&
      orgRole !== "org_admin" &&
      member.status === "active";

    let lastAdminBlocked = false;
    await db.transaction(async (tx) => {
      if (isDemotingAdmin) {
        const locked = await tx.execute(sql`
          SELECT id FROM organization_members
          WHERE organization_id = ${org.id}
            AND status = 'active'
            AND org_role = 'org_admin'
          FOR UPDATE
        `);
        if ((locked.rows?.length ?? 0) <= 1) {
          lastAdminBlocked = true;
          return;
        }
      }
      // Update membership role and title
      await tx
        .update(organizationMembersTable)
        .set({
          title,
          orgRole,
          updatedAt: new Date(),
        })
        .where(eq(organizationMembersTable.id, member.id));
    });

    if (lastAdminBlocked) {
      res.status(400).json({ error: "cannot demote last admin" });
      return;
    }

    // Update or insert staff permissions record
    const existingPerm = await db
      .select()
      .from(orgStaffPermissionsTable)
      .where(and(eq(orgStaffPermissionsTable.organizationId, org.id), eq(orgStaffPermissionsTable.userId, targetUserId)))
      .limit(1);

    const stringifiedPerms = JSON.stringify(permissions);

    if (existingPerm.length) {
      await db
        .update(orgStaffPermissionsTable)
        .set({
          rolePreset,
          permissions: stringifiedPerms,
          updatedAt: new Date(),
        })
        .where(eq(orgStaffPermissionsTable.id, existingPerm[0].id));
    } else {
      await db.insert(orgStaffPermissionsTable).values({
        id: randomUUID(),
        organizationId: org.id,
        userId: targetUserId,
        rolePreset,
        permissions: stringifiedPerms,
      });
    }

    res.json({ message: "Staff permissions successfully updated" });
  } catch (err) {
    req.log?.error({ err }, "Failed to update staff permissions");
    res.status(500).json({ error: "Failed to update staff permissions" });
  }
});

export default router;
