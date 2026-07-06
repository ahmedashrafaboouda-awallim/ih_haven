import { Router } from "express";
import { randomUUID } from "node:crypto";
import { db, organizationsTable, orgWorkspacesTable, orgWorkspaceMessagesTable, usersTable } from "@workspace/db";
import { and, eq, desc, asc } from "drizzle-orm";
import { z } from "zod/v4";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";

const router = Router();

const messageSendSchema = z.object({
  message: z.string().trim().min(1).max(5000),
  isAnnouncement: z.boolean().optional().default(false),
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

// GET /api/orgs/:slug/workspaces/:workspaceId/messages
router.get("/:slug/workspaces/:workspaceId/messages", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    if (req.user.role !== "super_admin" && !(await isOrgMember(org.id, req.user.id))) {
      res.status(403).json({ error: "Forbidden: Not a member of this organization" });
      return;
    }

    // Verify workspace belongs to this org
    const workspace = await db
      .select()
      .from(orgWorkspacesTable)
      .where(and(eq(orgWorkspacesTable.id, req.params.workspaceId), eq(orgWorkspacesTable.organizationId, org.id)))
      .limit(1);

    if (!workspace.length) {
      res.status(404).json({ error: "Workspace not found" });
      return;
    }

    const { organizationMembersTable } = await import("@workspace/db");

    // Fetch messages joined with user name and title
    const messages = await db
      .select({
        id: orgWorkspaceMessagesTable.id,
        workspaceId: orgWorkspaceMessagesTable.workspaceId,
        senderId: orgWorkspaceMessagesTable.senderId,
        message: orgWorkspaceMessagesTable.message,
        isAnnouncement: orgWorkspaceMessagesTable.isAnnouncement,
        createdAt: orgWorkspaceMessagesTable.createdAt,
        senderName: usersTable.name,
        senderTitle: organizationMembersTable.title,
        senderRole: organizationMembersTable.orgRole,
      })
      .from(orgWorkspaceMessagesTable)
      .innerJoin(usersTable, eq(orgWorkspaceMessagesTable.senderId, usersTable.id))
      .innerJoin(
        organizationMembersTable,
        and(
          eq(organizationMembersTable.userId, usersTable.id),
          eq(organizationMembersTable.organizationId, org.id)
        )
      )
      .where(eq(orgWorkspaceMessagesTable.workspaceId, req.params.workspaceId))
      .orderBy(asc(orgWorkspaceMessagesTable.createdAt));

    res.json({ messages });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch workspace messages");
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

// POST /api/orgs/:slug/workspaces/:workspaceId/messages
router.post("/:slug/workspaces/:workspaceId/messages", requireAuth, async (req: AuthedRequest, res) => {
  const parsed = messageSendSchema.safeParse(req.body);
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

    if (req.user.role !== "super_admin" && !(await isOrgMember(org.id, req.user.id))) {
      res.status(403).json({ error: "Forbidden: Not a member" });
      return;
    }

    // Verify workspace
    const workspace = await db
      .select()
      .from(orgWorkspacesTable)
      .where(and(eq(orgWorkspacesTable.id, req.params.workspaceId), eq(orgWorkspacesTable.organizationId, org.id)))
      .limit(1);

    if (!workspace.length) {
      res.status(404).json({ error: "Workspace not found" });
      return;
    }

    const { isAnnouncement, message } = parsed.data;

    // Check permissions for posting announcement ("تعميم")
    if (isAnnouncement) {
      const isAdmin = await isOrgAdmin(org.id, req.user.id);
      if (req.user.role !== "super_admin" && !isAdmin) {
        res.status(403).json({ error: "Only admins or directors can post broadcast announcements" });
        return;
      }
    }

    const id = randomUUID();
    await db.insert(orgWorkspaceMessagesTable).values({
      id,
      workspaceId: req.params.workspaceId,
      senderId: req.user.id,
      message,
      isAnnouncement,
    });

    const newMsg = await db
      .select()
      .from(orgWorkspaceMessagesTable)
      .where(eq(orgWorkspaceMessagesTable.id, id))
      .limit(1);

    res.status(201).json({ message: newMsg[0] });
  } catch (err) {
    req.log?.error({ err }, "Failed to send message");
    res.status(500).json({ error: "Failed to send message" });
  }
});

export default router;
