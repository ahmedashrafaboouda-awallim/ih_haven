import { Router } from "express";
import { z } from "zod/v4";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  db,
  medicalEvacuationsTable,
  caseEventsTable,
  MEDEVAC_GENDERS,
  MEDEVAC_INJURY_TYPES,
  MEDEVAC_URGENCY_LEVELS,
  MEDEVAC_BORDERS,
  MEDEVAC_STATUSES,
} from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
import rateLimit from "express-rate-limit";
import { pushToTrackingCode } from "../lib/pushNotify.js";

const router = Router();

const publicReadLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const publicWriteLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const TRACKING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0, 1
function generateTrackingCode(): string {
  let s = "MED-";
  for (let i = 0; i < 6; i += 1) {
    s += TRACKING_ALPHABET[Math.floor(Math.random() * TRACKING_ALPHABET.length)];
  }
  return s;
}

async function generateUniqueTrackingCode(): Promise<string> {
  for (let i = 0; i < 8; i += 1) {
    const code = generateTrackingCode();
    const [existing] = await db
      .select({ id: medicalEvacuationsTable.id })
      .from(medicalEvacuationsTable)
      .where(eq(medicalEvacuationsTable.trackingCode, code))
      .limit(1);
    if (!existing) return code;
  }
  throw new Error("Could not generate unique tracking code");
}

const createSchema = z.object({
  patientName: z.string().trim().min(1).max(255),
  patientAge: z.number().int().min(0).max(130).nullable().optional(),
  patientGender: z.enum(MEDEVAC_GENDERS).default("unknown"),
  injuryType: z.enum(MEDEVAC_INJURY_TYPES).default("other"),
  injuryDescription: z.string().trim().min(3).max(4000),
  urgencyLevel: z.enum(MEDEVAC_URGENCY_LEVELS),
  currentLocation: z.string().trim().min(1).max(255),
  currentLocationGov: z.string().trim().min(1).max(100),
  contactPhone: z.string().trim().min(4).max(50),
  companionInfo: z.string().trim().max(255).default(""),
  needsBorder: z.enum(MEDEVAC_BORDERS).default("either"),
  requiresPediatric: z.boolean().default(false),
});

const updateSchema = z.object({
  status: z.enum(MEDEVAC_STATUSES).optional(),
  // Treat an empty string as "unassign" (null) rather than letting it through
  // to the DB, where it would violate the assigned_to_user_id FK with a 500.
  assignedToUserId: z
    .string()
    .max(36)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
  internalNotes: z.string().max(8000).optional(),
  declineReason: z.string().max(4000).optional(),
});

function adminFormat(row: typeof medicalEvacuationsTable.$inferSelect) {
  return {
    id: row.id,
    trackingCode: row.trackingCode,
    patientName: row.patientName,
    patientAge: row.patientAge,
    patientGender: row.patientGender,
    injuryType: row.injuryType,
    injuryDescription: row.injuryDescription,
    urgencyLevel: row.urgencyLevel,
    currentLocation: row.currentLocation,
    currentLocationGov: row.currentLocationGov,
    contactPhone: row.contactPhone,
    companionInfo: row.companionInfo,
    needsBorder: row.needsBorder,
    requiresPediatric: row.requiresPediatric,
    status: row.status,
    assignedToUserId: row.assignedToUserId,
    internalNotes: row.internalNotes,
    declineReason: row.declineReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// POST / — public, anonymous intake.
router.post("/", publicWriteLimiter, async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const data = parsed.data;
  try {
    const id = generateId();
    const trackingCode = await generateUniqueTrackingCode();
    await db.insert(medicalEvacuationsTable).values({
      id,
      trackingCode,
      patientName: data.patientName,
      patientAge: data.patientAge ?? null,
      patientGender: data.patientGender,
      injuryType: data.injuryType,
      injuryDescription: data.injuryDescription,
      urgencyLevel: data.urgencyLevel,
      currentLocation: data.currentLocation,
      currentLocationGov: data.currentLocationGov,
      contactPhone: data.contactPhone,
      companionInfo: data.companionInfo ?? "",
      needsBorder: data.needsBorder,
      requiresPediatric: data.requiresPediatric,
      status: "submitted",
    });
    logger.info(
      { medevacId: id, trackingCode, urgency: data.urgencyLevel },
      "medical_evacuation_submitted",
    );
    res.status(201).json({
      id,
      trackingCode,
      message: {
        ar: "تم استلام طلب الإخلاء الطبي. احفظ رمز التتبع واستخدمه لمتابعة الحالة. سنتواصل معك على الرقم المُقدَّم.",
        en: "Your medical evacuation request was received. Save the tracking code and use it to follow the status. We will contact you on the phone you provided.",
      },
    });
  } catch (err) {
    logger.error({ err }, "medical_evacuation_submit_failed");
    res.status(500).json({ error: "SubmitFailed", message: "Could not submit request." });
  }
});

// GET /track/:trackingCode — public, minimal status only.
router.get("/track/:trackingCode", publicReadLimiter, async (req, res) => {
  const code = String(req.params.trackingCode || "").trim().toUpperCase();
  if (!code) {
    res.status(400).json({ error: "InvalidCode" });
    return;
  }
  const [row] = await db
    .select({
      trackingCode: medicalEvacuationsTable.trackingCode,
      status: medicalEvacuationsTable.status,
      urgencyLevel: medicalEvacuationsTable.urgencyLevel,
      patientName: medicalEvacuationsTable.patientName,
      declineReason: medicalEvacuationsTable.declineReason,
      updatedAt: medicalEvacuationsTable.updatedAt,
    })
    .from(medicalEvacuationsTable)
    .where(eq(medicalEvacuationsTable.trackingCode, code))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  const firstName = (row.patientName ?? "").trim().split(/\s+/)[0] ?? "";
  const payload: Record<string, unknown> = {
    trackingCode: row.trackingCode,
    status: row.status,
    urgencyLevel: row.urgencyLevel,
    patientFirstName: firstName,
    lastUpdated: row.updatedAt.toISOString(),
  };
  if (row.status === "declined" && row.declineReason) {
    payload.declineReason = row.declineReason;
  }
  res.json(payload);
});

// GET /stats — admin overview.
router.get(
  "/stats",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (_req, res) => {
    const rows = await db.execute(sql`
      SELECT status, urgency_level, COUNT(*)::int AS c
      FROM medical_evacuations
      GROUP BY status, urgency_level
    `);
    const matrix: Array<{ status: string; urgencyLevel: string; count: number }> = (rows.rows as Array<{
      status: string;
      urgency_level: string;
      c: number | string;
    }>).map((r) => ({
      status: r.status,
      urgencyLevel: r.urgency_level,
      count: Number(r.c),
    }));
    const pendingStatuses = new Set(["submitted", "reviewing", "awaiting_coord"]);
    const pendingByUrgency: Record<string, number> = { critical: 0, severe: 0, urgent: 0 };
    const totalsByStatus: Record<string, number> = {};
    for (const m of matrix) {
      totalsByStatus[m.status] = (totalsByStatus[m.status] ?? 0) + m.count;
      if (pendingStatuses.has(m.status) && m.urgencyLevel in pendingByUrgency) {
        pendingByUrgency[m.urgencyLevel] += m.count;
      }
    }
    res.json({ matrix, pendingByUrgency, totalsByStatus });
  },
);

// GET / — admin list, sorted by urgency then oldest first.
router.get(
  "/",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const urgency = typeof req.query.urgency === "string" ? req.query.urgency : undefined;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = 50;
    const offset = (page - 1) * limit;

    const where = [];
    if (status && (MEDEVAC_STATUSES as readonly string[]).includes(status)) {
      where.push(eq(medicalEvacuationsTable.status, status));
    }
    if (urgency && (MEDEVAC_URGENCY_LEVELS as readonly string[]).includes(urgency)) {
      where.push(eq(medicalEvacuationsTable.urgencyLevel, urgency));
    }

    // urgency_level: critical=1, severe=2, urgent=3 — order ASC for highest first.
    const urgencyOrder = sql`CASE ${medicalEvacuationsTable.urgencyLevel}
      WHEN 'critical' THEN 1
      WHEN 'severe' THEN 2
      WHEN 'urgent' THEN 3
      ELSE 99 END`;

    const rows = await db
      .select()
      .from(medicalEvacuationsTable)
      .where(where.length ? and(...where) : undefined)
      .orderBy(asc(urgencyOrder), asc(medicalEvacuationsTable.createdAt))
      .limit(limit)
      .offset(offset);

    const totalRow = await db
      .select({ c: sql<number>`COUNT(*)::int` })
      .from(medicalEvacuationsTable)
      .where(where.length ? and(...where) : undefined);
    const total = Number(totalRow[0]?.c ?? 0);

    res.json({
      items: rows.map(adminFormat),
      page,
      limit,
      total,
    });
  },
);

// GET /:id — admin detail.
router.get(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const [row] = await db
      .select()
      .from(medicalEvacuationsTable)
      .where(eq(medicalEvacuationsTable.id, req.params.id))
      .limit(1);
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.json(adminFormat(row));
  },
);

// PATCH /:id — admin update.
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
    const data = parsed.data;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (data.status !== undefined) update.status = data.status;
    if (data.assignedToUserId !== undefined) update.assignedToUserId = data.assignedToUserId;
    if (data.internalNotes !== undefined) update.internalNotes = data.internalNotes;
    if (data.declineReason !== undefined) update.declineReason = data.declineReason;

    const [existing] = await db
      .select({ status: medicalEvacuationsTable.status, trackingCode: medicalEvacuationsTable.trackingCode })
      .from(medicalEvacuationsTable)
      .where(eq(medicalEvacuationsTable.id, req.params.id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: "NotFound" });
      return;
    }

    const isTransition =
      data.status !== undefined && data.status !== existing.status;

    // Row UPDATE + status_change case-event insert run inside one transaction
    // with a status-equality CAS, so a concurrent admin PATCH that already
    // moved the row cannot be silently overwritten and the timeline event is
    // emitted at most once per real transition. The CAS pins the status we
    // read above; if it changed underneath us, .returning() is empty and we
    // surface 409. The push is a network side-effect and stays outside the
    // transaction — it fires only after a confirmed transition commits.
    const result = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(medicalEvacuationsTable)
        .set(update)
        .where(
          and(
            eq(medicalEvacuationsTable.id, req.params.id),
            eq(medicalEvacuationsTable.status, existing.status),
          ),
        )
        .returning();
      if (!row) return null;

      // Insert the timeline event only when .returning() confirms a real
      // status transition, using the actual prior status for the 'from'.
      if (isTransition && data.status !== undefined) {
        const STATUS_AR: Record<string, string> = {
          submitted: "تم الاستلام",
          reviewing: "قيد المراجعة الطبية",
          awaiting_coord: "بانتظار التنسيق على المعبر",
          in_transit: "في طريقه للإخلاء",
          completed: "تم الإخلاء",
          declined: "لم يُقبل الطلب",
        };
        const STATUS_EN: Record<string, string> = {
          submitted: "Submitted",
          reviewing: "Under medical review",
          awaiting_coord: "Awaiting border coordination",
          in_transit: "In transit",
          completed: "Evacuation completed",
          declined: "Request not accepted",
        };
        const titleAr = `تحديث حالة الإخلاء: ${STATUS_AR[data.status] ?? data.status}`;
        const titleEn = `Evacuation status: ${STATUS_EN[data.status] ?? data.status}`;
        const bodyAr =
          data.status === "declined" && data.declineReason ? data.declineReason : "";
        const bodyEn =
          data.status === "declined" && data.declineReason ? data.declineReason : "";
        await tx.insert(caseEventsTable).values({
          id: generateId(),
          trackingCode: existing.trackingCode,
          kind: "status_change",
          titleAr,
          titleEn,
          bodyAr,
          bodyEn,
        });
        return { row, push: { titleAr, titleEn, bodyAr, bodyEn } };
      }
      return { row, push: null as null | { titleAr: string; titleEn: string; bodyAr: string; bodyEn: string } };
    });

    if (!result) {
      res.status(409).json({
        error: "Conflict",
        message: {
          ar: "تغيّرت حالة الطلب قبل تنفيذ الإجراء. أعِد التحميل.",
          en: "Request state changed before the action ran. Reload and retry.",
        },
      });
      return;
    }

    // Push notification fires only after the transition commits; failures are
    // non-fatal and never block the response.
    if (result.push) {
      try {
        await pushToTrackingCode(existing.trackingCode, {
          titleAr: result.push.titleAr,
          titleEn: result.push.titleEn,
          bodyAr: result.push.bodyAr,
          bodyEn: result.push.bodyEn,
          url: `/medical-evacuation/track/${existing.trackingCode}`,
        });
      } catch (err) {
        logger.warn({ err }, "push_notify_failed_medevac");
      }
    }

    res.json(adminFormat(result.row));
  },
);

// DELETE /:id — admin delete.
router.delete(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const result = await db
      .delete(medicalEvacuationsTable)
      .where(eq(medicalEvacuationsTable.id, req.params.id))
      .returning({ id: medicalEvacuationsTable.id });
    if (result.length === 0) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.status(204).end();
  },
);

export default router;
