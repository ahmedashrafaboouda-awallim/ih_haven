import React from "react";
import { Link } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  useGetMe,
  useGetMyNotificationPreferences,
  useUpdateMyNotificationPreferences,
  getGetMyNotificationPreferencesQueryKey,
  useGetAdminSettings,
  useUpdateAdminSettings,
  useRunEmailHistoryCleanup,
  useGetEmailHistoryCleanupStatus,
  useGetAbandonedUploadCleanupStatus,
  useRunAbandonedUploadCleanup,
  getGetAbandonedUploadCleanupStatusQueryKey,
  getGetAdminSettingsQueryKey,
  getGetEmailHistoryCleanupStatusQueryKey,
  useGetPartnerDocReviewAckCleanupLastRun,
  useRunPartnerDocReviewAckCleanup,
  getGetPartnerDocReviewAckCleanupLastRunQueryKey,
  useGetPartnerDocReviewAckCleanupRecentRuns,
  getGetPartnerDocReviewAckCleanupRecentRunsQueryKey,
  useGetMyRecentAuditAlerts,
  useListMyPeerDocReviewAckMutes,
  useMutePartnerForPeerDocReviewAck,
  useUnmutePartnerForPeerDocReviewAck,
  getListMyPeerDocReviewAckMutesQueryKey,
  type AdminNotificationType,
  type PeerDocReviewAckMutedPartner,
  type PeerDocReviewAckMutesResponse,
  type EmailHistoryCleanupRun,
  type HighRiskAuditAction,
  type HighRiskAuditEvent,
  type NotificationPreferencesResponse,
  type AbandonedUploadCleanupRun,
  type AbandonedUploadCleanupEmptyViewSummaryEntry,
  type AbandonedUploadCleanupEmptyViewWindowBucketEntry,
  type AbandonedUploadCleanupEmptyViewWindowBucketEntryBucket,
  type PartnerDocReviewAckCleanupRun,
  type RecentAuditAlert,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { buildEmptyCopy } from "./cleanupCopy";

type Copy = { title: string; description: string };

const COPY_EN: Partial<Record<AdminNotificationType, Copy>> = {
  partner_registration: {
    title: "New partner registrations",
    description: "Email me whenever a new partner submits a registration awaiting review.",
  },
  partner_approval: {
    title: "Partner approvals",
    description: "Email me when another reviewer approves or rejects a partner application.",
  },
  case_escalation: {
    title: "Case escalations",
    description: "Email me when a case is escalated and needs admin attention.",
  },
  audit_alert: {
    title: "Audit alerts",
    description: "Email me when sensitive admin actions are logged in the audit trail.",
  },
  delivery_failure: {
    title: "Partner email delivery-failure alerts",
    description: "Email me when a partner approval or rejection email fails to send after retries.",
  },
  partner_no_documents: {
    title: "Approved partner left with no documents",
    description: "Email me when an approved partner removes their last verification document.",
  },
  partner_one_document: {
    title: "Approved partner down to one document",
    description: "Email me when an approved partner removes a verification document and is left with exactly one on file.",
  },
  partner_one_doc_expiring: {
    title: "Approved partner's only document is expiring",
    description: "Email me when an approved partner has only one verification document on file and that document is past or near its expiry date.",
  },
  peer_doc_review_ack: {
    title: "Teammate reviewed the same partner's docs",
    description: "Notify me in-app and by email when another admin acknowledges document updates for a partner I might also be reviewing.",
  },
};

const COPY_AR: Partial<Record<AdminNotificationType, Copy>> = {
  partner_registration: {
    title: "تسجيلات شركاء جدد",
    description: "أرسل لي بريدًا عند تقديم شريك جديد لطلب الانضمام بانتظار المراجعة.",
  },
  partner_approval: {
    title: "اعتمادات الشركاء",
    description: "أرسل لي بريدًا عند موافقة أو رفض مراجِع آخر لطلب شريك.",
  },
  case_escalation: {
    title: "تصعيد الحالات",
    description: "أرسل لي بريدًا عند تصعيد حالة وتحتاج إلى متابعة المسؤول.",
  },
  audit_alert: {
    title: "تنبيهات التدقيق",
    description: "أرسل لي بريدًا عند تسجيل إجراءات إدارية حساسة في سجل التدقيق.",
  },
  delivery_failure: {
    title: "تنبيهات فشل تسليم البريد للشركاء",
    description: "أرسل لي بريدًا إذا تعذّر تسليم بريد الموافقة أو الرفض إلى شريك بعد المحاولات.",
  },
  partner_no_documents: {
    title: "شريك معتمد بلا وثائق تحقّق",
    description: "أرسل لي بريدًا عندما يحذف شريك معتمد آخر وثيقة تحقّق له.",
  },
  partner_one_document: {
    title: "شريك معتمد لديه وثيقة واحدة فقط",
    description: "أرسل لي بريدًا عندما يحذف شريك معتمد وثيقة تحقّق وتبقى لديه وثيقة واحدة فقط على الملف.",
  },
  partner_one_doc_expiring: {
    title: "وثيقة الشريك المعتمد الوحيدة على وشك الانتهاء",
    description: "أرسل لي بريدًا عند وجود وثيقة تحقّق واحدة فقط لشريك معتمد وكانت منتهية الصلاحية أو قاربت على الانتهاء.",
  },
  peer_doc_review_ack: {
    title: "راجع زميلك تحديثات وثائق الشريك نفسه",
    description: "أبلغني داخل التطبيق وعبر البريد عند اعتراف مسؤول آخر بتحديثات وثائق شريك قد أكون أراجعه أيضًا.",
  },
};

// Page-level translation fallback used only if the API response is missing
// per-event labels for some reason. The canonical bilingual copy now ships
// with the API (`auditAlertEvents`), so it's fine for newer events to be
// absent from this dictionary — they'll render with the API-provided labels.
const AUDIT_EVENT_COPY_EN: Partial<Record<HighRiskAuditAction, Copy>> = {
  user_role_changed: {
    title: "Role changes",
    description: "An admin changes another user's role.",
  },
  user_deactivated: {
    title: "Account deactivations",
    description: "An admin turns off another user's account.",
  },
  password_reset: {
    title: "Admin password resets",
    description: "An admin resets another user's password.",
  },
  account_locked: {
    title: "Account lockouts",
    description: "An account is locked after repeated failed logins.",
  },
  registration_approved: {
    title: "Partner approvals",
    description: "A partner registration is approved by a reviewer.",
  },
  registration_rejected: {
    title: "Partner rejections",
    description: "A partner registration is rejected by a reviewer.",
  },
  user_created: {
    title: "New user accounts",
    description: "An admin creates a new staff or partner account.",
  },
  user_self_email_changed: {
    title: "Login email changes",
    description: "A user changes the email they sign in with.",
  },
};

const AUDIT_EVENT_COPY_AR: Partial<Record<HighRiskAuditAction, Copy>> = {
  user_role_changed: {
    title: "تغيير الأدوار",
    description: "قيام مسؤول بتغيير دور مستخدم آخر.",
  },
  user_deactivated: {
    title: "إلغاء تفعيل الحسابات",
    description: "إيقاف مسؤول لحساب مستخدم آخر.",
  },
  password_reset: {
    title: "إعادة تعيين كلمات المرور بواسطة المسؤول",
    description: "قيام مسؤول بإعادة تعيين كلمة مرور مستخدم آخر.",
  },
  account_locked: {
    title: "قفل الحسابات",
    description: "قفل حساب بسبب محاولات تسجيل دخول فاشلة متكررة.",
  },
  registration_approved: {
    title: "اعتماد الشركاء",
    description: "اعتماد طلب تسجيل شريك من قبل المراجِع.",
  },
  registration_rejected: {
    title: "رفض الشركاء",
    description: "رفض طلب تسجيل شريك من قبل المراجِع.",
  },
  user_created: {
    title: "إنشاء حسابات جديدة",
    description: "قيام مسؤول بإنشاء حساب موظّف أو شريك جديد.",
  },
  user_self_email_changed: {
    title: "تغيير بريد الدخول",
    description: "تغيير المستخدم لعنوان البريد الذي يسجّل به الدخول.",
  },
};

const auditKey = (event: HighRiskAuditAction) => `audit_alert:${event}`;

function formatTimestamp(value: string | Date | null, isRtl: boolean): string {
  if (!value) return isRtl ? "غير متوفّر" : "Not available";
  try {
    const d = typeof value === "string" ? new Date(value) : value;
    return d.toLocaleString(isRtl ? "ar" : undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return String(value);
  }
}

// Human-friendly byte size formatter for the abandoned-upload cleanup
// "Reclaimed" column and the manual-trigger toast. Mirrors the conventions
// used elsewhere in the dashboard (Vault, Users) so admins see consistent
// units across pages.
function formatReclaimedBytes(bytes: number, isRtl: boolean): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return isRtl ? "٠ بايت" : "0 B";
  }
  const units = isRtl
    ? ["بايت", "كيلوبايت", "ميغابايت", "غيغابايت", "تيرابايت"]
    : ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  const fixed =
    unitIdx === 0
      ? `${Math.round(value)}`
      : value < 10
        ? value.toFixed(1)
        : `${Math.round(value)}`;
  return `${fixed} ${units[unitIdx]}`;
}

const RECENT_CLEANUP_PAGE_SIZE = 10;

type CleanupSourceFilter = "all" | "scheduled" | "manual";

const CLEANUP_FILTER_STORAGE_KEY = "rahma:settings:emailHistoryCleanupFilters:v1";

type StoredCleanupFilters = {
  source: CleanupSourceFilter;
  dateFrom: string;
  dateTo: string;
};

const DEFAULT_CLEANUP_FILTERS: StoredCleanupFilters = {
  source: "all",
  dateFrom: "",
  dateTo: "",
};

function isCleanupSourceFilter(value: unknown): value is CleanupSourceFilter {
  return value === "all" || value === "scheduled" || value === "manual";
}

function loadStoredCleanupFilters(): StoredCleanupFilters {
  if (typeof window === "undefined") return DEFAULT_CLEANUP_FILTERS;
  try {
    const raw = window.localStorage.getItem(CLEANUP_FILTER_STORAGE_KEY);
    if (!raw) return DEFAULT_CLEANUP_FILTERS;
    const parsed = JSON.parse(raw) as Partial<StoredCleanupFilters> | null;
    if (!parsed || typeof parsed !== "object") return DEFAULT_CLEANUP_FILTERS;
    return {
      source: isCleanupSourceFilter(parsed.source) ? parsed.source : "all",
      dateFrom: typeof parsed.dateFrom === "string" ? parsed.dateFrom : "",
      dateTo: typeof parsed.dateTo === "string" ? parsed.dateTo : "",
    };
  } catch {
    return DEFAULT_CLEANUP_FILTERS;
  }
}

  function RecentCleanupRuns({ isRtl }: { isRtl: boolean }) {
    const initialFilters = React.useRef<StoredCleanupFilters>(
      loadStoredCleanupFilters(),
    ).current;
    const [pageCount, setPageCount] = React.useState(1);
    const [sourceFilter, setSourceFilter] = React.useState<CleanupSourceFilter>(
      initialFilters.source,
    );
    const [startDateInput, setStartDateInput] = React.useState<string>(
      initialFilters.dateFrom,
    );
    const [endDateInput, setEndDateInput] = React.useState<string>(
      initialFilters.dateTo,
    );
    const limit = pageCount * RECENT_CLEANUP_PAGE_SIZE;

    const startDateIso = React.useMemo(() => {
      if (!startDateInput) return undefined;
      const d = new Date(`${startDateInput}T00:00:00`);
      return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
    }, [startDateInput]);
    const endDateIso = React.useMemo(() => {
      if (!endDateInput) return undefined;
      const d = new Date(`${endDateInput}T23:59:59.999`);
      return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
    }, [endDateInput]);

    const queryParams: {
      limit: number;
      offset: number;
      source: CleanupSourceFilter;
      startDate?: string;
      endDate?: string;
    } = { limit, offset: 0, source: sourceFilter };
    if (startDateIso) queryParams.startDate = startDateIso;
    if (endDateIso) queryParams.endDate = endDateIso;

    React.useEffect(() => {
      setPageCount(1);
    }, [sourceFilter, startDateInput, endDateInput]);

    React.useEffect(() => {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(
          CLEANUP_FILTER_STORAGE_KEY,
          JSON.stringify({
            source: sourceFilter,
            dateFrom: startDateInput,
            dateTo: endDateInput,
          } satisfies StoredCleanupFilters),
        );
      } catch {
        // ignore storage errors (quota, private mode, etc.)
      }
    }, [sourceFilter, startDateInput, endDateInput]);

    const { data, isLoading, isFetching, isError } = useGetEmailHistoryCleanupStatus(
      queryParams,
      {
        query: {
          queryKey: getGetEmailHistoryCleanupStatusQueryKey(queryParams),
        },
      },
    );

    const heading = isRtl ? "آخر عمليات التنظيف" : "Recent runs";
    const filterSourceLabel = isRtl ? "المصدر" : "Source";
    const filterStartLabel = isRtl ? "من تاريخ" : "From";
    const filterEndLabel = isRtl ? "إلى تاريخ" : "To";
    const filterClearLabel = isRtl ? "مسح الفلاتر" : "Clear filters";
    const sourceAllLabel = isRtl ? "الكل" : "All";
    const sourceScheduledLabel = isRtl ? "مجدوَل" : "Scheduled";
    const sourceManualLabel = isRtl ? "يدوي" : "Manual";
    const filtersDirty =
      sourceFilter !== "all" || startDateInput !== "" || endDateInput !== "";
    const hasDateFilter = startDateInput !== "" || endDateInput !== "";

    const nearestRun = data?.nearestRun ?? null;
    const daysSinceNearest = React.useMemo(() => {
      if (!nearestRun?.ranAt) return null;
      const t = new Date(nearestRun.ranAt).getTime();
      if (Number.isNaN(t)) return null;
      const diffMs = Date.now() - t;
      return Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
    }, [nearestRun]);

    const empty = buildEmptyCopy({
      isRtl,
      sourceFilter,
      hasDateFilter,
      nearestRun,
      daysSinceNearest,
    });
    const errorMsg = isRtl
      ? "تعذّر تحميل سجلّ عمليات التنظيف."
      : "Could not load the cleanup history.";
    const loading = isRtl ? "جارٍ التحميل…" : "Loading…";
    const showMore = isRtl ? "عرض المزيد" : "Show more";
    const systemLabel = isRtl ? "النظام (مجدوَل)" : "System (scheduled)";
    const manualSuffix = isRtl ? "(يدوي)" : "(manual)";
    const colWhen = isRtl ? "متى" : "When";
    const colActor = isRtl ? "بواسطة" : "Actor";
    const colRetention = isRtl ? "نافذة الاحتفاظ" : "Retention";
    const colDeleted = isRtl ? "محذوفة" : "Removed";
    const colAudit = isRtl ? "السجل" : "Audit";
    const auditLinkLabel = isRtl ? "عرض في سجل التدقيق" : "View in audit log";
    const daysSuffix = (n: number) =>
      isRtl ? `${n} يومًا` : `${n} day${n === 1 ? "" : "s"}`;
    const showingLabel = (shown: number, total: number) =>
      isRtl ? `يعرض ${shown} من ${total}` : `Showing ${shown} of ${total}`;

    const rows: EmailHistoryCleanupRun[] = data?.recentRuns ?? [];
    const total = data?.recentRunsTotal ?? rows.length;
    const canShowMore = rows.length < total;

  return (
    <div
      className="mt-5 border-t pt-4 text-sm"
      data-testid="email-history-cleanup-recent-runs"
    >
      <div className="font-medium text-foreground mb-2">{heading}</div>
      <div
        className="mb-3 flex flex-wrap items-end gap-3"
        data-testid="email-history-cleanup-filters"
      >
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          <span className="uppercase tracking-wide text-[10px]">{filterSourceLabel}</span>
          <select
            value={sourceFilter}
            onChange={(e) =>
              setSourceFilter(e.target.value as CleanupSourceFilter)
            }
            className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            data-testid="select-cleanup-source-filter"
          >
            <option value="all">{sourceAllLabel}</option>
            <option value="scheduled">{sourceScheduledLabel}</option>
            <option value="manual">{sourceManualLabel}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          <span className="uppercase tracking-wide text-[10px]">{filterStartLabel}</span>
          <Input
            type="date"
            value={startDateInput}
            onChange={(e) => setStartDateInput(e.target.value)}
            className="h-8 w-40 text-xs"
            data-testid="input-cleanup-start-date"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          <span className="uppercase tracking-wide text-[10px]">{filterEndLabel}</span>
          <Input
            type="date"
            value={endDateInput}
            onChange={(e) => setEndDateInput(e.target.value)}
            className="h-8 w-40 text-xs"
            data-testid="input-cleanup-end-date"
          />
        </label>
        {filtersDirty && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setSourceFilter("all");
              setStartDateInput("");
              setEndDateInput("");
            }}
            data-testid="button-cleanup-clear-filters"
          >
            {filterClearLabel}
          </Button>
        )}
      </div>
      {isLoading ? (
          <p className="text-xs text-muted-foreground">{loading}</p>
        ) : isError ? (
          <p
            className="text-xs text-destructive"
            data-testid="text-recent-cleanups-error"
          >
            {errorMsg}
          </p>
        ) : rows.length === 0 ? (
          <p
            className="text-xs text-muted-foreground"
            data-testid="text-recent-cleanups-empty"
          >
            {empty}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs" data-testid="list-recent-cleanups">
                <thead className="text-muted-foreground">
                  <tr className={isRtl ? "text-right" : "text-left"}>
                    <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                      {colWhen}
                    </th>
                    <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                      {colActor}
                    </th>
                    <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                      {colRetention}
                    </th>
                    <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                      {colDeleted}
                    </th>
                    <th className="font-normal uppercase tracking-wide text-[10px] py-1">
                      {colAudit}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((run, idx) => {
                    const actor =
                      run.source === "manual"
                        ? `${run.actorName ?? ""} ${manualSuffix}`.trim()
                        : systemLabel;
                    return (
                      <tr
                        key={`${run.ranAt}-${idx}`}
                        className="border-t"
                        data-testid={`email-history-cleanup-run-row-${idx}`}
                      >
                        <td
                          className="py-1.5 pr-3 text-foreground"
                          data-testid={`text-cleanup-run-when-${idx}`}
                        >
                          {formatTimestamp(run.ranAt, isRtl)}
                        </td>
                        <td
                          className="py-1.5 pr-3 text-foreground"
                          data-testid={`text-cleanup-run-actor-${idx}`}
                        >
                          {actor}
                        </td>
                        <td
                          className="py-1.5 pr-3 text-muted-foreground"
                          data-testid={`text-cleanup-run-retention-${idx}`}
                        >
                          {daysSuffix(run.retentionDays)}
                        </td>
                        <td
                          className="py-1.5 pr-3 text-muted-foreground"
                          data-testid={`text-cleanup-run-deleted-${idx}`}
                        >
                          {run.deleted}
                        </td>
                        <td className="py-1.5">
                          {run.activityLogId ? (
                            <a
                              href={`/dashboard/audit#audit-row-${encodeURIComponent(run.activityLogId)}`}
                              className="text-primary underline hover:no-underline"
                              data-testid={`link-cleanup-run-audit-${idx}`}
                            >
                              {auditLinkLabel}
                            </a>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <p
                className="text-[11px] text-muted-foreground"
                data-testid="text-recent-cleanups-count"
              >
                {showingLabel(rows.length, total)}
              </p>
              {canShowMore && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPageCount((n) => n + 1)}
                  disabled={isFetching}
                  data-testid="button-recent-cleanups-show-more"
                >
                  {isFetching ? loading : showMore}
                </Button>
              )}
            </div>
          </>
      )}
    </div>
  );
}

const UPLOAD_CLEANUP_FILTER_STORAGE_KEY =
  "rahma:settings:abandonedUploadCleanupFilters:v1";

// If the most recent abandoned-upload cleanup run finished within this window,
// the "Run cleanup now" button asks for confirmation before kicking off
// another scan. The full bucket gets walked on every run, so back-to-back
// clicks waste IO; outside the window the button still triggers immediately.
export const ABANDONED_UPLOAD_CLEANUP_RECONFIRM_THRESHOLD_MS = 5 * 60 * 1000;

// Pure helper extracted so the back-to-back guard can be unit-tested
// without rendering the full Settings page. Returns true when a click
// on the "Run cleanup now" button should pop the reconfirmation dialog
// instead of firing the cleanup mutation directly.
export function shouldConfirmRerunAbandonedUploadCleanup(
  lastRanAt: string | null | undefined,
  now: number,
  thresholdMs: number = ABANDONED_UPLOAD_CLEANUP_RECONFIRM_THRESHOLD_MS,
): boolean {
  if (!lastRanAt) return false;
  const ranAtMs = new Date(lastRanAt).getTime();
  if (Number.isNaN(ranAtMs)) return false;
  const ageMs = now - ranAtMs;
  return ageMs >= 0 && ageMs < thresholdMs;
}

function loadStoredUploadCleanupFilters(): StoredCleanupFilters {
  if (typeof window === "undefined") return DEFAULT_CLEANUP_FILTERS;
  try {
    const raw = window.localStorage.getItem(UPLOAD_CLEANUP_FILTER_STORAGE_KEY);
    if (!raw) return DEFAULT_CLEANUP_FILTERS;
    const parsed = JSON.parse(raw) as Partial<StoredCleanupFilters> | null;
    if (!parsed || typeof parsed !== "object") return DEFAULT_CLEANUP_FILTERS;
    return {
      source: isCleanupSourceFilter(parsed.source) ? parsed.source : "all",
      dateFrom: typeof parsed.dateFrom === "string" ? parsed.dateFrom : "",
      dateTo: typeof parsed.dateTo === "string" ? parsed.dateTo : "",
    };
  } catch {
    return DEFAULT_CLEANUP_FILTERS;
  }
}

const PARTNER_DOC_REVIEW_ACK_CLEANUP_FILTER_STORAGE_KEY =
  "rahma:settings:partnerDocReviewAckCleanupFilters:v1";

function loadStoredPartnerDocReviewAckCleanupFilters(): StoredCleanupFilters {
  if (typeof window === "undefined") return DEFAULT_CLEANUP_FILTERS;
  try {
    const raw = window.localStorage.getItem(
      PARTNER_DOC_REVIEW_ACK_CLEANUP_FILTER_STORAGE_KEY,
    );
    if (!raw) return DEFAULT_CLEANUP_FILTERS;
    const parsed = JSON.parse(raw) as Partial<StoredCleanupFilters> | null;
    if (!parsed || typeof parsed !== "object") return DEFAULT_CLEANUP_FILTERS;
    return {
      source: isCleanupSourceFilter(parsed.source) ? parsed.source : "all",
      dateFrom: typeof parsed.dateFrom === "string" ? parsed.dateFrom : "",
      dateTo: typeof parsed.dateTo === "string" ? parsed.dateTo : "",
    };
  } catch {
    return DEFAULT_CLEANUP_FILTERS;
  }
}

function describeUploadCleanupCombo(
  entry: AbandonedUploadCleanupEmptyViewSummaryEntry,
  isRtl: boolean,
): string {
  const sourceLabel =
    entry.source === "scheduled"
      ? isRtl
        ? "مجدوَل"
        : "Scheduled"
      : entry.source === "manual"
        ? isRtl
          ? "يدوي"
          : "Manual"
        : isRtl
          ? "الكل"
          : "All";
  const datePart = entry.hasDateFilter
    ? isRtl
      ? "مع نطاق تاريخ"
      : "with date range"
    : isRtl
      ? "بدون نطاق تاريخ"
      : "no date range";
  return `${sourceLabel} · ${datePart}`;
}

function describeUploadCleanupWindowBucket(
  bucket: AbandonedUploadCleanupEmptyViewWindowBucketEntryBucket,
  isRtl: boolean,
): string {
  switch (bucket) {
    case "le7":
      return isRtl ? "خلال 7 أيام أو أقل" : "Window ≤ 7 days";
    case "8to30":
      return isRtl ? "بين 8 و30 يومًا" : "Window 8–30 days";
    case "gt30":
      return isRtl ? "أكثر من 30 يومًا" : "Window > 30 days";
    case "open":
      return isRtl ? "نطاق مفتوح" : "Open-ended window";
    case "none":
    default:
      return isRtl ? "بدون نطاق تاريخ" : "No date range";
  }
}

function RunAbandonedUploadCleanupButton({ isRtl }: { isRtl: boolean }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const runCleanup = useRunAbandonedUploadCleanup();
  // Minimal status fetch just so we can read `lastRun` (which is always the
  // most recent run regardless of any filter params on this query).
  const { data: status } = useGetAbandonedUploadCleanupStatus({
    limit: 1,
    offset: 0,
    source: "all",
  });
  const lastRun = status?.lastRun ?? null;
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const triggerCleanup = () => {
    runCleanup.mutate(undefined, {
      onSuccess: (resp) => {
        // Refetch the recent runs list so the manual run we just triggered
        // appears immediately at the top of the table without a page reload.
        qc.invalidateQueries({
          queryKey: getGetAbandonedUploadCleanupStatusQueryKey().slice(0, 1),
        });
        const deleted = resp?.deleted ?? 0;
        const scanned = resp?.scanned ?? 0;
        const bytesFreed = resp?.bytesFreed ?? 0;
        // Always include the reclaimed size in the toast so admins can see
        // the storage impact at a glance. When files were deleted but the
        // storage backend didn't report sizes, fall back to an em-dash so
        // we don't imply "0 B" was reclaimed; otherwise format normally.
        const freedLabel =
          bytesFreed > 0
            ? formatReclaimedBytes(bytesFreed, isRtl)
            : deleted > 0
              ? "—"
              : formatReclaimedBytes(0, isRtl);
        toast({
          title: isRtl ? "تمّ تشغيل التنظيف" : "Cleanup ran",
          description: isRtl
            ? `تمّ حذف ${deleted} من ${scanned} ملفًا تمّ فحصه، وتمّ استرداد ${freedLabel}.`
            : `Removed ${deleted} of ${scanned} scanned file${scanned === 1 ? "" : "s"}, reclaimed ${freedLabel}.`,
        });
      },
      onError: () => {
        toast({
          title: isRtl ? "تعذّر تشغيل التنظيف" : "Could not run cleanup",
          description: isRtl
            ? "حدث خطأ أثناء تشغيل التنظيف."
            : "Something went wrong running the cleanup.",
          variant: "destructive",
        });
      },
    });
  };

  const onClick = () => {
    if (
      shouldConfirmRerunAbandonedUploadCleanup(lastRun?.ranAt ?? null, Date.now())
    ) {
      setConfirmOpen(true);
      return;
    }
    triggerCleanup();
  };

  const onConfirm = () => {
    setConfirmOpen(false);
    triggerCleanup();
  };

  // Build a human summary of the previous run for the confirmation dialog.
  const previousRunSummary = React.useMemo(() => {
    if (!lastRun?.ranAt) return null;
    const when = formatTimestamp(lastRun.ranAt, isRtl);
    const actor =
      lastRun.actorName && lastRun.actorName !== "system"
        ? lastRun.actorName
        : isRtl
          ? "النظام"
          : "system";
    const sourceLabel =
      lastRun.source === "manual"
        ? isRtl
          ? "يدوي"
          : "manual"
        : isRtl
          ? "مجدوَل"
          : "scheduled";
    if (isRtl) {
      return `آخر تشغيل ${sourceLabel} في ${when} بواسطة ${actor} — تمّ حذف ${lastRun.deleted} من ${lastRun.scanned} ملفًا تمّ فحصه.`;
    }
    return `Last ${sourceLabel} run was at ${when} by ${actor} — removed ${lastRun.deleted} of ${lastRun.scanned} scanned file${lastRun.scanned === 1 ? "" : "s"}.`;
  }, [lastRun, isRtl]);

  return (
    <div className="mb-3 flex items-center gap-3">
      <Button
        onClick={onClick}
        disabled={runCleanup.isPending}
        variant="outline"
        size="sm"
        data-testid="button-run-abandoned-upload-cleanup"
      >
        {runCleanup.isPending
          ? isRtl
            ? "جارٍ التشغيل…"
            : "Running…"
          : isRtl
            ? "تشغيل التنظيف الآن"
            : "Run cleanup now"}
      </Button>
      <p className="text-xs text-muted-foreground">
        {isRtl
          ? "يحذف فورًا الملفات المهجورة دون انتظار التشغيل المجدول، ويُسجَّل الإجراء في سجلّ النشاط."
          : "Immediately removes abandoned files without waiting for the scheduled run. The action is recorded in the activity log."}
      </p>
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent
          data-testid="dialog-confirm-rerun-abandoned-upload-cleanup"
        >
          <DialogHeader>
            <DialogTitle>
              {isRtl
                ? "هل تريد تشغيل التنظيف مجددًا؟"
                : "Run cleanup again?"}
            </DialogTitle>
            <DialogDescription
              data-testid="text-confirm-rerun-cleanup-summary"
            >
              {previousRunSummary}
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {isRtl
              ? "كل تشغيل يفحص كامل مستودع الملفات. هل تريد تشغيله مرة أخرى الآن؟"
              : "Each run scans the entire uploads bucket. Run again anyway?"}
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              data-testid="button-cancel-rerun-abandoned-upload-cleanup"
            >
              {isRtl ? "إلغاء" : "Cancel"}
            </Button>
            <Button
              onClick={onConfirm}
              disabled={runCleanup.isPending}
              data-testid="button-confirm-rerun-abandoned-upload-cleanup"
            >
              {isRtl ? "تشغيل مجددًا" : "Run again anyway"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RecentAbandonedUploadCleanupRuns({ isRtl }: { isRtl: boolean }) {
  const initialFilters = React.useRef<StoredCleanupFilters>(
    loadStoredUploadCleanupFilters(),
  ).current;
  const [pageCount, setPageCount] = React.useState(1);
  const [sourceFilter, setSourceFilter] = React.useState<CleanupSourceFilter>(
    initialFilters.source,
  );
  const [startDateInput, setStartDateInput] = React.useState<string>(
    initialFilters.dateFrom,
  );
  const [endDateInput, setEndDateInput] = React.useState<string>(
    initialFilters.dateTo,
  );
  const limit = pageCount * RECENT_CLEANUP_PAGE_SIZE;

  const startDateIso = React.useMemo(() => {
    if (!startDateInput) return undefined;
    const d = new Date(`${startDateInput}T00:00:00`);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }, [startDateInput]);
  const endDateIso = React.useMemo(() => {
    if (!endDateInput) return undefined;
    const d = new Date(`${endDateInput}T23:59:59.999`);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }, [endDateInput]);

  const queryParams: {
    limit: number;
    offset: number;
    source: CleanupSourceFilter;
    startDate?: string;
    endDate?: string;
  } = { limit, offset: 0, source: sourceFilter };
  if (startDateIso) queryParams.startDate = startDateIso;
  if (endDateIso) queryParams.endDate = endDateIso;

  React.useEffect(() => {
    setPageCount(1);
  }, [sourceFilter, startDateInput, endDateInput]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        UPLOAD_CLEANUP_FILTER_STORAGE_KEY,
        JSON.stringify({
          source: sourceFilter,
          dateFrom: startDateInput,
          dateTo: endDateInput,
        } satisfies StoredCleanupFilters),
      );
    } catch {
      // ignore storage errors (quota, private mode, etc.)
    }
  }, [sourceFilter, startDateInput, endDateInput]);

  const { data, isLoading, isFetching, isError } =
    useGetAbandonedUploadCleanupStatus(queryParams);

  const heading = isRtl ? "آخر عمليات التنظيف" : "Recent runs";
  const filterSourceLabel = isRtl ? "المصدر" : "Source";
  const filterStartLabel = isRtl ? "من تاريخ" : "From";
  const filterEndLabel = isRtl ? "إلى تاريخ" : "To";
  const filterClearLabel = isRtl ? "مسح الفلاتر" : "Clear filters";
  const sourceAllLabel = isRtl ? "الكل" : "All";
  const sourceScheduledLabel = isRtl ? "مجدوَل" : "Scheduled";
  const sourceManualLabel = isRtl ? "يدوي" : "Manual";
  const filtersDirty =
    sourceFilter !== "all" || startDateInput !== "" || endDateInput !== "";
  const hasDateFilter = startDateInput !== "" || endDateInput !== "";

  const nearestRun = data?.nearestRun ?? null;
  const daysSinceNearest = React.useMemo(() => {
    if (!nearestRun?.ranAt) return null;
    const t = new Date(nearestRun.ranAt).getTime();
    if (Number.isNaN(t)) return null;
    const diffMs = Date.now() - t;
    return Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
  }, [nearestRun]);

  function buildEmptyCopy(): string {
    if (hasDateFilter && nearestRun && daysSinceNearest != null) {
      const days = daysSinceNearest;
      if (isRtl) {
        const sourceWord =
          sourceFilter === "manual"
            ? "يدوية"
            : sourceFilter === "scheduled"
              ? "مجدوَلة"
              : "";
        const sourcePart = sourceWord ? ` ${sourceWord}` : "";
        const ago =
          days === 0
            ? "اليوم"
            : days === 1
              ? "قبل يوم واحد"
              : `قبل ${days} يومًا`;
        return `لا توجد عمليات تنظيف${sourcePart} في هذا النطاق — آخر عملية تنظيف${sourcePart} كانت ${ago}.`;
      }
      const sourceWord =
        sourceFilter === "manual"
          ? "manual"
          : sourceFilter === "scheduled"
            ? "scheduled"
            : "";
      const sourcePart = sourceWord ? ` ${sourceWord}` : "";
      const ago =
        days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`;
      return `No${sourcePart} runs in this range — last${sourcePart} run was ${ago}.`;
    }
    if (filtersDirty) {
      return isRtl
        ? "لا توجد عمليات تنظيف تطابق الفلاتر الحالية."
        : "No cleanup runs match the current filters.";
    }
    return isRtl
      ? "لا توجد عمليات تنظيف سابقة بعد."
      : "No cleanup runs have been recorded yet.";
  }
  const empty = buildEmptyCopy();
  const errorMsg = isRtl
    ? "تعذّر تحميل سجلّ عمليات التنظيف."
    : "Could not load the cleanup history.";
  const loading = isRtl ? "جارٍ التحميل…" : "Loading…";
  const showMore = isRtl ? "عرض المزيد" : "Show more";
  const systemLabel = isRtl ? "النظام (مجدوَل)" : "System (scheduled)";
  const manualSuffix = isRtl ? "(يدوي)" : "(manual)";
  const colWhen = isRtl ? "متى" : "When";
  const colSource = isRtl ? "المصدر" : "Source";
  const colDeleted = isRtl ? "محذوفة" : "Removed";
  const colReclaimed = isRtl ? "تمّ استرداده" : "Reclaimed";
  const colErrors = isRtl ? "الأخطاء" : "Errors";
  // Runs that predate the bytesFreed metric report 0 even when files were
  // deleted. Show an em-dash in that case so admins don't read it as
  // "nothing was reclaimed".
  const reclaimedUnknown = isRtl ? "—" : "—";
  const failedBadge = isRtl ? "فشل" : "Failed";
  const showingLabel = (shown: number, total: number) =>
    isRtl ? `يعرض ${shown} من ${total}` : `Showing ${shown} of ${total}`;

  const rows: AbandonedUploadCleanupRun[] = data?.recentRuns ?? [];
  const total = data?.recentRunsTotal ?? rows.length;
  const canShowMore = rows.length < total;
  const digest = data?.emptyViewDigest;
  const digestHeading = isRtl
    ? "نتائج فلاتر فارغة (آخر 30 يومًا)"
    : "Empty filter views (last 30 days)";
  const digestEmpty = isRtl
    ? "لم يصادف أي مسؤول نتيجة فارغة بعد."
    : "No admin has hit an empty filter view yet.";
  const digestTotalLabel = (n: number) =>
    isRtl
      ? `إجمالي ${n} عرض${n === 1 ? "" : ""}`
      : `${n} total empty view${n === 1 ? "" : "s"}`;
  const hitsLabel = (n: number) =>
    isRtl ? `${n} مرّة` : `${n} hit${n === 1 ? "" : "s"}`;
  const digestBySourceLabel = isRtl ? "حسب المصدر" : "By source";
  const digestByWindowLabel = isRtl ? "حسب نطاق التاريخ" : "By date window";
  const windowBuckets: AbandonedUploadCleanupEmptyViewWindowBucketEntry[] =
    digest?.windowBuckets ?? [];

  return (
    <div
      className="mt-5 border-t pt-4 text-sm"
      data-testid="abandoned-upload-cleanup-recent-runs"
    >
      <div className="font-medium text-foreground mb-2">{heading}</div>
      <div
        className="mb-3 flex flex-wrap items-end gap-3"
        data-testid="abandoned-upload-cleanup-filters"
      >
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          <span className="uppercase tracking-wide text-[10px]">{filterSourceLabel}</span>
          <select
            value={sourceFilter}
            onChange={(e) =>
              setSourceFilter(e.target.value as CleanupSourceFilter)
            }
            className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            data-testid="select-upload-cleanup-source-filter"
          >
            <option value="all">{sourceAllLabel}</option>
            <option value="scheduled">{sourceScheduledLabel}</option>
            <option value="manual">{sourceManualLabel}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          <span className="uppercase tracking-wide text-[10px]">{filterStartLabel}</span>
          <Input
            type="date"
            value={startDateInput}
            onChange={(e) => setStartDateInput(e.target.value)}
            className="h-8 w-40 text-xs"
            data-testid="input-upload-cleanup-start-date"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          <span className="uppercase tracking-wide text-[10px]">{filterEndLabel}</span>
          <Input
            type="date"
            value={endDateInput}
            onChange={(e) => setEndDateInput(e.target.value)}
            className="h-8 w-40 text-xs"
            data-testid="input-upload-cleanup-end-date"
          />
        </label>
        {filtersDirty && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setSourceFilter("all");
              setStartDateInput("");
              setEndDateInput("");
            }}
            data-testid="button-upload-cleanup-clear-filters"
          >
            {filterClearLabel}
          </Button>
        )}
      </div>
      {isLoading ? (
        <p className="text-xs text-muted-foreground">{loading}</p>
      ) : isError ? (
        <p
          className="text-xs text-destructive"
          data-testid="text-upload-cleanup-recent-error"
        >
          {errorMsg}
        </p>
      ) : rows.length === 0 ? (
        <p
          className="text-xs text-muted-foreground"
          data-testid="text-upload-cleanup-recent-empty"
        >
          {empty}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-muted-foreground">
                <tr className={isRtl ? "text-right" : "text-left"}>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                    {colWhen}
                  </th>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                    {colSource}
                  </th>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                    {colDeleted}
                  </th>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                    {colReclaimed}
                  </th>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1">
                    {colErrors}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((run, idx) => {
                  const source =
                    run.source === "manual"
                      ? `${run.actorName ?? ""} ${manualSuffix}`.trim()
                      : systemLabel;
                  const errorCount = run.errors ?? 0;
                  const hasErrors = errorCount > 0;
                  const deletedCount = run.deleted ?? 0;
                  const bytesFreed = run.bytesFreed ?? 0;
                  // For runs predating bytesFreed: show em-dash when files
                  // were deleted but no size was recorded. For runs that
                  // genuinely deleted nothing, show "0 B" so the column
                  // still has meaning.
                  const reclaimedDisplay =
                    bytesFreed > 0
                      ? formatReclaimedBytes(bytesFreed, isRtl)
                      : deletedCount > 0
                        ? reclaimedUnknown
                        : formatReclaimedBytes(0, isRtl);
                  return (
                    <tr
                      key={`${run.ranAt}-${idx}`}
                      className={
                        hasErrors
                          ? "border-t bg-destructive/5"
                          : "border-t"
                      }
                      data-testid={`abandoned-upload-cleanup-run-row-${idx}`}
                      data-failed={hasErrors ? "true" : "false"}
                    >
                      <td
                        className="py-1.5 pr-3 text-foreground"
                        data-testid={`text-upload-cleanup-run-when-${idx}`}
                      >
                        {formatTimestamp(run.ranAt, isRtl)}
                      </td>
                      <td
                        className="py-1.5 pr-3 text-foreground"
                        data-testid={`text-upload-cleanup-run-source-${idx}`}
                      >
                        {source}
                      </td>
                      <td
                        className="py-1.5 pr-3 text-muted-foreground"
                        data-testid={`text-upload-cleanup-run-deleted-${idx}`}
                      >
                        {run.deleted}
                      </td>
                      <td
                        className="py-1.5 pr-3 text-muted-foreground"
                        data-testid={`text-upload-cleanup-run-reclaimed-${idx}`}
                        data-bytes-freed={bytesFreed}
                      >
                        {reclaimedDisplay}
                      </td>
                      <td
                        className={
                          hasErrors
                            ? "py-1.5 text-destructive font-medium"
                            : "py-1.5 text-muted-foreground"
                        }
                        data-testid={`text-upload-cleanup-run-errors-${idx}`}
                      >
                        {hasErrors ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-md bg-destructive/10 px-1.5 py-0.5 text-[11px] text-destructive"
                            data-testid={`badge-upload-cleanup-run-failed-${idx}`}
                          >
                            {failedBadge} · {errorCount}
                          </span>
                        ) : (
                          0
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <p
              className="text-[11px] text-muted-foreground"
              data-testid="text-upload-cleanup-recent-count"
            >
              {showingLabel(rows.length, total)}
            </p>
            {canShowMore && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPageCount((n) => n + 1)}
                disabled={isFetching}
                data-testid="button-upload-cleanup-show-more"
              >
                {isFetching ? loading : showMore}
              </Button>
            )}
          </div>
        </>
      )}
      <div
        className="mt-5 border-t pt-3"
        data-testid="abandoned-upload-cleanup-empty-view-digest"
      >
        <div className="font-medium text-foreground mb-1 text-xs uppercase tracking-wide">
          {digestHeading}
        </div>
        {!digest || digest.totalEmptyViews === 0 ? (
          <p
            className="text-xs text-muted-foreground"
            data-testid="text-upload-cleanup-empty-digest-empty"
          >
            {digestEmpty}
          </p>
        ) : (
          <>
            <p
              className="text-[11px] text-muted-foreground mb-2"
              data-testid="text-upload-cleanup-empty-digest-total"
            >
              {digestTotalLabel(digest.totalEmptyViews)}
            </p>
            <div
              className="grid gap-3 sm:grid-cols-2"
              data-testid="upload-cleanup-empty-digest-breakdowns"
            >
              <div data-testid="upload-cleanup-empty-digest-by-source">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                  {digestBySourceLabel}
                </div>
                <ul className="space-y-0.5">
                  {digest.combos.map((combo, idx) => (
                    <li
                      key={`${combo.source}-${combo.hasDateFilter}-${idx}`}
                      className="flex items-center justify-between text-xs"
                      data-testid={`upload-cleanup-empty-digest-combo-${idx}`}
                    >
                      <span className="text-foreground">
                        {describeUploadCleanupCombo(combo, isRtl)}
                      </span>
                      <span
                        className="text-muted-foreground"
                        data-testid={`upload-cleanup-empty-digest-count-${idx}`}
                      >
                        {hitsLabel(combo.count)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div data-testid="upload-cleanup-empty-digest-by-window">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                  {digestByWindowLabel}
                </div>
                <ul className="space-y-0.5">
                  {windowBuckets.map((bucket, idx) => (
                    <li
                      key={`${bucket.bucket}-${idx}`}
                      className="flex items-center justify-between text-xs"
                      data-testid={`upload-cleanup-empty-digest-window-${bucket.bucket}`}
                    >
                      <span className="text-foreground">
                        {describeUploadCleanupWindowBucket(
                          bucket.bucket,
                          isRtl,
                        )}
                      </span>
                      <span
                        className="text-muted-foreground"
                        data-testid={`upload-cleanup-empty-digest-window-count-${bucket.bucket}`}
                      >
                        {hitsLabel(bucket.count)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function CleanupRunSummary({
  isRtl,
  lastRunAt,
  lastDeleted,
  lastRetentionDays,
}: {
  isRtl: boolean;
  lastRunAt: string | null;
  lastDeleted: number | null;
  lastRetentionDays: number | null;
}) {
  const heading = isRtl ? "آخر تنظيف" : "Last cleanup run";
  const neverRun = isRtl
    ? "لم يتمّ تشغيل وظيفة التنظيف بعد. يجري تشغيلها يوميًا."
    : "The cleanup job hasn't run yet. It runs once a day.";
  const ranLabel = isRtl ? "تم التشغيل" : "Ran";
  const deletedLabel = isRtl ? "السجلات المحذوفة" : "Records removed";
  const retentionLabel = isRtl ? "نافذة الاحتفاظ المستخدَمة" : "Retention window used";
  const daysSuffix = (n: number) =>
    isRtl ? `${n} يومًا` : `${n} day${n === 1 ? "" : "s"}`;
  const records = (n: number) =>
    isRtl ? `${n} سجلًا` : `${n} record${n === 1 ? "" : "s"}`;

  return (
    <div
      className="mt-5 border-t pt-4 text-sm"
      data-testid="email-history-cleanup-summary"
    >
      <div className="font-medium text-foreground mb-2">{heading}</div>
      {!lastRunAt ? (
        <p className="text-xs text-muted-foreground">{neverRun}</p>
      ) : (
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <div>
            <dt className="uppercase tracking-wide text-[10px]">{ranLabel}</dt>
            <dd
              className="text-sm text-foreground mt-0.5"
              data-testid="text-last-cleanup-at"
            >
              {formatTimestamp(lastRunAt, isRtl)}
            </dd>
          </div>
          <div>
            <dt className="uppercase tracking-wide text-[10px]">{deletedLabel}</dt>
            <dd
              className="text-sm text-foreground mt-0.5"
              data-testid="text-last-cleanup-deleted"
            >
              {records(lastDeleted ?? 0)}
            </dd>
          </div>
          {lastRetentionDays != null && (
            <div>
              <dt className="uppercase tracking-wide text-[10px]">{retentionLabel}</dt>
              <dd
                className="text-sm text-foreground mt-0.5"
                data-testid="text-last-cleanup-retention-days"
              >
                {daysSuffix(lastRetentionDays)}
              </dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}

function RecentAuditAlerts({
  isRtl,
  auditCopy,
  windowDaysFallback,
}: {
  isRtl: boolean;
  auditCopy: Partial<Record<HighRiskAuditAction, Copy>>;
  windowDaysFallback: number;
}) {
  const { data, isLoading, isError } = useGetMyRecentAuditAlerts();
  const heading = isRtl
    ? "آخر تنبيهات التدقيق التي وصلتك"
    : "Recent alerts you've received";
  const windowDays = data?.windowDays ?? windowDaysFallback;
  const description = isRtl
    ? `آخر رسائل تنبيه التدقيق التي أرسلناها إليك خلال آخر ${windowDays} يومًا. استخدمها للتأكّد من أن تفضيلاتك أعلاه تعمل بالفعل.`
    : `The most recent audit-alert emails we sent you in the last ${windowDays} day${windowDays === 1 ? "" : "s"}. Use it to confirm the toggles above are firing.`;
  const loading = isRtl ? "جارٍ التحميل…" : "Loading…";
  const errorMsg = isRtl
    ? "تعذّر تحميل تنبيهات التدقيق الأخيرة."
    : "Could not load your recent audit alerts.";
  const emptyMsg = isRtl
    ? `لم تصلك أي تنبيهات تدقيق خلال آخر ${windowDays} يومًا.`
    : `No alerts in the last ${windowDays} day${windowDays === 1 ? "" : "s"}.`;
  const colWhen = isRtl ? "متى" : "When";
  const colEvent = isRtl ? "الحدث" : "Event";
  const colSubject = isRtl ? "الموضوع" : "Subject";

  const labelForAction = (action: string): string => {
    const known = (auditCopy as Record<string, Copy | undefined>)[action];
    if (known) return known.title;
    return action;
  };

  const alerts: RecentAuditAlert[] = data?.alerts ?? [];

  const viewAllLabel = isRtl ? "عرض السجل الكامل" : "View all";
  const viewAllHref = "/dashboard/audit-alerts";

  return (
    <div
      className="border-t p-5"
      data-testid="recent-audit-alerts"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-medium text-foreground">{heading}</div>
        <Link
          href={viewAllHref}
          className="text-xs text-primary hover:underline whitespace-nowrap"
          data-testid="link-view-all-audit-alerts"
        >
          {viewAllLabel} →
        </Link>
      </div>
      <div className="text-xs text-muted-foreground mt-1 mb-3">{description}</div>
      {isLoading ? (
        <p className="text-xs text-muted-foreground">{loading}</p>
      ) : isError ? (
        <p
          className="text-xs text-destructive"
          data-testid="text-recent-audit-alerts-error"
        >
          {errorMsg}
        </p>
      ) : alerts.length === 0 ? (
        <p
          className="text-xs text-muted-foreground"
          data-testid="text-recent-audit-alerts-empty"
        >
          {emptyMsg}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table
            className="w-full text-xs"
            data-testid="list-recent-audit-alerts"
          >
            <thead className="text-muted-foreground">
              <tr className={isRtl ? "text-right" : "text-left"}>
                <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                  {colWhen}
                </th>
                <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                  {colEvent}
                </th>
                <th className="font-normal uppercase tracking-wide text-[10px] py-1">
                  {colSubject}
                </th>
              </tr>
            </thead>
            <tbody>
              {alerts.map((alert, idx) => (
                <tr
                  key={alert.id}
                  className="border-t"
                  data-testid={`recent-audit-alert-row-${idx}`}
                >
                  <td
                    className="py-1.5 pr-3 text-foreground whitespace-nowrap"
                    data-testid={`text-recent-audit-alert-when-${idx}`}
                  >
                    {formatTimestamp(alert.sentAt, isRtl)}
                  </td>
                  <td
                    className="py-1.5 pr-3 text-foreground"
                    data-testid={`text-recent-audit-alert-event-${idx}`}
                  >
                    {labelForAction(alert.action)}
                  </td>
                  <td
                    className="py-1.5 text-muted-foreground"
                    data-testid={`text-recent-audit-alert-subject-${idx}`}
                  >
                    {alert.subject}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Per-partner peer-doc-review-ack mute list. Lets a super_admin see
// every partner they've silenced peer-ack notifications for and unmute
// any of them. Mounted as a section under the notification preferences
// so it sits next to the global `peer_doc_review_ack` toggle and
// reuses the same opt-out semantics.
//
// Auto-mute on deep link: when an admin clicks the "Stop notifying me
// about this partner" link in a peer-doc-review-ack email, the URL
// contains `?mutePartner=<id>`. The parent Settings component reads
// the param, fires the mute mutation through this list once, then
// scrolls to the section so the admin can confirm the new entry and
// undo if needed.
function PeerDocReviewAckMutesList({
  isRtl,
  pendingPartnerId,
  onPendingHandled,
}: {
  isRtl: boolean;
  pendingPartnerId: string | null;
  onPendingHandled: () => void;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useListMyPeerDocReviewAckMutes();
  const muteMut = useMutePartnerForPeerDocReviewAck();
  const unmuteMut = useUnmutePartnerForPeerDocReviewAck();

  const heading = isRtl
    ? "الشركاء الذين أوقفت إشعارات المراجعة من زملائك بشأنهم"
    : "Partners you've muted for teammate review alerts";
  const description = isRtl
    ? "لن تتلقى تنبيهات داخل التطبيق ولا رسائل بريد إلكتروني عند مراجعة زميل لتحديثات وثائق هؤلاء الشركاء. يبقى التفضيل العام لتنبيهات مراجعة الزملاء كما هو."
    : "You won't get in-app or email notifications when a teammate acks document updates for these partners. Your global teammate-review setting above is unaffected.";
  const loading = isRtl ? "جارٍ التحميل…" : "Loading…";
  const errorMsg = isRtl
    ? "تعذّر تحميل قائمة الشركاء المكتومين."
    : "Could not load your muted partners.";
  const emptyMsg = isRtl
    ? "لم تكتم أي شريك. يمكنك الكتم من زرّ الإشعار في صفحة المستخدمين أو من رابط البريد."
    : "You haven't muted any partner. Use the toast button on the Users page or the email link to mute one.";
  const unmuteLabel = isRtl ? "إعادة التفعيل" : "Unmute";
  const unmuteToastTitle = isRtl
    ? "تمّت إعادة تفعيل الإشعارات"
    : "Notifications resumed";
  const muteToastTitle = isRtl ? "تمّ الكتم" : "Partner muted";
  const muteFailToast = isRtl
    ? "تعذّر كتم الشريك. حاول مرة أخرى."
    : "Could not mute that partner. Try again.";
  const unmuteFailToast = isRtl
    ? "تعذّر إعادة التفعيل. حاول مرة أخرى."
    : "Could not resume notifications. Try again.";
  const colPartner = isRtl ? "الشريك" : "Partner";
  const colMutedAt = isRtl ? "تاريخ الكتم" : "Muted on";
  const colAction = isRtl ? "إجراء" : "Action";

  const mutes: PeerDocReviewAckMutedPartner[] = data?.mutes ?? [];
  const handledRef = React.useRef(false);

  // The deep link from the peer-doc-review-ack email lands here with
  // `?mutePartner=<id>`. We mute once (idempotent on the server) and
  // then scroll the section into view so the admin sees the result
  // and can undo it if they clicked by accident. We guard with
  // `handledRef` so React 18 strict-mode double-invocation doesn't
  // double-fire the mutation.
  React.useEffect(() => {
    if (!pendingPartnerId || handledRef.current) return;
    handledRef.current = true;
    muteMut.mutate(
      { data: { partnerId: pendingPartnerId } },
      {
        onSuccess: (resp: PeerDocReviewAckMutesResponse) => {
          qc.setQueryData(getListMyPeerDocReviewAckMutesQueryKey(), resp);
          toast({ title: muteToastTitle });
        },
        onError: () => {
          toast({ title: muteFailToast, variant: "destructive" });
        },
        onSettled: () => {
          onPendingHandled();
          window.setTimeout(() => {
            const el = document.getElementById("peer-doc-review-ack-mutes");
            if (el && "scrollIntoView" in el) {
              (el as HTMLElement).scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }
          }, 50);
        },
      },
    );
  }, [
    pendingPartnerId,
    muteMut,
    onPendingHandled,
    qc,
    toast,
    muteToastTitle,
    muteFailToast,
  ]);

  const handleUnmute = (partnerId: string) => {
    unmuteMut.mutate(
      { partnerId },
      {
        onSuccess: (resp: PeerDocReviewAckMutesResponse) => {
          qc.setQueryData(getListMyPeerDocReviewAckMutesQueryKey(), resp);
          toast({ title: unmuteToastTitle });
        },
        onError: () => {
          toast({ title: unmuteFailToast, variant: "destructive" });
          // Refetch to recover from any optimistic drift if the user
          // clicked unmute on a row that was already removed in
          // another tab.
          refetch();
        },
      },
    );
  };

  return (
    <div
      id="peer-doc-review-ack-mutes"
      className="bg-card border rounded-xl"
      data-testid="peer-doc-review-ack-mutes"
    >
      <div className="p-5 border-b">
        <div className="text-sm font-medium text-foreground">{heading}</div>
        <div className="text-xs text-muted-foreground mt-1">{description}</div>
      </div>
      <div className="p-5">
        {isLoading ? (
          <p className="text-xs text-muted-foreground">{loading}</p>
        ) : isError ? (
          <p
            className="text-xs text-destructive"
            data-testid="text-peer-doc-review-ack-mutes-error"
          >
            {errorMsg}
          </p>
        ) : mutes.length === 0 ? (
          <p
            className="text-xs text-muted-foreground"
            data-testid="text-peer-doc-review-ack-mutes-empty"
          >
            {emptyMsg}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table
              className="w-full text-xs"
              data-testid="list-peer-doc-review-ack-mutes"
            >
              <thead className="text-muted-foreground">
                <tr className={isRtl ? "text-right" : "text-left"}>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                    {colPartner}
                  </th>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                    {colMutedAt}
                  </th>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1">
                    <span className="sr-only">{colAction}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {mutes.map((m) => {
                  const label =
                    m.organizationName?.trim() ||
                    m.partnerName?.trim() ||
                    m.partnerEmail?.trim() ||
                    m.partnerId;
                  return (
                    <tr
                      key={m.partnerId}
                      className="border-t"
                      data-testid={`peer-doc-review-ack-mute-row-${m.partnerId}`}
                    >
                      <td
                        className="py-1.5 pr-3 text-foreground"
                        data-testid={`text-peer-doc-review-ack-mute-partner-${m.partnerId}`}
                      >
                        <div className="font-medium">{label}</div>
                        {m.partnerEmail && m.partnerEmail !== label && (
                          <div className="text-[11px] text-muted-foreground">
                            {m.partnerEmail}
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 pr-3 text-muted-foreground whitespace-nowrap">
                        {formatTimestamp(m.mutedAt, isRtl)}
                      </td>
                      <td className="py-1.5 text-end">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleUnmute(m.partnerId)}
                          disabled={unmuteMut.isPending}
                          data-testid={`button-unmute-peer-doc-review-ack-${m.partnerId}`}
                        >
                          {unmuteLabel}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Settings() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: me } = useGetMe();
  const role = (me as any)?.role;
  const isAdmin = role === "super_admin" || role === "org_admin";
  // Per-partner peer-doc-review-ack mute is gated by `users:read`,
  // which only `super_admin` carries. Non-super admins still see the
  // global `peer_doc_review_ack` toggle but not the mutes list.
  const isSuperAdmin = role === "super_admin";

  // Pulled out of the URL once on mount so the auto-mute deep link
  // from the peer-doc-review-ack email can be processed by the
  // PeerDocReviewAckMutesList. Cleared from `window.location` on first
  // read so a hard refresh doesn't re-fire the mute.
  const [pendingMutePartnerId, setPendingMutePartnerId] = React.useState<
    string | null
  >(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("mutePartner");
    if (!raw) return null;
    return raw.trim() || null;
  });
  React.useEffect(() => {
    if (!pendingMutePartnerId) return;
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has("mutePartner")) return;
    params.delete("mutePartner");
    const search = params.toString();
    const newUrl = `${window.location.pathname}${
      search ? `?${search}` : ""
    }${window.location.hash}`;
    window.history.replaceState({}, "", newUrl);
  }, [pendingMutePartnerId]);

  const { data, isLoading, error } = useGetMyNotificationPreferences();
  const mut = useUpdateMyNotificationPreferences();

  const [optimistic, setOptimistic] = React.useState<Record<string, boolean>>({});
  const merged: Record<string, boolean> = { ...(data?.preferences ?? {}), ...optimistic };

  const copy = isRtl ? COPY_AR : COPY_EN;
  const auditCopy = isRtl ? AUDIT_EVENT_COPY_AR : AUDIT_EVENT_COPY_EN;
  const heading = isRtl ? "إعدادات الإشعارات" : "Notification settings";
  const subheading = isRtl
    ? "اختر إشعارات البريد الإلكتروني التي ترغب في استلامها كمسؤول."
    : "Choose which admin email notifications you want to receive.";
  const noteOptOut = isRtl
    ? "كل الإشعارات مفعّلة افتراضيًا. أوقف ما لا تريد."
    : "All alerts are on by default. Switch off anything you don't want.";
  const errorMsg = isRtl ? "تعذّر تحميل التفضيلات." : "Could not load preferences.";
  const savedMsg = isRtl ? "تم حفظ التفضيلات." : "Preferences saved.";
  const failMsg = isRtl ? "تعذّر حفظ التفضيل. حاول مرة أخرى." : "Could not save that preference. Try again.";
  const auditHeading = isRtl ? "أحداث التدقيق المشترك بها" : "Audit events I want emailed about";
  const auditHint = isRtl
    ? "اختر بدقة الإجراءات الحساسة التي تنتج عنها رسالة بريد. تعمل عند تفعيل تنبيهات التدقيق أعلاه."
    : "Pick exactly which sensitive actions trigger an email. Active when the Audit alerts toggle above is on.";
  const muteAllLabel = isRtl ? "كتم الكل" : "Mute all";
  const enableAllLabel = isRtl ? "تفعيل الكل" : "Enable all";

  const types: AdminNotificationType[] = ((data?.types ?? [
    "partner_registration",
    "partner_approval",
    "case_escalation",
    "audit_alert",
    "delivery_failure",
    "partner_no_documents",
    "partner_one_document",
    "partner_one_doc_expiring",
  ]) as AdminNotificationType[]).filter(
    (t): t is AdminNotificationType => (copy as Record<string, Copy | undefined>)[t] !== undefined,
  );

  // The canonical list of high-risk audit events (codes + bilingual labels and
  // descriptions) is provided by the API so this page does not have to keep
  // its own copy in sync with the server. Until the request resolves we
  // simply render no per-event toggles rather than guessing at a list that
  // may already be stale.
  const auditEvents: HighRiskAuditEvent[] = data?.auditAlertEvents ?? [];

  const isEnabled = (t: AdminNotificationType) => merged[t] !== false;
  const isAuditEventEnabled = (action: HighRiskAuditAction) =>
    merged[auditKey(action)] !== false;
  const auditMasterOn = isEnabled("audit_alert");
  const enabledAuditEventCount = auditEvents.filter((e) =>
    isAuditEventEnabled(e.action),
  ).length;
  const allAuditEventsOn = enabledAuditEventCount === auditEvents.length;
  const allAuditEventsOff = enabledAuditEventCount === 0;

  const persistChange = (key: string, next: boolean) => {
    setOptimistic((prev) => ({ ...prev, [key]: next }));
    mut.mutate(
      { data: { [key]: next } },
      {
        onSuccess: (resp: NotificationPreferencesResponse) => {
          qc.setQueryData(getGetMyNotificationPreferencesQueryKey(), resp);
          setOptimistic((prev) => {
            const { [key]: _omit, ...rest } = prev;
            return rest;
          });
          toast({ title: savedMsg });
        },
        onError: () => {
          setOptimistic((prev) => {
            const { [key]: _omit, ...rest } = prev;
            return rest;
          });
          toast({ title: failMsg, variant: "destructive" });
        },
      },
    );
  };

  const persistBulkAuditEvents = (next: boolean) => {
    const updates: Record<string, boolean> = {};
    for (const event of auditEvents) {
      updates[auditKey(event.action)] = next;
    }
    const keys = Object.keys(updates);
    setOptimistic((prev) => ({ ...prev, ...updates }));
    mut.mutate(
      { data: updates },
      {
        onSuccess: (resp: NotificationPreferencesResponse) => {
          qc.setQueryData(getGetMyNotificationPreferencesQueryKey(), resp);
          setOptimistic((prev) => {
            const rest = { ...prev };
            for (const k of keys) delete rest[k];
            return rest;
          });
          toast({ title: savedMsg });
        },
        onError: () => {
          setOptimistic((prev) => {
            const rest = { ...prev };
            for (const k of keys) delete rest[k];
            return rest;
          });
          toast({ title: failMsg, variant: "destructive" });
        },
      },
    );
  };

  const handleToggle = (t: AdminNotificationType, next: boolean) => persistChange(t, next);
  const handleAuditEventToggle = (e: HighRiskAuditAction, next: boolean) =>
    persistChange(auditKey(e), next);

  const { data: adminSettings } = useGetAdminSettings({
    query: {
      enabled: isAdmin,
      queryKey: getGetAdminSettingsQueryKey(),
    },
  });
  const { data: cleanupStatus } = useGetEmailHistoryCleanupStatus(undefined, {
    query: {
      enabled: isAdmin,
      queryKey: getGetEmailHistoryCleanupStatusQueryKey(),
    },
  });
  const updateAdminSettings = useUpdateAdminSettings();
  const runCleanup = useRunEmailHistoryCleanup();
  const onRunCleanup = () => {
    runCleanup.mutate(
      { data: {} },
      {
        onSuccess: (resp) => {
          qc.invalidateQueries({ queryKey: getGetAdminSettingsQueryKey() });
          qc.invalidateQueries({
            queryKey: getGetEmailHistoryCleanupStatusQueryKey().slice(0, 1),
          });
          const deleted = resp.deleted ?? 0;
          toast({
            title: isRtl ? "تمّ تشغيل التنظيف" : "Cleanup ran",
            description: isRtl
              ? `تمّ حذف ${deleted} سجلًا.`
              : `Removed ${deleted} record${deleted === 1 ? "" : "s"}.`,
          });
        },
        onError: () => {
          toast({
            title: isRtl ? "تعذّر تشغيل التنظيف" : "Could not run cleanup",
            description: isRtl
              ? "حدث خطأ أثناء تشغيل التنظيف."
              : "Something went wrong running the cleanup.",
            variant: "destructive",
          });
        },
      },
    );
  };
  const retentionDefault = (adminSettings as any)?.emailHistoryRetentionDays ?? 90;
  const retentionMin = (adminSettings as any)?.minEmailHistoryRetentionDays ?? 7;
  const retentionMax = (adminSettings as any)?.maxEmailHistoryRetentionDays ?? 3650;
  const [retentionInput, setRetentionInput] = React.useState<string>(
    String(retentionDefault),
  );
  React.useEffect(() => {
    if (adminSettings) {
      setRetentionInput(String((adminSettings as any).emailHistoryRetentionDays));
    }
  }, [adminSettings]);
  const retentionDirty =
    retentionInput.trim() !== "" &&
    Number(retentionInput) !== retentionDefault &&
    Number.isInteger(Number(retentionInput));

  const onSaveRetention = () => {
    const days = Number(retentionInput);
    if (!Number.isInteger(days) || days < retentionMin || days > retentionMax) {
      toast({
        title: isRtl ? "قيمة غير صالحة" : "Invalid value",
        description: isRtl
          ? `الرجاء إدخال عدد أيام بين ${retentionMin} و${retentionMax}.`
          : `Please enter a number of days between ${retentionMin} and ${retentionMax}.`,
        variant: "destructive",
      });
      return;
    }
    updateAdminSettings.mutate(
      { data: { emailHistoryRetentionDays: days } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getGetAdminSettingsQueryKey() });
          toast({
            title: isRtl ? "تم حفظ الإعداد" : "Setting saved",
            description: isRtl
              ? `سيتمّ الاحتفاظ بسجلّ البريد لمدة ${days} يومًا.`
              : `Email send history will be kept for ${days} days.`,
          });
        },
        onError: () => {
          toast({
            title: isRtl ? "تعذّر الحفظ" : "Could not save",
            description: isRtl
              ? "حدث خطأ أثناء تحديث الإعداد."
              : "Something went wrong updating the setting.",
            variant: "destructive",
          });
        },
      },
    );
  };

  return (
    <DashboardLayout>
      <div className="max-w-2xl space-y-6">
        <header>
          <h1 className="text-2xl font-bold">{heading}</h1>
          <p className="text-sm text-muted-foreground mt-1">{subheading}</p>
        </header>

        <div className="bg-card border rounded-xl divide-y">
          {isLoading && (
            <div className="p-6 text-sm text-muted-foreground">
              {isRtl ? "جارٍ التحميل…" : "Loading…"}
            </div>
          )}
          {error && (
            <div className="p-6 text-sm text-destructive">{errorMsg}</div>
          )}
          {!isLoading && !error &&
            types.map((t) => {
              const c = copy[t];
              if (!c) return null;
              const enabled = isEnabled(t);
              return (
                <div key={t} className="flex items-start justify-between gap-4 p-5">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">{c.title}</div>
                    <div className="text-xs text-muted-foreground mt-1">{c.description}</div>
                  </div>
                  <Switch
                    checked={enabled}
                    onCheckedChange={(v) => handleToggle(t, v)}
                    aria-label={c.title}
                    data-testid={`switch-notify-${t}`}
                  />
                </div>
              );
            })}
        </div>

        {!isLoading && !error && (
          <div
            className={`bg-card border rounded-xl ${auditMasterOn ? "" : "opacity-60"}`}
            data-testid="audit-event-subscriptions"
          >
            <div className="p-5 border-b flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">{auditHeading}</div>
                <div className="text-xs text-muted-foreground mt-1">{auditHint}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => persistBulkAuditEvents(false)}
                  disabled={!auditMasterOn || mut.isPending || allAuditEventsOff}
                  data-testid="audit-events-mute-all"
                >
                  {muteAllLabel}
                </Button>
                <Button
                  size="sm"
                  onClick={() => persistBulkAuditEvents(true)}
                  disabled={!auditMasterOn || mut.isPending || allAuditEventsOn}
                  data-testid="audit-events-enable-all"
                >
                  {enableAllLabel}
                </Button>
              </div>
            </div>
            <div className="divide-y">
              {auditEvents.map((event) => {
                // Prefer the bilingual copy bundled with the API response so
                // newly-added server-side events render with friendly labels
                // even before this page ships an updated translation. Fall
                // back to the page's own copy table if the API response is
                // somehow missing strings.
                const fallback = (auditCopy as Record<string, Copy | undefined>)[event.action];
                const title = isRtl
                  ? event.labelAr || fallback?.title || event.action
                  : event.labelEn || fallback?.title || event.action;
                const description = isRtl
                  ? event.descriptionAr || fallback?.description || ""
                  : event.descriptionEn || fallback?.description || "";
                const enabled = isAuditEventEnabled(event.action);
                return (
                  <div key={event.action} className="flex items-start justify-between gap-4 p-5">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium">{title}</div>
                      <div className="text-xs text-muted-foreground mt-1">{description}</div>
                    </div>
                    <Switch
                      checked={enabled}
                      disabled={!auditMasterOn}
                      onCheckedChange={(v) => handleAuditEventToggle(event.action, v)}
                      aria-label={title}
                      data-testid={`switch-audit-${event.action}`}
                    />
                  </div>
                );
              })}
            </div>
            {isAdmin && (
              <RecentAuditAlerts
                isRtl={isRtl}
                auditCopy={auditCopy}
                windowDaysFallback={7}
              />
            )}
          </div>
        )}

        {!isLoading && !error && isSuperAdmin && (
          <PeerDocReviewAckMutesList
            isRtl={isRtl}
            pendingPartnerId={pendingMutePartnerId}
            onPendingHandled={() => setPendingMutePartnerId(null)}
          />
        )}

        <p className="text-xs text-muted-foreground">{noteOptOut}</p>

        {isAdmin && (
          <div className="bg-card border rounded-xl p-6">
            <h2 className="font-semibold text-foreground mb-1">
              {isRtl ? "احتفاظ بسجلّ إرسال البريد" : "Email send history retention"}
            </h2>
            <p className="text-sm text-muted-foreground mb-4">
              {isRtl
                ? `يتمّ تنظيف سجلّ إرسال البريد تلقائيًا بعد عدد الأيام المحدّد (بين ${retentionMin} و${retentionMax}).`
                : `The email send history is automatically pruned after the configured number of days (between ${retentionMin} and ${retentionMax}).`}
            </p>
            <div className="flex items-end gap-3">
              <div className="flex-1 max-w-[160px]">
                <label
                  htmlFor="email-history-retention-days"
                  className="block text-xs text-muted-foreground mb-1"
                >
                  {isRtl ? "عدد الأيام" : "Days"}
                </label>
                <Input
                  id="email-history-retention-days"
                  type="number"
                  min={retentionMin}
                  max={retentionMax}
                  step={1}
                  value={retentionInput}
                  onChange={(e) => setRetentionInput(e.target.value)}
                  data-testid="input-email-history-retention-days"
                />
              </div>
              <Button
                onClick={onSaveRetention}
                disabled={!retentionDirty || updateAdminSettings.isPending}
                data-testid="button-save-email-history-retention"
              >
                {isRtl ? "حفظ" : "Save"}
              </Button>
            </div>
            <CleanupRunSummary
              isRtl={isRtl}
              lastRunAt={adminSettings?.lastEmailHistoryCleanupAt ?? null}
              lastDeleted={adminSettings?.lastEmailHistoryCleanupDeleted ?? null}
              lastRetentionDays={
                adminSettings?.lastEmailHistoryCleanupRetentionDays ?? null
              }
            />
            <RecentCleanupRuns isRtl={isRtl} />
            <div className="mt-4 flex items-center gap-3">
              <Button
                onClick={onRunCleanup}
                disabled={runCleanup.isPending}
                variant="outline"
                data-testid="button-run-email-history-cleanup"
              >
                {runCleanup.isPending
                  ? isRtl
                    ? "جارٍ التشغيل…"
                    : "Running…"
                  : isRtl
                    ? "تشغيل التنظيف الآن"
                    : "Run cleanup now"}
              </Button>
              <p className="text-xs text-muted-foreground">
                {isRtl
                  ? "يحذف فورًا السجلّات الأقدم من نافذة الاحتفاظ ويُسجَّل الإجراء في سجلّ النشاط."
                  : "Immediately removes records older than the retention window. The action is recorded in the activity log."}
              </p>
            </div>
          </div>
        )}

        {isAdmin && (
          <div
            id="abandoned-upload-cleanup-card"
            className="bg-card border rounded-xl p-6 scroll-mt-24"
            data-testid="abandoned-upload-cleanup-card"
          >
            <h2 className="font-semibold text-foreground mb-1">
              {isRtl
                ? "تنظيف الملفات المرفوعة المهجورة"
                : "Abandoned upload cleanup"}
            </h2>
            <p className="text-sm text-muted-foreground mb-2">
              {isRtl
                ? "يتمّ تشغيل المهمّة تلقائيًا كل بضع ساعات لحذف الملفات المرفوعة وغير المرتبطة بأي شريك."
                : "This job runs automatically every few hours to remove uploaded files that aren't attached to any partner."}
            </p>
            <RunAbandonedUploadCleanupButton isRtl={isRtl} />
            <RecentAbandonedUploadCleanupRuns isRtl={isRtl} />
          </div>
        )}

        {isAdmin && <PartnerDocReviewAckCleanupCard isRtl={isRtl} />}
      </div>
    </DashboardLayout>
  );
}

function PartnerDocReviewAckCleanupCard({ isRtl }: { isRtl: boolean }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading, isError } = useGetPartnerDocReviewAckCleanupLastRun(
    {
      query: {
        queryKey: getGetPartnerDocReviewAckCleanupLastRunQueryKey(),
      },
    },
  );
  const { data: adminSettings } = useGetAdminSettings({
    query: {
      queryKey: getGetAdminSettingsQueryKey(),
    },
  });
  const updateAdminSettings = useUpdateAdminSettings();
  const runCleanup = useRunPartnerDocReviewAckCleanup();

  const retentionMin =
    adminSettings?.minPartnerDocReviewAckRetentionDays ?? 1;
  const retentionMax =
    adminSettings?.maxPartnerDocReviewAckRetentionDays ?? 3650;
  const retentionDefault =
    adminSettings?.partnerDocReviewAckRetentionDays ?? 60;
  const [retentionInput, setRetentionInput] = React.useState<string>(
    String(retentionDefault),
  );
  React.useEffect(() => {
    if (adminSettings) {
      setRetentionInput(
        String(adminSettings.partnerDocReviewAckRetentionDays),
      );
    }
  }, [adminSettings]);
  const retentionDirty =
    retentionInput.trim() !== "" &&
    Number(retentionInput) !== retentionDefault &&
    Number.isInteger(Number(retentionInput));

  const onSaveRetention = () => {
    const days = Number(retentionInput);
    if (!Number.isInteger(days) || days < retentionMin || days > retentionMax) {
      toast({
        title: isRtl ? "قيمة غير صالحة" : "Invalid value",
        description: isRtl
          ? `الرجاء إدخال عدد أيام بين ${retentionMin} و${retentionMax}.`
          : `Please enter a number of days between ${retentionMin} and ${retentionMax}.`,
        variant: "destructive",
      });
      return;
    }
    updateAdminSettings.mutate(
      { data: { partnerDocReviewAckRetentionDays: days } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getGetAdminSettingsQueryKey() });
          qc.invalidateQueries({
            queryKey: getGetPartnerDocReviewAckCleanupLastRunQueryKey(),
          });
          toast({
            title: isRtl ? "تم حفظ الإعداد" : "Setting saved",
            description: isRtl
              ? `سيتمّ الاحتفاظ بإقرارات مراجعة الوثائق لمدة ${days} يومًا.`
              : `Document review acknowledgements will be kept for ${days} day${days === 1 ? "" : "s"}.`,
          });
        },
        onError: () => {
          toast({
            title: isRtl ? "تعذّر الحفظ" : "Could not save",
            description: isRtl
              ? "حدث خطأ أثناء تحديث الإعداد."
              : "Something went wrong updating the setting.",
            variant: "destructive",
          });
        },
      },
    );
  };

  const onRun = () => {
    runCleanup.mutate(
      { data: {} },
      {
        onSuccess: (resp) => {
          qc.invalidateQueries({
            queryKey: getGetPartnerDocReviewAckCleanupLastRunQueryKey(),
          });
          // The recent-runs table lives below; refresh it so the manual run
          // we just triggered shows up immediately. Slice to the operation
          // prefix so paginated/filtered query variants are all invalidated.
          qc.invalidateQueries({
            queryKey:
              getGetPartnerDocReviewAckCleanupRecentRunsQueryKey().slice(0, 1),
          });
          const deleted = resp?.deleted ?? 0;
          toast({
            title: isRtl ? "تمّ تشغيل التنظيف" : "Cleanup ran",
            description: isRtl
              ? `تمّ حذف ${deleted} سجلًا.`
              : `Removed ${deleted} record${deleted === 1 ? "" : "s"}.`,
          });
        },
        onError: () => {
          toast({
            title: isRtl ? "تعذّر تشغيل التنظيف" : "Could not run cleanup",
            description: isRtl
              ? "حدث خطأ أثناء تشغيل التنظيف."
              : "Something went wrong running the cleanup.",
            variant: "destructive",
          });
        },
      },
    );
  };

  const heading = isRtl
    ? "تنظيف إقرارات مراجعة وثائق الشركاء"
    : "Document review acknowledgement cleanup";
  const description = isRtl
    ? `يتمّ تشغيل المهمّة تلقائيًا مرّة في اليوم لحذف صفوف إقرارات مراجعة الوثائق الأقدم من نافذة الاحتفاظ المحدّدة (بين ${retentionMin} و${retentionMax} يومًا).`
    : `This job runs automatically once a day to remove document review acknowledgement rows older than the configured retention window (between ${retentionMin} and ${retentionMax} days).`;
  const summaryHeading = isRtl ? "آخر تنظيف" : "Last cleanup run";
  const neverRun = isRtl
    ? "لم يتمّ تشغيل وظيفة التنظيف بعد. يجري تشغيلها يوميًا."
    : "The cleanup job hasn't run yet. It runs once a day.";
  const ranLabel = isRtl ? "تم التشغيل" : "Ran";
  const deletedLabel = isRtl ? "السجلات المحذوفة" : "Records removed";
  const retentionLabel = isRtl
    ? "نافذة الاحتفاظ المستخدَمة"
    : "Retention window used";
  const daysSuffix = (n: number) =>
    isRtl ? `${n} يومًا` : `${n} day${n === 1 ? "" : "s"}`;
  const records = (n: number) =>
    isRtl ? `${n} سجلًا` : `${n} record${n === 1 ? "" : "s"}`;

  return (
    <div
      className="bg-card border rounded-xl p-6"
      data-testid="partner-doc-review-ack-cleanup-card"
    >
      <h2 className="font-semibold text-foreground mb-1">{heading}</h2>
      <p className="text-sm text-muted-foreground mb-3">{description}</p>
      <div className="mb-4 flex items-end gap-3">
        <div className="flex-1 max-w-[160px]">
          <label
            htmlFor="partner-doc-review-ack-retention-days"
            className="block text-xs text-muted-foreground mb-1"
          >
            {isRtl ? "عدد الأيام" : "Days"}
          </label>
          <Input
            id="partner-doc-review-ack-retention-days"
            type="number"
            min={retentionMin}
            max={retentionMax}
            step={1}
            value={retentionInput}
            onChange={(e) => setRetentionInput(e.target.value)}
            data-testid="input-partner-doc-review-ack-retention-days"
          />
        </div>
        <Button
          onClick={onSaveRetention}
          disabled={!retentionDirty || updateAdminSettings.isPending}
          data-testid="button-save-partner-doc-review-ack-retention"
        >
          {isRtl ? "حفظ" : "Save"}
        </Button>
      </div>
      <div className="mb-3 flex items-center gap-3">
        <Button
          onClick={onRun}
          disabled={runCleanup.isPending}
          variant="outline"
          size="sm"
          data-testid="button-run-partner-doc-review-ack-cleanup"
        >
          {runCleanup.isPending
            ? isRtl
              ? "جارٍ التشغيل…"
              : "Running…"
            : isRtl
              ? "تشغيل التنظيف الآن"
              : "Run cleanup now"}
        </Button>
        <p className="text-xs text-muted-foreground">
          {isRtl
            ? "يحذف فورًا الصفوف الأقدم من نافذة الاحتفاظ ويُسجَّل الإجراء في سجلّ النشاط."
            : "Immediately removes rows older than the retention window. The action is recorded in the activity log."}
        </p>
      </div>
      <div
        className="mt-3 border-t pt-4 text-sm"
        data-testid="partner-doc-review-ack-cleanup-summary"
      >
        <div className="font-medium text-foreground mb-2">{summaryHeading}</div>
        {isLoading ? (
          <p className="text-xs text-muted-foreground">
            {isRtl ? "جارٍ التحميل…" : "Loading…"}
          </p>
        ) : isError ? (
          <p className="text-xs text-destructive">
            {isRtl
              ? "تعذّر تحميل آخر تشغيل."
              : "Could not load the last run."}
          </p>
        ) : !data?.ranAt ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">{neverRun}</p>
            {data?.retentionDays != null && (
              <p
                className="text-xs text-muted-foreground"
                data-testid="text-partner-doc-review-ack-cleanup-current-retention-days"
              >
                {isRtl
                  ? `نافذة الاحتفاظ الحالية: ${daysSuffix(data.retentionDays)}.`
                  : `Current retention window: ${daysSuffix(data.retentionDays)}.`}
              </p>
            )}
          </div>
        ) : (
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <div>
              <dt className="uppercase tracking-wide text-[10px]">
                {ranLabel}
              </dt>
              <dd
                className="text-sm text-foreground mt-0.5"
                data-testid="text-partner-doc-review-ack-cleanup-last-at"
              >
                {formatTimestamp(data.ranAt, isRtl)}
              </dd>
            </div>
            <div>
              <dt className="uppercase tracking-wide text-[10px]">
                {deletedLabel}
              </dt>
              <dd
                className="text-sm text-foreground mt-0.5"
                data-testid="text-partner-doc-review-ack-cleanup-last-deleted"
              >
                {records(data.deleted ?? 0)}
              </dd>
            </div>
            <div>
              <dt className="uppercase tracking-wide text-[10px]">
                {retentionLabel}
              </dt>
              <dd
                className="text-sm text-foreground mt-0.5"
                data-testid="text-partner-doc-review-ack-cleanup-last-retention-days"
              >
                {daysSuffix(data.retentionDays)}
              </dd>
            </div>
          </dl>
        )}
      </div>
      <RecentPartnerDocReviewAckCleanupRuns isRtl={isRtl} />
    </div>
  );
}

function RecentPartnerDocReviewAckCleanupRuns({
  isRtl,
}: {
  isRtl: boolean;
}) {
  const initialFilters = React.useRef<StoredCleanupFilters>(
    loadStoredPartnerDocReviewAckCleanupFilters(),
  ).current;
  const [pageCount, setPageCount] = React.useState(1);
  const [sourceFilter, setSourceFilter] = React.useState<CleanupSourceFilter>(
    initialFilters.source,
  );
  const [startDateInput, setStartDateInput] = React.useState<string>(
    initialFilters.dateFrom,
  );
  const [endDateInput, setEndDateInput] = React.useState<string>(
    initialFilters.dateTo,
  );
  const limit = pageCount * RECENT_CLEANUP_PAGE_SIZE;

  const startDateIso = React.useMemo(() => {
    if (!startDateInput) return undefined;
    const d = new Date(`${startDateInput}T00:00:00`);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }, [startDateInput]);
  const endDateIso = React.useMemo(() => {
    if (!endDateInput) return undefined;
    const d = new Date(`${endDateInput}T23:59:59.999`);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }, [endDateInput]);

  const queryParams: {
    limit: number;
    offset: number;
    source: CleanupSourceFilter;
    startDate?: string;
    endDate?: string;
  } = { limit, offset: 0, source: sourceFilter };
  if (startDateIso) queryParams.startDate = startDateIso;
  if (endDateIso) queryParams.endDate = endDateIso;

  React.useEffect(() => {
    setPageCount(1);
  }, [sourceFilter, startDateInput, endDateInput]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        PARTNER_DOC_REVIEW_ACK_CLEANUP_FILTER_STORAGE_KEY,
        JSON.stringify({
          source: sourceFilter,
          dateFrom: startDateInput,
          dateTo: endDateInput,
        } satisfies StoredCleanupFilters),
      );
    } catch {
      // ignore storage errors (quota, private mode, etc.)
    }
  }, [sourceFilter, startDateInput, endDateInput]);

  const { data, isLoading, isFetching, isError } =
    useGetPartnerDocReviewAckCleanupRecentRuns(queryParams, {
      query: {
        queryKey:
          getGetPartnerDocReviewAckCleanupRecentRunsQueryKey(queryParams),
      },
    });

  const heading = isRtl ? "آخر عمليات التنظيف" : "Recent runs";
  const filterSourceLabel = isRtl ? "المصدر" : "Source";
  const filterStartLabel = isRtl ? "من تاريخ" : "From";
  const filterEndLabel = isRtl ? "إلى تاريخ" : "To";
  const filterClearLabel = isRtl ? "مسح الفلاتر" : "Clear filters";
  const sourceAllLabel = isRtl ? "الكل" : "All";
  const sourceScheduledLabel = isRtl ? "مجدوَل" : "Scheduled";
  const sourceManualLabel = isRtl ? "يدوي" : "Manual";
  const filtersDirty =
    sourceFilter !== "all" || startDateInput !== "" || endDateInput !== "";
  const hasDateFilter = startDateInput !== "" || endDateInput !== "";

  const nearestRun = data?.nearestRun ?? null;
  const daysSinceNearest = React.useMemo(() => {
    if (!nearestRun?.ranAt) return null;
    const t = new Date(nearestRun.ranAt).getTime();
    if (Number.isNaN(t)) return null;
    const diffMs = Date.now() - t;
    return Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
  }, [nearestRun]);

  const empty = buildEmptyCopy({
    isRtl,
    sourceFilter,
    hasDateFilter,
    nearestRun,
    daysSinceNearest,
  });
  const errorMsg = isRtl
    ? "تعذّر تحميل سجلّ عمليات التنظيف."
    : "Could not load the cleanup history.";
  const loading = isRtl ? "جارٍ التحميل…" : "Loading…";
  const showMore = isRtl ? "عرض المزيد" : "Show more";
  const systemLabel = isRtl ? "النظام (مجدوَل)" : "System (scheduled)";
  const manualSuffix = isRtl ? "(يدوي)" : "(manual)";
  const colWhen = isRtl ? "متى" : "When";
  const colSource = isRtl ? "المصدر" : "Source";
  const colDeleted = isRtl ? "محذوفة" : "Removed";
  const colRetention = isRtl ? "نافذة الاحتفاظ" : "Retention";
  const daysSuffix = (n: number) =>
    isRtl ? `${n} يومًا` : `${n} day${n === 1 ? "" : "s"}`;
  const showingLabel = (shown: number, total: number) =>
    isRtl ? `يعرض ${shown} من ${total}` : `Showing ${shown} of ${total}`;

  const rows: PartnerDocReviewAckCleanupRun[] = data?.recentRuns ?? [];
  const total = data?.recentRunsTotal ?? rows.length;
  const canShowMore = rows.length < total;

  return (
    <div
      className="mt-5 border-t pt-4 text-sm"
      data-testid="partner-doc-review-ack-cleanup-recent-runs"
    >
      <div className="font-medium text-foreground mb-2">{heading}</div>
      <div
        className="mb-3 flex flex-wrap items-end gap-3"
        data-testid="partner-doc-review-ack-cleanup-filters"
      >
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          <span className="uppercase tracking-wide text-[10px]">
            {filterSourceLabel}
          </span>
          <select
            value={sourceFilter}
            onChange={(e) =>
              setSourceFilter(e.target.value as CleanupSourceFilter)
            }
            className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            data-testid="select-partner-doc-review-ack-cleanup-source-filter"
          >
            <option value="all">{sourceAllLabel}</option>
            <option value="scheduled">{sourceScheduledLabel}</option>
            <option value="manual">{sourceManualLabel}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          <span className="uppercase tracking-wide text-[10px]">
            {filterStartLabel}
          </span>
          <Input
            type="date"
            value={startDateInput}
            onChange={(e) => setStartDateInput(e.target.value)}
            className="h-8 w-40 text-xs"
            data-testid="input-partner-doc-review-ack-cleanup-start-date"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          <span className="uppercase tracking-wide text-[10px]">
            {filterEndLabel}
          </span>
          <Input
            type="date"
            value={endDateInput}
            onChange={(e) => setEndDateInput(e.target.value)}
            className="h-8 w-40 text-xs"
            data-testid="input-partner-doc-review-ack-cleanup-end-date"
          />
        </label>
        {filtersDirty && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setSourceFilter("all");
              setStartDateInput("");
              setEndDateInput("");
            }}
            data-testid="button-partner-doc-review-ack-cleanup-clear-filters"
          >
            {filterClearLabel}
          </Button>
        )}
      </div>
      {isLoading ? (
        <p className="text-xs text-muted-foreground">{loading}</p>
      ) : isError ? (
        <p
          className="text-xs text-destructive"
          data-testid="text-partner-doc-review-ack-cleanup-recent-error"
        >
          {errorMsg}
        </p>
      ) : rows.length === 0 ? (
        <p
          className="text-xs text-muted-foreground"
          data-testid="text-partner-doc-review-ack-cleanup-recent-empty"
        >
          {empty}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table
              className="w-full text-xs"
              data-testid="list-partner-doc-review-ack-cleanup-recent-runs"
            >
              <thead className="text-muted-foreground">
                <tr className={isRtl ? "text-right" : "text-left"}>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                    {colWhen}
                  </th>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                    {colSource}
                  </th>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1 pr-3">
                    {colDeleted}
                  </th>
                  <th className="font-normal uppercase tracking-wide text-[10px] py-1">
                    {colRetention}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((run, idx) => {
                  const source =
                    run.source === "manual"
                      ? `${run.actorName ?? ""} ${manualSuffix}`.trim()
                      : systemLabel;
                  return (
                    <tr
                      key={`${run.id}-${idx}`}
                      className="border-t"
                      data-testid={`partner-doc-review-ack-cleanup-run-row-${idx}`}
                    >
                      <td
                        className="py-1.5 pr-3 text-foreground"
                        data-testid={`text-partner-doc-review-ack-cleanup-run-when-${idx}`}
                      >
                        {formatTimestamp(run.ranAt, isRtl)}
                      </td>
                      <td
                        className="py-1.5 pr-3 text-foreground"
                        data-testid={`text-partner-doc-review-ack-cleanup-run-source-${idx}`}
                      >
                        {source}
                      </td>
                      <td
                        className="py-1.5 pr-3 text-muted-foreground"
                        data-testid={`text-partner-doc-review-ack-cleanup-run-deleted-${idx}`}
                      >
                        {run.deleted}
                      </td>
                      <td
                        className="py-1.5 text-muted-foreground"
                        data-testid={`text-partner-doc-review-ack-cleanup-run-retention-${idx}`}
                      >
                        {daysSuffix(run.retentionDays)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <p
              className="text-[11px] text-muted-foreground"
              data-testid="text-partner-doc-review-ack-cleanup-recent-count"
            >
              {showingLabel(rows.length, total)}
            </p>
            {canShowMore && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPageCount((n) => n + 1)}
                disabled={isFetching}
                data-testid="button-partner-doc-review-ack-cleanup-show-more"
              >
                {isFetching ? loading : showMore}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
