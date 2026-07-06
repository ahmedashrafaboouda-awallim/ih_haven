import crypto from "crypto";
import {
  db,
  emailChangeRequestsTable,
  usersTable,
  activityLogsTable,
  EMAIL_CHANGE_TOKEN_TTL_MS,
  type EmailChangeRequest,
} from "@workspace/db";
import { and, desc, eq, inArray, lt, ne } from "drizzle-orm";
import { logger } from "./logger.js";
import {
  type NotificationLanguage,
  normalizeLanguage,
  notifyAdminsOfAuditAlert,
} from "./notifications.js";

const RUN_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
const INITIAL_DELAY_MS = 60_000;

// Retention sweep: hard-delete resolved email-change rows older than this
// many days so the table can't grow unbounded. Keeps the most recent N days
// of history so admins can correlate audit alerts with the underlying
// request. The corresponding activity-log rows (the long-term audit trail)
// are NOT touched by this sweep.
export const EMAIL_CHANGE_RETENTION_DAYS = 90;
const RETENTION_RUN_INTERVAL_MS = 24 * 60 * 60 * 1000; // 1 day
const RETENTION_INITIAL_DELAY_MS = 120_000;

export const EMAIL_CHANGE_RESEND_LIMIT = 5;

export function generateEmailChangeTokens(): {
  confirmToken: string;
  confirmTokenHash: string;
  revokeToken: string;
  revokeTokenHash: string;
} {
  const confirmToken = crypto.randomBytes(32).toString("base64url");
  const revokeToken = crypto.randomBytes(32).toString("base64url");
  return {
    confirmToken,
    confirmTokenHash: hashToken(confirmToken),
    revokeToken,
    revokeTokenHash: hashToken(revokeToken),
  };
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function getAppUrl(): string {
  const explicit = process.env.APP_URL?.trim() ?? process.env.APP_BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const replitDomain = process.env.REPLIT_DEV_DOMAIN?.trim();
  if (replitDomain) return `https://${replitDomain}`;
  return "";
}

export function buildConfirmUrl(token: string): string {
  const base = getAppUrl();
  const path = `/email-change/confirm?token=${encodeURIComponent(token)}`;
  return base ? `${base}${path}` : path;
}

export function buildRevokeUrl(token: string): string {
  const base = getAppUrl();
  const path = `/email-change/revoke?token=${encodeURIComponent(token)}`;
  return base ? `${base}${path}` : path;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function htmlShell(language: NotificationLanguage, inner: string): string {
  const dir = language === "ar" ? "rtl" : "ltr";
  return `<!doctype html><html lang="${language}" dir="${dir}"><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111;line-height:1.5;${
    language === "ar" ? "text-align:right;" : ""
  }">${inner}</body></html>`;
}

interface BuiltEmail {
  subject: string;
  html: string;
  text: string;
}

export function buildEmailChangeConfirmEmail(params: {
  name: string;
  newEmail: string;
  oldEmail: string;
  confirmUrl: string;
  language: NotificationLanguage;
}): BuiltEmail {
  const { name, newEmail, oldEmail, confirmUrl, language } = params;
  const safeName = name?.trim() || (language === "ar" ? "صديقنا" : "there");
  if (language === "ar") {
    const subject = "أكّد عنوان البريد الإلكتروني الجديد لرحمة كير";
    const html = htmlShell(
      "ar",
      `<p>مرحبًا ${escapeHtml(safeName)},</p>
       <p>طلبت تغيير عنوان تسجيل الدخول لحسابك في رحمة كير من <strong dir="ltr" style="unicode-bidi:isolate">${escapeHtml(oldEmail)}</strong> إلى <strong dir="ltr" style="unicode-bidi:isolate">${escapeHtml(newEmail)}</strong>.</p>
       <p>للتأكيد، اضغط الرابط التالي خلال <strong>24 ساعة</strong>:</p>
       <p><a href="${escapeHtml(confirmUrl)}" style="display:inline-block;background:#0d7e6e;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">تأكيد البريد الجديد</a></p>
       <p style="color:#555;font-size:14px;">أو افتح هذا الرابط في المتصفح:<br/><span dir="ltr" style="unicode-bidi:isolate">${escapeHtml(confirmUrl)}</span></p>
       <p style="color:#555;font-size:14px;">إن لم تطلب أنت هذا التغيير، تجاهل هذه الرسالة. لن يتم تحديث بريدك حتى تضغط الرابط أعلاه.</p>
       <p>تحياتنا،<br/>فريق رحمة كير</p>`,
    );
    const text = `مرحبًا ${safeName},

طلبت تغيير بريد تسجيل الدخول لحسابك في رحمة كير من ${oldEmail} إلى ${newEmail}.

للتأكيد، افتح هذا الرابط خلال 24 ساعة:
${confirmUrl}

إن لم تطلب أنت هذا التغيير، تجاهل هذه الرسالة.

تحياتنا،
فريق رحمة كير`;
    return { subject, html, text };
  }
  const subject = "Confirm your new Rahma Care login email";
  const html = htmlShell(
    "en",
    `<p>Hi ${escapeHtml(safeName)},</p>
     <p>You requested to change the login email on your Rahma Care account from <strong>${escapeHtml(oldEmail)}</strong> to <strong>${escapeHtml(newEmail)}</strong>.</p>
     <p>To confirm, click the link below within <strong>24 hours</strong>:</p>
     <p><a href="${escapeHtml(confirmUrl)}" style="display:inline-block;background:#0d7e6e;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Confirm new email</a></p>
     <p style="color:#555;font-size:14px;">Or open this link in your browser:<br/>${escapeHtml(confirmUrl)}</p>
     <p style="color:#555;font-size:14px;">If you did not request this change, you can safely ignore this email. Your login email will not be updated until you click the link above.</p>
     <p>Best,<br/>The Rahma Care team</p>`,
  );
  const text = `Hi ${safeName},

You requested to change the login email on your Rahma Care account from ${oldEmail} to ${newEmail}.

To confirm, open this link within 24 hours:
${confirmUrl}

If you did not request this change, you can safely ignore this email.

Best,
The Rahma Care team`;
  return { subject, html, text };
}

export function buildEmailChangeRevokeEmail(params: {
  name: string;
  newEmail: string;
  oldEmail: string;
  revokeUrl: string;
  language: NotificationLanguage;
}): BuiltEmail {
  const { name, newEmail, oldEmail, revokeUrl, language } = params;
  const safeName = name?.trim() || (language === "ar" ? "صديقنا" : "there");
  if (language === "ar") {
    const subject = "تنبيه أمان: طُلب تغيير بريد رحمة كير الخاص بك";
    const html = htmlShell(
      "ar",
      `<p>مرحبًا ${escapeHtml(safeName)},</p>
       <p>طلب أحدهم — على الأرجح أنت — تغيير بريد تسجيل الدخول لحسابك في رحمة كير من <strong dir="ltr" style="unicode-bidi:isolate">${escapeHtml(oldEmail)}</strong> إلى <strong dir="ltr" style="unicode-bidi:isolate">${escapeHtml(newEmail)}</strong>.</p>
       <p><strong>إن كان هذا أنت:</strong> لا حاجة لأي إجراء. ستصل رسالة تأكيد إلى البريد الجديد ولن يتم التغيير إلا بعد الضغط على رابط التأكيد فيها.</p>
       <p><strong>إن لم يكن هذا أنت:</strong> اضغط الرابط التالي فورًا لإلغاء الطلب وتأمين حسابك:</p>
       <p><a href="${escapeHtml(revokeUrl)}" style="display:inline-block;background:#b91c1c;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">إلغاء الطلب وتأمين الحساب</a></p>
       <p style="color:#555;font-size:14px;">أو افتح هذا الرابط في المتصفح:<br/><span dir="ltr" style="unicode-bidi:isolate">${escapeHtml(revokeUrl)}</span></p>
       <p style="color:#555;font-size:14px;">سيُرفض الطلب تلقائيًا بعد 24 ساعة إن لم يُؤكّد، لكن إن كنت تشكّ بالنشاط فننصح بإلغائه وتغيير كلمة مرورك فورًا.</p>
       <p>تحياتنا،<br/>فريق رحمة كير</p>`,
    );
    const text = `مرحبًا ${safeName},

طُلب تغيير بريد تسجيل الدخول لحسابك من ${oldEmail} إلى ${newEmail}.

إن لم يكن هذا أنت، اضغط الرابط التالي لإلغاء الطلب وتأمين حسابك:
${revokeUrl}

سيُرفض الطلب تلقائيًا بعد 24 ساعة إن لم يُؤكّد.

تحياتنا،
فريق رحمة كير`;
    return { subject, html, text };
  }
  const subject = "Security notice: a Rahma Care email change was requested";
  const html = htmlShell(
    "en",
    `<p>Hi ${escapeHtml(safeName)},</p>
     <p>Someone — likely you — requested to change the login email on your Rahma Care account from <strong>${escapeHtml(oldEmail)}</strong> to <strong>${escapeHtml(newEmail)}</strong>.</p>
     <p><strong>If this was you:</strong> no action needed. A confirmation link was sent to the new address and the change will only take effect after that link is clicked.</p>
     <p><strong>If this was not you:</strong> click below right away to cancel the request and protect your account:</p>
     <p><a href="${escapeHtml(revokeUrl)}" style="display:inline-block;background:#b91c1c;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Cancel request &amp; secure account</a></p>
     <p style="color:#555;font-size:14px;">Or open this link in your browser:<br/>${escapeHtml(revokeUrl)}</p>
     <p style="color:#555;font-size:14px;">The request will expire automatically after 24 hours if not confirmed. If you suspect unauthorised activity, we recommend revoking it and changing your password immediately.</p>
     <p>Best,<br/>The Rahma Care team</p>`,
  );
  const text = `Hi ${safeName},

A Rahma Care login-email change from ${oldEmail} to ${newEmail} was requested.

If this was not you, click here to cancel the request and protect your account:
${revokeUrl}

The request will expire automatically after 24 hours if not confirmed.

Best,
The Rahma Care team`;
  return { subject, html, text };
}

export interface EmailChangeSweepResult {
  expired: number;
  ranAt: Date;
}

export async function runEmailChangeExpirySweep(): Promise<EmailChangeSweepResult> {
  const now = new Date();
  const expiredRows = await db
    .update(emailChangeRequestsTable)
    .set({ status: "expired", resolvedAt: now, updatedAt: now })
    .where(
      and(
        eq(emailChangeRequestsTable.status, "pending"),
        lt(emailChangeRequestsTable.expiresAt, now),
      ),
    )
    .returning({
      id: emailChangeRequestsTable.id,
      userId: emailChangeRequestsTable.userId,
      oldEmail: emailChangeRequestsTable.oldEmail,
      newEmail: emailChangeRequestsTable.newEmail,
    });

  if (expiredRows.length > 0) {
    const logRows = expiredRows.map((row) => ({
      id: crypto.randomUUID(),
      action: "email_change_expired" as const,
      description: `Pending email change for ${row.oldEmail} → ${row.newEmail} expired without confirmation`,
      actorId: null,
      actorName: "system",
      metadata: JSON.stringify({
        targetUserId: row.userId,
        requestId: row.id,
        oldEmail: row.oldEmail,
        newEmail: row.newEmail,
      }),
      createdAt: now,
    }));
    try {
      await db.insert(activityLogsTable).values(logRows);
    } catch (err) {
      logger.error({ err }, "Failed to write expiry audit logs for email change requests");
    }

    // Best-effort admin alert per affected account. We batch the user
    // lookup so the sweep stays O(1) DB queries on the user table even
    // when many requests expire in a single pass, and dispatch fire-and-
    // forget so a single transient mailer failure can't stop the sweep
    // from finishing the remaining rows. notifyAdminsOfAuditAlert handles
    // its own subscription filtering and per-recipient retries.
    try {
      const userIds = Array.from(new Set(expiredRows.map((r) => r.userId)));
      const users =
        userIds.length > 0
          ? await db
              .select({
                id: usersTable.id,
                name: usersTable.name,
                email: usersTable.email,
              })
              .from(usersTable)
              .where(inArray(usersTable.id, userIds))
          : [];
      const userMap = new Map(users.map((u) => [u.id, u]));
      for (const row of expiredRows) {
        const u = userMap.get(row.userId);
        const targetName = u?.name ?? "(unknown)";
        const targetEmail = u?.email ?? row.oldEmail;
        notifyAdminsOfAuditAlert({
          action: "email_change_expired",
          description: `Pending email change for ${row.oldEmail} → ${row.newEmail} expired without confirmation`,
          actorId: null,
          actorName: "system",
          targetUserId: row.userId,
          targetUserEmail: targetEmail,
          targetUserName: targetName,
          occurredAt: now,
          details: {
            oldEmail: row.oldEmail,
            newEmail: row.newEmail,
            requestId: row.id,
          },
        }).catch((err) => {
          logger.error(
            { err, requestId: row.id, userId: row.userId },
            "Failed to dispatch admin audit alert for expired email change",
          );
        });
      }
    } catch (err) {
      logger.error(
        { err },
        "Failed to enqueue admin audit alerts for expired email changes",
      );
    }
  }

  return { expired: expiredRows.length, ranAt: now };
}

let started = false;

export function startEmailChangeExpirySchedule(): void {
  if (started) return;
  started = true;
  const run = () => {
    runEmailChangeExpirySweep().catch((err) => {
      logger.error({ err }, "Email change expiry sweep threw unexpectedly");
    });
  };
  setTimeout(run, INITIAL_DELAY_MS);
  setInterval(run, RUN_INTERVAL_MS).unref();
}

export interface EmailChangeRetentionSweepResult {
  deleted: number;
  cutoff: Date;
  ranAt: Date;
  retentionDays: number;
}

// Hard-delete resolved (confirmed/revoked/cancelled/expired/superseded)
// email-change requests whose resolvedAt timestamp is older than the
// retention cutoff. Pending rows are never touched (they have a NULL
// resolvedAt, but we also exclude them defensively by status). Activity
// logs that reference these request IDs are intentionally left in place
// — they are the long-term audit trail.
export async function runEmailChangeRetentionSweep(options?: {
  retentionDays?: number;
}): Promise<EmailChangeRetentionSweepResult> {
  const retentionDays =
    options?.retentionDays ?? EMAIL_CHANGE_RETENTION_DAYS;
  const ranAt = new Date();
  const cutoff = new Date(ranAt.getTime() - retentionDays * 24 * 60 * 60 * 1000);

  const deletedRows = await db
    .delete(emailChangeRequestsTable)
    .where(
      and(
        ne(emailChangeRequestsTable.status, "pending"),
        lt(emailChangeRequestsTable.resolvedAt, cutoff),
      ),
    )
    .returning({ id: emailChangeRequestsTable.id });

  const result: EmailChangeRetentionSweepResult = {
    deleted: deletedRows.length,
    cutoff,
    ranAt,
    retentionDays,
  };

  if (result.deleted > 0) {
    logger.info(
      {
        deleted: result.deleted,
        retentionDays,
        cutoff: cutoff.toISOString(),
      },
      `Email change retention sweep removed ${result.deleted} resolved row(s) older than ${retentionDays} days`,
    );
  }

  return result;
}

let retentionStarted = false;

export function startEmailChangeRetentionSchedule(): void {
  if (retentionStarted) return;
  retentionStarted = true;
  const run = () => {
    runEmailChangeRetentionSweep().catch((err) => {
      logger.error({ err }, "Email change retention sweep threw unexpectedly");
    });
  };
  setTimeout(run, RETENTION_INITIAL_DELAY_MS);
  setInterval(run, RETENTION_RUN_INTERVAL_MS).unref();
}

export interface PendingChangePublicView {
  id: string;
  newEmail: string;
  requestedAt: Date;
  expiresAt: Date;
  resendCount: number;
  lastResentAt: Date | null;
}

export function toPendingPublicView(row: EmailChangeRequest): PendingChangePublicView {
  return {
    id: row.id,
    newEmail: row.newEmail,
    requestedAt: row.requestedAt,
    expiresAt: row.expiresAt,
    resendCount: Number.parseInt(row.resendCount, 10) || 0,
    lastResentAt: row.lastResentAt,
  };
}

export async function findActivePendingForUser(
  userId: string,
): Promise<EmailChangeRequest | null> {
  const now = new Date();
  const [row] = await db
    .select()
    .from(emailChangeRequestsTable)
    .where(
      and(
        eq(emailChangeRequestsTable.userId, userId),
        eq(emailChangeRequestsTable.status, "pending"),
      ),
    )
    .orderBy(desc(emailChangeRequestsTable.requestedAt))
    .limit(1);
  if (!row) return null;
  if (row.expiresAt < now) return null;
  return row;
}

export async function supersedeActivePendingForUser(
  userId: string,
  exceptId?: string,
): Promise<void> {
  const now = new Date();
  const conds = [
    eq(emailChangeRequestsTable.userId, userId),
    eq(emailChangeRequestsTable.status, "pending"),
  ];
  if (exceptId) conds.push(ne(emailChangeRequestsTable.id, exceptId));
  await db
    .update(emailChangeRequestsTable)
    .set({ status: "superseded", resolvedAt: now, updatedAt: now })
    .where(and(...conds));
}

export function emailChangeAuditAlert(params: {
  action:
    | "email_change_requested"
    | "email_change_confirmed"
    | "email_change_revoked"
    | "email_change_cancelled";
  description: string;
  actorId: string | null;
  actorName: string;
  targetUserId: string;
  targetUserEmail: string;
  targetUserName: string;
  details?: Record<string, unknown>;
}): void {
  notifyAdminsOfAuditAlert({
    action: params.action,
    description: params.description,
    actorId: params.actorId,
    actorName: params.actorName,
    targetUserId: params.targetUserId,
    targetUserEmail: params.targetUserEmail,
    targetUserName: params.targetUserName,
    occurredAt: new Date(),
    details: params.details,
  }).catch((err) => {
    logger.error({ err, action: params.action }, "Failed to send audit alert for email change");
  });
}

export { normalizeLanguage, EMAIL_CHANGE_TOKEN_TTL_MS };
