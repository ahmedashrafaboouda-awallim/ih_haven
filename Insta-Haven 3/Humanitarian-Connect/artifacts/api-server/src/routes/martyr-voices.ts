import { Router } from "express";
import { z } from "zod/v4";
import { eq } from "drizzle-orm";
import { db, martyrsTable } from "@workspace/db";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";
import rateLimit from "express-rate-limit";
import { logger } from "../lib/logger.js";

/**
 * Voice Memorial — short audio recordings (≤90s, ≤4MB) attached to a
 * martyr profile so visitors can hear the deceased's name in their
 * family's own voice, listen to a short remembrance, or hear a child's
 * laugh that survives them.
 *
 * Storage strategy without DB schema changes:
 *  - The audio file itself is uploaded to Replit object storage via the
 *    existing presigned-URL flow (extended to allow audio/webm + audio/mp4).
 *  - The mapping martyrId → objectPath lives in a module-level in-memory
 *    Map. This is acceptable for an MVP because uploads are rare,
 *    partner-staff-curated, and re-uploadable. Production migration is
 *    a single nullable `voice_url` column on `martyrs` (out of scope
 *    here).
 *  - Reads are public (only verified martyrs surface voice URLs).
 */

const router = Router();

const ALLOWED_AUDIO_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
]);
const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // 4 MB

const uploadLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});
const readLimiter = rateLimit({
  windowMs: 60_000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
});

const objectStorage = new ObjectStorageService();

// Bound the in-memory mapping so a long-running process can't grow without
// limit. 30-day TTL matches a sensible "campaign" lifetime; 5000 entries
// is well above expected MVP scale and is evicted FIFO when exceeded.
const VOICE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_VOICE_ENTRIES = 5000;

interface VoiceEntry {
  objectPath: string;
  uploadedAt: string;
  durationSec: number;
  storedAt: number;
}
// martyrId -> entry
const voiceMap = new Map<string, VoiceEntry>();

function sweepVoiceMap(): void {
  const cutoff = Date.now() - VOICE_TTL_MS;
  for (const [id, v] of voiceMap) {
    if (v.storedAt < cutoff) voiceMap.delete(id);
  }
  if (voiceMap.size > MAX_VOICE_ENTRIES) {
    const sorted = Array.from(voiceMap.entries()).sort(
      (a, b) => a[1].storedAt - b[1].storedAt,
    );
    const drop = sorted.slice(0, voiceMap.size - MAX_VOICE_ENTRIES);
    for (const [id] of drop) voiceMap.delete(id);
  }
}

const requestUrlSchema = z.object({
  martyrId: z.string().trim().min(1).max(40),
  size: z.number().int().positive().max(MAX_AUDIO_BYTES),
  contentType: z.enum(["audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg"]),
});

router.post(
  "/upload-url",
  uploadLimiter,
  requireAuth,
  async (req, res) => {
    const parsed = requestUrlSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    if (!ALLOWED_AUDIO_TYPES.has(parsed.data.contentType)) {
      res.status(400).json({ error: "BadRequest", message: "Unsupported audio type" });
      return;
    }
    // Verify the martyr exists; do not require verified status here so
    // families can record before public approval.
    const [m] = await db
      .select({ id: martyrsTable.id })
      .from(martyrsTable)
      .where(eq(martyrsTable.id, parsed.data.martyrId))
      .limit(1);
    if (!m) {
      res.status(404).json({ error: "NotFound", message: "Martyr not found" });
      return;
    }
    try {
      const uploadURL = await objectStorage.getObjectEntityUploadURL();
      const objectPath = objectStorage.normalizeObjectEntityPath(uploadURL);
      res.json({ uploadURL, objectPath });
    } catch (err) {
      logger.error({ err }, "martyr_voice_upload_url_failed");
      res.status(500).json({ error: "InternalServerError" });
    }
  },
);

const finalizeSchema = z.object({
  martyrId: z.string().trim().min(1).max(40),
  objectPath: z.string().trim().min(3).max(500),
  durationSec: z.number().min(1).max(90),
});

router.post(
  "/finalize",
  uploadLimiter,
  requireAuth,
  async (req, res) => {
    const parsed = finalizeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const [m] = await db
      .select({ id: martyrsTable.id })
      .from(martyrsTable)
      .where(eq(martyrsTable.id, parsed.data.martyrId))
      .limit(1);
    if (!m) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    sweepVoiceMap();
    voiceMap.set(parsed.data.martyrId, {
      objectPath: parsed.data.objectPath,
      uploadedAt: new Date().toISOString(),
      durationSec: parsed.data.durationSec,
      storedAt: Date.now(),
    });
    res.status(201).json({ ok: true, martyrId: parsed.data.martyrId });
  },
);

router.get("/:martyrId", readLimiter, async (req, res) => {
  sweepVoiceMap();
  const id = String(req.params.martyrId);
  const v = voiceMap.get(id);
  if (!v) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  // Public reads only surface voice for verified martyrs. Pending,
  // disputed, or rejected entries are kept private until moderation.
  const [m] = await db
    .select({
      id: martyrsTable.id,
      verificationStatus: martyrsTable.verificationStatus,
    })
    .from(martyrsTable)
    .where(eq(martyrsTable.id, id))
    .limit(1);
  if (!m || m.verificationStatus !== "verified") {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  res.json({
    martyrId: id,
    objectPath: v.objectPath,
    durationSec: v.durationSec,
    uploadedAt: v.uploadedAt,
  });
});

router.delete(
  "/:martyrId",
  uploadLimiter,
  requireAuth,
  (req, res) => {
    const id = String(req.params.martyrId);
    const existed = voiceMap.delete(id);
    res.json({ deleted: existed });
  },
);

export default router;
