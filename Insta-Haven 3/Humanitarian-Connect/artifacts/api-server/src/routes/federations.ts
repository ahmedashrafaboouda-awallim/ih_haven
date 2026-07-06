import { Router } from "express";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  federationsTable,
  federationMembersTable,
  organizationsTable,
  organizationMembersTable,
  type SubscriptionTier,
} from "@workspace/db";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";
import { crisisAwareLimiter } from "../lib/crisis-aware-limiter.js";
import { publishEvent } from "../lib/events.js";

const router: Router = Router();

const readLimiter = crisisAwareLimiter({ baseMax: 120 });
const writeLimiter = crisisAwareLimiter({ baseMax: 20 });

const TIER_RANK: Record<SubscriptionTier, number> = {
  initiator: 0,
  verified_initiator: 1,
  local_org: 2,
  national_ngo: 3,
  international: 4,
  sovereign: 5,
};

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

router.get("/", readLimiter, async (req, res) => {
  try {
    const feds = await db
      .select()
      .from(federationsTable)
      .where(eq(federationsTable.status, "active"))
      .orderBy(desc(federationsTable.createdAt));

    if (feds.length === 0) {
      res.json({ federations: [] });
      return;
    }

    const ids = feds.map((f) => f.id);
    const counts = await db
      .select({
        federationId: federationMembersTable.federationId,
        memberCount: sql<number>`cast(count(*) as int)`,
        avgTrust: sql<number>`coalesce(avg(${organizationsTable.trustScore})::int, 0)`,
      })
      .from(federationMembersTable)
      .innerJoin(
        organizationsTable,
        eq(organizationsTable.id, federationMembersTable.organizationId),
      )
      .where(
        and(
          inArray(federationMembersTable.federationId, ids),
          eq(federationMembersTable.status, "active"),
        ),
      )
      .groupBy(federationMembersTable.federationId);

    const countMap = new Map(counts.map((c) => [c.federationId, c]));
    const enriched = feds.map((f) => {
      const c = countMap.get(f.id);
      return {
        ...f,
        memberCount: c?.memberCount ?? 0,
        avgTrustScore: c?.avgTrust ?? 0,
      };
    });
    res.json({ federations: enriched });
  } catch (err) {
    req.log?.error({ err }, "Failed to list federations");
    res.status(500).json({ error: "Failed to list federations" });
  }
});

router.get("/:slug", readLimiter, async (req, res) => {
  try {
    const slug = String(req.params.slug || "").toLowerCase();
    const fedRows = await db
      .select()
      .from(federationsTable)
      .where(eq(federationsTable.slug, slug))
      .limit(1);
    const fed = fedRows[0];
    if (!fed) {
      res.status(404).json({ error: "federation_not_found" });
      return;
    }
    const members = await db
      .select({
        memberId: federationMembersTable.id,
        role: federationMembersTable.role,
        joinedAt: federationMembersTable.joinedAt,
        organizationId: organizationsTable.id,
        slug: organizationsTable.slug,
        nameAr: organizationsTable.nameAr,
        nameEn: organizationsTable.nameEn,
        trustScore: organizationsTable.trustScore,
        subscriptionTier: organizationsTable.subscriptionTier,
        verificationStatus: organizationsTable.verificationStatus,
      })
      .from(federationMembersTable)
      .innerJoin(
        organizationsTable,
        eq(organizationsTable.id, federationMembersTable.organizationId),
      )
      .where(
        and(
          eq(federationMembersTable.federationId, fed.id),
          eq(federationMembersTable.status, "active"),
        ),
      )
      .orderBy(desc(organizationsTable.trustScore));

    res.json({ federation: fed, members });
  } catch (err) {
    req.log?.error({ err }, "Failed to load federation");
    res.status(500).json({ error: "Failed to load federation" });
  }
});

const createFederationSchema = z.object({
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "slug must be kebab-case lowercase"),
  nameAr: z.string().trim().min(2).max(200),
  nameEn: z.string().trim().min(2).max(200),
  missionAr: z.string().trim().max(2000).default(""),
  missionEn: z.string().trim().max(2000).default(""),
  organizationSlug: z.string().min(1).max(80).optional(),
});

router.post("/", requireAuth, writeLimiter, async (req: AuthedRequest, res) => {
  const parsed = createFederationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const data = parsed.data;
  try {
    let qualifyingOrgId: string | null = null;
    if (req.user.role !== "super_admin") {
      if (!data.organizationSlug) {
        res.status(400).json({ error: "organization_slug_required" });
        return;
      }
      const orgRows = await db
        .select()
        .from(organizationsTable)
        .where(eq(organizationsTable.slug, data.organizationSlug.toLowerCase()))
        .limit(1);
      const org = orgRows[0];
      if (!org) {
        res.status(404).json({ error: "organization_not_found" });
        return;
      }
      const allowed = await isOrgAdmin(org.id, req.user.id);
      if (!allowed) {
        res.status(403).json({ error: "forbidden", message: "org_admin role required" });
        return;
      }
      const tier = (org.subscriptionTier as SubscriptionTier) ?? "initiator";
      if (TIER_RANK[tier] < TIER_RANK.national_ngo) {
        res.status(403).json({
          error: "tier_too_low",
          messageEn: "Creating federations requires National NGO tier or higher.",
          messageAr: "إِنشاء الاِتِّحادات يَتَطَلَّب مُستَوى «مُنَظَّمة وَطَنيّة» أَو أَعلى.",
        });
        return;
      }
      qualifyingOrgId = org.id;
    }

    const slug = data.slug.toLowerCase();
    const existing = await db
      .select({ id: federationsTable.id })
      .from(federationsTable)
      .where(eq(federationsTable.slug, slug))
      .limit(1);
    if (existing.length) {
      res.status(409).json({ error: "slug_taken" });
      return;
    }

    const id = randomUUID();
    const now = new Date();
    try {
      await db.insert(federationsTable).values({
        id,
        slug,
        nameAr: data.nameAr,
        nameEn: data.nameEn,
        missionAr: data.missionAr,
        missionEn: data.missionEn,
        status: "active",
        createdById: req.user.id,
        createdAt: now,
        updatedAt: now,
      });
    } catch (err: unknown) {
      // Slug pre-check + insert can race two creators → map the unique-slug
      // violation to a clean 409 instead of an uncaught 500.
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("federations_slug_unique") || msg.toLowerCase().includes("duplicate")) {
        res.status(409).json({ error: "slug_taken" });
        return;
      }
      throw err;
    }

    if (qualifyingOrgId) {
      await db.insert(federationMembersTable).values({
        id: randomUUID(),
        federationId: id,
        organizationId: qualifyingOrgId,
        role: "lead",
        status: "active",
        joinedAt: now,
      });
    }

    res.status(201).json({ federation: { id, slug } });
  } catch (err) {
    req.log?.error({ err }, "Failed to create federation");
    res.status(500).json({ error: "Failed to create federation" });
  }
});

const joinFederationSchema = z.object({
  organizationSlug: z.string().min(1).max(80),
});

router.post("/:slug/join", requireAuth, writeLimiter, async (req: AuthedRequest, res) => {
  const parsed = joinFederationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  try {
    const fedRows = await db
      .select()
      .from(federationsTable)
      .where(eq(federationsTable.slug, String(req.params.slug).toLowerCase()))
      .limit(1);
    const fed = fedRows[0];
    if (!fed) {
      res.status(404).json({ error: "federation_not_found" });
      return;
    }
    const orgRows = await db
      .select()
      .from(organizationsTable)
      .where(eq(organizationsTable.slug, parsed.data.organizationSlug.toLowerCase()))
      .limit(1);
    const org = orgRows[0];
    if (!org) {
      res.status(404).json({ error: "organization_not_found" });
      return;
    }
    const allowed =
      req.user.role === "super_admin" || (await isOrgAdmin(org.id, req.user.id));
    if (!allowed) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    const tier = (org.subscriptionTier as SubscriptionTier) ?? "initiator";
    if (TIER_RANK[tier] < TIER_RANK.local_org) {
      res.status(403).json({
        error: "tier_too_low",
        messageEn: "Joining federations requires Local Organization tier or higher.",
        messageAr: "اِنضِمام الاِتِّحادات يَتَطَلَّب مُستَوى «مُنَظَّمة مَحَلِّيّة» أَو أَعلى.",
      });
      return;
    }

    try {
      await db.insert(federationMembersTable).values({
        id: randomUUID(),
        federationId: fed.id,
        organizationId: org.id,
        role: "member",
        status: "active",
        joinedAt: new Date(),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("federation_members_unique") || msg.toLowerCase().includes("duplicate")) {
        res.status(409).json({ error: "already_member" });
        return;
      }
      throw err;
    }
    publishEvent("network.federation_joined", {
      federationId: fed.id,
      federationSlug: fed.slug,
      organizationId: org.id,
      organizationSlug: org.slug,
    });
    res.status(201).json({ ok: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to join federation");
    res.status(500).json({ error: "Failed to join federation" });
  }
});

export default router;
