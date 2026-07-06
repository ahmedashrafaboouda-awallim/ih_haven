import { Router } from "express";
import crypto from "crypto";
import {
  db,
  usersTable,
  activityLogsTable,
  respondersTable,
  partnerDocumentReviewAcksTable,
  partnerDocumentReplacementRejectionsTable,
  USER_ROLES,
  type UserRole,
} from "@workspace/db";
import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { requireAuth, requirePermission, type AuthedRequest } from "../middlewares/auth.js";
import { hasPermission } from "../lib/rbac.js";
import {
  hashPassword,
  validatePassword,
  deleteAllSessionsForUser,
  getUserFromToken,
} from "../lib/auth.js";
import {
  subscribeDashboardEvents,
  emitDashboardEvent,
} from "../lib/dashboardEvents.js";
import {
  sendRegistrationApprovedEmail,
  sendRegistrationRejectedEmail,
  loadMutedPartnerIdsForAdmin,
  wantsNotification,
  normalizeLanguage,
  listFailedDeliveries,
  listDeliveriesForUser,
  listAllDeliveries,
  resendDeliveryById,
  getLastEmailHistoryCleanup,
  getRecentEmailHistoryCleanups,
  getEmailHistoryCleanupCount,
  getNearestEmailHistoryCleanup,
  getNextScheduledEmailHistoryCleanupAt,
  getEmailHistoryRetentionDays,
  countEmailHistoryNearingRetentionCutoff,
  getEmailHistoryUpcomingDailyBreakdown,
  EMAIL_HISTORY_CLEANUP_INTERVAL_MS,
} from "../lib/notifications.js";
import {
  enqueuePartnerApproval,
  enqueuePartnerNoDocuments,
  enqueuePartnerOneDocument,
  enqueueAuditAlert,
  enqueuePeerDocReviewAck,
} from "../lib/jobs.js";
import {
  getLastPartnerDocReviewAckCleanup,
  getPartnerDocReviewAckRetentionDays,
  runPartnerDocReviewAckCleanup,
  updatePartnerDocReviewAckRetentionDays,
  getRecentPartnerDocReviewAckCleanups,
  getPartnerDocReviewAckCleanupCount,
  getNearestPartnerDocReviewAckCleanup,
  DEFAULT_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
  MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
  MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
  type PartnerDocReviewAckCleanupSourceFilter,
} from "../lib/partnerDocReviewAckCleanup.js";
import {
  getRecentAbandonedUploadCleanups,
  getAbandonedUploadCleanupCount,
  getNearestAbandonedUploadCleanup,
  getMostRecentFailedAbandonedUploadCleanup,
  recordAbandonedUploadCleanupEmptyView,
  getAbandonedUploadCleanupEmptyViewDigest,
  runAbandonedUploadCleanup,
  ABANDONED_UPLOAD_CLEANUP_INTERVAL_MS,
  type AbandonedUploadCleanupSourceFilter,
} from "../lib/uploadCleanup.js";
import { logger } from "../lib/logger.js";
import { ObjectStorageService, ObjectNotFoundError } from "../lib/objectStorage.js";
import {
  normalizeStoredDocuments,
  probeDocumentMetadata,
  sniffDocumentMimeType,
  ALLOWED_DOCUMENT_CONTENT_TYPES,
} from "../lib/verification-docs.js";
import {
  getAppSettings,
  updateEmailHistoryRetentionDays,
  runEmailHistoryCleanup,
  MIN_EMAIL_HISTORY_RETENTION_DAYS,
  MAX_EMAIL_HISTORY_RETENTION_DAYS,
  DEFAULT_EMAIL_HISTORY_RETENTION_DAYS,
} from "../lib/emailHistoryCleanup.js";
import { EMAIL_HISTORY_CLEANUP_ACTION } from "../lib/notifications.js";
import { pairReplacements } from "../lib/documentReplacementPairing.js";

const objectStorageService = new ObjectStorageService();

const router = Router();

// Live updates for the dashboard reviewer screen. Mounted *before* the
// global requireAuth middleware so it can accept both an Authorization
// header and a `?token=` query string parameter — the standard
// EventSource API does not allow custom headers, and even our fetch-based
// client benefits from the query-string fallback when the bearer token
// is not yet attached to the in-flight request.
router.get("/registration-stream", async (req, res) => {
  let token = "";
  const authHeader = req.headers["authorization"];
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  } else if (typeof req.query.token === "string") {
    token = req.query.token.trim();
  }
  if (!token) {
    res.status(401).json({ error: "Unauthorized", message: "Authentication required" });
    return;
  }
  const user = await getUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: "Unauthorized", message: "Invalid or expired token" });
    return;
  }
  if (!hasPermission(user.role, "users:read")) {
    res.status(403).json({ error: "Forbidden", message: "Insufficient permissions" });
    return;
  }

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  // Prevents nginx-style reverse proxies from buffering the stream.
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  const wantsPeerDocReviewAck = wantsNotification(
    user.notificationPreferences,
    "peer_doc_review_ack",
  );
  // Snapshot the per-partner peer-doc-review-ack mutes at subscribe
  // time so the SSE filter (`shouldDeliver`) can drop events for muted
  // partners without hitting the database. The mute API
  // (`/auth/me/peer-doc-review-ack-mutes` POST/DELETE) keeps this set
  // fresh across all of this admin's open tabs via
  // `updatePeerDocReviewAckMutesForUser`.
  const peerDocReviewAckMutedPartnerIds = await loadMutedPartnerIdsForAdmin(user.id);
  const unsubscribe = subscribeDashboardEvents(res, {
    userId: user.id,
    wantsPeerDocReviewAck,
    peerDocReviewAckMutedPartnerIds,
  });
  req.on("close", () => unsubscribe());
  req.on("aborted", () => unsubscribe());
});

router.use(requireAuth);

function publicUser(u: typeof usersTable.$inferSelect) {
  const docs = normalizeStoredDocuments(u.verificationDocuments);
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    isActive: u.isActive,
    mustChangePassword: u.mustChangePassword,
    lastLoginAt: u.lastLoginAt,
    organizationName: u.organizationName,
    partnerType: u.partnerType,
    verificationStatus: u.verificationStatus,
    verificationDocuments: docs,
    verificationNotes: u.verificationNotes,
    reviewedAt: u.reviewedAt,
    preferredLanguage: u.preferredLanguage,
    createdAt: u.createdAt,
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.patch("/me", async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const updates: Record<string, unknown> = {};
  const changes: Record<string, { from: unknown; to: unknown }> = {};

  if (body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2) {
      res
        .status(400)
        .json({ error: "BadRequest", message: "Display name must be at least 2 characters." });
      return;
    }
    const trimmed = body.name.trim();
    if (trimmed !== actor.name) {
      updates.name = trimmed;
      changes.name = { from: actor.name, to: trimmed };
    }
  }

  if (body.email !== undefined) {
    if (typeof body.email !== "string" || !EMAIL_RE.test(body.email.trim())) {
      res.status(400).json({ error: "BadRequest", message: "A valid email address is required." });
      return;
    }
    const normalized = body.email.toLowerCase().trim();
    if (normalized !== actor.email) {
      // Email changes require verification — they go through
      // POST /api/auth/email-change/request, NOT this endpoint, so we cannot
      // silently mutate users.email here.
      res.status(400).json({
        error: "EmailChangeRequiresVerification",
        message:
          "Email changes require verification. Submit POST /api/auth/email-change/request and confirm the link sent to the new address.",
      });
      return;
    }
  }

  if (body.preferredLanguage !== undefined) {
    if (body.preferredLanguage !== "en" && body.preferredLanguage !== "ar") {
      res
        .status(400)
        .json({ error: "BadRequest", message: "preferredLanguage must be 'en' or 'ar'." });
      return;
    }
    if (body.preferredLanguage !== actor.preferredLanguage) {
      updates.preferredLanguage = body.preferredLanguage;
      changes.preferredLanguage = { from: actor.preferredLanguage, to: body.preferredLanguage };
    }
  }

  if (Object.keys(updates).length === 0) {
    res.json(publicUser(actor));
    return;
  }

  const now = new Date();
  updates.updatedAt = now;
  await db.update(usersTable).set(updates).where(eq(usersTable.id, actor.id));

  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "user_self_profile_updated",
    description: `${actor.name} updated their account profile`,
    actorId: actor.id,
    actorName: actor.name,
    metadata: JSON.stringify({ targetUserId: actor.id, changes, self: true }),
    createdAt: now,
  });

  const [updated] = await db.select().from(usersTable).where(eq(usersTable.id, actor.id));
  res.json(publicUser(updated!));
});

router.get("/", requirePermission("users:read"), async (_req, res) => {
  const users = await db.select().from(usersTable).orderBy(desc(usersTable.createdAt));
  res.json(users.map(publicUser));
});

router.get("/pending", requirePermission("users:read"), async (_req, res) => {
  const users = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.verificationStatus, "pending"))
    .orderBy(desc(usersTable.createdAt));
  res.json(users.map(publicUser));
});

const RECENT_REVIEWS_LOOKBACK_MS = 30 * 60 * 1000;
const RECENT_REVIEWS_MAX = 25;

router.get("/recent-reviews", requirePermission("users:read"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const since = new Date(Date.now() - RECENT_REVIEWS_LOOKBACK_MS);
  const rows = await db
    .select()
    .from(activityLogsTable)
    .where(
      and(
        inArray(activityLogsTable.action, ["registration_approved", "registration_rejected"]),
        gte(activityLogsTable.createdAt, since),
      ),
    )
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(RECENT_REVIEWS_MAX * 2);

  const targetIds = new Set<string>();
  for (const r of rows) {
    if (r.actorId === actor.id) continue;
    try {
      const meta = r.metadata ? (JSON.parse(r.metadata) as { targetUserId?: string }) : null;
      if (meta?.targetUserId) targetIds.add(meta.targetUserId);
    } catch {
      // ignore malformed metadata
    }
  }

  const targets =
    targetIds.size > 0
      ? await db
          .select()
          .from(usersTable)
          .where(inArray(usersTable.id, [...targetIds]))
      : [];
  const targetById = new Map(targets.map((t) => [t.id, t] as const));

  const result: Array<{
    id: string;
    action: "registration_approved" | "registration_rejected";
    actorId: string | null;
    actorName: string | null;
    targetUserId: string | null;
    targetName: string | null;
    targetEmail: string | null;
    targetOrganizationName: string | null;
    createdAt: Date;
  }> = [];
  for (const r of rows) {
    if (result.length >= RECENT_REVIEWS_MAX) break;
    if (r.actorId === actor.id) continue;
    let targetUserId: string | null = null;
    try {
      const meta = r.metadata ? (JSON.parse(r.metadata) as { targetUserId?: string }) : null;
      targetUserId = meta?.targetUserId ?? null;
    } catch {
      // ignore
    }
    const target = targetUserId ? targetById.get(targetUserId) : null;
    result.push({
      id: r.id,
      action: r.action as "registration_approved" | "registration_rejected",
      actorId: r.actorId,
      actorName: r.actorName,
      targetUserId,
      targetName: target?.name ?? null,
      targetEmail: target?.email ?? null,
      targetOrganizationName: target?.organizationName ?? null,
      createdAt: r.createdAt,
    });
  }

  res.json(result);
});

function isHttpUrl(s: string) {
  try {
    const u = new URL(s.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

const MAX_DOCS = 10;
const MAX_DOC_URL_LEN = 2000;

router.get("/me/verification-documents", async (req, res) => {
  const actor = (req as AuthedRequest).user;
  if (!actor.partnerType) {
    res.status(403).json({ error: "Forbidden", message: "Only partner accounts have verification documents." });
    return;
  }
  res.json({
    verificationDocuments: normalizeStoredDocuments(actor.verificationDocuments),
    verificationStatus: actor.verificationStatus ?? "pending",
  });
});

router.post("/me/verification-documents", async (req, res) => {
  const actor = (req as AuthedRequest).user;
  if (!actor.partnerType) {
    res.status(403).json({ error: "Forbidden", message: "Only partner accounts can manage verification documents." });
    return;
  }
  const body = (req.body ?? {}) as {
    url?: unknown;
    objectPath?: unknown;
    filename?: unknown;
    contentType?: unknown;
    size?: unknown;
    expiresAt?: unknown;
  };
  const rawObjectPath = typeof body.objectPath === "string" ? body.objectPath.trim() : "";
  const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
  const providedFilename =
    typeof body.filename === "string" && body.filename.trim() ? body.filename.trim().slice(0, 200) : null;
  const providedContentType =
    typeof body.contentType === "string" && body.contentType.trim()
      ? body.contentType.trim().slice(0, 120)
      : null;
  const providedSize =
    typeof body.size === "number" && Number.isFinite(body.size) && body.size >= 0 ? Math.floor(body.size) : null;
  let providedExpiresAt: string | null | undefined;
  if (body.expiresAt === null) {
    providedExpiresAt = null;
  } else if (typeof body.expiresAt === "string" && body.expiresAt.trim()) {
    const parsed = new Date(body.expiresAt);
    if (Number.isNaN(parsed.getTime())) {
      res.status(400).json({
        error: "BadRequest",
        message: "expiresAt must be a valid ISO 8601 timestamp.",
      });
      return;
    }
    providedExpiresAt = parsed.toISOString();
  } else if (body.expiresAt !== undefined) {
    res.status(400).json({
      error: "BadRequest",
      message: "expiresAt must be an ISO 8601 string or null.",
    });
    return;
  }
  let candidate = "";
  if (rawObjectPath) {
    if (!rawObjectPath.startsWith("/objects/")) {
      res.status(400).json({
        error: "BadRequest",
        message: "objectPath must be a stored upload path beginning with /objects/.",
      });
      return;
    }
    candidate = rawObjectPath;
  } else if (rawUrl) {
    if (!isHttpUrl(rawUrl)) {
      res.status(400).json({ error: "BadRequest", message: "Verification document must be a valid http(s) URL." });
      return;
    }
    candidate = rawUrl;
  } else {
    res.status(400).json({
      error: "BadRequest",
      message: "Provide either an uploaded file (objectPath) or an http(s) URL.",
    });
    return;
  }
  if (candidate.length > MAX_DOC_URL_LEN) {
    res.status(400).json({ error: "BadRequest", message: "Document reference is too long." });
    return;
  }
  const current = normalizeStoredDocuments(actor.verificationDocuments);
  if (current.length >= MAX_DOCS) {
    res.status(400).json({
      error: "BadRequest",
      message: `You can have at most ${MAX_DOCS} verification documents on file. Remove an older one before adding a new document.`,
    });
    return;
  }
  if (current.some((d) => d.url === candidate)) {
    res.status(400).json({ error: "BadRequest", message: "That document is already on file." });
    return;
  }
  let detectedContentType: string | null = null;
  if (candidate.startsWith("/objects/")) {
    let detected: string | null = null;
    try {
      const head = await objectStorageService.readObjectEntityBytes(candidate, 4096);
      detected = sniffDocumentMimeType(head);
    } catch (err) {
      req.log.warn({ err, objectPath: candidate }, "Failed to read uploaded object for MIME sniffing");
      try {
        await objectStorageService.deleteObjectEntity(candidate);
      } catch (deleteErr) {
        req.log.warn({ err: deleteErr, objectPath: candidate }, "Failed to delete unreadable upload");
      }
      res.status(400).json({
        error: "BadRequest",
        message: "We could not read the uploaded file. Please try uploading it again.",
      });
      return;
    }
    if (!detected || !ALLOWED_DOCUMENT_CONTENT_TYPES.has(detected)) {
      try {
        await objectStorageService.deleteObjectEntity(candidate);
      } catch (deleteErr) {
        req.log.warn({ err: deleteErr, objectPath: candidate }, "Failed to delete rejected upload");
      }
      res.status(400).json({
        error: "BadRequest",
        message: "The uploaded file does not appear to be a PDF or image. Only PDF and image files are accepted.",
      });
      return;
    }
    if (providedContentType && providedContentType !== detected) {
      const heicLike = (t: string) => t === "image/heic" || t === "image/heif";
      const compatible = heicLike(providedContentType) && heicLike(detected);
      if (!compatible) {
        try {
          await objectStorageService.deleteObjectEntity(candidate);
        } catch (deleteErr) {
          req.log.warn({ err: deleteErr, objectPath: candidate }, "Failed to delete mismatched upload");
        }
        res.status(400).json({
          error: "BadRequest",
          message: "The uploaded file's contents do not match the declared file type.",
        });
        return;
      }
    }
    detectedContentType = detected;
  }
  const probed = await probeDocumentMetadata(candidate);
  const newDoc: {
    url: string;
    filename: string;
    contentType: string;
    size: number | null;
    expiresAt?: string | null;
  } = {
    url: candidate,
    filename: providedFilename ?? probed.filename,
    contentType: detectedContentType ?? providedContentType ?? probed.contentType,
    size: providedSize ?? probed.size ?? null,
  };
  if (providedExpiresAt !== undefined) {
    newDoc.expiresAt = providedExpiresAt;
  }
  const next = [...current, newDoc];
  const now = new Date();
  await db
    .update(usersTable)
    .set({ verificationDocuments: JSON.stringify(next), updatedAt: now })
    .where(eq(usersTable.id, actor.id));
  const addLogId = crypto.randomUUID();
  await db.insert(activityLogsTable).values({
    id: addLogId,
    action: "verification_document_added",
    description: `Partner ${actor.email} added a verification document`,
    actorId: actor.id,
    actorName: actor.name,
    metadata: JSON.stringify({
      targetUserId: actor.id,
      totalDocuments: next.length,
      uploaded: candidate.startsWith("/objects/"),
      url: newDoc.url,
      filename: newDoc.filename,
    }),
    createdAt: now,
  });
  // Push to dashboards: refresh the Doc updates tab and the Audit log.
  emitDashboardEvent({
    type: "partner-documents-changed",
    partnerId: actor.id,
    partnerName: actor.organizationName ?? actor.name ?? null,
    change: "added",
    occurredAt: now.toISOString(),
  });
  emitDashboardEvent({
    type: "audit-log-entry-added",
    entryId: addLogId,
    action: "verification_document_added",
    actorId: actor.id,
    occurredAt: now.toISOString(),
  });
  res.json({
    verificationDocuments: next,
    verificationStatus: actor.verificationStatus ?? "pending",
  });
});

router.delete("/me/verification-documents/:index", async (req, res) => {
  const actor = (req as unknown as AuthedRequest).user;
  if (!actor.partnerType) {
    res.status(403).json({ error: "Forbidden", message: "Only partner accounts can manage verification documents." });
    return;
  }
  const idx = Number.parseInt(String(req.params.index), 10);
  if (!Number.isInteger(idx) || idx < 0) {
    res.status(400).json({ error: "BadRequest", message: "index must be a non-negative integer." });
    return;
  }
  const current = normalizeStoredDocuments(actor.verificationDocuments);
  if (idx >= current.length) {
    res.status(404).json({ error: "NotFound", message: "No verification document at that index." });
    return;
  }
  const removed = current[idx];
  const next = current.filter((_, i) => i !== idx);
  const now = new Date();
  await db
    .update(usersTable)
    .set({ verificationDocuments: JSON.stringify(next), updatedAt: now })
    .where(eq(usersTable.id, actor.id));
  const removeLogId = crypto.randomUUID();
  await db.insert(activityLogsTable).values({
    id: removeLogId,
    action: "verification_document_removed",
    description: `Partner ${actor.email} removed a verification document`,
    actorId: actor.id,
    actorName: actor.name,
    metadata: JSON.stringify({
      targetUserId: actor.id,
      removed: removed?.url,
      removedFilename: removed?.filename,
      totalDocuments: next.length,
    }),
    createdAt: now,
  });
  // Push to dashboards: refresh the Doc updates AND Removals tabs and
  // the Audit log so admins see this without manually reloading.
  emitDashboardEvent({
    type: "partner-documents-changed",
    partnerId: actor.id,
    partnerName: actor.organizationName ?? actor.name ?? null,
    change: "removed",
    occurredAt: now.toISOString(),
  });
  emitDashboardEvent({
    type: "audit-log-entry-added",
    entryId: removeLogId,
    action: "verification_document_removed",
    actorId: actor.id,
    occurredAt: now.toISOString(),
  });
  if (next.length === 0 && actor.verificationStatus === "approved") {
    enqueuePartnerNoDocuments({
      partnerId: actor.id,
      partnerName: actor.name,
      partnerEmail: actor.email,
      organizationName: actor.organizationName,
    }).catch((err: unknown) => {
      logger.error(
        { err, targetUserId: actor.id },
        "Failed to notify admins that approved partner has no verification documents",
      );
    });
  } else if (next.length === 1 && actor.verificationStatus === "approved") {
    enqueuePartnerOneDocument({
      partnerId: actor.id,
      partnerName: actor.name,
      partnerEmail: actor.email,
      organizationName: actor.organizationName,
      removedFilename: removed?.filename ?? null,
      remainingFilename: next[0]?.filename ?? null,
    }).catch((err: unknown) => {
      logger.error(
        { err, targetUserId: actor.id },
        "Failed to notify admins that approved partner has only one verification document",
      );
    });
  }
  res.json({
    verificationDocuments: next,
    verificationStatus: actor.verificationStatus ?? "pending",
  });
});

router.patch("/me/verification-documents/:index", async (req, res) => {
  const actor = (req as unknown as AuthedRequest).user;
  if (!actor.partnerType) {
    res.status(403).json({
      error: "Forbidden",
      message: "Only partner accounts can manage verification documents.",
    });
    return;
  }
  const idx = Number.parseInt(String(req.params.index), 10);
  if (!Number.isInteger(idx) || idx < 0) {
    res.status(400).json({ error: "BadRequest", message: "index must be a non-negative integer." });
    return;
  }
  const current = normalizeStoredDocuments(actor.verificationDocuments);
  if (idx >= current.length) {
    res.status(404).json({ error: "NotFound", message: "No verification document at that index." });
    return;
  }
  const body = (req.body ?? {}) as { expiresAt?: unknown };
  if (!Object.prototype.hasOwnProperty.call(body, "expiresAt")) {
    res.status(400).json({
      error: "BadRequest",
      message: "Provide expiresAt (ISO 8601 string or null).",
    });
    return;
  }
  let nextExpiresAt: string | null;
  if (body.expiresAt === null) {
    nextExpiresAt = null;
  } else if (typeof body.expiresAt === "string" && body.expiresAt.trim()) {
    const parsed = new Date(body.expiresAt);
    if (Number.isNaN(parsed.getTime())) {
      res.status(400).json({
        error: "BadRequest",
        message: "expiresAt must be a valid ISO 8601 timestamp.",
      });
      return;
    }
    nextExpiresAt = parsed.toISOString();
  } else {
    res.status(400).json({
      error: "BadRequest",
      message: "expiresAt must be an ISO 8601 string or null.",
    });
    return;
  }
  const target = current[idx]!;
  const previousExpiresAt = target.expiresAt ?? null;
  if (previousExpiresAt === nextExpiresAt) {
    // No-op update — return the current list without writing or logging,
    // and (importantly) without resetting the idempotency window for the
    // partner-one-doc-expiring scan, which keys off the current
    // (partnerId, docUrl, expiresAt) triple.
    res.json({
      verificationDocuments: current,
      verificationStatus: actor.verificationStatus ?? "pending",
    });
    return;
  }
  const next = current.map((doc, i) =>
    i === idx
      ? { ...doc, expiresAt: nextExpiresAt }
      : doc,
  );
  const now = new Date();
  await db
    .update(usersTable)
    .set({ verificationDocuments: JSON.stringify(next), updatedAt: now })
    .where(eq(usersTable.id, actor.id));
  const expiryLogId = crypto.randomUUID();
  await db.insert(activityLogsTable).values({
    id: expiryLogId,
    action: "verification_document_expiry_updated",
    description: `Partner ${actor.email} updated a verification document expiry`,
    actorId: actor.id,
    actorName: actor.name,
    metadata: JSON.stringify({
      targetUserId: actor.id,
      url: target.url,
      filename: target.filename,
      previousExpiresAt,
      expiresAt: nextExpiresAt,
    }),
    createdAt: now,
  });
  // Refresh dashboards: an expiry-edit shows up in the Doc updates feed
  // (it's one of DOC_UPDATE_ACTIONS) and lands in the Audit log.
  emitDashboardEvent({
    type: "partner-documents-changed",
    partnerId: actor.id,
    partnerName: actor.organizationName ?? actor.name ?? null,
    change: "expiry-updated",
    occurredAt: now.toISOString(),
  });
  emitDashboardEvent({
    type: "audit-log-entry-added",
    entryId: expiryLogId,
    action: "verification_document_expiry_updated",
    actorId: actor.id,
    occurredAt: now.toISOString(),
  });
  res.json({
    verificationDocuments: next,
    verificationStatus: actor.verificationStatus ?? "pending",
  });
});

router.get("/me/verification-documents/:index/download-url", async (req, res) => {
  const actor = (req as unknown as AuthedRequest).user;
  if (!actor.partnerType) {
    res.status(403).json({
      error: "Forbidden",
      message: "Only partner accounts have verification documents.",
    });
    return;
  }
  const index = Number.parseInt(String(req.params.index), 10);
  if (!Number.isInteger(index) || index < 0) {
    res.status(400).json({ error: "BadRequest", message: "Invalid document index." });
    return;
  }
  const docs = normalizeStoredDocuments(actor.verificationDocuments);
  const doc = docs[index];
  if (!doc) {
    res.status(404).json({ error: "NotFound", message: "Document not found." });
    return;
  }
  if (!doc.url.startsWith("/objects/")) {
    res.status(400).json({ error: "BadRequest", message: "Document is not a stored upload." });
    return;
  }
  const ttlSec = 600;
  try {
    const url = await objectStorageService.getObjectEntityDownloadURL(doc.url, ttlSec);
    res.json({ url, expiresAt: new Date(Date.now() + ttlSec * 1000).toISOString() });
  } catch (err) {
    if (err instanceof ObjectNotFoundError) {
      res.status(404).json({ error: "NotFound", message: "Stored document is missing." });
      return;
    }
    req.log.error({ err }, "Failed to sign own verification document URL");
    res
      .status(500)
      .json({ error: "InternalServerError", message: "Could not generate download link." });
  }
});

router.post("/:id/verification", requirePermission("users:write"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const id = String(req.params.id);
  const { action, notes } = req.body ?? {};
  if (action !== "approve" && action !== "reject") {
    res.status(400).json({ error: "BadRequest", message: "action must be 'approve' or 'reject'." });
    return;
  }
  const trimmedNotes = typeof notes === "string" ? notes.trim() : "";
  if (action === "reject" && !trimmedNotes) {
    res.status(400).json({
      error: "BadRequest",
      message: "A reviewer note explaining the reason is required when rejecting a registration.",
    });
    return;
  }
  const [target] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!target) {
    res.status(404).json({ error: "NotFound", message: "User not found" });
    return;
  }
  if (target.verificationStatus !== "pending") {
    res.status(400).json({ error: "BadRequest", message: "Account is not pending review." });
    return;
  }

  const now = new Date();
  const recipientLanguage = normalizeLanguage(target.preferredLanguage);
  // Captured per branch so we can mirror the audit-log id onto the
  // dashboard SSE channel after the if/else completes.
  const reviewLogId = crypto.randomUUID();
  if (action === "approve") {
    // Pick a sensible role for the approved partner.
    const newRole: UserRole = target.partnerType === "volunteer" ? "volunteer_coordinator" : "org_admin";
    await db
      .update(usersTable)
      .set({
        verificationStatus: "approved",
        isActive: true,
        role: newRole,
        verificationNotes: trimmedNotes || target.verificationNotes,
        reviewedById: actor.id,
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(usersTable.id, id));

    // Activate the linked directory listing (created at registration time).
    await db
      .update(respondersTable)
      .set({ isActive: true, updatedAt: now })
      .where(eq(respondersTable.userId, id));

    await db.insert(activityLogsTable).values({
      id: reviewLogId,
      action: "registration_approved",
      description: `Approved registration for ${target.email}`,
      actorId: actor.id,
      actorName: actor.name,
      metadata: JSON.stringify({ targetUserId: id, role: newRole }),
      createdAt: now,
    });

    enqueueAuditAlert({
      action: "registration_approved",
      description: `Approved partner registration for ${target.email}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: id,
      targetUserEmail: target.email,
      targetUserName: target.name,
      occurredAt: now,
      details: { role: newRole, organizationName: target.organizationName },
    }).catch((err) => {
      logger.error({ err, targetUserId: id }, "Failed to send audit alert for registration approval");
    });

    sendRegistrationApprovedEmail({
      to: target.email,
      name: target.name,
      targetUserId: id,
      organizationName: target.organizationName,
      notes: trimmedNotes || null,
      language: recipientLanguage,
    }).catch((err: unknown) => {
      const e = err as { status?: number; providerBody?: string; attempts?: number; message?: string };
      logger.error(
        {
          err,
          targetUserId: id,
          to: target.email,
          status: e?.status,
          providerBody: e?.providerBody,
          attempts: e?.attempts,
        },
        "Failed to send approval email — admin should follow up with the partner manually",
      );
    });

    enqueuePartnerApproval({
      decision: "approved",
      partnerName: target.name,
      organizationName: target.organizationName,
      partnerEmail: target.email,
      reviewerId: actor.id,
      reviewerName: actor.name,
      notes: trimmedNotes || null,
    }).catch((err: unknown) => {
      logger.error(
        { err, targetUserId: id, reviewerId: actor.id },
        "Failed to notify other admins about partner approval",
      );
    });
  } else {
    await db
      .update(usersTable)
      .set({
        verificationStatus: "rejected",
        isActive: false,
        verificationNotes: trimmedNotes || target.verificationNotes,
        reviewedById: actor.id,
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(usersTable.id, id));

    // Leave the responder record but keep it inactive.
    await db
      .update(respondersTable)
      .set({ isActive: false, updatedAt: now })
      .where(eq(respondersTable.userId, id));

    await deleteAllSessionsForUser(id);
    await db.insert(activityLogsTable).values({
      id: reviewLogId,
      action: "registration_rejected",
      description: `Rejected registration for ${target.email}`,
      actorId: actor.id,
      actorName: actor.name,
      metadata: JSON.stringify({ targetUserId: id }),
      createdAt: now,
    });

    enqueueAuditAlert({
      action: "registration_rejected",
      description: `Rejected partner registration for ${target.email}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: id,
      targetUserEmail: target.email,
      targetUserName: target.name,
      occurredAt: now,
      details: { organizationName: target.organizationName, notes: trimmedNotes || null },
    }).catch((err) => {
      logger.error({ err, targetUserId: id }, "Failed to send audit alert for registration rejection");
    });

    sendRegistrationRejectedEmail({
      to: target.email,
      name: target.name,
      targetUserId: id,
      organizationName: target.organizationName,
      notes: trimmedNotes || target.verificationNotes,
      language: recipientLanguage,
    }).catch((err: unknown) => {
      const e = err as { status?: number; providerBody?: string; attempts?: number; message?: string };
      logger.error(
        {
          err,
          targetUserId: id,
          to: target.email,
          status: e?.status,
          providerBody: e?.providerBody,
          attempts: e?.attempts,
        },
        "Failed to send rejection email — admin should follow up with the partner manually",
      );
    });

    enqueuePartnerApproval({
      decision: "rejected",
      partnerName: target.name,
      organizationName: target.organizationName,
      partnerEmail: target.email,
      reviewerId: actor.id,
      reviewerName: actor.name,
      notes: trimmedNotes || null,
    }).catch((err: unknown) => {
      logger.error(
        { err, targetUserId: id, reviewerId: actor.id },
        "Failed to notify other admins about partner rejection",
      );
    });
  }

  const [updated] = await db.select().from(usersTable).where(eq(usersTable.id, id));

  // Notify any other admin who has the Users page open so their pending
  // list and "recent reviews" banner update within ~1 second instead of
  // waiting for the next 15-second polling tick.
  emitDashboardEvent({
    type: "registration-reviewed",
    registrationId: id,
    action,
    actorId: actor.id,
    actorName: actor.name,
    occurredAt: now.toISOString(),
  });
  // Mirror onto the Audit log channel so the standalone Audit page
  // refreshes without requiring a page reload.
  emitDashboardEvent({
    type: "audit-log-entry-added",
    entryId: reviewLogId,
    action: action === "approve" ? "registration_approved" : "registration_rejected",
    actorId: actor.id,
    occurredAt: now.toISOString(),
  });

  res.json(publicUser(updated!));
});

router.post("/", requirePermission("users:write"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const { email, name, role, password } = req.body ?? {};
  if (!email || !name || !role || !password) {
    res.status(400).json({ error: "BadRequest", message: "email, name, role, password are required" });
    return;
  }
  if (!USER_ROLES.includes(role)) {
    res.status(400).json({ error: "BadRequest", message: "Invalid role" });
    return;
  }
  const check = validatePassword(password);
  if (!check.ok) {
    res.status(400).json({ error: "BadRequest", message: check.reason });
    return;
  }
  // Validate type + format before .toLowerCase() — a truthy non-string email
  // (number/object) would otherwise throw a 500. Mirrors the registration handler.
  if (typeof email !== "string" || !EMAIL_RE.test(email.trim())) {
    res.status(400).json({ error: "BadRequest", message: "A valid email address is required." });
    return;
  }
  const normalized = email.toLowerCase().trim();
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, normalized)).limit(1);
  if (existing) {
    res.status(409).json({ error: "Conflict", message: "A user with that email already exists" });
    return;
  }
  const id = crypto.randomUUID();
  await db.insert(usersTable).values({
    id,
    email: normalized,
    name: String(name).trim(),
    role,
    passwordHash: hashPassword(password),
    mustChangePassword: true,
    isActive: true,
  });
  const userCreatedAt = new Date();
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "user_created",
    description: `User ${normalized} created with role ${role}`,
    actorId: actor.id,
    actorName: actor.name,
    metadata: JSON.stringify({ targetUserId: id, role }),
    createdAt: userCreatedAt,
  });
  enqueueAuditAlert({
    action: "user_created",
    description: `User ${normalized} created with role ${role}`,
    actorId: actor.id,
    actorName: actor.name,
    targetUserId: id,
    targetUserEmail: normalized,
    targetUserName: String(name).trim(),
    occurredAt: userCreatedAt,
    details: { role },
  }).catch((err) => {
    logger.error({ err, targetUserId: id }, "Failed to send audit alert for user creation");
  });
  const [created] = await db.select().from(usersTable).where(eq(usersTable.id, id));
  res.status(201).json(publicUser(created!));
});

// Admin-tunable global settings. Defined before the generic `/:id` PATCH
// handler so it isn't shadowed by the catch-all id route.
router.get("/admin-settings", requirePermission("users:write"), async (_req, res) => {
  const settings = await getAppSettings();
  res.json({
    emailHistoryRetentionDays: settings.emailHistoryRetentionDays,
    minEmailHistoryRetentionDays: MIN_EMAIL_HISTORY_RETENTION_DAYS,
    maxEmailHistoryRetentionDays: MAX_EMAIL_HISTORY_RETENTION_DAYS,
    defaultEmailHistoryRetentionDays: DEFAULT_EMAIL_HISTORY_RETENTION_DAYS,
    partnerDocReviewAckRetentionDays:
      settings.partnerDocReviewAckRetentionDays,
    minPartnerDocReviewAckRetentionDays:
      MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
    maxPartnerDocReviewAckRetentionDays:
      MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
    defaultPartnerDocReviewAckRetentionDays:
      DEFAULT_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
    updatedAt: settings.updatedAt,
    updatedById: settings.updatedById,
    lastEmailHistoryCleanupAt: settings.lastEmailHistoryCleanupAt,
    lastEmailHistoryCleanupDeleted: settings.lastEmailHistoryCleanupDeleted,
    lastEmailHistoryCleanupRetentionDays:
      settings.lastEmailHistoryCleanupRetentionDays,
  });
});

router.patch("/admin-settings", requirePermission("users:write"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const body = (req.body ?? {}) as {
    emailHistoryRetentionDays?: unknown;
    partnerDocReviewAckRetentionDays?: unknown;
  };
  const hasEmailHistory = body.emailHistoryRetentionDays !== undefined;
  const hasPartnerDocAck = body.partnerDocReviewAckRetentionDays !== undefined;
  if (!hasEmailHistory && !hasPartnerDocAck) {
    res.status(400).json({
      error: "BadRequest",
      message:
        "At least one of emailHistoryRetentionDays or partnerDocReviewAckRetentionDays is required.",
    });
    return;
  }

  let emailDays: number | null = null;
  if (hasEmailHistory) {
    const raw = body.emailHistoryRetentionDays;
    const days = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(days) || !Number.isInteger(days)) {
      res.status(400).json({
        error: "BadRequest",
        message: "emailHistoryRetentionDays must be a whole number of days.",
      });
      return;
    }
    if (days < MIN_EMAIL_HISTORY_RETENTION_DAYS || days > MAX_EMAIL_HISTORY_RETENTION_DAYS) {
      res.status(400).json({
        error: "BadRequest",
        message: `emailHistoryRetentionDays must be between ${MIN_EMAIL_HISTORY_RETENTION_DAYS} and ${MAX_EMAIL_HISTORY_RETENTION_DAYS} days.`,
      });
      return;
    }
    emailDays = days;
  }

  let partnerDocAckDays: number | null = null;
  if (hasPartnerDocAck) {
    const raw = body.partnerDocReviewAckRetentionDays;
    const days = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(days) || !Number.isInteger(days)) {
      res.status(400).json({
        error: "BadRequest",
        message:
          "partnerDocReviewAckRetentionDays must be a whole number of days.",
      });
      return;
    }
    if (
      days < MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS ||
      days > MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS
    ) {
      res.status(400).json({
        error: "BadRequest",
        message: `partnerDocReviewAckRetentionDays must be between ${MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS} and ${MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS} days.`,
      });
      return;
    }
    partnerDocAckDays = days;
  }

  const previous = await getAppSettings();
  let updated = previous;
  if (emailDays !== null) {
    updated = await updateEmailHistoryRetentionDays({
      days: emailDays,
      actorId: actor.id,
    });
    if (previous.emailHistoryRetentionDays !== updated.emailHistoryRetentionDays) {
      await db.insert(activityLogsTable).values({
        id: crypto.randomUUID(),
        action: "email_history_retention_changed",
        description: `Email history retention changed from ${previous.emailHistoryRetentionDays} to ${updated.emailHistoryRetentionDays} days`,
        actorId: actor.id,
        actorName: actor.name,
        metadata: JSON.stringify({
          previousDays: previous.emailHistoryRetentionDays,
          newDays: updated.emailHistoryRetentionDays,
        }),
        createdAt: new Date(),
      });
    }
  }
  if (partnerDocAckDays !== null) {
    const previousPartnerDocAck = previous.partnerDocReviewAckRetentionDays;
    const newPartnerDocAck = await updatePartnerDocReviewAckRetentionDays({
      days: partnerDocAckDays,
      actorId: actor.id,
    });
    // Re-read the row so the response reflects all of the latest fields,
    // including the bumped updatedAt/updatedById.
    updated = await getAppSettings();
    if (previousPartnerDocAck !== newPartnerDocAck) {
      await db.insert(activityLogsTable).values({
        id: crypto.randomUUID(),
        action: "partner_doc_review_ack_retention_changed",
        description: `Partner document review acknowledgement retention changed from ${previousPartnerDocAck} to ${newPartnerDocAck} days`,
        actorId: actor.id,
        actorName: actor.name,
        metadata: JSON.stringify({
          previousDays: previousPartnerDocAck,
          newDays: newPartnerDocAck,
        }),
        createdAt: new Date(),
      });
    }
  }

  res.json({
    emailHistoryRetentionDays: updated.emailHistoryRetentionDays,
    minEmailHistoryRetentionDays: MIN_EMAIL_HISTORY_RETENTION_DAYS,
    maxEmailHistoryRetentionDays: MAX_EMAIL_HISTORY_RETENTION_DAYS,
    defaultEmailHistoryRetentionDays: DEFAULT_EMAIL_HISTORY_RETENTION_DAYS,
    partnerDocReviewAckRetentionDays:
      updated.partnerDocReviewAckRetentionDays,
    minPartnerDocReviewAckRetentionDays:
      MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
    maxPartnerDocReviewAckRetentionDays:
      MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
    defaultPartnerDocReviewAckRetentionDays:
      DEFAULT_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
    updatedAt: updated.updatedAt,
    updatedById: updated.updatedById,
    lastEmailHistoryCleanupAt: updated.lastEmailHistoryCleanupAt,
    lastEmailHistoryCleanupDeleted: updated.lastEmailHistoryCleanupDeleted,
    lastEmailHistoryCleanupRetentionDays:
      updated.lastEmailHistoryCleanupRetentionDays,
  });
});

router.patch("/:id", requirePermission("users:write"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const id = String(req.params.id);
  const { role, isActive, name } = req.body ?? {};
  const [target] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!target) {
    res.status(404).json({ error: "NotFound", message: "User not found" });
    return;
  }
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof name === "string" && name.trim()) updates.name = name.trim();
  if (role) {
    if (!USER_ROLES.includes(role)) {
      res.status(400).json({ error: "BadRequest", message: "Invalid role" });
      return;
    }
    if (target.id === actor.id && role !== "super_admin" && actor.role === "super_admin") {
      res.status(400).json({ error: "BadRequest", message: "You cannot demote yourself as the only super admin." });
      return;
    }
    updates.role = role;
  }
  if (typeof isActive === "boolean") {
    if (!isActive && target.id === actor.id) {
      res.status(400).json({ error: "BadRequest", message: "You cannot deactivate yourself." });
      return;
    }
    updates.isActive = isActive;
    if (!isActive) {
      await deleteAllSessionsForUser(id);
    }
  }
  await db.update(usersTable).set(updates).where(eq(usersTable.id, id));
  const updatedAt = new Date();
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "user_updated",
    description: `User ${target.email} updated`,
    actorId: actor.id,
    actorName: actor.name,
    metadata: JSON.stringify({ targetUserId: id, updates }),
    createdAt: updatedAt,
  });
  const roleChanged = role && role !== target.role;
  const activationChanged =
    typeof isActive === "boolean" && isActive !== target.isActive;
  if (roleChanged) {
    enqueueAuditAlert({
      action: "user_role_changed",
      description: `Role for ${target.email} changed from ${target.role} to ${role}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: id,
      targetUserEmail: target.email,
      targetUserName: target.name,
      occurredAt: updatedAt,
      details: { previousRole: target.role, newRole: role },
    }).catch((err) => {
      logger.error({ err, targetUserId: id }, "Failed to send audit alert for role change");
    });
  }
  if (activationChanged) {
    const becomingActive = !!isActive;
    enqueueAuditAlert({
      action: becomingActive ? "user_reactivated" : "user_deactivated",
      description: becomingActive
        ? `Account for ${target.email} was reactivated`
        : `Account for ${target.email} was deactivated`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: id,
      targetUserEmail: target.email,
      targetUserName: target.name,
      occurredAt: updatedAt,
    }).catch((err) => {
      logger.error(
        { err, targetUserId: id },
        "Failed to send audit alert for account (de)activation",
      );
    });
  }
  const [updated] = await db.select().from(usersTable).where(eq(usersTable.id, id));
  res.json(publicUser(updated!));
});

router.post("/:id/reset-password", requirePermission("users:write"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const id = String(req.params.id);
  const { temporaryPassword } = req.body ?? {};
  const check = validatePassword(temporaryPassword ?? "");
  if (!check.ok) {
    res.status(400).json({ error: "BadRequest", message: check.reason });
    return;
  }
  const [target] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!target) {
    res.status(404).json({ error: "NotFound", message: "User not found" });
    return;
  }
  await db
    .update(usersTable)
    .set({
      passwordHash: hashPassword(temporaryPassword),
      mustChangePassword: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      updatedAt: new Date(),
    })
    .where(eq(usersTable.id, id));
  await deleteAllSessionsForUser(id);
  const resetAt = new Date();
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "password_reset",
    description: `Password reset for ${target.email}`,
    actorId: actor.id,
    actorName: actor.name,
    metadata: JSON.stringify({ targetUserId: id }),
    createdAt: resetAt,
  });
  enqueueAuditAlert({
    action: "password_reset",
    description: `Password reset for ${target.email}`,
    actorId: actor.id,
    actorName: actor.name,
    targetUserId: id,
    targetUserEmail: target.email,
    targetUserName: target.name,
    occurredAt: resetAt,
  }).catch((err) => {
    logger.error({ err, targetUserId: id }, "Failed to send audit alert for password reset");
  });
  res.json({ success: true, message: "Password reset. User must change it on next login." });
});

router.get(
  "/:id/documents/:index/download-url",
  requirePermission("users:read"),
  async (req, res) => {
    const id = String(req.params.id);
    const index = Number.parseInt(String(req.params.index), 10);
    if (!Number.isInteger(index) || index < 0) {
      res.status(400).json({ error: "BadRequest", message: "Invalid document index." });
      return;
    }
    const [target] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!target) {
      res.status(404).json({ error: "NotFound", message: "User not found." });
      return;
    }
    const docs = normalizeStoredDocuments(target.verificationDocuments);
    const doc = docs[index];
    if (!doc) {
      res.status(404).json({ error: "NotFound", message: "Document not found." });
      return;
    }
    if (!doc.url.startsWith("/objects/")) {
      res.status(400).json({ error: "BadRequest", message: "Document is not a stored upload." });
      return;
    }
    const ttlSec = 600;
    try {
      const url = await objectStorageService.getObjectEntityDownloadURL(doc.url, ttlSec);
      res.json({ url, expiresAt: new Date(Date.now() + ttlSec * 1000).toISOString() });
    } catch (err) {
      if (err instanceof ObjectNotFoundError) {
        res.status(404).json({ error: "NotFound", message: "Stored document is missing." });
        return;
      }
      req.log.error({ err }, "Failed to sign verification document URL");
      res.status(500).json({ error: "InternalServerError", message: "Could not generate download link." });
    }
  },
);

router.get("/document-removals", requirePermission("users:read"), async (_req, res) => {
  const rows = await db
    .select()
    .from(activityLogsTable)
    .where(eq(activityLogsTable.action, "verification_document_removed"))
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(100);
  if (rows.length === 0) {
    res.json([]);
    return;
  }
  const actorIds = Array.from(
    new Set(rows.map((r) => r.actorId).filter((id): id is string => typeof id === "string" && id.length > 0)),
  );
  const actors =
    actorIds.length > 0
      ? await db.select().from(usersTable).where(inArray(usersTable.id, actorIds))
      : [];
  const actorMap = new Map(actors.map((a) => [a.id, a] as const));
  const out: Array<{
    id: string;
    actorId: string | null;
    actorName: string | null;
    actorEmail: string | null;
    actorOrganizationName: string | null;
    actorPartnerType: string | null;
    removedFilename: string;
    removedUrl: string;
    removedAt: Date;
  }> = [];
  for (const row of rows) {
    const actor = row.actorId ? actorMap.get(row.actorId) : undefined;
    // Only surface removals by partners that are currently approved.
    if (!actor || actor.verificationStatus !== "approved" || !actor.partnerType) continue;
    let removedUrl = "";
    if (row.metadata) {
      try {
        const parsed = JSON.parse(row.metadata) as { removed?: unknown };
        if (typeof parsed.removed === "string") removedUrl = parsed.removed;
      } catch {
        // ignore malformed metadata
      }
    }
    if (!removedUrl) continue;
    const [doc] = normalizeStoredDocuments(JSON.stringify([removedUrl]));
    out.push({
      id: row.id,
      actorId: actor.id,
      actorName: row.actorName ?? actor.name ?? null,
      actorEmail: actor.email ?? null,
      actorOrganizationName: actor.organizationName ?? null,
      actorPartnerType: actor.partnerType ?? null,
      removedFilename: doc?.filename ?? removedUrl,
      removedUrl,
      removedAt: row.createdAt,
    });
    if (out.length >= 50) break;
  }
  res.json(out);
});

router.get("/email-failures", requirePermission("users:read"), async (_req, res) => {
  const rows = await listFailedDeliveries();
  res.json(
    rows.map((r) => ({
      id: r.id,
      targetUserId: r.targetUserId,
      kind: r.kind,
      recipientEmail: r.recipientEmail,
      subject: r.subject,
      language: r.language,
      attempts: r.attempts,
      lastError: r.lastError,
      lastErrorStatus: r.lastErrorStatus,
      lastAttemptAt: r.lastAttemptAt,
      adminAlertedAt: r.adminAlertedAt,
      targetUserName: r.targetUserName,
      targetOrganizationName: r.targetOrganizationName,
      alertRecipients: r.alertRecipients.map((ar) => ({
        adminUserId: ar.adminUserId,
        adminEmail: ar.adminEmail,
        adminName: ar.adminName,
        language: ar.language,
        alertedAt: ar.alertedAt,
      })),
    })),
  );
});

router.get("/:id/email-deliveries", requirePermission("users:read"), async (req, res) => {
  const id = String(req.params.id);
  const [target] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!target) {
    res.status(404).json({ error: "NotFound", message: "User not found." });
    return;
  }
  const filters: { status?: "sent" | "failed"; from?: Date; to?: Date } = {};
  const statusParam = typeof req.query.status === "string" ? req.query.status : undefined;
  if (statusParam && statusParam !== "all") {
    if (statusParam !== "sent" && statusParam !== "failed") {
      res
        .status(400)
        .json({ error: "BadRequest", message: "status must be 'sent', 'failed', or 'all'." });
      return;
    }
    filters.status = statusParam;
  }
  const fromParam = typeof req.query.from === "string" ? req.query.from : undefined;
  if (fromParam) {
    const d = new Date(fromParam);
    if (Number.isNaN(d.getTime())) {
      res.status(400).json({ error: "BadRequest", message: "from must be a valid ISO 8601 date." });
      return;
    }
    filters.from = d;
  }
  const toParam = typeof req.query.to === "string" ? req.query.to : undefined;
  if (toParam) {
    const d = new Date(toParam);
    if (Number.isNaN(d.getTime())) {
      res.status(400).json({ error: "BadRequest", message: "to must be a valid ISO 8601 date." });
      return;
    }
    filters.to = d;
  }
  const rows = await listDeliveriesForUser(id, filters);
  res.json(
    rows.map((r) => ({
      id: r.id,
      targetUserId: r.targetUserId,
      kind: r.kind,
      recipientEmail: r.recipientEmail,
      subject: r.subject,
      language: r.language,
      status: r.status,
      attempts: r.attempts,
      lastError: r.lastError,
      lastErrorStatus: r.lastErrorStatus,
      lastAttemptAt: r.lastAttemptAt,
      adminAlertedAt: r.adminAlertedAt,
      alertRecipients: r.alertRecipients.map((ar) => ({
        adminUserId: ar.adminUserId,
        adminEmail: ar.adminEmail,
        adminName: ar.adminName,
        language: ar.language,
        alertedAt: ar.alertedAt,
      })),
    })),
  );
});

// Streams every recorded send attempt across all partners as a CSV file
// (one row per attempt — not collapsed by recipient/kind). Honours the
// same status / from / to filters as /users/{id}/email-deliveries so the
// dashboard "Download all email history (CSV)" action can produce a full
// audit-ready export instead of just the per-partner drill-down view.
router.get(
  "/email-deliveries-export.csv",
  requirePermission("users:read"),
  async (req, res) => {
    const filters: { status?: "sent" | "failed"; from?: Date; to?: Date } = {};
    const statusParam = typeof req.query.status === "string" ? req.query.status : undefined;
    if (statusParam && statusParam !== "all") {
      if (statusParam !== "sent" && statusParam !== "failed") {
        res
          .status(400)
          .json({ error: "BadRequest", message: "status must be 'sent', 'failed', or 'all'." });
        return;
      }
      filters.status = statusParam;
    }
    const fromParam = typeof req.query.from === "string" ? req.query.from : undefined;
    if (fromParam) {
      const d = new Date(fromParam);
      if (Number.isNaN(d.getTime())) {
        res.status(400).json({ error: "BadRequest", message: "from must be a valid ISO 8601 date." });
        return;
      }
      filters.from = d;
    }
    const toParam = typeof req.query.to === "string" ? req.query.to : undefined;
    if (toParam) {
      const d = new Date(toParam);
      if (Number.isNaN(d.getTime())) {
        res.status(400).json({ error: "BadRequest", message: "to must be a valid ISO 8601 date." });
        return;
      }
      filters.to = d;
    }
    const rows = await listAllDeliveries(filters);

    const headers = [
      "timestamp",
      "kind",
      "status",
      "attempts",
      "recipient",
      "partner_name",
      "partner_organization",
      "target_user_id",
      "subject",
      "language",
      "last_error",
      "last_error_status",
    ];
    // Mitigate spreadsheet formula injection (CWE-1236): values starting
    // with =, +, -, @, tab, or CR are interpreted as formulas by Excel /
    // Google Sheets. Prefix with a single quote so they render as text.
    const escape = (v: unknown): string => {
      if (v === null || v === undefined) return "";
      let s = typeof v === "string" ? v : String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const lines: string[] = [headers.join(",")];
    for (const r of rows) {
      lines.push(
        [
          escape(r.lastAttemptAt instanceof Date ? r.lastAttemptAt.toISOString() : r.lastAttemptAt),
          escape(r.kind),
          escape(r.status),
          escape(r.attempts),
          escape(r.recipientEmail),
          escape(r.targetUserName ?? ""),
          escape(r.targetOrganizationName ?? ""),
          escape(r.targetUserId),
          escape(r.subject),
          escape(r.language),
          escape(r.lastError ?? ""),
          escape(r.lastErrorStatus ?? ""),
        ].join(","),
      );
    }
    const csv = lines.join("\r\n") + "\r\n";
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="email-history-all-${stamp}.csv"`,
    );
    // Prefix UTF-8 BOM so Excel opens Arabic / accented strings correctly.
    res.send("\uFEFF" + csv);
  },
);

router.post("/email-failures/:deliveryId/resend", requirePermission("users:write"), async (req, res) => {
  const deliveryId = String(req.params.deliveryId);
  try {
    const result = await resendDeliveryById(deliveryId);
    if (!result.ok) {
      if (result.notFound) {
        res.status(404).json({ error: "NotFound", message: "Delivery record not found." });
        return;
      }
      res.status(400).json({ error: "BadRequest", message: "Unsupported delivery kind." });
      return;
    }
    res.json({ success: true, message: "Notification resent successfully." });
  } catch (err) {
    logger.error({ err, deliveryId }, "Failed to resend notification");
    res.status(502).json({
      error: "BadGateway",
      message: "Resend attempt failed. The delivery record was updated with the new error.",
    });
  }
});

// Default look-ahead window for the upcoming-deletions preview, in days.
// Admins can override per-request with the `upcomingWindowDays` query param,
// which lets deployments with shorter or longer retention windows tune the
// preview (e.g. 3 days for a 30-day retention or 30 days for a 365-day
// retention). The bounds keep the value in a sane range and prevent costly
// scans of the entire history table.
const DEFAULT_UPCOMING_WINDOW_DAYS = 7;
const MIN_UPCOMING_WINDOW_DAYS = 1;
const MAX_UPCOMING_WINDOW_DAYS = 365;

router.get(
  "/email-history-cleanup",
  requirePermission("users:read"),
  async (req, res) => {
    const limitParam = req.query.limit;
    const offsetParam = req.query.offset;
    const sourceParam = req.query.source;
    const startDateParam = req.query.startDate;
    const endDateParam = req.query.endDate;
    const upcomingWindowDaysParam = req.query.upcomingWindowDays;
    let limit = 10;
    let offset = 0;
    if (limitParam !== undefined) {
      const parsed = Number(limitParam);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
        res.status(400).json({
          error: "BadRequest",
          message: "limit must be an integer between 1 and 50.",
        });
        return;
      }
      limit = parsed;
    }
    if (offsetParam !== undefined) {
      const parsed = Number(offsetParam);
      if (!Number.isInteger(parsed) || parsed < 0) {
        res.status(400).json({
          error: "BadRequest",
          message: "offset must be a non-negative integer.",
        });
        return;
      }
      offset = parsed;
    }

    let source: "scheduled" | "manual" | "all" = "all";
    if (sourceParam !== undefined) {
      if (sourceParam !== "scheduled" && sourceParam !== "manual" && sourceParam !== "all") {
        res.status(400).json({
          error: "BadRequest",
          message: "source must be one of 'scheduled', 'manual', or 'all'.",
        });
        return;
      }
      source = sourceParam;
    }

    let startDate: Date | undefined;
    if (typeof startDateParam === "string" && startDateParam.length > 0) {
      const d = new Date(startDateParam);
      if (Number.isNaN(d.getTime())) {
        res.status(400).json({
          error: "BadRequest",
          message: "startDate must be a valid ISO 8601 date-time.",
        });
        return;
      }
      startDate = d;
    }
    let endDate: Date | undefined;
    if (typeof endDateParam === "string" && endDateParam.length > 0) {
      const d = new Date(endDateParam);
      if (Number.isNaN(d.getTime())) {
        res.status(400).json({
          error: "BadRequest",
          message: "endDate must be a valid ISO 8601 date-time.",
        });
        return;
      }
      endDate = d;
    }
    if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
      res.status(400).json({
        error: "BadRequest",
        message: "startDate must be on or before endDate.",
      });
      return;
    }

    let upcomingWindowDays = DEFAULT_UPCOMING_WINDOW_DAYS;
    if (upcomingWindowDaysParam !== undefined) {
      const parsed = Number(upcomingWindowDaysParam);
      if (
        !Number.isInteger(parsed) ||
        parsed < MIN_UPCOMING_WINDOW_DAYS ||
        parsed > MAX_UPCOMING_WINDOW_DAYS
      ) {
        res.status(400).json({
          error: "BadRequest",
          message: `upcomingWindowDays must be an integer between ${MIN_UPCOMING_WINDOW_DAYS} and ${MAX_UPCOMING_WINDOW_DAYS}.`,
        });
        return;
      }
      upcomingWindowDays = parsed;
    }

    const filters = { source, startDate, endDate };

    const [last, recent, total] = await Promise.all([
      getLastEmailHistoryCleanup(),
      getRecentEmailHistoryCleanups(limit, offset, filters),
      getEmailHistoryCleanupCount(filters),
    ]);

    // When the filtered window has no rows but a date filter is set, look up
    // the most recent run that matches just the source filter (any date) so
    // the UI can hint how far back the admin would need to widen the date
    // range to find a result.
    let nearestRun: Awaited<ReturnType<typeof getNearestEmailHistoryCleanup>> = null;
    if (total === 0 && (startDate || endDate)) {
      nearestRun = await getNearestEmailHistoryCleanup({ source });
    }

    const nextScheduledAt = getNextScheduledEmailHistoryCleanupAt();
    const settings = await getAppSettings();
    const retentionDays = settings.emailHistoryRetentionDays;

    const now = new Date();
    const [withinWindowCount, nextScheduledRunCount, dailyBreakdown] = await Promise.all([
      countEmailHistoryNearingRetentionCutoff({
        retentionDays,
        withinDays: upcomingWindowDays,
        now,
      }),
      nextScheduledAt
        ? countEmailHistoryNearingRetentionCutoff({
            retentionDays,
            withinDays: Math.max(
              0,
              (nextScheduledAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000),
            ),
            now,
          })
        : Promise.resolve<number | null>(null),
      getEmailHistoryUpcomingDailyBreakdown({
        retentionDays,
        windowDays: upcomingWindowDays,
        now,
      }),
    ]);

    res.json({
      retentionDays,
      intervalMs: EMAIL_HISTORY_CLEANUP_INTERVAL_MS,
      nextScheduledAt: nextScheduledAt ? nextScheduledAt.toISOString() : null,
      upcomingDeletions: {
        windowDays: upcomingWindowDays,
        withinWindow: withinWindowCount,
        nextScheduledRun: nextScheduledRunCount,
        dailyBreakdown,
      },
      lastRun: last
        ? {
            activityLogId: last.activityLogId,
            ranAt: last.ranAt.toISOString(),
            deleted: last.deleted,
            cutoff: last.cutoff,
            retentionDays: last.retentionDays,
            source: last.source,
            actorName: last.actorName,
          }
        : null,
      recentRuns: recent.map((r) => ({
        activityLogId: r.activityLogId,
        ranAt: r.ranAt.toISOString(),
        deleted: r.deleted,
        cutoff: r.cutoff,
        retentionDays: r.retentionDays,
        source: r.source,
        actorName: r.actorName,
      })),
      recentRunsTotal: total,
      recentRunsLimit: limit,
      recentRunsOffset: offset,
      recentRunsSource: source,
      recentRunsStartDate: startDate ? startDate.toISOString() : null,
      recentRunsEndDate: endDate ? endDate.toISOString() : null,
      nearestRun: nearestRun
        ? {
            activityLogId: nearestRun.activityLogId,
            ranAt: nearestRun.ranAt.toISOString(),
            deleted: nearestRun.deleted,
            cutoff: nearestRun.cutoff,
            retentionDays: nearestRun.retentionDays,
            source: nearestRun.source,
            actorName: nearestRun.actorName,
          }
        : null,
    });
  },
);

router.get(
  "/email-history-cleanup/last-run",
  requirePermission("users:read"),
  async (_req, res) => {
    const last = await getLastEmailHistoryCleanup();
    if (!last) {
      res.json({
        ranAt: null,
        deleted: 0,
        cutoff: null,
        retentionDays: DEFAULT_EMAIL_HISTORY_RETENTION_DAYS,
      });
      return;
    }
    res.json({
      ranAt: last.ranAt,
      deleted: last.deleted,
      cutoff: last.cutoff,
      retentionDays: last.retentionDays,
    });
  },
);

router.post("/email-history/cleanup", requirePermission("users:write"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  // The endpoint always runs the cleanup using the currently saved retention
  // window so admins can verify the configured value immediately. The legacy
  // `retentionDays` body parameter is accepted for backward compatibility but
  // ignored; it must still be a valid integer if provided.
  const body = (req.body ?? {}) as { retentionDays?: unknown };
  if (body.retentionDays !== undefined && body.retentionDays !== null) {
    const parsed =
      typeof body.retentionDays === "number"
        ? body.retentionDays
        : Number(body.retentionDays);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 3650) {
      res.status(400).json({
        error: "BadRequest",
        message: "retentionDays must be an integer between 1 and 3650.",
      });
      return;
    }
  }
  let result;
  try {
    result = await runEmailHistoryCleanup();
  } catch (err) {
    logger.error({ err, actorId: actor.id }, "Manual email history cleanup failed");
    res.status(500).json({
      error: "InternalServerError",
      message: "Could not run the email history cleanup.",
    });
    return;
  }
  const ranAt = new Date();
  try {
    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: EMAIL_HISTORY_CLEANUP_ACTION,
      description: `${actor.name} ran the email history cleanup (deleted ${result.deleted} row${
        result.deleted === 1 ? "" : "s"
      } older than ${result.retentionDays} day${result.retentionDays === 1 ? "" : "s"})`,
      actorId: actor.id,
      actorName: actor.name,
      metadata: JSON.stringify({
        deleted: result.deleted,
        retentionDays: result.retentionDays,
        cutoff: result.cutoff.toISOString(),
        ranAt: ranAt.toISOString(),
        manual: true,
      }),
      createdAt: ranAt,
    });
  } catch (err) {
    // The cleanup itself succeeded; don't fail the request if the audit-log
    // insert hiccuped — just record it for operators.
    logger.error(
      { err, actorId: actor.id, deleted: result.deleted },
      "Failed to record manual email history cleanup activity log",
    );
  }
  res.json({
    deleted: result.deleted,
    retentionDays: result.retentionDays,
    cutoff: result.cutoff.toISOString(),
  });
});

router.post(
  "/upload-cleanup/run",
  requirePermission("users:write"),
  async (req, res) => {
    const actor = (req as AuthedRequest).user;
    let result;
    try {
      result = await runAbandonedUploadCleanup({
        actor: { id: actor.id, name: actor.name },
      });
    } catch (err) {
      logger.error(
        { err, actorId: actor.id },
        "Manual abandoned upload cleanup failed",
      );
      res.status(500).json({
        error: "InternalServerError",
        message: "Could not run the abandoned upload cleanup.",
      });
      return;
    }
    if (!result) {
      res.status(503).json({
        error: "ServiceUnavailable",
        message:
          "Abandoned upload cleanup is unavailable: object storage is not configured.",
      });
      return;
    }
    res.json({
      ranAt: new Date().toISOString(),
      scanned: result.scanned,
      deleted: result.deleted,
      skippedRecent: result.skippedRecent,
      skippedReferenced: result.skippedReferenced,
      errors: result.errors,
      bytesFreed: result.bytesFreed,
      source: "manual",
      actorName: actor.name,
    });
  },
);

router.get(
  "/upload-cleanup",
  requirePermission("users:read"),
  async (req, res) => {
    const limitParam = req.query.limit;
    const offsetParam = req.query.offset;
    const sourceParam = req.query.source;
    const startDateParam = req.query.startDate;
    const endDateParam = req.query.endDate;
    let limit = 10;
    let offset = 0;
    if (limitParam !== undefined) {
      const parsed = Number(limitParam);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
        res.status(400).json({
          error: "BadRequest",
          message: "limit must be an integer between 1 and 50.",
        });
        return;
      }
      limit = parsed;
    }
    if (offsetParam !== undefined) {
      const parsed = Number(offsetParam);
      if (!Number.isInteger(parsed) || parsed < 0) {
        res.status(400).json({
          error: "BadRequest",
          message: "offset must be a non-negative integer.",
        });
        return;
      }
      offset = parsed;
    }
    let source: AbandonedUploadCleanupSourceFilter = "all";
    if (sourceParam !== undefined) {
      if (
        sourceParam !== "scheduled" &&
        sourceParam !== "manual" &&
        sourceParam !== "all"
      ) {
        res.status(400).json({
          error: "BadRequest",
          message: "source must be one of 'scheduled', 'manual', or 'all'.",
        });
        return;
      }
      source = sourceParam;
    }

    let startDate: Date | undefined;
    if (typeof startDateParam === "string" && startDateParam.length > 0) {
      const d = new Date(startDateParam);
      if (Number.isNaN(d.getTime())) {
        res.status(400).json({
          error: "BadRequest",
          message: "startDate must be a valid ISO 8601 date-time.",
        });
        return;
      }
      startDate = d;
    }
    let endDate: Date | undefined;
    if (typeof endDateParam === "string" && endDateParam.length > 0) {
      const d = new Date(endDateParam);
      if (Number.isNaN(d.getTime())) {
        res.status(400).json({
          error: "BadRequest",
          message: "endDate must be a valid ISO 8601 date-time.",
        });
        return;
      }
      endDate = d;
    }
    if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
      res.status(400).json({
        error: "BadRequest",
        message: "startDate must be on or before endDate.",
      });
      return;
    }

    const filters = { source, startDate, endDate };

    const [recentRuns, total, lastUnfiltered, emptyViewDigest, lastFailedRun] =
      await Promise.all([
        getRecentAbandonedUploadCleanups(limit, offset, filters),
        getAbandonedUploadCleanupCount(filters),
        // The "lastRun" surfaced at the top of the widget should always reflect
        // the most recent run regardless of filters, mirroring the email-history
        // cleanup behaviour.
        getRecentAbandonedUploadCleanups(1, 0),
        getAbandonedUploadCleanupEmptyViewDigest(30),
        // Backs the dashboard banner that nudges admins when a recent
        // cleanup run reported errors. Capped to a 7-day window so old
        // failures don't keep nagging once they age out.
        getMostRecentFailedAbandonedUploadCleanup(),
      ]);

    let nearestRun: Awaited<
      ReturnType<typeof getNearestAbandonedUploadCleanup>
    > = null;
    if (total === 0 && (startDate || endDate)) {
      nearestRun = await getNearestAbandonedUploadCleanup({ source });
    }

    // Record the empty-view metric so admins can later see how often each
    // filter combination turns up empty (the recorder dedupes per actor +
    // combo within an hour to avoid noise from refetches).
    if (total === 0) {
      const actor = (req as AuthedRequest).user;
      recordAbandonedUploadCleanupEmptyView({
        actor: { id: actor.id, name: actor.name },
        filters,
      }).catch((err) => {
        logger.warn(
          { err },
          "Failed to record abandoned upload cleanup empty-view",
        );
      });
    }

    const lastRun = lastUnfiltered[0] ?? null;
    res.json({
      intervalMs: ABANDONED_UPLOAD_CLEANUP_INTERVAL_MS,
      lastRun,
      recentRuns,
      recentRunsTotal: total,
      recentRunsLimit: limit,
      recentRunsOffset: offset,
      recentRunsSource: source,
      recentRunsStartDate: startDate ? startDate.toISOString() : null,
      recentRunsEndDate: endDate ? endDate.toISOString() : null,
      nearestRun,
      emptyViewDigest,
      lastFailedRun,
    });
  },
);

router.get(
  "/document-review-ack-cleanup/last-run",
  requirePermission("users:read"),
  async (_req, res) => {
    const [last, currentRetentionDays] = await Promise.all([
      getLastPartnerDocReviewAckCleanup(),
      getPartnerDocReviewAckRetentionDays(),
    ]);
    if (!last) {
      res.json({
        ranAt: null,
        deleted: 0,
        cutoff: null,
        retentionDays: currentRetentionDays,
      });
      return;
    }
    res.json({
      ranAt: last.ranAt,
      deleted: last.deleted,
      cutoff: last.cutoff,
      retentionDays: last.retentionDays,
    });
  },
);

router.get(
  "/document-review-ack-cleanup/recent-runs",
  requirePermission("users:read"),
  async (req, res) => {
    const limitParam = req.query.limit;
    const offsetParam = req.query.offset;
    const sourceParam = req.query.source;
    const startDateParam = req.query.startDate;
    const endDateParam = req.query.endDate;
    let limit = 10;
    let offset = 0;
    if (limitParam !== undefined) {
      const parsed = Number(limitParam);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
        res.status(400).json({
          error: "BadRequest",
          message: "limit must be an integer between 1 and 50.",
        });
        return;
      }
      limit = parsed;
    }
    if (offsetParam !== undefined) {
      const parsed = Number(offsetParam);
      if (!Number.isInteger(parsed) || parsed < 0) {
        res.status(400).json({
          error: "BadRequest",
          message: "offset must be a non-negative integer.",
        });
        return;
      }
      offset = parsed;
    }
    let source: PartnerDocReviewAckCleanupSourceFilter = "all";
    if (sourceParam !== undefined) {
      if (
        sourceParam !== "scheduled" &&
        sourceParam !== "manual" &&
        sourceParam !== "all"
      ) {
        res.status(400).json({
          error: "BadRequest",
          message: "source must be one of 'scheduled', 'manual', or 'all'.",
        });
        return;
      }
      source = sourceParam;
    }

    let startDate: Date | undefined;
    if (typeof startDateParam === "string" && startDateParam.length > 0) {
      const d = new Date(startDateParam);
      if (Number.isNaN(d.getTime())) {
        res.status(400).json({
          error: "BadRequest",
          message: "startDate must be a valid ISO 8601 date-time.",
        });
        return;
      }
      startDate = d;
    }
    let endDate: Date | undefined;
    if (typeof endDateParam === "string" && endDateParam.length > 0) {
      const d = new Date(endDateParam);
      if (Number.isNaN(d.getTime())) {
        res.status(400).json({
          error: "BadRequest",
          message: "endDate must be a valid ISO 8601 date-time.",
        });
        return;
      }
      endDate = d;
    }
    if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
      res.status(400).json({
        error: "BadRequest",
        message: "startDate must be on or before endDate.",
      });
      return;
    }

    const filters = { source, startDate, endDate };

    const [recentRuns, total] = await Promise.all([
      getRecentPartnerDocReviewAckCleanups(limit, offset, filters),
      getPartnerDocReviewAckCleanupCount(filters),
    ]);

    let nearestRun: Awaited<
      ReturnType<typeof getNearestPartnerDocReviewAckCleanup>
    > = null;
    if (total === 0 && (startDate || endDate)) {
      nearestRun = await getNearestPartnerDocReviewAckCleanup({ source });
    }

    res.json({
      recentRuns,
      recentRunsTotal: total,
      recentRunsLimit: limit,
      recentRunsOffset: offset,
      recentRunsSource: source,
      recentRunsStartDate: startDate ? startDate.toISOString() : null,
      recentRunsEndDate: endDate ? endDate.toISOString() : null,
      nearestRun,
    });
  },
);

router.post(
  "/document-review-ack-cleanup",
  requirePermission("users:write"),
  async (req, res) => {
    const actor = (req as AuthedRequest).user;
    const body = (req.body ?? {}) as { retentionDays?: unknown };
    let retentionDays: number | undefined;
    if (body.retentionDays !== undefined && body.retentionDays !== null) {
      const parsed =
        typeof body.retentionDays === "number"
          ? body.retentionDays
          : Number(body.retentionDays);
      if (
        !Number.isFinite(parsed) ||
        parsed < MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS ||
        parsed > MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS
      ) {
        res.status(400).json({
          error: "BadRequest",
          message: `retentionDays must be an integer between ${MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS} and ${MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS}.`,
        });
        return;
      }
      retentionDays = Math.floor(parsed);
    }
    try {
      // When retentionDays is omitted, runPartnerDocReviewAckCleanup falls
      // back to the value persisted in admin_settings, so manual "Run cleanup
      // now" matches the schedule.
      const result = await runPartnerDocReviewAckCleanup({
        ...(retentionDays !== undefined ? { retentionDays } : {}),
        actor: { id: actor.id, name: actor.name },
      });
      res.json({
        deleted: result.deleted,
        retentionDays: result.retentionDays,
        cutoff: result.cutoff.toISOString(),
      });
    } catch (err) {
      logger.error(
        { err, actorId: actor.id },
        "Manual partner document review ack cleanup failed",
      );
      res.status(500).json({
        error: "InternalServerError",
        message: "Could not run the partner document review ack cleanup.",
      });
    }
  },
);

const DOC_UPDATE_WINDOW_DAYS = 30;
const DOC_UPDATE_ACTIONS = [
  "verification_document_added",
  "verification_document_removed",
];

const PARTNER_NOTE_EDIT_ACTION = "partner_documents_note_edited";

function classifyNoteChange(
  previous: string | null,
  next: string | null,
): "added" | "edited" | "cleared" | null {
  const prev = previous ?? null;
  const nxt = next ?? null;
  if (prev === nxt) return null;
  if (!prev && nxt) return "added";
  if (prev && !nxt) return "cleared";
  return "edited";
}

function describeNoteChange(
  changeType: "added" | "edited" | "cleared",
  actorName: string,
  partnerLabel: string,
): string {
  switch (changeType) {
    case "added":
      return `${actorName} added a reviewer note for ${partnerLabel}`;
    case "edited":
      return `${actorName} edited their reviewer note for ${partnerLabel}`;
    case "cleared":
      return `${actorName} cleared their reviewer note for ${partnerLabel}`;
  }
}

// Heuristic for pairing a removed verification document with the added entry
// that most likely replaces it (e.g. an expired permit swapped for a renewed
// copy). The pairing is intentionally conservative: an added/removed pair must
// either share the same normalised base filename, or share the same file
// extension AND have happened within a couple of hours of each other. The
// matching helpers live in `../lib/documentReplacementPairing.js` so the
// audit log endpoint can apply the same heuristic to its own list of
// document-add/remove activity rows.

router.get("/document-updates", requirePermission("users:read"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const includeAcknowledged =
    String(req.query.includeAcknowledged ?? "").toLowerCase() === "true";
  const since = new Date(
    Date.now() - DOC_UPDATE_WINDOW_DAYS * 24 * 60 * 60 * 1000,
  );

  const events = await db
    .select()
    .from(activityLogsTable)
    .where(
      and(
        inArray(activityLogsTable.action, DOC_UPDATE_ACTIONS),
        gte(activityLogsTable.createdAt, since),
      ),
    )
    .orderBy(desc(activityLogsTable.createdAt));

  const eventsByPartner = new Map<
    string,
    Array<typeof activityLogsTable.$inferSelect>
  >();
  for (const ev of events) {
    if (!ev.actorId) continue;
    const list = eventsByPartner.get(ev.actorId) ?? [];
    list.push(ev);
    eventsByPartner.set(ev.actorId, list);
  }

  const partnerIds = Array.from(eventsByPartner.keys());

  if (partnerIds.length === 0) {
    res.json([]);
    return;
  }

  const partners = await db
    .select()
    .from(usersTable)
    .where(
      and(
        inArray(usersTable.id, partnerIds),
        eq(usersTable.verificationStatus, "approved"),
      ),
    );

  const allAcks = await db
    .select({
      adminId: partnerDocumentReviewAcksTable.adminId,
      partnerId: partnerDocumentReviewAcksTable.partnerId,
      acknowledgedAt: partnerDocumentReviewAcksTable.acknowledgedAt,
      acknowledgedThrough: partnerDocumentReviewAcksTable.acknowledgedThrough,
      reviewerNote: partnerDocumentReviewAcksTable.reviewerNote,
      reviewerNoteUpdatedAt:
        partnerDocumentReviewAcksTable.reviewerNoteUpdatedAt,
      adminName: usersTable.name,
      adminRole: usersTable.role,
      adminIsActive: usersTable.isActive,
    })
    .from(partnerDocumentReviewAcksTable)
    .innerJoin(
      usersTable,
      eq(usersTable.id, partnerDocumentReviewAcksTable.adminId),
    )
    .where(inArray(partnerDocumentReviewAcksTable.partnerId, partnerIds));

  // Per-actor "this isn't really a replacement" rejections so the pairing
  // heuristic skips them on this admin's view (Task #94).
  const actorRejections = await db
    .select({
      partnerId: partnerDocumentReplacementRejectionsTable.partnerId,
      addedEventId: partnerDocumentReplacementRejectionsTable.addedEventId,
      removedEventId: partnerDocumentReplacementRejectionsTable.removedEventId,
      rejectedAt: partnerDocumentReplacementRejectionsTable.rejectedAt,
    })
    .from(partnerDocumentReplacementRejectionsTable)
    .where(
      and(
        eq(partnerDocumentReplacementRejectionsTable.adminId, actor.id),
        inArray(
          partnerDocumentReplacementRejectionsTable.partnerId,
          partnerIds,
        ),
      ),
    );
  const rejectedKeysByPartner = new Map<string, Set<string>>();
  const rejectedAtByKey = new Map<string, string>();
  for (const r of actorRejections) {
    const set = rejectedKeysByPartner.get(r.partnerId) ?? new Set<string>();
    const key = `${r.addedEventId}|${r.removedEventId}`;
    set.add(key);
    rejectedKeysByPartner.set(r.partnerId, set);
    rejectedAtByKey.set(`${r.partnerId}|${key}`, r.rejectedAt.toISOString());
  }

  const acksByPartner = new Map<string, typeof allAcks>();
  for (const a of allAcks) {
    const arr = acksByPartner.get(a.partnerId) ?? [];
    arr.push(a);
    acksByPartner.set(a.partnerId, arr);
  }

  const adminRolesWithUsersRead: UserRole[] = (USER_ROLES as readonly UserRole[]).filter(
    (r) => hasPermission(r, "users:read"),
  );
  const [{ count: activeAdminCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usersTable)
    .where(
      and(
        eq(usersTable.isActive, true),
        inArray(usersTable.role, adminRolesWithUsersRead),
      ),
    );
  const totalActiveAdmins = Number(activeAdminCount) || 0;

  function parseMeta(raw: string | null): Record<string, unknown> {
    if (!raw) return {};
    try {
      const v = JSON.parse(raw);
      return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  const items = partners
    .map((p) => {
      const partnerEvents = eventsByPartner.get(p.id) ?? [];
      const latestUpdateAt = partnerEvents.reduce<Date>((acc, e) => {
        const d = new Date(e.createdAt);
        return d.getTime() > acc.getTime() ? d : acc;
      }, new Date(0));

      const partnerAcks = acksByPartner.get(p.id) ?? [];
      const ownAck = partnerAcks.find((a) => a.adminId === actor.id);
      const acknowledged =
        !!ownAck &&
        new Date(ownAck.acknowledgedThrough).getTime() >= latestUpdateAt.getTime();

      const recentlyAdded: Array<{
        eventId: string;
        url: string | null;
        filename: string | null;
        addedAt: string;
        pairId: string | null;
        unpairedByActor: boolean;
        unpairedFromEventId: string | null;
        unpairedAt: string | null;
      }> = [];
      const recentlyRemoved: Array<{
        eventId: string;
        url: string | null;
        filename: string | null;
        removedAt: string;
        pairId: string | null;
        unpairedByActor: boolean;
        unpairedFromEventId: string | null;
        unpairedAt: string | null;
      }> = [];
      for (const ev of partnerEvents) {
        const meta = parseMeta(ev.metadata);
        const url = typeof meta.url === "string" ? meta.url : null;
        const removedUrl = typeof meta.removed === "string" ? meta.removed : null;
        const filename =
          typeof meta.filename === "string" ? meta.filename : null;
        const removedFilename =
          typeof meta.removedFilename === "string" ? meta.removedFilename : null;
        if (ev.action === "verification_document_added") {
          recentlyAdded.push({
            eventId: ev.id,
            url,
            filename,
            addedAt: new Date(ev.createdAt).toISOString(),
            pairId: null,
            unpairedByActor: false,
            unpairedFromEventId: null,
            unpairedAt: null,
          });
        } else if (ev.action === "verification_document_removed") {
          recentlyRemoved.push({
            eventId: ev.id,
            url: removedUrl,
            filename:
              removedFilename ??
              (removedUrl
                ? removedUrl.split("/").filter(Boolean).pop() ?? null
                : null),
            removedAt: new Date(ev.createdAt).toISOString(),
            pairId: null,
            unpairedByActor: false,
            unpairedFromEventId: null,
            unpairedAt: null,
          });
        }
      }

      const partnerRejectedKeys =
        rejectedKeysByPartner.get(p.id) ?? new Set<string>();
      const candidateAdded = recentlyAdded.map((a) => ({
        url: a.url,
        filename: a.filename,
        at: a.addedAt,
      }));
      const candidateRemoved = recentlyRemoved.map((r) => ({
        url: r.url,
        filename: r.filename,
        at: r.removedAt,
      }));
      const pairs = pairReplacements(
        candidateAdded,
        candidateRemoved,
        (_a, _r, ctx) => {
          const addedEv = recentlyAdded[ctx.addedIndex]?.eventId;
          const removedEv = recentlyRemoved[ctx.removedIndex]?.eventId;
          if (!addedEv || !removedEv) return false;
          return partnerRejectedKeys.has(`${addedEv}|${removedEv}`);
        },
      );

      // Re-run the pairing WITHOUT rejection filtering so we know which
      // entries the heuristic _would_ have paired but the actor rejected.
      // That lets the UI show an "undo unpair" affordance on those
      // standalone added/removed rows. We use a separate pass instead of
      // mutating the rejection set so the actor-facing pair set is
      // unaffected.
      if (partnerRejectedKeys.size > 0) {
        const wouldPair = pairReplacements(candidateAdded, candidateRemoved);
        for (const wp of wouldPair) {
          const aEv = recentlyAdded[wp.addedIndex]?.eventId;
          const rEv = recentlyRemoved[wp.removedIndex]?.eventId;
          if (!aEv || !rEv) continue;
          const key = `${aEv}|${rEv}`;
          if (!partnerRejectedKeys.has(key)) continue;
          const a = recentlyAdded[wp.addedIndex]!;
          const r = recentlyRemoved[wp.removedIndex]!;
          if (!a.pairId) {
            a.unpairedByActor = true;
            a.unpairedFromEventId = rEv;
            a.unpairedAt =
              rejectedAtByKey.get(`${p.id}|${key}`) ?? null;
          }
          if (!r.pairId) {
            r.unpairedByActor = true;
            r.unpairedFromEventId = aEv;
            r.unpairedAt =
              rejectedAtByKey.get(`${p.id}|${key}`) ?? null;
          }
        }
      }

      const replacements = pairs.map((p) => {
        recentlyAdded[p.addedIndex]!.pairId = p.pairId;
        recentlyRemoved[p.removedIndex]!.pairId = p.pairId;
        const a = recentlyAdded[p.addedIndex]!;
        const r = recentlyRemoved[p.removedIndex]!;
        return {
          pairId: p.pairId,
          reason: p.reason,
          added: {
            eventId: a.eventId,
            url: a.url,
            filename: a.filename,
            addedAt: a.addedAt,
          },
          removed: {
            eventId: r.eventId,
            url: r.url,
            filename: r.filename,
            removedAt: r.removedAt,
          },
        };
      });

      const peerAcks = partnerAcks
        .filter(
          (a) =>
            a.adminId !== actor.id &&
            new Date(a.acknowledgedThrough).getTime() >= latestUpdateAt.getTime(),
        )
        .map((a) => ({
          adminId: a.adminId,
          adminName: a.adminName,
          adminIsActive: !!a.adminIsActive,
          acknowledgedAt: a.acknowledgedAt.toISOString(),
          reviewerNote: a.reviewerNote ?? null,
          reviewerNoteUpdatedAt: a.reviewerNoteUpdatedAt
            ? a.reviewerNoteUpdatedAt.toISOString()
            : null,
          // Entries surfaced via `peerAcks` are by definition still in
          // sync with the latest update — the filter above guarantees
          // it. Set the flag explicitly so the shared
          // PartnerDocumentPeerAck schema stays unambiguous on the wire.
          isCurrent: true,
        }))
        .sort((a, b) => a.acknowledgedAt.localeCompare(b.acknowledgedAt));

      // Task #252: surface the broader "who has reviewed this partner
      // recently" history so admins who weren't connected when a peer
      // acked still see the most-recent reviewer + relative timestamp on
      // the row. Unlike `peerAcks`, this list is NOT invalidated by a
      // newer doc upload — peers whose ack is now stale still appear,
      // marked with `isCurrent: false` so the UI can disambiguate.
      const recentPeerReviews = partnerAcks
        .filter((a) => a.adminId !== actor.id)
        .map((a) => ({
          adminId: a.adminId,
          adminName: a.adminName,
          adminIsActive: !!a.adminIsActive,
          acknowledgedAt: a.acknowledgedAt.toISOString(),
          reviewerNote: a.reviewerNote ?? null,
          reviewerNoteUpdatedAt: a.reviewerNoteUpdatedAt
            ? a.reviewerNoteUpdatedAt.toISOString()
            : null,
          isCurrent:
            new Date(a.acknowledgedThrough).getTime() >=
            latestUpdateAt.getTime(),
        }))
        // Newest acknowledgement first so the UI can pluck [0] for the
        // "Last reviewed by …" line without an extra reduce.
        .sort((a, b) => b.acknowledgedAt.localeCompare(a.acknowledgedAt));

      const activeAcksForLatest = partnerAcks.filter(
        (a) =>
          a.adminIsActive &&
          adminRolesWithUsersRead.includes(a.adminRole as UserRole) &&
          new Date(a.acknowledgedThrough).getTime() >= latestUpdateAt.getTime(),
      );
      const allActiveAdminsAcked =
        totalActiveAdmins > 0 && activeAcksForLatest.length >= totalActiveAdmins;
      return {
        partnerId: p.id,
        name: p.name,
        email: p.email,
        organizationName: p.organizationName,
        partnerType: p.partnerType,
        latestUpdateAt: latestUpdateAt.toISOString(),
        recentUpdateCount: partnerEvents.length,
        recentlyAddedCount: recentlyAdded.length,
        recentlyRemovedCount: recentlyRemoved.length,
        recentlyAdded,
        recentlyRemoved,
        replacements,
        verificationDocuments: normalizeStoredDocuments(p.verificationDocuments),
        acknowledged,
        acknowledgedAt: ownAck ? ownAck.acknowledgedAt.toISOString() : null,
        acknowledgedThrough: ownAck ? ownAck.acknowledgedThrough.toISOString() : null,
        reviewerNote: ownAck ? ownAck.reviewerNote ?? null : null,
        reviewerNoteUpdatedAt:
          ownAck && ownAck.reviewerNoteUpdatedAt
            ? ownAck.reviewerNoteUpdatedAt.toISOString()
            : null,
        peerAcks,
        recentPeerReviews,
        activeAdminCount: totalActiveAdmins,
        allActiveAdminsAcked,
      };
    })
    .filter((row) => includeAcknowledged || !row.acknowledged)
    .sort(
      (a, b) =>
        new Date(b.latestUpdateAt).getTime() -
        new Date(a.latestUpdateAt).getTime(),
    );

  res.json(items);
});

// Task #94 — let admins flag a "likely replacement" guess as wrong. The
// pairing is heuristic and occasionally pairs two unrelated documents
// that happened to be uploaded close together. This endpoint records the
// rejection per-admin so the same admin's view of the partner row splits
// the two entries back into the regular added/removed columns. Other
// admins still see the heuristic's pairing on their own view.
router.post(
  "/document-updates/:partnerId/reject-pair",
  requirePermission("users:write"),
  async (req, res) => {
    const actor = (req as AuthedRequest).user;
    const partnerId = String(req.params.partnerId);

    const body = req.body as
      | {
          addedEventId?: unknown;
          removedEventId?: unknown;
          reason?: unknown;
        }
      | undefined;
    const addedEventId =
      body && typeof body.addedEventId === "string"
        ? body.addedEventId.trim()
        : "";
    const removedEventId =
      body && typeof body.removedEventId === "string"
        ? body.removedEventId.trim()
        : "";
    if (!addedEventId || !removedEventId) {
      res.status(400).json({
        error: "BadRequest",
        message: "addedEventId and removedEventId are required strings.",
      });
      return;
    }
    if (addedEventId.length > 36 || removedEventId.length > 36) {
      res.status(400).json({
        error: "BadRequest",
        message: "addedEventId / removedEventId must be at most 36 characters.",
      });
      return;
    }
    let reason: string | null = null;
    if (body && body.reason !== undefined && body.reason !== null) {
      if (typeof body.reason !== "string") {
        res.status(400).json({
          error: "BadRequest",
          message: "reason must be a string when provided.",
        });
        return;
      }
      const trimmed = body.reason.trim();
      if (trimmed.length > 500) {
        res.status(400).json({
          error: "BadRequest",
          message: "reason must be at most 500 characters.",
        });
        return;
      }
      reason = trimmed.length > 0 ? trimmed : null;
    }

    // Confirm the partner exists (don't gate on verificationStatus — an
    // admin may unpair entries on a partner whose status changed mid-review).
    const [partner] = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        organizationName: usersTable.organizationName,
      })
      .from(usersTable)
      .where(eq(usersTable.id, partnerId))
      .limit(1);
    if (!partner) {
      res
        .status(404)
        .json({ error: "NotFound", message: "Partner not found." });
      return;
    }

    // Validate that both event ids actually exist, belong to this partner,
    // and are an add/remove pair (not e.g. two adds). This prevents an
    // admin from injecting arbitrary ids.
    const events = await db
      .select({
        id: activityLogsTable.id,
        action: activityLogsTable.action,
        actorId: activityLogsTable.actorId,
      })
      .from(activityLogsTable)
      .where(
        and(
          inArray(activityLogsTable.id, [addedEventId, removedEventId]),
          eq(activityLogsTable.actorId, partnerId),
          inArray(activityLogsTable.action, DOC_UPDATE_ACTIONS),
        ),
      );
    const addedEv = events.find(
      (e) => e.id === addedEventId && e.action === "verification_document_added",
    );
    const removedEv = events.find(
      (e) =>
        e.id === removedEventId &&
        e.action === "verification_document_removed",
    );
    if (!addedEv || !removedEv) {
      res.status(404).json({
        error: "NotFound",
        message:
          "One or both of the referenced document events could not be found for this partner.",
      });
      return;
    }

    // Idempotent: re-rejecting the same pair just refreshes the row.
    const [existing] = await db
      .select()
      .from(partnerDocumentReplacementRejectionsTable)
      .where(
        and(
          eq(partnerDocumentReplacementRejectionsTable.adminId, actor.id),
          eq(
            partnerDocumentReplacementRejectionsTable.addedEventId,
            addedEventId,
          ),
          eq(
            partnerDocumentReplacementRejectionsTable.removedEventId,
            removedEventId,
          ),
        ),
      )
      .limit(1);

    const now = new Date();
    let rejectionId: string;
    // Track the effective rejected-at so the response always matches the
    // row stored in the database (the previous `rejectedAt` was returned
    // even when an existing row's reason was updated and refreshed).
    let effectiveRejectedAt: Date;
    if (existing) {
      rejectionId = existing.id;
      if ((existing.reason ?? null) !== reason) {
        await db
          .update(partnerDocumentReplacementRejectionsTable)
          .set({ reason, rejectedAt: now })
          .where(
            eq(partnerDocumentReplacementRejectionsTable.id, existing.id),
          );
        effectiveRejectedAt = now;
      } else {
        effectiveRejectedAt = existing.rejectedAt;
      }
    } else {
      rejectionId = crypto.randomUUID();
      await db.insert(partnerDocumentReplacementRejectionsTable).values({
        id: rejectionId,
        adminId: actor.id,
        partnerId,
        addedEventId,
        removedEventId,
        reason,
      });
      effectiveRejectedAt = now;
    }

    const partnerLabel = partner.organizationName ?? partner.name;
    const rejectLogId = crypto.randomUUID();
    await db.insert(activityLogsTable).values({
      id: rejectLogId,
      action: "partner_documents_pair_rejected",
      description: reason
        ? `${actor.name} flagged a likely-replacement pair as wrong for ${partnerLabel} with a note`
        : `${actor.name} flagged a likely-replacement pair as wrong for ${partnerLabel}`,
      actorId: actor.id,
      actorName: actor.name,
      metadata: JSON.stringify({
        partnerId,
        targetUserId: partnerId,
        partnerName: partnerLabel,
        rejectionId,
        addedEventId,
        removedEventId,
        reason,
      }),
      createdAt: now,
    });
    // Refresh other admins' Doc updates tab so they see the unpaired
    // entries split back out, and the Audit log for the new entry.
    emitDashboardEvent({
      type: "doc-updates-changed",
      partnerId,
      partnerName: partnerLabel ?? null,
      change: "pair-rejected",
      actorId: actor.id,
      actorName: actor.name,
      occurredAt: now.toISOString(),
    });
    emitDashboardEvent({
      type: "audit-log-entry-added",
      entryId: rejectLogId,
      action: "partner_documents_pair_rejected",
      actorId: actor.id,
      occurredAt: now.toISOString(),
    });

    res.json({
      partnerId,
      rejected: true,
      rejectionId,
      addedEventId,
      removedEventId,
      reason,
      rejectedAt: effectiveRejectedAt.toISOString(),
    });
  },
);

// Undo a previous "not a replacement" decision: removes the per-admin
// rejection row so the heuristic is allowed to pair the two entries again
// on this admin's view.
router.delete(
  "/document-updates/:partnerId/reject-pair",
  requirePermission("users:write"),
  async (req, res) => {
    const actor = (req as AuthedRequest).user;
    const partnerId = String(req.params.partnerId);

    const fromQuery = (key: string): string => {
      const v = req.query[key];
      if (typeof v === "string") return v.trim();
      return "";
    };
    const body = (req.body as
      | { addedEventId?: unknown; removedEventId?: unknown }
      | undefined) ?? {};
    const addedEventId =
      typeof body.addedEventId === "string"
        ? body.addedEventId.trim()
        : fromQuery("addedEventId");
    const removedEventId =
      typeof body.removedEventId === "string"
        ? body.removedEventId.trim()
        : fromQuery("removedEventId");
    if (!addedEventId || !removedEventId) {
      res.status(400).json({
        error: "BadRequest",
        message: "addedEventId and removedEventId are required.",
      });
      return;
    }

    const [existing] = await db
      .select()
      .from(partnerDocumentReplacementRejectionsTable)
      .where(
        and(
          eq(partnerDocumentReplacementRejectionsTable.adminId, actor.id),
          eq(partnerDocumentReplacementRejectionsTable.partnerId, partnerId),
          eq(
            partnerDocumentReplacementRejectionsTable.addedEventId,
            addedEventId,
          ),
          eq(
            partnerDocumentReplacementRejectionsTable.removedEventId,
            removedEventId,
          ),
        ),
      )
      .limit(1);
    if (!existing) {
      res.status(404).json({
        error: "NotFound",
        message: "No rejection found to undo.",
      });
      return;
    }

    await db
      .delete(partnerDocumentReplacementRejectionsTable)
      .where(eq(partnerDocumentReplacementRejectionsTable.id, existing.id));

    const [partner] = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        organizationName: usersTable.organizationName,
      })
      .from(usersTable)
      .where(eq(usersTable.id, partnerId))
      .limit(1);
    const partnerLabel = partner
      ? partner.organizationName ?? partner.name
      : partnerId;
    const restoreLogId = crypto.randomUUID();
    const restoredAt = new Date();
    await db.insert(activityLogsTable).values({
      id: restoreLogId,
      action: "partner_documents_pair_restored",
      description: `${actor.name} restored a previously-rejected likely-replacement pair for ${partnerLabel}`,
      actorId: actor.id,
      actorName: actor.name,
      metadata: JSON.stringify({
        partnerId,
        targetUserId: partnerId,
        partnerName: partnerLabel,
        rejectionId: existing.id,
        addedEventId,
        removedEventId,
      }),
      createdAt: restoredAt,
    });
    // Refresh other admins' Doc updates tab so the pair is re-grouped,
    // and the Audit log for the new entry.
    emitDashboardEvent({
      type: "doc-updates-changed",
      partnerId,
      partnerName: typeof partnerLabel === "string" ? partnerLabel : null,
      change: "pair-restored",
      actorId: actor.id,
      actorName: actor.name,
      occurredAt: restoredAt.toISOString(),
    });
    emitDashboardEvent({
      type: "audit-log-entry-added",
      entryId: restoreLogId,
      action: "partner_documents_pair_restored",
      actorId: actor.id,
      occurredAt: restoredAt.toISOString(),
    });

    res.json({
      partnerId,
      rejected: false,
      addedEventId,
      removedEventId,
    });
  },
);

router.post(
  "/document-updates/:partnerId/ack",
  requirePermission("users:write"),
  async (req, res) => {
    const actor = (req as AuthedRequest).user;
    const partnerId = String(req.params.partnerId);
    const since = new Date(
      Date.now() - DOC_UPDATE_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    );

    let reviewerNote: string | null = null;
    const rawNote = (req.body as { reviewerNote?: unknown } | undefined)
      ?.reviewerNote;
    if (rawNote !== undefined && rawNote !== null) {
      if (typeof rawNote !== "string") {
        res.status(400).json({
          error: "BadRequest",
          message: "reviewerNote must be a string.",
        });
        return;
      }
      const trimmed = rawNote.trim();
      if (trimmed.length > 2000) {
        res.status(400).json({
          error: "BadRequest",
          message: "reviewerNote must be at most 2000 characters.",
        });
        return;
      }
      reviewerNote = trimmed.length > 0 ? trimmed : null;
    }

    const [partner] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, partnerId))
      .limit(1);
    if (!partner || partner.verificationStatus !== "approved") {
      res
        .status(404)
        .json({ error: "NotFound", message: "Partner not found." });
      return;
    }

    const [latest] = await db
      .select({
        latestUpdateAt: sql<Date>`max(${activityLogsTable.createdAt})`,
      })
      .from(activityLogsTable)
      .where(
        and(
          inArray(activityLogsTable.action, DOC_UPDATE_ACTIONS),
          gte(activityLogsTable.createdAt, since),
          eq(activityLogsTable.actorId, partnerId),
        ),
      );

    const latestUpdateAt = latest?.latestUpdateAt
      ? new Date(latest.latestUpdateAt)
      : null;
    if (!latestUpdateAt) {
      res.status(404).json({
        error: "NotFound",
        message: "No recent document updates to acknowledge.",
      });
      return;
    }

    const now = new Date();
    const [existing] = await db
      .select()
      .from(partnerDocumentReviewAcksTable)
      .where(
        and(
          eq(partnerDocumentReviewAcksTable.adminId, actor.id),
          eq(partnerDocumentReviewAcksTable.partnerId, partnerId),
        ),
      )
      .limit(1);

    let effectiveAcknowledgedAt = now;
    let reviewerNoteUpdatedAt: Date | null = null;
    let ackId: string;
    let logPureNoteEdit: "added" | "edited" | "cleared" | null = null;
    let previousNoteForLog: string | null = null;
    // Whether this request actually advances the actor's acknowledgement to
    // cover the latest update. Only fresh acks (not pure note edits) should
    // notify other admins so we don't spam them on every reviewer-note tweak.
    let didAdvanceAck = false;
    if (existing) {
      ackId = existing.id;
      const acknowledgedThroughChanged =
        latestUpdateAt.getTime() !==
        new Date(existing.acknowledgedThrough).getTime();
      const noteChanged = (existing.reviewerNote ?? null) !== reviewerNote;
      if (acknowledgedThroughChanged) {
        effectiveAcknowledgedAt = now;
        reviewerNoteUpdatedAt = null;
        didAdvanceAck = true;
      } else if (noteChanged) {
        effectiveAcknowledgedAt = existing.acknowledgedAt;
        reviewerNoteUpdatedAt = now;
        logPureNoteEdit = classifyNoteChange(
          existing.reviewerNote ?? null,
          reviewerNote,
        );
        previousNoteForLog = existing.reviewerNote ?? null;
      } else {
        effectiveAcknowledgedAt = existing.acknowledgedAt;
        reviewerNoteUpdatedAt = existing.reviewerNoteUpdatedAt ?? null;
      }
      await db
        .update(partnerDocumentReviewAcksTable)
        .set({
          acknowledgedThrough: latestUpdateAt,
          acknowledgedAt: effectiveAcknowledgedAt,
          reviewerNote,
          reviewerNoteUpdatedAt,
        })
        .where(eq(partnerDocumentReviewAcksTable.id, existing.id));
    } else {
      ackId = crypto.randomUUID();
      await db.insert(partnerDocumentReviewAcksTable).values({
        id: ackId,
        adminId: actor.id,
        partnerId,
        acknowledgedThrough: latestUpdateAt,
        acknowledgedAt: now,
        reviewerNote,
        reviewerNoteUpdatedAt: null,
      });
      didAdvanceAck = true;
    }

    const partnerLabel = partner.organizationName ?? partner.name;
    // Only log a "partner_documents_acknowledged" entry when the ack actually
    // advances (new ack, or re-ack through a newer event). Pure note-edits on
    // an existing up-to-date ack produce a separate "partner_documents_note_edited"
    // entry below and must NOT produce a spurious ack log — the test at
    // reviewer-note-edit.test.ts:492 explicitly asserts ackLogs.length === 0
    // for that scenario.
    if (didAdvanceAck) {
      await db.insert(activityLogsTable).values({
        id: crypto.randomUUID(),
        action: "partner_documents_acknowledged",
        description: reviewerNote
          ? `${actor.name} acknowledged document changes for ${partnerLabel} with a reviewer note`
          : `${actor.name} acknowledged document changes for ${partnerLabel}`,
        actorId: actor.id,
        actorName: actor.name,
        metadata: JSON.stringify({
          partnerId,
          partnerName: partnerLabel,
          ackId,
          acknowledgedThrough: latestUpdateAt.toISOString(),
          reviewerNote,
        }),
        createdAt: now,
      });
    }
    if (logPureNoteEdit) {
      await db.insert(activityLogsTable).values({
        id: crypto.randomUUID(),
        action: PARTNER_NOTE_EDIT_ACTION,
        description: describeNoteChange(
          logPureNoteEdit,
          actor.name,
          partnerLabel,
        ),
        actorId: actor.id,
        actorName: actor.name,
        metadata: JSON.stringify({
          partnerId,
          partnerName: partnerLabel,
          ackId,
          acknowledgedAt: effectiveAcknowledgedAt.toISOString(),
          acknowledgedThrough: latestUpdateAt.toISOString(),
          previousNote: previousNoteForLog,
          newNote: reviewerNote,
          cleared: logPureNoteEdit === "cleared",
          changeType: logPureNoteEdit,
        }),
        createdAt: now,
      });
    }

    if (didAdvanceAck) {
      // Live in-app push to other admins so they don't start reviewing the
      // same partner simultaneously. Filtered server-side to skip the actor
      // and anyone who has opted out via `peer_doc_review_ack`.
      try {
        emitDashboardEvent({
          type: "peer-doc-review-ack",
          partnerId,
          partnerName: partnerLabel,
          actorId: actor.id,
          actorName: actor.name,
          occurredAt: now.toISOString(),
        });
      } catch (err) {
        logger.warn(
          { err, partnerId, actorId: actor.id },
          "Failed to emit peer-doc-review-ack SSE event",
        );
      }
      // Refresh the Audit log page for any admin watching it.
      emitDashboardEvent({
        type: "audit-log-entry-added",
        entryId: ackId,
        action: "partner_documents_acknowledged",
        actorId: actor.id,
        occurredAt: now.toISOString(),
      });
      // Best-effort optional email; never block the ack response on it.
      void enqueuePeerDocReviewAck({
        partnerId,
        partnerName: partnerLabel,
        partnerEmail: partner.email,
        organizationName: partner.organizationName ?? null,
        actorId: actor.id,
        actorName: actor.name,
      }).catch((err) => {
        logger.error(
          { err, partnerId, actorId: actor.id },
          "Failed to send peer-doc-review-ack email notifications",
        );
      });
    }

    res.json({
      partnerId,
      acknowledged: true,
      acknowledgedAt: effectiveAcknowledgedAt.toISOString(),
      acknowledgedThrough: latestUpdateAt.toISOString(),
      reviewerNote,
      reviewerNoteUpdatedAt: reviewerNoteUpdatedAt
        ? reviewerNoteUpdatedAt.toISOString()
        : null,
    });
  },
);

// PATCH variant: edit/clear the reviewer note on the actor's own existing
// acknowledgement without changing the acknowledgedThrough/acknowledgedAt
// markers. Used by the inline edit/clear controls on the doc-updates list.
// Only updates the actor's own ack row; admins cannot edit other admins'
// notes via this endpoint.
router.patch(
  "/document-updates/:partnerId/ack",
  requirePermission("users:write"),
  async (req, res) => {
    const actor = (req as AuthedRequest).user;
    const partnerId = String(req.params.partnerId);

    const body = req.body as { reviewerNote?: unknown } | undefined;
    if (!body || !("reviewerNote" in body)) {
      res.status(400).json({
        error: "BadRequest",
        message: "reviewerNote is required (string or null).",
      });
      return;
    }
    const rawNote = body.reviewerNote;
    let reviewerNote: string | null;
    if (rawNote === null) {
      reviewerNote = null;
    } else if (typeof rawNote === "string") {
      const trimmed = rawNote.trim();
      if (trimmed.length > 2000) {
        res.status(400).json({
          error: "BadRequest",
          message: "reviewerNote must be at most 2000 characters.",
        });
        return;
      }
      reviewerNote = trimmed.length > 0 ? trimmed : null;
    } else {
      res.status(400).json({
        error: "BadRequest",
        message: "reviewerNote must be a string or null.",
      });
      return;
    }

    const [existing] = await db
      .select()
      .from(partnerDocumentReviewAcksTable)
      .where(
        and(
          eq(partnerDocumentReviewAcksTable.adminId, actor.id),
          eq(partnerDocumentReviewAcksTable.partnerId, partnerId),
        ),
      )
      .limit(1);
    if (!existing) {
      res.status(404).json({
        error: "NotFound",
        message:
          "No existing acknowledgement to edit. Acknowledge the partner first.",
      });
      return;
    }

    const previousNote = existing.reviewerNote ?? null;
    const changeType = classifyNoteChange(previousNote, reviewerNote);
    const reviewerNoteUpdatedAt = changeType ? new Date() : existing.reviewerNoteUpdatedAt;

    await db
      .update(partnerDocumentReviewAcksTable)
      .set({ reviewerNote, reviewerNoteUpdatedAt })
      .where(eq(partnerDocumentReviewAcksTable.id, existing.id));

    if (changeType) {
      const [partner] = await db
        .select({
          id: usersTable.id,
          name: usersTable.name,
          email: usersTable.email,
          organizationName: usersTable.organizationName,
        })
        .from(usersTable)
        .where(eq(usersTable.id, partnerId))
        .limit(1);
      const partnerLabel = partner
        ? partner.organizationName ?? partner.name ?? partner.email
        : partnerId;
      const now = new Date();
      const noteEditLogId = crypto.randomUUID();
      await db.insert(activityLogsTable).values({
        id: noteEditLogId,
        action: PARTNER_NOTE_EDIT_ACTION,
        description: describeNoteChange(changeType, actor.name, partnerLabel),
        actorId: actor.id,
        actorName: actor.name,
        metadata: JSON.stringify({
          partnerId,
          targetUserId: partnerId,
          partnerName: partnerLabel,
          ackId: existing.id,
          acknowledgedAt: existing.acknowledgedAt.toISOString(),
          acknowledgedThrough: existing.acknowledgedThrough.toISOString(),
          previousNote,
          newNote: reviewerNote,
          cleared: changeType === "cleared",
          changeType,
        }),
        createdAt: now,
      });
      // Push the reviewer-note edit to other admins' Doc updates tab
      // (so they see the updated note inline) and the Audit log page.
      const noteChange =
        changeType === "added"
          ? "note-added"
          : changeType === "edited"
            ? "note-edited"
            : "note-cleared";
      emitDashboardEvent({
        type: "doc-updates-changed",
        partnerId,
        partnerName: typeof partnerLabel === "string" ? partnerLabel : null,
        change: noteChange,
        actorId: actor.id,
        actorName: actor.name,
        occurredAt: now.toISOString(),
      });
      emitDashboardEvent({
        type: "audit-log-entry-added",
        entryId: noteEditLogId,
        action: PARTNER_NOTE_EDIT_ACTION,
        actorId: actor.id,
        occurredAt: now.toISOString(),
      });
    }

    res.json({
      partnerId,
      acknowledged: true,
      acknowledgedAt: existing.acknowledgedAt.toISOString(),
      acknowledgedThrough: existing.acknowledgedThrough.toISOString(),
      reviewerNote,
    });
  },
);

// Returns the timeline of note-edit log entries for a single partner,
// newest-first. Used by the reviewer-note edit history UI.
router.get(
  "/document-updates/:partnerId/note-history",
  requirePermission("users:read"),
  async (req, res) => {
    const partnerId = String(req.params.partnerId);

    const [partner] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, partnerId))
      .limit(1);
    if (!partner) {
      res
        .status(404)
        .json({ error: "NotFound", message: "Partner not found." });
      return;
    }

    const rows = await db
      .select({
        id: activityLogsTable.id,
        actorId: activityLogsTable.actorId,
        actorName: activityLogsTable.actorName,
        actorIsActive: usersTable.isActive,
        metadata: activityLogsTable.metadata,
        createdAt: activityLogsTable.createdAt,
      })
      .from(activityLogsTable)
      .leftJoin(usersTable, eq(usersTable.id, activityLogsTable.actorId))
      .where(eq(activityLogsTable.action, PARTNER_NOTE_EDIT_ACTION))
      .orderBy(desc(activityLogsTable.createdAt));

    const items = rows
      .map((r) => {
        let meta: Record<string, unknown> = {};
        if (r.metadata) {
          try {
            const parsed = JSON.parse(r.metadata);
            if (parsed && typeof parsed === "object") {
              meta = parsed as Record<string, unknown>;
            }
          } catch {
            // ignore malformed metadata
          }
        }
        const createdAtIso = new Date(r.createdAt).toISOString();
        return {
          id: r.id,
          actorId: r.actorId,
          actorName: r.actorName,
          actorIsActive: r.actorIsActive == null ? null : !!r.actorIsActive,
          editedAt: createdAtIso,
          createdAt: createdAtIso,
          partnerId:
            typeof meta.partnerId === "string" ? meta.partnerId : null,
          partnerName:
            typeof meta.partnerName === "string" ? meta.partnerName : null,
          ackId: typeof meta.ackId === "string" ? meta.ackId : null,
          acknowledgedAt:
            typeof meta.acknowledgedAt === "string"
              ? meta.acknowledgedAt
              : null,
          acknowledgedThrough:
            typeof meta.acknowledgedThrough === "string"
              ? meta.acknowledgedThrough
              : null,
          previousNote:
            typeof meta.previousNote === "string" ? meta.previousNote : null,
          newNote: typeof meta.newNote === "string" ? meta.newNote : null,
          changeType:
            meta.changeType === "added" ||
            meta.changeType === "edited" ||
            meta.changeType === "cleared"
              ? meta.changeType
              : null,
          cleared: meta.cleared === true,
        };
      })
      .filter((x) => x.partnerId === partnerId && x.changeType !== null);

    res.json(items);
  },
);

router.get("/roles", requirePermission("users:read"), (_req, res) => {
  res.json(USER_ROLES.map((r) => ({ id: r as UserRole })));
});

export default router;
