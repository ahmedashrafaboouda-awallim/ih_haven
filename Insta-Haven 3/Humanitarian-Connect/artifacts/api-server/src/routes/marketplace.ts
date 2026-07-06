import { Router } from "express";
import { randomUUID } from "node:crypto";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  marketplaceOffersTable,
  marketplaceInquiriesTable,
  organizationsTable,
  organizationMembersTable,
  aidDistributionsTable,
  MARKETPLACE_OFFER_KINDS,
  MARKETPLACE_OFFER_STATUSES,
  MARKETPLACE_INQUIRY_STATUSES,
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

router.get("/offers", readLimiter, async (req, res) => {
  try {
    const kindRaw = String(req.query.kind || "").trim();
    const q = String(req.query.q || "").trim().toLowerCase().slice(0, 80);

    const conditions = [eq(marketplaceOffersTable.status, "active")];
    if (kindRaw && (MARKETPLACE_OFFER_KINDS as readonly string[]).includes(kindRaw)) {
      conditions.push(eq(marketplaceOffersTable.kind, kindRaw));
    }
    // Search must be applied in SQL (before the row limit), otherwise matches
    // beyond the 200 most-recent offers are silently dropped by a post-fetch filter.
    if (q) {
      const search = or(
        ilike(marketplaceOffersTable.titleAr, `%${q}%`),
        ilike(marketplaceOffersTable.titleEn, `%${q}%`),
        ilike(organizationsTable.nameAr, `%${q}%`),
        ilike(organizationsTable.nameEn, `%${q}%`),
      );
      if (search) conditions.push(search);
    }

    const rows = await db
      .select({
        id: marketplaceOffersTable.id,
        kind: marketplaceOffersTable.kind,
        titleAr: marketplaceOffersTable.titleAr,
        titleEn: marketplaceOffersTable.titleEn,
        descriptionAr: marketplaceOffersTable.descriptionAr,
        descriptionEn: marketplaceOffersTable.descriptionEn,
        priceCents: marketplaceOffersTable.priceCents,
        currency: marketplaceOffersTable.currency,
        isAtCost: marketplaceOffersTable.isAtCost,
        status: marketplaceOffersTable.status,
        createdAt: marketplaceOffersTable.createdAt,
        organizationId: marketplaceOffersTable.organizationId,
        orgSlug: organizationsTable.slug,
        orgNameAr: organizationsTable.nameAr,
        orgNameEn: organizationsTable.nameEn,
        orgTier: organizationsTable.subscriptionTier,
        orgTrustScore: organizationsTable.trustScore,
      })
      .from(marketplaceOffersTable)
      .innerJoin(
        organizationsTable,
        eq(organizationsTable.id, marketplaceOffersTable.organizationId),
      )
      .where(and(...conditions))
      .orderBy(desc(marketplaceOffersTable.createdAt))
      .limit(200);

    res.json({ offers: rows, count: rows.length });
  } catch (err) {
    req.log?.error({ err }, "Failed to list marketplace offers");
    res.status(500).json({ error: "Failed to list offers" });
  }
});

const createOfferSchema = z.object({
  organizationSlug: z.string().min(1).max(80),
  kind: z.enum(MARKETPLACE_OFFER_KINDS),
  titleAr: z.string().trim().min(2).max(200),
  titleEn: z.string().trim().min(2).max(200),
  descriptionAr: z.string().trim().max(2000).default(""),
  descriptionEn: z.string().trim().max(2000).default(""),
  priceCents: z.number().int().min(0).max(100_000_000).optional().nullable(),
  currency: z.string().trim().min(3).max(8).default("USD"),
  isAtCost: z.boolean().default(false),
});

router.post("/offers", requireAuth, writeLimiter, async (req: AuthedRequest, res) => {
  const parsed = createOfferSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const data = parsed.data;
  try {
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
    const allowed =
      req.user.role === "super_admin" || (await isOrgAdmin(org.id, req.user.id));
    if (!allowed) {
      res.status(403).json({ error: "forbidden", message: "org_admin role required" });
      return;
    }
    const tier = (org.subscriptionTier as SubscriptionTier) ?? "initiator";
    if (TIER_RANK[tier] < TIER_RANK.local_org) {
      res.status(403).json({
        error: "tier_too_low",
        messageEn: "Marketplace posting requires Local Organization tier or higher.",
        messageAr: "نَشر العُروض يَتَطَلَّب مُستَوى «مُنَظَّمة مَحَلِّيّة» أَو أَعلى.",
      });
      return;
    }

    const id = randomUUID();
    const now = new Date();
    await db.insert(marketplaceOffersTable).values({
      id,
      organizationId: org.id,
      kind: data.kind,
      titleAr: data.titleAr,
      titleEn: data.titleEn,
      descriptionAr: data.descriptionAr,
      descriptionEn: data.descriptionEn,
      priceCents: data.priceCents ?? null,
      currency: data.currency.toUpperCase(),
      isAtCost: data.isAtCost,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json({ offer: { id } });
  } catch (err) {
    req.log?.error({ err }, "Failed to create marketplace offer");
    res.status(500).json({ error: "Failed to create offer" });
  }
});

const patchOfferSchema = z.object({
  status: z.enum(MARKETPLACE_OFFER_STATUSES).optional(),
  titleAr: z.string().trim().min(2).max(200).optional(),
  titleEn: z.string().trim().min(2).max(200).optional(),
  descriptionAr: z.string().trim().max(2000).optional(),
  descriptionEn: z.string().trim().max(2000).optional(),
  priceCents: z.number().int().min(0).max(100_000_000).optional().nullable(),
  isAtCost: z.boolean().optional(),
});

router.patch("/offers/:id", requireAuth, writeLimiter, async (req: AuthedRequest, res) => {
  const parsed = patchOfferSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  try {
    const rows = await db
      .select()
      .from(marketplaceOffersTable)
      .where(eq(marketplaceOffersTable.id, String(req.params.id)))
      .limit(1);
    const offer = rows[0];
    if (!offer) {
      res.status(404).json({ error: "offer_not_found" });
      return;
    }
    const allowed =
      req.user.role === "super_admin" || (await isOrgAdmin(offer.organizationId, req.user.id));
    if (!allowed) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    await db
      .update(marketplaceOffersTable)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(marketplaceOffersTable.id, offer.id));
    res.json({ ok: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to update offer");
    res.status(500).json({ error: "Failed to update offer" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Inquiries — let one org "Request" an offer from another. Slice 3.
// ─────────────────────────────────────────────────────────────────────────────

const createInquirySchema = z.object({
  organizationSlug: z.string().min(1).max(120),
  message: z.string().trim().min(2).max(5000),
});

router.post("/offers/:id/inquiries", requireAuth, writeLimiter, async (req: AuthedRequest, res) => {
  const parsed = createInquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  try {
    const offerRows = await db
      .select()
      .from(marketplaceOffersTable)
      .where(eq(marketplaceOffersTable.id, String(req.params.id)))
      .limit(1);
    const offer = offerRows[0];
    if (!offer) {
      res.status(404).json({ error: "offer_not_found" });
      return;
    }
    if (offer.status !== "active") {
      res.status(409).json({ error: "offer_not_active" });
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
    if (org.id === offer.organizationId) {
      res.status(400).json({ error: "cannot_request_own_offer" });
      return;
    }
    const allowed =
      req.user.role === "super_admin" || (await isOrgAdmin(org.id, req.user.id));
    if (!allowed) {
      res.status(403).json({ error: "forbidden", message: "org_admin role required" });
      return;
    }
    const tier = (org.subscriptionTier as SubscriptionTier) ?? "initiator";
    if (TIER_RANK[tier] < TIER_RANK.verified_initiator) {
      res.status(403).json({
        error: "tier_too_low",
        messageEn: "Requesting offers requires Verified Initiator tier or higher.",
        messageAr: "طَلَب الخِدَمات يَتَطَلَّب مُستَوى «مُبادِر مُوَثَّق» أَو أَعلى.",
      });
      return;
    }
    const id = randomUUID();
    const now = new Date();
    await db.insert(marketplaceInquiriesTable).values({
      id,
      offerId: offer.id,
      requesterOrgId: org.id,
      requesterUserId: req.user.id,
      message: parsed.data.message,
      status: "open",
      createdAt: now,
      updatedAt: now,
    });
    req.log?.info(
      { inquiryId: id, offerId: offer.id, requesterOrgId: org.id },
      "Marketplace inquiry created",
    );
    res.status(201).json({ inquiry: { id } });
  } catch (err) {
    req.log?.error({ err }, "Failed to create inquiry");
    res.status(500).json({ error: "Failed to create inquiry" });
  }
});

router.get("/offers/:id/inquiries", requireAuth, readLimiter, async (req: AuthedRequest, res) => {
  try {
    const offerRows = await db
      .select()
      .from(marketplaceOffersTable)
      .where(eq(marketplaceOffersTable.id, String(req.params.id)))
      .limit(1);
    const offer = offerRows[0];
    if (!offer) {
      res.status(404).json({ error: "offer_not_found" });
      return;
    }
    const allowed =
      req.user.role === "super_admin" || (await isOrgAdmin(offer.organizationId, req.user.id));
    if (!allowed) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    const rows = await db
      .select({
        id: marketplaceInquiriesTable.id,
        message: marketplaceInquiriesTable.message,
        reply: marketplaceInquiriesTable.reply,
        status: marketplaceInquiriesTable.status,
        createdAt: marketplaceInquiriesTable.createdAt,
        requesterOrgSlug: organizationsTable.slug,
        requesterOrgNameAr: organizationsTable.nameAr,
        requesterOrgNameEn: organizationsTable.nameEn,
      })
      .from(marketplaceInquiriesTable)
      .innerJoin(
        organizationsTable,
        eq(organizationsTable.id, marketplaceInquiriesTable.requesterOrgId),
      )
      .where(eq(marketplaceInquiriesTable.offerId, offer.id))
      .orderBy(desc(marketplaceInquiriesTable.createdAt))
      .limit(100);
    res.json({ inquiries: rows });
  } catch (err) {
    req.log?.error({ err }, "Failed to list inquiries");
    res.status(500).json({ error: "Failed to list inquiries" });
  }
});

router.get("/inquiries/mine", requireAuth, readLimiter, async (req: AuthedRequest, res) => {
  try {
    const myOrgs = await db
      .select({ orgId: organizationMembersTable.organizationId })
      .from(organizationMembersTable)
      .where(
        and(
          eq(organizationMembersTable.userId, req.user.id),
          eq(organizationMembersTable.status, "active"),
          eq(organizationMembersTable.orgRole, "org_admin"),
        ),
      );
    const orgIds = myOrgs.map((m) => m.orgId);
    if (orgIds.length === 0) {
      res.json({ inquiries: [] });
      return;
    }
    const rows = await db
      .select({
        id: marketplaceInquiriesTable.id,
        message: marketplaceInquiriesTable.message,
        reply: marketplaceInquiriesTable.reply,
        status: marketplaceInquiriesTable.status,
        createdAt: marketplaceInquiriesTable.createdAt,
        offerId: marketplaceInquiriesTable.offerId,
        offerTitleAr: marketplaceOffersTable.titleAr,
        offerTitleEn: marketplaceOffersTable.titleEn,
        offerKind: marketplaceOffersTable.kind,
        ownerOrgSlug: organizationsTable.slug,
        ownerOrgNameAr: organizationsTable.nameAr,
        ownerOrgNameEn: organizationsTable.nameEn,
      })
      .from(marketplaceInquiriesTable)
      .innerJoin(
        marketplaceOffersTable,
        eq(marketplaceOffersTable.id, marketplaceInquiriesTable.offerId),
      )
      .innerJoin(
        organizationsTable,
        eq(organizationsTable.id, marketplaceOffersTable.organizationId),
      )
      .where(
        orgIds.length === 1
          ? eq(marketplaceInquiriesTable.requesterOrgId, orgIds[0])
          : sql`${marketplaceInquiriesTable.requesterOrgId} in (${sql.join(orgIds.map((id) => sql`${id}`), sql`, `)})`,
      )
      .orderBy(desc(marketplaceInquiriesTable.createdAt))
      .limit(200);
    res.json({ inquiries: rows });
  } catch (err) {
    req.log?.error({ err }, "Failed to list my inquiries");
    res.status(500).json({ error: "Failed to list my inquiries" });
  }
});

// GET /api/marketplace/inquiries/:id — single inquiry detail with the linked
// ledger row (if fulfillment has happened). Visible to either the requester
// org's admin or the offer owner's admin.
router.get("/inquiries/:id", requireAuth, readLimiter, async (req: AuthedRequest, res) => {
  try {
    const rows = await db
      .select({
        inquiry: marketplaceInquiriesTable,
        offer: marketplaceOffersTable,
        ownerOrgSlug: organizationsTable.slug,
        ownerOrgNameAr: organizationsTable.nameAr,
        ownerOrgNameEn: organizationsTable.nameEn,
      })
      .from(marketplaceInquiriesTable)
      .innerJoin(
        marketplaceOffersTable,
        eq(marketplaceOffersTable.id, marketplaceInquiriesTable.offerId),
      )
      .innerJoin(
        organizationsTable,
        eq(organizationsTable.id, marketplaceOffersTable.organizationId),
      )
      .where(eq(marketplaceInquiriesTable.id, String(req.params.id)))
      .limit(1);
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: "inquiry_not_found" });
      return;
    }
    const isOwner =
      req.user.role === "super_admin" || (await isOrgAdmin(row.offer.organizationId, req.user.id));
    const isRequester =
      req.user.role === "super_admin" ||
      (await isOrgAdmin(row.inquiry.requesterOrgId, req.user.id));
    if (!isOwner && !isRequester) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    const dist = await db
      .select({
        id: aidDistributionsTable.id,
        status: aidDistributionsTable.status,
        verifiedAt: aidDistributionsTable.verifiedAt,
        cargoCategories: aidDistributionsTable.cargoCategories,
        targetGovernorate: aidDistributionsTable.targetGovernorate,
      })
      .from(aidDistributionsTable)
      .where(eq(aidDistributionsTable.sourceInquiryId, row.inquiry.id))
      .limit(1);
    res.json({
      inquiry: {
        id: row.inquiry.id,
        offerId: row.inquiry.offerId,
        message: row.inquiry.message,
        reply: row.inquiry.reply,
        status: row.inquiry.status,
        createdAt: row.inquiry.createdAt,
        updatedAt: row.inquiry.updatedAt,
      },
      offer: {
        id: row.offer.id,
        kind: row.offer.kind,
        titleAr: row.offer.titleAr,
        titleEn: row.offer.titleEn,
        ownerOrgSlug: row.ownerOrgSlug,
        ownerOrgNameAr: row.ownerOrgNameAr,
        ownerOrgNameEn: row.ownerOrgNameEn,
      },
      linkedDistribution: dist[0] ?? null,
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to load inquiry");
    res.status(500).json({ error: "Failed to load inquiry" });
  }
});

const updateInquirySchema = z.object({
  status: z.enum(MARKETPLACE_INQUIRY_STATUSES),
  reply: z.string().trim().max(5000).optional(),
});

router.patch("/inquiries/:id", requireAuth, writeLimiter, async (req: AuthedRequest, res) => {
  const parsed = updateInquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  try {
    const rows = await db
      .select({
        inquiry: marketplaceInquiriesTable,
        offerOrgId: marketplaceOffersTable.organizationId,
        offerKind: marketplaceOffersTable.kind,
        offerTitleAr: marketplaceOffersTable.titleAr,
        offerTitleEn: marketplaceOffersTable.titleEn,
      })
      .from(marketplaceInquiriesTable)
      .innerJoin(
        marketplaceOffersTable,
        eq(marketplaceOffersTable.id, marketplaceInquiriesTable.offerId),
      )
      .where(eq(marketplaceInquiriesTable.id, String(req.params.id)))
      .limit(1);
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: "inquiry_not_found" });
      return;
    }
    // A terminal inquiry (declined/fulfilled/withdrawn) is final — reject any
    // further transition (illegal re-transition / re-fulfillment). Only an
    // 'open' or 'accepted' inquiry may still change state.
    if (["declined", "fulfilled", "withdrawn"].includes(row.inquiry.status)) {
      res.status(409).json({
        error: "invalid_status_transition",
        message: "This request is already finalized.",
      });
      return;
    }
    // Resolve the PROVIDER org's identity for the ledger row. The ledger
    // must reflect "who actually delivered" — using the offer title as
    // org name (prior bug) was misleading because the title is the
    // service description, not the provider. Fall back gracefully when
    // for some reason the org row is gone.
    const providerOrgRows = await db
      .select({
        nameAr: organizationsTable.nameAr,
        nameEn: organizationsTable.nameEn,
      })
      .from(organizationsTable)
      .where(eq(organizationsTable.id, row.offerOrgId))
      .limit(1);
    const providerNameAr =
      providerOrgRows[0]?.nameAr ?? row.offerTitleAr ?? "Marketplace fulfillment";
    const providerNameEn =
      providerOrgRows[0]?.nameEn ?? row.offerTitleEn ?? "Marketplace fulfillment";
    const isOwner =
      req.user.role === "super_admin" || (await isOrgAdmin(row.offerOrgId, req.user.id));
    const isRequester =
      req.user.role === "super_admin" ||
      (await isOrgAdmin(row.inquiry.requesterOrgId, req.user.id));
    // Strict role/status pairing:
    //   - withdrawn   → requester only
    //   - accepted/declined/fulfilled → owner only
    // The `reply` field belongs to the offer owner; requesters can never
    // overwrite it (even when withdrawing).
    const requesterStatuses = new Set<string>(["withdrawn"]);
    const ownerStatuses = new Set<string>(["accepted", "declined", "fulfilled"]);
    if (requesterStatuses.has(parsed.data.status)) {
      if (!isRequester) {
        res.status(403).json({ error: "forbidden" });
        return;
      }
    } else if (ownerStatuses.has(parsed.data.status)) {
      if (!isOwner) {
        res.status(403).json({ error: "forbidden" });
        return;
      }
    } else {
      res.status(400).json({ error: "invalid_status_transition" });
      return;
    }

    // Fulfillment writes a ledger row, idempotent on source_inquiry_id.
    // The DB enforces uniqueness via uniq_aid_distributions_source_inquiry
    // (migration 0042); concurrent PATCHes use ON CONFLICT DO NOTHING and
    // resolve to the winning row.
    let linkedDistributionId: string | null = null;
    if (parsed.data.status === "fulfilled") {
      const cargoCategory = mapOfferKindToCargo(row.offerKind);
      const distId = randomUUID();
      const insertResult = await db.transaction(async (tx) => {
        const updates: Record<string, unknown> = {
          status: parsed.data.status,
          updatedAt: new Date(),
        };
        if (isOwner && parsed.data.reply !== undefined) {
          updates.reply = parsed.data.reply;
        }
        await tx
          .update(marketplaceInquiriesTable)
          .set(updates)
          .where(eq(marketplaceInquiriesTable.id, row.inquiry.id));
        const inserted = await tx
          .insert(aidDistributionsTable)
          .values({
            id: distId,
            orgName: providerNameEn,
            convoyTitleAr: `${row.offerTitleAr || "تَوريد"} — ${providerNameAr}`,
            convoyTitleEn: `${row.offerTitleEn || "Fulfillment"} — ${providerNameEn}`,
            // Public ledger row: summarize with the OFFER title (non-PII),
            // never the requester's private inquiry message — that free text
            // stays only in the privacy-gated marketplaceInquiriesTable.
            cargoSummaryAr: row.offerTitleAr ?? "",
            cargoSummaryEn: row.offerTitleEn ?? "",
            cargoCategories: [cargoCategory],
            targetGovernorate: "",
            status: "delivered",
            submittedByUserId: req.user.id,
            verifiedAt: new Date(),
            verifiedByUserId: req.user.id,
            sourceInquiryId: row.inquiry.id,
          })
          .onConflictDoNothing({
            target: aidDistributionsTable.sourceInquiryId,
            // Supply the partial-index predicate so Postgres can use
            // uniq_aid_distributions_source_inquiry (…WHERE source_inquiry_id
            // IS NOT NULL) as the conflict arbiter — without it the ON CONFLICT
            // matches no index and the insert throws on every fulfillment.
            where: sql`${aidDistributionsTable.sourceInquiryId} is not null`,
          })
          .returning({ id: aidDistributionsTable.id });
        return inserted[0]?.id ?? null;
      });
      if (insertResult) {
        linkedDistributionId = insertResult;
        publishEvent("network.inquiry_fulfilled", {
          inquiryId: row.inquiry.id,
          offerId: row.inquiry.offerId,
          providerOrgId: row.offerOrgId,
          recipientOrgId: row.inquiry.requesterOrgId,
          distributionId: insertResult,
        });
        // Public ledger: a fulfilled inquiry is a real aid distribution.
        // Subject keeps only org IDs and the link id; no recipient detail.
        const { emitSafe: emitLedger } = await import("../lib/ledger/service.js");
        emitLedger({
          type: "aid_distribution",
          actorOrgId: row.offerOrgId,
          subject: {
            distributionId: insertResult,
            offerId: row.inquiry.offerId,
            recipientOrgId: row.inquiry.requesterOrgId,
          },
        });
        await db.execute(
          sql`UPDATE organizations SET trust_score_updated_at = NULL WHERE id IN (${row.offerOrgId}, ${row.inquiry.requesterOrgId})`,
        );
      } else {
        // Concurrent winner already inserted — fetch the id and respond OK.
        const winner = await db
          .select({ id: aidDistributionsTable.id })
          .from(aidDistributionsTable)
          .where(eq(aidDistributionsTable.sourceInquiryId, row.inquiry.id))
          .limit(1);
        linkedDistributionId = winner[0]?.id ?? null;
      }
      res.json({ ok: true, linkedDistributionId, status: parsed.data.status });
      return;
    }

    // Non-fulfillment path: simple update.
    const updates: Record<string, unknown> = {
      status: parsed.data.status,
      updatedAt: new Date(),
    };
    if (isOwner && parsed.data.reply !== undefined) {
      updates.reply = parsed.data.reply;
    }
    await db
      .update(marketplaceInquiriesTable)
      .set(updates)
      .where(eq(marketplaceInquiriesTable.id, row.inquiry.id));

    publishEvent("network.inquiry_updated", {
      inquiryId: row.inquiry.id,
      status: parsed.data.status,
    });

    res.json({ ok: true, linkedDistributionId, status: parsed.data.status });
  } catch (err) {
    req.log?.error({ err }, "Failed to update inquiry");
    res.status(500).json({ error: "Failed to update inquiry" });
  }
});

function mapOfferKindToCargo(
  kind: string,
): "food" | "water" | "medicine" | "blankets" | "hygiene" | "other" {
  const k = (kind || "").toLowerCase();
  if (k.includes("food") || k.includes("meal")) return "food";
  if (k.includes("water")) return "water";
  if (k.includes("medic") || k.includes("medical") || k.includes("clinic")) return "medicine";
  if (k.includes("hygien") || k.includes("sanit")) return "hygiene";
  if (k.includes("blanket") || k.includes("shelter")) return "blankets";
  return "other";
}

export default router;
