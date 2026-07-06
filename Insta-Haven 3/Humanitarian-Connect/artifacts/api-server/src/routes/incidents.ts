import { Router } from "express";
import { z } from "zod/v4";
import { and, desc, eq, gte, lte, inArray, sql } from "drizzle-orm";
import {
  db,
  incidentsTable,
  activityLogsTable,
  INCIDENT_KINDS,
  INCIDENT_SEVERITIES,
  INCIDENT_SOURCES,
  INCIDENT_STATUSES,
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
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

const submitSchema = z.object({
  kindKey: z.enum(INCIDENT_KINDS).default("other"),
  titleAr: z.string().trim().min(2).max(200),
  descriptionAr: z.string().max(4000).default(""),
  descriptionEn: z.string().max(4000).optional().nullable(),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  locationName: z.string().trim().max(200).default(""),
  governorate: z.string().trim().min(1).max(60),
  area: z.string().trim().max(120).optional().nullable(),
  occurredAt: z.string().datetime().optional(),
  severity: z.enum(INCIDENT_SEVERITIES).default("moderate"),
  reporterName: z.string().trim().max(120).optional().nullable(),
  reporterContact: z.string().trim().max(120).optional().nullable(),
  // Comma-separated multi-URL. Validate EACH entry's scheme: a single
  // javascript:/data:/vbscript:/file: entry stored here would later render as
  // an <a href> in the admin moderation queue (stored XSS → token theft), so
  // we reject the whole submission (400) if any entry is unsafe.
  evidenceUrls: z
    .string()
    .max(2000)
    .refine(
      (v) => v.split(",").every((entry) => isSafeUrlOrPath(entry.trim())),
      URL_SAFETY_MESSAGE,
    )
    .optional()
    .nullable(),
  witnessCount: z.number().int().min(1).max(10000).default(1),
  sourceKey: z.enum(INCIDENT_SOURCES).default("witness"),
});

const statusUpdateSchema = z.object({
  status: z.enum(INCIDENT_STATUSES),
  note: z.string().trim().max(500).default(""),
});

type Row = typeof incidentsTable.$inferSelect;

// Public lat/lng are coarsened to 2 decimals (~1.1 km grid) so a witness
// cannot be re-identified from a precise pin. Trust Room "data handling"
// list states this guarantee — the implementation lives here.
function fuzzCoord(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === "string" ? Number(v) : v;
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
}

function toPublic(row: Row) {
  return {
    id: row.id,
    kindKey: row.kindKey,
    titleAr: row.titleAr,
    descriptionAr: row.descriptionAr,
    descriptionEn: row.descriptionEn,
    lat: fuzzCoord(row.lat),
    lng: fuzzCoord(row.lng),
    locationName: row.locationName,
    governorate: row.governorate,
    area: row.area,
    occurredAt: row.occurredAt.toISOString(),
    severity: row.severity,
    evidenceUrls: row.evidenceUrls,
    witnessCount: row.witnessCount,
    sourceKey: row.sourceKey,
    status: row.status,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toAdmin(row: Row) {
  return {
    ...toPublic(row),
    // Admins/moderators see precise coordinates for verification work; the
    // public surface (toPublic) keeps them coarsened.
    lat: row.lat !== null && row.lat !== undefined ? Number(row.lat) : null,
    lng: row.lng !== null && row.lng !== undefined ? Number(row.lng) : null,
    reporterName: row.reporterName,
    reporterContact: row.reporterContact,
    verifiedByUserId: row.verifiedByUserId,
    updatedAt: row.updatedAt.toISOString(),
  };
}

// POST /api/incidents — public, rate-limited
router.post("/", publicWriteLimiter, async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const id = generateId();
  await db.insert(incidentsTable).values({
    id,
    kindKey: d.kindKey,
    titleAr: d.titleAr,
    descriptionAr: d.descriptionAr ?? "",
    descriptionEn: d.descriptionEn ?? null,
    lat: d.lat !== null && d.lat !== undefined ? String(d.lat) : null,
    lng: d.lng !== null && d.lng !== undefined ? String(d.lng) : null,
    locationName: d.locationName ?? "",
    governorate: d.governorate,
    area: d.area ?? null,
    occurredAt: d.occurredAt ? new Date(d.occurredAt) : new Date(),
    severity: d.severity,
    reporterName: d.reporterName ?? null,
    reporterContact: d.reporterContact ?? null,
    evidenceUrls: d.evidenceUrls ?? null,
    witnessCount: d.witnessCount,
    sourceKey: d.sourceKey,
    status: "pending",
  });
  logger.info({ incidentId: id }, "incident_submitted");
  // Surface this on the public Trust Room feed (action verb only, no PII).
  // We deliberately do NOT log reporter name, contact, lat/lng, or description.
  try {
    await db.insert(activityLogsTable).values({
      id: generateId(),
      action: "incident_submitted",
      description: `Eyewitness incident received (kind=${d.kindKey}, severity=${d.severity})`,
    });
  } catch (err) {
    logger.warn({ err, incidentId: id }, "incident_submitted_activity_log_failed");
  }
  res.status(201).json({
    id,
    message: {
      ar: "تم استلام البلاغ. سيتم التحقّق منه قبل النشر. شكرًا لشهادتك.",
      en: "Report received. It will be verified before being published. Thank you for your witness.",
    },
  });
});

// GET /api/incidents/admin/pending — admin moderation queue
router.get(
  "/admin/pending",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (_req, res) => {
    const rows = await db
      .select()
      .from(incidentsTable)
      .where(inArray(incidentsTable.status, ["pending", "disputed"]))
      .orderBy(desc(incidentsTable.createdAt))
      .limit(500);
    res.json({ entries: rows.map(toAdmin) });
  },
);

// GET /api/incidents/admin/all — admin sees all (optional helper)
router.get(
  "/admin/all",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const status = (req.query.status as string | undefined) ?? "all";
    const allowed = new Set([...INCIDENT_STATUSES, "all"]);
    if (!allowed.has(status)) {
      res.status(400).json({ error: "InvalidStatus" });
      return;
    }
    const where =
      status === "all" ? undefined : eq(incidentsTable.status, status);
    const rows = await db
      .select()
      .from(incidentsTable)
      .where(where)
      .orderBy(desc(incidentsTable.createdAt))
      .limit(500);
    res.json({ entries: rows.map(toAdmin) });
  },
);

// GET /api/incidents — public list
router.get("/", publicReadLimiter, async (req, res) => {
  const gov = (req.query.governorate as string | undefined)?.trim() ?? "";
  const kind = (req.query.kind as string | undefined)?.trim() ?? "";
  const severity = (req.query.severity as string | undefined)?.trim() ?? "";
  const dateFrom = (req.query.dateFrom as string | undefined)?.trim() ?? "";
  const dateTo = (req.query.dateTo as string | undefined)?.trim() ?? "";
  const statusParam = (req.query.status as string | undefined)?.trim() ?? "verified";
  const page = Math.max(1, Number.parseInt((req.query.page as string) ?? "1", 10) || 1);
  const pageSize = Math.min(
    200,
    Math.max(1, Number.parseInt((req.query.pageSize as string) ?? "100", 10) || 100),
  );

  // Public never sees pending/false
  const publicVisible = ["verified", "disputed"];
  const statusList = publicVisible.includes(statusParam) ? [statusParam] : ["verified"];

  const conds = [inArray(incidentsTable.status, statusList)];
  if (gov) conds.push(eq(incidentsTable.governorate, gov));
  if (kind && (INCIDENT_KINDS as readonly string[]).includes(kind)) {
    conds.push(eq(incidentsTable.kindKey, kind));
  }
  if (severity && (INCIDENT_SEVERITIES as readonly string[]).includes(severity)) {
    conds.push(eq(incidentsTable.severity, severity));
  }
  if (dateFrom) {
    const d = new Date(dateFrom);
    if (!Number.isNaN(d.getTime())) conds.push(gte(incidentsTable.occurredAt, d));
  }
  if (dateTo) {
    const d = new Date(dateTo);
    if (!Number.isNaN(d.getTime())) conds.push(lte(incidentsTable.occurredAt, d));
  }
  const where = and(...conds);

  const totalRow = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(incidentsTable)
    .where(where);
  const total = Number(totalRow[0]?.c ?? 0);

  const rows = await db
    .select()
    .from(incidentsTable)
    .where(where)
    .orderBy(desc(incidentsTable.occurredAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  res.json({ total, page, pageSize, entries: rows.map(toPublic) });
});

// GET /api/incidents/:id — public detail
router.get("/:id", publicReadLimiter, async (req, res) => {
  const [row] = await db
    .select()
    .from(incidentsTable)
    .where(eq(incidentsTable.id, req.params.id))
    .limit(1);
  if (!row || row.status === "pending" || row.status === "false") {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  res.json(toPublic(row));
});

// PATCH /api/incidents/:id/status — admin only
router.patch(
  "/:id/status",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const { user } = req as AuthedRequest;
    const updates: Record<string, unknown> = {
      status: parsed.data.status,
      updatedAt: new Date(),
    };
    if (parsed.data.status === "verified" || parsed.data.status === "disputed" || parsed.data.status === "false") {
      updates.verifiedAt = new Date();
      updates.verifiedByUserId = user.id;
    }
    const [row] = await db
      .update(incidentsTable)
      .set(updates)
      .where(eq(incidentsTable.id, req.params.id))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    // Persist the moderation action (the wired-but-never-emitted
    // incident_status_changed) so the Trust Room review rollups populate, and
    // keep the moderator's note in admin-only metadata (description stays PII-free).
    try {
      await db.insert(activityLogsTable).values({
        id: generateId(),
        action: "incident_status_changed",
        description: `Incident marked ${parsed.data.status}`,
        actorId: user.id,
        actorName: user.name,
        metadata: JSON.stringify({ incidentId: row.id, status: parsed.data.status, note: parsed.data.note || undefined }),
      });
    } catch (err) {
      logger.warn({ err, incidentId: row.id }, "incident_status_changed_activity_log_failed");
    }
    logger.info({ incidentId: row.id, actorId: user.id, status: parsed.data.status }, "incident_status_changed");
    res.json(toAdmin(row));
  },
);

// DELETE /api/incidents/:id — admin only
router.delete(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const result = await db
      .delete(incidentsTable)
      .where(eq(incidentsTable.id, req.params.id))
      .returning({ id: incidentsTable.id });
    if (result.length === 0) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.status(204).end();
  },
);

export default router;
