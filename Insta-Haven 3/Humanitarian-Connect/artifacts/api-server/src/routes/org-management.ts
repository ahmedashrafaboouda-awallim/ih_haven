import { Router } from "express";
import rateLimit from "express-rate-limit";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import {
  db,
  organizationsTable,
  organizationMembersTable,
  orgInvitationsTable,
  usersTable,
  ORG_MEMBER_ROLES,
  activityLogsTable,
  orgIntakeSubmissionsTable,
  orgApiKeysTable,
  orgWebhooksTable,
  orgWebhookLogsTable,
  orgSsoSettingsTable,
} from "@workspace/db";
import { and, desc, eq, sql, or, inArray } from "drizzle-orm";
import { z } from "zod/v4";
import { isSafeUrlOrPath, URL_SAFETY_MESSAGE } from "../lib/url-safety.js";
import { isStaticallyAllowedWebhookUrl } from "../lib/ssrf-guard.js";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";

const isTest = process.env.NODE_ENV === "test" || process.env.DISABLE_RATE_LIMIT === "true";
const readLimiter = rateLimit({ windowMs: 60_000, max: isTest ? 999999 : 300 });
const writeLimiter = rateLimit({ windowMs: 60_000, max: isTest ? 999999 : 30 });

const INVITE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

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
    .select({ id: organizationMembersTable.id })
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

async function ensureCanManage(req: AuthedRequest, orgId: string): Promise<boolean> {
  // A read-only API key must never pass an org-management write gate, even though
  // its shared system-user membership still carries orgRole 'org_admin'.
  if (req.apiKeyScope === "read_only") return false;
  if (req.user.role === "super_admin") return true;
  return isOrgAdmin(orgId, req.user.id);
}

async function countActiveOrgAdmins(orgId: string): Promise<number> {
  const rows = await db
    .select({ id: organizationMembersTable.id })
    .from(organizationMembersTable)
    .where(
      and(
        eq(organizationMembersTable.organizationId, orgId),
        eq(organizationMembersTable.status, "active"),
        eq(organizationMembersTable.orgRole, "org_admin"),
      ),
    );
  return rows.length;
}

const inviteSchema = z.object({
  email: z.string().trim().email().max(255),
  orgRole: z.enum(ORG_MEMBER_ROLES),
  note: z.string().trim().max(2000).optional(),
});

const updateMemberSchema = z.object({
  orgRole: z.enum(ORG_MEMBER_ROLES),
});

const arrayOrString = z
  .union([z.array(z.string().trim().max(200)).max(100), z.string().trim().max(2000)])
  .optional()
  .nullable();

const updateOrgSchema = z.object({
  nameAr: z.string().trim().min(1).max(200).optional(),
  nameEn: z.string().trim().min(1).max(200).optional(),
  descriptionAr: z.string().trim().max(5000).optional(),
  descriptionEn: z.string().trim().max(5000).optional(),
  logoUrl: z.string().trim().url().max(500).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().nullable(),
  coverUrl: z.string().trim().url().max(500).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().nullable(),
  websiteUrl: z.string().trim().url().max(500).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().nullable(),
  donationUrl: z.string().trim().url().max(500).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().nullable(),
  contactEmail: z.string().trim().email().max(255).optional().nullable(),
  contactPhone: z.string().trim().max(40).optional().nullable(),
  servicesOffered: arrayOrString,
  coverageAreas: arrayOrString,
  socialLinks: z
    .union([
      z.record(z.string(), z.string().trim().max(500).nullable().optional()),
      z.string().trim().max(2000),
    ])
    .optional()
    .nullable(),
});

function serializeMaybeArray(v: unknown): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (Array.isArray(v)) return JSON.stringify(v);
  if (typeof v === "object") return JSON.stringify(v);
  if (typeof v === "string") return v;
  return null;
}

function buildInviteUrl(req: AuthedRequest, token: string): string {
  const proto = (req.headers["x-forwarded-proto"] as string)?.split(",")[0]?.trim() || req.protocol;
  const host = (req.headers["x-forwarded-host"] as string) || req.get("host") || "";
  return `${proto}://${host}/invite/${token}`;
}

// Activity-log descriptions embed PII (co-member email addresses, e.g.
// "User a@b.com logged in", and login IPs / userIds in metadata). Even though
// the activity endpoint is admin-only, descriptions are free-text written by
// many call-sites, so we defensively redact email addresses and IP literals
// before returning them rather than trusting every writer to keep them clean.
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// IPv4 (incl. optional :port) and the common bracketed/bare IPv6 forms.
const IPV4_RE = /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(?::\d{1,5})?\b/g;
// IPv6: 2–7 colon-separated hextet groups. The earlier pattern over-matched
// plain time-of-day strings ("10:30:45", "09:00:00 to 17:00:00") because those
// are also colon-separated decimal groups. A genuine IPv6 literal must contain
// EITHER a "::" zero-compression run OR at least one hex letter (a–f/A–F) in
// some group — neither of which can appear in a time string — so we only redact
// matches that satisfy that constraint.
const IPV6_RE = /\[?(?:[A-Fa-f0-9]{0,4}:){2,7}[A-Fa-f0-9]{0,4}\]?/g;
const IPV6_HAS_HEX_OR_DBLCOLON = /::|[A-Fa-f]/;

function sanitizeActivityDescription(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(EMAIL_RE, "[email redacted]")
    .replace(IPV6_RE, (m) =>
      m.includes(":") && IPV6_HAS_HEX_OR_DBLCOLON.test(m) ? "[ip redacted]" : m,
    )
    .replace(IPV4_RE, "[ip redacted]");
}

// Safe projection of an activity row for the org audit stream: id/action/
// actorName/createdAt + a sanitized description. metadata is dropped entirely
// (it carries ip/userId), and actorId/caseId (internal identifiers) are not
// exposed.
function projectActivityRow(log: typeof activityLogsTable.$inferSelect) {
  return {
    id: log.id,
    action: log.action,
    actorName: log.actorName ?? null,
    createdAt: log.createdAt,
    description: sanitizeActivityDescription(log.description),
  };
}

const router = Router();

// PATCH /api/orgs/:slug — edit org metadata
router.patch("/:slug", writeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const parsed = updateOrgSchema.safeParse(req.body);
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
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can edit this organization" });
      return;
    }
    const data = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    const passthrough = [
      "nameAr",
      "nameEn",
      "descriptionAr",
      "descriptionEn",
      "logoUrl",
      "coverUrl",
      "websiteUrl",
      "donationUrl",
      "contactEmail",
      "contactPhone",
    ] as const;
    for (const key of passthrough) {
      if ((data as Record<string, unknown>)[key] !== undefined) {
        updates[key] = (data as Record<string, unknown>)[key];
      }
    }
    if (data.servicesOffered !== undefined) {
      updates.servicesOffered = serializeMaybeArray(data.servicesOffered);
    }
    if (data.coverageAreas !== undefined) {
      updates.coverageAreas = serializeMaybeArray(data.coverageAreas);
    }
    if (data.socialLinks !== undefined) {
      updates.socialLinks = serializeMaybeArray(data.socialLinks);
    }

    await db.update(organizationsTable).set(updates).where(eq(organizationsTable.id, org.id));
    const updated = await db
      .select()
      .from(organizationsTable)
      .where(eq(organizationsTable.id, org.id))
      .limit(1);
    res.json({ organization: updated[0] });
  } catch (err) {
    req.log?.error({ err }, "Failed to update organization");
    res.status(500).json({ error: "Failed to update organization" });
  }
});

// POST /api/orgs/:slug/invitations — create invitation
router.post(
  "/:slug/invitations",
  writeLimiter,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const parsed = inviteSchema.safeParse(req.body);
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
      if (!(await ensureCanManage(req, org.id))) {
        res.status(403).json({ error: "Only org admins can invite" });
        return;
      }
      const email = parsed.data.email.toLowerCase();

      // Reject if user with this email is already an active member
      const existing = await db
        .select({ memberId: organizationMembersTable.id })
        .from(organizationMembersTable)
        .innerJoin(usersTable, eq(organizationMembersTable.userId, usersTable.id))
        .where(
          and(
            eq(organizationMembersTable.organizationId, org.id),
            eq(organizationMembersTable.status, "active"),
            eq(usersTable.email, email),
          ),
        )
        .limit(1);
      if (existing.length) {
        res.status(409).json({ error: "User is already a member of this organization" });
        return;
      }

      const id = randomUUID();
      const token = randomBytes(32).toString("hex");
      const now = new Date();
      const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);

      await db.insert(orgInvitationsTable).values({
        id,
        organizationId: org.id,
        email,
        orgRole: parsed.data.orgRole,
        token,
        invitedById: req.user.id,
        invitedByName: req.user.name ?? null,
        note: parsed.data.note ?? null,
        status: "pending",
        invitedAt: now,
        expiresAt,
      });

      const inviteUrl = buildInviteUrl(req, token);
      res.status(201).json({
        id,
        email,
        orgRole: parsed.data.orgRole,
        token,
        expiresAt,
        inviteUrl,
      });
    } catch (err) {
      req.log?.error({ err }, "Failed to create invitation");
      res.status(500).json({ error: "Failed to create invitation" });
    }
  },
);

// GET /api/orgs/:slug/invitations
router.get(
  "/:slug/invitations",
  readLimiter,
  requireAuth,
  async (req: AuthedRequest, res) => {
    try {
      const org = await loadOrgBySlug(req.params.slug);
      if (!org) {
        res.status(404).json({ error: "Organization not found" });
        return;
      }
      if (!(await ensureCanManage(req, org.id))) {
        res.status(403).json({ error: "Only org admins can view invitations" });
        return;
      }
      const statusParam = typeof req.query.status === "string" ? req.query.status : null;
      const conditions = [eq(orgInvitationsTable.organizationId, org.id)];
      if (statusParam) conditions.push(eq(orgInvitationsTable.status, statusParam));

      const rows = await db
        .select()
        .from(orgInvitationsTable)
        .where(and(...conditions))
        .orderBy(desc(orgInvitationsTable.invitedAt));
      res.json({ invitations: rows });
    } catch (err) {
      req.log?.error({ err }, "Failed to list invitations");
      res.status(500).json({ error: "Failed to list invitations" });
    }
  },
);

// DELETE /api/orgs/:slug/invitations/:id — revoke
router.delete(
  "/:slug/invitations/:id",
  writeLimiter,
  requireAuth,
  async (req: AuthedRequest, res) => {
    try {
      const org = await loadOrgBySlug(req.params.slug);
      if (!org) {
        res.status(404).json({ error: "Organization not found" });
        return;
      }
      if (!(await ensureCanManage(req, org.id))) {
        res.status(403).json({ error: "Only org admins can revoke invitations" });
        return;
      }
      const rows = await db
        .select()
        .from(orgInvitationsTable)
        .where(eq(orgInvitationsTable.id, req.params.id))
        .limit(1);
      if (!rows.length) {
        res.status(404).json({ error: "Invitation not found" });
        return;
      }
      const invite = rows[0];
      if (invite.organizationId !== org.id) {
        res.status(403).json({ error: "Invitation does not belong to this organization" });
        return;
      }
      await db
        .update(orgInvitationsTable)
        .set({
          status: "revoked",
          revokedAt: new Date(),
          revokedById: req.user.id,
        })
        .where(eq(orgInvitationsTable.id, invite.id));
      res.json({ ok: true });
    } catch (err) {
      req.log?.error({ err }, "Failed to revoke invitation");
      res.status(500).json({ error: "Failed to revoke invitation" });
    }
  },
);

// PATCH /api/orgs/:slug/members/:userId — change role
router.patch(
  "/:slug/members/:userId",
  writeLimiter,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const parsed = updateMemberSchema.safeParse(req.body);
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
      if (!(await ensureCanManage(req, org.id))) {
        res.status(403).json({ error: "Only org admins can change roles" });
        return;
      }
      const memberRows = await db
        .select({
          member: organizationMembersTable,
          userRole: usersTable.role,
        })
        .from(organizationMembersTable)
        .innerJoin(usersTable, eq(organizationMembersTable.userId, usersTable.id))
        .where(
          and(
            eq(organizationMembersTable.organizationId, org.id),
            eq(organizationMembersTable.userId, req.params.userId),
          ),
        )
        .limit(1);
      if (!memberRows.length) {
        res.status(404).json({ error: "Member not found" });
        return;
      }
      const { member, userRole } = memberRows[0];

      // Cannot change a super_admin's role unless actor is super_admin
      if (userRole === "super_admin" && req.user.role !== "super_admin") {
        res.status(403).json({ error: "Cannot modify a super admin's role" });
        return;
      }

      // Last-admin guard — atomic: lock all active org_admin rows for this org,
      // re-check count, then update inside the same transaction so concurrent
      // demote/remove requests serialize and cannot both bypass the guard.
      const isDemotingAdmin =
        member.orgRole === "org_admin" &&
        parsed.data.orgRole !== "org_admin" &&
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
        await tx
          .update(organizationMembersTable)
          .set({ orgRole: parsed.data.orgRole, updatedAt: new Date() })
          .where(eq(organizationMembersTable.id, member.id));
      });

      if (lastAdminBlocked) {
        res.status(400).json({ error: "cannot demote last admin" });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      req.log?.error({ err }, "Failed to update member role");
      res.status(500).json({ error: "Failed to update member role" });
    }
  },
);

// DELETE /api/orgs/:slug/members/:userId — soft remove
router.delete(
  "/:slug/members/:userId",
  writeLimiter,
  requireAuth,
  async (req: AuthedRequest, res) => {
    try {
      const org = await loadOrgBySlug(req.params.slug);
      if (!org) {
        res.status(404).json({ error: "Organization not found" });
        return;
      }
      if (!(await ensureCanManage(req, org.id))) {
        res.status(403).json({ error: "Only org admins can remove members" });
        return;
      }
      const memberRows = await db
        .select()
        .from(organizationMembersTable)
        .where(
          and(
            eq(organizationMembersTable.organizationId, org.id),
            eq(organizationMembersTable.userId, req.params.userId),
          ),
        )
        .limit(1);
      if (!memberRows.length) {
        res.status(404).json({ error: "Member not found" });
        return;
      }
      const member = memberRows[0];

      const isRemovingAdmin = member.orgRole === "org_admin" && member.status === "active";
      let lastAdminBlocked = false;
      await db.transaction(async (tx) => {
        if (isRemovingAdmin) {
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
        await tx
          .update(organizationMembersTable)
          .set({ status: "removed", updatedAt: new Date() })
          .where(eq(organizationMembersTable.id, member.id));
      });

      if (lastAdminBlocked) {
        res.status(400).json({ error: "cannot demote last admin" });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      req.log?.error({ err }, "Failed to remove member");
      res.status(500).json({ error: "Failed to remove member" });
    }
  },
);

const acceptSchema = z.object({ token: z.string().trim().min(10).max(128) });

async function acceptInvitationHandler(req: AuthedRequest, res: import("express").Response) {
  const parsed = acceptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  try {
    const rows = await db
      .select()
      .from(orgInvitationsTable)
      .where(eq(orgInvitationsTable.token, parsed.data.token))
      .limit(1);
    if (!rows.length) {
      res.status(404).json({ error: "Invitation not found" });
      return;
    }
    const invite = rows[0];
    if (invite.status === "accepted") {
      res.status(409).json({ error: "Invitation already accepted", code: "already_accepted" });
      return;
    }
    if (invite.status === "revoked") {
      res.status(410).json({ error: "Invitation has been revoked", code: "revoked" });
      return;
    }
    if (invite.status === "expired" || invite.expiresAt.getTime() < Date.now()) {
      if (invite.status !== "expired") {
        await db
          .update(orgInvitationsTable)
          .set({ status: "expired" })
          .where(eq(orgInvitationsTable.id, invite.id));
      }
      res.status(410).json({ error: "Invitation has expired", code: "expired" });
      return;
    }

    // Optional email match check — only warn, but still allow
    if (
      req.user.email &&
      invite.email.toLowerCase() !== req.user.email.toLowerCase() &&
      req.user.role !== "super_admin"
    ) {
      res.status(403).json({
        error: "This invitation was issued to a different email address",
        code: "wrong_account",
      });
      return;
    }

    const orgRows = await db
      .select()
      .from(organizationsTable)
      .where(eq(organizationsTable.id, invite.organizationId))
      .limit(1);
    if (!orgRows.length) {
      res.status(404).json({ error: "Organization no longer exists" });
      return;
    }
    const org = orgRows[0];

    const existing = await db
      .select()
      .from(organizationMembersTable)
      .where(
        and(
          eq(organizationMembersTable.organizationId, org.id),
          eq(organizationMembersTable.userId, req.user.id),
        ),
      )
      .limit(1);

    const now = new Date();
    // Member upsert + invitation status update run inside a single transaction
    // so they commit or roll back together. The invitation status update is a
    // compare-and-set guarded on status='pending': if zero rows are claimed,
    // another request already accepted/changed this invitation, so we roll back
    // and bail to the existing 409. This serializes concurrent accepts (only
    // one wins) and keeps the invitation from staying replayable if the member
    // upsert succeeds but the status update would otherwise be lost.
    let inviteClaimed = false;
    await db.transaction(async (tx) => {
      const claimed = await tx
        .update(orgInvitationsTable)
        .set({
          status: "accepted",
          acceptedAt: now,
          acceptedByUserId: req.user.id,
        })
        .where(
          and(
            eq(orgInvitationsTable.id, invite.id),
            eq(orgInvitationsTable.status, "pending"),
          ),
        )
        .returning({ id: orgInvitationsTable.id });
      if (claimed.length === 0) {
        return;
      }
      inviteClaimed = true;

      if (existing.length) {
        await tx
          .update(organizationMembersTable)
          .set({
            status: "active",
            orgRole: invite.orgRole,
            updatedAt: now,
          })
          .where(eq(organizationMembersTable.id, existing[0].id));
      } else {
        await tx.insert(organizationMembersTable).values({
          id: randomUUID(),
          organizationId: org.id,
          userId: req.user.id,
          orgRole: invite.orgRole,
          status: "active",
          invitedById: invite.invitedById ?? null,
          joinedAt: now,
          updatedAt: now,
        });
      }
    });

    if (!inviteClaimed) {
      res.status(409).json({ error: "Invitation already accepted", code: "already_accepted" });
      return;
    }

    res.json({ ok: true, slug: org.slug, orgRole: invite.orgRole });
  } catch (err) {
    req.log?.error({ err }, "Failed to accept invitation");
    res.status(500).json({ error: "Failed to accept invitation" });
  }
}

async function previewInvitationHandler(req: AuthedRequest, res: import("express").Response) {
  try {
    const token = String(req.params.token || "").trim();
    if (!token) {
      res.status(400).json({ error: "Token required" });
      return;
    }
    const rows = await db
      .select()
      .from(orgInvitationsTable)
      .where(eq(orgInvitationsTable.token, token))
      .limit(1);
    if (!rows.length) {
      res.status(404).json({ error: "Invitation not found", code: "not_found" });
      return;
    }
    const invite = rows[0];
    let computedStatus = invite.status;
    if (invite.status === "pending" && invite.expiresAt.getTime() < Date.now()) {
      computedStatus = "expired";
    }
    const orgRows = await db
      .select({
        id: organizationsTable.id,
        slug: organizationsTable.slug,
        nameAr: organizationsTable.nameAr,
        nameEn: organizationsTable.nameEn,
        logoUrl: organizationsTable.logoUrl,
      })
      .from(organizationsTable)
      .where(eq(organizationsTable.id, invite.organizationId))
      .limit(1);
    const org = orgRows[0] ?? null;
    res.json({
      invitation: {
        id: invite.id,
        email: invite.email,
        orgRole: invite.orgRole,
        status: computedStatus,
        invitedAt: invite.invitedAt,
        expiresAt: invite.expiresAt,
        invitedByName: invite.invitedByName,
        note: invite.note,
      },
      organization: org,
      currentUserEmail: req.user.email,
      emailMatches: !!(req.user.email && invite.email.toLowerCase() === req.user.email.toLowerCase()),
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to preview invitation");
    res.status(500).json({ error: "Failed to preview invitation" });
  }
}

// Compatibility routes under /api/orgs/_/invitations/...
router.post(
  "/_/invitations/accept",
  writeLimiter,
  requireAuth,
  (req, res) => acceptInvitationHandler(req as AuthedRequest, res),
);
router.get(
  "/_/invitations/by-token/:token",
  readLimiter,
  requireAuth,
  (req, res) => previewInvitationHandler(req as AuthedRequest, res),
);

// Standalone router mounted by main agent at /api/invitations
const invitationsAcceptRouter = Router();
invitationsAcceptRouter.post(
  "/accept",
  writeLimiter,
  requireAuth,
  (req, res) => acceptInvitationHandler(req as AuthedRequest, res),
);
invitationsAcceptRouter.get(
  "/by-token/:token",
  readLimiter,
  requireAuth,
  (req, res) => previewInvitationHandler(req as AuthedRequest, res),
);

// GET /api/orgs/:slug/activity — org activity audit stream
router.get(
  "/:slug/activity",
  readLimiter,
  requireAuth,
  async (req: AuthedRequest, res) => {
    try {
      const org = await loadOrgBySlug(req.params.slug);
      if (!org) {
        res.status(404).json({ error: "Organization not found" });
        return;
      }

      // Restrict to org_admin / super_admin: the activity stream surfaces other
      // members' login activity (email + IP embedded in description/metadata),
      // so plain members (default role 'viewer') must not see it. ensureCanManage
      // also rejects read-only API keys.
      if (!(await ensureCanManage(req, org.id))) {
        res.status(403).json({ error: "Only org admins can view activity" });
        return;
      }

      // Sub-query: all active member userIds for this org
      const memberRows = await db
        .select({ userId: organizationMembersTable.userId })
        .from(organizationMembersTable)
        .where(
          and(
            eq(organizationMembersTable.organizationId, org.id),
            eq(organizationMembersTable.status, "active"),
          ),
        );
      const memberUserIds = memberRows.map((r) => r.userId);

      // Sub-query: all caseIds that came through this org's intake
      const intakeRows = await db
        .select({ caseId: orgIntakeSubmissionsTable.caseId })
        .from(orgIntakeSubmissionsTable)
        .where(eq(orgIntakeSubmissionsTable.organizationId, org.id));
      const intakeCaseIds = intakeRows.map((r) => r.caseId);

      // Build OR conditions for the activity log query
      const conditions = [];
      if (memberUserIds.length > 0) {
        conditions.push(inArray(activityLogsTable.actorId, memberUserIds));
      }
      if (intakeCaseIds.length > 0) {
        conditions.push(inArray(activityLogsTable.caseId, intakeCaseIds));
      }

      // If the org has no members and no intake cases yet, return empty
      if (conditions.length === 0) {
        res.json({ activities: [] });
        return;
      }

      const logs = await db
        .select()
        .from(activityLogsTable)
        .where(or(...conditions))
        .orderBy(desc(activityLogsTable.createdAt))
        .limit(50);

      // Project through a safe allowlist + sanitize before responding so we
      // never leak raw co-member emails / login IPs / userIds. metadata dropped.
      res.json({ activities: logs.map(projectActivityRow) });
    } catch (err) {
      req.log?.error({ err }, "Failed to load org activity");
      res.status(500).json({ error: "Failed to load organization activity" });
    }
  },
);

// 'admin' = full org_admin RBAC (legacy default); 'read_only' = read-scoped key
// whose synthesized auth user can only perform *:read operations.
const apiKeyScopeSchema = z.enum(["admin", "read_only"]);

const apiKeyCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  whitelistedDomains: z.array(z.string().trim().max(200)).max(50).optional().default([]),
  scope: apiKeyScopeSchema.optional().default("admin"),
});

const apiKeyUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  isActive: z.boolean().optional(),
  whitelistedDomains: z.array(z.string().trim().max(200)).max(50).optional(),
  scope: apiKeyScopeSchema.optional(),
});

// GET /api/orgs/:slug/api-keys — list keys
router.get("/:slug/api-keys", readLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can view API keys" });
      return;
    }

    const keys = await db
      .select({
        id: orgApiKeysTable.id,
        name: orgApiKeysTable.name,
        keyPreview: orgApiKeysTable.keyPreview,
        scope: orgApiKeysTable.scope,
        whitelistedDomains: orgApiKeysTable.whitelistedDomains,
        isActive: orgApiKeysTable.isActive,
        expiresAt: orgApiKeysTable.expiresAt,
        createdAt: orgApiKeysTable.createdAt,
        lastUsedAt: orgApiKeysTable.lastUsedAt,
      })
      .from(orgApiKeysTable)
      .where(eq(orgApiKeysTable.organizationId, org.id))
      .orderBy(desc(orgApiKeysTable.createdAt));

    res.json({ keys });
  } catch (err) {
    req.log?.error({ err }, "Failed to list API keys");
    res.status(500).json({ error: "Failed to list API keys" });
  }
});

// POST /api/orgs/:slug/api-keys — generate key
router.post("/:slug/api-keys", writeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const parsed = apiKeyCreateSchema.safeParse(req.body);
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
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can generate API keys" });
      return;
    }

    const rawKey = `rc_live_${randomBytes(24).toString("hex")}`;
    const tokenHash = createHash("sha256").update(rawKey).digest("hex");
    const keyPreview = `rc_live_...${rawKey.slice(-6)}`;
    const id = randomUUID();

    const newKey = {
      id,
      organizationId: org.id,
      name: parsed.data.name,
      tokenHash,
      keyPreview,
      scope: parsed.data.scope,
      whitelistedDomains: parsed.data.whitelistedDomains,
      isActive: true,
      expiresAt: null,
      createdAt: new Date(),
    };

    await db.insert(orgApiKeysTable).values(newKey);

    // Auto-provision virtual system user to guarantee zero-JOIN integrity
    const sysHash = createHash("md5").update(org.id).digest("hex");
    const systemUserId = `${sysHash.slice(0, 8)}-${sysHash.slice(8, 12)}-${sysHash.slice(12, 16)}-${sysHash.slice(16, 20)}-${sysHash.slice(20)}`;
    const systemEmail = `system-org-${org.id.slice(0, 8)}@rahmacare.local`.toLowerCase();
    await db.insert(usersTable).values({
      id: systemUserId,
      email: systemEmail,
      passwordHash: "API_KEY_ONLY_PASSWORD_HASH_PLACEHOLDER",
      name: `${org.nameEn || org.nameAr || org.slug} System User`,
      role: "org_admin",
      isActive: true,
      mustChangePassword: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      organizationName: org.nameEn || org.nameAr || org.slug,
      partnerType: null,
      verificationStatus: "approved",
      verificationDocuments: "[]",
      verificationNotes: "Automatically created for API key integration.",
      reviewedById: null,
      reviewedAt: null,
      preferredLanguage: "en",
      notificationPreferences: "{}",
    }).onConflictDoNothing();

    await db.insert(organizationMembersTable).values({
      id: randomUUID(),
      organizationId: org.id,
      userId: systemUserId,
      orgRole: "org_admin",
      status: "active",
      invitedById: null,
      joinedAt: new Date(),
      updatedAt: new Date(),
    }).onConflictDoNothing();

    res.status(201).json({
      key: {
        id,
        name: newKey.name,
        keyPreview: newKey.keyPreview,
        scope: newKey.scope,
        whitelistedDomains: newKey.whitelistedDomains,
        isActive: newKey.isActive,
        createdAt: newKey.createdAt,
      },
      rawKey,
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to generate API key");
    res.status(500).json({ error: "Failed to generate API key" });
  }
});

// PATCH /api/orgs/:slug/api-keys/:id — update key
router.patch("/:slug/api-keys/:id", writeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const parsed = apiKeyUpdateSchema.safeParse(req.body);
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
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can update API keys" });
      return;
    }

    const [keyRecord] = await db
      .select()
      .from(orgApiKeysTable)
      .where(and(eq(orgApiKeysTable.id, req.params.id), eq(orgApiKeysTable.organizationId, org.id)))
      .limit(1);

    if (!keyRecord) {
      res.status(404).json({ error: "API key not found" });
      return;
    }

    const updates: Record<string, any> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
    if (parsed.data.whitelistedDomains !== undefined) updates.whitelistedDomains = parsed.data.whitelistedDomains;
    if (parsed.data.scope !== undefined) updates.scope = parsed.data.scope;

    await db.update(orgApiKeysTable).set(updates).where(eq(orgApiKeysTable.id, req.params.id));
    res.json({ success: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to update API key");
    res.status(500).json({ error: "Failed to update API key" });
  }
});

// DELETE /api/orgs/:slug/api-keys/:id — revoke key
router.delete("/:slug/api-keys/:id", writeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can revoke API keys" });
      return;
    }

    const [keyRecord] = await db
      .select()
      .from(orgApiKeysTable)
      .where(and(eq(orgApiKeysTable.id, req.params.id), eq(orgApiKeysTable.organizationId, org.id)))
      .limit(1);

    if (!keyRecord) {
      res.status(404).json({ error: "API key not found" });
      return;
    }

    await db.delete(orgApiKeysTable).where(eq(orgApiKeysTable.id, req.params.id));
    res.json({ success: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to revoke API key");
    res.status(500).json({ error: "Failed to revoke API key" });
  }
});

// Webhook delivery URLs are fetched server-side, so they must be an http(s)
// URL that does not (statically) target a private/loopback/link-local/CGNAT/
// metadata address. This is a best-effort write-time guard; the authoritative
// SSRF defence is the runtime DNS check in lib/webhooks.ts (closes the
// DNS-rebinding window). Internal/self-hosted receivers on private ranges are
// intentionally rejected here.
const WEBHOOK_URL_MESSAGE =
  "Webhook URL must be a public http(s) address (private, loopback, link-local, and metadata addresses are not allowed).";
const webhookUrlField = z
  .string()
  .trim()
  .url()
  .refine(isStaticallyAllowedWebhookUrl, WEBHOOK_URL_MESSAGE);

const webhookCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  url: webhookUrlField,
  events: z.array(z.string()).min(1),
});

const webhookUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  url: webhookUrlField.optional(),
  events: z.array(z.string()).min(1).optional(),
  isActive: z.boolean().optional(),
});

const ssoSettingsSchema = z.object({
  domainHint: z.string().trim().min(1).max(255),
  issuer: z.string().trim().url(),
  clientId: z.string().trim().min(1),
  clientSecret: z.string().trim().min(1),
  authorizationEndpoint: z.string().trim().url(),
  tokenEndpoint: z.string().trim().url(),
  userinfoEndpoint: z.string().trim().url(),
  isActive: z.boolean().optional(),
});

const customDomainThemeSchema = z.object({
  customDomain: z.string().trim().min(1).max(255).nullable(),
  customTheme: z.record(z.string(), z.string()).nullable(),
});

// GET /api/orgs/:slug/webhooks — list webhooks
router.get("/:slug/webhooks", readLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can view webhooks" });
      return;
    }
    const webhooks = await db
      .select()
      .from(orgWebhooksTable)
      .where(eq(orgWebhooksTable.organizationId, org.id))
      .orderBy(desc(orgWebhooksTable.createdAt));
    res.json({ webhooks });
  } catch (err) {
    req.log?.error({ err }, "Failed to load webhooks");
    res.status(500).json({ error: "Failed to load webhooks" });
  }
});

// POST /api/orgs/:slug/webhooks — register a webhook
router.post("/:slug/webhooks", writeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const parsed = webhookCreateSchema.safeParse(req.body);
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
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can create webhooks" });
      return;
    }
    const secret = "whsec_" + randomBytes(24).toString("hex");
    const id = randomUUID();
    const newHook = {
      id,
      organizationId: org.id,
      name: parsed.data.name,
      url: parsed.data.url,
      secret,
      events: parsed.data.events,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await db.insert(orgWebhooksTable).values(newHook);
    res.status(201).json({ webhook: newHook });
  } catch (err) {
    req.log?.error({ err }, "Failed to create webhook");
    res.status(500).json({ error: "Failed to create webhook" });
  }
});

// PATCH /api/orgs/:slug/webhooks/:id — update a webhook
router.patch("/:slug/webhooks/:id", writeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const parsed = webhookUpdateSchema.safeParse(req.body);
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
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can update webhooks" });
      return;
    }
    const [webhook] = await db
      .select()
      .from(orgWebhooksTable)
      .where(and(eq(orgWebhooksTable.id, req.params.id), eq(orgWebhooksTable.organizationId, org.id)))
      .limit(1);
    if (!webhook) {
      res.status(404).json({ error: "Webhook not found" });
      return;
    }
    const updates: Record<string, any> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.url !== undefined) updates.url = parsed.data.url;
    if (parsed.data.events !== undefined) updates.events = parsed.data.events;
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;

    await db.update(orgWebhooksTable).set(updates).where(eq(orgWebhooksTable.id, req.params.id));
    res.json({ success: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to update webhook");
    res.status(500).json({ error: "Failed to update webhook" });
  }
});

// DELETE /api/orgs/:slug/webhooks/:id — delete a webhook
router.delete("/:slug/webhooks/:id", writeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can delete webhooks" });
      return;
    }
    const [webhook] = await db
      .select()
      .from(orgWebhooksTable)
      .where(and(eq(orgWebhooksTable.id, req.params.id), eq(orgWebhooksTable.organizationId, org.id)))
      .limit(1);
    if (!webhook) {
      res.status(404).json({ error: "Webhook not found" });
      return;
    }
    await db.delete(orgWebhooksTable).where(eq(orgWebhooksTable.id, req.params.id));
    res.json({ success: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to delete webhook");
    res.status(500).json({ error: "Failed to delete webhook" });
  }
});

// GET /api/orgs/:slug/webhooks/:id/logs — webhook logs
router.get("/:slug/webhooks/:id/logs", readLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can view webhook logs" });
      return;
    }
    const [webhook] = await db
      .select()
      .from(orgWebhooksTable)
      .where(and(eq(orgWebhooksTable.id, req.params.id), eq(orgWebhooksTable.organizationId, org.id)))
      .limit(1);
    if (!webhook) {
      res.status(404).json({ error: "Webhook not found" });
      return;
    }
    const logs = await db
      .select()
      .from(orgWebhookLogsTable)
      .where(eq(orgWebhookLogsTable.webhookId, webhook.id))
      .orderBy(desc(orgWebhookLogsTable.createdAt))
      .limit(50);
    res.json({ logs });
  } catch (err) {
    req.log?.error({ err }, "Failed to load webhook logs");
    res.status(500).json({ error: "Failed to load webhook logs" });
  }
});

// POST /api/orgs/:slug/webhooks/:id/test — trigger test ping payload
router.post("/:slug/webhooks/:id/test", writeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can test webhooks" });
      return;
    }
    const [webhook] = await db
      .select()
      .from(orgWebhooksTable)
      .where(and(eq(orgWebhooksTable.id, req.params.id), eq(orgWebhooksTable.organizationId, org.id)))
      .limit(1);
    if (!webhook) {
      res.status(404).json({ error: "Webhook not found" });
      return;
    }

    const { triggerWebhook } = await import("../lib/webhooks.js");
    await triggerWebhook(org.id, "ping", {
      test: true,
      message: "This is a test webhook payload from RahmaCare.",
      sentAt: new Date().toISOString(),
    });

    res.json({ success: true, message: "Test payload dispatched." });
  } catch (err) {
    req.log?.error({ err }, "Failed to test webhook");
    res.status(500).json({ error: "Failed to test webhook" });
  }
});

// GET /api/orgs/:slug/sso — get organization SSO settings
router.get("/:slug/sso", readLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can view SSO settings" });
      return;
    }
    const [settings] = await db
      .select()
      .from(orgSsoSettingsTable)
      .where(eq(orgSsoSettingsTable.organizationId, org.id))
      .limit(1);
    // Never echo the stored OAuth client secret back to the client; expose
    // only whether one is configured.
    let safeSettings: Record<string, unknown> | null = null;
    if (settings) {
      const { clientSecret, ...rest } = settings;
      safeSettings = { ...rest, hasClientSecret: Boolean(clientSecret) };
    }
    res.json({ settings: safeSettings });
  } catch (err) {
    req.log?.error({ err }, "Failed to load SSO settings");
    res.status(500).json({ error: "Failed to load SSO settings" });
  }
});

// POST /api/orgs/:slug/sso — create/update organization SSO settings
router.post("/:slug/sso", writeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const parsed = ssoSettingsSchema.safeParse(req.body);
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
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can configure SSO settings" });
      return;
    }

    const [existing] = await db
      .select()
      .from(orgSsoSettingsTable)
      .where(eq(orgSsoSettingsTable.organizationId, org.id))
      .limit(1);

    const data = {
      domainHint: parsed.data.domainHint.toLowerCase(),
      issuer: parsed.data.issuer,
      clientId: parsed.data.clientId,
      clientSecret: parsed.data.clientSecret,
      authorizationEndpoint: parsed.data.authorizationEndpoint,
      tokenEndpoint: parsed.data.tokenEndpoint,
      userinfoEndpoint: parsed.data.userinfoEndpoint,
      isActive: parsed.data.isActive ?? true,
      updatedAt: new Date(),
    };

    if (existing) {
      await db.update(orgSsoSettingsTable).set(data).where(eq(orgSsoSettingsTable.id, existing.id));
      res.json({ success: true, settings: { id: existing.id, organizationId: org.id, ...data } });
    } else {
      const id = randomUUID();
      await db.insert(orgSsoSettingsTable).values({
        id,
        organizationId: org.id,
        ...data,
        createdAt: new Date(),
      });
      res.status(201).json({ success: true, settings: { id, organizationId: org.id, ...data, createdAt: new Date() } });
    }
  } catch (err) {
    req.log?.error({ err }, "Failed to save SSO settings");
    res.status(500).json({ error: "Failed to save SSO settings" });
  }
});

// GET /api/orgs/:slug/custom-domain — get custom domain / branding settings
router.get("/:slug/custom-domain", readLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can view branding settings" });
      return;
    }
    res.json({
      customDomain: org.customDomain || null,
      customTheme: org.customTheme || null,
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to load branding settings");
    res.status(500).json({ error: "Failed to load branding settings" });
  }
});

// POST /api/orgs/:slug/custom-domain — update custom domain / branding settings
router.post("/:slug/custom-domain", writeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const parsed = customDomainThemeSchema.safeParse(req.body);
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
    if (!(await ensureCanManage(req, org.id))) {
      res.status(403).json({ error: "Only org admins can configure branding settings" });
      return;
    }

    await db
      .update(organizationsTable)
      .set({
        customDomain: parsed.data.customDomain ? parsed.data.customDomain.toLowerCase() : null,
        customTheme: parsed.data.customTheme,
        updatedAt: new Date(),
      })
      .where(eq(organizationsTable.id, org.id));

    res.json({ success: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to save branding settings");
    res.status(500).json({ error: "Failed to save branding settings" });
  }
});

export { invitationsAcceptRouter };
export const orgManagementRouter = router;
export default router;
