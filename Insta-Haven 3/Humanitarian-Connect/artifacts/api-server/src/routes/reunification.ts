import { Router } from "express";
import { z } from "zod/v4";
import { and, desc, eq, or, sql } from "drizzle-orm";
import {
  db,
  missingPersonsTable,
  caseEventsTable,
  REUNIFICATION_ENTRY_TYPES,
  REUNIFICATION_AGE_RANGES,
  REUNIFICATION_GENDERS,
  REUNIFICATION_RELATIONS,
  REUNIFICATION_STATUSES,
} from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth.js";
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

const adminLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const createSchema = z.object({
  entryType: z.enum(REUNIFICATION_ENTRY_TYPES),
  subjectName: z.string().trim().min(1).max(255),
  subjectAgeRange: z.enum(REUNIFICATION_AGE_RANGES).default("unknown"),
  subjectGender: z.enum(REUNIFICATION_GENDERS).default("unknown"),
  lastKnownGov: z.string().trim().max(100).default(""),
  lastKnownArea: z.string().trim().max(255).default(""),
  lastSeenDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  relation: z.enum(REUNIFICATION_RELATIONS).default("other"),
  contactName: z.string().trim().max(255).default(""),
  contactPhone: z.string().trim().max(50).default(""),
  contactPhoneVisible: z.boolean().default(false),
  additionalInfo: z.string().max(2000).default(""),
});

type Row = typeof missingPersonsTable.$inferSelect;

function format(row: Row, includePhone: boolean) {
  const phoneVisible = row.contactPhoneVisible;
  return {
    id: row.id,
    entryType: row.entryType,
    subjectName: row.subjectName,
    subjectAgeRange: row.subjectAgeRange,
    subjectGender: row.subjectGender,
    lastKnownGov: row.lastKnownGov,
    lastKnownArea: row.lastKnownArea,
    lastSeenDate: row.lastSeenDate,
    relation: row.relation,
    contactName: row.contactName,
    contactPhone: includePhone || phoneVisible ? row.contactPhone : "",
    contactPhoneVisible: phoneVisible,
    additionalInfo: row.additionalInfo,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// POST /api/reunification/entries — public submission
router.post("/entries", writeLimiter, async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const data = parsed.data;
  const id = generateId();
  const [row] = await db
    .insert(missingPersonsTable)
    .values({
      id,
      entryType: data.entryType,
      subjectName: data.subjectName,
      subjectAgeRange: data.subjectAgeRange,
      subjectGender: data.subjectGender,
      lastKnownGov: data.lastKnownGov ?? "",
      lastKnownArea: data.lastKnownArea ?? "",
      lastSeenDate: data.lastSeenDate ?? null,
      relation: data.relation,
      contactName: data.contactName ?? "",
      contactPhone: data.contactPhone ?? "",
      contactPhoneVisible: data.contactPhoneVisible,
      additionalInfo: data.additionalInfo ?? "",
      status: "open",
    })
    .returning();
  logger.info({ entryId: id, entryType: data.entryType }, "reunification_entry_created");
  res.status(201).json(format(row, false));
});

const listQuerySchema = z.object({
  q: z.string().trim().optional(),
  entryType: z.enum(REUNIFICATION_ENTRY_TYPES).optional(),
  gov: z.string().trim().optional(),
  relation: z.enum(REUNIFICATION_RELATIONS).optional(),
  ageRange: z.enum(REUNIFICATION_AGE_RANGES).optional(),
  status: z.enum(REUNIFICATION_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
});

async function findMatchSuggestions(
  source: Row,
  limit = 3,
): Promise<Row[]> {
  const oppositeType =
    source.entryType === "looking_for" ? "i_am_here" : "looking_for";
  const term = source.subjectName.toLowerCase();
  const conds = [
    eq(missingPersonsTable.entryType, oppositeType),
    eq(missingPersonsTable.status, "open"),
    or(
      sql`lower(${missingPersonsTable.subjectName}) ilike ${"%" + term + "%"}`,
      and(
        source.lastKnownGov
          ? eq(missingPersonsTable.lastKnownGov, source.lastKnownGov)
          : sql`false`,
        source.subjectAgeRange && source.subjectAgeRange !== "unknown"
          ? eq(missingPersonsTable.subjectAgeRange, source.subjectAgeRange)
          : sql`false`,
      ),
    ),
  ];
  const rows = await db
    .select()
    .from(missingPersonsTable)
    .where(and(...conds))
    .orderBy(desc(missingPersonsTable.createdAt))
    .limit(limit);
  return rows;
}

// Batched match-suggestion lookup for a whole page of "looking_for" sources.
// Replaces the former per-row query (up to `pageSize` DB round-trips per list
// request) with a SINGLE, trgm-index-backed candidate fetch, then distributes
// to each source in memory applying the EXACT same predicate + per-source limit
// as findMatchSuggestions. Preserves the list's match-count badge and the
// per-source top-N ordering (createdAt desc). Only handles looking_for → i_am_here
// (the sole direction the list uses); the detail endpoint keeps the single-row path.
async function findMatchSuggestionsBatch(
  sources: Row[],
  perSourceLimit = 3,
): Promise<Map<string, Row[]>> {
  const result = new Map<string, Row[]>();
  const lookingFor = sources.filter((s) => s.entryType === "looking_for");
  if (lookingFor.length === 0) return result;

  // One candidate pool: open "i_am_here" rows matching ANY source by name (trgm
  // ILIKE) OR by (gov, ageRange). Bounded so a pathological page can't pull the
  // whole table into memory — top-N by recency stays within this window.
  const nameConds = lookingFor.map(
    (s) => sql`lower(${missingPersonsTable.subjectName}) ilike ${"%" + s.subjectName.toLowerCase() + "%"}`,
  );
  const govAgeConds = lookingFor
    .filter((s) => s.lastKnownGov && s.subjectAgeRange && s.subjectAgeRange !== "unknown")
    .map((s) =>
      and(
        eq(missingPersonsTable.lastKnownGov, s.lastKnownGov),
        eq(missingPersonsTable.subjectAgeRange, s.subjectAgeRange),
      ),
    );

  const candidates = await db
    .select()
    .from(missingPersonsTable)
    .where(
      and(
        eq(missingPersonsTable.entryType, "i_am_here"),
        eq(missingPersonsTable.status, "open"),
        or(...nameConds, ...govAgeConds),
      ),
    )
    .orderBy(desc(missingPersonsTable.createdAt))
    .limit(500);

  // Distribute per source with the per-source predicate; candidates are already
  // createdAt-desc so the first N kept are the same top-N the per-row query gave.
  for (const s of lookingFor) {
    const term = s.subjectName.toLowerCase();
    const wantsGovAge = !!s.lastKnownGov && !!s.subjectAgeRange && s.subjectAgeRange !== "unknown";
    const matches: Row[] = [];
    for (const c of candidates) {
      const nameHit = c.subjectName.toLowerCase().includes(term);
      const govAgeHit =
        wantsGovAge &&
        c.lastKnownGov === s.lastKnownGov &&
        c.subjectAgeRange === s.subjectAgeRange;
      if (nameHit || govAgeHit) {
        matches.push(c);
        if (matches.length >= perSourceLimit) break;
      }
    }
    result.set(s.id, matches);
  }
  return result;
}

// GET /api/reunification/entries — public list with filters + match suggestions
router.get("/entries", readLimiter, async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const { q, entryType, gov, relation, ageRange, status, page, pageSize } = parsed.data;
  const where = [];
  if (entryType) where.push(eq(missingPersonsTable.entryType, entryType));
  if (gov) where.push(eq(missingPersonsTable.lastKnownGov, gov));
  if (relation) where.push(eq(missingPersonsTable.relation, relation));
  if (ageRange) where.push(eq(missingPersonsTable.subjectAgeRange, ageRange));
  where.push(eq(missingPersonsTable.status, status ?? "open"));
  if (q && q.length > 0) {
    const term = q.toLowerCase();
    where.push(
      sql`lower(${missingPersonsTable.subjectName}) ilike ${"%" + term + "%"}`,
    );
  }

  const offset = (page - 1) * pageSize;
  const rows = await db
    .select()
    .from(missingPersonsTable)
    .where(and(...where))
    .orderBy(desc(missingPersonsTable.createdAt))
    .limit(pageSize)
    .offset(offset);

  const totalRow = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(missingPersonsTable)
    .where(and(...where));
  const total = Number(totalRow[0]?.c ?? 0);

  // Batched match lookup: one candidate query for the whole page instead of one
  // per looking_for row (former up-to-pageSize N+1). Same predicate, same badge.
  const matchesBySource = await findMatchSuggestionsBatch(rows, 3);
  const entries = rows.map((r) => {
    const base = format(r, false);
    const matchSuggestions =
      r.entryType === "looking_for"
        ? (matchesBySource.get(r.id) ?? []).map((m) => format(m, false))
        : [];
    return { ...base, matchSuggestions };
  });

  res.json({ entries, page, pageSize, total });
});

// GET /api/reunification/entries/:id — public detail (only OPEN entries; closed/matched are private)
router.get("/entries/:id", readLimiter, async (req, res) => {
  const [row] = await db
    .select()
    .from(missingPersonsTable)
    .where(eq(missingPersonsTable.id, String(req.params.id)))
    .limit(1);
  if (!row || row.status !== "open") {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  const matches = await findMatchSuggestions(row, 5);
  res.json({
    ...format(row, false),
    matchSuggestions: matches.map((m) => format(m, false)),
  });
});

// POST /api/reunification/entries/:id/close — admin marks closed/matched
const closeSchema = z.object({
  status: z.enum(["closed", "matched"]).default("closed"),
});

router.post(
  "/entries/:id/close",
  adminLimiter,
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = closeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const [row] = await db
      .update(missingPersonsTable)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(missingPersonsTable.id, String(req.params.id)))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const trackingCode = `REU-${row.id.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
    try {
      await db.insert(caseEventsTable).values({
        id: generateId(),
        trackingCode,
        kind: parsed.data.status === "matched" ? "match_found" : "status_change",
        titleAr:
          parsed.data.status === "matched"
            ? "تم العثور على تطابق محتمل لإدخالك"
            : "تم إغلاق إدخال لمّ الشمل",
        titleEn:
          parsed.data.status === "matched"
            ? "Possible match found for your entry"
            : "Reunification entry closed",
        bodyAr: "",
        bodyEn: "",
      });
    } catch (err) {
      logger.error({ err }, "case_event_insert_failed_reunification");
    }
    res.json(format(row, true));
  },
);

// DELETE /api/reunification/entries/:id — admin delete
router.delete(
  "/entries/:id",
  adminLimiter,
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const result = await db
      .delete(missingPersonsTable)
      .where(eq(missingPersonsTable.id, String(req.params.id)))
      .returning({ id: missingPersonsTable.id });
    if (result.length === 0) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.status(204).end();
  },
);

export default router;
