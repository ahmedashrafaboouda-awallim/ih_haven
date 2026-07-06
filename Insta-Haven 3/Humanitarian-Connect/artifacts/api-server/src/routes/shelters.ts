import { Router } from "express";
import { z } from "zod/v4";
import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import {
  db,
  sheltersTable,
  SHELTER_TYPES,
  SHELTER_STATUSES,
  SHELTER_NEED_KEYS,
} from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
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
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

const submitSchema = z.object({
  nameAr: z.string().trim().max(160).default(""),
  nameEn: z.string().trim().max(160).default(""),
  typeKey: z.enum(SHELTER_TYPES).default("school"),
  governorate: z.string().trim().min(1).max(60),
  area: z.string().trim().max(120).default(""),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  capacityMax: z.number().int().min(0).max(100000).default(0),
  currentOccupancy: z.number().int().min(0).max(100000).default(0),
  familiesCount: z.number().int().min(0).max(100000).default(0),
  openForNewFamilies: z.boolean().default(true),
  contactName: z.string().trim().max(120).default(""),
  contactPhone: z.string().trim().max(50).default(""),
  contactPhoneVisible: z.boolean().default(false),
  currentNeeds: z.array(z.enum(SHELTER_NEED_KEYS)).max(20).default([]),
});

const adminUpdateSchema = z.object({
  nameAr: z.string().trim().max(160).optional(),
  nameEn: z.string().trim().max(160).optional(),
  typeKey: z.enum(SHELTER_TYPES).optional(),
  governorate: z.string().trim().max(60).optional(),
  area: z.string().trim().max(120).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  capacityMax: z.number().int().min(0).max(100000).optional(),
  currentOccupancy: z.number().int().min(0).max(100000).optional(),
  familiesCount: z.number().int().min(0).max(100000).optional(),
  openForNewFamilies: z.boolean().optional(),
  contactName: z.string().trim().max(120).nullable().optional(),
  contactPhone: z.string().trim().max(50).nullable().optional(),
  contactPhoneVisible: z.boolean().optional(),
  currentNeeds: z.array(z.enum(SHELTER_NEED_KEYS)).max(20).optional(),
  lastUpdatedByName: z.string().trim().max(120).nullable().optional(),
  status: z.enum(SHELTER_STATUSES).optional(),
});

const needsUpdateSchema = z.object({
  currentNeeds: z.array(z.enum(SHELTER_NEED_KEYS)).max(20),
  currentOccupancy: z.number().int().min(0).max(100000).optional(),
  familiesCount: z.number().int().min(0).max(100000).optional(),
  openForNewFamilies: z.boolean().optional(),
  lastUpdatedByName: z.string().trim().max(120).optional(),
});

type ShelterRow = typeof sheltersTable.$inferSelect;

function toPublic(row: ShelterRow) {
  return {
    id: row.id,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    typeKey: row.typeKey,
    governorate: row.governorate,
    area: row.area,
    lat: row.lat,
    lng: row.lng,
    capacityMax: row.capacityMax,
    currentOccupancy: row.currentOccupancy,
    familiesCount: row.familiesCount,
    openForNewFamilies: row.openForNewFamilies,
    contactName: row.contactPhoneVisible ? row.contactName : null,
    contactPhone: row.contactPhoneVisible ? row.contactPhone : null,
    currentNeeds: row.currentNeeds ?? [],
    status: row.status,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAdmin(row: ShelterRow) {
  return {
    ...toPublic(row),
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    contactPhoneVisible: row.contactPhoneVisible,
    lastUpdatedByName: row.lastUpdatedByName,
  };
}

// POST /api/shelters — public submission
router.post("/", publicWriteLimiter, async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const id = generateId();
  await db.insert(sheltersTable).values({
    id,
    nameAr: d.nameAr ?? "",
    nameEn: d.nameEn ?? "",
    typeKey: d.typeKey,
    governorate: d.governorate,
    area: d.area ?? "",
    lat: d.lat != null ? String(d.lat) : null,
    lng: d.lng != null ? String(d.lng) : null,
    capacityMax: d.capacityMax,
    currentOccupancy: d.currentOccupancy,
    familiesCount: d.familiesCount,
    openForNewFamilies: d.openForNewFamilies,
    contactName: d.contactName ?? "",
    contactPhone: d.contactPhone ?? "",
    contactPhoneVisible: d.contactPhoneVisible,
    currentNeeds: d.currentNeeds,
    status: "pending",
  });
  logger.info({ shelterId: id }, "shelter_submission_received");
  res.status(201).json({
    id,
    message: {
      ar: "شكرًا. تمّ استلام بيانات المأوى وستظهر بعد المراجعة.",
      en: "Thank you. The shelter has been received and will appear after review.",
    },
  });
});

// GET /api/shelters/admin/queue — admin queue
router.get(
  "/admin/queue",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const status = (req.query.status as string | undefined) ?? "pending";
    const allowed = new Set(["pending", "verified", "closed", "all"]);
    if (!allowed.has(status)) {
      res.status(400).json({ error: "InvalidStatus" });
      return;
    }
    const where = status === "all" ? undefined : eq(sheltersTable.status, status);
    const rows = await db
      .select()
      .from(sheltersTable)
      .where(where)
      .orderBy(desc(sheltersTable.createdAt))
      .limit(500);
    res.json({ entries: rows.map(toAdmin) });
  },
);

// GET /api/shelters — public list (verified only)
router.get("/", publicReadLimiter, async (req, res) => {
  const q = (req.query.q as string | undefined)?.trim() ?? "";
  const gov = (req.query.governorate as string | undefined)?.trim() ?? "";
  const typeKey = (req.query.type as string | undefined)?.trim() ?? "";
  const openOnlyRaw = (req.query.openForNewFamilies as string | undefined) ?? "";
  const openOnly = openOnlyRaw === "true" || openOnlyRaw === "1";
  const page = Math.max(1, Number.parseInt((req.query.page as string) ?? "1", 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt((req.query.pageSize as string) ?? "50", 10) || 50),
  );

  const conds = [eq(sheltersTable.status, "verified")];
  if (gov) conds.push(eq(sheltersTable.governorate, gov));
  if (typeKey) conds.push(eq(sheltersTable.typeKey, typeKey));
  if (openOnly) conds.push(eq(sheltersTable.openForNewFamilies, true));
  if (q) {
    const like = `%${q}%`;
    const cond = or(
      ilike(sheltersTable.nameAr, like),
      ilike(sheltersTable.nameEn, like),
      ilike(sheltersTable.area, like),
    );
    if (cond) conds.push(cond);
  }
  const where = and(...conds);

  const totalRow = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(sheltersTable)
    .where(where);
  const total = Number(totalRow[0]?.c ?? 0);

  const rows = await db
    .select()
    .from(sheltersTable)
    .where(where)
    .orderBy(desc(sheltersTable.openForNewFamilies), asc(sheltersTable.governorate))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  res.json({
    total,
    page,
    pageSize,
    entries: rows.map(toPublic),
  });
});

// GET /api/shelters/:id — public detail
router.get("/:id", publicReadLimiter, async (req, res) => {
  const [row] = await db
    .select()
    .from(sheltersTable)
    .where(eq(sheltersTable.id, req.params.id as string))
    .limit(1);
  if (!row || row.status !== "verified") {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  res.json(toPublic(row));
});

// PATCH /api/shelters/:id — admin update
router.patch(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = adminUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const d = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (d.nameAr !== undefined) updates.nameAr = d.nameAr;
    if (d.nameEn !== undefined) updates.nameEn = d.nameEn;
    if (d.typeKey !== undefined) updates.typeKey = d.typeKey;
    if (d.governorate !== undefined) updates.governorate = d.governorate;
    if (d.area !== undefined) updates.area = d.area;
    if (d.lat !== undefined) updates.lat = d.lat != null ? String(d.lat) : null;
    if (d.lng !== undefined) updates.lng = d.lng != null ? String(d.lng) : null;
    if (d.capacityMax !== undefined) updates.capacityMax = d.capacityMax;
    if (d.currentOccupancy !== undefined) updates.currentOccupancy = d.currentOccupancy;
    if (d.familiesCount !== undefined) updates.familiesCount = d.familiesCount;
    if (d.openForNewFamilies !== undefined) updates.openForNewFamilies = d.openForNewFamilies;
    if (d.contactName !== undefined) updates.contactName = d.contactName ?? "";
    if (d.contactPhone !== undefined) updates.contactPhone = d.contactPhone ?? "";
    if (d.contactPhoneVisible !== undefined) updates.contactPhoneVisible = d.contactPhoneVisible;
    if (d.currentNeeds !== undefined) updates.currentNeeds = d.currentNeeds;
    if (d.lastUpdatedByName !== undefined) updates.lastUpdatedByName = d.lastUpdatedByName;
    if (d.status !== undefined) {
      updates.status = d.status;
      if (d.status === "verified") updates.verifiedAt = new Date();
    }

    const [row] = await db
      .update(sheltersTable)
      .set(updates)
      .where(eq(sheltersTable.id, req.params.id as string))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.json(toAdmin(row));
  },
);

// PATCH /api/shelters/:id/needs — admin only
router.patch(
  "/:id/needs",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = needsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const d = parsed.data;
    const updates: Record<string, unknown> = {
      currentNeeds: d.currentNeeds,
      updatedAt: new Date(),
    };
    if (d.currentOccupancy !== undefined) updates.currentOccupancy = d.currentOccupancy;
    if (d.familiesCount !== undefined) updates.familiesCount = d.familiesCount;
    if (d.openForNewFamilies !== undefined) updates.openForNewFamilies = d.openForNewFamilies;
    if (d.lastUpdatedByName !== undefined) updates.lastUpdatedByName = d.lastUpdatedByName;

    const [row] = await db
      .update(sheltersTable)
      .set(updates)
      .where(eq(sheltersTable.id, req.params.id as string))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.json(toAdmin(row));
  },
);

// DELETE /api/shelters/:id — admin
router.delete(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const result = await db
      .delete(sheltersTable)
      .where(eq(sheltersTable.id, req.params.id as string))
      .returning({ id: sheltersTable.id });
    if (result.length === 0) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.status(204).end();
  },
);

export default router;
