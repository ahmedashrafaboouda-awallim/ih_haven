import { Router } from "express";
import rateLimit from "express-rate-limit";
import { randomUUID } from "node:crypto";
import {
  db,
  organizationsTable,
  organizationMembersTable,
  usersTable,
  ORGANIZATION_TYPES,
  ORG_VERIFICATION_STATUSES,
  ORG_MEMBER_ROLES,
} from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { isSafeUrlOrPath, URL_SAFETY_MESSAGE } from "../lib/url-safety.js";
import {
  requireAuth,
  requireRole,
  type AuthedRequest,
} from "../middlewares/auth.js";

const router = Router();

const isTest = process.env.NODE_ENV === "test" || process.env.DISABLE_RATE_LIMIT === "true";
const readLimiter = rateLimit({ windowMs: 60_000, max: isTest ? 999999 : 300 });
const writeLimiter = rateLimit({ windowMs: 60_000, max: isTest ? 999999 : 30 });

const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "slug must be lowercase letters, digits, hyphens");

const createOrgSchema = z.object({
  slug: slugSchema,
  nameAr: z.string().trim().min(1).max(200),
  nameEn: z.string().trim().min(1).max(200),
  descriptionAr: z.string().trim().max(5000).optional().default(""),
  descriptionEn: z.string().trim().max(5000).optional().default(""),
  type: z.enum(ORGANIZATION_TYPES).default("ngo"),
  verificationStatus: z.enum(ORG_VERIFICATION_STATUSES).default("pending"),
  logoUrl: z.string().trim().url().max(500).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().nullable(),
  coverUrl: z.string().trim().url().max(500).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().nullable(),
  websiteUrl: z.string().trim().url().max(500).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().nullable(),
  donationUrl: z.string().trim().url().max(500).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().nullable(),
  contactEmail: z.string().trim().email().max(255).optional().nullable(),
  contactPhone: z.string().trim().max(40).optional().nullable(),
  socialLinks: z.string().trim().max(2000).optional().nullable(),
  coverageAreas: z.string().trim().max(2000).optional().nullable(),
  servicesOffered: z.string().trim().max(2000).optional().nullable(),
});

// Explicit public-field projection for anonymous (no-auth) consumers.
// EXCLUDES sensitive billing/internal columns that must never leak to the public:
// stripeCustomerId, stripeAccountId, stripeSubscriptionId, trustScoreBreakdown.
// All other columns are preserved so the response shape stays identical for
// legitimate consumers.
const PUBLIC_ORG_COLUMNS = {
  id: organizationsTable.id,
  slug: organizationsTable.slug,
  nameAr: organizationsTable.nameAr,
  nameEn: organizationsTable.nameEn,
  descriptionAr: organizationsTable.descriptionAr,
  descriptionEn: organizationsTable.descriptionEn,
  type: organizationsTable.type,
  verificationStatus: organizationsTable.verificationStatus,
  logoUrl: organizationsTable.logoUrl,
  coverUrl: organizationsTable.coverUrl,
  websiteUrl: organizationsTable.websiteUrl,
  donationUrl: organizationsTable.donationUrl,
  contactEmail: organizationsTable.contactEmail,
  contactPhone: organizationsTable.contactPhone,
  socialLinks: organizationsTable.socialLinks,
  coverageAreas: organizationsTable.coverageAreas,
  servicesOffered: organizationsTable.servicesOffered,
  isActive: organizationsTable.isActive,
  subscriptionTier: organizationsTable.subscriptionTier,
  subscriptionStatus: organizationsTable.subscriptionStatus,
  trustScore: organizationsTable.trustScore,
  trustScoreUpdatedAt: organizationsTable.trustScoreUpdatedAt,
  did: organizationsTable.did,
  didDoc: organizationsTable.didDoc,
  isCouncilMember: organizationsTable.isCouncilMember,
  foundedAt: organizationsTable.foundedAt,
  createdById: organizationsTable.createdById,
  customDomain: organizationsTable.customDomain,
  customTheme: organizationsTable.customTheme,
  createdAt: organizationsTable.createdAt,
  updatedAt: organizationsTable.updatedAt,
} as const;

// GET /api/orgs — public list (active only)
router.get("/", readLimiter, async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit ?? 50) || 50, 1), 100);
    const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0);
    const rows = await db
      .select(PUBLIC_ORG_COLUMNS)
      .from(organizationsTable)
      .where(eq(organizationsTable.isActive, true))
      .orderBy(desc(organizationsTable.createdAt))
      .limit(limit)
      .offset(offset);
    res.json({ organizations: rows, limit, offset });
  } catch (err) {
    req.log?.error({ err }, "Failed to list organizations");
    res.status(500).json({ error: "Failed to list organizations" });
  }
});

// GET /api/orgs/mine — orgs the current user is a member of
router.get("/mine", readLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const rows = await db
      .select({
        organization: organizationsTable,
        membership: organizationMembersTable,
      })
      .from(organizationMembersTable)
      .innerJoin(
        organizationsTable,
        eq(organizationMembersTable.organizationId, organizationsTable.id),
      )
      .where(
        and(
          eq(organizationMembersTable.userId, req.user.id),
          eq(organizationMembersTable.status, "active"),
        ),
      )
      .orderBy(desc(organizationMembersTable.joinedAt));
    res.json({ memberships: rows });
  } catch (err) {
    req.log?.error({ err }, "Failed to list my orgs");
    res.status(500).json({ error: "Failed to list my organizations" });
  }
});

// GET /api/orgs/by-domain — public lookup by CNAME/custom-domain hostname
router.get("/by-domain", readLimiter, async (req, res) => {
  const domain = String(req.query.domain || "").toLowerCase().trim();
  if (!domain) {
    res.status(400).json({ error: "domain is required" });
    return;
  }
  try {
    const rows = await db
      .select({
        id: organizationsTable.id,
        slug: organizationsTable.slug,
        nameAr: organizationsTable.nameAr,
        nameEn: organizationsTable.nameEn,
        logoUrl: organizationsTable.logoUrl,
        customTheme: organizationsTable.customTheme,
        customDomain: organizationsTable.customDomain,
        isActive: organizationsTable.isActive,
      })
      .from(organizationsTable)
      .where(eq(organizationsTable.customDomain, domain))
      .limit(1);

    const org = rows[0];
    if (!org || !org.isActive) {
      res.status(404).json({ error: "Organization not found for this custom domain" });
      return;
    }
    res.json({ organization: org });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch organization by domain");
    res.status(500).json({ error: "Failed to fetch organization by domain" });
  }
});

// GET /api/orgs/:slug — public profile by slug
router.get("/:slug", readLimiter, async (req, res) => {
  try {
    const rows = await db
      .select(PUBLIC_ORG_COLUMNS)
      .from(organizationsTable)
      .where(eq(organizationsTable.slug, req.params.slug.toLowerCase()))
      .limit(1);
    if (!rows.length || !rows[0].isActive) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    res.json({ organization: rows[0] });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch organization");
    res.status(500).json({ error: "Failed to fetch organization" });
  }
});

// GET /api/orgs/:slug/members — auth, must be a member or super_admin
router.get("/:slug/members", readLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const orgRows = await db
      .select()
      .from(organizationsTable)
      .where(eq(organizationsTable.slug, req.params.slug.toLowerCase()))
      .limit(1);
    if (!orgRows.length) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    const org = orgRows[0];

    const isSuper = req.user.role === "super_admin";
    if (!isSuper) {
      const membership = await db
        .select()
        .from(organizationMembersTable)
        .where(
          and(
            eq(organizationMembersTable.organizationId, org.id),
            eq(organizationMembersTable.userId, req.user.id),
            eq(organizationMembersTable.status, "active"),
          ),
        )
        .limit(1);
      if (!membership.length) {
        res.status(403).json({ error: "Not a member of this organization" });
        return;
      }
    }

    const members = await db
      .select({
        id: organizationMembersTable.id,
        userId: organizationMembersTable.userId,
        orgRole: organizationMembersTable.orgRole,
        status: organizationMembersTable.status,
        title: organizationMembersTable.title,
        joinedAt: organizationMembersTable.joinedAt,
        userName: usersTable.name,
        userEmail: usersTable.email,
        userActive: usersTable.isActive,
      })
      .from(organizationMembersTable)
      .innerJoin(usersTable, eq(organizationMembersTable.userId, usersTable.id))
      .where(eq(organizationMembersTable.organizationId, org.id))
      .orderBy(desc(organizationMembersTable.joinedAt));

    res.json({ organization: org, members });
  } catch (err) {
    req.log?.error({ err }, "Failed to list members");
    res.status(500).json({ error: "Failed to list members" });
  }
});

// POST /api/orgs — super_admin creates a new org and is auto-added as org_admin member
router.post(
  "/",
  writeLimiter,
  requireAuth,
  requireRole("super_admin"),
  async (req: AuthedRequest, res) => {
    const parsed = createOrgSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
      return;
    }
    const data = parsed.data;
    const slug = data.slug.toLowerCase();

    try {
      const existing = await db
        .select({ id: organizationsTable.id })
        .from(organizationsTable)
        .where(eq(organizationsTable.slug, slug))
        .limit(1);
      if (existing.length) {
        res.status(409).json({ error: "Slug already in use" });
        return;
      }

      const orgId = randomUUID();
      const now = new Date();
      // Atomic: the org row + the creator's admin membership commit together, so
      // a failure on the second insert can't orphan the org. The unique-slug
      // race (two creates passing the pre-check) surfaces as a 23505 → clean 409
      // instead of an uncaught 500.
      try {
        await db.transaction(async (tx) => {
          await tx.insert(organizationsTable).values({
            id: orgId,
            slug,
            nameAr: data.nameAr,
            nameEn: data.nameEn,
            descriptionAr: data.descriptionAr ?? "",
            descriptionEn: data.descriptionEn ?? "",
            type: data.type,
            verificationStatus: data.verificationStatus,
            logoUrl: data.logoUrl ?? null,
            coverUrl: data.coverUrl ?? null,
            websiteUrl: data.websiteUrl ?? null,
            donationUrl: data.donationUrl ?? null,
            contactEmail: data.contactEmail ?? null,
            contactPhone: data.contactPhone ?? null,
            socialLinks: data.socialLinks ?? null,
            coverageAreas: data.coverageAreas ?? null,
            servicesOffered: data.servicesOffered ?? null,
            isActive: true,
            createdById: req.user.id,
            createdAt: now,
            updatedAt: now,
          });
          await tx.insert(organizationMembersTable).values({
            id: randomUUID(),
            organizationId: orgId,
            userId: req.user.id,
            orgRole: "org_admin",
            status: "active",
            invitedById: req.user.id,
            joinedAt: now,
            updatedAt: now,
          });
        });
      } catch (err) {
        if ((err as { code?: string }).code === "23505") {
          res.status(409).json({ error: "Slug already in use" });
          return;
        }
        throw err;
      }

      const created = await db
        .select()
        .from(organizationsTable)
        .where(eq(organizationsTable.id, orgId))
        .limit(1);
      res.status(201).json({ organization: created[0] });
    } catch (err) {
      req.log?.error({ err }, "Failed to create org");
      res.status(500).json({ error: "Failed to create organization" });
    }
  },
);

// POST /api/orgs/:slug/members — super_admin or org_admin adds a member
const addMemberSchema = z.object({
  userId: z.string().min(1).max(80),
  orgRole: z.enum(ORG_MEMBER_ROLES).default("viewer"),
  title: z.string().trim().max(200).optional(),
});

router.post(
  "/:slug/members",
  writeLimiter,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const parsed = addMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
      return;
    }
    const data = parsed.data;

    try {
      const orgRows = await db
        .select()
        .from(organizationsTable)
        .where(eq(organizationsTable.slug, req.params.slug.toLowerCase()))
        .limit(1);
      if (!orgRows.length) {
        res.status(404).json({ error: "Organization not found" });
        return;
      }
      const org = orgRows[0];

      const isSuper = req.user.role === "super_admin";
      if (!isSuper) {
        const myMembership = await db
          .select()
          .from(organizationMembersTable)
          .where(
            and(
              eq(organizationMembersTable.organizationId, org.id),
              eq(organizationMembersTable.userId, req.user.id),
              eq(organizationMembersTable.status, "active"),
              eq(organizationMembersTable.orgRole, "org_admin"),
            ),
          )
          .limit(1);
        if (!myMembership.length) {
          res.status(403).json({ error: "Only org admins can add members" });
          return;
        }
      }

      const targetUser = await db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.id, data.userId))
        .limit(1);
      if (!targetUser.length) {
        res.status(404).json({ error: "Target user not found" });
        return;
      }

      const dup = await db
        .select({ id: organizationMembersTable.id })
        .from(organizationMembersTable)
        .where(
          and(
            eq(organizationMembersTable.organizationId, org.id),
            eq(organizationMembersTable.userId, data.userId),
          ),
        )
        .limit(1);
      if (dup.length) {
        res.status(409).json({ error: "User is already a member" });
        return;
      }

      const now = new Date();
      // Constraint-aware insert: the dup pre-check above is a fast path, but two
      // concurrent adds can race it. onConflictDoNothing on the (org,user) unique
      // index makes the loser return no row → a clean 409 instead of a 500.
      const inserted = await db
        .insert(organizationMembersTable)
        .values({
          id: randomUUID(),
          organizationId: org.id,
          userId: data.userId,
          orgRole: data.orgRole,
          status: "active",
          invitedById: req.user.id,
          title: data.title ?? null,
          joinedAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({
          target: [organizationMembersTable.organizationId, organizationMembersTable.userId],
        })
        .returning({ id: organizationMembersTable.id });
      if (inserted.length === 0) {
        res.status(409).json({ error: "User is already a member" });
        return;
      }

      res.status(201).json({ ok: true });
    } catch (err) {
      req.log?.error({ err }, "Failed to add member");
      res.status(500).json({ error: "Failed to add member" });
    }
  },
);

export default router;
