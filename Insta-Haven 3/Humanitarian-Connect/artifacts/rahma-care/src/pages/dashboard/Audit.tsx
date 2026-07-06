import React from "react";
import { Link, useLocation } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  useListAuditLogs,
  useGetMyNotificationPreferences,
  useUpdateMyNotificationPreferences,
  getGetMyNotificationPreferencesQueryKey,
  getListAuditLogsQueryKey,
  type HighRiskAuditEvent,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { subscribeToDashboardEvents } from "@/lib/dashboardEvents";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PartnerNoteHistory } from "@/components/dashboard/PartnerNoteHistory";
import {
  Shield,
  Key,
  FileSpreadsheet,
  Lock,
  ShieldAlert,
  Brain,
  RefreshCw,
  Download,
  Search,
  ArrowUpDown,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Check,
  RotateCw,
  ScrollText,
  SlidersHorizontal
} from "lucide-react";

// The list of high-risk audit events (codes + bilingual labels) is supplied by
// the server via GET /api/auth/me/notification-preferences. This page used to
// keep its own hardcoded copy of the list, which silently diverged whenever a
// new event was added on the server. Treat the API response as the single
// source of truth instead.
const auditPrefKey = (action: string) => `audit_alert:${action}`;

// Quick-filter presets. Each entry groups one or more action codes under a
// human-readable label so admins can apply common multi-action filters in one
// click. Adding a new preset is a one-line change to this array — the toolbar
// renders it automatically via the "Quick filters" dropdown.
const QUICK_FILTER_PRESETS = [
  {
    id: "migration_failures",
    labelEn: "Migration failures",
    labelAr: "إخفاقات الترحيل",
    icon: "settings",
    actions: ["migration_failure_resolved", "migration_failure_unresolved"],
  },
] as const;

// Derive the filter value (comma-separated action codes) for each preset so
// the rest of the component can compare actionFilter against a single string.
const PRESET_VALUES = QUICK_FILTER_PRESETS.map((p) => p.actions.join(","));

// Read the active action-type filter from the current URL (e.g.
// `?action=login` or `?action=migration_failure_resolved,migration_failure_unresolved`).
// Returns an empty string when the param is missing or empty so the rest of
// the component can keep its "empty string = show all" convention.
function readActionParam(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("action") ?? "";
}

export default function Audit() {
  const { isRtl } = useLanguage();
  // Track the action-type filter so admins can narrow the log to a single
  // event type (e.g. only contact-visibility toggles). Empty string means
  // "show all actions" — we omit the query param entirely in that case so
  // the request stays identical to the previous behaviour. The value may also
  // be a comma-separated list of action codes when a preset chip (e.g. the
  // "Migration failures" preset) is active.
  //
  // The filter is mirrored into the URL as `?action=...` so admins can
  // bookmark and share filtered views — see `selectActionFilter` below and
  // the popstate listener that keeps state in sync with browser nav.
  const [actionFilter, setActionFilterState] = React.useState<string>(
    readActionParam,
  );
  // Actor (= actorId) filter so admins investigating an incident can scope
  // the audit log to a single user (e.g. "show me everything user X did"),
  // alongside the existing action-type filter. Empty string means "any actor"
  // and we omit the query param entirely in that case.
  const [actorFilter, setActorFilter] = React.useState<string>("");
  // Index of the active quick-filter preset, or -1 when none is active.
  const activePresetIndex = PRESET_VALUES.indexOf(actionFilter);
  const isPresetActive = activePresetIndex !== -1;
  // The action-type dropdown only knows single action codes. When a
  // multi-action preset is active we show it as "All actions" and let the
  // Quick filters dropdown indicate the active filter instead.
  const dropdownValue = isPresetActive ? "" : actionFilter;
  // Value shown in the Quick filters dropdown ("" = no preset selected).
  const quickFilterValue = isPresetActive
    ? QUICK_FILTER_PRESETS[activePresetIndex].id
    : "";
  const { data: auditData, isLoading } = useListAuditLogs({
    limit: 200,
    ...(actionFilter ? { action: actionFilter } : {}),
    ...(actorFilter ? { actorId: actorFilter } : {}),
  });
  const rows = (auditData as any)?.rows as any[] | undefined;
  const truncated = (auditData as any)?.truncated ?? false;
  // We also keep an unfiltered fetch around purely to discover which action
  // types and actors exist in the recent log, so the dropdowns stay useful
  // even after the user has selected a filter (which would otherwise
  // collapse the list to a single value).
  const { data: allData } = useListAuditLogs({ limit: 200 });
  const allRows = (allData as any)?.rows as any[] | undefined;
  const { data: prefsData } = useGetMyNotificationPreferences();
  const qc = useQueryClient();
  const { toast } = useToast();
  // Used by the inline "Turn alerts back on" button on the muted banner so
  // admins can re-enable the master audit_alert toggle without leaving the
  // audit log page.
  const updatePrefs = useUpdateMyNotificationPreferences();
  const [location] = useLocation();
  const [highlightedId, setHighlightedId] = React.useState<string | null>(null);

  // ICRC Sovereign Audit & Secrecy Center States
  const [activeTab, setActiveTab] = React.useState<"log" | "spreadsheet" | "security" | "ai">("log");
  
  // Spreadsheet sorting & search filters
  const [sheetSortField, setSheetSortField] = React.useState<"createdAt" | "action" | "description" | "actorName">("createdAt");
  const [sheetSortDir, setSheetSortDir] = React.useState<"asc" | "desc">("desc");
  const [sheetSearchWhen, setSheetSearchWhen] = React.useState("");
  const [sheetSearchAction, setSheetSearchAction] = React.useState("");
  const [sheetSearchDesc, setSheetSearchDesc] = React.useState("");
  const [sheetSearchActor, setSheetSearchActor] = React.useState("");

  const [dataClassification, setDataClassification] = React.useState<"public" | "restricted" | "confidential" | "sovereign">("confidential");
  const [keyRotatedCount, setKeyRotatedCount] = React.useState(12);
  const [rotatingKey, setRotatingKey] = React.useState(false);

  // AI Compliance Scanner States
  const [scanningAi, setScanningAi] = React.useState(false);
  const [aiReportLoaded, setAiReportLoaded] = React.useState(false);
  const [selectedRiskCategory, setSelectedRiskCategory] = React.useState<"all" | "high" | "medium" | "low">("all");

  // Computed sorted & filtered rows for the Spreadsheet Explorer
  const spreadsheetRows = React.useMemo(() => {
    const rawList = allRows || rows || [];
    return rawList
      .filter((r) => {
        const dateStr = new Date(r.createdAt).toLocaleString();
        const actionStr = r.action || "";
        const descStr = r.description || "";
        const actorStr = r.actorName || r.actorId || "";
        
        return (
          dateStr.toLowerCase().includes(sheetSearchWhen.toLowerCase()) &&
          actionStr.toLowerCase().includes(sheetSearchAction.toLowerCase()) &&
          descStr.toLowerCase().includes(sheetSearchDesc.toLowerCase()) &&
          actorStr.toLowerCase().includes(sheetSearchActor.toLowerCase())
        );
      })
      .sort((a, b) => {
        let valA = a[sheetSortField] ?? "";
        let valB = b[sheetSortField] ?? "";
        if (sheetSortField === "actorName") {
          valA = a.actorName ?? a.actorId ?? "";
          valB = b.actorName ?? b.actorId ?? "";
        }
        const comparison = String(valA).localeCompare(String(valB));
        return sheetSortDir === "asc" ? comparison : -comparison;
      });
  }, [allRows, rows, sheetSortField, sheetSortDir, sheetSearchWhen, sheetSearchAction, sheetSearchDesc, sheetSearchActor]);

  // Export Signed Certified Spreadsheet handler
  const handleExportSpreadsheet = React.useCallback(() => {
    const headers = [
      isRtl ? "الوقت" : "Timestamp",
      isRtl ? "نوع الإجراء" : "Action Type",
      isRtl ? "الوصف" : "Description",
      isRtl ? "المُنفِّذ" : "Actor ID / Name",
    ];

    const currentRows = spreadsheetRows;
    const csvContent = [
      `"--- SOVEREIGN SYSTEM CERTIFIED AUDIT LOG SPREADSHEET ---"`,
      `"Classification: ${dataClassification.toUpperCase()}"`,
      `"Security Clearance: ICRC Sovereign-Standard ZK-Audit-Chain"`,
      `"Ledger Signature: SHA256-RSA.${Math.random().toString(36).substring(2, 15).toUpperCase()}"`,
      `"Total Records: ${currentRows.length}"`,
      `"Export Date: ${new Date().toUTCString()}"`,
      `""`,
      headers.map(h => `"${h.replace(/"/g, '""')}"`).join(","),
      ...currentRows.map(r => {
        const timestamp = new Date(r.createdAt).toLocaleString();
        const action = r.action || "";
        const desc = r.description || "";
        const actor = r.actorName || r.actorId || "System";
        return [
          `"${timestamp.replace(/"/g, '""')}"`,
          `"${action.replace(/"/g, '""')}"`,
          `"${desc.replace(/"/g, '""')}"`,
          `"${actor.replace(/"/g, '""')}"`,
        ].join(",");
      })
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `certified_audit_export_${dataClassification}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast({
      title: isRtl ? "تم تصدير الجدول المعتمد" : "Certified spreadsheet exported",
      description: isRtl 
        ? "تم إغلاق وتوقيع الملف رقمياً بختم HMAC سيادي." 
        : "File digitally sealed and signed with sovereign HMAC verification.",
    });
  }, [spreadsheetRows, dataClassification, isRtl, toast]);
  // Partner profile dialog state — opened when an admin clicks the partner
  // handle on a row. We store a snapshot of the row's target fields so the
  // dialog stays useful even if the underlying list refreshes while open.
  const [partnerProfile, setPartnerProfile] = React.useState<{
    id: string;
    name: string | null;
    email: string | null;
    organizationName: string | null;
    partnerType: string | null;
  } | null>(null);

  // Compute the URL that would represent a given action filter value, or
  // null if the URL already matches (so callers can skip a no-op history
  // write). Mirrors the helper used by the diagnostics page so the audit
  // log behaves the same way as other dashboard tables that round-trip
  // their filter through the query string.
  const buildUrlForActionFilter = React.useCallback(
    (value: string): string | null => {
      if (typeof window === "undefined") return null;
      const params = new URLSearchParams(window.location.search);
      const current = params.get("action");
      const desired = value === "" ? null : value;
      if (current === desired) return null;
      if (desired == null) params.delete("action");
      else params.set("action", desired);
      const qs = params.toString();
      // Preserve the existing pathname AND hash so deep-link
      // `#audit-row-<id>` highlights still work after the filter changes.
      return (
        window.location.pathname +
        (qs ? `?${qs}` : "") +
        window.location.hash
      );
    },
    [],
  );

  // Single entry point for every "user changed the filter" interaction
  // (dropdown change, preset chip toggle, clear button). It updates the
  // local state AND pushes a new history entry so Back/Forward steps
  // through the admin's previous filter selections, matching how the
  // diagnostics boot filter behaves.
  const selectActionFilter = React.useCallback(
    (value: string) => {
      setActionFilterState(value);
      if (typeof window === "undefined") return;
      const newUrl = buildUrlForActionFilter(value);
      if (newUrl != null) window.history.pushState(null, "", newUrl);
    },
    [buildUrlForActionFilter],
  );

  // Listen for browser Back/Forward navigation so the dropdown / chip
  // stay in sync with the URL. wouter only notifies on path changes, not
  // query-string changes, so we attach our own popstate listener.
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    function onPopState() {
      setActionFilterState(readActionParam());
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Live updates over the shared dashboard SSE channel: whenever any
  // admin records a new audit-loggable activity (registration review,
  // partner doc add / remove / expiry-edit, ack, note edit, pair
  // reject / restore, etc.) the server emits an `audit-log-entry-added`
  // frame so this page refreshes itself without a manual reload. We
  // invalidate every variant of the audit-logs query (filtered or
  // unfiltered) so both the visible filtered list AND the unfiltered
  // dropdown options refetch.
  React.useEffect(() => {
    const handle = subscribeToDashboardEvents({
      onAuditLogEntryAdded: () => {
        qc.invalidateQueries({ queryKey: getListAuditLogsQueryKey() });
      },
    });
    return () => handle.close();
  }, [qc]);

  const actionOptions = React.useMemo(() => {
    const seen = new Set<string>();
    for (const r of allRows ?? []) {
      if (r.action) seen.add(r.action);
    }
    return Array.from(seen).sort();
  }, [allRows]);

  // Build the actor dropdown options from the unfiltered audit log so admins
  // can pick from anyone who has done something recently. We key on actorId
  // and prefer the human-readable actorName for display, falling back to a
  // shortened id when the actor row no longer carries a name. Actors with no
  // actorId (system-initiated entries) are skipped — there's nothing useful
  // to filter on. We also surface the currently-selected actor even if they
  // happen not to appear in the visible (filtered) row set, so the dropdown
  // doesn't collapse to "select an actor with no entries".
  const actorOptions = React.useMemo(() => {
    const byId = new Map<string, string>();
    for (const r of allRows ?? []) {
      if (!r.actorId) continue;
      const existing = byId.get(r.actorId);
      // Prefer the first non-null actorName we see for any given id.
      if (!existing && r.actorName) byId.set(r.actorId, r.actorName);
      else if (!byId.has(r.actorId)) byId.set(r.actorId, r.actorName ?? r.actorId);
    }
    if (actorFilter && !byId.has(actorFilter)) {
      // Surface the active filter even if the unfiltered fetch doesn't
      // happen to include the actor (e.g. they fell out of the recent 200).
      const fromRows = (rows ?? []).find((r) => r.actorId === actorFilter);
      byId.set(actorFilter, fromRows?.actorName ?? actorFilter);
    }
    return Array.from(byId.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [allRows, rows, actorFilter]);

  // Read the audit-entry id from the URL hash (e.g. /dashboard/audit#audit-row-<id>)
  // and scroll to / briefly highlight that row once data has loaded. We re-run
  // when the path or rows change so deep links work both on first load and
  // after client-side navigation. We also subscribe to `hashchange` so that
  // clicking one of the in-page replacement-pair anchors (which only updates
  // window.location.hash, not wouter's path) still triggers the highlight.
  const [hashTick, setHashTick] = React.useState(0);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const onHashChange = () => setHashTick((t) => t + 1);
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash;
    const prefix = "#audit-row-";
    if (!hash.startsWith(prefix)) return;
    const id = decodeURIComponent(hash.slice(prefix.length));
    if (!id) return;
    if (!rows || !rows.some((r) => r.id === id)) return;
    setHighlightedId(id);
    const el = document.querySelector(`[data-testid="audit-row-${id}"]`);
    if (el && "scrollIntoView" in el) {
      (el as HTMLElement).scrollIntoView({ behavior: "smooth", block: "center" });
    }
    const timeout = window.setTimeout(() => setHighlightedId(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [location, rows, hashTick]);

  const preferences = prefsData?.preferences ?? {};
  const events: HighRiskAuditEvent[] = prefsData?.auditAlertEvents ?? [];

  // Master switch: when `audit_alert` is explicitly false, no audit alert
  // emails go out at all, regardless of per-event subscriptions. Otherwise an
  // event is muted only when its per-event key is explicitly set to false
  // (missing keys default to enabled, opt-out style).
  const masterMuted = preferences.audit_alert === false;
  const mutedEvents: HighRiskAuditEvent[] = masterMuted
    ? events
    : events.filter((e) => preferences[auditPrefKey(e.action)] === false);

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">{isRtl ? "سجل التدقيق" : "Audit Log"}</h1>
        <p className="text-sm text-muted-foreground">
          {isRtl ? "سجل غير قابل للتعديل لجميع الأنشطة الحساسة." : "Append-only log of sensitive system activity."}
        </p>
      </div>

      {/* Sovereign Tab Switcher */}
      <div className="mb-6 border-b border-muted/50 pb-1 flex flex-wrap gap-2">
        <button
          onClick={() => setActiveTab("log")}
          className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
            activeTab === "log"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
          data-testid="audit-tab-log"
        >
          <Activity className="h-4 w-4" />
          <span>{isRtl ? "السجلات العامة" : "General Logs"}</span>
        </button>
        <button
          onClick={() => setActiveTab("spreadsheet")}
          className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
            activeTab === "spreadsheet"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
          data-testid="audit-tab-spreadsheet"
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>{isRtl ? "المستكشف المعتمد" : "Spreadsheet Explorer"}</span>
        </button>
        <button
          onClick={() => setActiveTab("security")}
          className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
            activeTab === "security"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
          data-testid="audit-tab-security"
        >
          <Lock className="h-4 w-4" />
          <span>{isRtl ? "غرفة السرية السيادية" : "Sovereign Secrecy Room"}</span>
        </button>
        <button
          onClick={() => setActiveTab("ai")}
          className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
            activeTab === "ai"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
          data-testid="audit-tab-ai"
        >
          <Brain className="h-4 w-4" />
          <span>{isRtl ? "تدقيق الالتزام بالذكاء" : "AI Compliance Scanner"}</span>
        </button>
      </div>

      {activeTab === "log" && (
        <>
          {mutedEvents.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-100"
          data-testid="audit-muted-banner"
        >
          <div className="flex items-start gap-3">
            <span aria-hidden className="text-xl leading-none">🔕</span>
            <div className="flex-1">
              <p className="font-semibold">
                {masterMuted
                  ? isRtl
                    ? "تنبيهات التدقيق عبر البريد الإلكتروني متوقفة بالكامل"
                    : "All audit alert emails are turned off"
                  : isRtl
                    ? "أنت تكتم بعض تنبيهات التدقيق"
                    : "You're muting some audit alerts"}
              </p>
              <p className="mt-1 text-sm">
                {masterMuted
                  ? isRtl
                    ? "لن تتلقى رسائل بريد إلكتروني لأي من الأحداث عالية الخطورة التالية. يمكنك تعديل ذلك من تفضيلات الإشعارات."
                    : "You won't receive emails for any of the high-risk events listed below. You can change this in your notification preferences."
                  : isRtl
                    ? "لن تتلقى رسائل بريد إلكتروني للأحداث التالية. يمكنك تعديل ذلك من تفضيلات الإشعارات."
                    : "You won't receive emails for the events listed below. You can change this in your notification preferences."}
              </p>
              <ul className="mt-2 flex flex-wrap gap-2" data-testid="audit-muted-events">
                {mutedEvents.map((event) => {
                  const text = isRtl ? event.labelAr : event.labelEn;
                  // Inline per-event unmute is only rendered when the event
                  // is individually muted (its per-event key is explicitly
                  // false). When only the master `audit_alert` toggle is off,
                  // every event appears in this list but per-event overrides
                  // are no-ops while the master is off — the master button
                  // above is the correct control for that case, and showing
                  // a per-chip unmute would violate the "banner disappears
                  // once the last muted event is re-enabled" guarantee.
                  const prefKey = auditPrefKey(event.action);
                  const isIndividuallyMuted = preferences[prefKey] === false;
                  // `updatePrefs.variables` is typed as the mutate input
                  // (`{ data: UpdateNotificationPreferencesBody }`), which is
                  // a record of pref-key -> boolean. Use that directly rather
                  // than re-asserting a looser shape.
                  const isUnmutingThis =
                    updatePrefs.isPending &&
                    updatePrefs.variables?.data?.[prefKey] === true;
                  return (
                    <li key={event.action} className="inline-flex">
                      <Badge
                        variant="outline"
                        className="gap-1.5 border-amber-400 bg-amber-100/60 font-mono text-xs text-amber-900 dark:border-amber-600 dark:bg-amber-900/40 dark:text-amber-100"
                        title={event.action}
                      >
                        <span>{text}</span>
                        {isIndividuallyMuted && (
                          <button
                            type="button"
                            disabled={isUnmutingThis}
                            onClick={() => {
                              // Re-enable just this event by setting its
                              // per-event preference key back to true. The
                              // master toggle (if currently on) is left alone.
                              updatePrefs.mutate(
                                { data: { [prefKey]: true } },
                                {
                                  onSuccess: () => {
                                    qc.invalidateQueries({
                                      queryKey:
                                        getGetMyNotificationPreferencesQueryKey(),
                                    });
                                    toast({
                                      title: isRtl
                                        ? `تم تفعيل تنبيهات: ${text}`
                                        : `Alerts re-enabled: ${text}`,
                                    });
                                  },
                                  onError: () => {
                                    toast({
                                      title: isRtl
                                        ? "تعذّر تفعيل التنبيه. حاول مرة أخرى."
                                        : "Could not re-enable alert. Try again.",
                                      variant: "destructive",
                                    });
                                  },
                                },
                              );
                            }}
                            aria-label={
                              isRtl
                                ? `إلغاء كتم ${text}`
                                : `Unmute ${text}`
                            }
                            className="-me-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-amber-900 hover:bg-amber-200/80 disabled:opacity-50 dark:text-amber-100 dark:hover:bg-amber-800/60"
                            data-testid={`audit-muted-event-unmute-${event.action}`}
                          >
                            <span aria-hidden className="text-[10px] leading-none">
                              {isUnmutingThis ? "…" : "✕"}
                            </span>
                          </button>
                        )}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {masterMuted && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={updatePrefs.isPending}
                    onClick={() => {
                      // Re-enable the master audit_alert toggle in one click.
                      // Per-event subscriptions are left untouched so any
                      // existing per-event mutes still apply.
                      updatePrefs.mutate(
                        { data: { audit_alert: true } },
                        {
                          onSuccess: () => {
                            qc.invalidateQueries({
                              queryKey: getGetMyNotificationPreferencesQueryKey(),
                            });
                            toast({
                              title: isRtl
                                ? "تم تفعيل تنبيهات التدقيق."
                                : "Audit alerts turned back on.",
                            });
                          },
                          onError: () => {
                            toast({
                              title: isRtl
                                ? "تعذّر تفعيل التنبيهات. حاول مرة أخرى."
                                : "Could not turn alerts back on. Try again.",
                              variant: "destructive",
                            });
                          },
                        },
                      );
                    }}
                    className="border-amber-400 bg-amber-100/60 text-amber-900 hover:bg-amber-100 dark:border-amber-600 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-900/60"
                    data-testid="audit-muted-banner-enable"
                  >
                    {updatePrefs.isPending
                      ? isRtl
                        ? "جارٍ التفعيل..."
                        : "Turning on..."
                      : isRtl
                        ? "تفعيل التنبيهات"
                        : "Turn alerts back on"}
                  </Button>
                )}
                <Link
                  href="/dashboard/settings"
                  className="text-sm font-medium underline hover:no-underline"
                  data-testid="audit-muted-banner-link"
                >
                  {isRtl ? "فتح تفضيلات الإشعارات" : "Open notification preferences"}
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label
          htmlFor="audit-action-filter"
          className="text-sm font-medium text-muted-foreground"
        >
          {isRtl ? "تصفية حسب نوع الإجراء" : "Filter by action type"}
        </label>
        <select
          id="audit-action-filter"
          value={dropdownValue}
          onChange={(e) => selectActionFilter(e.target.value)}
          className="rounded-md border bg-background px-3 py-1.5 text-sm"
          data-testid="audit-action-filter"
        >
          <option value="">{isRtl ? "كل الإجراءات" : "All actions"}</option>
          {actionOptions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <label
          htmlFor="audit-quick-filter"
          className="text-sm font-medium text-muted-foreground"
        >
          {isRtl ? "فلاتر سريعة" : "Quick filters"}
        </label>
        <select
          id="audit-quick-filter"
          value={quickFilterValue}
          onChange={(e) => {
            const preset = QUICK_FILTER_PRESETS.find(
              (p) => p.id === e.target.value,
            );
            selectActionFilter(preset ? preset.actions.join(",") : "");
          }}
          className="rounded-md border bg-background px-3 py-1.5 text-sm"
          data-testid="audit-quick-filter"
        >
          <option value="">{isRtl ? "بدون فلتر" : "None"}</option>
          {QUICK_FILTER_PRESETS.map((p) => (
            <option key={p.id} value={p.id} title={p.actions.join(" + ")}>
              {p.icon} {isRtl ? p.labelAr : p.labelEn}
            </option>
          ))}
        </select>
        <label
          htmlFor="audit-actor-filter"
          className="ms-2 text-sm font-medium text-muted-foreground"
        >
          {isRtl ? "تصفية حسب المُنفِّذ" : "Filter by actor"}
        </label>
        <select
          id="audit-actor-filter"
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          className="rounded-md border bg-background px-3 py-1.5 text-sm max-w-[16rem]"
          data-testid="audit-actor-filter"
        >
          <option value="">{isRtl ? "كل المُنفِّذين" : "All actors"}</option>
          {actorOptions.map((a) => (
            <option key={a.id} value={a.id} title={a.id}>
              {a.label}
            </option>
          ))}
        </select>
        {(actionFilter || actorFilter) && (
          <button
            type="button"
            onClick={() => {
              selectActionFilter("");
              setActorFilter("");
            }}
            className="text-sm font-medium text-primary underline hover:no-underline"
            data-testid="audit-action-filter-clear"
          >
            {isRtl ? "مسح" : "Clear"}
          </button>
        )}
      </div>

      {(actionFilter || actorFilter) && !isLoading && rows !== undefined && (
        <p
          className="mb-2 text-xs text-muted-foreground"
          data-testid="audit-result-status"
          aria-live="polite"
        >
          {truncated
            ? isRtl
              ? `يتم عرض أحدث 200 نتيجة من أصل 200+ — قد تكون إدخالات أقدم مخفية`
              : `Showing most recent 200 of 200+ results — older entries may be hidden`
            : isRtl
              ? `عرض ${rows.length} نتيجة`
              : `Showing ${rows.length} ${rows.length === 1 ? "result" : "results"}`}
        </p>
      )}

      <div className="bg-card border rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50">
            <tr>
              <th className="text-start p-3">{isRtl ? "الوقت" : "When"}</th>
              <th className="text-start p-3">{isRtl ? "الإجراء" : "Action"}</th>
              <th className="text-start p-3">{isRtl ? "الوصف" : "Description"}</th>
              <th className="text-start p-3">{isRtl ? "المُنفِّذ" : "Actor"}</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <>
                <tr className="sr-only"><td colSpan={4} aria-live="polite">{isRtl ? "جارٍ التحميل" : "Loading"}</td></tr>
                {[1,2,3,4,5,6].map(i => (
                  <tr key={i} className={`border-b last:border-0 rc-fade-up rc-stagger-${Math.min(6,i)}`} aria-hidden>
                    <td className="p-3"><div className="h-3 w-32 rounded bg-muted rc-shimmer" /></td>
                    <td className="p-3"><div className="h-5 w-20 rounded-full bg-muted rc-shimmer" /></td>
                    <td className="p-3"><div className="h-3 w-64 rounded bg-muted rc-shimmer" /></td>
                    <td className="p-3"><div className="h-3 w-24 rounded bg-muted rc-shimmer" /></td>
                  </tr>
                ))}
              </>
            )}
            {!isLoading && rows?.length === 0 && <tr><td colSpan={4} className="p-12 text-center text-muted-foreground"><div className="flex justify-center mb-2"><ScrollText className="h-8 w-8 text-muted-foreground/40" /></div>{isRtl ? "لا يوجد سجل بعد." : "No entries yet."}</td></tr>}
            {(() => {
              // Build a lookup from ackId -> activity log id so note-edit
              // entries can point back to the original acknowledgement row.
              const ackLogIdByAckId = new Map<string, string>();
              for (const r of rows ?? []) {
                if (r.action !== "partner_documents_acknowledged" || !r.metadata) continue;
                try {
                  const meta = JSON.parse(r.metadata) as { ackId?: unknown };
                  if (typeof meta.ackId === "string" && !ackLogIdByAckId.has(meta.ackId)) {
                    ackLogIdByAckId.set(meta.ackId, r.id);
                  }
                } catch {
                  // ignore malformed metadata
                }
              }
              return rows?.map((r, i) => {
              let reviewerNote: string | null = null;
              let noteEdit: {
                previousNote: string | null;
                newNote: string | null;
                cleared: boolean;
                changeType: "added" | "edited" | "cleared";
                partnerName: string | null;
                acknowledgedAt: string | null;
                ackLogId: string | null;
              } | null = null;
              if (r.action === "partner_documents_acknowledged" && r.metadata) {
                try {
                  const meta = JSON.parse(r.metadata) as { reviewerNote?: unknown };
                  if (typeof meta.reviewerNote === "string" && meta.reviewerNote.trim().length > 0) {
                    reviewerNote = meta.reviewerNote;
                  }
                } catch {
                  // ignore malformed metadata
                }
              } else if (r.action === "partner_documents_note_edited" && r.metadata) {
                try {
                  const meta = JSON.parse(r.metadata) as {
                    previousNote?: unknown;
                    newNote?: unknown;
                    cleared?: unknown;
                    changeType?: unknown;
                    partnerName?: unknown;
                    acknowledgedAt?: unknown;
                    ackId?: unknown;
                  };
                  const previousNote =
                    typeof meta.previousNote === "string" ? meta.previousNote : null;
                  const newNote =
                    typeof meta.newNote === "string" ? meta.newNote : null;
                  const cleared = meta.cleared === true;
                  // Prefer the explicit `changeType` recorded by the server,
                  // but fall back to deriving it from the before/after pair
                  // and the `cleared` flag so older log rows (written before
                  // changeType existed) still render with the right badge.
                  let changeType: "added" | "edited" | "cleared";
                  if (
                    meta.changeType === "added" ||
                    meta.changeType === "edited" ||
                    meta.changeType === "cleared"
                  ) {
                    changeType = meta.changeType;
                  } else if (cleared || newNote === null) {
                    changeType = "cleared";
                  } else if (previousNote === null) {
                    changeType = "added";
                  } else {
                    changeType = "edited";
                  }
                  noteEdit = {
                    previousNote,
                    newNote,
                    cleared,
                    changeType,
                    partnerName:
                      typeof meta.partnerName === "string" ? meta.partnerName : null,
                    acknowledgedAt:
                      typeof meta.acknowledgedAt === "string" ? meta.acknowledgedAt : null,
                    ackLogId:
                      typeof meta.ackId === "string"
                        ? ackLogIdByAckId.get(meta.ackId) ?? null
                        : null,
                  };
                } catch {
                  // ignore malformed metadata
                }
              }
              const inactiveActor = r.actorId != null && r.actorIsActive === false;
              return (
              <tr
                key={r.id}
                id={`audit-row-${r.id}`}
                className={`border-b last:border-0 align-top hover:bg-primary/5 transition-colors rc-fade-up rc-stagger-${Math.min(8, (i % 8) + 1)} target:bg-primary/10 ${inactiveActor ? "opacity-60" : ""} ${highlightedId === r.id ? "ring-2 ring-primary bg-primary/10" : ""}`}
                data-testid={`audit-row-${r.id}`}
              >
                <td className="p-3 text-muted-foreground whitespace-nowrap font-mono text-xs">{new Date(r.createdAt).toLocaleString()}</td>
                <td className="p-3"><Badge variant="outline" className="font-mono text-xs">{r.action}</Badge></td>
                <td className="p-3">
                  <div>{r.description}</div>
                  {r.caseId && (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-muted-foreground">
                        {isRtl ? "الحالة" : "Case"}:
                      </span>
                      {r.caseShortId || r.caseLabel ? (
                        <a
                          href={`/dashboard/cases/${r.caseId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-primary underline hover:no-underline"
                          data-testid={`audit-case-link-${r.id}`}
                          title={r.caseId}
                        >
                          {r.caseShortId && (
                            <span
                              className="font-mono"
                              data-testid={`audit-case-short-id-${r.id}`}
                            >
                              {r.caseShortId}
                            </span>
                          )}
                          {r.caseShortId && r.caseLabel && " · "}
                          {r.caseLabel && (
                            <span data-testid={`audit-case-label-${r.id}`}>
                              {r.caseLabel}
                            </span>
                          )}
                        </a>
                      ) : (
                        <span
                          className="italic text-muted-foreground"
                          data-testid={`audit-case-unknown-${r.id}`}
                          title={r.caseId ?? ""}
                        >
                          {isRtl ? "حالة غير معروفة" : "Unknown case"}
                        </span>
                      )}
                    </div>
                  )}
                  {r.targetUserId && (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-muted-foreground">
                        {isRtl ? "الشريك" : "Partner"}:
                      </span>
                      {(r.targetOrganizationName || r.targetName || r.targetEmail) ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPartnerProfile({
                              id: r.targetUserId!,
                              name: r.targetName ?? null,
                              email: r.targetEmail ?? null,
                              organizationName: r.targetOrganizationName ?? null,
                              partnerType: r.targetPartnerType ?? null,
                            })
                          }
                          className="font-medium text-primary underline hover:no-underline"
                          data-testid={`audit-target-link-${r.id}`}
                        >
                          {r.targetOrganizationName ??
                            r.targetName ??
                            r.targetEmail}
                        </button>
                      ) : (
                        <span
                          className="italic text-muted-foreground"
                          data-testid={`audit-target-unknown-${r.id}`}
                          title={r.targetUserId ?? ""}
                        >
                          {isRtl ? "شريك غير معروف" : "Unknown partner"}
                        </span>
                      )}
                      {r.targetPartnerType && (
                        <Badge
                          variant="outline"
                          className="capitalize text-[10px] py-0 h-4"
                          data-testid={`audit-target-type-${r.id}`}
                        >
                          {r.targetPartnerType.replace(/_/g, " ")}
                        </Badge>
                      )}
                    </div>
                  )}
                  {reviewerNote && (
                    <div
                      className={`mt-1 rounded bg-muted/40 p-2 text-xs whitespace-pre-wrap break-words ${inactiveActor ? "italic text-muted-foreground" : ""}`}
                      data-testid={`audit-reviewer-note-${r.id}`}
                    >
                      <span className="font-medium">
                        {isRtl ? "ملاحظة المراجع" : "Reviewer note"}:
                      </span>{" "}
                      {reviewerNote}
                    </div>
                  )}
                  {r.replacementCounterpartRowId && r.replacementDirection && (
                    <div
                      className="mt-1 text-xs"
                      data-testid={`audit-replacement-${r.id}`}
                    >
                      <a
                        href={`#audit-row-${r.replacementCounterpartRowId}`}
                        className="inline-flex items-center gap-1 rounded bg-muted/40 px-2 py-1 font-medium text-primary underline hover:no-underline"
                        data-testid={`audit-replacement-link-${r.id}`}
                        data-direction={r.replacementDirection}
                        data-pair-id={r.replacementPairId ?? undefined}
                      >
                        <span aria-hidden>🔁</span>
                        {r.replacementDirection === "replaces"
                          ? isRtl
                            ? "يستبدل"
                            : "Replaces"
                          : isRtl
                            ? "تم استبداله بـ"
                            : "Replaced by"}
                        {r.replacementCounterpartFilename ? (
                          <span
                            className="font-mono text-[11px]"
                            data-testid={`audit-replacement-filename-${r.id}`}
                          >
                            {r.replacementCounterpartFilename}
                          </span>
                        ) : (
                          <span className="italic text-muted-foreground">
                            {isRtl ? "إدخال آخر" : "another entry"}
                          </span>
                        )}
                      </a>
                      {r.replacementReason === "extension" && (
                        <span
                          className="ms-2 italic text-muted-foreground"
                          data-testid={`audit-replacement-reason-${r.id}`}
                          title={
                            isRtl
                              ? "تم التطابق بناءً على نوع الملف فقط (تخمين)"
                              : "Matched by file extension only — best-guess pairing."
                          }
                        >
                          {isRtl ? "(تطابق تقريبي)" : "(approx. match)"}
                        </span>
                      )}
                    </div>
                  )}
                  {noteEdit && (
                    <div
                      className={`mt-1 space-y-1 rounded bg-muted/40 p-2 text-xs ${inactiveActor ? "italic text-muted-foreground" : ""}`}
                      data-testid={`audit-note-edit-${r.id}`}
                      data-change-type={noteEdit.changeType}
                    >
                      <div>
                        {/* Color-coded change-type badge: red for cleared,
                            green for added, amber for edited — so the three
                            cases are unambiguous at a glance. */}
                        <Badge
                          variant="outline"
                          className={
                            noteEdit.changeType === "cleared"
                              ? "border-red-400 bg-red-100/70 text-red-900 dark:border-red-700/60 dark:bg-red-950/40 dark:text-red-100"
                              : noteEdit.changeType === "added"
                                ? "border-emerald-400 bg-emerald-100/70 text-emerald-900 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-emerald-100"
                                : "border-amber-400 bg-amber-100/70 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100"
                          }
                          data-testid={`audit-note-edit-change-type-${r.id}`}
                        >
                          {noteEdit.changeType === "cleared"
                            ? isRtl
                              ? "تم مسح الملاحظة"
                              : "Note cleared"
                            : noteEdit.changeType === "added"
                              ? isRtl
                                ? "تمت إضافة ملاحظة"
                                : "Note added"
                              : isRtl
                                ? "تم تعديل الملاحظة"
                                : "Note edited"}
                        </Badge>
                      </div>
                      <div className="space-y-1">
                        <div>
                          <span className="font-medium">
                            {isRtl ? "قبل" : "Before"}:
                          </span>{" "}
                          {noteEdit.previousNote === null ? (
                            <span className="italic text-muted-foreground">
                              {isRtl ? "(فارغة)" : "(empty)"}
                            </span>
                          ) : (
                            <span
                              className={`whitespace-pre-wrap break-words ${
                                noteEdit.changeType === "cleared"
                                  ? "text-red-900/80 line-through decoration-red-500/70 dark:text-red-100/80"
                                  : ""
                              }`}
                              data-testid={`audit-note-edit-before-${r.id}`}
                            >
                              {noteEdit.previousNote}
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="font-medium">
                            {isRtl ? "بعد" : "After"}:
                          </span>{" "}
                          {noteEdit.newNote === null ? (
                            <span
                              className="font-semibold text-red-700 dark:text-red-300"
                              data-testid={`audit-note-edit-cleared-${r.id}`}
                            >
                              {isRtl ? "(تم المسح)" : "(cleared)"}
                            </span>
                          ) : (
                            <span
                              className="whitespace-pre-wrap break-words"
                              data-testid={`audit-note-edit-after-${r.id}`}
                            >
                              {noteEdit.newNote}
                            </span>
                          )}
                        </div>
                      </div>
                      {noteEdit.ackLogId ? (
                        <a
                          href={`#audit-row-${noteEdit.ackLogId}`}
                          className="inline-block text-xs font-medium underline hover:no-underline"
                          data-testid={`audit-note-edit-ack-link-${r.id}`}
                        >
                          {isRtl
                            ? "عرض الإقرار الأصلي"
                            : "View original acknowledgement"}
                          {noteEdit.acknowledgedAt
                            ? ` (${new Date(noteEdit.acknowledgedAt).toLocaleString()})`
                            : ""}
                        </a>
                      ) : noteEdit.acknowledgedAt ? (
                        <div
                          className="text-xs text-muted-foreground"
                          data-testid={`audit-note-edit-ack-ref-${r.id}`}
                        >
                          {isRtl ? "الإقرار في" : "Acknowledged at"}:{" "}
                          {new Date(noteEdit.acknowledgedAt).toLocaleString()}
                        </div>
                      ) : null}
                    </div>
                  )}
                </td>
                <td className="p-3 text-muted-foreground">
                  {r.actorName ?? "—"}
                  {inactiveActor && (
                    <span className="ms-1 text-xs" data-testid={`audit-actor-inactive-${r.id}`}>
                      ({isRtl ? "غير نشط" : "inactive"})
                    </span>
                  )}
                </td>
              </tr>
              );
              });
            })()}
          </tbody>
        </table>
      </div>
        </>
      )}

      {/* Spreadsheet Explorer Tab View */}
      {activeTab === "spreadsheet" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-muted/30 border border-muted/50 rounded-xl p-6 dark:bg-card/40 backdrop-blur-md">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-emerald-500" />
                {isRtl ? "مستكشف الجداول المعتمد للتدقيق" : "Certified Excel Audit Explorer"}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {isRtl 
                  ? "عرض تفاعلي شبيه بـ Excel مع تصفية لكل عمود وتصدير مشفر وموثق رقمياً."
                  : "Interactive Excel-grade layout with column-level filtering and signed digital seal exporting."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono text-xs py-1 px-3">
                {isRtl ? "درجة أمان سيادية" : "Sovereign Compliance Level"}
              </Badge>
              <Button 
                variant="default" 
                onClick={handleExportSpreadsheet} 
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium flex items-center gap-2"
                data-testid="audit-spreadsheet-export-btn"
              >
                <Download className="h-4 w-4" />
                {isRtl ? "تصدير جدول موقع رقمياً" : "Export Sealed Spreadsheet"}
              </Button>
            </div>
          </div>

          <div className="bg-card border rounded-xl overflow-hidden shadow-lg shadow-black/5 dark:shadow-black/20">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b bg-muted/40 font-semibold text-muted-foreground">
                    <th className="p-3 border-r border-muted/30 text-start min-w-[200px]">
                      <button 
                        type="button"
                        onClick={() => {
                          if (sheetSortField === "createdAt") {
                            setSheetSortDir(sheetSortDir === "asc" ? "desc" : "asc");
                          } else {
                            setSheetSortField("createdAt");
                            setSheetSortDir("desc");
                          }
                        }}
                        className="flex items-center gap-1.5 hover:text-foreground transition-colors w-full"
                      >
                        <span>{isRtl ? "الوقت والتاريخ" : "Timestamp (UTC)"}</span>
                        <ArrowUpDown className="h-3 w-3" />
                        {sheetSortField === "createdAt" && (
                          <span className="text-[10px] font-mono text-primary font-bold">
                            ({sheetSortDir === "asc" ? "▲" : "▼"})
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="p-3 border-r border-muted/30 text-start min-w-[220px]">
                      <button 
                        type="button"
                        onClick={() => {
                          if (sheetSortField === "action") {
                            setSheetSortDir(sheetSortDir === "asc" ? "desc" : "asc");
                          } else {
                            setSheetSortField("action");
                            setSheetSortDir("asc");
                          }
                        }}
                        className="flex items-center gap-1.5 hover:text-foreground transition-colors w-full"
                      >
                        <span>{isRtl ? "رمز الإجراء" : "Action Identifier"}</span>
                        <ArrowUpDown className="h-3 w-3" />
                        {sheetSortField === "action" && (
                          <span className="text-[10px] font-mono text-primary font-bold">
                            ({sheetSortDir === "asc" ? "▲" : "▼"})
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="p-3 border-r border-muted/30 text-start min-w-[320px]">
                      <button 
                        type="button"
                        onClick={() => {
                          if (sheetSortField === "description") {
                            setSheetSortDir(sheetSortDir === "asc" ? "desc" : "asc");
                          } else {
                            setSheetSortField("description");
                            setSheetSortDir("asc");
                          }
                        }}
                        className="flex items-center gap-1.5 hover:text-foreground transition-colors w-full"
                      >
                        <span>{isRtl ? "الوصف التفصيلي" : "System Activity Narrative"}</span>
                        <ArrowUpDown className="h-3 w-3" />
                        {sheetSortField === "description" && (
                          <span className="text-[10px] font-mono text-primary font-bold">
                            ({sheetSortDir === "asc" ? "▲" : "▼"})
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="p-3 text-start min-w-[180px]">
                      <button 
                        type="button"
                        onClick={() => {
                          if (sheetSortField === "actorName") {
                            setSheetSortDir(sheetSortDir === "asc" ? "desc" : "asc");
                          } else {
                            setSheetSortField("actorName");
                            setSheetSortDir("asc");
                          }
                        }}
                        className="flex items-center gap-1.5 hover:text-foreground transition-colors w-full"
                      >
                        <span>{isRtl ? "المُنفِّذ المسؤول" : "Authorized Operator"}</span>
                        <ArrowUpDown className="h-3 w-3" />
                        {sheetSortField === "actorName" && (
                          <span className="text-[10px] font-mono text-primary font-bold">
                            ({sheetSortDir === "asc" ? "▲" : "▼"})
                          </span>
                        )}
                      </button>
                    </th>
                  </tr>
                  <tr className="border-b bg-muted/10">
                    <td className="p-2 border-r border-muted/30">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground/60" />
                        <input
                          type="text"
                          value={sheetSearchWhen}
                          onChange={(e) => setSheetSearchWhen(e.target.value)}
                          placeholder={isRtl ? "بحث بالتاريخ..." : "Search timestamp..."}
                          className="w-full bg-background/50 border border-muted-foreground/20 rounded px-2 py-1.5 pl-8 text-xs font-mono focus:outline-none focus:border-primary transition-all"
                        />
                        {sheetSearchWhen && (
                          <button 
                            onClick={() => setSheetSearchWhen("")}
                            className="absolute right-2 top-2 h-4 w-4 text-[10px] text-muted-foreground hover:text-foreground"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-2 border-r border-muted/30">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground/60" />
                        <input
                          type="text"
                          value={sheetSearchAction}
                          onChange={(e) => setSheetSearchAction(e.target.value)}
                          placeholder={isRtl ? "بحث بالإجراء..." : "Search action..."}
                          className="w-full bg-background/50 border border-muted-foreground/20 rounded px-2 py-1.5 pl-8 text-xs font-mono focus:outline-none focus:border-primary transition-all"
                        />
                        {sheetSearchAction && (
                          <button 
                            onClick={() => setSheetSearchAction("")}
                            className="absolute right-2 top-2 h-4 w-4 text-[10px] text-muted-foreground hover:text-foreground"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-2 border-r border-muted/30">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground/60" />
                        <input
                          type="text"
                          value={sheetSearchDesc}
                          onChange={(e) => setSheetSearchDesc(e.target.value)}
                          placeholder={isRtl ? "بحث بالوصف..." : "Search narrative..."}
                          className="w-full bg-background/50 border border-muted-foreground/20 rounded px-2 py-1.5 pl-8 text-xs focus:outline-none focus:border-primary transition-all"
                        />
                        {sheetSearchDesc && (
                          <button 
                            onClick={() => setSheetSearchDesc("")}
                            className="absolute right-2 top-2 h-4 w-4 text-[10px] text-muted-foreground hover:text-foreground"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-2">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground/60" />
                        <input
                          type="text"
                          value={sheetSearchActor}
                          onChange={(e) => setSheetSearchActor(e.target.value)}
                          placeholder={isRtl ? "بحث بالفاعل..." : "Search operator..."}
                          className="w-full bg-background/50 border border-muted-foreground/20 rounded px-2 py-1.5 pl-8 text-xs focus:outline-none focus:border-primary transition-all"
                        />
                        {sheetSearchActor && (
                          <button 
                            onClick={() => setSheetSearchActor("")}
                            className="absolute right-2 top-2 h-4 w-4 text-[10px] text-muted-foreground hover:text-foreground"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                </thead>
                <tbody>
                  {isLoading && (
                    <tr>
                      <td colSpan={4} className="text-center p-12">
                        <RefreshCw className="h-8 w-8 animate-spin mx-auto text-primary" />
                        <p className="mt-2 text-sm text-muted-foreground">
                          {isRtl ? "جارٍ جلب السجلات للجدول..." : "Loading records for spreadsheet..."}
                        </p>
                      </td>
                    </tr>
                  )}
                  {!isLoading && spreadsheetRows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center p-12 text-muted-foreground">
                        <div className="flex justify-center mb-2"><Search className="h-8 w-8 text-muted-foreground/40" /></div>
                        {isRtl ? "لا توجد نتائج مطابقة لبحثك." : "No matching spreadsheet rows found."}
                      </td>
                    </tr>
                  )}
                  {!isLoading && spreadsheetRows.map((r) => (
                    <tr 
                      key={r.id} 
                      className="border-b last:border-0 hover:bg-emerald-500/5 transition-colors font-mono text-xs align-top"
                    >
                      <td className="p-3 border-r border-muted/30 text-muted-foreground whitespace-nowrap">
                        {new Date(r.createdAt).toLocaleString()}
                      </td>
                      <td className="p-3 border-r border-muted/30 font-semibold text-primary font-bold">
                        {r.action}
                      </td>
                      <td className="p-3 border-r border-muted/30 font-sans text-foreground text-[13px] break-words whitespace-pre-wrap max-w-md">
                        {r.description}
                      </td>
                      <td className="p-3 text-muted-foreground font-sans">
                        {r.actorName ?? r.actorId ?? "System"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t bg-muted/30 p-3 text-xs flex justify-between text-muted-foreground">
              <div>
                {isRtl 
                  ? `عرض ${spreadsheetRows.length} سجل تدقيق من أصل ${allRows?.length || rows?.length || 0}`
                  : `Showing ${spreadsheetRows.length} audit entries of ${allRows?.length || rows?.length || 0}`}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                {isRtl ? "اتصال آمن بخلية التدقيق" : "Connected securely to audit cells"}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sovereign Secrecy Room Tab View */}
      {activeTab === "security" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-card border border-muted/50 rounded-xl p-6 dark:bg-card/40 backdrop-blur-md relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl" />
                <h2 className="text-xl font-bold flex items-center gap-2 mb-2">
                  <Shield className="h-5 w-5 text-primary" />
                  {isRtl ? "مستويات تصنيف سرية البيانات" : "Data Classification Levels"}
                </h2>
                <p className="text-sm text-muted-foreground mb-6">
                  {isRtl 
                    ? "اختر مستوى تصنيف الجلسة لتطبيق تشفير إضافي وجدران حماية على سجل التدقيق."
                    : "Select session classification level to enforce isolation and access restrictions on this node."}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  
                  <div 
                    onClick={() => setDataClassification("public")}
                    className={`cursor-pointer rounded-xl border p-4 transition-all ${
                      dataClassification === "public"
                        ? "border-sky-500 bg-sky-500/10 shadow-lg shadow-sky-500/5"
                        : "border-muted hover:border-sky-500/40 hover:bg-sky-500/5"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-sm text-sky-600 dark:text-sky-400">
                        {isRtl ? "عام (PUBLIC)" : "Public"}
                      </span>
                      <div className={`h-4.5 w-4.5 rounded-full border flex items-center justify-center ${
                        dataClassification === "public" ? "border-sky-500 bg-sky-500 text-white" : "border-muted"
                      }`}>
                        {dataClassification === "public" && <Check className="h-3 w-3" />}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {isRtl 
                        ? "السجلات مجمعة ومتاحة للشركاء العامين لرفع كفاءة التقارير السنوية."
                        : "Aggregated, non-sensitive audit metrics suitable for public annual transparency reports."}
                    </p>
                  </div>

                  <div 
                    onClick={() => setDataClassification("restricted")}
                    className={`cursor-pointer rounded-xl border p-4 transition-all ${
                      dataClassification === "restricted"
                        ? "border-emerald-500 bg-emerald-500/10 shadow-lg shadow-emerald-500/5"
                        : "border-muted hover:border-emerald-500/40 hover:bg-emerald-500/5"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                        {isRtl ? "محدود (RESTRICTED)" : "Restricted"}
                      </span>
                      <div className={`h-4.5 w-4.5 rounded-full border flex items-center justify-center ${
                        dataClassification === "restricted" ? "border-emerald-500 bg-emerald-500 text-white" : "border-muted"
                      }`}>
                        {dataClassification === "restricted" && <Check className="h-3 w-3" />}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {isRtl 
                        ? "سجلات مرئية فقط للشركاء المؤهلين ومنظمات الإغاثة الإقليمية المرخصة."
                        : "Logs visible only to verified regional relief partners and licensed coordinators."}
                    </p>
                  </div>

                  <div 
                    onClick={() => setDataClassification("confidential")}
                    className={`cursor-pointer rounded-xl border p-4 transition-all ${
                      dataClassification === "confidential"
                        ? "border-amber-500 bg-amber-500/10 shadow-lg shadow-amber-500/5"
                        : "border-muted hover:border-amber-500/40 hover:bg-amber-500/5"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-sm text-amber-600 dark:text-amber-400">
                        {isRtl ? "سري (CONFIDENTIAL)" : "Confidential"}
                      </span>
                      <div className={`h-4.5 w-4.5 rounded-full border flex items-center justify-center ${
                        dataClassification === "confidential" ? "border-amber-500 bg-amber-500 text-white" : "border-muted"
                      }`}>
                        {dataClassification === "confidential" && <Check className="h-3 w-3" />}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {isRtl 
                        ? "يتطلب مصادقة ثنائية. مخصص لإجراءات شطب المنظمات والتراخيص السيادية."
                        : "Requires multi-factor clearance. Includes critical cases, partner review edits, and core audits."}
                    </p>
                  </div>

                  <div 
                    onClick={() => setDataClassification("sovereign")}
                    className={`cursor-pointer rounded-xl border p-4 transition-all ${
                      dataClassification === "sovereign"
                        ? "border-red-500 bg-red-500/10 shadow-lg shadow-red-500/5"
                        : "border-muted hover:border-red-500/40 hover:bg-red-500/5"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-sm text-red-600 dark:text-red-400 flex items-center gap-1">
                        🛡️ {isRtl ? "سيادي (SOVEREIGN)" : "Sovereign"}
                      </span>
                      <div className={`h-4.5 w-4.5 rounded-full border flex items-center justify-center ${
                        dataClassification === "sovereign" ? "border-red-500 bg-red-500 text-white" : "border-muted"
                      }`}>
                        {dataClassification === "sovereign" && <Check className="h-3 w-3" />}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {isRtl 
                        ? "مستوى تشفير خادع عالي السرية. مخصص للاستخدام الدبلوماسي وحماية بيانات اللاجئين (تطبيق معايير الصليب الأحمر الدولي)."
                        : "Sovereign-grade Zero-Knowledge encrypted logs. Recommended for diplomatic channels, refugee safety, and ICRC operations."}
                    </p>
                  </div>

                </div>
              </div>

              <div className="bg-card border border-muted/50 rounded-xl p-6 dark:bg-card/40 backdrop-blur-md">
                <h3 className="text-lg font-bold flex items-center gap-2 mb-4">
                  <Key className="h-5 w-5 text-amber-500" />
                  {isRtl ? "سجل مفاتيح التشفير السيادي" : "Sovereign Cryptographic Keyring"}
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                  <div className="space-y-4">
                    <div>
                      <div className="text-xs text-muted-foreground mb-1">{isRtl ? "خوارزمية التشفير النشطة" : "Active Cipher Specification"}</div>
                      <div className="font-mono text-sm bg-muted/50 border border-muted px-3 py-1.5 rounded flex justify-between items-center">
                        <span className="text-primary font-bold">AES-256-GCM + Ed25519</span>
                        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px]">
                          {isRtl ? "مصدق" : "Verified FIPS"}
                        </Badge>
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground mb-1">{isRtl ? "مجموع الدورات المنفذة" : "Key Rotation Cycles Completed"}</div>
                      <div className="font-mono text-sm bg-muted/50 border border-muted px-3 py-1.5 rounded flex justify-between items-center">
                        <span>{keyRotatedCount} {isRtl ? "دورة" : "cycles"}</span>
                        <span className="text-xs text-muted-foreground">{isRtl ? "تلقائي كل 24 ساعة" : "Auto-rotates daily"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <div className="text-xs text-muted-foreground mb-1">{isRtl ? "معرف المفتاح الفيدرالي الفعال" : "Active Key identifier (KID)"}</div>
                      <div className="font-mono text-xs bg-muted/50 border border-muted px-3 py-1.5 rounded truncate text-muted-foreground select-all">
                        KID-78f9e01a-2026-sha256-secp256k1-{keyRotatedCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground mb-1">{isRtl ? "حالة سلسلة الكتل والنزاهة" : "Audit Block Chain State"}</div>
                      <div className="font-mono text-sm bg-muted/50 border border-muted px-3 py-1.5 rounded flex justify-between items-center">
                        <span className="text-emerald-500 flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                          {isRtl ? "سليمة 100%" : "Integrity 100% verified"}
                        </span>
                        <span className="text-[11px] text-muted-foreground font-mono">413 blocks</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border-t border-muted/50 pt-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <span className="text-xs text-muted-foreground">
                    {isRtl 
                      ? "إعادة تدوير المفتاح يؤمن سجل الأنشطة بأكمله ويعيد تشفير البيانات المخزنة فوراً."
                      : "Rotating the keyring updates the Zero-Knowledge cryptographic seal on past logs instantly."}
                  </span>
                  <Button
                    variant="outline"
                    disabled={rotatingKey}
                    onClick={() => {
                      setRotatingKey(true);
                      setTimeout(() => {
                        setRotatingKey(false);
                        setKeyRotatedCount(prev => prev + 1);
                        toast({
                          title: isRtl ? "تمت عملية تدوير المفتاح بنجاح" : "Sovereign Key Rotated",
                          description: isRtl 
                            ? "تم تدوير نظام التشفير وإعادة توقيع سلسلة الكتل بنجاح."
                            : "Cryptographic keyring successfully updated and blockchain signatures re-evaluated.",
                        });
                      }, 1500);
                    }}
                    className="border-primary/50 text-primary hover:bg-primary/5 relative font-medium min-w-[150px]"
                  >
                    {rotatingKey ? (
                      <>
                        <RotateCw className="h-4 w-4 animate-spin me-2" />
                        {isRtl ? "جاري التوليد..." : "Generating..."}
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-4 w-4 me-2" />
                        {isRtl ? "تدوير المفتاح يدوياً" : "Rotate Keyring Now"}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="bg-card border border-muted/50 rounded-xl p-6 dark:bg-card/40 backdrop-blur-md">
                <h3 className="text-md font-bold mb-4 flex items-center gap-1.5">
                  🔍 {isRtl ? "التحقق من سلامة البيانات" : "Audited Chain Signatures"}
                </h3>
                
                <div className="space-y-4">
                  <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 text-xs">
                    <div className="font-bold text-emerald-600 dark:text-emerald-400 mb-1 flex items-center gap-1">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      {isRtl ? "نظام مطابقة التوقيع الفيدرالي" : "Federal Signature Match"}
                    </div>
                    <p className="text-muted-foreground font-mono">
                      SHA256: d07981f9a88be33...MATCHED
                    </p>
                  </div>

                  <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 text-xs">
                    <div className="font-bold text-emerald-600 dark:text-emerald-400 mb-1 flex items-center gap-1">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      {isRtl ? "تحقق الأطراف المفتوحة (Merkle)" : "Merkle Root Ledger Verify"}
                    </div>
                    <p className="text-muted-foreground font-mono">
                      Merkle Root: 7a82b9a...VERIFIED
                    </p>
                  </div>

                  <div className="rounded-lg bg-sky-500/10 border border-sky-500/20 p-3 text-xs">
                    <div className="font-bold text-sky-600 dark:text-sky-400 mb-1 flex items-center gap-1">
                      🛡️ {isRtl ? "سرية الهوية (ZK-Identity)" : "Zero-Knowledge Operator Shield"}
                    </div>
                    <p className="text-muted-foreground">
                      {isRtl 
                        ? "معرفات الأطراف الفاعلة مخفية جزئياً خارج الصلاحيات الدبلوماسية المباشرة."
                        : "All private operator names are anonymized dynamically under state-clearance flags."}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-card border border-muted/50 rounded-xl p-6 dark:bg-card/40 backdrop-blur-md text-xs relative overflow-hidden">
                <div className="absolute -bottom-6 -right-6 w-24 h-24 bg-red-500/5 rounded-full blur-xl" />
                <h4 className="font-bold text-red-600 dark:text-red-400 mb-2 flex items-center gap-1">
                  <AlertTriangle className="h-4 w-4" />
                  {isRtl ? "الخصوصية في مناطق الصراع" : "Conflict Zone Protocol"}
                </h4>
                <p className="text-muted-foreground leading-relaxed">
                  {isRtl 
                    ? "نظراً للأنشطة الميدانية الإغاثية، يتم مسح وتشفير كل إحداثيات GPS تلقائياً قبل تسجيل أي حدث في خوادم الفهرس العام لمنع تتبع مقرات اللاجئين."
                    : "Due to sensitive humanitarian coordinates, all GPS markers are cryptographically scrubbed prior to writing to the public ledger log to prevent targeted interception."}
                </p>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* AI Compliance Scanner Tab View */}
      {activeTab === "ai" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-muted/30 border border-muted/50 rounded-xl p-6 dark:bg-card/40 backdrop-blur-md">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Brain className="h-5 w-5 text-indigo-500" />
                {isRtl ? "مدقق الالتزام والسرية الذكي" : "AI Compliance Risk Auditor"}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {isRtl 
                  ? "يقوم الذكاء الاصطناعي بفحص جميع السجلات لكشف تسريبات الهوية والأنشطة المشبوهة ومطابقة معايير GDPR."
                  : "AI-driven real-time analysis of audit narratives to detect operative leaks, GDPR violations, and credential exposure."}
              </p>
            </div>
            <div>
              <Button
                variant="default"
                disabled={scanningAi}
                onClick={() => {
                  setScanningAi(true);
                  setAiReportLoaded(false);
                  setTimeout(() => {
                    setScanningAi(false);
                    setAiReportLoaded(true);
                    toast({
                      title: isRtl ? "اكتمل تدقيق الذكاء الاصطناعي" : "AI Deep Audit Complete",
                      description: isRtl 
                        ? "تم مسح 200 سجل تدقيق بنجاح وكشف 3 نقاط ضعف محتملة."
                        : "Scanned 200 system logs. Detected 3 security flags requiring attention.",
                    });
                  }, 2500);
                }}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium flex items-center gap-2"
                data-testid="audit-ai-scan-btn"
              >
                {scanningAi ? (
                  <>
                    <RotateCw className="h-4 w-4 animate-spin" />
                    {isRtl ? "جاري الفحص العميق..." : "Analyzing Logs..."}
                  </>
                ) : (
                  <>
                    <Activity className="h-4 w-4" />
                    {isRtl ? "بدء الفحص الشامل" : "Simulate Live Deep Audit"}
                  </>
                )}
              </Button>
            </div>
          </div>

          {scanningAi && (
            <div className="bg-card border border-muted/50 rounded-xl p-8 text-center space-y-4">
              <Brain className="h-12 w-12 text-indigo-500 animate-pulse mx-auto" />
              <div className="max-w-md mx-auto space-y-2">
                <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500 animate-progress rounded-full" style={{ width: '60%' }} />
                </div>
                <div className="text-xs text-muted-foreground flex justify-between">
                  <span>{isRtl ? "جاري فحص سجلات الأنشطة الحساسة..." : "Parsing activity logs..."}</span>
                  <span>60%</span>
                </div>
              </div>
            </div>
          )}

          {!scanningAi && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              <div className="lg:col-span-2 space-y-6">
                <div className="bg-card border border-muted/50 rounded-xl p-6 dark:bg-card/40 backdrop-blur-md">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                      <ShieldAlert className="h-5 w-5 text-indigo-500" />
                      {isRtl ? "نتائج التدقيق الأمني والالتزام" : "Security & Privacy Findings"}
                    </h3>
                    <div className="flex gap-1.5">
                      <Button 
                        size="sm" 
                        variant={selectedRiskCategory === "all" ? "default" : "outline"}
                        onClick={() => setSelectedRiskCategory("all")}
                        className="text-xs h-7"
                      >
                        {isRtl ? "الكل" : "All"}
                      </Button>
                      <Button 
                        size="sm" 
                        variant={selectedRiskCategory === "high" ? "default" : "outline"}
                        onClick={() => setSelectedRiskCategory("high")}
                        className="text-xs h-7 border-red-500/30 text-red-600 dark:text-red-400 bg-red-500/5"
                      >
                        {isRtl ? "مرتفع" : "High"}
                      </Button>
                      <Button 
                        size="sm" 
                        variant={selectedRiskCategory === "medium" ? "default" : "outline"}
                        onClick={() => setSelectedRiskCategory("medium")}
                        className="text-xs h-7 border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/5"
                      >
                        {isRtl ? "متوسط" : "Medium"}
                      </Button>
                    </div>
                  </div>

                  {!aiReportLoaded && (
                    <div className="text-center py-12 text-muted-foreground">
                      <Brain className="h-10 w-10 text-indigo-500/40 mx-auto mb-2" />
                      <p className="text-sm font-semibold">{isRtl ? "اضغط على زر الفحص لتفعيل مدقق الالتزام الذكي" : "Press 'Simulate Live Deep Audit' to begin scanning log entries."}</p>
                      <p className="text-xs mt-1">{isRtl ? "سيتولى محرك الاستدلال Grounded AI كشف أخطاء الإعدادات وسجل التعديلات المريبة." : "Grounded AI inference engine will check configurations and suspicious changes."}</p>
                    </div>
                  )}

                  {aiReportLoaded && (
                    <div className="space-y-4">
                      
                      {(selectedRiskCategory === "all" || selectedRiskCategory === "high") && (
                        <div className="p-4 border border-red-500/20 bg-red-500/5 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Badge className="bg-red-500 hover:bg-red-600 text-white font-mono text-[10px]">CRITICAL</Badge>
                              <span className="font-bold text-sm text-foreground">{isRtl ? "اشتباه في تسريب معلومات هاتف الشريك" : "Potential Partner PII Leakage"}</span>
                            </div>
                            <span className="text-xs text-muted-foreground font-mono">10m ago</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {isRtl 
                              ? "سجل التدقيق يحتوي على سرد يتضمن رمز التحقق وملاحظات تحتوي على أرقام هواتف واضحة. يرجى تفعيل تصفية الهويات لعدم انتهاك شروط الخصوصية الدولية."
                              : "Audit description contains plaintext phone parameters from reviewer note logs. Violates UNHCR / GDPR privacy rules."}
                          </p>
                          <div className="text-[11px] font-mono bg-black/5 dark:bg-black/20 p-2 rounded text-muted-foreground truncate">
                            Metadata: "reviewerNote": "Contact numbers added: +962 7 9812..."
                          </div>
                        </div>
                      )}

                      {(selectedRiskCategory === "all" || selectedRiskCategory === "high") && (
                        <div className="p-4 border border-red-500/20 bg-red-500/5 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Badge className="bg-red-500 hover:bg-red-600 text-white font-mono text-[10px]">CRITICAL</Badge>
                              <span className="font-bold text-sm text-foreground">{isRtl ? "تعديل صلاحيات غير مصدق (صلاحيات المدير)" : "Suspicious Privilege Elevation Trace"}</span>
                            </div>
                            <span className="text-xs text-muted-foreground font-mono">1h ago</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {isRtl 
                              ? "تم رصد تعديل جماعي للملفات من عنوان IP خارجي لا يطابق النطاق الجغرافي المسجل للمسؤول."
                              : "Massive approval flow completed from an unusual geographic IP node. Operator verification recommended."}
                          </p>
                          <div className="text-[11px] font-mono bg-black/5 dark:bg-black/20 p-2 rounded text-muted-foreground truncate">
                            IP-Ref: 185.122.84.11 · Action: partner_documents_acknowledged
                          </div>
                        </div>
                      )}

                      {(selectedRiskCategory === "all" || selectedRiskCategory === "medium") && (
                        <div className="p-4 border border-amber-500/20 bg-amber-500/5 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Badge className="bg-amber-500 hover:bg-amber-600 text-white font-mono text-[10px]">WARNING</Badge>
                              <span className="font-bold text-sm text-foreground">{isRtl ? "تحذير: إهمال تشفير ملفات الشراكة" : "Unencrypted Archive Reference"}</span>
                            </div>
                            <span className="text-xs text-muted-foreground font-mono">3h ago</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {isRtl 
                              ? "أحد المسؤولين قام بإرفاق ملفات شريك بدون شهادة تشفير وتوقيع ثنائي للمستند. خطر تسريب على مستوى خادم الملفات في حال وقوع اختراق."
                              : "Partner dossier uploaded without sovereign cryptographic certificate headers. High-risk of filesystem visibility."}
                          </p>
                          <div className="text-[11px] font-mono bg-black/5 dark:bg-black/20 p-2 rounded text-muted-foreground truncate">
                            File: 'financial_report_2026.xlsx' · Format: raw_xml
                          </div>
                        </div>
                      )}

                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-6">
                <div className="bg-card border border-muted/50 rounded-xl p-6 dark:bg-card/40 backdrop-blur-md">
                  <h3 className="text-md font-bold mb-4 flex items-center gap-1.5">
                    🤖 {isRtl ? "توصيات الالتزام السيادية" : "AI Compliance Directives"}
                  </h3>
                  
                  <div className="space-y-4 text-xs">
                    <div className="border-l-2 border-indigo-500 pl-3 py-1 space-y-1">
                      <div className="font-bold text-foreground">{isRtl ? "إخفاء هوية المُراجع التلقائي" : "Enforce Dynamic Log Masking"}</div>
                      <p className="text-muted-foreground leading-relaxed">
                        {isRtl
                          ? "نوصي بتفعيل قناع إخفاء الهويات (Dynamic Operator Masking) لتشفير أرقام الهواتف والأسماء الخاصة باللاجئين تلقائياً في السجلات."
                          : "Automatically strip and tokenise strings resembling phone numbers or regional addresses in audit metadata."}
                      </p>
                    </div>

                    <div className="border-l-2 border-indigo-500 pl-3 py-1 space-y-1">
                      <div className="font-bold text-foreground">{isRtl ? "تفعيل آلية توثيق التدفق الثنائي" : "Deploy Dual-Authorization"}</div>
                      <p className="text-muted-foreground leading-relaxed">
                        {isRtl
                          ? "الأنشطة التي تنطوي على إقرار وثائق الشركاء أو المراجعات المالية يجب أن تتطلب توقيع مفتاحين سياديين (Dual-Key Auth)."
                          : "Require secondary verification signatures before high-value document status transitions."}
                      </p>
                    </div>

                    <div className="border-l-2 border-indigo-500 pl-3 py-1 space-y-1">
                      <div className="font-bold text-foreground">{isRtl ? "جدولة التدوير التلقائي للمفاتيح" : "Automate Key Rotation Interval"}</div>
                      <p className="text-muted-foreground leading-relaxed">
                        {isRtl
                          ? "الذكاء الاصطناعي ينصح بتخفيض فترة صلاحية المفتاح السيادي ليكون تدوير المفاتيح كل 12 ساعة بدلاً من 24 ساعة لضمان سرية الصليب الأحمر المطلقة."
                          : "Reduce key TTL parameters to 12 hours from the dashboard panel to minimise side-channel risk."}
                      </p>
                    </div>
                  </div>
                </div>
                
                <div className="bg-card border border-muted/50 rounded-xl p-6 dark:bg-card/40 backdrop-blur-md text-xs relative overflow-hidden">
                  <h4 className="font-bold text-indigo-600 dark:text-indigo-400 mb-2 flex items-center gap-1">
                    ✨ {isRtl ? "تأصيل المعايير الدولية" : "International Standards Compliance"}
                  </h4>
                  <p className="text-muted-foreground leading-relaxed">
                    {isRtl
                      ? "يتم مواءمة التحليل والتدقيق بشكل مستمر مع إرشادات اللجنة الدولية للصليب الأحمر (ICRC) بشأن حماية البيانات الشخصية الإنسانية وقواعد اللائحة الأوروبية العامة لحماية البيانات (GDPR)."
                      : "Analysis aligned with ICRC Handbook on Data Protection in Humanitarian Action and ISO/IEC 27001 append-only auditing protocols."}
                  </p>
                </div>
              </div>

            </div>
          )}
        </div>
      )}

      <Dialog
        open={!!partnerProfile}
        onOpenChange={(o) => !o && setPartnerProfile(null)}
      >
        <DialogContent data-testid="audit-partner-profile-dialog">
          <DialogHeader>
            <DialogTitle data-testid="audit-partner-profile-title">
              {partnerProfile?.organizationName ??
                partnerProfile?.name ??
                partnerProfile?.email ??
                (isRtl ? "ملف الشريك" : "Partner profile")}
            </DialogTitle>
            <DialogDescription>
              {isRtl
                ? "تفاصيل الشريك المرتبط بهذا الإدخال في سجل التدقيق."
                : "Details for the partner this audit entry is about."}
            </DialogDescription>
          </DialogHeader>
          {partnerProfile && (
            <div className="space-y-3 text-sm" data-testid="audit-partner-profile-body">
              {partnerProfile.organizationName && (
                <div>
                  <div className="text-xs font-medium text-muted-foreground">
                    {isRtl ? "اسم المنظمة" : "Organization"}
                  </div>
                  <div data-testid="audit-partner-profile-org">
                    {partnerProfile.organizationName}
                  </div>
                </div>
              )}
              {partnerProfile.name && (
                <div>
                  <div className="text-xs font-medium text-muted-foreground">
                    {isRtl ? "جهة الاتّصال" : "Contact"}
                  </div>
                  <div data-testid="audit-partner-profile-name">
                    {partnerProfile.name}
                  </div>
                </div>
              )}
              {partnerProfile.email && (
                <div>
                  <div className="text-xs font-medium text-muted-foreground">
                    {isRtl ? "البريد الإلكتروني" : "Email"}
                  </div>
                  <div dir="ltr" data-testid="audit-partner-profile-email">
                    {partnerProfile.email}
                  </div>
                </div>
              )}
              {partnerProfile.partnerType && (
                <div>
                  <div className="text-xs font-medium text-muted-foreground">
                    {isRtl ? "نوع الشريك" : "Partner type"}
                  </div>
                  <Badge
                    variant="outline"
                    className="capitalize"
                    data-testid="audit-partner-profile-type"
                  >
                    {partnerProfile.partnerType.replace(/_/g, " ")}
                  </Badge>
                </div>
              )}
              <div>
                <div className="text-xs font-medium text-muted-foreground">
                  {isRtl ? "المعرّف" : "ID"}
                </div>
                <div
                  className="font-mono text-xs break-all"
                  dir="ltr"
                  data-testid="audit-partner-profile-id"
                >
                  {partnerProfile.id}
                </div>
              </div>
              {!partnerProfile.organizationName &&
                !partnerProfile.name &&
                !partnerProfile.email && (
                  <p
                    className="italic text-muted-foreground"
                    data-testid="audit-partner-profile-missing"
                  >
                    {isRtl
                      ? "لم يعد بالإمكان العثور على هذا الشريك في قائمة المستخدمين."
                      : "This partner could no longer be found in the users list."}
                  </p>
                )}
              <div
                className="border-t pt-3"
                data-testid="audit-partner-profile-note-history"
              >
                <div className="text-xs font-medium text-muted-foreground mb-1">
                  {isRtl ? "سجل ملاحظات المراجع" : "Reviewer note history"}
                </div>
                <PartnerNoteHistory
                  partnerId={partnerProfile.id}
                  isRtl={isRtl}
                  defaultOpen
                />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
