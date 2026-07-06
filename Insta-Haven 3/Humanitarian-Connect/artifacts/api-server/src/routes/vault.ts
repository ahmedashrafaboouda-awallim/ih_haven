import { Router, type Request, type Response } from "express";
import crypto, { scryptSync, randomBytes, timingSafeEqual } from "crypto";
import { z } from "zod/v4";
import { and, desc, eq, gt, isNull, lte, sql } from "drizzle-orm";
import {
  db,
  vaultDocumentsTable,
  VAULT_DOCUMENT_KINDS,
} from "@workspace/db";
import rateLimit from "express-rate-limit";
import {
  ObjectStorageService,
  objectStorageClient,
  parseObjectPath,
} from "../lib/objectStorage.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";

const router = Router();
const objectStorageService = new ObjectStorageService();

// Salts MUST be configured per-deployment. We refuse to use known defaults in
// production. In dev we fall back to per-process random salts (which means
// vault rows from a previous boot become unreadable — acceptable for dev).
function loadSalt(envName: string): string {
  const v = process.env[envName];
  if (v && v.length >= 16) return v;
  if (process.env.NODE_ENV === "production") {
    // Fail closed in prod; do not silently fall back to a known default.
    throw new Error(
      `[vault] ${envName} must be set (>=16 chars) before the API server starts in production`,
    );
  }
  // Dev fallback: ephemeral per-process salt
  const ephemeral = randomBytes(24).toString("hex");
  logger.warn?.(
    { envName },
    `[vault] ${envName} not configured — using ephemeral dev salt (rows from previous boots will be unreadable)`,
  );
  return ephemeral;
}

const IP_SALT = loadSalt("VAULT_IP_SALT");
const ANSWER_SALT = loadSalt("VAULT_ANSWER_SALT");
const NAME_SALT = loadSalt("VAULT_NAME_SALT");

const ALLOWED_CONTENT_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const MAX_UPLOAD_SIZE = 15 * 1024 * 1024;

const requestUrlLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests" },
});

const submitLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests" },
});

const recoverIpLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests" },
});

// Per-tracking-code in-memory token bucket (5/min).
const recoverPerCode = new Map<string, { count: number; resetAt: number }>();
function checkPerCodeRateLimit(code: string): boolean {
  const now = Date.now();
  const win = 60_000;
  const max = 5;
  const cur = recoverPerCode.get(code);
  if (!cur || cur.resetAt < now) {
    recoverPerCode.set(code, { count: 1, resetAt: now + win });
    return true;
  }
  if (cur.count >= max) return false;
  cur.count += 1;
  return true;
}
// Periodic cleanup
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of recoverPerCode.entries()) {
    if (v.resetAt < now) recoverPerCode.delete(k);
  }
}, 5 * 60_000).unref?.();

function sha256(input: string, salt: string): string {
  return crypto.createHash("sha256").update(`${salt}|${input}`).digest("hex");
}

// Scrypt is built into Node — no extra dependency. Equivalent strength to bcrypt
// for password-style hashing, with a per-row random salt and CPU/memory hard
// parameters. Format: s2${N}${r}${p}${saltHex}${hashHex}
const SCRYPT_N = 16384;
const SCRYPT_r = 8;
const SCRYPT_p = 1;
const SCRYPT_KEYLEN = 64;

function hashAnswer(answer: string): string {
  const norm = answer.trim().toLowerCase();
  const salt = randomBytes(16);
  const hash = scryptSync(norm, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_r,
    p: SCRYPT_p,
  });
  return `s2$${SCRYPT_N}$${SCRYPT_r}$${SCRYPT_p}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function verifyAnswer(answer: string, stored: string): boolean {
  if (!stored) return false;
  const norm = answer.trim().toLowerCase();
  if (stored.startsWith("s2$")) {
    const parts = stored.split("$");
    if (parts.length !== 6) return false;
    const N = parseInt(parts[1]!, 10);
    const r = parseInt(parts[2]!, 10);
    const p = parseInt(parts[3]!, 10);
    if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return false;
    const salt = Buffer.from(parts[4]!, "hex");
    const expected = Buffer.from(parts[5]!, "hex");
    if (salt.length === 0 || expected.length === 0) return false;
    try {
      const computed = scryptSync(norm, salt, expected.length, { N, r, p });
      if (computed.length !== expected.length) return false;
      return timingSafeEqual(computed, expected);
    } catch {
      return false;
    }
  }
  // Legacy s1$ (sha256+salt) support — kept for forward-compat; in this codebase
  // there are no rows yet (verified against vault_documents count = 0), so this
  // branch is dormant. If ever populated, callers should rehash on success via
  // `hashAnswer(answer)` and update the row.
  if (stored.startsWith("s1$")) {
    const expected = sha256(norm, ANSWER_SALT);
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(stored.slice(3), "hex");
    if (a.length !== b.length) return false;
    try {
      return crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }
  return false;
}

function hashOwner(name: string, dob: string): string {
  const norm = `${name.trim().toLowerCase()}|${dob.trim()}`;
  return sha256(norm, NAME_SALT);
}

function hashIp(ip: string): string {
  return sha256(ip || "unknown", IP_SALT);
}

function genTrackingCode(): string {
  // VAULT-XXXXXX where X is uppercase alphanumeric (6 chars)
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = crypto.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += alphabet[buf[i]! % alphabet.length];
  }
  return `VAULT-${out}`;
}

const TRACKING_CODE_RE = /^VAULT-[A-Z0-9]{6}$/;

const requestUrlSchema = z.object({
  name: z.string().trim().min(1).max(200),
  size: z.number().int().positive().max(MAX_UPLOAD_SIZE),
  contentType: z.string().trim().min(1).max(100),
});

router.post("/uploads/request-url", requestUrlLimiter, async (req: Request, res: Response) => {
  const parsed = requestUrlSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "BadRequest", message: "Missing or invalid fields." });
    return;
  }
  const { contentType } = parsed.data;
  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    res.status(400).json({ error: "BadRequest", message: "Only PDF and image files are allowed." });
    return;
  }
  try {
    const uploadURL = await objectStorageService.getObjectEntityUploadURL();
    const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);
    res.json({ uploadURL, objectPath });
  } catch (err) {
    req.log?.error?.({ err }, "vault upload url generation failed");
    res.status(500).json({ error: "InternalServerError" });
  }
});

const submitSchema = z.object({
  // trackingCode is intentionally NOT accepted from the client. This endpoint
  // is public (unauthenticated), so honoring a caller-supplied code would let an
  // attacker submit a document under another owner's tracking code — their newer
  // row would then satisfy /recover's answer check and expose the victim's
  // documents (IDOR). The tracking code is ALWAYS generated server-side below.
  ownerName: z.string().trim().min(2).max(200),
  ownerDob: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD"),
  kindKey: z.enum(VAULT_DOCUMENT_KINDS).default("other"),
  fileName: z.string().trim().min(1).max(200),
  storageKey: z.string().trim().regex(/^\/objects\//).max(500),
  sizeBytes: z.number().int().min(0).max(MAX_UPLOAD_SIZE),
  mimeType: z.string().trim().min(1).max(100),
  recoveryQuestion: z.string().trim().min(2).max(200),
  recoveryAnswer: z.string().trim().min(2).max(200),
});

router.post("/documents", submitLimiter, async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  if (!ALLOWED_CONTENT_TYPES.has(d.mimeType)) {
    res.status(400).json({ error: "BadRequest", message: "Unsupported file type." });
    return;
  }

  const ip =
    (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
    req.socket.remoteAddress ||
    "unknown";

  const trackingCode = genTrackingCode();
  const id = generateId();
  const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year out

  await db.insert(vaultDocumentsTable).values({
    id,
    trackingCode,
    ownerNameHash: hashOwner(d.ownerName, d.ownerDob),
    kindKey: d.kindKey,
    fileName: d.fileName,
    storageKey: d.storageKey,
    sizeBytes: d.sizeBytes,
    mimeType: d.mimeType,
    uploaderIpHash: hashIp(ip),
    recoveryQuestion: d.recoveryQuestion,
    recoveryAnswerHash: hashAnswer(d.recoveryAnswer),
    expiresAt,
  });

  // Do NOT log the raw tracking code — it is a bearer-style recovery
  // credential; persisting it to logs would expose it.
  logger.info({ vaultDocId: id }, "vault_document_stored");

  // NEVER echo back ownerName, recoveryAnswer, IP, or storageKey.
  res.status(201).json({
    trackingCode,
    message: {
      ar: "تمّ حفظ وثيقتك بأمان. احفظ الرمز جيّدًا — لن نستطيع استعادته بدونه.",
      en: "Your document has been stored safely. Save this code carefully — we cannot recover it without it.",
    },
  });
});

const recoverSchema = z.object({
  trackingCode: z.string().trim().toUpperCase().regex(TRACKING_CODE_RE),
  recoveryAnswer: z.string().trim().min(1).max(200),
});

async function signedReadUrl(storageKey: string, ttlSec: number): Promise<string> {
  // storageKey is "/objects/<id>"
  if (!storageKey.startsWith("/objects/")) {
    throw new Error("InvalidStorageKey");
  }
  return objectStorageService.getObjectEntityDownloadURL(storageKey, ttlSec);
}

router.post("/recover", recoverIpLimiter, async (req, res) => {
  const parsed = recoverSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed" });
    return;
  }
  const { trackingCode, recoveryAnswer } = parsed.data;
  if (!checkPerCodeRateLimit(trackingCode)) {
    res.status(429).json({
      error: "TooManyRequests",
      message: { ar: "محاولات كثيرة. حاول لاحقًا.", en: "Too many attempts. Try again later." },
    });
    return;
  }

  const rows = await db
    .select()
    .from(vaultDocumentsTable)
    .where(
      and(eq(vaultDocumentsTable.trackingCode, trackingCode), isNull(vaultDocumentsTable.deletedAt)),
    )
    .orderBy(desc(vaultDocumentsTable.createdAt));

  // Privacy contract: never disclose existence of a tracking code via status.
  // Both "code does not exist" and "answer is wrong" return 404 with an
  // identical bilingual message.
  const notFoundBody = {
    error: "NotFound",
    message: { ar: "رمز أو إجابة غير صحيحة.", en: "Incorrect recovery code or answer." },
  };
  if (rows.length === 0) {
    res.status(404).json(notFoundBody);
    return;
  }

  // All rows for this tracking code share the same recoveryAnswerHash policy in practice,
  // but verify against the most-recent row's hash for stable behavior.
  const ok = verifyAnswer(recoveryAnswer, rows[0]!.recoveryAnswerHash);
  if (!ok) {
    res.status(404).json(notFoundBody);
    return;
  }

  const documents = await Promise.all(
    rows.map(async (r) => {
      let downloadUrl = "";
      try {
        downloadUrl = await signedReadUrl(r.storageKey, 5 * 60);
      } catch (err) {
        logger.error({ err, vaultDocId: r.id }, "vault_signed_url_failed");
      }
      return {
        id: r.id,
        kindKey: r.kindKey,
        fileName: r.fileName,
        sizeBytes: r.sizeBytes,
        mimeType: r.mimeType,
        createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
        downloadUrl,
      };
    }),
  );

  res.json({
    message: {
      ar: "تمّ التحقّق. روابط التنزيل صالحة لخمس دقائق فقط.",
      en: "Verified. Download links are valid for five minutes only.",
    },
    documents,
  });
});

const deleteSchema = z.object({
  trackingCode: z.string().trim().toUpperCase().regex(TRACKING_CODE_RE),
  recoveryAnswer: z.string().trim().min(1).max(200),
});

router.delete("/documents/:id", recoverIpLimiter, async (req, res) => {
  const parsed = deleteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed" });
    return;
  }
  const { trackingCode, recoveryAnswer } = parsed.data;
  if (!checkPerCodeRateLimit(trackingCode)) {
    res.status(429).json({ error: "TooManyRequests" });
    return;
  }
  const docId = String(req.params.id ?? "");
  const [row] = await db
    .select()
    .from(vaultDocumentsTable)
    .where(
      and(
        eq(vaultDocumentsTable.id, docId),
        eq(vaultDocumentsTable.trackingCode, trackingCode),
        isNull(vaultDocumentsTable.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  if (!verifyAnswer(recoveryAnswer, row.recoveryAnswerHash)) {
    // Same response shape as the row-not-found case above to avoid disclosure.
    res.status(404).json({ error: "NotFound" });
    return;
  }

  // Delete from object storage first; if that fails, still soft-delete in DB so the row is hidden.
  try {
    await objectStorageService.deleteObjectEntity(row.storageKey);
  } catch (err) {
    logger.error({ err, vaultDocId: row.id }, "vault_object_delete_failed");
  }
  await db
    .update(vaultDocumentsTable)
    .set({ deletedAt: new Date() })
    .where(eq(vaultDocumentsTable.id, row.id));

  res.json({
    message: {
      ar: "تمّ حذف الوثيقة نهائيًا.",
      en: "Document permanently deleted.",
    },
  });
});

// GET /api/vault/admin/list — admin only. Counts only, NEVER file contents.
router.get(
  "/admin/list",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (_req, res) => {
    const totalRow = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(vaultDocumentsTable)
      .where(isNull(vaultDocumentsTable.deletedAt));
    const total = Number(totalRow[0]?.c ?? 0);

    const deletedRow = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(vaultDocumentsTable)
      .where(sql`${vaultDocumentsTable.deletedAt} is not null`);
    const deleted = Number(deletedRow[0]?.c ?? 0);

    const byKind = await db
      .select({
        kindKey: vaultDocumentsTable.kindKey,
        c: sql<number>`count(*)::int`,
        bytes: sql<number>`coalesce(sum(${vaultDocumentsTable.sizeBytes}),0)::bigint`,
      })
      .from(vaultDocumentsTable)
      .where(isNull(vaultDocumentsTable.deletedAt))
      .groupBy(vaultDocumentsTable.kindKey);

    const totalBytesRow = await db
      .select({
        bytes: sql<number>`coalesce(sum(${vaultDocumentsTable.sizeBytes}),0)::bigint`,
      })
      .from(vaultDocumentsTable)
      .where(isNull(vaultDocumentsTable.deletedAt));
    const totalBytes = Number(totalBytesRow[0]?.bytes ?? 0);

    const in30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const expiringRow = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(vaultDocumentsTable)
      .where(
        and(
          isNull(vaultDocumentsTable.deletedAt),
          lte(vaultDocumentsTable.expiresAt, in30),
          gt(vaultDocumentsTable.expiresAt, new Date()),
        ),
      );
    const expiringIn30 = Number(expiringRow[0]?.c ?? 0);

    res.json({
      total,
      deleted,
      totalBytes,
      totalMb: Math.round((totalBytes / (1024 * 1024)) * 100) / 100,
      expiringIn30,
      byKind: byKind.map((r) => ({
        kindKey: r.kindKey,
        count: Number(r.c),
        bytes: Number(r.bytes),
      })),
    });
  },
);

export default router;
