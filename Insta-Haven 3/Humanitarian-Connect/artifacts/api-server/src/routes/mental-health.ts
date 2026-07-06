import { Router } from "express";
import { z } from "zod/v4";
import { and, desc, eq, ilike, inArray, sql } from "drizzle-orm";
import {
  db,
  mentalHealthResourcesTable,
  MENTAL_HEALTH_RESOURCE_TYPES,
  MENTAL_HEALTH_RESOURCE_STATUSES,
} from "@workspace/db";
import { requireAuth, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
import { isSafeUrlOrPath, URL_SAFETY_MESSAGE } from "../lib/url-safety.js";
import rateLimit from "express-rate-limit";

const router = Router();

const publicReadLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const publicWriteLimiter = rateLimit({
  windowMs: 60_000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
});

const submitSchema = z.object({
  nameAr: z.string().trim().min(2).max(160),
  nameEn: z.string().trim().min(2).max(160),
  orgName: z.string().trim().max(160).optional().nullable(),
  typeKey: z.enum(MENTAL_HEALTH_RESOURCE_TYPES).default("other"),
  descriptionAr: z.string().max(2000).default(""),
  descriptionEn: z.string().max(2000).default(""),
  phoneNumbers: z.string().trim().max(200).optional().nullable(),
  whatsappNumber: z.string().trim().max(50).optional().nullable(),
  websiteUrl: z.string().trim().max(300).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().nullable(),
  addressAr: z.string().trim().max(300).optional().nullable(),
  addressEn: z.string().trim().max(300).optional().nullable(),
  governorate: z.string().trim().max(60).optional().nullable(),
  languages: z.string().trim().max(200).default(""),
  availabilityNote: z.string().trim().max(200).optional().nullable(),
  audienceKeys: z.string().trim().max(200).default(""),
  freeOfCharge: z.boolean().default(true),
});

const updateSchema = submitSchema.partial().extend({
  status: z.enum(MENTAL_HEALTH_RESOURCE_STATUSES).optional(),
});

type Row = typeof mentalHealthResourcesTable.$inferSelect;

function toPublic(row: Row) {
  // Mental health directory: contact info IS the point — return all fields.
  return {
    id: row.id,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    orgName: row.orgName,
    typeKey: row.typeKey,
    descriptionAr: row.descriptionAr,
    descriptionEn: row.descriptionEn,
    phoneNumbers: row.phoneNumbers,
    whatsappNumber: row.whatsappNumber,
    websiteUrl: row.websiteUrl,
    addressAr: row.addressAr,
    addressEn: row.addressEn,
    governorate: row.governorate,
    languages: row.languages,
    availabilityNote: row.availabilityNote,
    audienceKeys: row.audienceKeys,
    freeOfCharge: row.freeOfCharge,
    status: row.status,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toAdmin(row: Row) {
  return {
    ...toPublic(row),
    verifiedByUserId: row.verifiedByUserId,
    updatedAt: row.updatedAt.toISOString(),
  };
}

// POST /api/mental-health — public, rate-limited (status='pending')
router.post("/", publicWriteLimiter, async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const id = generateId();
  await db.insert(mentalHealthResourcesTable).values({
    id,
    nameAr: d.nameAr,
    nameEn: d.nameEn,
    orgName: d.orgName ?? null,
    typeKey: d.typeKey,
    descriptionAr: d.descriptionAr ?? "",
    descriptionEn: d.descriptionEn ?? "",
    phoneNumbers: d.phoneNumbers ?? null,
    whatsappNumber: d.whatsappNumber ?? null,
    websiteUrl: d.websiteUrl ?? null,
    addressAr: d.addressAr ?? null,
    addressEn: d.addressEn ?? null,
    governorate: d.governorate ?? null,
    languages: d.languages ?? "",
    availabilityNote: d.availabilityNote ?? null,
    audienceKeys: d.audienceKeys ?? "",
    freeOfCharge: d.freeOfCharge,
    status: "pending",
  });
  logger.info({ resourceId: id }, "mental_health_resource_submitted");
  res.status(201).json({
    id,
    message: {
      ar: "تم استلام الاقتراح. سيراجعه فريقنا قبل النشر. شكرًا لمساهمتك.",
      en: "Suggestion received. Our team will review it before publishing. Thank you for contributing.",
    },
  });
});

// GET /api/mental-health/admin/queue — admin moderation
router.get(
  "/admin/queue",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const status = (req.query.status as string | undefined) ?? "pending";
    const allowed = new Set([...MENTAL_HEALTH_RESOURCE_STATUSES, "all"]);
    if (!allowed.has(status)) {
      res.status(400).json({ error: "InvalidStatus" });
      return;
    }
    const where =
      status === "all"
        ? undefined
        : eq(mentalHealthResourcesTable.status, status);
    const rows = await db
      .select()
      .from(mentalHealthResourcesTable)
      .where(where)
      .orderBy(desc(mentalHealthResourcesTable.createdAt))
      .limit(500);
    res.json({ entries: rows.map(toAdmin) });
  },
);

// GET /api/mental-health — public list
router.get("/", publicReadLimiter, async (req, res) => {
  const gov = (req.query.governorate as string | undefined)?.trim() ?? "";
  const type = (req.query.type as string | undefined)?.trim() ?? "";
  const audience = (req.query.audience as string | undefined)?.trim() ?? "";
  const language = (req.query.language as string | undefined)?.trim() ?? "";
  const freeOnly = (req.query.freeOnly as string | undefined) === "true";
  const page = Math.max(1, Number.parseInt((req.query.page as string) ?? "1", 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt((req.query.pageSize as string) ?? "50", 10) || 50),
  );

  const conds = [eq(mentalHealthResourcesTable.status, "verified")];
  if (gov) conds.push(eq(mentalHealthResourcesTable.governorate, gov));
  if (type && (MENTAL_HEALTH_RESOURCE_TYPES as readonly string[]).includes(type)) {
    conds.push(eq(mentalHealthResourcesTable.typeKey, type));
  }
  if (audience) {
    conds.push(ilike(mentalHealthResourcesTable.audienceKeys, `%${audience}%`));
  }
  if (language) {
    conds.push(ilike(mentalHealthResourcesTable.languages, `%${language}%`));
  }
  if (freeOnly) {
    conds.push(eq(mentalHealthResourcesTable.freeOfCharge, true));
  }
  const where = and(...conds);

  const totalRow = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(mentalHealthResourcesTable)
    .where(where);
  const total = Number(totalRow[0]?.c ?? 0);

  const rows = await db
    .select()
    .from(mentalHealthResourcesTable)
    .where(where)
    .orderBy(desc(mentalHealthResourcesTable.verifiedAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  res.json({ total, page, pageSize, entries: rows.map(toPublic) });
});

// GET /api/mental-health/:id — public detail
router.get("/:id", publicReadLimiter, async (req, res) => {
  const [row] = await db
    .select()
    .from(mentalHealthResourcesTable)
    .where(eq(mentalHealthResourcesTable.id, req.params.id))
    .limit(1);
  if (!row || row.status !== "verified") {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  res.json(toPublic(row));
});

// PATCH /api/mental-health/:id — admin only (verify / edit / close)
router.patch(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const { user } = req as AuthedRequest;
    const d = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    // Only copy keys the client ACTUALLY sent, so Zod .default() values injected
    // by .partial() (e.g. on a verify-only PATCH) don't silently overwrite the
    // existing submitter fields.
    for (const [k, v] of Object.entries(d)) {
      if (Object.prototype.hasOwnProperty.call(req.body, k) && v !== undefined) {
        updates[k] = v;
      }
    }
    if (d.status === "verified") {
      updates.verifiedAt = new Date();
      updates.verifiedByUserId = user.id;
    }
    const [row] = await db
      .update(mentalHealthResourcesTable)
      .set(updates)
      .where(eq(mentalHealthResourcesTable.id, req.params.id))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    logger.info({ resourceId: row.id, actorId: user.id, status: d.status }, "mental_health_resource_updated");
    res.json(toAdmin(row));
  },
);

// DELETE /api/mental-health/:id — admin only
router.delete(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const result = await db
      .delete(mentalHealthResourcesTable)
      .where(eq(mentalHealthResourcesTable.id, req.params.id))
      .returning({ id: mentalHealthResourcesTable.id });
    if (result.length === 0) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.status(204).end();
  },
);

export default router;
