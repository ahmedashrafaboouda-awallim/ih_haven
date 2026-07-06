import React from "react";
import { Link, useLocation } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  useListMyAuditAlerts,
  useGetMyNotificationPreferences,
  useGetMe,
  type HighRiskAuditEvent,
  type RecentAuditAlert,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, ArrowLeft } from "lucide-react";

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

function formatDateInput(value: string | Date | null): string {
  if (!value) return "";
  try {
    const d = typeof value === "string" ? new Date(value) : value;
    return d.toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

const ADMIN_ROLES = new Set(["super_admin", "org_admin"]);

const PAGE_SIZE = 25;

export default function AuditAlerts() {
  const { isRtl } = useLanguage();
  const [, setLocation] = useLocation();

  const { data: me, isLoading: meLoading } = useGetMe();

  React.useEffect(() => {
    if (meLoading) return;
    if (!me) {
      setLocation("/login");
      return;
    }
    if (!ADMIN_ROLES.has((me as { role?: string }).role ?? "")) {
      setLocation("/dashboard");
    }
  }, [me, meLoading, setLocation]);

  const [page, setPage] = React.useState(1);
  const [actionFilter, setActionFilter] = React.useState<string>("");
  const [dateFrom, setDateFrom] = React.useState<string>("");
  const [dateTo, setDateTo] = React.useState<string>("");

  const [pendingAction, setPendingAction] = React.useState<string>("");
  const [pendingDateFrom, setPendingDateFrom] = React.useState<string>("");
  const [pendingDateTo, setPendingDateTo] = React.useState<string>("");

  const { data: prefsData } = useGetMyNotificationPreferences();
  const events: HighRiskAuditEvent[] = prefsData?.auditAlertEvents ?? [];

  const params = {
    page,
    pageSize: PAGE_SIZE,
    ...(actionFilter ? { action: actionFilter } : {}),
    ...(dateFrom ? { dateFrom: new Date(dateFrom).toISOString() } : {}),
    ...(dateTo
      ? {
          dateTo: new Date(
            dateTo + "T23:59:59.999Z",
          ).toISOString(),
        }
      : {}),
  };

  const { data, isLoading, isError } = useListMyAuditAlerts(params);

  const alerts: RecentAuditAlert[] = data?.alerts ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;

  const labelForAction = (action: string): string => {
    const event = events.find((e) => e.action === action);
    if (event) return isRtl ? event.labelAr : event.labelEn;
    return action;
  };

  function applyFilters() {
    setPage(1);
    setActionFilter(pendingAction);
    setDateFrom(pendingDateFrom);
    setDateTo(pendingDateTo);
  }

  function clearFilters() {
    setPage(1);
    setActionFilter("");
    setDateFrom("");
    setDateTo("");
    setPendingAction("");
    setPendingDateFrom("");
    setPendingDateTo("");
  }

  const hasActiveFilters = !!(actionFilter || dateFrom || dateTo);

  const heading = isRtl ? "سجل تنبيهات التدقيق" : "Audit Alert History";
  const subheading = isRtl
    ? "جميع رسائل تنبيه التدقيق التي أُرسلت إليك، مرتّبةً من الأحدث إلى الأقدم."
    : "Every audit-alert email you've received, newest first.";
  const backLabel = isRtl ? "العودة إلى الإعدادات" : "Back to Settings";
  const filterHeading = isRtl ? "تصفية" : "Filters";
  const labelAction = isRtl ? "نوع الحدث" : "Event type";
  const labelAllActions = isRtl ? "جميع الأحداث" : "All events";
  const labelDateFrom = isRtl ? "من تاريخ" : "From";
  const labelDateTo = isRtl ? "إلى تاريخ" : "To";
  const applyLabel = isRtl ? "تطبيق" : "Apply";
  const clearLabel = isRtl ? "مسح" : "Clear";
  const colWhen = isRtl ? "متى" : "When";
  const colEvent = isRtl ? "الحدث" : "Event";
  const colSubject = isRtl ? "الموضوع" : "Subject";
  const colLang = isRtl ? "اللغة" : "Language";
  const loadingMsg = isRtl ? "جارٍ التحميل…" : "Loading…";
  const errorMsg = isRtl
    ? "تعذّر تحميل سجل التنبيهات."
    : "Could not load alert history.";
  const emptyMsg = isRtl
    ? "لا توجد تنبيهات تطابق المرشّحات المختارة."
    : "No alerts match the selected filters.";
  const prevLabel = isRtl ? "السابق" : "Previous";
  const nextLabel = isRtl ? "التالي" : "Next";
  const pageLabel = (current: number, total: number) =>
    isRtl ? `الصفحة ${current} من ${total}` : `Page ${current} of ${total}`;
  const totalLabel = (n: number) =>
    isRtl ? `${n} تنبيه في المجموع` : `${n} alert${n === 1 ? "" : "s"} total`;

  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/settings">
            <Button
              variant="ghost"
              size="sm"
              className="gap-1 text-muted-foreground"
              data-testid="btn-back-to-settings"
            >
              {isRtl ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ArrowLeft className="h-4 w-4" />
              )}
              {backLabel}
            </Button>
          </Link>
        </div>

        <div>
          <h1 className="text-2xl font-bold" data-testid="heading-audit-alerts-history">
            {heading}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">{subheading}</p>
        </div>

        <div
          className="bg-card border rounded-xl p-5 space-y-4"
          data-testid="audit-alerts-filters"
        >
          <div className="text-sm font-medium">{filterHeading}</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1">
              <label
                className="text-xs text-muted-foreground"
                htmlFor="filter-action"
              >
                {labelAction}
              </label>
              <select
                id="filter-action"
                className="border rounded-md px-2 py-1.5 text-sm bg-background"
                value={pendingAction}
                onChange={(e) => setPendingAction(e.target.value)}
                data-testid="select-filter-action"
              >
                <option value="">{labelAllActions}</option>
                {events.map((e) => (
                  <option key={e.action} value={e.action}>
                    {isRtl ? e.labelAr : e.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label
                className="text-xs text-muted-foreground"
                htmlFor="filter-date-from"
              >
                {labelDateFrom}
              </label>
              <input
                id="filter-date-from"
                type="date"
                className="border rounded-md px-2 py-1.5 text-sm bg-background"
                value={pendingDateFrom}
                onChange={(e) => setPendingDateFrom(e.target.value)}
                data-testid="input-filter-date-from"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                className="text-xs text-muted-foreground"
                htmlFor="filter-date-to"
              >
                {labelDateTo}
              </label>
              <input
                id="filter-date-to"
                type="date"
                className="border rounded-md px-2 py-1.5 text-sm bg-background"
                value={pendingDateTo}
                onChange={(e) => setPendingDateTo(e.target.value)}
                data-testid="input-filter-date-to"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={applyFilters}
              data-testid="btn-apply-filters"
            >
              {applyLabel}
            </Button>
            {(hasActiveFilters ||
              pendingAction ||
              pendingDateFrom ||
              pendingDateTo) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={clearFilters}
                data-testid="btn-clear-filters"
              >
                {clearLabel}
              </Button>
            )}
            {hasActiveFilters && (
              <span className="text-xs text-muted-foreground">
                {isRtl ? "الفلاتر نشطة" : "Filters active"}
              </span>
            )}
          </div>
        </div>

        <div
          className="bg-card border rounded-xl"
          data-testid="audit-alerts-table-section"
        >
          {isLoading ? (
            <p
              className="p-5 text-sm text-muted-foreground"
              data-testid="text-audit-alerts-loading"
            >
              {loadingMsg}
            </p>
          ) : isError ? (
            <p
              className="p-5 text-sm text-destructive"
              data-testid="text-audit-alerts-error"
            >
              {errorMsg}
            </p>
          ) : alerts.length === 0 ? (
            <p
              className="p-5 text-sm text-muted-foreground"
              data-testid="text-audit-alerts-empty"
            >
              {emptyMsg}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table
                className="w-full text-sm"
                data-testid="table-audit-alerts"
              >
                <thead className="border-b text-muted-foreground">
                  <tr className={isRtl ? "text-right" : "text-left"}>
                    <th className="font-normal uppercase tracking-wide text-[10px] px-4 py-3">
                      {colWhen}
                    </th>
                    <th className="font-normal uppercase tracking-wide text-[10px] px-4 py-3">
                      {colEvent}
                    </th>
                    <th className="font-normal uppercase tracking-wide text-[10px] px-4 py-3">
                      {colSubject}
                    </th>
                    <th className="font-normal uppercase tracking-wide text-[10px] px-4 py-3">
                      {colLang}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {alerts.map((alert, idx) => (
                    <tr
                      key={alert.id}
                      className="border-b last:border-0 hover:bg-muted/30 transition-colors"
                      data-testid={`audit-alert-row-${idx}`}
                    >
                      <td
                        className="px-4 py-3 text-foreground whitespace-nowrap"
                        data-testid={`text-audit-alert-when-${idx}`}
                      >
                        {formatTimestamp(alert.sentAt, isRtl)}
                      </td>
                      <td
                        className="px-4 py-3"
                        data-testid={`text-audit-alert-event-${idx}`}
                      >
                        <Badge
                          variant="secondary"
                          className="font-mono text-xs"
                          title={alert.action}
                        >
                          {labelForAction(alert.action)}
                        </Badge>
                      </td>
                      <td
                        className="px-4 py-3 text-muted-foreground"
                        data-testid={`text-audit-alert-subject-${idx}`}
                      >
                        {alert.subject}
                      </td>
                      <td
                        className="px-4 py-3 text-muted-foreground text-xs uppercase"
                        data-testid={`text-audit-alert-lang-${idx}`}
                      >
                        {alert.language}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {!isLoading && !isError && (
          <div
            className="flex items-center justify-between gap-4 text-sm"
            data-testid="audit-alerts-pagination"
          >
            <span className="text-muted-foreground text-xs">
              {totalLabel(total)}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                data-testid="btn-prev-page"
              >
                {isRtl ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
                {prevLabel}
              </Button>
              <span
                className="text-xs text-muted-foreground"
                data-testid="text-pagination-info"
              >
                {pageLabel(page, totalPages)}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                data-testid="btn-next-page"
              >
                {nextLabel}
                {isRtl ? (
                  <ChevronLeft className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
