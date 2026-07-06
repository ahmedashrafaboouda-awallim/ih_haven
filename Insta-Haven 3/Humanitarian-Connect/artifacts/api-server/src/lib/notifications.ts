import {
  db,
  usersTable,
  emailDeliveriesTable,
  emailDeliveryAlertRecipientsTable,
  auditAlertDeliveriesTable,
  activityLogsTable,
  peerDocReviewAckMutesTable,
  EMAIL_DELIVERY_KINDS,
  type EmailDeliveryKind,
  ADMIN_NOTIFICATION_TYPES,
  type AdminNotificationType,
  HIGH_RISK_AUDIT_ACTIONS,
  type HighRiskAuditAction,
  auditAlertPreferenceKey,
} from "@workspace/db";
import { and, desc, eq, gte, inArray, isNull, lt, lte, ne, or, sql, type SQL } from "drizzle-orm";
import crypto from "crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { logger } from "./logger.js";

const EMAIL_HISTORY_RETENTION_DAYS = 90;
export const EMAIL_HISTORY_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
const EMAIL_HISTORY_CLEANUP_INITIAL_DELAY_MS = 60_000;
export const EMAIL_HISTORY_CLEANUP_ACTION = "email_history_cleanup";
const EMAIL_HISTORY_CLEANUP_LOG_RETENTION = 50;

export {
  ADMIN_NOTIFICATION_TYPES,
  type AdminNotificationType,
  HIGH_RISK_AUDIT_ACTIONS,
  type HighRiskAuditAction,
  auditAlertPreferenceKey,
};

// Per-event display copy for the high-risk audit alert events. The API exposes
// this list (codes + bilingual labels + descriptions) to the front-end so the
// muted-events banner on the Audit page and the per-event toggles on the
// Settings page are driven by a single server-side source of truth instead of
// being duplicated in each page.
export interface HighRiskAuditEventCopy {
  action: HighRiskAuditAction;
  labelEn: string;
  labelAr: string;
  descriptionEn: string;
  descriptionAr: string;
}

const HIGH_RISK_AUDIT_EVENT_COPY: Record<HighRiskAuditAction, Omit<HighRiskAuditEventCopy, "action">> = {
  user_role_changed: {
    labelEn: "Role changes",
    labelAr: "تغيير الأدوار",
    descriptionEn: "An admin changes another user's role.",
    descriptionAr: "قيام مسؤول بتغيير دور مستخدم آخر.",
  },
  user_deactivated: {
    labelEn: "Account deactivations",
    labelAr: "إلغاء تفعيل الحسابات",
    descriptionEn: "An admin turns off another user's account.",
    descriptionAr: "إيقاف مسؤول لحساب مستخدم آخر.",
  },
  password_reset: {
    labelEn: "Admin password resets",
    labelAr: "إعادة تعيين كلمات المرور",
    descriptionEn: "An admin resets another user's password.",
    descriptionAr: "قيام مسؤول بإعادة تعيين كلمة مرور مستخدم آخر.",
  },
  account_locked: {
    labelEn: "Account lockouts",
    labelAr: "قفل الحسابات",
    descriptionEn: "An account is locked after repeated failed logins.",
    descriptionAr: "قفل حساب بسبب محاولات تسجيل دخول فاشلة متكررة.",
  },
  registration_approved: {
    labelEn: "Partner approvals",
    labelAr: "اعتماد الشركاء",
    descriptionEn: "A partner registration is approved by a reviewer.",
    descriptionAr: "اعتماد طلب تسجيل شريك من قبل المراجِع.",
  },
  registration_rejected: {
    labelEn: "Partner rejections",
    labelAr: "رفض الشركاء",
    descriptionEn: "A partner registration is rejected by a reviewer.",
    descriptionAr: "رفض طلب تسجيل شريك من قبل المراجِع.",
  },
  user_created: {
    labelEn: "New user accounts",
    labelAr: "إنشاء حسابات جديدة",
    descriptionEn: "An admin creates a new staff or partner account.",
    descriptionAr: "قيام مسؤول بإنشاء حساب موظّف أو شريك جديد.",
  },
  user_self_email_changed: {
    labelEn: "Login email changes",
    labelAr: "تغيير بريد الدخول",
    descriptionEn: "A user changes the email they sign in with.",
    descriptionAr: "تغيير المستخدم لعنوان البريد الذي يسجّل به الدخول.",
  },
  email_change_requested: {
    labelEn: "Login email change requests",
    labelAr: "طلبات تغيير بريد الدخول",
    descriptionEn: "A user starts an email change and is awaiting verification.",
    descriptionAr: "بدء المستخدم بتغيير بريد الدخول مع انتظار التأكيد.",
  },
  email_change_confirmed: {
    labelEn: "Confirmed email changes",
    labelAr: "تأكيد تغييرات البريد",
    descriptionEn: "A user confirms a pending login email change.",
    descriptionAr: "تأكيد المستخدم لطلب تغيير البريد المعلّق.",
  },
  email_change_revoked: {
    labelEn: "Email change revocations",
    labelAr: "إلغاء تغيير البريد من العنوان السابق",
    descriptionEn: "A pending email change is revoked from the previous address.",
    descriptionAr: "إلغاء طلب تغيير البريد من العنوان السابق.",
  },
  email_change_cancelled: {
    labelEn: "Email change cancellations",
    labelAr: "إلغاء طلبات تغيير البريد",
    descriptionEn: "A user cancels their own pending email change.",
    descriptionAr: "إلغاء المستخدم لطلب تغيير البريد الخاص به.",
  },
  email_change_expired: {
    labelEn: "Expired email changes",
    labelAr: "انتهاء صلاحية تغييرات البريد",
    descriptionEn: "A pending email change expires without verification.",
    descriptionAr: "انتهاء صلاحية طلب تغيير البريد دون تأكيد.",
  },
  responder_self_deactivated: {
    labelEn: "Partner takes their listing offline",
    labelAr: "إخفاء الشريك لقائمته",
    descriptionEn:
      "A partner deactivates their own directory listing, leaving a coverage gap until they come back online.",
    descriptionAr:
      "قيام شريك بإلغاء تفعيل قائمته بنفسه، مما يترك فجوة تغطية حتى يعود للظهور.",
  },
};

export const HIGH_RISK_AUDIT_EVENTS: ReadonlyArray<HighRiskAuditEventCopy> =
  HIGH_RISK_AUDIT_ACTIONS.map((action) => ({
    action,
    ...HIGH_RISK_AUDIT_EVENT_COPY[action],
  }));

export function parseNotificationPreferences(raw: string | null | undefined): Record<string, boolean> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "boolean") out[k] = v;
      }
      return out;
    }
  } catch {
    // ignore
  }
  return {};
}

// All admin notifications are opt-out: enabled by default unless explicitly disabled.
export function wantsNotification(
  prefs: string | null | undefined | Record<string, boolean>,
  type: AdminNotificationType,
): boolean {
  const obj = typeof prefs === "string" || prefs == null ? parseNotificationPreferences(prefs) : prefs;
  return obj[type] !== false;
}

// An admin wants an audit-alert email for a specific event when both the
// master `audit_alert` preference is on AND the per-event subscription is on
// (default true). Missing per-event entries default to enabled so existing
// admins keep receiving every audit alert until they explicitly opt out.
export function wantsAuditEventNotification(
  prefs: string | null | undefined | Record<string, boolean>,
  action: HighRiskAuditAction,
): boolean {
  const obj = typeof prefs === "string" || prefs == null ? parseNotificationPreferences(prefs) : prefs;
  if (obj["audit_alert"] === false) return false;
  return obj[auditAlertPreferenceKey(action)] !== false;
}

export function isHighRiskAuditAction(action: string): action is HighRiskAuditAction {
  return (HIGH_RISK_AUDIT_ACTIONS as readonly string[]).includes(action);
}

export type NotificationLanguage = "en" | "ar";

export function normalizeLanguage(input: unknown): NotificationLanguage {
  return input === "ar" ? "ar" : "en";
}

const RESEND_API = "https://api.resend.com/emails";
const MAX_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [500, 1500];

function getFromAddress(): string {
  return process.env.NOTIFICATION_FROM_EMAIL ?? "Rahma Care <onboarding@resend.dev>";
}

function getAppUrl(): string {
  const explicit = process.env.APP_URL?.trim() ?? process.env.APP_BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const replitDomain = process.env.REPLIT_DEV_DOMAIN?.trim();
  if (replitDomain) return `https://${replitDomain}`;
  return "";
}

function loginUrl(): string {
  const base = getAppUrl();
  return base ? `${base}/login` : "/login";
}

function pendingReviewUrl(): string {
  const base = getAppUrl();
  return base ? `${base}/dashboard/users` : "/dashboard/users";
}

function deliveryIssuesUrl(): string {
  const base = getAppUrl();
  return base ? `${base}/dashboard#email-delivery-issues` : "/dashboard#email-delivery-issues";
}

function caseDetailUrl(caseRowId: string): string {
  const base = getAppUrl();
  const path = `/dashboard/cases/${encodeURIComponent(caseRowId)}`;
  return base ? `${base}${path}` : path;
}

function auditLogUrl(): string {
  const base = getAppUrl();
  return base ? `${base}/dashboard/audit` : "/dashboard/audit";
}

function responderProfileUrl(): string {
  const base = getAppUrl();
  return base ? `${base}/dashboard/responders` : "/dashboard/responders";
}

export function buildResponderProfileUrl(): string {
  return responderProfileUrl();
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export class EmailDeliveryError extends Error {
  status?: number;
  body?: string;
  attempts: number;
  override cause?: unknown;
  constructor(
    message: string,
    opts: { status?: number; body?: string; attempts: number; cause?: unknown },
  ) {
    super(message);
    this.name = "EmailDeliveryError";
    this.status = opts.status;
    this.body = opts.body;
    this.attempts = opts.attempts;
    this.cause = opts.cause;
  }
}

interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  language: NotificationLanguage;
}

async function attemptSend(opts: SendEmailInput): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    logger.warn(
      { to: opts.to, subject: opts.subject, language: opts.language },
      "Email not sent: RESEND_API_KEY is not configured. Notification was not delivered. Set RESEND_API_KEY to enable delivery.",
    );
    return;
  }
  let res: Response;
  try {
    res = await fetch(RESEND_API, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: getFromAddress(),
        to: opts.to,
        subject: opts.subject,
        html: opts.html,
        text: opts.text,
      }),
    });
  } catch (err) {
    throw new EmailDeliveryError("Network error sending email", { attempts: 1, cause: err });
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new EmailDeliveryError(`Resend API returned ${res.status}`, {
      status: res.status,
      body: body.slice(0, 500),
      attempts: 1,
    });
  }
}

interface SendWithRetryResult {
  attempts: number;
  skipped: boolean;
}

async function saveMockEmail(opts: SendEmailInput): Promise<void> {
  const scratchDir = path.resolve(process.cwd(), "../../scratch/emails");
  await fs.mkdir(scratchDir, { recursive: true });
  const id = crypto.randomUUID();
  const filenameBase = `email-${Date.now()}-${id.slice(0, 8)}`;

  // Save JSON metadata
  const jsonPath = path.join(scratchDir, `${filenameBase}.json`);
  const data = {
    id,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    text: opts.text,
    language: opts.language,
    timestamp: new Date().toISOString(),
  };
  await fs.writeFile(jsonPath, JSON.stringify(data, null, 2), "utf8");

  // Save HTML file for easy browser viewing
  const htmlPath = path.join(scratchDir, `${filenameBase}.html`);
  await fs.writeFile(htmlPath, opts.html, "utf8");

  logger.info(
    { to: opts.to, subject: opts.subject, jsonPath, htmlPath },
    "[email-mock] Email saved to local scratch files",
  );
}

export async function sendBareEmail(opts: SendEmailInput): Promise<SendWithRetryResult> {
  return sendEmailWithRetry(opts);
}

async function sendEmailWithRetry(opts: SendEmailInput): Promise<SendWithRetryResult> {
  const isMock = process.env.EMAIL_MOCK === "true" || (!process.env.RESEND_API_KEY?.trim() && process.env.NODE_ENV !== "production");
  if (isMock) {
    try {
      await saveMockEmail(opts);
      return { attempts: 1, skipped: false };
    } catch (err) {
      logger.error({ err }, "Failed to save mock email");
      throw new EmailDeliveryError("Failed to save mock email", { attempts: 1, cause: err });
    }
  }

  if (!process.env.RESEND_API_KEY?.trim()) {
    await attemptSend(opts); // logs warn
    return { attempts: 0, skipped: true };
  }
  let lastErr: EmailDeliveryError | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await attemptSend(opts);
      logger.info(
        { to: opts.to, subject: opts.subject, language: opts.language, attempts: attempt },
        "Notification email sent",
      );
      return { attempts: attempt, skipped: false };
    } catch (err) {
      const e =
        err instanceof EmailDeliveryError
          ? err
          : new EmailDeliveryError("Unknown send failure", { attempts: 1, cause: err });
      e.attempts = attempt;
      lastErr = e;
      const retriable =
        e.status === undefined || e.status === 429 || (e.status >= 500 && e.status < 600);
      logger.warn(
        {
          to: opts.to,
          subject: opts.subject,
          status: e.status,
          attempt,
          maxAttempts: MAX_ATTEMPTS,
          body: e.body,
          retriable,
        },
        "Email send attempt failed",
      );
      if (!retriable) break;
      if (attempt < MAX_ATTEMPTS) {
        const delay = RETRY_DELAYS_MS[attempt - 1] ?? 1500;
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  if (lastErr) {
    logger.error(
      {
        to: opts.to,
        subject: opts.subject,
        status: lastErr.status,
        body: lastErr.body,
        attempts: lastErr.attempts,
      },
      "Failed to send notification email after retries",
    );
    throw lastErr;
  }
  return { attempts: MAX_ATTEMPTS, skipped: false };
}

async function recordDeliveryOutcome(params: {
  targetUserId: string;
  kind: EmailDeliveryKind;
  recipientEmail: string;
  subject: string;
  language: NotificationLanguage;
  status: "sent" | "failed";
  attempts: number;
  lastError?: string | null;
  lastErrorStatus?: number | null;
}): Promise<void> {
  const now = new Date();
  try {
    // Append a new row for every send attempt so admins keep a full history
    // of past notifications per partner (rather than overwriting on conflict).
    // Each new row starts with adminAlertedAt = NULL by default; it is only
    // populated after notifyAdminsOfDeliveryFailure dispatches an alert.
    await db.insert(emailDeliveriesTable).values({
      id: crypto.randomUUID(),
      targetUserId: params.targetUserId,
      kind: params.kind,
      recipientEmail: params.recipientEmail,
      subject: params.subject,
      language: params.language,
      status: params.status,
      attempts: params.attempts,
      lastError: params.lastError ?? null,
      lastErrorStatus: params.lastErrorStatus ?? null,
      lastAttemptAt: now,
    });
  } catch (err) {
    logger.error(
      { err, targetUserId: params.targetUserId, kind: params.kind },
      "Failed to record email delivery outcome",
    );
  }
}

function htmlShell(language: NotificationLanguage, inner: string): string {
  const dir = language === "ar" ? "rtl" : "ltr";
  return `<!doctype html><html lang="${language}" dir="${dir}"><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111;line-height:1.5;${
    language === "ar" ? "text-align:right;" : ""
  }">${inner}</body></html>`;
}

interface ApprovalContent {
  subject: string;
  html: string;
  text: string;
}

function buildApprovalEmail(params: {
  name: string;
  organizationName?: string | null;
  notes?: string | null;
  language: NotificationLanguage;
}): ApprovalContent {
  const url = loginUrl();
  const trimmedNotes = params.notes?.trim();
  const org = params.organizationName?.trim() ?? "";

  if (params.language === "ar") {
    const greetingName = params.name?.trim() || "صديقنا";
    const orgLine = org ? ` لمنظّمة <strong>${escapeHtml(org)}</strong>` : "";
    const orgLineText = org ? ` لمنظّمة ${org}` : "";
    const notesHtml = trimmedNotes
      ? `<p style="margin:16px 0;padding:12px;background:#f4f6f8;border-right:3px solid #2563eb;">
           <strong>ملاحظة من المراجِع:</strong><br/>${escapeHtml(trimmedNotes).replace(/\n/g, "<br/>")}
         </p>`
      : "";
    const notesText = trimmedNotes ? `\n\nملاحظة من المراجِع:\n${trimmedNotes}\n` : "";
    const subject = "تم تفعيل حساب الشريك في رحمة كير";
    const html = htmlShell(
      "ar",
      `<p>مرحبًا ${escapeHtml(greetingName)},</p>
       <p>أخبار سارّة — تمّت <strong>الموافقة</strong> على تسجيلك كشريك في رحمة كير${orgLine}. حسابك مفعّل الآن ويمكنك تسجيل الدخول لبدء مساعدة المستفيدين.</p>
       ${notesHtml}
       <p><a href="${escapeHtml(url)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">تسجيل الدخول إلى رحمة كير</a></p>
       <p style="color:#555;font-size:14px;">أو افتح هذا الرابط في المتصفّح:<br/>${escapeHtml(url)}</p>
       <p>أهلًا بك،<br/>فريق رحمة كير</p>`,
    );
    const text = `مرحبًا ${greetingName},

أخبار سارّة — تمّت الموافقة على تسجيلك كشريك في رحمة كير${orgLineText}. حسابك مفعّل الآن ويمكنك تسجيل الدخول لبدء مساعدة المستفيدين.${notesText}

تسجيل الدخول: ${url}

أهلًا بك،
فريق رحمة كير`;
    return { subject, html, text };
  }

  const greetingName = params.name?.trim() || "there";
  const orgLine = org ? ` for <strong>${escapeHtml(org)}</strong>` : "";
  const orgLineText = org ? ` for ${org}` : "";
  const notesHtml = trimmedNotes
    ? `<p style="margin:16px 0;padding:12px;background:#f4f6f8;border-left:3px solid #2563eb;">
         <strong>Note from the reviewer:</strong><br/>${escapeHtml(trimmedNotes).replace(/\n/g, "<br/>")}
       </p>`
    : "";
  const notesText = trimmedNotes ? `\n\nNote from the reviewer:\n${trimmedNotes}\n` : "";
  const subject = "Your Rahma Care partner account is active";
  const html = htmlShell(
    "en",
    `<p>Hi ${escapeHtml(greetingName)},</p>
     <p>Good news — your Rahma Care partner registration${orgLine} has been <strong>approved</strong>. Your account is now active and you can sign in to start helping beneficiaries.</p>
     ${notesHtml}
     <p><a href="${escapeHtml(url)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Sign in to Rahma Care</a></p>
     <p style="color:#555;font-size:14px;">Or open this link in your browser:<br/>${escapeHtml(url)}</p>
     <p>Welcome aboard,<br/>The Rahma Care team</p>`,
  );
  const text = `Hi ${greetingName},

Good news — your Rahma Care partner registration${orgLineText} has been approved. Your account is now active and you can sign in to start helping beneficiaries.${notesText}

Sign in: ${url}

Welcome aboard,
The Rahma Care team`;
  return { subject, html, text };
}

function buildRejectionEmail(params: {
  name: string;
  organizationName?: string | null;
  notes: string;
  language: NotificationLanguage;
}): ApprovalContent {
  const trimmedNotes = params.notes.trim();
  const org = params.organizationName?.trim() ?? "";

  if (params.language === "ar") {
    const greetingName = params.name?.trim() || "صديقنا";
    const orgLine = org ? ` لمنظّمة <strong>${escapeHtml(org)}</strong>` : "";
    const orgLineText = org ? ` لمنظّمة ${org}` : "";
    const reasonHtml = `<p style="margin:16px 0;padding:12px;background:#fef2f2;border-right:3px solid #dc2626;">
           <strong>ملاحظة المراجِع:</strong><br/>${escapeHtml(trimmedNotes).replace(/\n/g, "<br/>")}
         </p>`;
    const reasonText = `\n\nملاحظة المراجِع:\n${trimmedNotes}\n`;
    const subject = "تحديث بشأن طلب الانضمام إلى رحمة كير";
    const html = htmlShell(
      "ar",
      `<p>مرحبًا ${escapeHtml(greetingName)},</p>
       <p>شكرًا لتقديمك طلب الانضمام كشريك في رحمة كير${orgLine}. بعد المراجعة، تعذّر علينا اعتماد طلبك في الوقت الحالي.</p>
       ${reasonHtml}
       <p>يمكنك معالجة الملاحظات أعلاه وإعادة التقديم. وإن كانت لديك أسئلة، فيكفي الردّ على هذا البريد.</p>
       <p>مع تقديرنا،<br/>فريق رحمة كير</p>`,
    );
    const text = `مرحبًا ${greetingName},

شكرًا لتقديمك طلب الانضمام كشريك في رحمة كير${orgLineText}. بعد المراجعة، تعذّر علينا اعتماد طلبك في الوقت الحالي.${reasonText}

يمكنك معالجة الملاحظات أعلاه وإعادة التقديم. وإن كانت لديك أسئلة، فيكفي الردّ على هذا البريد.

مع تقديرنا،
فريق رحمة كير`;
    return { subject, html, text };
  }

  const greetingName = params.name?.trim() || "there";
  const orgLine = org ? ` for <strong>${escapeHtml(org)}</strong>` : "";
  const orgLineText = org ? ` for ${org}` : "";
  const reasonHtml = `<p style="margin:16px 0;padding:12px;background:#fef2f2;border-left:3px solid #dc2626;">
         <strong>Reviewer's note:</strong><br/>${escapeHtml(trimmedNotes).replace(/\n/g, "<br/>")}
       </p>`;
  const reasonText = `\n\nReviewer's note:\n${trimmedNotes}\n`;
  const subject = "Update on your Rahma Care partner registration";
  const html = htmlShell(
    "en",
    `<p>Hi ${escapeHtml(greetingName)},</p>
     <p>Thank you for applying to become a Rahma Care partner${orgLine}. After review, we're unable to approve your registration at this time.</p>
     ${reasonHtml}
     <p>You're welcome to address the feedback above and apply again. If you have questions, just reply to this email.</p>
     <p>Thank you,<br/>The Rahma Care team</p>`,
  );
  const text = `Hi ${greetingName},

Thank you for applying to become a Rahma Care partner${orgLineText}. After review, we're unable to approve your registration at this time.${reasonText}

You're welcome to address the feedback above and apply again. If you have questions, just reply to this email.

Thank you,
The Rahma Care team`;
  return { subject, html, text };
}

interface ApprovalParams {
  to: string;
  name: string;
  targetUserId: string;
  organizationName?: string | null;
  notes?: string | null;
  language?: NotificationLanguage;
}

interface RejectionParams {
  to: string;
  name: string;
  targetUserId: string;
  organizationName?: string | null;
  notes?: string | null;
  language?: NotificationLanguage;
}

async function sendAndRecord(args: {
  targetUserId: string;
  kind: EmailDeliveryKind;
  to: string;
  language: NotificationLanguage;
  content: ApprovalContent;
}): Promise<void> {
  try {
    const result = await sendEmailWithRetry({
      to: args.to,
      subject: args.content.subject,
      html: args.content.html,
      text: args.content.text,
      language: args.language,
    });
    if (result.skipped) {
      // No API key configured — don't record as failure.
      return;
    }
    await recordDeliveryOutcome({
      targetUserId: args.targetUserId,
      kind: args.kind,
      recipientEmail: args.to,
      subject: args.content.subject,
      language: args.language,
      status: "sent",
      attempts: result.attempts,
      lastError: null,
      lastErrorStatus: null,
    });
  } catch (err) {
    const e =
      err instanceof EmailDeliveryError
        ? err
        : new EmailDeliveryError("Unknown send failure", { attempts: MAX_ATTEMPTS, cause: err });
    const lastError = (e.body || e.message || "").slice(0, 1000);
    await recordDeliveryOutcome({
      targetUserId: args.targetUserId,
      kind: args.kind,
      recipientEmail: args.to,
      subject: args.content.subject,
      language: args.language,
      status: "failed",
      attempts: e.attempts,
      lastError,
      lastErrorStatus: e.status ?? null,
    });
    try {
      await notifyAdminsOfDeliveryFailure({
        targetUserId: args.targetUserId,
        kind: args.kind,
        recipientEmail: args.to,
        attempts: e.attempts,
        lastError,
        lastErrorStatus: e.status ?? null,
      });
    } catch (alertErr) {
      logger.error(
        { err: alertErr, targetUserId: args.targetUserId, kind: args.kind },
        "Failed to send admin alert about delivery failure",
      );
    }
    throw e;
  }
}

export async function sendRegistrationApprovedEmail(params: ApprovalParams): Promise<void> {
  const language = params.language ?? "en";
  const content = buildApprovalEmail({
    name: params.name,
    organizationName: params.organizationName,
    notes: params.notes,
    language,
  });
  await sendAndRecord({
    targetUserId: params.targetUserId,
    kind: "registration_approved",
    to: params.to,
    language,
    content,
  });
}

export async function sendRegistrationRejectedEmail(params: RejectionParams): Promise<void> {
  const language = params.language ?? "en";
  const trimmedNotes = params.notes?.trim();
  if (!trimmedNotes) {
    logger.warn(
      { to: params.to, language },
      "Skipping rejection email: no reviewer note provided to explain the decision",
    );
    return;
  }
  const content = buildRejectionEmail({
    name: params.name,
    organizationName: params.organizationName,
    notes: trimmedNotes,
    language,
  });
  await sendAndRecord({
    targetUserId: params.targetUserId,
    kind: "registration_rejected",
    to: params.to,
    language,
    content,
  });
}

export async function resendDeliveryById(deliveryId: string): Promise<{
  ok: boolean;
  notFound?: boolean;
}> {
  const [delivery] = await db
    .select()
    .from(emailDeliveriesTable)
    .where(eq(emailDeliveriesTable.id, deliveryId))
    .limit(1);
  if (!delivery) return { ok: false, notFound: true };
  const [target] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, delivery.targetUserId))
    .limit(1);
  if (!target) return { ok: false, notFound: true };
  const language = normalizeLanguage(target.preferredLanguage);
  const kind = delivery.kind as EmailDeliveryKind;
  if (kind === "registration_approved") {
    await sendRegistrationApprovedEmail({
      to: target.email,
      name: target.name,
      targetUserId: target.id,
      organizationName: target.organizationName,
      notes: target.verificationNotes,
      language,
    });
    return { ok: true };
  }
  if (kind === "registration_rejected") {
    await sendRegistrationRejectedEmail({
      to: target.email,
      name: target.name,
      targetUserId: target.id,
      organizationName: target.organizationName,
      notes: target.verificationNotes,
      language,
    });
    return { ok: true };
  }
  return { ok: false };
}

export interface AlertRecipientSummary {
  adminUserId: string;
  adminEmail: string;
  adminName: string | null;
  language: string;
  alertedAt: Date;
}

export interface FailedDeliveryRow {
  id: string;
  targetUserId: string;
  kind: string;
  recipientEmail: string;
  subject: string;
  language: string;
  status: string;
  attempts: number;
  lastError: string | null;
  lastErrorStatus: number | null;
  lastAttemptAt: Date;
  adminAlertedAt: Date | null;
  targetUserName: string | null;
  targetOrganizationName: string | null;
  alertRecipients: AlertRecipientSummary[];
}

export async function listFailedDeliveries(): Promise<FailedDeliveryRow[]> {
  // Return only the *latest* attempt per (target_user_id, kind) — and only
  // when that latest attempt is "failed". Older failed rows that were later
  // recovered by a successful resend should not show up as currently broken.
  const result = await db.execute(sql`
    SELECT
      ed.id,
      ed.target_user_id        AS "targetUserId",
      ed.kind                  AS "kind",
      ed.recipient_email       AS "recipientEmail",
      ed.subject               AS "subject",
      ed.language              AS "language",
      ed.status                AS "status",
      ed.attempts              AS "attempts",
      ed.last_error            AS "lastError",
      ed.last_error_status     AS "lastErrorStatus",
      ed.last_attempt_at       AS "lastAttemptAt",
      ed.admin_alerted_at      AS "adminAlertedAt",
      u.name                   AS "targetUserName",
      u.organization_name      AS "targetOrganizationName"
    FROM (
      SELECT DISTINCT ON (target_user_id, kind) *
      FROM email_deliveries
      ORDER BY target_user_id, kind, last_attempt_at DESC
    ) ed
    LEFT JOIN users u ON u.id = ed.target_user_id
    WHERE ed.status = 'failed'
    ORDER BY ed.last_attempt_at DESC
  `);
  const rows = result.rows as Array<Omit<FailedDeliveryRow, "alertRecipients">>;
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const recipientRows = await db
    .select({
      deliveryId: emailDeliveryAlertRecipientsTable.deliveryId,
      adminUserId: emailDeliveryAlertRecipientsTable.adminUserId,
      adminEmail: emailDeliveryAlertRecipientsTable.adminEmail,
      adminName: emailDeliveryAlertRecipientsTable.adminName,
      language: emailDeliveryAlertRecipientsTable.language,
      alertedAt: emailDeliveryAlertRecipientsTable.alertedAt,
    })
    .from(emailDeliveryAlertRecipientsTable)
    .where(inArray(emailDeliveryAlertRecipientsTable.deliveryId, ids))
    .orderBy(emailDeliveryAlertRecipientsTable.alertedAt);
  const byDelivery = new Map<string, AlertRecipientSummary[]>();
  for (const r of recipientRows) {
    const arr = byDelivery.get(r.deliveryId) ?? [];
    arr.push({
      adminUserId: r.adminUserId,
      adminEmail: r.adminEmail,
      adminName: r.adminName ?? null,
      language: r.language,
      alertedAt: r.alertedAt,
    });
    byDelivery.set(r.deliveryId, arr);
  }
  return rows.map((r) => ({ ...r, alertRecipients: byDelivery.get(r.id) ?? [] }));
}

export interface ListDeliveriesForUserFilters {
  status?: "sent" | "failed";
  from?: Date;
  to?: Date;
}

export interface DeliveryAttemptRow {
  id: string;
  targetUserId: string;
  kind: string;
  recipientEmail: string;
  subject: string;
  language: string;
  status: string;
  attempts: number;
  lastError: string | null;
  lastErrorStatus: number | null;
  lastAttemptAt: Date;
  adminAlertedAt: Date | null;
  alertRecipients: AlertRecipientSummary[];
}

export async function listDeliveriesForUser(
  targetUserId: string,
  filters: ListDeliveriesForUserFilters = {},
): Promise<DeliveryAttemptRow[]> {
  const conditions = [eq(emailDeliveriesTable.targetUserId, targetUserId)];
  if (filters.status) {
    conditions.push(eq(emailDeliveriesTable.status, filters.status));
  }
  if (filters.from) {
    conditions.push(gte(emailDeliveriesTable.lastAttemptAt, filters.from));
  }
  if (filters.to) {
    conditions.push(lte(emailDeliveriesTable.lastAttemptAt, filters.to));
  }
  const rows = await db
    .select({
      id: emailDeliveriesTable.id,
      targetUserId: emailDeliveriesTable.targetUserId,
      kind: emailDeliveriesTable.kind,
      recipientEmail: emailDeliveriesTable.recipientEmail,
      subject: emailDeliveriesTable.subject,
      language: emailDeliveriesTable.language,
      status: emailDeliveriesTable.status,
      attempts: emailDeliveriesTable.attempts,
      lastError: emailDeliveriesTable.lastError,
      lastErrorStatus: emailDeliveriesTable.lastErrorStatus,
      lastAttemptAt: emailDeliveriesTable.lastAttemptAt,
      adminAlertedAt: emailDeliveriesTable.adminAlertedAt,
    })
    .from(emailDeliveriesTable)
    .where(and(...conditions))
    .orderBy(desc(emailDeliveriesTable.lastAttemptAt));
  if (rows.length === 0) return [];
  // Fetch the recorded admin alert recipients for every attempt in the
  // result so callers can display the same per-attempt audit trail that the
  // top-level failed-delivery card already shows. Recipients come from the
  // immutable `email_delivery_alert_recipients` rows captured at dispatch
  // time, never recomputed from current admin settings.
  const ids = rows.map((r) => r.id);
  const recipientRows = await db
    .select({
      deliveryId: emailDeliveryAlertRecipientsTable.deliveryId,
      adminUserId: emailDeliveryAlertRecipientsTable.adminUserId,
      adminEmail: emailDeliveryAlertRecipientsTable.adminEmail,
      adminName: emailDeliveryAlertRecipientsTable.adminName,
      language: emailDeliveryAlertRecipientsTable.language,
      alertedAt: emailDeliveryAlertRecipientsTable.alertedAt,
    })
    .from(emailDeliveryAlertRecipientsTable)
    .where(inArray(emailDeliveryAlertRecipientsTable.deliveryId, ids))
    .orderBy(emailDeliveryAlertRecipientsTable.alertedAt);
  const byDelivery = new Map<string, AlertRecipientSummary[]>();
  for (const r of recipientRows) {
    const arr = byDelivery.get(r.deliveryId) ?? [];
    arr.push({
      adminUserId: r.adminUserId,
      adminEmail: r.adminEmail,
      adminName: r.adminName ?? null,
      language: r.language,
      alertedAt: r.alertedAt,
    });
    byDelivery.set(r.deliveryId, arr);
  }
  return rows.map((r) => ({ ...r, alertRecipients: byDelivery.get(r.id) ?? [] }));
}

export interface ListAllDeliveriesFilters {
  status?: "sent" | "failed";
  from?: Date;
  to?: Date;
}

export interface AllDeliveryRow {
  id: string;
  targetUserId: string;
  kind: string;
  recipientEmail: string;
  subject: string;
  language: string;
  status: string;
  attempts: number;
  lastError: string | null;
  lastErrorStatus: number | null;
  lastAttemptAt: Date;
  adminAlertedAt: Date | null;
  targetUserName: string | null;
  targetOrganizationName: string | null;
}

// Returns every recorded send attempt across all partners (one row per
// attempt — no DISTINCT ON collapse), joined with the partner's display
// name and organisation. Used by the dashboard-level "Download all email
// history (CSV)" export so audits can see the complete history rather
// than just the most-recent attempt per (kind, recipient).
export async function listAllDeliveries(
  filters: ListAllDeliveriesFilters = {},
): Promise<AllDeliveryRow[]> {
  const conditions: SQL[] = [];
  if (filters.status) {
    conditions.push(eq(emailDeliveriesTable.status, filters.status));
  }
  if (filters.from) {
    conditions.push(gte(emailDeliveriesTable.lastAttemptAt, filters.from));
  }
  if (filters.to) {
    conditions.push(lte(emailDeliveriesTable.lastAttemptAt, filters.to));
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await db
    .select({
      id: emailDeliveriesTable.id,
      targetUserId: emailDeliveriesTable.targetUserId,
      kind: emailDeliveriesTable.kind,
      recipientEmail: emailDeliveriesTable.recipientEmail,
      subject: emailDeliveriesTable.subject,
      language: emailDeliveriesTable.language,
      status: emailDeliveriesTable.status,
      attempts: emailDeliveriesTable.attempts,
      lastError: emailDeliveriesTable.lastError,
      lastErrorStatus: emailDeliveriesTable.lastErrorStatus,
      lastAttemptAt: emailDeliveriesTable.lastAttemptAt,
      adminAlertedAt: emailDeliveriesTable.adminAlertedAt,
      targetUserName: usersTable.name,
      targetOrganizationName: usersTable.organizationName,
    })
    .from(emailDeliveriesTable)
    .leftJoin(usersTable, eq(usersTable.id, emailDeliveriesTable.targetUserId))
    .where(where)
    .orderBy(desc(emailDeliveriesTable.lastAttemptAt));
  return rows;
}

export { EMAIL_DELIVERY_KINDS };

export interface EmailHistoryCleanupResult {
  deleted: number;
  cutoff: Date;
  ranAt: Date;
  retentionDays: number;
}

interface RunEmailHistoryCleanupOptions {
  retentionDays?: number;
  actor?: { id: string; name: string } | null;
}

const MIN_RETENTION_DAYS = 1;
const MAX_RETENTION_DAYS = 3650;
// Re-exported under the legacy name so callers added by the manual-trigger
// task continue to work.
export const DEFAULT_EMAIL_HISTORY_RETENTION_DAYS = EMAIL_HISTORY_RETENTION_DAYS;

export async function runEmailDeliveryHistoryCleanup(
  options: RunEmailHistoryCleanupOptions | number = {},
): Promise<EmailHistoryCleanupResult> {
  const opts: RunEmailHistoryCleanupOptions =
    typeof options === "number" ? { retentionDays: options } : options;
  const requestedDays = opts.retentionDays ?? EMAIL_HISTORY_RETENTION_DAYS;
  if (!Number.isFinite(requestedDays) || requestedDays < MIN_RETENTION_DAYS) {
    throw new Error(
      `retentionDays must be a positive integer >= ${MIN_RETENTION_DAYS}`,
    );
  }
  if (requestedDays > MAX_RETENTION_DAYS) {
    throw new Error(`retentionDays must be <= ${MAX_RETENTION_DAYS}`);
  }
  const days = Math.floor(requestedDays);
  const ranAt = new Date();
  const cutoff = new Date(ranAt.getTime() - days * 24 * 60 * 60 * 1000);

  let deletedRows: { id: string }[] = [];
  try {
    deletedRows = await db
      .delete(emailDeliveriesTable)
      .where(lt(emailDeliveriesTable.lastAttemptAt, cutoff))
      .returning({ id: emailDeliveriesTable.id });
  } catch (err) {
    logger.error({ err, cutoff, retentionDays: days }, "Email delivery history cleanup failed");
    throw err;
  }

  const deleted = deletedRows.length;
  const actor = opts.actor ?? null;
  const manual = actor !== null;

  logger.info(
    { deleted, cutoff: cutoff.toISOString(), retentionDays: days, manual },
    `Email delivery history cleanup complete: removed ${deleted} row(s) older than ${days} day(s)`,
  );

  try {
    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: EMAIL_HISTORY_CLEANUP_ACTION,
      description: manual
        ? `${actor!.name} ran the email history cleanup (deleted ${deleted} row${
            deleted === 1 ? "" : "s"
          } older than ${days} day${days === 1 ? "" : "s"})`
        : deleted === 0
          ? `Email delivery history cleanup ran; no rows older than ${days} days were found.`
          : `Email delivery history cleanup removed ${deleted} row(s) older than ${days} days.`,
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? "system",
      metadata: JSON.stringify({
        deleted,
        retentionDays: days,
        cutoff: cutoff.toISOString(),
        ranAt: ranAt.toISOString(),
        manual,
      }),
      createdAt: ranAt,
    });
  } catch (err) {
    logger.error({ err }, "Failed to record email history cleanup activity log");
  }

  try {
    const keep = await db
      .select({ id: activityLogsTable.id })
      .from(activityLogsTable)
      .where(eq(activityLogsTable.action, EMAIL_HISTORY_CLEANUP_ACTION))
      .orderBy(desc(activityLogsTable.createdAt))
      .limit(EMAIL_HISTORY_CLEANUP_LOG_RETENTION);
    if (keep.length === EMAIL_HISTORY_CLEANUP_LOG_RETENTION) {
      const keepIds = keep.map((r) => r.id);
      await db
        .delete(activityLogsTable)
        .where(
          and(
            eq(activityLogsTable.action, EMAIL_HISTORY_CLEANUP_ACTION),
            sql`${activityLogsTable.id} NOT IN (${sql.join(
              keepIds.map((id) => sql`${id}`),
              sql`, `,
            )})`,
          ),
        );
    }
  } catch (err) {
    logger.error(
      { err },
      "Failed to prune old email history cleanup activity log entries",
    );
  }

  return { deleted, cutoff, ranAt, retentionDays: days };
}

export interface EmailHistoryCleanupRunRecord {
  activityLogId: string;
  ranAt: Date;
  deleted: number;
  cutoff: string | null;
  retentionDays: number;
  source: "scheduled" | "manual";
  actorName: string | null;
}

function parseCleanupRow(row: {
  id: string;
  createdAt: Date;
  metadata: string | null;
  actorName: string | null;
}): EmailHistoryCleanupRunRecord {
  let parsed: Record<string, unknown> = {};
  if (row.metadata) {
    try {
      const m: unknown = JSON.parse(row.metadata);
      if (m && typeof m === "object") parsed = m as Record<string, unknown>;
    } catch {
      // ignore malformed metadata
    }
  }
  const deleted = typeof parsed.deleted === "number" ? parsed.deleted : 0;
  const cutoff = typeof parsed.cutoff === "string" ? parsed.cutoff : null;
  const retentionDays =
    typeof parsed.retentionDays === "number"
      ? parsed.retentionDays
      : EMAIL_HISTORY_RETENTION_DAYS;
  const source: "scheduled" | "manual" =
    row.actorName && row.actorName !== "system" ? "manual" : "scheduled";
  return {
    activityLogId: row.id,
    ranAt: row.createdAt,
    deleted,
    cutoff,
    retentionDays,
    source,
    actorName: row.actorName,
  };
}

export async function getLastEmailHistoryCleanup(): Promise<EmailHistoryCleanupRunRecord | null> {
  const [row] = await db
    .select({
      id: activityLogsTable.id,
      createdAt: activityLogsTable.createdAt,
      metadata: activityLogsTable.metadata,
      actorName: activityLogsTable.actorName,
    })
    .from(activityLogsTable)
    .where(eq(activityLogsTable.action, EMAIL_HISTORY_CLEANUP_ACTION))
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(1);
  if (!row) return null;
  return parseCleanupRow(row);
}

export interface EmailHistoryCleanupFilters {
  source?: "scheduled" | "manual" | "all";
  startDate?: Date;
  endDate?: Date;
}

function buildCleanupFilterConditions(filters: EmailHistoryCleanupFilters | undefined): SQL[] {
  const conditions: SQL[] = [eq(activityLogsTable.action, EMAIL_HISTORY_CLEANUP_ACTION)];
  if (filters?.source === "scheduled") {
    const scheduledCond = or(
      isNull(activityLogsTable.actorName),
      eq(activityLogsTable.actorName, "system"),
    );
    if (scheduledCond) conditions.push(scheduledCond);
  } else if (filters?.source === "manual") {
    conditions.push(ne(activityLogsTable.actorName, "system"));
    conditions.push(sql`${activityLogsTable.actorName} IS NOT NULL`);
  }
  if (filters?.startDate) {
    conditions.push(gte(activityLogsTable.createdAt, filters.startDate));
  }
  if (filters?.endDate) {
    conditions.push(lte(activityLogsTable.createdAt, filters.endDate));
  }
  return conditions;
}

export async function getRecentEmailHistoryCleanups(
  limit = 5,
  offset = 0,
  filters?: EmailHistoryCleanupFilters,
): Promise<EmailHistoryCleanupRunRecord[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  const safeOffset = Math.max(0, Math.floor(offset));
  const conditions = buildCleanupFilterConditions(filters);
  const rows = await db
    .select({
      id: activityLogsTable.id,
      createdAt: activityLogsTable.createdAt,
      metadata: activityLogsTable.metadata,
      actorName: activityLogsTable.actorName,
    })
    .from(activityLogsTable)
    .where(and(...conditions))
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(safeLimit)
    .offset(safeOffset);
  return rows.map(parseCleanupRow);
}

export async function getEmailHistoryCleanupCount(
  filters?: EmailHistoryCleanupFilters,
): Promise<number> {
  const conditions = buildCleanupFilterConditions(filters);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(activityLogsTable)
    .where(and(...conditions));
  return row?.count ?? 0;
}

export async function getNearestEmailHistoryCleanup(
  filters: Pick<EmailHistoryCleanupFilters, "source"> = {},
): Promise<EmailHistoryCleanupRunRecord | null> {
  const conditions = buildCleanupFilterConditions({ source: filters.source });
  const [row] = await db
    .select({
      id: activityLogsTable.id,
      createdAt: activityLogsTable.createdAt,
      metadata: activityLogsTable.metadata,
      actorName: activityLogsTable.actorName,
    })
    .from(activityLogsTable)
    .where(and(...conditions))
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(1);
  if (!row) return null;
  return parseCleanupRow(row);
}

let emailHistoryCleanupStarted = false;
let nextScheduledEmailHistoryCleanupAt: Date | null = null;

export function getNextScheduledEmailHistoryCleanupAt(): Date | null {
  return nextScheduledEmailHistoryCleanupAt;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export async function countEmailHistoryNearingRetentionCutoff(params: {
  retentionDays: number;
  withinDays: number;
  now?: Date;
}): Promise<number> {
  const now = params.now ?? new Date();
  const retention = Math.max(0, Math.floor(params.retentionDays));
  const within = Math.max(0, params.withinDays);
  const effectiveDays = Math.max(0, retention - within);
  const cutoff = new Date(now.getTime() - effectiveDays * MS_PER_DAY);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(emailDeliveriesTable)
    .where(lt(emailDeliveriesTable.lastAttemptAt, cutoff));
  return Number(row?.count ?? 0);
}

export interface EmailHistoryUpcomingDailyBucket {
  daysFromNow: number;
  count: number;
}

// Returns a per-day breakdown of how many email-history rows will newly
// become eligible for deletion on each of the next `windowDays` days. Day i
// (1-indexed) covers rows whose deletion time falls within the i-th 24-hour
// window from `now`. Computed as the difference of cumulative counts.
//
// The breakdown only covers future days (1..windowDays). Rows that are
// already past expiry but not yet deleted are NOT included in any per-day
// bucket — they are still counted by countEmailHistoryNearingRetentionCutoff
// when withinDays >= 0, so the sum of bucket counts equals the cumulative
// count for `withinDays = windowDays` minus the cumulative count for
// `withinDays = 0`.
export async function getEmailHistoryUpcomingDailyBreakdown(params: {
  retentionDays: number;
  windowDays: number;
  now?: Date;
}): Promise<EmailHistoryUpcomingDailyBucket[]> {
  const window = Math.max(0, Math.floor(params.windowDays));
  if (window === 0) return [];
  const cumulative = await Promise.all(
    Array.from({ length: window + 1 }, (_, i) =>
      countEmailHistoryNearingRetentionCutoff({
        retentionDays: params.retentionDays,
        withinDays: i,
        now: params.now,
      }),
    ),
  );
  const buckets: EmailHistoryUpcomingDailyBucket[] = [];
  for (let i = 1; i <= window; i++) {
    buckets.push({
      daysFromNow: i,
      count: Math.max(0, cumulative[i] - cumulative[i - 1]),
    });
  }
  return buckets;
}

export function getEmailHistoryRetentionDays(): number {
  return EMAIL_HISTORY_RETENTION_DAYS;
}

export function startEmailDeliveryHistoryCleanupSchedule(): void {
  if (emailHistoryCleanupStarted) return;
  emailHistoryCleanupStarted = true;

  nextScheduledEmailHistoryCleanupAt = new Date(
    Date.now() + EMAIL_HISTORY_CLEANUP_INITIAL_DELAY_MS,
  );

  const run = () => {
    nextScheduledEmailHistoryCleanupAt = new Date(
      Date.now() + EMAIL_HISTORY_CLEANUP_INTERVAL_MS,
    );
    runEmailDeliveryHistoryCleanup().catch((err) => {
      logger.error({ err }, "Email delivery history cleanup threw unexpectedly");
    });
  };

  setTimeout(run, EMAIL_HISTORY_CLEANUP_INITIAL_DELAY_MS);
  setInterval(run, EMAIL_HISTORY_CLEANUP_INTERVAL_MS).unref();
}

export interface NewPartnerNotificationParams {
  organizationName: string;
  partnerType: string;
  contactName: string;
  contactEmail: string;
}

export type NewPartnerRegistration = NewPartnerNotificationParams;

export async function notifyAdminsOfPartnerRegistration(
  params: NewPartnerNotificationParams,
): Promise<void> {
  const recipients = await db
    .select({
      email: usersTable.email,
      name: usersTable.name,
      preferredLanguage: usersTable.preferredLanguage,
      notificationPreferences: usersTable.notificationPreferences,
    })
    .from(usersTable)
    .where(
      and(
        inArray(usersTable.role, ["super_admin", "org_admin"]),
        eq(usersTable.isActive, true),
      ),
    )
    .then((rows) =>
      rows.filter((r) => !!r.email && wantsNotification(r.notificationPreferences, "partner_registration")),
    );

  if (recipients.length === 0) {
    logger.info(
      { organizationName: params.organizationName },
      "No admin recipients have new-partner email notifications enabled; skipping.",
    );
    return;
  }

  const org = params.organizationName.trim();
  const type = params.partnerType.trim();
  const contactName = params.contactName.trim();
  const contactEmail = params.contactEmail.trim();
  const reviewUrl = pendingReviewUrl();

  await Promise.all(
    recipients.map(async (recipient) => {
      const language = normalizeLanguage(recipient.preferredLanguage);
      let subject: string;
      let html: string;
      let text: string;
      if (language === "ar") {
        subject = `طلب تسجيل شريك جديد: ${org}`;
        html = htmlShell(
          "ar",
          `<p>مرحبًا ${escapeHtml(recipient.name || "")},</p>
           <p>تمّ استلام طلب تسجيل شريك جديد بانتظار المراجعة:</p>
           <ul>
             <li><strong>المنظّمة:</strong> ${escapeHtml(org)}</li>
             <li><strong>النوع:</strong> ${escapeHtml(type)}</li>
             <li><strong>جهة الاتصال:</strong> ${escapeHtml(contactName)} &lt;${escapeHtml(contactEmail)}&gt;</li>
           </ul>
           <p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">مراجعة الطلب</a></p>
           <p style="color:#888;font-size:12px;">يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.</p>`,
        );
        text = `طلب تسجيل شريك جديد بانتظار المراجعة:
المنظّمة: ${org}
النوع: ${type}
جهة الاتصال: ${contactName} <${contactEmail}>

مراجعة الطلب: ${reviewUrl}

يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.`;
      } else {
        subject = `New partner registration: ${org}`;
        html = htmlShell(
          "en",
          `<p>Hi ${escapeHtml(recipient.name || "")},</p>
           <p>A new partner registration is awaiting review:</p>
           <ul>
             <li><strong>Organization:</strong> ${escapeHtml(org)}</li>
             <li><strong>Partner type:</strong> ${escapeHtml(type)}</li>
             <li><strong>Contact:</strong> ${escapeHtml(contactName)} &lt;${escapeHtml(contactEmail)}&gt;</li>
           </ul>
           <p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Review application</a></p>
           <p style="color:#888;font-size:12px;">You can turn off these alerts in your account settings.</p>`,
        );
        text = `A new partner registration is awaiting review:
Organization: ${org}
Partner type: ${type}
Contact: ${contactName} <${contactEmail}>

Review application: ${reviewUrl}

You can turn off these alerts in your account settings.`;
      }
      try {
        await sendEmailWithRetry({ to: recipient.email, subject, html, text, language });
      } catch (err) {
        logger.error(
          { err, to: recipient.email },
          "[notifications] failed to send admin notification",
        );
      }
    }),
  );
}

export interface PartnerApprovalNotificationParams {
  decision: "approved" | "rejected";
  partnerName: string;
  organizationName?: string | null;
  partnerEmail: string;
  reviewerId: string;
  reviewerName: string;
  notes?: string | null;
}

export async function notifyAdminsOfPartnerApproval(
  params: PartnerApprovalNotificationParams,
): Promise<void> {
  const recipients = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      preferredLanguage: usersTable.preferredLanguage,
      notificationPreferences: usersTable.notificationPreferences,
    })
    .from(usersTable)
    .where(
      and(
        inArray(usersTable.role, ["super_admin", "org_admin"]),
        eq(usersTable.isActive, true),
      ),
    )
    .then((rows) =>
      rows.filter(
        (r) =>
          !!r.email &&
          r.id !== params.reviewerId &&
          wantsNotification(r.notificationPreferences, "partner_approval"),
      ),
    );

  if (recipients.length === 0) {
    logger.info(
      { partnerEmail: params.partnerEmail, decision: params.decision },
      "No other admin recipients have partner-approval email notifications enabled; skipping.",
    );
    return;
  }

  const partnerLabel =
    params.organizationName?.trim() || params.partnerName?.trim() || params.partnerEmail;
  const reviewer = params.reviewerName?.trim() || "another reviewer";
  const trimmedNotes = params.notes?.trim();
  const reviewUrl = pendingReviewUrl();

  await Promise.all(
    recipients.map(async (recipient) => {
      const language = normalizeLanguage(recipient.preferredLanguage);
      let subject: string;
      let html: string;
      let text: string;
      if (language === "ar") {
        const decisionLabel = params.decision === "approved" ? "اعتماد" : "رفض";
        const decisionVerb = params.decision === "approved" ? "اعتمد" : "رفض";
        const notesHtml = trimmedNotes
          ? `<li><strong>الملاحظات:</strong> ${escapeHtml(trimmedNotes).replace(/\n/g, "<br/>")}</li>`
          : "";
        const notesText = trimmedNotes ? `الملاحظات: ${trimmedNotes}\n` : "";
        subject = `تمّ ${decisionLabel} طلب الشريك: ${partnerLabel}`;
        html = htmlShell(
          "ar",
          `<p>مرحبًا ${escapeHtml(recipient.name || "")},</p>
           <p>${escapeHtml(reviewer)} ${escapeHtml(decisionVerb)} طلب تسجيل شريك:</p>
           <ul>
             <li><strong>الشريك:</strong> ${escapeHtml(partnerLabel)}</li>
             <li><strong>البريد:</strong> ${escapeHtml(params.partnerEmail)}</li>
             <li><strong>القرار:</strong> ${escapeHtml(decisionLabel)}</li>
             ${notesHtml}
           </ul>
           <p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">فتح قائمة المراجعة</a></p>
           <p style="color:#888;font-size:12px;">يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.</p>`,
        );
        text = `${reviewer} ${decisionVerb} طلب تسجيل شريك.
الشريك: ${partnerLabel}
البريد: ${params.partnerEmail}
القرار: ${decisionLabel}
${notesText}
فتح قائمة المراجعة: ${reviewUrl}

يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.`;
      } else {
        const decisionLabel = params.decision === "approved" ? "Approved" : "Rejected";
        const decisionVerb = params.decision === "approved" ? "approved" : "rejected";
        const notesHtml = trimmedNotes
          ? `<li><strong>Notes:</strong> ${escapeHtml(trimmedNotes).replace(/\n/g, "<br/>")}</li>`
          : "";
        const notesText = trimmedNotes ? `Notes: ${trimmedNotes}\n` : "";
        subject = `Partner ${decisionVerb}: ${partnerLabel}`;
        html = htmlShell(
          "en",
          `<p>Hi ${escapeHtml(recipient.name || "")},</p>
           <p>${escapeHtml(reviewer)} ${escapeHtml(decisionVerb)} a partner registration:</p>
           <ul>
             <li><strong>Partner:</strong> ${escapeHtml(partnerLabel)}</li>
             <li><strong>Email:</strong> ${escapeHtml(params.partnerEmail)}</li>
             <li><strong>Decision:</strong> ${escapeHtml(decisionLabel)}</li>
             ${notesHtml}
           </ul>
           <p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Open review queue</a></p>
           <p style="color:#888;font-size:12px;">You can turn off these alerts in your account settings.</p>`,
        );
        text = `${reviewer} ${decisionVerb} a partner registration.
Partner: ${partnerLabel}
Email: ${params.partnerEmail}
Decision: ${decisionLabel}
${notesText}
Open review queue: ${reviewUrl}

You can turn off these alerts in your account settings.`;
      }
      try {
        await sendEmailWithRetry({ to: recipient.email, subject, html, text, language });
      } catch (err) {
        logger.error(
          { err, to: recipient.email },
          "[notifications] failed to send partner-approval admin notification",
        );
      }
    }),
  );
}

export interface PartnerNoDocumentsParams {
  partnerId: string;
  partnerName: string;
  partnerEmail: string;
  organizationName?: string | null;
}

export async function notifyAdminsOfPartnerNoDocuments(
  params: PartnerNoDocumentsParams,
): Promise<void> {
  const recipients = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      preferredLanguage: usersTable.preferredLanguage,
      notificationPreferences: usersTable.notificationPreferences,
    })
    .from(usersTable)
    .where(
      and(
        inArray(usersTable.role, ["super_admin", "org_admin"]),
        eq(usersTable.isActive, true),
      ),
    )
    .then((rows) =>
      rows.filter(
        (r) => !!r.email && wantsNotification(r.notificationPreferences, "partner_no_documents"),
      ),
    );

  if (recipients.length === 0) {
    logger.info(
      { partnerId: params.partnerId },
      "No admin recipients have partner-no-documents email alerts enabled; skipping.",
    );
    return;
  }

  const partnerName = params.partnerName?.trim() || params.partnerEmail;
  const org = params.organizationName?.trim() ?? "";
  const reviewUrl = pendingReviewUrl();

  await Promise.all(
    recipients.map(async (recipient) => {
      const language = normalizeLanguage(recipient.preferredLanguage);
      let subject: string;
      let html: string;
      let text: string;
      if (language === "ar") {
        subject = `شريك معتمد بدون وثائق تحقّق: ${org || partnerName}`;
        const orgLine = org
          ? `<li><strong>المنظّمة:</strong> ${escapeHtml(org)}</li>`
          : "";
        const orgLineText = org ? `المنظّمة: ${org}\n` : "";
        html = htmlShell(
          "ar",
          `<p>مرحبًا ${escapeHtml(recipient.name || "")},</p>
           <p>أزال شريك معتمد آخر وثيقة تحقّق له، ولم يعد لديه أي وثائق على الملف. قد ترغب بمتابعة الأمر.</p>
           <ul>
             <li><strong>الشريك:</strong> ${escapeHtml(partnerName)}</li>
             <li><strong>البريد:</strong> ${escapeHtml(params.partnerEmail)}</li>
             ${orgLine}
           </ul>
           <p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#dc2626;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">فتح صفحة المستخدمين</a></p>
           <p style="color:#888;font-size:12px;">يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.</p>`,
        );
        text = `أزال شريك معتمد آخر وثيقة تحقّق له، ولم يعد لديه أي وثائق على الملف.
الشريك: ${partnerName}
البريد: ${params.partnerEmail}
${orgLineText}
فتح صفحة المستخدمين: ${reviewUrl}

يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.`;
      } else {
        subject = `Approved partner has no verification documents: ${org || partnerName}`;
        const orgLine = org
          ? `<li><strong>Organization:</strong> ${escapeHtml(org)}</li>`
          : "";
        const orgLineText = org ? `Organization: ${org}\n` : "";
        html = htmlShell(
          "en",
          `<p>Hi ${escapeHtml(recipient.name || "")},</p>
           <p>An approved partner just removed their last verification document and now has none on file. You may want to follow up.</p>
           <ul>
             <li><strong>Partner:</strong> ${escapeHtml(partnerName)}</li>
             <li><strong>Email:</strong> ${escapeHtml(params.partnerEmail)}</li>
             ${orgLine}
           </ul>
           <p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#dc2626;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Open Users page</a></p>
           <p style="color:#888;font-size:12px;">You can turn off these alerts in your account settings.</p>`,
        );
        text = `An approved partner just removed their last verification document and now has none on file.
Partner: ${partnerName}
Email: ${params.partnerEmail}
${orgLineText}
Open Users page: ${reviewUrl}

You can turn off these alerts in your account settings.`;
      }
      try {
        await sendEmailWithRetry({ to: recipient.email, subject, html, text, language });
      } catch (err) {
        logger.error(
          { err, to: recipient.email, partnerId: params.partnerId },
          "[notifications] failed to send partner-no-documents admin alert",
        );
      }
    }),
  );
}

export interface PartnerOneDocumentParams {
  partnerId: string;
  partnerName: string;
  partnerEmail: string;
  organizationName?: string | null;
  removedFilename?: string | null;
  remainingFilename?: string | null;
}

export async function notifyAdminsOfPartnerOneDocument(
  params: PartnerOneDocumentParams,
): Promise<void> {
  const recipients = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      preferredLanguage: usersTable.preferredLanguage,
      notificationPreferences: usersTable.notificationPreferences,
    })
    .from(usersTable)
    .where(
      and(
        inArray(usersTable.role, ["super_admin", "org_admin"]),
        eq(usersTable.isActive, true),
      ),
    )
    .then((rows) =>
      rows.filter(
        (r) => !!r.email && wantsNotification(r.notificationPreferences, "partner_one_document"),
      ),
    );

  if (recipients.length === 0) {
    logger.info(
      { partnerId: params.partnerId },
      "No admin recipients have partner-one-document email alerts enabled; skipping.",
    );
    return;
  }

  const partnerName = params.partnerName?.trim() || params.partnerEmail;
  const org = params.organizationName?.trim() ?? "";
  const reviewUrl = pendingReviewUrl();
  const removedFilename = params.removedFilename?.trim() ?? "";
  const remainingFilename = params.remainingFilename?.trim() ?? "";

  await Promise.all(
    recipients.map(async (recipient) => {
      const language = normalizeLanguage(recipient.preferredLanguage);
      let subject: string;
      let html: string;
      let text: string;
      if (language === "ar") {
        subject = `شريك معتمد لديه وثيقة تحقّق واحدة فقط: ${org || partnerName}`;
        const orgLine = org
          ? `<li><strong>المنظّمة:</strong> ${escapeHtml(org)}</li>`
          : "";
        const orgLineText = org ? `المنظّمة: ${org}\n` : "";
        const removedLine = removedFilename
          ? `<li><strong>الوثيقة المحذوفة:</strong> ${escapeHtml(removedFilename)}</li>`
          : "";
        const removedLineText = removedFilename ? `الوثيقة المحذوفة: ${removedFilename}\n` : "";
        const remainingLine = remainingFilename
          ? `<li><strong>المتبقّي على الملف:</strong> ${escapeHtml(remainingFilename)}</li>`
          : "";
        const remainingLineText = remainingFilename
          ? `المتبقّي على الملف: ${remainingFilename}\n`
          : "";
        html = htmlShell(
          "ar",
          `<p>مرحبًا ${escapeHtml(recipient.name || "")},</p>
           <p>أزال شريك معتمد إحدى وثائق التحقّق، ولم يتبقَّ سوى وثيقة واحدة على الملف. قد ترغب بالتنبيه قبل أن يصبح بدون وثائق.</p>
           <ul>
             <li><strong>الشريك:</strong> ${escapeHtml(partnerName)}</li>
             <li><strong>البريد:</strong> ${escapeHtml(params.partnerEmail)}</li>
             ${orgLine}
             ${removedLine}
             ${remainingLine}
           </ul>
           <p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#d97706;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">فتح صفحة المستخدمين</a></p>
           <p style="color:#888;font-size:12px;">يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.</p>`,
        );
        text = `أزال شريك معتمد إحدى وثائق التحقّق، ولم يتبقَّ سوى وثيقة واحدة على الملف.
الشريك: ${partnerName}
البريد: ${params.partnerEmail}
${orgLineText}${removedLineText}${remainingLineText}فتح صفحة المستخدمين: ${reviewUrl}

يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.`;
      } else {
        subject = `Approved partner is down to one verification document: ${org || partnerName}`;
        const orgLine = org
          ? `<li><strong>Organization:</strong> ${escapeHtml(org)}</li>`
          : "";
        const orgLineText = org ? `Organization: ${org}\n` : "";
        const removedLine = removedFilename
          ? `<li><strong>Document removed:</strong> ${escapeHtml(removedFilename)}</li>`
          : "";
        const removedLineText = removedFilename ? `Document removed: ${removedFilename}\n` : "";
        const remainingLine = remainingFilename
          ? `<li><strong>Still on file:</strong> ${escapeHtml(remainingFilename)}</li>`
          : "";
        const remainingLineText = remainingFilename ? `Still on file: ${remainingFilename}\n` : "";
        html = htmlShell(
          "en",
          `<p>Hi ${escapeHtml(recipient.name || "")},</p>
           <p>An approved partner just removed a verification document and now has only one left on file. A nudge now could keep them from dropping to zero.</p>
           <ul>
             <li><strong>Partner:</strong> ${escapeHtml(partnerName)}</li>
             <li><strong>Email:</strong> ${escapeHtml(params.partnerEmail)}</li>
             ${orgLine}
             ${removedLine}
             ${remainingLine}
           </ul>
           <p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#d97706;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Open Users page</a></p>
           <p style="color:#888;font-size:12px;">You can turn off these alerts in your account settings.</p>`,
        );
        text = `An approved partner just removed a verification document and now has only one left on file.
Partner: ${partnerName}
Email: ${params.partnerEmail}
${orgLineText}${removedLineText}${remainingLineText}Open Users page: ${reviewUrl}

You can turn off these alerts in your account settings.`;
      }
      try {
        await sendEmailWithRetry({ to: recipient.email, subject, html, text, language });
      } catch (err) {
        logger.error(
          { err, to: recipient.email, partnerId: params.partnerId },
          "[notifications] failed to send partner-one-document admin alert",
        );
      }
    }),
  );
}

interface PartnerOneDocExpiringParams {
  partnerId: string;
  partnerName: string;
  partnerEmail: string;
  organizationName?: string | null;
  filename: string;
  // ISO 8601 string. Caller has already validated the doc has an expiry.
  expiresAt: string;
  // Whole days remaining until expiry, computed by the caller. Negative
  // values mean the doc is already past its expiry date.
  daysUntilExpiry: number;
}

function formatExpiryDate(iso: string, language: "en" | "ar"): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  // Pin to UTC so admins in any timezone see a deterministic calendar
  // date and the same alert never reads as a different day.
  try {
    return dt.toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return dt.toISOString().slice(0, 10);
  }
}

export async function notifyAdminsOfPartnerOneDocExpiring(
  params: PartnerOneDocExpiringParams,
): Promise<{ recipientCount: number }> {
  const recipients = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      preferredLanguage: usersTable.preferredLanguage,
      notificationPreferences: usersTable.notificationPreferences,
    })
    .from(usersTable)
    .where(
      and(
        inArray(usersTable.role, ["super_admin", "org_admin"]),
        eq(usersTable.isActive, true),
      ),
    )
    .then((rows) =>
      rows.filter(
        (r) => !!r.email && wantsNotification(r.notificationPreferences, "partner_one_doc_expiring"),
      ),
    );

  if (recipients.length === 0) {
    logger.info(
      { partnerId: params.partnerId },
      "No admin recipients have partner-one-doc-expiring email alerts enabled; skipping.",
    );
    return { recipientCount: 0 };
  }

  const partnerName = params.partnerName?.trim() || params.partnerEmail;
  const org = params.organizationName?.trim() ?? "";
  const reviewUrl = pendingReviewUrl();
  const filename = params.filename?.trim() || "(unnamed document)";
  const isPastExpiry = params.daysUntilExpiry < 0;
  const daysAbs = Math.abs(params.daysUntilExpiry);

  await Promise.all(
    recipients.map(async (recipient) => {
      const language = normalizeLanguage(recipient.preferredLanguage);
      const expiryLabel = formatExpiryDate(params.expiresAt, language);
      let subject: string;
      let html: string;
      let text: string;
      if (language === "ar") {
        const headline = isPastExpiry
          ? `وثيقة التحقّق الوحيدة لشريك معتمد منتهية الصلاحية: ${org || partnerName}`
          : `وثيقة التحقّق الوحيدة لشريك معتمد على وشك الانتهاء: ${org || partnerName}`;
        subject = headline;
        const statusLine = isPastExpiry
          ? `انتهت صلاحية الوثيقة قبل ${daysAbs} ${daysAbs === 1 ? "يوم" : "أيام"}.`
          : `تنتهي الصلاحية خلال ${daysAbs} ${daysAbs === 1 ? "يوم" : "أيام"}.`;
        const orgLine = org
          ? `<li><strong>المنظّمة:</strong> ${escapeHtml(org)}</li>`
          : "";
        const orgLineText = org ? `المنظّمة: ${org}\n` : "";
        html = htmlShell(
          "ar",
          `<p>مرحبًا ${escapeHtml(recipient.name || "")},</p>
           <p>لدى شريك معتمد وثيقة تحقّق واحدة فقط على الملف، وهي ${isPastExpiry ? "منتهية الصلاحية" : "على وشك انتهاء الصلاحية"}. ${escapeHtml(statusLine)}</p>
           <ul>
             <li><strong>الشريك:</strong> ${escapeHtml(partnerName)}</li>
             <li><strong>البريد:</strong> ${escapeHtml(params.partnerEmail)}</li>
             ${orgLine}
             <li><strong>الوثيقة:</strong> ${escapeHtml(filename)}</li>
             <li><strong>تاريخ الانتهاء:</strong> ${escapeHtml(expiryLabel)}</li>
           </ul>
           <p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#d97706;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">فتح صفحة المستخدمين</a></p>
           <p style="color:#888;font-size:12px;">يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.</p>`,
        );
        text = `لدى شريك معتمد وثيقة تحقّق واحدة فقط على الملف، وهي ${isPastExpiry ? "منتهية الصلاحية" : "على وشك انتهاء الصلاحية"}.
${statusLine}
الشريك: ${partnerName}
البريد: ${params.partnerEmail}
${orgLineText}الوثيقة: ${filename}
تاريخ الانتهاء: ${expiryLabel}
فتح صفحة المستخدمين: ${reviewUrl}

يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.`;
      } else {
        const headline = isPastExpiry
          ? `Approved partner's only verification document has expired: ${org || partnerName}`
          : `Approved partner's only verification document is expiring soon: ${org || partnerName}`;
        subject = headline;
        const statusLine = isPastExpiry
          ? `It expired ${daysAbs} day${daysAbs === 1 ? "" : "s"} ago.`
          : `It expires in ${daysAbs} day${daysAbs === 1 ? "" : "s"}.`;
        const orgLine = org
          ? `<li><strong>Organization:</strong> ${escapeHtml(org)}</li>`
          : "";
        const orgLineText = org ? `Organization: ${org}\n` : "";
        html = htmlShell(
          "en",
          `<p>Hi ${escapeHtml(recipient.name || "")},</p>
           <p>An approved partner has only one verification document on file and it ${isPastExpiry ? "has already expired" : "is approaching its expiry date"}. ${escapeHtml(statusLine)} A nudge for a renewal now keeps the partner verifiable.</p>
           <ul>
             <li><strong>Partner:</strong> ${escapeHtml(partnerName)}</li>
             <li><strong>Email:</strong> ${escapeHtml(params.partnerEmail)}</li>
             ${orgLine}
             <li><strong>Document:</strong> ${escapeHtml(filename)}</li>
             <li><strong>Expires:</strong> ${escapeHtml(expiryLabel)}</li>
           </ul>
           <p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#d97706;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Open Users page</a></p>
           <p style="color:#888;font-size:12px;">You can turn off these alerts in your account settings.</p>`,
        );
        text = `An approved partner has only one verification document on file and it ${isPastExpiry ? "has already expired" : "is approaching its expiry date"}.
${statusLine}
Partner: ${partnerName}
Email: ${params.partnerEmail}
${orgLineText}Document: ${filename}
Expires: ${expiryLabel}
Open Users page: ${reviewUrl}

You can turn off these alerts in your account settings.`;
      }
      try {
        await sendEmailWithRetry({ to: recipient.email, subject, html, text, language });
      } catch (err) {
        logger.error(
          { err, to: recipient.email, partnerId: params.partnerId },
          "[notifications] failed to send partner-one-doc-expiring admin alert",
        );
      }
    }),
  );
  return { recipientCount: recipients.length };
}

export interface PeerDocReviewAckParams {
  partnerId: string;
  partnerName: string;
  partnerEmail: string;
  organizationName?: string | null;
  actorId: string;
  actorName: string;
}

function partnerDocUpdatesUrl(partnerId: string): string {
  // Deep-links into the doc-updates tab for the specific partner. The
  // dashboard reads the `?tab=doc-updates&partner=<id>` query string when
  // mounting the Users page so the relevant card scrolls into view.
  const base = getAppUrl();
  const path = `/dashboard/users?tab=doc-updates&partner=${encodeURIComponent(partnerId)}`;
  return base ? `${base}${path}` : path;
}

// Deep link admins follow from the peer-doc-review-ack email to silence
// further peer-ack notifications for *only this partner* (without
// disabling the global `peer_doc_review_ack` toggle). The Settings page
// reads the `?mutePartner=<id>` query string and auto-fires the mute
// mutation once the user is authenticated, then scrolls the muted
// partners list into view.
function peerDocReviewAckMuteUrl(partnerId: string): string {
  const base = getAppUrl();
  const path = `/dashboard/settings?mutePartner=${encodeURIComponent(partnerId)}#peer-doc-review-ack-mutes`;
  return base ? `${base}${path}` : path;
}

// Returns the set of admin IDs who have muted peer-doc-review-ack
// notifications for the given partner. Used to filter both the email
// recipients and the in-process SSE subscribers so a per-partner mute
// silences both delivery channels without disabling the global
// `peer_doc_review_ack` opt-out.
export async function loadAdminsMutingPartner(
  partnerId: string,
): Promise<Set<string>> {
  const rows = await db
    .select({ adminId: peerDocReviewAckMutesTable.adminId })
    .from(peerDocReviewAckMutesTable)
    .where(eq(peerDocReviewAckMutesTable.partnerId, partnerId));
  return new Set(rows.map((r) => r.adminId));
}

// Returns the set of partner IDs the given admin has muted. Cached on
// the SSE subscriber at connection time and refreshed in-place by
// updateMutedPartnersForUserSubscribers so muting/unmuting takes effect
// immediately on already-open dashboard tabs.
export async function loadMutedPartnerIdsForAdmin(
  adminId: string,
): Promise<Set<string>> {
  const rows = await db
    .select({ partnerId: peerDocReviewAckMutesTable.partnerId })
    .from(peerDocReviewAckMutesTable)
    .where(eq(peerDocReviewAckMutesTable.adminId, adminId));
  return new Set(rows.map((r) => r.partnerId));
}

export async function notifyAdminsOfPeerDocReviewAck(
  params: PeerDocReviewAckParams,
): Promise<void> {
  // Only `super_admin` carries the `users:read` permission that gates the
  // Users → Doc Updates dashboard tab and the SSE registration-stream
  // subscription. Sending peer-doc-review-ack emails to org_admins would
  // be misleading because they can't actually open the deep-linked tab,
  // so we keep the recipient set tight.
  // Filter by:
  //   1. Active super_admins other than the actor (above).
  //   2. The global `peer_doc_review_ack` opt-out (below).
  //   3. The per-partner mute table (below) — admins who have muted this
  //      specific partner via the toast action, email link, or Settings
  //      list must not receive further peer-ack notifications for them.
  const mutedAdminIds = await loadAdminsMutingPartner(params.partnerId);
  const recipients = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      preferredLanguage: usersTable.preferredLanguage,
      notificationPreferences: usersTable.notificationPreferences,
    })
    .from(usersTable)
    .where(
      and(
        eq(usersTable.role, "super_admin"),
        eq(usersTable.isActive, true),
        ne(usersTable.id, params.actorId),
      ),
    )
    .then((rows) =>
      rows.filter(
        (r) =>
          !!r.email &&
          wantsNotification(r.notificationPreferences, "peer_doc_review_ack") &&
          !mutedAdminIds.has(r.id),
      ),
    );

  if (recipients.length === 0) {
    logger.info(
      { partnerId: params.partnerId, actorId: params.actorId },
      "No admin recipients have peer-doc-review-ack email alerts enabled; skipping.",
    );
    return;
  }

  const partnerLabel =
    params.organizationName?.trim() || params.partnerName?.trim() || params.partnerEmail;
  const reviewer = params.actorName?.trim() || "Another admin";
  const link = partnerDocUpdatesUrl(params.partnerId);
  const muteLink = peerDocReviewAckMuteUrl(params.partnerId);

  await Promise.all(
    recipients.map(async (recipient) => {
      const language = normalizeLanguage(recipient.preferredLanguage);
      let subject: string;
      let html: string;
      let text: string;
      if (language === "ar") {
        subject = `راجع زميلك تحديثات وثائق: ${partnerLabel}`;
        html = htmlShell(
          "ar",
          `<p>مرحبًا ${escapeHtml(recipient.name || "")},</p>
           <p>قام <strong>${escapeHtml(reviewer)}</strong> للتو بمراجعة آخر تحديثات الوثائق للشريك <strong>${escapeHtml(partnerLabel)}</strong>. لا حاجة لمراجعتها من جديد ما لم تظهر تحديثات إضافية.</p>
           <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">فتح تحديثات وثائق الشريك</a></p>
           <p style="color:#888;font-size:12px;">يمكنك <a href="${escapeHtml(muteLink)}" style="color:#888;">إيقاف الإشعارات لهذا الشريك فقط</a> أو إيقاف كل تنبيهات مراجعة الزملاء من إعدادات حسابك.</p>`,
        );
        text = `قام ${reviewer} للتو بمراجعة آخر تحديثات وثائق الشريك ${partnerLabel}.
لا حاجة لمراجعتها من جديد ما لم تظهر تحديثات إضافية.

فتح تحديثات وثائق الشريك: ${link}

إيقاف الإشعارات لهذا الشريك فقط: ${muteLink}
أو إيقاف كل تنبيهات مراجعة الزملاء من إعدادات حسابك.`;
      } else {
        subject = `Teammate reviewed document updates for ${partnerLabel}`;
        html = htmlShell(
          "en",
          `<p>Hi ${escapeHtml(recipient.name || "")},</p>
           <p><strong>${escapeHtml(reviewer)}</strong> just reviewed the latest document updates for <strong>${escapeHtml(partnerLabel)}</strong>. You don't need to re-review unless new changes come in.</p>
           <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Open partner doc updates</a></p>
           <p style="color:#888;font-size:12px;"><a href="${escapeHtml(muteLink)}" style="color:#888;">Stop notifying me about this partner</a>, or turn off all teammate-review alerts in your account settings.</p>`,
        );
        text = `${reviewer} just reviewed the latest document updates for ${partnerLabel}.
You don't need to re-review unless new changes come in.

Open partner doc updates: ${link}

Stop notifying me about this partner: ${muteLink}
Or turn off all teammate-review alerts in your account settings.`;
      }
      try {
        await sendEmailWithRetry({ to: recipient.email, subject, html, text, language });
      } catch (err) {
        logger.error(
          { err, to: recipient.email, partnerId: params.partnerId },
          "[notifications] failed to send peer-doc-review-ack alert",
        );
      }
    }),
  );
}

interface DeliveryFailureAlertParams {
  targetUserId: string;
  kind: EmailDeliveryKind;
  recipientEmail: string;
  attempts: number;
  lastError: string;
  lastErrorStatus?: number | null;
}

function describeKind(kind: EmailDeliveryKind, language: NotificationLanguage): string {
  if (language === "ar") {
    if (kind === "registration_approved") return "بريد الموافقة على الشريك";
    if (kind === "registration_rejected") return "بريد رفض الشريك";
    return kind;
  }
  if (kind === "registration_approved") return "Partner approval email";
  if (kind === "registration_rejected") return "Partner rejection email";
  return kind;
}

export interface CaseEscalationParams {
  caseRowId: string;
  caseId: string;
  fullName: string;
  governorate: string;
  area: string;
  previousStatus: string | null;
  newStatus: string;
  previousPriorityLevel?: string | null;
  newPriorityLevel?: string | null;
  triggeredByName?: string | null;
}

export async function notifyAdminsOfCaseEscalation(
  params: CaseEscalationParams,
): Promise<void> {
  const recipients = await db
    .select({
      email: usersTable.email,
      name: usersTable.name,
      preferredLanguage: usersTable.preferredLanguage,
      notificationPreferences: usersTable.notificationPreferences,
    })
    .from(usersTable)
    .where(
      and(
        inArray(usersTable.role, ["super_admin", "org_admin"]),
        eq(usersTable.isActive, true),
      ),
    )
    .then((rows) =>
      rows.filter((r) => !!r.email && wantsNotification(r.notificationPreferences, "case_escalation")),
    );

  if (recipients.length === 0) {
    logger.info(
      { caseId: params.caseId },
      "No admin recipients have case-escalation email alerts enabled; skipping.",
    );
    return;
  }

  const url = caseDetailUrl(params.caseRowId);
  const fullName = params.fullName.trim();
  const location = `${params.area.trim()}, ${params.governorate.trim()}`;
  const triggeredBy = params.triggeredByName?.trim() ?? "";
  const fromStatus = params.previousStatus?.trim() ?? "";
  const toStatus = params.newStatus.trim();
  const fromPriority = params.previousPriorityLevel?.trim() ?? "";
  const toPriority = params.newPriorityLevel?.trim() ?? "";

  await Promise.all(
    recipients.map(async (recipient) => {
      const language = normalizeLanguage(recipient.preferredLanguage);
      let subject: string;
      let html: string;
      let text: string;
      if (language === "ar") {
        subject = `تصعيد حالة: ${params.caseId} — ${fullName}`;
        const statusLine = fromStatus
          ? `<li><strong>الحالة:</strong> ${escapeHtml(fromStatus)} → ${escapeHtml(toStatus)}</li>`
          : `<li><strong>الحالة:</strong> ${escapeHtml(toStatus)}</li>`;
        const priorityLine = toPriority
          ? fromPriority
            ? `<li><strong>الأولويّة:</strong> ${escapeHtml(fromPriority)} → ${escapeHtml(toPriority)}</li>`
            : `<li><strong>الأولويّة:</strong> ${escapeHtml(toPriority)}</li>`
          : "";
        const actorLine = triggeredBy
          ? `<li><strong>صعّدها:</strong> ${escapeHtml(triggeredBy)}</li>`
          : "";
        html = htmlShell(
          "ar",
          `<p>مرحبًا ${escapeHtml(recipient.name || "")},</p>
           <p>تمّ تصعيد حالة وتحتاج إلى انتباه إداريّ:</p>
           <ul>
             <li><strong>رقم الحالة:</strong> ${escapeHtml(params.caseId)}</li>
             <li><strong>المستفيد:</strong> ${escapeHtml(fullName)}</li>
             <li><strong>الموقع:</strong> ${escapeHtml(location)}</li>
             ${statusLine}
             ${priorityLine}
             ${actorLine}
           </ul>
           <p><a href="${escapeHtml(url)}" style="display:inline-block;background:#dc2626;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">فتح الحالة</a></p>
           <p style="color:#888;font-size:12px;">يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.</p>`,
        );
        text = `تمّ تصعيد حالة وتحتاج إلى انتباه إداريّ.
رقم الحالة: ${params.caseId}
المستفيد: ${fullName}
الموقع: ${location}
الحالة: ${fromStatus ? `${fromStatus} → ${toStatus}` : toStatus}
${toPriority ? `الأولويّة: ${fromPriority ? `${fromPriority} → ${toPriority}` : toPriority}\n` : ""}${triggeredBy ? `صعّدها: ${triggeredBy}\n` : ""}
فتح الحالة: ${url}

يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.`;
      } else {
        subject = `Case escalated: ${params.caseId} — ${fullName}`;
        const statusLine = fromStatus
          ? `<li><strong>Status:</strong> ${escapeHtml(fromStatus)} → ${escapeHtml(toStatus)}</li>`
          : `<li><strong>Status:</strong> ${escapeHtml(toStatus)}</li>`;
        const priorityLine = toPriority
          ? fromPriority
            ? `<li><strong>Priority:</strong> ${escapeHtml(fromPriority)} → ${escapeHtml(toPriority)}</li>`
            : `<li><strong>Priority:</strong> ${escapeHtml(toPriority)}</li>`
          : "";
        const actorLine = triggeredBy
          ? `<li><strong>Escalated by:</strong> ${escapeHtml(triggeredBy)}</li>`
          : "";
        html = htmlShell(
          "en",
          `<p>Hi ${escapeHtml(recipient.name || "")},</p>
           <p>A case has been escalated and needs admin attention:</p>
           <ul>
             <li><strong>Case ID:</strong> ${escapeHtml(params.caseId)}</li>
             <li><strong>Beneficiary:</strong> ${escapeHtml(fullName)}</li>
             <li><strong>Location:</strong> ${escapeHtml(location)}</li>
             ${statusLine}
             ${priorityLine}
             ${actorLine}
           </ul>
           <p><a href="${escapeHtml(url)}" style="display:inline-block;background:#dc2626;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Open case</a></p>
           <p style="color:#888;font-size:12px;">You can turn off these alerts in your account settings.</p>`,
        );
        text = `A case has been escalated and needs admin attention.
Case ID: ${params.caseId}
Beneficiary: ${fullName}
Location: ${location}
Status: ${fromStatus ? `${fromStatus} → ${toStatus}` : toStatus}
${toPriority ? `Priority: ${fromPriority ? `${fromPriority} → ${toPriority}` : toPriority}\n` : ""}${triggeredBy ? `Escalated by: ${triggeredBy}\n` : ""}
Open case: ${url}

You can turn off these alerts in your account settings.`;
      }
      try {
        await sendEmailWithRetry({ to: recipient.email, subject, html, text, language });
      } catch (err) {
        logger.error(
          { err, to: recipient.email, caseId: params.caseId },
          "[notifications] failed to send case-escalation admin alert",
        );
      }
    }),
  );
}

export async function notifyAdminsOfDeliveryFailure(
  params: DeliveryFailureAlertParams,
): Promise<void> {
  const recipients = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      preferredLanguage: usersTable.preferredLanguage,
      notificationPreferences: usersTable.notificationPreferences,
    })
    .from(usersTable)
    .where(
      and(
        inArray(usersTable.role, ["super_admin", "org_admin"]),
        eq(usersTable.isActive, true),
      ),
    )
    .then((rows) =>
      rows.filter((r) => !!r.email && wantsNotification(r.notificationPreferences, "delivery_failure")),
    );

  if (recipients.length === 0) {
    logger.info(
      { targetUserId: params.targetUserId, kind: params.kind },
      "No admin recipients have delivery-failure email alerts enabled; skipping.",
    );
    return;
  }

  const [target] = await db
    .select({
      name: usersTable.name,
      organizationName: usersTable.organizationName,
    })
    .from(usersTable)
    .where(eq(usersTable.id, params.targetUserId))
    .limit(1);

  const partnerLabel =
    target?.organizationName?.trim() || target?.name?.trim() || params.recipientEmail;
  const issuesUrl = deliveryIssuesUrl();
  const errSnippet = params.lastError.slice(0, 300);
  const httpInfo = params.lastErrorStatus ? `HTTP ${params.lastErrorStatus}` : "";

  const deliveredTo: Array<{
    adminUserId: string;
    adminEmail: string;
    adminName: string | null;
    language: NotificationLanguage;
  }> = [];

  await Promise.all(
    recipients.map(async (recipient) => {
      const language = normalizeLanguage(recipient.preferredLanguage);
      const kindLabel = describeKind(params.kind, language);
      let subject: string;
      let html: string;
      let text: string;
      if (language === "ar") {
        subject = `تعذّر تسليم إشعار شريك: ${partnerLabel}`;
        html = htmlShell(
          "ar",
          `<p>مرحبًا ${escapeHtml(recipient.name || "")},</p>
           <p>فشل إرسال إشعار إلى شريك بعد عدّة محاولات. قد ترغب بالاتصال أو إرسال رسالة نصية للشريك مباشرةً.</p>
           <ul>
             <li><strong>الشريك:</strong> ${escapeHtml(partnerLabel)}</li>
             <li><strong>المستلم:</strong> ${escapeHtml(params.recipientEmail)}</li>
             <li><strong>نوع الإشعار:</strong> ${escapeHtml(kindLabel)}</li>
             <li><strong>عدد المحاولات:</strong> ${params.attempts}</li>
             ${httpInfo ? `<li><strong>الحالة:</strong> ${escapeHtml(httpInfo)}</li>` : ""}
             ${errSnippet ? `<li><strong>الخطأ:</strong> ${escapeHtml(errSnippet)}</li>` : ""}
           </ul>
           <p><a href="${escapeHtml(issuesUrl)}" style="display:inline-block;background:#dc2626;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">عرض مشاكل التسليم</a></p>
           <p style="color:#888;font-size:12px;">يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.</p>`,
        );
        text = `فشل إرسال إشعار إلى شريك بعد عدّة محاولات.
الشريك: ${partnerLabel}
المستلم: ${params.recipientEmail}
نوع الإشعار: ${kindLabel}
عدد المحاولات: ${params.attempts}
${httpInfo ? `الحالة: ${httpInfo}\n` : ""}${errSnippet ? `الخطأ: ${errSnippet}\n` : ""}
عرض مشاكل التسليم: ${issuesUrl}

يمكنك إيقاف هذه التنبيهات من إعدادات حسابك.`;
      } else {
        subject = `Partner notification failed: ${partnerLabel}`;
        html = htmlShell(
          "en",
          `<p>Hi ${escapeHtml(recipient.name || "")},</p>
           <p>A partner notification email failed to send after several retries. You may want to call or text the partner directly.</p>
           <ul>
             <li><strong>Partner:</strong> ${escapeHtml(partnerLabel)}</li>
             <li><strong>Recipient:</strong> ${escapeHtml(params.recipientEmail)}</li>
             <li><strong>Notification:</strong> ${escapeHtml(kindLabel)}</li>
             <li><strong>Attempts:</strong> ${params.attempts}</li>
             ${httpInfo ? `<li><strong>Status:</strong> ${escapeHtml(httpInfo)}</li>` : ""}
             ${errSnippet ? `<li><strong>Error:</strong> ${escapeHtml(errSnippet)}</li>` : ""}
           </ul>
           <p><a href="${escapeHtml(issuesUrl)}" style="display:inline-block;background:#dc2626;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">View delivery issues</a></p>
           <p style="color:#888;font-size:12px;">You can turn off these alerts in your account settings.</p>`,
        );
        text = `A partner notification email failed to send after several retries.
Partner: ${partnerLabel}
Recipient: ${params.recipientEmail}
Notification: ${kindLabel}
Attempts: ${params.attempts}
${httpInfo ? `Status: ${httpInfo}\n` : ""}${errSnippet ? `Error: ${errSnippet}\n` : ""}
View delivery issues: ${issuesUrl}

You can turn off these alerts in your account settings.`;
      }
      try {
        const result = await sendEmailWithRetry({
          to: recipient.email,
          subject,
          html,
          text,
          language,
        });
        if (!result.skipped) {
          deliveredTo.push({
            adminUserId: recipient.id,
            adminEmail: recipient.email,
            adminName: recipient.name ?? null,
            language,
          });
        }
      } catch (err) {
        logger.error(
          { err, to: recipient.email },
          "[notifications] failed to send delivery-failure admin alert",
        );
      }
    }),
  );

  if (deliveredTo.length === 0) {
    return;
  }

  try {
    const alertedAt = new Date();
    // Find the latest delivery row for this (target, kind) so we can attach
    // the recipient list to *that* specific failure event, not to every
    // historical row for the partner.
    const [latest] = await db
      .select({ id: emailDeliveriesTable.id })
      .from(emailDeliveriesTable)
      .where(
        and(
          eq(emailDeliveriesTable.targetUserId, params.targetUserId),
          eq(emailDeliveriesTable.kind, params.kind),
        ),
      )
      .orderBy(desc(emailDeliveriesTable.lastAttemptAt))
      .limit(1);
    if (!latest) {
      logger.warn(
        { targetUserId: params.targetUserId, kind: params.kind },
        "No delivery row found to attach admin alert recipients to",
      );
      return;
    }
    await db.insert(emailDeliveryAlertRecipientsTable).values(
      deliveredTo.map((r) => ({
        id: crypto.randomUUID(),
        deliveryId: latest.id,
        adminUserId: r.adminUserId,
        adminEmail: r.adminEmail,
        adminName: r.adminName,
        language: r.language,
        alertedAt,
      })),
    );
    await db
      .update(emailDeliveriesTable)
      .set({ adminAlertedAt: alertedAt, updatedAt: alertedAt })
      .where(eq(emailDeliveriesTable.id, latest.id));
  } catch (err) {
    logger.error(
      { err, targetUserId: params.targetUserId, kind: params.kind },
      "Failed to record admin alert recipients / adminAlertedAt timestamp",
    );
  }
}

// ---------------------------------------------------------------------------
// Audit-trail alerts
// ---------------------------------------------------------------------------

export interface AuditAlertParams {
  action: HighRiskAuditAction | string;
  description: string;
  actorId: string | null;
  actorName: string | null;
  targetUserId?: string | null;
  targetUserEmail?: string | null;
  targetUserName?: string | null;
  occurredAt: Date;
  ipAddress?: string | null;
  details?: Record<string, unknown>;
}

function describeAuditAction(
  action: string,
  language: NotificationLanguage,
): string {
  if (language === "ar") {
    switch (action) {
      case "user_role_changed":
        return "تغيير صلاحية مستخدم";
      case "user_deactivated":
        return "تعطيل حساب مستخدم";
      case "user_reactivated":
        return "إعادة تفعيل حساب";
      case "password_reset":
        return "إعادة تعيين كلمة المرور";
      case "user_created":
        return "إنشاء حساب جديد";
      case "account_locked":
        return "قفل حساب بسبب محاولات فاشلة متكرّرة";
      case "user_self_email_changed":
        return "تغيير عنوان بريد تسجيل الدخول";
      case "email_change_requested":
        return "طلب تغيير بريد تسجيل الدخول (بانتظار التأكيد)";
      case "email_change_confirmed":
        return "تأكيد تغيير بريد تسجيل الدخول";
      case "email_change_revoked":
        return "إلغاء طلب تغيير البريد من العنوان السابق";
      case "email_change_cancelled":
        return "إلغاء طلب تغيير البريد بواسطة المالك";
      case "email_change_expired":
        return "انتهاء صلاحية طلب تغيير البريد دون تأكيد";
      case "registration_approved":
        return "اعتماد طلب شريك";
      case "registration_rejected":
        return "رفض طلب شريك";
      case "responder_self_deactivated":
        return "إخفاء الشريك لقائمته من الدليل";
      default:
        return action;
    }
  }
  switch (action) {
    case "user_role_changed":
      return "User role changed";
    case "user_deactivated":
      return "Account deactivated";
    case "user_reactivated":
      return "Account reactivated";
    case "password_reset":
      return "Password reset by admin";
    case "user_created":
      return "User account created";
    case "account_locked":
      return "Account locked after repeated failed logins";
    case "user_self_email_changed":
      return "Login email changed";
    case "email_change_requested":
      return "Login email change requested (pending verification)";
    case "email_change_confirmed":
      return "Login email change verified";
    case "email_change_revoked":
      return "Email change revoked from old address";
    case "email_change_cancelled":
      return "Email change cancelled by account owner";
    case "email_change_expired":
      return "Email change expired without verification";
    case "registration_approved":
      return "Partner registration approved";
    case "registration_rejected":
      return "Partner registration rejected";
    case "responder_self_deactivated":
      return "Partner took their listing offline";
    default:
      return action;
  }
}

function formatDetailsList(
  details: Record<string, unknown> | undefined,
  language: NotificationLanguage,
): { html: string; text: string } {
  if (!details) return { html: "", text: "" };
  const entries = Object.entries(details).filter(([, v]) => v !== undefined && v !== null);
  if (entries.length === 0) return { html: "", text: "" };
  const lines = entries.map(([k, v]) => {
    let display: string;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      display = String(v);
    } else {
      try {
        display = JSON.stringify(v);
      } catch {
        display = String(v);
      }
    }
    return { key: k, value: display.slice(0, 300) };
  });
  const label = language === "ar" ? "تفاصيل" : "Details";
  const html =
    `<p style="margin:12px 0 4px 0;"><strong>${label}:</strong></p>` +
    `<ul style="margin:0 0 12px 18px;padding:0;">` +
    lines
      .map(
        (l) =>
          `<li><strong>${escapeHtml(l.key)}:</strong> ${escapeHtml(l.value)}</li>`,
      )
      .join("") +
    `</ul>`;
  const text =
    `${label}:\n` + lines.map((l) => `- ${l.key}: ${l.value}`).join("\n") + "\n";
  return { html, text };
}

export async function notifyAdminsOfAuditAlert(
  params: AuditAlertParams,
): Promise<void> {
  if (!isHighRiskAuditAction(params.action)) {
    // Only emit alerts for the curated set of high-risk actions.
    return;
  }
  const action = params.action;
  const recipients = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      preferredLanguage: usersTable.preferredLanguage,
      notificationPreferences: usersTable.notificationPreferences,
    })
    .from(usersTable)
    .where(
      and(
        inArray(usersTable.role, ["super_admin", "org_admin"]),
        eq(usersTable.isActive, true),
      ),
    )
    .then((rows) =>
      rows.filter(
        (r) =>
          !!r.email &&
          // Don't notify admins about their own action — they already know.
          r.id !== params.actorId &&
          wantsAuditEventNotification(r.notificationPreferences, action),
      ),
    );

  if (recipients.length === 0) {
    logger.info(
      { action, actorId: params.actorId ?? null },
      "No admin recipients are subscribed to this audit-alert event; skipping.",
    );
    return;
  }

  const url = auditLogUrl();
  const occurred = params.occurredAt.toISOString();
  const actorLabel = params.actorName?.trim() || (params.actorId ? "(unknown)" : "system");
  const targetLabel =
    params.targetUserName?.trim() ||
    params.targetUserEmail?.trim() ||
    params.targetUserId ||
    "";

  await Promise.all(
    recipients.map(async (recipient) => {
      const language = normalizeLanguage(recipient.preferredLanguage);
      const actionLabel = describeAuditAction(params.action, language);
      const details = formatDetailsList(params.details, language);
      let subject: string;
      let html: string;
      let text: string;

      if (language === "ar") {
        subject = `تنبيه تدقيق: ${actionLabel}`;
        const targetLine = targetLabel
          ? `<li><strong>الحساب المعنيّ:</strong> ${escapeHtml(targetLabel)}</li>`
          : "";
        const ipLine = params.ipAddress
          ? `<li><strong>العنوان IP:</strong> ${escapeHtml(params.ipAddress)}</li>`
          : "";
        html = htmlShell(
          "ar",
          `<p>مرحبًا ${escapeHtml(recipient.name || "")},</p>
           <p>سُجّل حدث تدقيق حسّاس في رحمة كير. يرجى المراجعة إذا لم يكن متوقّعًا.</p>
           <ul>
             <li><strong>الحدث:</strong> ${escapeHtml(actionLabel)}</li>
             <li><strong>الوصف:</strong> ${escapeHtml(params.description)}</li>
             <li><strong>المنفِّذ:</strong> ${escapeHtml(actorLabel)}</li>
             ${targetLine}
             <li><strong>التوقيت:</strong> ${escapeHtml(occurred)}</li>
             ${ipLine}
           </ul>
           ${details.html}
           <p><a href="${escapeHtml(url)}" style="display:inline-block;background:#dc2626;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">فتح سجل التدقيق</a></p>
           <p style="color:#888;font-size:12px;">يمكنك إيقاف تنبيهات التدقيق من إعدادات حسابك.</p>`,
        );
        text = `سُجّل حدث تدقيق حسّاس في رحمة كير.
الحدث: ${actionLabel}
الوصف: ${params.description}
المنفِّذ: ${actorLabel}
${targetLabel ? `الحساب المعنيّ: ${targetLabel}\n` : ""}التوقيت: ${occurred}
${params.ipAddress ? `العنوان IP: ${params.ipAddress}\n` : ""}${details.text}
فتح سجل التدقيق: ${url}

يمكنك إيقاف تنبيهات التدقيق من إعدادات حسابك.`;
      } else {
        subject = `Audit alert: ${actionLabel}`;
        const targetLine = targetLabel
          ? `<li><strong>Account affected:</strong> ${escapeHtml(targetLabel)}</li>`
          : "";
        const ipLine = params.ipAddress
          ? `<li><strong>IP address:</strong> ${escapeHtml(params.ipAddress)}</li>`
          : "";
        html = htmlShell(
          "en",
          `<p>Hi ${escapeHtml(recipient.name || "")},</p>
           <p>A sensitive audit event was recorded in Rahma Care. Please review if this was unexpected.</p>
           <ul>
             <li><strong>Event:</strong> ${escapeHtml(actionLabel)}</li>
             <li><strong>Description:</strong> ${escapeHtml(params.description)}</li>
             <li><strong>Performed by:</strong> ${escapeHtml(actorLabel)}</li>
             ${targetLine}
             <li><strong>When:</strong> ${escapeHtml(occurred)}</li>
             ${ipLine}
           </ul>
           ${details.html}
           <p><a href="${escapeHtml(url)}" style="display:inline-block;background:#dc2626;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Open audit log</a></p>
           <p style="color:#888;font-size:12px;">You can turn off audit alerts in your account settings.</p>`,
        );
        text = `A sensitive audit event was recorded in Rahma Care.
Event: ${actionLabel}
Description: ${params.description}
Performed by: ${actorLabel}
${targetLabel ? `Account affected: ${targetLabel}\n` : ""}When: ${occurred}
${params.ipAddress ? `IP address: ${params.ipAddress}\n` : ""}${details.text}
Open audit log: ${url}

You can turn off audit alerts in your account settings.`;
      }

      try {
        const sendResult = await sendEmailWithRetry({
          to: recipient.email,
          subject,
          html,
          text,
          language,
        });
        // Record the dispatched alert so admins can later see, on the
        // settings page, the most recent audit-alert emails they received
        // (subject, event type, timestamp). Skip if the API key wasn't
        // configured and no real email was sent.
        if (!sendResult.skipped) {
          try {
            await db.insert(auditAlertDeliveriesTable).values({
              id: crypto.randomUUID(),
              recipientUserId: recipient.id,
              recipientEmail: recipient.email,
              action,
              subject,
              language,
            });
          } catch (recordErr) {
            logger.error(
              { err: recordErr, to: recipient.email, action },
              "[notifications] failed to record audit-alert delivery for recent-alerts feed",
            );
          }
        }
      } catch (err) {
        logger.error(
          { err, to: recipient.email, action },
          "[notifications] failed to send audit-alert email",
        );
      }
    }),
  );
}

// ---------------------------------------------------------------------------
// Stale-schema deploy alert
//
// Dispatched when the api-server refuses to start because the bundled
// migration journal does not match the database ledger — i.e. the deploy
// booted against a stale schema (someone skipped `pnpm --filter
// @workspace/db migrate`, devDependencies were pruned, the ledger was
// hand-edited, etc.). This is an operational alert (not a per-event audit
// alert), so it bypasses the per-event `audit_alert:*` filtering and uses
// its own opt-out preference key (`stale_schema_alert`, default on).
//
// Unlike the audit-alert path, this runs at process startup BEFORE
// `app.listen`, so the caller is responsible for awaiting and giving the
// dispatch enough time to finish before exiting (see
// `artifacts/api-server/src/index.ts`).
// ---------------------------------------------------------------------------

export interface StaleSchemaAlertParams {
  artifact: string;
  reason: "ledger_mismatch" | "hash_mismatch" | "migration_apply_failed";
  expectedMigrationCount: number | null;
  appliedMigrationCount: number | null;
  errorMessage: string;
  occurredAt: Date;
}

const STALE_SCHEMA_RUNBOOK_URL =
  "https://github.com/rahma-care/rahma-care/blob/main/artifacts/api-server/RUNBOOKS/stale-schema-deploy.md";

function describeStaleSchemaReason(
  reason: StaleSchemaAlertParams["reason"],
  language: NotificationLanguage,
): string {
  if (language === "ar") {
    switch (reason) {
      case "ledger_mismatch":
        return "عدد عمليات الترحيل المطبَّقة لا يطابق ما يحمله الإصدار";
      case "hash_mismatch":
        return "تجزئة (hash) إحدى عمليات الترحيل لا تطابق ملف الـSQL المضمَّن";
      case "migration_apply_failed":
        return "فشل تطبيق إحدى عمليات الترحيل المعلّقة";
    }
  }
  switch (reason) {
    case "ledger_mismatch":
      return "Applied migration count does not match the bundled journal";
    case "hash_mismatch":
      return "A migration's hash does not match the bundled SQL file";
    case "migration_apply_failed":
      return "A pending migration failed to apply";
  }
}

export async function notifyAdminsOfStaleSchemaDeploy(
  params: StaleSchemaAlertParams,
): Promise<void> {
  const recipients = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      preferredLanguage: usersTable.preferredLanguage,
      notificationPreferences: usersTable.notificationPreferences,
    })
    .from(usersTable)
    .where(
      and(
        inArray(usersTable.role, ["super_admin", "org_admin"]),
        eq(usersTable.isActive, true),
      ),
    )
    .then((rows) =>
      rows.filter(
        (r) => !!r.email && wantsNotification(r.notificationPreferences, "stale_schema_alert"),
      ),
    );

  if (recipients.length === 0) {
    logger.warn(
      { artifact: params.artifact, reason: params.reason },
      "[notifications] stale-schema deploy alert has no recipients (no opted-in admins)",
    );
    return;
  }

  const occurred = params.occurredAt.toISOString();
  const expected = params.expectedMigrationCount;
  const applied = params.appliedMigrationCount;
  // Truncate the raw error so a multi-line stack doesn't blow up the email.
  const errorSummary = params.errorMessage.split("\n")[0]?.slice(0, 500) ?? "";

  await Promise.all(
    recipients.map(async (recipient) => {
      const language = normalizeLanguage(recipient.preferredLanguage);
      const reasonLabel = describeStaleSchemaReason(params.reason, language);
      let subject: string;
      let html: string;
      let text: string;

      if (language === "ar") {
        subject = `تنبيه نشر: مخطّط قاعدة البيانات غير محدّث (${params.artifact})`;
        const expectedLine =
          expected !== null
            ? `<li><strong>عدد الترحيلات المتوقَّع:</strong> ${expected}</li>`
            : "";
        const appliedLine =
          applied !== null
            ? `<li><strong>عدد الترحيلات المطبَّقة:</strong> ${applied}</li>`
            : "";
        html = htmlShell(
          "ar",
          `<p>مرحبًا ${escapeHtml(recipient.name || "")},</p>
           <p>رفض الخادم بدء التشغيل في عملية النشر لأن مخطّط قاعدة البيانات لا يطابق نسخة الكود المنشورة. لن يُقدِّم النظام أي طلبات إلى أن تتم المعالجة.</p>
           <ul>
             <li><strong>المكوِّن:</strong> ${escapeHtml(params.artifact)}</li>
             <li><strong>السبب:</strong> ${escapeHtml(reasonLabel)}</li>
             ${expectedLine}
             ${appliedLine}
             <li><strong>التوقيت:</strong> ${escapeHtml(occurred)}</li>
             <li><strong>تفاصيل الخطأ:</strong> ${escapeHtml(errorSummary)}</li>
           </ul>
           <p><a href="${escapeHtml(STALE_SCHEMA_RUNBOOK_URL)}" style="display:inline-block;background:#dc2626;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">فتح دليل المعالجة</a></p>
           <p style="color:#888;font-size:12px;">يمكنك إيقاف هذا التنبيه من إعدادات حسابك (تنبيه مخطّط قاعدة البيانات غير المحدّث).</p>`,
        );
        text = `رفض الخادم بدء التشغيل في عملية النشر لأن مخطّط قاعدة البيانات غير محدّث.
المكوِّن: ${params.artifact}
السبب: ${reasonLabel}
${expected !== null ? `عدد الترحيلات المتوقَّع: ${expected}\n` : ""}${
          applied !== null ? `عدد الترحيلات المطبَّقة: ${applied}\n` : ""
        }التوقيت: ${occurred}
تفاصيل الخطأ: ${errorSummary}

دليل المعالجة: ${STALE_SCHEMA_RUNBOOK_URL}

يمكنك إيقاف هذا التنبيه من إعدادات حسابك.`;
      } else {
        subject = `Deploy alert: stale database schema on ${params.artifact}`;
        const expectedLine =
          expected !== null
            ? `<li><strong>Expected migrations:</strong> ${expected}</li>`
            : "";
        const appliedLine =
          applied !== null
            ? `<li><strong>Applied migrations:</strong> ${applied}</li>`
            : "";
        html = htmlShell(
          "en",
          `<p>Hi ${escapeHtml(recipient.name || "")},</p>
           <p>The api-server refused to start during a deploy because the database schema does not match the bundled code. No requests will be served until this is resolved.</p>
           <ul>
             <li><strong>Artifact:</strong> ${escapeHtml(params.artifact)}</li>
             <li><strong>Reason:</strong> ${escapeHtml(reasonLabel)}</li>
             ${expectedLine}
             ${appliedLine}
             <li><strong>When:</strong> ${escapeHtml(occurred)}</li>
             <li><strong>Error:</strong> ${escapeHtml(errorSummary)}</li>
           </ul>
           <p><a href="${escapeHtml(STALE_SCHEMA_RUNBOOK_URL)}" style="display:inline-block;background:#dc2626;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Open recovery runbook</a></p>
           <p style="color:#888;font-size:12px;">You can turn off this alert in your account settings (stale-schema deploy alert).</p>`,
        );
        text = `The api-server refused to start during a deploy because the database schema is stale.
Artifact: ${params.artifact}
Reason: ${reasonLabel}
${expected !== null ? `Expected migrations: ${expected}\n` : ""}${
          applied !== null ? `Applied migrations: ${applied}\n` : ""
        }When: ${occurred}
Error: ${errorSummary}

Recovery runbook: ${STALE_SCHEMA_RUNBOOK_URL}

You can turn off this alert in your account settings.`;
      }

      try {
        await sendEmailWithRetry({ to: recipient.email, subject, html, text, language });
      } catch (err) {
        logger.error(
          { err, to: recipient.email, artifact: params.artifact, reason: params.reason },
          "[notifications] failed to send stale-schema deploy alert email",
        );
      }
    }),
  );
}

export interface RecentAuditAlertRow {
  id: string;
  action: string;
  subject: string;
  language: string;
  sentAt: Date;
}

// Returns the most recent audit-alert emails delivered to a specific admin
// over the past `days` window, newest first. Used by the settings page to let
// admins confirm their alert preferences are actually firing.
export async function listRecentAuditAlertsForAdmin(params: {
  recipientUserId: string;
  days: number;
  limit: number;
}): Promise<RecentAuditAlertRow[]> {
  const since = new Date(Date.now() - params.days * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({
      id: auditAlertDeliveriesTable.id,
      action: auditAlertDeliveriesTable.action,
      subject: auditAlertDeliveriesTable.subject,
      language: auditAlertDeliveriesTable.language,
      sentAt: auditAlertDeliveriesTable.sentAt,
    })
    .from(auditAlertDeliveriesTable)
    .where(
      and(
        eq(auditAlertDeliveriesTable.recipientUserId, params.recipientUserId),
        gte(auditAlertDeliveriesTable.sentAt, since),
      ),
    )
    .orderBy(desc(auditAlertDeliveriesTable.sentAt))
    .limit(params.limit);
  return rows;
}

export interface AuditAlertsPage {
  alerts: RecentAuditAlertRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// Returns a paginated, filterable history of all audit-alert emails delivered
// to a specific admin. Supports filtering by event action and date range.
// Used by the dedicated /dashboard/audit-alerts history page.
export async function listAuditAlertsForAdmin(params: {
  recipientUserId: string;
  page: number;
  pageSize: number;
  action?: string | null;
  dateFrom?: Date | null;
  dateTo?: Date | null;
}): Promise<AuditAlertsPage> {
  const page = Math.max(1, params.page);
  const pageSize = Math.min(100, Math.max(1, params.pageSize));
  const offset = (page - 1) * pageSize;

  const conditions: (SQL | undefined)[] = [
    eq(auditAlertDeliveriesTable.recipientUserId, params.recipientUserId),
  ];
  if (params.action) {
    conditions.push(eq(auditAlertDeliveriesTable.action, params.action));
  }
  if (params.dateFrom) {
    conditions.push(gte(auditAlertDeliveriesTable.sentAt, params.dateFrom));
  }
  if (params.dateTo) {
    conditions.push(lte(auditAlertDeliveriesTable.sentAt, params.dateTo));
  }
  const where = and(...conditions);

  const [countResult, rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(auditAlertDeliveriesTable)
      .where(where),
    db
      .select({
        id: auditAlertDeliveriesTable.id,
        action: auditAlertDeliveriesTable.action,
        subject: auditAlertDeliveriesTable.subject,
        language: auditAlertDeliveriesTable.language,
        sentAt: auditAlertDeliveriesTable.sentAt,
      })
      .from(auditAlertDeliveriesTable)
      .where(where)
      .orderBy(desc(auditAlertDeliveriesTable.sentAt))
      .limit(pageSize)
      .offset(offset),
  ]);

  const total = countResult[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return { alerts: rows, total, page, pageSize, totalPages };
}
