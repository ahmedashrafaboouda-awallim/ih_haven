import { Router } from "express";
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, crisisEventsTable, CRISIS_KINDS } from "@workspace/db";
import { requireAuth, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { crisisAwareLimiter } from "../lib/crisis-aware-limiter.js";
import { clearCrisisCache } from "../lib/crisis-mode.js";
import { publishEvent } from "../lib/events.js";

const router: Router = Router();

const readLimiter = crisisAwareLimiter({ baseMax: 120 });
const writeLimiter = crisisAwareLimiter({ baseMax: 20 });

router.get("/", readLimiter, async (req, res) => {
  try {
    const rows = await db
      .select()
      .from(crisisEventsTable)
      .where(eq(crisisEventsTable.isActive, true))
      .orderBy(desc(crisisEventsTable.severity), desc(crisisEventsTable.startedAt))
      .limit(50);
    res.json({ events: rows });
  } catch (err) {
    req.log?.error({ err }, "Failed to list crises");
    res.status(500).json({ error: "Failed to list crises" });
  }
});

const updateCrisisSchema = z.object({
  severity: z.number().int().min(1).max(5).optional(),
  headlineAr: z.string().trim().min(2).max(500).optional(),
  headlineEn: z.string().trim().min(2).max(500).optional(),
  isActive: z.boolean().optional(),
});

router.patch(
  "/:slug",
  requireAuth,
  requireRole("super_admin"),
  writeLimiter,
  async (req: AuthedRequest, res) => {
    const parsed = updateCrisisSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
      return;
    }
    try {
      const slug = String(req.params.slug || "").toLowerCase();
      const result = await db
        .update(crisisEventsTable)
        .set({
          ...(parsed.data.severity !== undefined && { severity: parsed.data.severity }),
          ...(parsed.data.headlineAr !== undefined && { headlineAr: parsed.data.headlineAr }),
          ...(parsed.data.headlineEn !== undefined && { headlineEn: parsed.data.headlineEn }),
          ...(parsed.data.isActive !== undefined && {
            isActive: parsed.data.isActive,
            ...(parsed.data.isActive === false && { endedAt: new Date() }),
          }),
        })
        .where(eq(crisisEventsTable.slug, slug))
        .returning({ id: crisisEventsTable.id, severity: crisisEventsTable.severity, isActive: crisisEventsTable.isActive });
      const updated = result[0];
      if (!updated) {
        res.status(404).json({ error: "crisis_not_found" });
        return;
      }
      clearCrisisCache();
      publishEvent("crisis.updated", {
        slug,
        severity: updated.severity,
        isActive: updated.isActive,
      });
      res.json({ ok: true });
    } catch (err) {
      req.log?.error({ err }, "Failed to update crisis");
      res.status(500).json({ error: "Failed to update crisis" });
    }
  },
);

const createCrisisSchema = z.object({
  slug: z.string().min(2).max(80).regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/),
  kind: z.enum(CRISIS_KINDS).default("conflict"),
  regionAr: z.string().trim().min(1).max(200),
  regionEn: z.string().trim().min(1).max(200),
  headlineAr: z.string().trim().min(2).max(500),
  headlineEn: z.string().trim().min(2).max(500),
  severity: z.number().int().min(1).max(5).default(3),
  source: z.string().trim().max(80).default("manual"),
});

router.post(
  "/",
  requireAuth,
  requireRole("super_admin"),
  writeLimiter,
  async (req: AuthedRequest, res) => {
    const parsed = createCrisisSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
      return;
    }
    try {
      const id = randomUUID();
      await db.insert(crisisEventsTable).values({
        id,
        slug: parsed.data.slug.toLowerCase(),
        kind: parsed.data.kind,
        regionAr: parsed.data.regionAr,
        regionEn: parsed.data.regionEn,
        headlineAr: parsed.data.headlineAr,
        headlineEn: parsed.data.headlineEn,
        severity: parsed.data.severity,
        source: parsed.data.source,
        isActive: true,
      });
      // Bust the in-process cache so getCrisisRateMultiplier() reflects the
      // new sev immediately (next request will re-fetch from DB).
      clearCrisisCache();
      publishEvent("crisis.created", {
        slug: parsed.data.slug.toLowerCase(),
        severity: parsed.data.severity,
        regionEn: parsed.data.regionEn,
        regionAr: parsed.data.regionAr,
        headlineEn: parsed.data.headlineEn,
        headlineAr: parsed.data.headlineAr,
      });
      res.status(201).json({ id });
    } catch (err) {
      req.log?.error({ err }, "Failed to create crisis");
      res.status(500).json({ error: "Failed to create crisis" });
    }
  },
);

export default router;
