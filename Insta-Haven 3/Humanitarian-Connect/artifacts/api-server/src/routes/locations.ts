import { Router } from "express";
import { z } from "zod/v4";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  db,
  serviceLocationsTable,
  SERVICE_LOCATION_TYPES,
  SERVICE_LOCATION_STATUSES,
  type ServiceLocationStatus,
  type ServiceLocationType,
} from "@workspace/db";
import { requireAuth, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
import rateLimit from "express-rate-limit";

const router = Router();

const publicLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const upsertSchema = z.object({
  nameAr: z.string().trim().min(1).max(255),
  nameEn: z.string().trim().min(1).max(255),
  type: z.enum(SERVICE_LOCATION_TYPES),
  governorate: z.string().trim().min(1).max(100),
  area: z.string().trim().max(255).default(""),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  status: z.enum(SERVICE_LOCATION_STATUSES).default("unknown"),
  notesAr: z.string().max(2000).default(""),
  notesEn: z.string().max(2000).default(""),
  contactPhone: z.string().max(50).default(""),
  openingHoursAr: z.string().max(255).default(""),
});

function formatLocation(row: typeof serviceLocationsTable.$inferSelect) {
  return {
    id: row.id,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    type: row.type as ServiceLocationType,
    governorate: row.governorate,
    area: row.area,
    lat: row.lat,
    lng: row.lng,
    status: row.status as ServiceLocationStatus,
    notesAr: row.notesAr,
    notesEn: row.notesEn,
    contactPhone: row.contactPhone,
    openingHoursAr: row.openingHoursAr,
    lastVerifiedAt: row.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// GET /api/locations  — public, filterable directory.
router.get("/", publicLimiter, async (req, res) => {
  const { governorate, type, status } = req.query as Record<string, string | undefined>;
  const where = [];
  if (governorate && typeof governorate === "string") where.push(eq(serviceLocationsTable.governorate, governorate));
  if (type && (SERVICE_LOCATION_TYPES as readonly string[]).includes(type)) {
    where.push(eq(serviceLocationsTable.type, type));
  }
  if (status && (SERVICE_LOCATION_STATUSES as readonly string[]).includes(status)) {
    where.push(eq(serviceLocationsTable.status, status));
  }
  const rows = await db
    .select()
    .from(serviceLocationsTable)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(serviceLocationsTable.lastVerifiedAt), desc(serviceLocationsTable.updatedAt))
    .limit(500);
  res.json({ locations: rows.map(formatLocation) });
});

// POST /api/locations  — admin create.
router.post(
  "/",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = upsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const id = generateId();
    const { user } = req as AuthedRequest;
    const data = parsed.data;
    const [row] = await db
      .insert(serviceLocationsTable)
      .values({
        id,
        nameAr: data.nameAr,
        nameEn: data.nameEn,
        type: data.type,
        governorate: data.governorate,
        area: data.area ?? "",
        lat: data.lat ?? null,
        lng: data.lng ?? null,
        status: data.status,
        notesAr: data.notesAr ?? "",
        notesEn: data.notesEn ?? "",
        contactPhone: data.contactPhone ?? "",
        openingHoursAr: data.openingHoursAr ?? "",
        createdById: user.id,
        lastVerifiedAt: new Date(),
        lastVerifiedById: user.id,
      })
      .returning();
    logger.info({ locationId: id, actorId: user.id }, "service_location_created");
    res.status(201).json(formatLocation(row));
  },
);

// PATCH /api/locations/:id — admin update.
router.patch(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = upsertSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const data = parsed.data;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    for (const k of [
      "nameAr",
      "nameEn",
      "type",
      "governorate",
      "area",
      "lat",
      "lng",
      "status",
      "notesAr",
      "notesEn",
      "contactPhone",
      "openingHoursAr",
    ] as const) {
      if (k in data) update[k] = (data as Record<string, unknown>)[k];
    }
    const [row] = await db
      .update(serviceLocationsTable)
      .set(update)
      .where(eq(serviceLocationsTable.id, req.params.id))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.json(formatLocation(row));
  },
);

// POST /api/locations/:id/verify — admin re-verifies the freshness stamp.
router.post(
  "/:id/verify",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const [row] = await db
      .update(serviceLocationsTable)
      .set({
        lastVerifiedAt: new Date(),
        lastVerifiedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(serviceLocationsTable.id, req.params.id))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.json(formatLocation(row));
  },
);

// DELETE /api/locations/:id — admin delete.
router.delete(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const result = await db
      .delete(serviceLocationsTable)
      .where(eq(serviceLocationsTable.id, req.params.id))
      .returning({ id: serviceLocationsTable.id });
    if (result.length === 0) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.status(204).end();
  },
);

export default router;
