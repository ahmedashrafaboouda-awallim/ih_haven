import { Router } from "express";
import rateLimit from "express-rate-limit";
import { db, respondersTable, activityLogsTable } from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";
import { requireAuth, requirePermission, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { buildResponderProfileUrl } from "../lib/notifications.js";
import { enqueueAuditAlert } from "../lib/jobs.js";
import { logger } from "../lib/logger.js";
import { buildResponderSlug } from "../lib/responderSlug.js";

const OWNER_SCOPED_ROLES = new Set(["org_admin", "volunteer_coordinator"]);
function scopeToOwner(actor: AuthedRequest["user"]) {
  return OWNER_SCOPED_ROLES.has(actor.role) ? actor.id : null;
}

const router = Router();

const ALLOWED_TYPES = new Set(["ngo", "clinic", "shelter_provider", "food_provider", "volunteer", "donor", "other"]);
const ALLOWED_GOVS = new Set(["North Gaza", "Gaza City", "Central Gaza", "Khan Yunis", "Rafah"]);
const INSTITUTIONAL_TYPES = new Set(["ngo", "clinic", "shelter_provider", "food_provider"]);
const ALLOWED_SUPPORT = new Set(["medical", "food", "water", "shelter", "clothing", "psychosocial", "financial", "transport"]);

const publicDirectoryLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests", message: "Too many requests. Please slow down." },
});

function formatResponder(r: typeof respondersTable.$inferSelect) {
  return {
    ...r,
    coverageAreas: JSON.parse(r.coverageAreas || "[]") as string[],
    supportTypes: JSON.parse(r.supportTypes || "[]") as string[],
    slug: buildResponderSlug(r.name, r.id),
  };
}

router.get("/public", publicDirectoryLimiter, async (req, res) => {
  const { type, governorate, support } = req.query as Record<string, string>;
  if (type && !ALLOWED_TYPES.has(type)) {
    res.status(400).json({ error: "BadRequest", message: "Invalid type" });
    return;
  }
  if (governorate && !ALLOWED_GOVS.has(governorate)) {
    res.status(400).json({ error: "BadRequest", message: "Invalid governorate" });
    return;
  }
  if (support && !ALLOWED_SUPPORT.has(support)) {
    res.status(400).json({ error: "BadRequest", message: "Invalid support" });
    return;
  }
  const conditions = [eq(respondersTable.isActive, true)];
  if (type) conditions.push(eq(respondersTable.type, type));
  const rows = await db.select().from(respondersTable).where(and(...conditions));
  const formatted = rows
    .map((r) => {
      const coverageAreas = JSON.parse(r.coverageAreas || "[]") as string[];
      const supportTypes = JSON.parse(r.supportTypes || "[]") as string[];
      return {
        id: r.id,
        slug: buildResponderSlug(r.name, r.id),
        name: r.name,
        type: r.type,
        coverageAreas,
        supportTypes,
        contactEmail: r.isEmailPublic ? r.contactEmail : null,
        contactPhone: r.isPhonePublic ? r.contactPhone : null,
      };
    })
    .filter((r) => !governorate || r.coverageAreas.includes(governorate))
    .filter((r) => !support || r.supportTypes.includes(support));
  res.set("Cache-Control", "public, max-age=60");
  res.json(formatted);
});

// Aggregated (governorate × support type) coverage counts for the public
// /services heatmap. This is the small payload sibling of GET /public so the
// heatmap can render without pulling the full directory down — important for
// beneficiaries on weak connections as the verified-partner list grows.
//
// Counts only include `isActive = true` rows. An optional ?type filter
// narrows the matrix to a single responder type so the page can keep its
// existing "type filter narrows the heatmap" behavior.
//
// `totalsByType` always reflects per-type totals over the FULL active
// directory regardless of ?type — the page's type filter dropdown needs
// global counts so labels like "NGO (5)" stay accurate after a type has
// already been selected.
//
// Same Cache-Control + public rate limiter as GET /public so cache +
// abuse-protection match.
router.get("/public/coverage", publicDirectoryLimiter, async (req, res) => {
  const { type } = req.query as Record<string, string>;
  if (type && !ALLOWED_TYPES.has(type)) {
    res.status(400).json({ error: "BadRequest", message: "Invalid type" });
    return;
  }
  // Pull the full active directory in a single query and apply the optional
  // ?type filter only when accumulating the matrix. This keeps totalsByType
  // global (so the dropdown counts stay accurate) while still letting the
  // matrix narrow to the requested type.
  const rows = await db
    .select({
      type: respondersTable.type,
      coverageAreas: respondersTable.coverageAreas,
      supportTypes: respondersTable.supportTypes,
    })
    .from(respondersTable)
    .where(eq(respondersTable.isActive, true));

  const matrix: Record<string, Record<string, number>> = {};
  for (const g of ALLOWED_GOVS) {
    matrix[g] = {};
    for (const s of ALLOWED_SUPPORT) matrix[g][s] = 0;
  }
  let max = 0;
  const totalsByType: Record<string, number> = { all: 0 };
  for (const t of ALLOWED_TYPES) totalsByType[t] = 0;

  for (const r of rows) {
    totalsByType.all += 1;
    if (totalsByType[r.type] !== undefined) totalsByType[r.type] += 1;
    if (type && r.type !== type) continue;
    let areas: string[] = [];
    let supports: string[] = [];
    try {
      areas = JSON.parse(r.coverageAreas || "[]") as string[];
      supports = JSON.parse(r.supportTypes || "[]") as string[];
    } catch {
      // Treat unparseable rows as having no coverage rather than 500ing
      // the public heatmap. Bad rows simply contribute zero to the matrix.
      continue;
    }
    for (const g of areas) {
      const row = matrix[g];
      if (!row) continue;
      for (const s of supports) {
        if (row[s] === undefined) continue;
        row[s] += 1;
        if (row[s] > max) max = row[s];
      }
    }
  }

  res.set("Cache-Control", "public, max-age=60");
  res.json({ matrix, max, totalsByType });
});

// Aggregate of (governorate × support type) cells with the fewest active
// responders (the same population the public /services directory labels as
// "verified providers" — `isActive` is the listed-in-directory flag). Used
// by the admin dashboard to surface "priority outreach" recruitment signals
// — combinations with zero active providers are highlighted as urgent gaps
// so admins can proactively recruit partners instead of waiting for
// beneficiaries to report empty results on /services.
//
// We deliberately reuse the same governorate / support-type axes as the
// public coverage heatmap on /services (driven by ALLOWED_GOVS and
// ALLOWED_SUPPORT) so admin and beneficiary views stay consistent.
router.get("/coverage-gaps", requireAuth, requirePermission("responders:read"), async (req, res) => {
  const limitRaw = req.query.limit;
  let limit = 5;
  if (typeof limitRaw === "string" && limitRaw.length > 0) {
    // Strict integer parsing: parseInt is too permissive ("5abc" → 5,
    // "1.5" → 1). Require the whole string to be digits (with optional
    // leading + sign) so the contract matches the OpenAPI integer type.
    if (!/^\+?\d+$/.test(limitRaw)) {
      res.status(400).json({ error: "BadRequest", message: "limit must be an integer between 1 and 50" });
      return;
    }
    const parsed = Number.parseInt(limitRaw, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 50) {
      res.status(400).json({ error: "BadRequest", message: "limit must be an integer between 1 and 50" });
      return;
    }
    limit = parsed;
  }

  // Project only the columns this handler actually reads (coverageAreas +
  // supportTypes for the matrix; row count for totalActiveResponders) instead
  // of SELECT *, so less data crosses the wire as the active directory grows.
  // Mirrors the projection used by the GET /public/coverage sibling above.
  const rows = await db
    .select({
      coverageAreas: respondersTable.coverageAreas,
      supportTypes: respondersTable.supportTypes,
    })
    .from(respondersTable)
    .where(eq(respondersTable.isActive, true));
  const matrix = new Map<string, number>();
  const cellKey = (gov: string, support: string) => `${gov}\u0000${support}`;
  for (const gov of ALLOWED_GOVS) {
    for (const support of ALLOWED_SUPPORT) matrix.set(cellKey(gov, support), 0);
  }
  for (const r of rows) {
    let coverageAreas: string[] = [];
    let supportTypes: string[] = [];
    try { coverageAreas = JSON.parse(r.coverageAreas || "[]"); } catch { coverageAreas = []; }
    try { supportTypes = JSON.parse(r.supportTypes || "[]"); } catch { supportTypes = []; }
    for (const gov of coverageAreas) {
      if (!ALLOWED_GOVS.has(gov)) continue;
      for (const support of supportTypes) {
        if (!ALLOWED_SUPPORT.has(support)) continue;
        const key = cellKey(gov, support);
        matrix.set(key, (matrix.get(key) ?? 0) + 1);
      }
    }
  }
  const cells: Array<{ governorate: string; support: string; count: number; isZero: boolean }> = [];
  for (const [key, count] of matrix.entries()) {
    const sep = key.indexOf("\u0000");
    cells.push({
      governorate: key.slice(0, sep),
      support: key.slice(sep + 1),
      count,
      isZero: count === 0,
    });
  }
  // Lowest coverage first; for stable display, tiebreak by governorate then
  // support so the same gaps land in the same slots between requests.
  cells.sort((a, b) => {
    if (a.count !== b.count) return a.count - b.count;
    if (a.governorate !== b.governorate) return a.governorate.localeCompare(b.governorate);
    return a.support.localeCompare(b.support);
  });
  const topGaps = cells.slice(0, limit);
  const totalCells = ALLOWED_GOVS.size * ALLOWED_SUPPORT.size;
  const zeroCells = cells.filter((c) => c.isZero).length;
  res.json({
    generatedAt: new Date().toISOString(),
    totalActiveResponders: rows.length,
    totalCells,
    zeroCoverageCells: zeroCells,
    gaps: topGaps,
  });
});

router.get("/", requireAuth, requirePermission("responders:read"), async (req, res) => {
  const { active, type } = req.query as Record<string, string>;
  const actor = (req as AuthedRequest).user;
  const ownerId = scopeToOwner(actor);
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 200);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  const conditions = [];
  if (active !== undefined) conditions.push(eq(respondersTable.isActive, active === "true"));
  if (type) conditions.push(eq(respondersTable.type, type));
  if (ownerId) conditions.push(eq(respondersTable.userId, ownerId));

  const rows = conditions.length > 0
    ? await db.select().from(respondersTable).where(and(...conditions)).orderBy(desc(respondersTable.createdAt)).limit(limit).offset(offset)
    : await db.select().from(respondersTable).orderBy(desc(respondersTable.createdAt)).limit(limit).offset(offset);

  const inactiveIds = rows.filter((r) => !r.isActive).map((r) => r.id);
  const selfDeactivatedAtById = inactiveIds.length > 0
    ? await getSelfDeactivatedResponderIds(inactiveIds)
    : new Map<string, Date>();

  res.json(rows.map((r) => {
    const at = !r.isActive ? selfDeactivatedAtById.get(r.id) ?? null : null;
    return {
      ...formatResponder(r),
      selfDeactivated: at !== null,
      selfDeactivatedAt: at ? at.toISOString() : null,
    };
  }));
});

// Returns a map keyed by responderId for the subset of `responderIds` whose
// latest self-toggle activity log is `responder_self_deactivated` (so they're
// inactive *because* they deactivated themselves, not because an admin never
// activated them). The value is the `created_at` of that latest
// `responder_self_deactivated` row, used by admins to see how long a partner
// has been offline.
async function getSelfDeactivatedResponderIds(responderIds: string[]): Promise<Map<string, Date>> {
  if (responderIds.length === 0) return new Map();
  const idList = sql.join(responderIds.map((id) => sql`${id}`), sql`, `);
  const rows = await db.execute(sql`
    SELECT DISTINCT ON ((metadata::jsonb)->>'responderId')
      (metadata::jsonb)->>'responderId' AS responder_id,
      action,
      created_at
    FROM activity_logs
    WHERE action IN ('responder_self_deactivated', 'responder_self_reactivated')
      AND (metadata::jsonb)->>'responderId' IN (${idList})
    ORDER BY (metadata::jsonb)->>'responderId', created_at DESC
  `);
  const result = new Map<string, Date>();
  for (const row of rows.rows as Array<{ responder_id: string; action: string; created_at: string | Date }>) {
    if (row.action === "responder_self_deactivated") {
      const at = row.created_at instanceof Date ? row.created_at : new Date(row.created_at);
      result.set(row.responder_id, at);
    }
  }
  return result;
}

export { getSelfDeactivatedResponderIds };

router.post("/", requireAuth, requireRole("super_admin"), async (req, res) => {
  const body = req.body;
  if (!body.name || !body.type || !body.contactName || !body.contactPhone) {
    res.status(400).json({ error: "Bad Request", message: "Missing required fields" });
    return;
  }
  // Required fields must be strings — a truthy non-string (number/object) would
  // otherwise throw on .trim() below and 500 the request.
  if (
    typeof body.name !== "string" ||
    typeof body.type !== "string" ||
    typeof body.contactName !== "string" ||
    typeof body.contactPhone !== "string"
  ) {
    res.status(400).json({ error: "Bad Request", message: "name, type, contactName, contactPhone must be strings" });
    return;
  }
  const now = new Date();
  const id = generateId();
  const institutionalDefault = INSTITUTIONAL_TYPES.has(body.type);
  await db.insert(respondersTable).values({
    id,
    name: body.name.trim().slice(0, 255),
    type: body.type,
    coverageAreas: JSON.stringify(Array.isArray(body.coverageAreas) ? body.coverageAreas : []),
    supportTypes: JSON.stringify(Array.isArray(body.supportTypes) ? body.supportTypes : []),
    contactName: body.contactName.trim().slice(0, 255),
    contactEmail: body.contactEmail ? String(body.contactEmail).trim().slice(0, 255) : null,
    contactPhone: body.contactPhone.trim().slice(0, 50),
    isActive: body.isActive !== false,
    isPhonePublic: typeof body.isPhonePublic === "boolean" ? body.isPhonePublic : institutionalDefault,
    isEmailPublic: typeof body.isEmailPublic === "boolean" ? body.isEmailPublic : institutionalDefault,
    createdAt: now,
    updatedAt: now,
  });
  const [created] = await db.select().from(respondersTable).where(eq(respondersTable.id, id)).limit(1);
  res.status(201).json(formatResponder(created!));
});

router.get("/me", requireAuth, requirePermission("responders:read"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const [r] = await db.select().from(respondersTable).where(eq(respondersTable.userId, actor.id)).limit(1);
  if (!r) {
    res.status(404).json({ error: "Not Found", message: "No responder listing linked to this account" });
    return;
  }
  res.json(formatResponder(r));
});

router.patch("/me", requireAuth, requirePermission("responders:write"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const body = req.body;
  const [existing] = await db.select().from(respondersTable).where(eq(respondersTable.userId, actor.id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Not Found", message: "No responder listing linked to this account" });
    return;
  }
  if (body.type !== undefined && !ALLOWED_TYPES.has(body.type)) {
    res.status(400).json({ error: "BadRequest", message: "Invalid type" });
    return;
  }
  if (body.coverageAreas !== undefined) {
    if (!Array.isArray(body.coverageAreas) || body.coverageAreas.some((g: unknown) => typeof g !== "string" || !ALLOWED_GOVS.has(g))) {
      res.status(400).json({ error: "BadRequest", message: "Invalid coverageAreas" });
      return;
    }
  }
  if (body.supportTypes !== undefined) {
    if (!Array.isArray(body.supportTypes) || body.supportTypes.some((s: unknown) => typeof s !== "string" || !ALLOWED_SUPPORT.has(s))) {
      res.status(400).json({ error: "BadRequest", message: "Invalid supportTypes" });
      return;
    }
  }
  const now = new Date();
  const updates: Partial<typeof respondersTable.$inferInsert> = { updatedAt: now };
  if (body.name !== undefined) updates.name = String(body.name).trim();
  if (body.type !== undefined) updates.type = body.type;
  if (body.coverageAreas !== undefined) updates.coverageAreas = JSON.stringify(body.coverageAreas);
  if (body.supportTypes !== undefined) updates.supportTypes = JSON.stringify(body.supportTypes);
  if (body.contactName !== undefined) updates.contactName = String(body.contactName).trim();
  if (body.contactEmail !== undefined) updates.contactEmail = body.contactEmail || null;
  if (body.contactPhone !== undefined) updates.contactPhone = String(body.contactPhone).trim();
  if (body.isActive !== undefined) updates.isActive = !!body.isActive;
  if (typeof body.isPhonePublic === "boolean") updates.isPhonePublic = body.isPhonePublic;
  if (typeof body.isEmailPublic === "boolean") updates.isEmailPublic = body.isEmailPublic;

  await db.update(respondersTable).set(updates).where(eq(respondersTable.id, existing.id));

  const visibilityChanges: Array<{ field: "isPhonePublic" | "isEmailPublic"; from: boolean; to: boolean }> = [];
  if (body.isPhonePublic !== undefined && !!body.isPhonePublic !== existing.isPhonePublic) {
    visibilityChanges.push({ field: "isPhonePublic", from: existing.isPhonePublic, to: !!body.isPhonePublic });
  }
  if (body.isEmailPublic !== undefined && !!body.isEmailPublic !== existing.isEmailPublic) {
    visibilityChanges.push({ field: "isEmailPublic", from: existing.isEmailPublic, to: !!body.isEmailPublic });
  }
  for (const change of visibilityChanges) {
    const label = change.field === "isPhonePublic" ? "phone" : "email";
    const verb = change.to ? "made public" : "hidden from public directory";
    await db.insert(activityLogsTable).values({
      id: generateId(),
      action: "responder_contact_visibility_changed",
      description: `${actor?.name ?? "Partner"} ${verb} the ${label} of responder "${existing.name}"`,
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? null,
      metadata: JSON.stringify({
        responderId: existing.id,
        responderName: existing.name,
        field: change.field,
        from: change.from,
        to: change.to,
        self: true,
      }),
      createdAt: now,
    });
  }

  if (body.isActive !== undefined && !!body.isActive !== existing.isActive) {
    const becomingActive = !!body.isActive;
    await db.insert(activityLogsTable).values({
      id: generateId(),
      action: becomingActive ? "responder_self_reactivated" : "responder_self_deactivated",
      description: `${actor?.name ?? "Partner"} ${becomingActive ? "reactivated" : "deactivated"} their own listing "${existing.name}"`,
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? null,
      metadata: JSON.stringify({
        responderId: existing.id,
        responderName: existing.name,
        from: existing.isActive,
        to: becomingActive,
        self: true,
      }),
      createdAt: now,
    });

    // Only fire an admin alert when an *active* listing is taken offline.
    // Re-activations (off → on) are routine and don't create the
    // time-sensitive coverage gap the alert exists to surface, so they're
    // intentionally silent. The alert reuses the per-event audit-alert
    // subscription mechanism (`audit_alert:responder_self_deactivated`) so
    // admins can opt out without disabling other audit alerts.
    if (!becomingActive && existing.isActive) {
      enqueueAuditAlert({
        action: "responder_self_deactivated",
        description: `${actor?.name ?? "Partner"} took their listing "${existing.name}" offline`,
        actorId: actor?.id ?? null,
        actorName: actor?.name ?? null,
        targetUserId: actor?.id ?? null,
        targetUserEmail: actor?.email ?? null,
        targetUserName: actor?.name ?? null,
        occurredAt: now,
        details: {
          responderId: existing.id,
          responderName: existing.name,
          contactName: existing.contactName,
          contactEmail: existing.contactEmail ?? "(not provided)",
          contactPhone: existing.contactPhone,
          profileUrl: buildResponderProfileUrl(),
        },
      }).catch((err) => {
        logger.error(
          { err, responderId: existing.id },
          "Failed to send audit alert for partner self-deactivation",
        );
      });
    }
  }

  const [updated] = await db.select().from(respondersTable).where(eq(respondersTable.id, existing.id)).limit(1);
  res.json(formatResponder(updated!));
});

router.get("/:id", requireAuth, requirePermission("responders:read"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const ownerId = scopeToOwner(actor);
  const [r] = await db.select().from(respondersTable).where(eq(respondersTable.id, String(req.params.id))).limit(1);
  if (!r || (ownerId && r.userId !== ownerId)) {
    res.status(404).json({ error: "Not Found", message: "Responder not found" });
    return;
  }
  res.json(formatResponder(r));
});

router.patch("/:id", requireAuth, requirePermission("responders:write"), async (req, res) => {
  const id = String(req.params.id);
  const body = req.body;
  const actor = (req as AuthedRequest).user;
  const ownerId = scopeToOwner(actor);
  const [existing] = await db.select().from(respondersTable).where(eq(respondersTable.id, id)).limit(1);
  if (!existing || (ownerId && existing.userId !== ownerId)) {
    res.status(404).json({ error: "Not Found", message: "Responder not found" });
    return;
  }
  // Validate exactly as PATCH /me — these values feed a PUBLIC heatmap, so a bad
  // type or a non-array / non-allow-listed coverageAreas/supportTypes must be
  // rejected (400) rather than persisted and later crash the public read.
  if (body.type !== undefined && !ALLOWED_TYPES.has(body.type)) {
    res.status(400).json({ error: "BadRequest", message: "Invalid type" });
    return;
  }
  if (body.coverageAreas !== undefined) {
    if (!Array.isArray(body.coverageAreas) || body.coverageAreas.some((g: unknown) => typeof g !== "string" || !ALLOWED_GOVS.has(g))) {
      res.status(400).json({ error: "BadRequest", message: "Invalid coverageAreas" });
      return;
    }
  }
  if (body.supportTypes !== undefined) {
    if (!Array.isArray(body.supportTypes) || body.supportTypes.some((s: unknown) => typeof s !== "string" || !ALLOWED_SUPPORT.has(s))) {
      res.status(400).json({ error: "BadRequest", message: "Invalid supportTypes" });
      return;
    }
  }
  const now = new Date();
  const updates: Partial<typeof respondersTable.$inferInsert> = { updatedAt: now };
  if (body.name !== undefined) updates.name = String(body.name).trim().slice(0, 255);
  if (body.type !== undefined) updates.type = body.type;
  if (body.coverageAreas !== undefined) updates.coverageAreas = JSON.stringify(body.coverageAreas);
  if (body.supportTypes !== undefined) updates.supportTypes = JSON.stringify(body.supportTypes);
  if (body.contactName !== undefined) updates.contactName = String(body.contactName).trim().slice(0, 255);
  if (body.contactEmail !== undefined) updates.contactEmail = String(body.contactEmail).trim().slice(0, 255);
  if (body.contactPhone !== undefined) updates.contactPhone = String(body.contactPhone).trim().slice(0, 50);
  if (body.isActive !== undefined) updates.isActive = body.isActive;
  if (typeof body.isPhonePublic === "boolean") updates.isPhonePublic = body.isPhonePublic;
  if (typeof body.isEmailPublic === "boolean") updates.isEmailPublic = body.isEmailPublic;

  await db.update(respondersTable).set(updates).where(eq(respondersTable.id, id));

  const visibilityChanges: Array<{ field: "isPhonePublic" | "isEmailPublic"; from: boolean; to: boolean }> = [];
  if (body.isPhonePublic !== undefined && !!body.isPhonePublic !== existing.isPhonePublic) {
    visibilityChanges.push({ field: "isPhonePublic", from: existing.isPhonePublic, to: !!body.isPhonePublic });
  }
  if (body.isEmailPublic !== undefined && !!body.isEmailPublic !== existing.isEmailPublic) {
    visibilityChanges.push({ field: "isEmailPublic", from: existing.isEmailPublic, to: !!body.isEmailPublic });
  }
  for (const change of visibilityChanges) {
    const label = change.field === "isPhonePublic" ? "phone" : "email";
    const verb = change.to ? "made public" : "hidden from public directory";
    await db.insert(activityLogsTable).values({
      id: generateId(),
      action: "responder_contact_visibility_changed",
      description: `${actor?.name ?? "Admin"} ${verb} the ${label} of responder "${existing.name}"`,
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? null,
      metadata: JSON.stringify({
        responderId: id,
        responderName: existing.name,
        field: change.field,
        from: change.from,
        to: change.to,
      }),
      createdAt: now,
    });
  }

  const [updated] = await db.select().from(respondersTable).where(eq(respondersTable.id, id)).limit(1);
  res.json(formatResponder(updated!));
});

export default router;
