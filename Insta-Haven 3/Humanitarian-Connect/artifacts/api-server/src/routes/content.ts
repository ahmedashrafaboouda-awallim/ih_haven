import { Router } from "express";
import rateLimit from "express-rate-limit";
import { db, siteContentTable, SITE_CONTENT_KEYS } from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import {
  requireAuth,
  requireRole,
  type AuthedRequest,
} from "../middlewares/auth.js";

const ALLOWED_KEYS = new Set<string>(SITE_CONTENT_KEYS);

const router = Router();

const readLimiter = rateLimit({ windowMs: 60_000, max: 300 });
const writeLimiter = rateLimit({ windowMs: 60_000, max: 60 });

const CONTENT_ROLES = [
  "super_admin",
  "org_admin",
  "content_writer",
] as const;

const blockBodySchema = z.object({
  titleAr: z.string().trim().max(500).optional(),
  titleEn: z.string().trim().max(500).optional(),
  bodyAr: z.string().trim().max(10_000).optional(),
  bodyEn: z.string().trim().max(10_000).optional(),
  isActive: z.boolean().optional(),
  metadata: z.string().trim().max(2000).optional(),
});

// GET /api/content/blocks — public, returns all active blocks
router.get("/blocks", readLimiter, async (req, res) => {
  try {
    const blocks = await db.select().from(siteContentTable);
    res.json({ blocks });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch content blocks");
    res.status(500).json({ error: "Failed to fetch content blocks" });
  }
});

// GET /api/content/blocks/:key — public, returns single block
router.get("/blocks/:key", readLimiter, async (req, res) => {
  try {
    const rows = await db
      .select()
      .from(siteContentTable)
      .where(eq(siteContentTable.key, req.params.key))
      .limit(1);
    if (!rows.length) {
      res.status(404).json({ error: "Block not found" });
      return;
    }
    res.json({ block: rows[0] });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch content block");
    res.status(500).json({ error: "Failed to fetch content block" });
  }
});

// PATCH /api/content/blocks/:key — protected, updates a content block
router.patch(
  "/blocks/:key",
  writeLimiter,
  requireAuth,
  requireRole(...CONTENT_ROLES),
  async (req: AuthedRequest, res) => {
    const parsed = blockBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
      return;
    }

    const key = req.params.key;
    if (!ALLOWED_KEYS.has(key)) {
      res.status(400).json({ error: "Unknown content key" });
      return;
    }
    const data = parsed.data;

    try {
      const existing = await db
        .select()
        .from(siteContentTable)
        .where(eq(siteContentTable.key, key))
        .limit(1);

      const now = new Date();
      const update: Record<string, unknown> = {
        updatedById: req.user.id,
        updatedAt: now,
      };
      if (data.titleAr !== undefined) update.titleAr = data.titleAr;
      if (data.titleEn !== undefined) update.titleEn = data.titleEn;
      if (data.bodyAr !== undefined) update.bodyAr = data.bodyAr;
      if (data.bodyEn !== undefined) update.bodyEn = data.bodyEn;
      if (data.isActive !== undefined) update.isActive = data.isActive;
      if (data.metadata !== undefined) update.metadata = data.metadata;

      if (existing.length === 0) {
        await db.insert(siteContentTable).values({
          key,
          type: "text",
          titleAr: data.titleAr ?? "",
          titleEn: data.titleEn ?? "",
          bodyAr: data.bodyAr ?? "",
          bodyEn: data.bodyEn ?? "",
          isActive: data.isActive ?? false,
          metadata: data.metadata,
          updatedById: req.user.id,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await db
          .update(siteContentTable)
          .set(update)
          .where(eq(siteContentTable.key, key));
      }

      const rows = await db
        .select()
        .from(siteContentTable)
        .where(eq(siteContentTable.key, key))
        .limit(1);

      res.json({ block: rows[0] });
    } catch (err) {
      req.log?.error({ err }, "Failed to update content block");
      res.status(500).json({ error: "Failed to update content block" });
    }
  },
);

export default router;
