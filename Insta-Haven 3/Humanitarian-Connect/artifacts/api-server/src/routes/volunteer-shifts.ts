import { Router } from "express";
import { z } from "zod/v4";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import {
  db,
  volunteerShiftsTable,
  shiftSignupsTable,
  organizationMembersTable,
  organizationsTable,
  VOLUNTEER_SHIFT_STATUSES,
  VOLUNTEER_SHIFT_SKILLS,
  SHIFT_SIGNUP_STATUSES,
} from "@workspace/db";
import { requireAuth, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
import rateLimit from "express-rate-limit";

const router = Router();

const readLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const writeLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const signupLimiter = rateLimit({
  windowMs: 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

type ShiftRow = typeof volunteerShiftsTable.$inferSelect;
type SignupRow = typeof shiftSignupsTable.$inferSelect;

function parseSkills(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function toPublic(row: ShiftRow, confirmedCount: number) {
  return {
    id: row.id,
    orgName: row.orgName,
    titleAr: row.titleAr,
    titleEn: row.titleEn,
    locationName: row.locationName,
    governorate: row.governorate,
    area: row.area,
    lat: row.lat,
    lng: row.lng,
    startTime: row.startTime.toISOString(),
    endTime: row.endTime.toISOString(),
    capacity: row.capacity,
    descriptionAr: row.descriptionAr,
    descriptionEn: row.descriptionEn,
    skillsRequired: parseSkills(row.skillsRequired),
    status: row.status,
    confirmedCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAdmin(row: ShiftRow, confirmedCount: number) {
  return {
    ...toPublic(row, confirmedCount),
    orgUserId: row.orgUserId,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
  };
}

function adminSignup(row: SignupRow) {
  return {
    id: row.id,
    shiftId: row.shiftId,
    volunteerName: row.volunteerName,
    volunteerContact: row.volunteerContact,
    volunteerSkillNote: row.volunteerSkillNote,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const createSchema = z.object({
  orgName: z.string().trim().max(160).optional(),
  titleAr: z.string().trim().max(160).default(""),
  titleEn: z.string().trim().max(160).default(""),
  locationName: z.string().trim().max(160).default(""),
  governorate: z.string().trim().min(1).max(60),
  area: z.string().trim().max(120).default(""),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  capacity: z.number().int().min(1).max(1000).default(1),
  descriptionAr: z.string().max(4000).default(""),
  descriptionEn: z.string().max(4000).default(""),
  skillsRequired: z.array(z.enum(VOLUNTEER_SHIFT_SKILLS)).max(10).default([]),
  contactName: z.string().trim().max(120).default(""),
  contactPhone: z.string().trim().max(50).default(""),
});

const updateSchema = z.object({
  orgName: z.string().trim().max(160).optional(),
  titleAr: z.string().trim().max(160).optional(),
  titleEn: z.string().trim().max(160).optional(),
  locationName: z.string().trim().max(160).optional(),
  governorate: z.string().trim().max(60).optional(),
  area: z.string().trim().max(120).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  startTime: z.string().min(1).optional(),
  endTime: z.string().min(1).optional(),
  capacity: z.number().int().min(1).max(1000).optional(),
  descriptionAr: z.string().max(4000).optional(),
  descriptionEn: z.string().max(4000).optional(),
  skillsRequired: z.array(z.enum(VOLUNTEER_SHIFT_SKILLS)).max(10).optional(),
  contactName: z.string().trim().max(120).nullable().optional(),
  contactPhone: z.string().trim().max(50).nullable().optional(),
  status: z.enum(VOLUNTEER_SHIFT_STATUSES).optional(),
});

const signupSchema = z.object({
  volunteerName: z.string().trim().min(1).max(120),
  volunteerContact: z.string().trim().min(3).max(120),
  volunteerSkillNote: z.string().max(2000).optional(),
});

const signupUpdateSchema = z.object({
  status: z.enum(SHIFT_SIGNUP_STATUSES),
});

async function getConfirmedCounts(shiftIds: string[]) {
  const map = new Map<string, number>();
  for (const id of shiftIds) map.set(id, 0);
  if (shiftIds.length === 0) return map;
  const rows = await db
    .select({
      shiftId: shiftSignupsTable.shiftId,
      c: sql<number>`count(*)::int`,
    })
    .from(shiftSignupsTable)
    .where(
      and(
        sql`${shiftSignupsTable.shiftId} = ANY(${shiftIds})`,
        eq(shiftSignupsTable.status, "confirmed"),
      ),
    )
    .groupBy(shiftSignupsTable.shiftId);
  for (const r of rows) {
    map.set(r.shiftId, Number(r.c));
  }
  return map;
}

function isAdmin(role: string): boolean {
  return role === "super_admin" || role === "org_admin";
}

// GET /api/volunteer-shifts — public list
router.get("/", readLimiter, async (req, res) => {
  const governorate = (req.query.governorate as string | undefined)?.trim();
  const skill = (req.query.skill as string | undefined)?.trim();
  const dateFrom = (req.query.dateFrom as string | undefined)?.trim();
  const dateTo = (req.query.dateTo as string | undefined)?.trim();
  const openOnlyRaw = (req.query.openOnly as string | undefined) ?? "";
  const openOnly = openOnlyRaw === "true" || openOnlyRaw === "1";
  const page = Math.max(1, Number.parseInt((req.query.page as string) ?? "1", 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt((req.query.pageSize as string) ?? "30", 10) || 30),
  );

  const conds = [] as ReturnType<typeof eq>[];
  if (governorate) conds.push(eq(volunteerShiftsTable.governorate, governorate));
  if (openOnly) conds.push(eq(volunteerShiftsTable.status, "open"));
  if (skill && (VOLUNTEER_SHIFT_SKILLS as readonly string[]).includes(skill)) {
    conds.push(sql`${volunteerShiftsTable.skillsRequired} ILIKE ${"%" + skill + "%"}` as unknown as ReturnType<typeof eq>);
  }
  if (dateFrom) {
    const d = new Date(dateFrom);
    if (!Number.isNaN(d.getTime())) conds.push(gte(volunteerShiftsTable.startTime, d));
  }
  if (dateTo) {
    const d = new Date(dateTo);
    if (!Number.isNaN(d.getTime())) conds.push(lte(volunteerShiftsTable.startTime, d));
  }

  const where = conds.length > 0 ? and(...conds) : undefined;

  const [{ c: total }] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(volunteerShiftsTable)
    .where(where);

  const rows = await db
    .select()
    .from(volunteerShiftsTable)
    .where(where)
    .orderBy(volunteerShiftsTable.startTime)
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const counts = await getConfirmedCounts(rows.map((r) => r.id));

  res.json({
    total: Number(total ?? 0),
    page,
    pageSize,
    entries: rows.map((r) => toPublic(r, counts.get(r.id) ?? 0)),
  });
});

// GET /api/volunteer-shifts/:id — public detail
router.get("/:id", readLimiter, async (req, res) => {
  const [row] = await db
    .select()
    .from(volunteerShiftsTable)
    .where(eq(volunteerShiftsTable.id, req.params.id as string))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  const counts = await getConfirmedCounts([row.id]);
  res.json(toPublic(row, counts.get(row.id) ?? 0));
});

const SHIFT_CREATOR_ROLES = new Set(["super_admin", "org_admin", "volunteer_coordinator"]);

// POST /api/volunteer-shifts — requires a volunteer management role
router.post("/", writeLimiter, requireAuth, async (req, res) => {
  const { user } = req as AuthedRequest;
  if (!SHIFT_CREATOR_ROLES.has(user.role)) {
    res.status(403).json({
      error: "Forbidden",
      message: "Only organization admins and volunteer coordinators can create volunteer shifts.",
    });
    return;
  }
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;

  // Derive the organizer name from the user's active org membership so it
  // reflects a vetted org profile rather than whatever the client sends.
  // super_admin may not have an org membership; we fall back to the request
  // body in that case (and require it to be present).
  let resolvedOrgName: string | undefined;
  if (user.role !== "super_admin") {
    const orgRows = await db
      .select({ nameEn: organizationsTable.nameEn, nameAr: organizationsTable.nameAr })
      .from(organizationMembersTable)
      .innerJoin(organizationsTable, eq(organizationMembersTable.organizationId, organizationsTable.id))
      .where(
        and(
          eq(organizationMembersTable.userId, user.id),
          eq(organizationMembersTable.status, "active"),
        ),
      )
      .orderBy(desc(organizationMembersTable.joinedAt))
      .limit(1);
    const orgRow = orgRows[0];
    if (!orgRow) {
      res.status(403).json({
        error: "Forbidden",
        message: "You must be an active member of a registered organization to create volunteer shifts.",
      });
      return;
    }
    resolvedOrgName = orgRow.nameEn || orgRow.nameAr || undefined;
  } else {
    resolvedOrgName = d.orgName?.trim();
  }

  if (!resolvedOrgName) {
    res.status(400).json({ error: "ValidationFailed", details: [{ message: "orgName is required" }] });
    return;
  }

  const start = new Date(d.startTime);
  const end = new Date(d.endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    res.status(400).json({ error: "ValidationFailed", details: [{ message: "Invalid start/end time" }] });
    return;
  }
  if (end <= start) {
    res.status(400).json({ error: "ValidationFailed", details: [{ message: "endTime must be after startTime" }] });
    return;
  }
  const id = generateId();
  await db.insert(volunteerShiftsTable).values({
    id,
    orgUserId: user.id,
    orgName: resolvedOrgName,
    titleAr: d.titleAr,
    titleEn: d.titleEn,
    locationName: d.locationName,
    governorate: d.governorate,
    area: d.area,
    lat: d.lat != null ? String(d.lat) : null,
    lng: d.lng != null ? String(d.lng) : null,
    startTime: start,
    endTime: end,
    capacity: d.capacity,
    descriptionAr: d.descriptionAr,
    descriptionEn: d.descriptionEn,
    skillsRequired: (d.skillsRequired ?? []).join(","),
    contactName: d.contactName || null,
    contactPhone: d.contactPhone || null,
    status: "open",
  });
  logger.info({ shiftId: id, actorId: user.id }, "volunteer_shift_created");
  res.status(201).json({
    id,
    message: {
      ar: "تم نشر النوبة بنجاح. سيتمكّن المتطوّعون من التسجيل.",
      en: "Shift published successfully. Volunteers can now sign up.",
    },
  });
});

// PATCH /api/volunteer-shifts/:id — owner OR admin
router.patch("/:id", requireAuth, async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const { user } = req as AuthedRequest;
  const [existing] = await db
    .select()
    .from(volunteerShiftsTable)
    .where(eq(volunteerShiftsTable.id, req.params.id as string))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  if (existing.orgUserId !== user.id && !isAdmin(user.role)) {
    res.status(403).json({ error: "Forbidden", message: "Only the owner or an admin can update this shift." });
    return;
  }
  const d = parsed.data;
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (d.orgName !== undefined) updates.orgName = d.orgName;
  if (d.titleAr !== undefined) updates.titleAr = d.titleAr;
  if (d.titleEn !== undefined) updates.titleEn = d.titleEn;
  if (d.locationName !== undefined) updates.locationName = d.locationName;
  if (d.governorate !== undefined) updates.governorate = d.governorate;
  if (d.area !== undefined) updates.area = d.area;
  if (d.lat !== undefined) updates.lat = d.lat != null ? String(d.lat) : null;
  if (d.lng !== undefined) updates.lng = d.lng != null ? String(d.lng) : null;
  if (d.startTime !== undefined) {
    const dt = new Date(d.startTime);
    if (Number.isNaN(dt.getTime())) {
      res.status(400).json({ error: "ValidationFailed", details: [{ message: "Invalid startTime" }] });
      return;
    }
    updates.startTime = dt;
  }
  if (d.endTime !== undefined) {
    const dt = new Date(d.endTime);
    if (Number.isNaN(dt.getTime())) {
      res.status(400).json({ error: "ValidationFailed", details: [{ message: "Invalid endTime" }] });
      return;
    }
    updates.endTime = dt;
  }
  if (d.capacity !== undefined) updates.capacity = d.capacity;
  if (d.descriptionAr !== undefined) updates.descriptionAr = d.descriptionAr;
  if (d.descriptionEn !== undefined) updates.descriptionEn = d.descriptionEn;
  if (d.skillsRequired !== undefined) updates.skillsRequired = d.skillsRequired.join(",");
  if (d.contactName !== undefined) updates.contactName = d.contactName ?? null;
  if (d.contactPhone !== undefined) updates.contactPhone = d.contactPhone ?? null;
  if (d.status !== undefined) updates.status = d.status;

  const [row] = await db
    .update(volunteerShiftsTable)
    .set(updates)
    .where(eq(volunteerShiftsTable.id, req.params.id as string))
    .returning();
  if (!row) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  const counts = await getConfirmedCounts([row.id]);
  res.json(toAdmin(row, counts.get(row.id) ?? 0));
});

// DELETE /api/volunteer-shifts/:id — owner OR admin
router.delete("/:id", requireAuth, async (req, res) => {
  const { user } = req as AuthedRequest;
  const [existing] = await db
    .select({ id: volunteerShiftsTable.id, orgUserId: volunteerShiftsTable.orgUserId })
    .from(volunteerShiftsTable)
    .where(eq(volunteerShiftsTable.id, req.params.id as string))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  if (existing.orgUserId !== user.id && !isAdmin(user.role)) {
    res.status(403).json({ error: "Forbidden", message: "Only the owner or an admin can delete this shift." });
    return;
  }
  await db.delete(volunteerShiftsTable).where(eq(volunteerShiftsTable.id, req.params.id as string));
  res.status(204).end();
});

// POST /api/volunteer-shifts/:id/signup — public, rate limited
router.post("/:id/signup", signupLimiter, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const [shift] = await db
    .select()
    .from(volunteerShiftsTable)
    .where(eq(volunteerShiftsTable.id, req.params.id as string))
    .limit(1);
  if (!shift) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  if (shift.status !== "open") {
    res.status(400).json({
      error: "ShiftNotOpen",
      message: { ar: "هذه النوبة لم تعد مفتوحة للتسجيل.", en: "This shift is no longer open for signups." },
    });
    return;
  }
  const d = parsed.data;
  const id = generateId();
  try {
    await db.insert(shiftSignupsTable).values({
      id,
      shiftId: shift.id,
      volunteerName: d.volunteerName,
      volunteerContact: d.volunteerContact,
      volunteerSkillNote: d.volunteerSkillNote ?? null,
      status: "pending",
    });
  } catch (err) {
    const e = err as { code?: string };
    if (e.code === "23505") {
      res.status(409).json({
        error: "DuplicateSignup",
        message: {
          ar: "لقد سجّلت سابقًا في هذه النوبة بنفس وسيلة التواصل.",
          en: "You have already signed up to this shift with the same contact.",
        },
      });
      return;
    }
    throw err;
  }
  logger.info({ shiftId: shift.id, signupId: id }, "shift_signup_received");
  res.status(201).json({
    id,
    message: {
      ar: "شكرًا. تم تسجيل تطوّعك. ستتلقّى تأكيدًا من الجهة المنظّمة.",
      en: "Thank you. Your signup is recorded. You will receive a confirmation from the organizer.",
    },
  });
});

// GET /api/volunteer-shifts/:id/signups — owner OR admin
router.get("/:id/signups", requireAuth, async (req, res) => {
  const { user } = req as AuthedRequest;
  const [shift] = await db
    .select({ id: volunteerShiftsTable.id, orgUserId: volunteerShiftsTable.orgUserId })
    .from(volunteerShiftsTable)
    .where(eq(volunteerShiftsTable.id, req.params.id as string))
    .limit(1);
  if (!shift) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  if (shift.orgUserId !== user.id && !isAdmin(user.role)) {
    res.status(403).json({ error: "Forbidden", message: "Only the owner or an admin can view signups." });
    return;
  }
  const rows = await db
    .select()
    .from(shiftSignupsTable)
    .where(eq(shiftSignupsTable.shiftId, shift.id))
    .orderBy(desc(shiftSignupsTable.createdAt))
    .limit(500);
  res.json({ entries: rows.map(adminSignup) });
});

// PATCH /api/volunteer-shifts/:id/signups/:signupId — owner OR admin
router.patch("/:id/signups/:signupId", requireAuth, async (req, res) => {
  const parsed = signupUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const { user } = req as AuthedRequest;
  const [shift] = await db
    .select({ id: volunteerShiftsTable.id, orgUserId: volunteerShiftsTable.orgUserId })
    .from(volunteerShiftsTable)
    .where(eq(volunteerShiftsTable.id, req.params.id as string))
    .limit(1);
  if (!shift) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  if (shift.orgUserId !== user.id && !isAdmin(user.role)) {
    res.status(403).json({ error: "Forbidden", message: "Only the owner or an admin can update signups." });
    return;
  }
  const [row] = await db
    .update(shiftSignupsTable)
    .set({ status: parsed.data.status, updatedAt: new Date() })
    .where(
      and(
        eq(shiftSignupsTable.id, req.params.signupId as string),
        eq(shiftSignupsTable.shiftId, shift.id),
      ),
    )
    .returning();
  if (!row) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  logger.info(
    { shiftId: shift.id, signupId: row.id, actorId: user.id, status: row.status },
    "shift_signup_status_updated",
  );
  res.json(adminSignup(row));
});

export default router;
