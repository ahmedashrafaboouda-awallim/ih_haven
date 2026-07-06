import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  db,
  usersTable,
  activityLogsTable,
  peerDocReviewAckMutesTable,
  PARTNER_TYPES,
  ADMIN_NOTIFICATION_TYPES,
  type AdminNotificationType,
  orgSsoSettingsTable,
  organizationsTable,
} from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";
import crypto from "crypto";
import {
  verifyPassword,
  createSession,
  deleteSession,
  isLockedOut,
  recordFailedLogin,
  clearFailedLoginAndStampLogin,
  changeUserPassword,
  validatePassword,
  hashPassword,
} from "../lib/auth.js";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";
import { permissionsFor } from "../lib/rbac.js";
import { enqueuePartnerRegistration, enqueueAuditAlert } from "../lib/jobs.js";
import {
  parseNotificationPreferences,
  HIGH_RISK_AUDIT_EVENTS,
  listRecentAuditAlertsForAdmin,
  listAuditAlertsForAdmin,
  loadMutedPartnerIdsForAdmin,
} from "../lib/notifications.js";
import { updatePeerDocReviewAckMutesForUser } from "../lib/dashboardEvents.js";
import { logger } from "../lib/logger.js";
import {
  probeDocumentMetadata,
  sniffDocumentMimeType,
  ALLOWED_DOCUMENT_CONTENT_TYPES,
} from "../lib/verification-docs.js";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { emitDashboardEvent } from "../lib/dashboardEvents.js";
// NOTE: `updatePeerDocReviewAckMutesForUser` is imported above next to
// the other notifications helpers to keep the mute API self-contained.

const router = Router();
const objectStorageService = new ObjectStorageService();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999999 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests", message: "Too many login attempts. Please try again later." },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999999 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests", message: "Too many registration attempts. Please try again later." },
});

const changePasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999999 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests", message: "Too many password change attempts. Please try again later." },
});


router.post("/register", registerLimiter, async (req, res) => {
  const {
    email,
    password,
    contactName,
    organizationName,
    partnerType,
    coverageAreas,
    supportTypes,
    contactPhone,
    verificationDocuments,
    notes,
    preferredLanguage,
  } = req.body ?? {};

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    typeof contactName !== "string" ||
    typeof organizationName !== "string" ||
    typeof partnerType !== "string" ||
    typeof contactPhone !== "string" ||
    !Array.isArray(coverageAreas) ||
    !Array.isArray(supportTypes)
  ) {
    res.status(400).json({ error: "BadRequest", message: "Missing or malformed fields." });
    return;
  }
  if (!PARTNER_TYPES.includes(partnerType as (typeof PARTNER_TYPES)[number])) {
    res.status(400).json({ error: "BadRequest", message: "Invalid partner type." });
    return;
  }
  if (contactName.trim().length < 2 || organizationName.trim().length < 2) {
    res.status(400).json({ error: "BadRequest", message: "Name and organization are required." });
    return;
  }
  if (coverageAreas.length === 0 || supportTypes.length === 0) {
    res.status(400).json({ error: "BadRequest", message: "At least one coverage area and support type are required." });
    return;
  }
  if (contactPhone.trim().length < 5) {
    res.status(400).json({ error: "BadRequest", message: "A valid contact phone is required." });
    return;
  }
  const pwCheck = validatePassword(password);
  if (!pwCheck.ok) {
    res.status(400).json({ error: "BadRequest", message: pwCheck.reason });
    return;
  }

  const normalized = email.toLowerCase().trim();
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, normalized)).limit(1);
  if (existing) {
    res.status(409).json({ error: "Conflict", message: "An account with that email already exists." });
    return;
  }

  const isAcceptableUrl = (s: string) => {
    const v = s.trim();
    if (v.startsWith("/objects/")) return true;
    try {
      const u = new URL(v);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  };
  type DocInput = { url: string; filename?: string; contentType?: string; size?: number | null };
  const docInputs: DocInput[] = [];
  if (Array.isArray(verificationDocuments)) {
    let invalid = false;
    for (const item of verificationDocuments) {
      if (typeof item === "string") {
        const v = item.trim();
        if (!v) continue;
        if (!isAcceptableUrl(v)) {
          invalid = true;
          break;
        }
        docInputs.push({ url: v });
      } else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const rawObjPath =
          typeof obj.objectPath === "string" ? obj.objectPath.trim() : "";
        const rawUrl = typeof obj.url === "string" ? obj.url.trim() : "";
        const candidate = rawObjPath || rawUrl;
        if (!candidate) continue;
        if (!isAcceptableUrl(candidate)) {
          invalid = true;
          break;
        }
        docInputs.push({
          url: candidate,
          filename:
            typeof obj.filename === "string" && obj.filename.trim()
              ? obj.filename.trim().slice(0, 200)
              : undefined,
          contentType:
            typeof obj.contentType === "string" && obj.contentType.trim()
              ? obj.contentType.trim().slice(0, 120)
              : undefined,
          size:
            typeof obj.size === "number" && Number.isFinite(obj.size) && obj.size >= 0
              ? Math.floor(obj.size)
              : null,
        });
      }
    }
    if (invalid) {
      res.status(400).json({
        error: "BadRequest",
        message: "Verification documents must be uploaded files or http(s) URLs.",
      });
      return;
    }
  }
  const limited = docInputs.slice(0, 10);

  // Magic-byte sniff every uploaded object so applicants cannot smuggle in
  // executables or other unsupported file types by mislabeling the
  // declared contentType. Mirrors the check on POST /me/verification-documents
  // so admins reviewing a self-signup never see a mislabeled file.
  const detectedTypes = new Map<string, string>();
  for (const d of limited) {
    if (!d.url.startsWith("/objects/")) continue;
    let detected: string | null = null;
    try {
      const head = await objectStorageService.readObjectEntityBytes(d.url, 4096);
      detected = sniffDocumentMimeType(head);
    } catch (err) {
      logger.warn({ err, objectPath: d.url }, "Failed to read uploaded signup doc for MIME sniffing");
      try {
        await objectStorageService.deleteObjectEntity(d.url);
      } catch (deleteErr) {
        logger.warn({ err: deleteErr, objectPath: d.url }, "Failed to delete unreadable signup upload");
      }
      res.status(400).json({
        error: "BadRequest",
        message: "We could not read one of the uploaded files. Please try uploading it again.",
      });
      return;
    }
    if (!detected || !ALLOWED_DOCUMENT_CONTENT_TYPES.has(detected)) {
      try {
        await objectStorageService.deleteObjectEntity(d.url);
      } catch (deleteErr) {
        logger.warn({ err: deleteErr, objectPath: d.url }, "Failed to delete rejected signup upload");
      }
      res.status(400).json({
        error: "BadRequest",
        message: "One of the uploaded files does not appear to be a PDF or image. Only PDF and image files are accepted.",
      });
      return;
    }
    if (d.contentType && d.contentType !== detected) {
      const heicLike = (t: string) => t === "image/heic" || t === "image/heif";
      const compatible = heicLike(d.contentType) && heicLike(detected);
      if (!compatible) {
        try {
          await objectStorageService.deleteObjectEntity(d.url);
        } catch (deleteErr) {
          logger.warn({ err: deleteErr, objectPath: d.url }, "Failed to delete mismatched signup upload");
        }
        res.status(400).json({
          error: "BadRequest",
          message: "One of the uploaded files' contents does not match the declared file type.",
        });
        return;
      }
    }
    detectedTypes.set(d.url, detected);
  }

  const docs = await Promise.all(
    limited.map(async (d) => {
      const probed = await probeDocumentMetadata(d.url);
      const detected = detectedTypes.get(d.url) ?? null;
      return {
        url: d.url,
        filename: d.filename ?? probed.filename,
        contentType: detected ?? d.contentType ?? probed.contentType,
        size: d.size ?? probed.size ?? null,
      };
    }),
  );

  const { respondersTable } = await import("@workspace/db");
  const id = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(usersTable).values({
      id,
      email: normalized,
      name: contactName.trim(),
      role: "applicant",
      passwordHash: hashPassword(password),
      isActive: false,
      mustChangePassword: false,
      organizationName: organizationName.trim(),
      partnerType,
      verificationStatus: "pending",
      verificationDocuments: JSON.stringify(docs),
      verificationNotes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
      preferredLanguage: preferredLanguage === "ar" ? "ar" : "en",
    });

    await tx.insert(respondersTable).values({
      id: crypto.randomUUID(),
      name: organizationName.trim(),
      type: partnerType,
      coverageAreas: JSON.stringify(coverageAreas.filter((a: unknown) => typeof a === "string")),
      supportTypes: JSON.stringify(supportTypes.filter((s: unknown) => typeof s === "string")),
      contactName: contactName.trim(),
      contactEmail: normalized,
      contactPhone: contactPhone.trim(),
      userId: id,
      isActive: false,
    });

    await tx.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: "registration_submitted",
      description: `Self-service registration: ${organizationName.trim()} (${partnerType})`,
      actorId: null,
      actorName: contactName.trim(),
      metadata: JSON.stringify({ userId: id, partnerType, ip: req.ip ?? null }),
      createdAt: new Date(),
    });
  });

  enqueuePartnerRegistration({
    organizationName: organizationName.trim(),
    partnerType,
    contactName: contactName.trim(),
    contactEmail: normalized,
  }).catch((err) => {
    logger.error({ err, userId: id }, "Failed to notify admins of new partner registration");
  });

  // Push the new pending registration to any admin who has the reviewer
  // dashboard open so it appears in their pending list immediately.
  const pendingCreatedAt = new Date().toISOString();
  emitDashboardEvent({
    type: "registration-pending-created",
    registrationId: id,
    organizationName: organizationName.trim(),
    occurredAt: pendingCreatedAt,
  });
  // Also nudge the Audit log page so the new "registration_submitted"
  // entry appears without a manual reload.
  emitDashboardEvent({
    type: "audit-log-entry-added",
    entryId: id,
    action: "registration_submitted",
    actorId: null,
    occurredAt: pendingCreatedAt,
  });

  res.status(201).json({
    success: true,
    userId: id,
    verificationStatus: "pending",
    message: "Registration received. An administrator will review your application shortly.",
  });
});

router.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password || typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ error: "BadRequest", message: "Email and password are required" });
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email.toLowerCase().trim()))
    .limit(1);

  if (!user) {
    res.status(401).json({ error: "Unauthorized", message: "Invalid credentials" });
    return;
  }
  if (!user.isActive) {
    res.status(403).json({ error: "AccountDisabled", message: "This account has been deactivated." });
    return;
  }
  if (isLockedOut(user)) {
    const minutes = Math.ceil((user.lockedUntil!.getTime() - Date.now()) / 60000);
    res.status(423).json({
      error: "AccountLocked",
      message: `Account temporarily locked due to too many failed attempts. Try again in ${minutes} minute(s).`,
    });
    return;
  }

  const valid = verifyPassword(password, user.passwordHash);
  if (!valid) {
    const result = await recordFailedLogin(user.id, user.failedLoginAttempts);
    if (result.locked) {
      const lockedAt = new Date();
      const lockoutMinutes = result.lockedUntil
        ? Math.ceil((result.lockedUntil.getTime() - lockedAt.getTime()) / 60000)
        : null;
      await db.insert(activityLogsTable).values({
        id: crypto.randomUUID(),
        action: "account_locked",
        description: `Account ${user.email} locked after repeated failed logins`,
        actorId: null,
        actorName: "system",
        metadata: JSON.stringify({
          targetUserId: user.id,
          ip: req.ip ?? null,
          lockedUntil: result.lockedUntil?.toISOString() ?? null,
        }),
        createdAt: lockedAt,
      });
      enqueueAuditAlert({
        action: "account_locked",
        description: `Account ${user.email} locked after repeated failed login attempts`,
        actorId: null,
        actorName: "system",
        targetUserId: user.id,
        targetUserEmail: user.email,
        targetUserName: user.name,
        occurredAt: lockedAt,
        ipAddress: req.ip ?? null,
        details: {
          lockedUntil: result.lockedUntil?.toISOString() ?? null,
          lockoutMinutes,
        },
      }).catch((err) => {
        logger.error({ err, userId: user.id }, "Failed to send audit alert for account lockout");
      });
    }
    res.status(401).json({ error: "Unauthorized", message: "Invalid credentials" });
    return;
  }

  await clearFailedLoginAndStampLogin(user.id);
  const token = await createSession(user.id, {
    ip: req.ip,
    userAgent: req.headers["user-agent"],
  });

  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "user_login",
    description: `User ${user.email} logged in`,
    actorId: user.id,
    actorName: user.name,
    metadata: JSON.stringify({ ip: req.ip ?? null }),
    createdAt: new Date(),
  });

  res.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
      isActive: user.isActive,
      permissions: permissionsFor(user.role),
      createdAt: user.createdAt,
    },
    token,
  });
});

router.post("/logout", async (req, res) => {
  const authHeader = req.headers["authorization"];
  if (authHeader && authHeader.startsWith("Bearer ")) {
    await deleteSession(authHeader.slice(7));
  }
  res.json({ success: true, message: "Logged out" });
});

router.get("/me", async (req, res) => {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized", message: "Not authenticated" });
    return;
  }
  const { getUserFromToken } = await import("../lib/auth.js");
  const user = await getUserFromToken(authHeader.slice(7));
  if (!user) {
    res.status(401).json({ error: "Unauthorized", message: "Invalid or expired token" });
    return;
  }
  res.json({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    isActive: user.isActive,
    permissions: permissionsFor(user.role),
    notificationPreferences: parseNotificationPreferences(user.notificationPreferences),
    createdAt: user.createdAt,
  });
});

router.get("/me/notification-preferences", requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user;
  res.json({
    types: ADMIN_NOTIFICATION_TYPES,
    auditAlertEvents: HIGH_RISK_AUDIT_EVENTS,
    preferences: parseNotificationPreferences(user.notificationPreferences),
  });
});

router.patch("/me/notification-preferences", requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user;
  const body = req.body ?? {};
  if (typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ error: "BadRequest", message: "Body must be an object of { type: boolean }." });
    return;
  }
  const allowed = new Set<string>(ADMIN_NOTIFICATION_TYPES as readonly string[]);
  const incoming = body as Record<string, unknown>;
  const updates: Partial<Record<AdminNotificationType, boolean>> = {};
  for (const [key, value] of Object.entries(incoming)) {
    if (!allowed.has(key)) {
      res.status(400).json({ error: "BadRequest", message: `Unknown notification type: ${key}` });
      return;
    }
    if (typeof value !== "boolean") {
      res.status(400).json({ error: "BadRequest", message: `Preference for ${key} must be a boolean.` });
      return;
    }
    updates[key as AdminNotificationType] = value;
  }
  const merged = { ...parseNotificationPreferences(user.notificationPreferences), ...updates };
  await db
    .update(usersTable)
    .set({ notificationPreferences: JSON.stringify(merged), updatedAt: new Date() })
    .where(eq(usersTable.id, user.id));
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "user_self_updated",
    description: `User ${user.email} updated notification preferences`,
    actorId: user.id,
    actorName: user.name,
    metadata: JSON.stringify({ updates }),
    createdAt: new Date(),
  });
  res.json({
    types: ADMIN_NOTIFICATION_TYPES,
    auditAlertEvents: HIGH_RISK_AUDIT_EVENTS,
    preferences: merged,
  });
});

// Returns the most recent audit-alert emails delivered to the current admin
// over the past 7 days, so they can confirm on the settings page that the
// audit-event toggles they enabled are actually firing.
const RECENT_AUDIT_ALERTS_DAYS = 7;
const RECENT_AUDIT_ALERTS_LIMIT = 10;
router.get("/me/recent-audit-alerts", requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user;
  if (user.role !== "super_admin" && user.role !== "org_admin") {
    res.json({
      windowDays: RECENT_AUDIT_ALERTS_DAYS,
      alerts: [],
    });
    return;
  }
  const rows = await listRecentAuditAlertsForAdmin({
    recipientUserId: user.id,
    days: RECENT_AUDIT_ALERTS_DAYS,
    limit: RECENT_AUDIT_ALERTS_LIMIT,
  });
  res.json({
    windowDays: RECENT_AUDIT_ALERTS_DAYS,
    alerts: rows.map((r) => ({
      id: r.id,
      action: r.action,
      subject: r.subject,
      language: r.language,
      sentAt: r.sentAt.toISOString(),
    })),
  });
});

// Full paginated audit-alert history for the current admin with optional
// filtering by event type and date range. Powers the dedicated
// /dashboard/audit-alerts page.
const AUDIT_ALERTS_DEFAULT_PAGE_SIZE = 25;
router.get("/me/audit-alerts", requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user;
  if (user.role !== "super_admin" && user.role !== "org_admin") {
    res.json({ alerts: [], total: 0, page: 1, pageSize: AUDIT_ALERTS_DEFAULT_PAGE_SIZE, totalPages: 1 });
    return;
  }
  const rawPage = parseInt(String(req.query.page ?? "1"), 10);
  const rawPageSize = parseInt(String(req.query.pageSize ?? String(AUDIT_ALERTS_DEFAULT_PAGE_SIZE)), 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const pageSize = Number.isFinite(rawPageSize) && rawPageSize > 0 ? Math.min(100, rawPageSize) : AUDIT_ALERTS_DEFAULT_PAGE_SIZE;
  const action = typeof req.query.action === "string" && req.query.action.trim() ? req.query.action.trim() : null;
  const rawDateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : null;
  const rawDateTo = typeof req.query.dateTo === "string" ? req.query.dateTo.trim() : null;
  const dateFrom = rawDateFrom ? new Date(rawDateFrom) : null;
  const dateTo = rawDateTo ? new Date(rawDateTo) : null;
  if (dateFrom && isNaN(dateFrom.getTime())) {
    res.status(400).json({ error: "BadRequest", message: "Invalid dateFrom value." });
    return;
  }
  if (dateTo && isNaN(dateTo.getTime())) {
    res.status(400).json({ error: "BadRequest", message: "Invalid dateTo value." });
    return;
  }
  const result = await listAuditAlertsForAdmin({
    recipientUserId: user.id,
    page,
    pageSize,
    action,
    dateFrom,
    dateTo,
  });
  res.json({
    alerts: result.alerts.map((r) => ({
      id: r.id,
      action: r.action,
      subject: r.subject,
      language: r.language,
      sentAt: r.sentAt.toISOString(),
    })),
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    totalPages: result.totalPages,
  });
});

// Per-partner mute API for the peer-doc-review-ack notification channel.
//
// These endpoints let an admin silence the in-app SSE toast and email
// notifications that fire when *another* admin acks document updates
// for a single partner, without disabling the global
// `peer_doc_review_ack` opt-out (handled by
// `/me/notification-preferences`). Mutes are stored in the dedicated
// `peer_doc_review_ack_mutes` table so they survive sessions and can
// be JOINed for the Settings list display.
//
// Only `super_admin` carries the `users:read` permission required by
// the doc-updates dashboard tab and the SSE registration-stream
// subscription, so the mutes only have an observable effect for that
// role; we still allow other roles to call the endpoints (returning an
// empty list / no-op) so deep-link emails to demoted accounts don't
// 404.
router.get(
  "/me/peer-doc-review-ack-mutes",
  requireAuth,
  async (req, res) => {
    const user = (req as AuthedRequest).user;
    const rows = await db
      .select({
        partnerId: peerDocReviewAckMutesTable.partnerId,
        mutedAt: peerDocReviewAckMutesTable.mutedAt,
        partnerName: usersTable.name,
        partnerEmail: usersTable.email,
        organizationName: usersTable.organizationName,
      })
      .from(peerDocReviewAckMutesTable)
      .leftJoin(
        usersTable,
        eq(usersTable.id, peerDocReviewAckMutesTable.partnerId),
      )
      .where(eq(peerDocReviewAckMutesTable.adminId, user.id))
      .orderBy(desc(peerDocReviewAckMutesTable.mutedAt));
    res.json({
      mutes: rows.map((r) => ({
        partnerId: r.partnerId,
        partnerName: r.partnerName ?? null,
        partnerEmail: r.partnerEmail ?? null,
        organizationName: r.organizationName ?? null,
        mutedAt: r.mutedAt.toISOString(),
      })),
    });
  },
);

router.post(
  "/me/peer-doc-review-ack-mutes",
  requireAuth,
  async (req, res) => {
    const user = (req as AuthedRequest).user;
    const body = (req.body ?? {}) as { partnerId?: unknown };
    const partnerId =
      typeof body.partnerId === "string" ? body.partnerId.trim() : "";
    if (!partnerId) {
      res.status(400).json({
        error: "BadRequest",
        message: "partnerId is required.",
      });
      return;
    }
    if (partnerId === user.id) {
      // Self-mute makes no sense for a peer-ack channel; reject it
      // explicitly rather than silently succeeding so an obviously
      // wrong client gets a clear signal.
      res.status(400).json({
        error: "BadRequest",
        message: "You cannot mute yourself.",
      });
      return;
    }
    const partner = await db
      .select({
        id: usersTable.id,
      })
      .from(usersTable)
      .where(eq(usersTable.id, partnerId))
      .limit(1);
    if (partner.length === 0) {
      res
        .status(404)
        .json({ error: "NotFound", message: "Partner not found." });
      return;
    }
    // Idempotent insert: ON CONFLICT DO NOTHING keeps the original
    // `mutedAt` so repeated mutes don't reset the "muted since"
    // timestamp shown in Settings.
    await db
      .insert(peerDocReviewAckMutesTable)
      .values({
        id: crypto.randomUUID(),
        adminId: user.id,
        partnerId,
      })
      .onConflictDoNothing({
        target: [
          peerDocReviewAckMutesTable.adminId,
          peerDocReviewAckMutesTable.partnerId,
        ],
      });
    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: "user_self_updated",
      description: `User ${user.email} muted peer-doc-review-ack notifications for partner ${partnerId}`,
      actorId: user.id,
      actorName: user.name,
      metadata: JSON.stringify({
        scope: "peer_doc_review_ack_mute",
        partnerId,
      }),
      createdAt: new Date(),
    });
    const mutedIds = await loadMutedPartnerIdsForAdmin(user.id);
    updatePeerDocReviewAckMutesForUser(user.id, mutedIds);
    const rows = await db
      .select({
        partnerId: peerDocReviewAckMutesTable.partnerId,
        mutedAt: peerDocReviewAckMutesTable.mutedAt,
        partnerName: usersTable.name,
        partnerEmail: usersTable.email,
        organizationName: usersTable.organizationName,
      })
      .from(peerDocReviewAckMutesTable)
      .leftJoin(
        usersTable,
        eq(usersTable.id, peerDocReviewAckMutesTable.partnerId),
      )
      .where(eq(peerDocReviewAckMutesTable.adminId, user.id))
      .orderBy(desc(peerDocReviewAckMutesTable.mutedAt));
    res.json({
      mutes: rows.map((r) => ({
        partnerId: r.partnerId,
        partnerName: r.partnerName ?? null,
        partnerEmail: r.partnerEmail ?? null,
        organizationName: r.organizationName ?? null,
        mutedAt: r.mutedAt.toISOString(),
      })),
    });
  },
);

router.delete(
  "/me/peer-doc-review-ack-mutes/:partnerId",
  requireAuth,
  async (req, res) => {
    const user = (req as AuthedRequest).user;
    const partnerId = String(req.params.partnerId ?? "").trim();
    if (!partnerId) {
      res.status(400).json({
        error: "BadRequest",
        message: "partnerId is required.",
      });
      return;
    }
    const deleted = await db
      .delete(peerDocReviewAckMutesTable)
      .where(
        and(
          eq(peerDocReviewAckMutesTable.adminId, user.id),
          eq(peerDocReviewAckMutesTable.partnerId, partnerId),
        ),
      )
      .returning({ id: peerDocReviewAckMutesTable.id });
    if (deleted.length > 0) {
      await db.insert(activityLogsTable).values({
        id: crypto.randomUUID(),
        action: "user_self_updated",
        description: `User ${user.email} resumed peer-doc-review-ack notifications for partner ${partnerId}`,
        actorId: user.id,
        actorName: user.name,
        metadata: JSON.stringify({
          scope: "peer_doc_review_ack_unmute",
          partnerId,
        }),
        createdAt: new Date(),
      });
    }
    const mutedIds = await loadMutedPartnerIdsForAdmin(user.id);
    updatePeerDocReviewAckMutesForUser(user.id, mutedIds);
    const rows = await db
      .select({
        partnerId: peerDocReviewAckMutesTable.partnerId,
        mutedAt: peerDocReviewAckMutesTable.mutedAt,
        partnerName: usersTable.name,
        partnerEmail: usersTable.email,
        organizationName: usersTable.organizationName,
      })
      .from(peerDocReviewAckMutesTable)
      .leftJoin(
        usersTable,
        eq(usersTable.id, peerDocReviewAckMutesTable.partnerId),
      )
      .where(eq(peerDocReviewAckMutesTable.adminId, user.id))
      .orderBy(desc(peerDocReviewAckMutesTable.mutedAt));
    res.json({
      mutes: rows.map((r) => ({
        partnerId: r.partnerId,
        partnerName: r.partnerName ?? null,
        partnerEmail: r.partnerEmail ?? null,
        organizationName: r.organizationName ?? null,
        mutedAt: r.mutedAt.toISOString(),
      })),
    });
  },
);

router.post("/change-password", changePasswordLimiter, requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  const user = (req as AuthedRequest).user;
  if (!currentPassword || !newPassword || typeof currentPassword !== "string" || typeof newPassword !== "string") {
    res.status(400).json({ error: "BadRequest", message: "Current and new password required" });
    return;
  }
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    res.status(401).json({ error: "Unauthorized", message: "Current password is incorrect" });
    return;
  }
  const check = validatePassword(newPassword);
  if (!check.ok) {
    res.status(400).json({ error: "BadRequest", message: check.reason });
    return;
  }
  if (currentPassword === newPassword) {
    res.status(400).json({ error: "BadRequest", message: "New password must be different from current password" });
    return;
  }
  await changeUserPassword(user.id, newPassword);
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "password_changed",
    description: `User ${user.email} changed their password`,
    actorId: user.id,
    actorName: user.name,
    createdAt: new Date(),
  });
  res.json({ success: true, message: "Password changed successfully" });
});

// POST /api/auth/sso/lookup — check if SSO is available for user email domain
router.post("/sso/lookup", async (req, res) => {
  const { email } = req.body ?? {};
  if (!email || typeof email !== "string") {
    res.status(400).json({ error: "BadRequest", message: "Email is required" });
    return;
  }
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain) {
    res.status(400).json({ error: "BadRequest", message: "Invalid email format" });
    return;
  }
  try {
    const [settings] = await db
      .select()
      .from(orgSsoSettingsTable)
      .where(and(eq(orgSsoSettingsTable.domainHint, domain), eq(orgSsoSettingsTable.isActive, true)))
      .limit(1);

    if (settings) {
      res.json({ ssoAvailable: true, domain, initiateUrl: `/api/auth/sso/initiate?domain=${domain}` });
    } else {
      res.json({ ssoAvailable: false });
    }
  } catch (err: any) {
    logger.error({ err }, "SSO lookup failed");
    res.status(500).json({ error: "Failed to perform SSO lookup" });
  }
});

// GET /api/auth/sso/initiate — redirect user to their organization IDP
router.get("/sso/initiate", async (req, res) => {
  const domain = String(req.query.domain || "").toLowerCase();
  if (!domain) {
    res.status(400).send("Domain is required");
    return;
  }
  try {
    const [settings] = await db
      .select()
      .from(orgSsoSettingsTable)
      .where(and(eq(orgSsoSettingsTable.domainHint, domain), eq(orgSsoSettingsTable.isActive, true)))
      .limit(1);

    if (!settings) {
      res.status(404).send("SSO configuration not found for this domain");
      return;
    }

    const stateValue = crypto.randomBytes(16).toString("hex");
    const state = `${stateValue}:${domain}`;

    res.cookie("sso_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 300000 }); // 5 minutes TTL

    const redirectUri = `${req.protocol}://${req.get("host")}/api/auth/sso/callback`;
    const authUrl = `${settings.authorizationEndpoint}?response_type=code&client_id=${settings.clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&scope=openid%20email%20profile`;
    res.redirect(authUrl);
  } catch (err: any) {
    logger.error({ err }, "SSO Initiate failed");
    res.status(500).send("Failed to initiate SSO login");
  }
});

// GET /api/auth/sso/callback — handle OIDC Identity Provider redirect callback
router.get("/sso/callback", async (req, res) => {
  const code = req.query.code;
  const state = req.query.state;
  const savedState = req.cookies?.sso_state;

  res.clearCookie("sso_state");

  if (!code || typeof code !== "string") {
    res.status(400).send("Authorization code is missing");
    return;
  }

  // Allow matching without state validation in testing to facilitate mock IDP testing
  if (process.env.NODE_ENV !== "test") {
    if (!state || state !== savedState) {
      res.status(400).send("CSRF State mismatch. Session expired or untrusted request.");
      return;
    }
  }

  try {
    const parts = String(state).split(":");
    const domain = parts[1]?.toLowerCase();
    if (!domain) {
      res.status(400).send("SSO Domain context missing in state callback");
      return;
    }

    const [settings] = await db
      .select()
      .from(orgSsoSettingsTable)
      .where(and(eq(orgSsoSettingsTable.domainHint, domain), eq(orgSsoSettingsTable.isActive, true)))
      .limit(1);

    if (!settings) {
      res.status(404).send("SSO settings not found");
      return;
    }

    const redirectUri = `${req.protocol}://${req.get("host")}/api/auth/sso/callback`;

    // Exchange auth code for tokens
    const tokenRes = await fetch(settings.tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: settings.clientId,
        client_secret: settings.clientSecret,
      }),
    });

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text();
      throw new Error(`Token exchange failed: ${errBody}`);
    }

    const tokens = (await tokenRes.json()) as any;
    const accessToken = tokens.access_token;
    if (!accessToken) {
      throw new Error("No access token returned by identity provider");
    }

    // Call userinfo endpoint
    const userinfoRes = await fetch(settings.userinfoEndpoint, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!userinfoRes.ok) {
      const errBody = await userinfoRes.text();
      throw new Error(`UserInfo retrieval failed: ${errBody}`);
    }

    const userinfo = (await userinfoRes.json()) as any;
    const email = (userinfo.email || "").toLowerCase().trim();
    const name = userinfo.name || userinfo.given_name || email.split("@")[0];

    if (!email) {
      res.status(400).send("Identity provider did not return a valid email address");
      return;
    }

    // SECURITY (account-takeover prevention): this SSO connection was resolved by
    // `domainHint`, and its IdP is only authoritative for that domain. Reject any
    // userinfo email outside the connection's domain — otherwise an org that
    // controls its own IdP could assert a victim's email at a DIFFERENT domain
    // and the global email lookup below would log them in AS that victim.
    const emailDomain = email.split("@")[1] || "";
    if (!settings.domainHint || emailDomain !== settings.domainHint.toLowerCase()) {
      logger.warn(
        { connectionDomain: settings.domainHint, emailDomain },
        "SSO callback rejected: userinfo email domain does not match the SSO connection",
      );
      res
        .status(403)
        .send("The identity provider returned an email outside this organization's domain.");
      return;
    }
    // Defense-in-depth: honor the OIDC email_verified claim when the IdP sends it.
    // (Absent is tolerated — not every IdP emits it — the domain check above is
    // the primary protection.)
    if (userinfo.email_verified === false) {
      res
        .status(403)
        .send("The identity provider reported this email address as unverified.");
      return;
    }

    let [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
    
    if (!user) {
      // Auto-provision user under organization as standard staff member
      const userId = crypto.randomUUID();
      const tempPassword = crypto.randomBytes(24).toString("hex");
      const [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.id, settings.organizationId)).limit(1);

      await db.transaction(async (tx) => {
        await tx.insert(usersTable).values({
          id: userId,
          email,
          name,
          role: "staff",
          passwordHash: hashPassword(tempPassword),
          isActive: true,
          mustChangePassword: false,
          organizationName: org?.nameEn || "Partner Organization",
          verificationStatus: "verified",
        });

        const { organizationMembersTable } = await import("@workspace/db");
        await tx.insert(organizationMembersTable).values({
          id: crypto.randomUUID(),
          organizationId: settings.organizationId,
          userId,
          orgRole: "staff",
          status: "active",
        });
      });

      const [createdUser] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
      user = createdUser!;
    }

    if (!user.isActive) {
      res.status(403).send("This account has been deactivated.");
      return;
    }

    await clearFailedLoginAndStampLogin(user.id);
    const token = await createSession(user.id, {
      ip: req.ip,
      userAgent: req.headers["user-agent"],
    });

    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: "user_login",
      description: `User ${user.email} logged in via SSO`,
      actorId: user.id,
      actorName: user.name,
      metadata: JSON.stringify({ ip: req.ip ?? null, sso: true }),
      createdAt: new Date(),
    });

    res.redirect(`/auth/sso-success?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`);
  } catch (err: any) {
    logger.error({ err }, "SSO OIDC Callback handler failed");
    res.status(500).send(`Authentication failed: ${err.message || String(err)}`);
  }
});

export default router;
