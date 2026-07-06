import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import crypto from "crypto";
import {
  db,
  usersTable,
  respondersTable,
  emailChangeRequestsTable,
  activityLogsTable,
  EMAIL_CHANGE_TOKEN_TTL_MS,
} from "@workspace/db";
import { and, eq, gte } from "drizzle-orm";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";
import { deleteAllSessionsForUser } from "../lib/auth.js";
import { logger } from "../lib/logger.js";
import {
  generateEmailChangeTokens,
  hashToken,
  buildConfirmUrl,
  buildRevokeUrl,
  buildEmailChangeConfirmEmail,
  buildEmailChangeRevokeEmail,
  findActivePendingForUser,
  supersedeActivePendingForUser,
  toPendingPublicView,
  emailChangeAuditAlert,
  EMAIL_CHANGE_RESEND_LIMIT,
} from "../lib/emailChange.js";
import { sendBareEmail, normalizeLanguage } from "../lib/notifications.js";

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const requestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // requireAuth runs before this middleware on every mounted route, so the
    // user.id branch will essentially always be hit. The IP fallback is just
    // defensive in case middleware ordering changes — use the helper so IPv6
    // requests can't trivially bypass the limiter by hopping addresses.
    const u = (req as AuthedRequest).user;
    return u?.id ?? ipKeyGenerator(req.ip ?? "");
  },
  message: { error: "TooManyRequests", message: "Too many email-change requests. Try again later." },
});

const tokenLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests", message: "Too many attempts. Try again later." },
});

async function dispatchPair(params: {
  userId: string;
  userName: string;
  oldEmail: string;
  newEmail: string;
  language: "en" | "ar";
  confirmToken: string;
  revokeToken: string;
}): Promise<{ confirmDelivered: boolean; revokeDelivered: boolean }> {
  const confirmUrl = buildConfirmUrl(params.confirmToken);
  const revokeUrl = buildRevokeUrl(params.revokeToken);
  const confirmContent = buildEmailChangeConfirmEmail({
    name: params.userName,
    newEmail: params.newEmail,
    oldEmail: params.oldEmail,
    confirmUrl,
    language: params.language,
  });
  const revokeContent = buildEmailChangeRevokeEmail({
    name: params.userName,
    newEmail: params.newEmail,
    oldEmail: params.oldEmail,
    revokeUrl,
    language: params.language,
  });
  let confirmDelivered = false;
  let revokeDelivered = false;
  const sendConfirm = sendBareEmail({
    to: params.newEmail,
    subject: confirmContent.subject,
    html: confirmContent.html,
    text: confirmContent.text,
    language: params.language,
  })
    .then(() => {
      confirmDelivered = true;
    })
    .catch((err) => {
      logger.error(
        { err, userId: params.userId, to: params.newEmail },
        "Failed to send email-change confirmation to new address",
      );
    });
  const sendRevoke = sendBareEmail({
    to: params.oldEmail,
    subject: revokeContent.subject,
    html: revokeContent.html,
    text: revokeContent.text,
    language: params.language,
  })
    .then(() => {
      revokeDelivered = true;
    })
    .catch((err) => {
      logger.error(
        { err, userId: params.userId, to: params.oldEmail },
        "Failed to send email-change revoke notice to old address",
      );
    });
  await Promise.all([sendConfirm, sendRevoke]);
  return { confirmDelivered, revokeDelivered };
}

router.get("/pending", requireAuth, async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const row = await findActivePendingForUser(actor.id);
  if (!row) {
    res.json({ pending: null });
    return;
  }
  res.json({ pending: toPendingPublicView(row) });
});

router.post("/request", requireAuth, requestLimiter, async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (typeof body.newEmail !== "string" || !EMAIL_RE.test(body.newEmail.trim())) {
    res.status(400).json({ error: "BadRequest", message: "A valid new email address is required." });
    return;
  }
  const newEmail = body.newEmail.trim().toLowerCase();
  // EMAIL_RE does not bound length; keep under the varchar(255) column limit
  // (254 = RFC 5321 max) so an over-long address returns 400, not a DB 500.
  if (newEmail.length > 254) {
    res.status(400).json({ error: "BadRequest", message: "A valid new email address is required." });
    return;
  }
  if (newEmail === actor.email) {
    res
      .status(400)
      .json({ error: "BadRequest", message: "That is already your current login email." });
    return;
  }
  const [conflict] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, newEmail))
    .limit(1);
  if (conflict && conflict.id !== actor.id) {
    res.status(409).json({ error: "Conflict", message: "Another account already uses that email." });
    return;
  }

  await supersedeActivePendingForUser(actor.id);

  const tokens = generateEmailChangeTokens();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + EMAIL_CHANGE_TOKEN_TTL_MS);
  const id = crypto.randomUUID();
  try {
    await db.insert(emailChangeRequestsTable).values({
      id,
      userId: actor.id,
      oldEmail: actor.email,
      newEmail,
      confirmTokenHash: tokens.confirmTokenHash,
      revokeTokenHash: tokens.revokeTokenHash,
      status: "pending",
      expiresAt,
      requestedAt: now,
      requestIp: (req.ip ?? "").slice(0, 64) || null,
      requestUserAgent: req.headers["user-agent"]?.slice(0, 500) ?? null,
      resendCount: "0",
    });
  } catch (err) {
    // The partial unique index on (user_id) WHERE status='pending'
    // guarantees only one active pending per user at the database level.
    // If the user double-submits, the second insert hits 23505 instead of
    // creating a duplicate "ghost" row that the dashboard would later pick
    // non-deterministically. In that case, surface the request that *did*
    // win the race so the client sees a stable pending state.
    const e = err as { code?: string; cause?: { code?: string }; message?: string };
    const isDuplicate =
      e?.code === "23505" ||
      e?.cause?.code === "23505" ||
      (typeof e?.message === "string" &&
        (e.message.includes("23505") ||
          e.message.includes("email_change_requests_user_pending_unique")));
    if (!isDuplicate) throw err;
    const existing = await findActivePendingForUser(actor.id);
    if (existing) {
      res.status(200).json({ pending: toPendingPublicView(existing) });
      return;
    }
    // Lost the race but the winning row is no longer findable (e.g. it was
    // resolved between the duplicate-key error and our re-read). Tell the
    // client to retry instead of silently pretending we created anything.
    logger.warn(
      { userId: actor.id },
      "Email-change unique-violation but no active pending found on re-read",
    );
    res.status(503).json({
      error: "RaceConflict",
      message: "Another request was processing at the same time. Please try again.",
    });
    return;
  }

  const activityId = crypto.randomUUID();
  await db.insert(activityLogsTable).values({
    id: activityId,
    action: "email_change_requested",
    description: `${actor.name} requested email change from ${actor.email} to ${newEmail}`,
    actorId: actor.id,
    actorName: actor.name,
    metadata: JSON.stringify({
      targetUserId: actor.id,
      requestId: id,
      oldEmail: actor.email,
      newEmail,
    }),
    createdAt: now,
  });

  const language = normalizeLanguage(actor.preferredLanguage);
  const delivery = await dispatchPair({
    userId: actor.id,
    userName: actor.name,
    oldEmail: actor.email,
    newEmail,
    language,
    confirmToken: tokens.confirmToken,
    revokeToken: tokens.revokeToken,
  });
  if (!delivery.confirmDelivered || !delivery.revokeDelivered) {
    // Roll back so no pending request can exist without both verification +
    // owner-warning emails actually delivered. The owner-warning (revoke)
    // notice is the security-critical control we cannot weaken silently.
    await db.delete(emailChangeRequestsTable).where(eq(emailChangeRequestsTable.id, id));
    await db.delete(activityLogsTable).where(eq(activityLogsTable.id, activityId));
    logger.error(
      {
        userId: actor.id,
        requestId: id,
        confirmDelivered: delivery.confirmDelivered,
        revokeDelivered: delivery.revokeDelivered,
      },
      "Email-change request rolled back — verification email delivery failed",
    );
    res.status(503).json({
      error: "DeliveryFailed",
      message:
        "We could not send the verification emails right now. Your request was cancelled — please try again in a moment.",
    });
    return;
  }

  emailChangeAuditAlert({
    action: "email_change_requested",
    description: `${actor.name} requested email change from ${actor.email} to ${newEmail}`,
    actorId: actor.id,
    actorName: actor.name,
    targetUserId: actor.id,
    targetUserEmail: newEmail,
    targetUserName: actor.name,
    details: { oldEmail: actor.email, newEmail, requestId: id },
  });

  const [row] = await db
    .select()
    .from(emailChangeRequestsTable)
    .where(eq(emailChangeRequestsTable.id, id))
    .limit(1);
  res.status(201).json({ pending: row ? toPendingPublicView(row) : null });
});

router.post("/resend", requireAuth, requestLimiter, async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const row = await findActivePendingForUser(actor.id);
  if (!row) {
    res.status(404).json({ error: "NotFound", message: "No pending email change to resend." });
    return;
  }
  const count = Number.parseInt(row.resendCount, 10) || 0;
  if (count >= EMAIL_CHANGE_RESEND_LIMIT) {
    res.status(429).json({
      error: "TooManyRequests",
      message: "Resend limit reached. Cancel the pending request and start over.",
    });
    return;
  }
  const tokens = generateEmailChangeTokens();
  const now = new Date();
  // Snapshot pre-update values so we can restore them if the email send fails.
  const priorConfirmHash = row.confirmTokenHash;
  const priorRevokeHash = row.revokeTokenHash;
  const priorResendCount = row.resendCount;
  const priorLastResentAt = row.lastResentAt;
  const priorUpdatedAt = row.updatedAt;
  await db
    .update(emailChangeRequestsTable)
    .set({
      confirmTokenHash: tokens.confirmTokenHash,
      revokeTokenHash: tokens.revokeTokenHash,
      resendCount: String(count + 1),
      lastResentAt: now,
      updatedAt: now,
    })
    .where(eq(emailChangeRequestsTable.id, row.id));

  const language = normalizeLanguage(actor.preferredLanguage);
  const delivery = await dispatchPair({
    userId: actor.id,
    userName: actor.name,
    oldEmail: row.oldEmail,
    newEmail: row.newEmail,
    language,
    confirmToken: tokens.confirmToken,
    revokeToken: tokens.revokeToken,
  });
  if (!delivery.confirmDelivered || !delivery.revokeDelivered) {
    // Restore the prior token pair + counter so the user can retry without
    // burning a resend slot, and so the previously-mailed tokens (if any)
    // remain valid.
    await db
      .update(emailChangeRequestsTable)
      .set({
        confirmTokenHash: priorConfirmHash,
        revokeTokenHash: priorRevokeHash,
        resendCount: priorResendCount,
        lastResentAt: priorLastResentAt,
        updatedAt: priorUpdatedAt,
      })
      .where(eq(emailChangeRequestsTable.id, row.id));
    logger.error(
      {
        userId: actor.id,
        requestId: row.id,
        confirmDelivered: delivery.confirmDelivered,
        revokeDelivered: delivery.revokeDelivered,
      },
      "Email-change resend rolled back — verification email delivery failed",
    );
    res.status(503).json({
      error: "DeliveryFailed",
      message:
        "We could not resend the verification emails right now. Please try again in a moment.",
    });
    return;
  }
  // Successful resend: write a dedicated activity-log entry so admins can
  // see how often a pending request had to be re-mailed (a useful signal
  // for spotting confused users or token-stealing replays), and dispatch
  // an admin audit alert under the existing `email_change_requested`
  // subscription so an opted-in admin sees both the original request and
  // each resend. Resend rides the same subscription as the original
  // request because it is fundamentally a re-trigger of that same flow.
  const newResendCount = count + 1;
  const resendLogId = crypto.randomUUID();
  try {
    await db.insert(activityLogsTable).values({
      id: resendLogId,
      action: "email_change_resend",
      description: `${actor.name} resent the verification emails for email change to ${row.newEmail} (resend #${newResendCount})`,
      actorId: actor.id,
      actorName: actor.name,
      metadata: JSON.stringify({
        targetUserId: actor.id,
        requestId: row.id,
        oldEmail: row.oldEmail,
        newEmail: row.newEmail,
        resendCount: newResendCount,
      }),
      createdAt: now,
    });
  } catch (err) {
    logger.error(
      { err, userId: actor.id, requestId: row.id },
      "Failed to write activity log for email-change resend",
    );
  }
  emailChangeAuditAlert({
    action: "email_change_requested",
    description: `${actor.name} resent verification emails for email change ${row.oldEmail} → ${row.newEmail} (resend #${newResendCount})`,
    actorId: actor.id,
    actorName: actor.name,
    targetUserId: actor.id,
    targetUserEmail: row.newEmail,
    targetUserName: actor.name,
    details: {
      oldEmail: row.oldEmail,
      newEmail: row.newEmail,
      requestId: row.id,
      resend: true,
      resendCount: newResendCount,
    },
  });
  const [refreshed] = await db
    .select()
    .from(emailChangeRequestsTable)
    .where(eq(emailChangeRequestsTable.id, row.id))
    .limit(1);
  res.json({ pending: refreshed ? toPendingPublicView(refreshed) : null });
});

router.post("/cancel", requireAuth, async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const row = await findActivePendingForUser(actor.id);
  if (!row) {
    res.json({ ok: true });
    return;
  }
  const now = new Date();
  // Atomic compare-and-set: only cancel if still pending. Prevents racing
  // with confirm/revoke against a stolen confirm/revoke token.
  const cancelled = await db
    .update(emailChangeRequestsTable)
    .set({ status: "cancelled", resolvedAt: now, updatedAt: now })
    .where(
      and(
        eq(emailChangeRequestsTable.id, row.id),
        eq(emailChangeRequestsTable.status, "pending"),
      ),
    )
    .returning({ id: emailChangeRequestsTable.id });
  if (cancelled.length === 0) {
    res.json({ ok: true });
    return;
  }
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "email_change_cancelled",
    description: `${actor.name} cancelled pending email change to ${row.newEmail}`,
    actorId: actor.id,
    actorName: actor.name,
    metadata: JSON.stringify({
      targetUserId: actor.id,
      requestId: row.id,
      oldEmail: row.oldEmail,
      newEmail: row.newEmail,
    }),
    createdAt: now,
  });
  emailChangeAuditAlert({
    action: "email_change_cancelled",
    description: `${actor.name} cancelled pending email change to ${row.newEmail}`,
    actorId: actor.id,
    actorName: actor.name,
    targetUserId: actor.id,
    targetUserEmail: actor.email,
    targetUserName: actor.name,
    details: { oldEmail: row.oldEmail, newEmail: row.newEmail, requestId: row.id },
  });
  res.json({ ok: true });
});

router.post("/confirm", tokenLimiter, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (typeof body.token !== "string" || body.token.length < 16) {
    res.status(400).json({ error: "BadRequest", message: "Invalid token." });
    return;
  }
  const hash = hashToken(body.token);
  const [row] = await db
    .select()
    .from(emailChangeRequestsTable)
    .where(eq(emailChangeRequestsTable.confirmTokenHash, hash))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "NotFound", message: "This confirmation link is not valid." });
    return;
  }
  const now = new Date();
  if (row.status !== "pending") {
    res
      .status(410)
      .json({ error: "Gone", message: `This link is no longer valid (status: ${row.status}).`, status: row.status });
    return;
  }
  if (row.expiresAt < now) {
    await db
      .update(emailChangeRequestsTable)
      .set({ status: "expired", resolvedAt: now, updatedAt: now })
      .where(eq(emailChangeRequestsTable.id, row.id));
    res.status(410).json({ error: "Gone", message: "This confirmation link has expired.", status: "expired" });
    return;
  }
  // Re-check email is still free
  const [conflict] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, row.newEmail))
    .limit(1);
  if (conflict && conflict.id !== row.userId) {
    await db
      .update(emailChangeRequestsTable)
      .set({ status: "cancelled", resolvedAt: now, updatedAt: now })
      .where(eq(emailChangeRequestsTable.id, row.id));
    res.status(409).json({ error: "Conflict", message: "That email is now in use by another account." });
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, row.userId))
    .limit(1);
  if (!user) {
    res.status(404).json({ error: "NotFound", message: "Account no longer exists." });
    return;
  }
  // Atomic compare-and-set on the request row first. Only after this CAS
  // succeeds do we mutate the user record — this prevents a concurrent
  // revoke/cancel from being silently overwritten by the confirm.
  //
  // The CAS and both email UPDATEs run inside a single transaction so they
  // commit or roll back together. Otherwise a crash/error after the CAS would
  // permanently consume the request (status != 'pending' → /confirm 410s)
  // while the email never actually changed — a permanent lockout.
  let casClaimed = false;
  try {
  await db.transaction(async (tx) => {
    const claimed = await tx
      .update(emailChangeRequestsTable)
      .set({ status: "confirmed", resolvedAt: now, updatedAt: now })
      .where(
        and(
          eq(emailChangeRequestsTable.id, row.id),
          eq(emailChangeRequestsTable.status, "pending"),
          gte(emailChangeRequestsTable.expiresAt, now),
        ),
      )
      .returning({ id: emailChangeRequestsTable.id });
    if (claimed.length === 0) {
      return;
    }
    casClaimed = true;
    await tx
      .update(usersTable)
      .set({ email: row.newEmail, updatedAt: now })
      .where(eq(usersTable.id, row.userId));
    // Keep responder contact email in sync for users who maintain a public
    // listing — otherwise their public profile would still display the old
    // address after a verified change.
    await tx
      .update(respondersTable)
      .set({ contactEmail: row.newEmail, updatedAt: now })
      .where(eq(respondersTable.userId, row.userId));
  });
  } catch (err) {
    // TOCTOU: another account may have claimed newEmail between /request's
    // conflict check and this commit → the users.email unique index throws.
    // Map that to a clean 409 (mirrors the /request duplicate detection)
    // instead of a generic 500.
    const e = err as { code?: string; cause?: { code?: string }; message?: string };
    if (
      e?.code === "23505" ||
      e?.cause?.code === "23505" ||
      (typeof e?.message === "string" && e.message.includes("23505"))
    ) {
      res.status(409).json({ error: "Conflict", message: "That email is now in use by another account." });
      return;
    }
    throw err;
  }
  if (!casClaimed) {
    res
      .status(410)
      .json({ error: "Gone", message: "This link is no longer valid." });
    return;
  }
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "email_change_confirmed",
    description: `Email for ${user.name} changed from ${row.oldEmail} to ${row.newEmail} (verified)`,
    actorId: row.userId,
    actorName: user.name,
    metadata: JSON.stringify({
      targetUserId: row.userId,
      requestId: row.id,
      oldEmail: row.oldEmail,
      newEmail: row.newEmail,
    }),
    createdAt: now,
  });
  emailChangeAuditAlert({
    action: "email_change_confirmed",
    description: `Email change confirmed for ${user.name}: ${row.oldEmail} → ${row.newEmail}`,
    actorId: row.userId,
    actorName: user.name,
    targetUserId: row.userId,
    targetUserEmail: row.newEmail,
    targetUserName: user.name,
    details: { oldEmail: row.oldEmail, newEmail: row.newEmail, requestId: row.id },
  });
  await deleteAllSessionsForUser(row.userId);
  res.json({ ok: true, oldEmail: row.oldEmail, newEmail: row.newEmail });
});

router.post("/revoke", tokenLimiter, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (typeof body.token !== "string" || body.token.length < 16) {
    res.status(400).json({ error: "BadRequest", message: "Invalid token." });
    return;
  }
  const hash = hashToken(body.token);
  const [row] = await db
    .select()
    .from(emailChangeRequestsTable)
    .where(eq(emailChangeRequestsTable.revokeTokenHash, hash))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "NotFound", message: "This revoke link is not valid." });
    return;
  }
  const now = new Date();
  if (row.status !== "pending") {
    res
      .status(410)
      .json({ error: "Gone", message: `This link is no longer valid (status: ${row.status}).`, status: row.status });
    return;
  }
  // Atomic compare-and-set: only revoke if still pending. Prevents a
  // confirm racing with the revoke from quietly succeeding.
  const revoked = await db
    .update(emailChangeRequestsTable)
    .set({ status: "revoked", resolvedAt: now, updatedAt: now })
    .where(
      and(
        eq(emailChangeRequestsTable.id, row.id),
        eq(emailChangeRequestsTable.status, "pending"),
      ),
    )
    .returning({ id: emailChangeRequestsTable.id });
  if (revoked.length === 0) {
    res
      .status(410)
      .json({ error: "Gone", message: "This link is no longer valid." });
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, row.userId))
    .limit(1);
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "email_change_revoked",
    description: `Email-change request from ${row.oldEmail} to ${row.newEmail} was revoked from the original address`,
    actorId: row.userId,
    actorName: user?.name ?? "unknown",
    metadata: JSON.stringify({
      targetUserId: row.userId,
      requestId: row.id,
      oldEmail: row.oldEmail,
      newEmail: row.newEmail,
    }),
    createdAt: now,
  });
  // Revoking is a security event — sign out all sessions in case the request
  // was triggered by an attacker who already had a stolen token.
  await deleteAllSessionsForUser(row.userId);
  emailChangeAuditAlert({
    action: "email_change_revoked",
    description: `Email-change request to ${row.newEmail} was revoked from the original address`,
    actorId: row.userId,
    actorName: user?.name ?? "unknown",
    targetUserId: row.userId,
    targetUserEmail: row.oldEmail,
    targetUserName: user?.name ?? "unknown",
    details: { oldEmail: row.oldEmail, newEmail: row.newEmail, requestId: row.id },
  });
  res.json({ ok: true, oldEmail: row.oldEmail, newEmail: row.newEmail });
});

export default router;
