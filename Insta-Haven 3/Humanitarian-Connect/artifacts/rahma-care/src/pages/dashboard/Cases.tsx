import React, { useState } from "react";
import { Link } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { useListCases } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import HonestyBadge from "@/components/HonestyBadge";
import { DataState } from "@/components/ui/data-state";
import { rowsToCsv, downloadCsv, isoDateStamp, type Column } from "@/lib/csv";
import { Search, MapPin, Users, Clock, ArrowRight, ArrowLeft, FolderOpen } from "lucide-react";

/**
 * Shape of a row that may legitimately enter the CSV exporter. This is a
 * deliberately narrow allow-list: ONLY these fields are addressable. If
 * staff need a new column, the field is added here AND a new entry is
 * added to `buildCaseExportColumns` — there is no `any` fallback that
 * would let `phone`, `fullName`, `description`, or any other free-text
 * PII slip into the file just because the API returned it.
 */
interface ExportableCase {
  caseId?: string;
  governorate?: string;
  area?: string;
  status?: string;
  priorityScore?: number;
  familySize?: number;
  needTypes?: string | string[] | null;
  createdAt?: string;
}

function buildCaseExportColumns(
  isRtl: boolean,
  t: (k: string) => string,
): ReadonlyArray<Column<ExportableCase>> {
  return [
    { header: t("cases.col.case_id"), get: (c) => c.caseId ?? "" },
    { header: isRtl ? "المُحافَظة" : "Governorate", get: (c) => c.governorate ?? "" },
    { header: isRtl ? "الحَيّ" : "Area", get: (c) => c.area ?? "" },
    { header: t("cases.col.status"), get: (c) => c.status ?? "" },
    { header: t("cases.col.priority"), get: (c) => c.priorityScore ?? 0 },
    { header: isRtl ? "حَجم العائلة" : "Family size", get: (c) => c.familySize ?? "" },
    {
      header: isRtl ? "أَنواع الاِحتِياج" : "Need types",
      get: (c) => {
        try {
          const arr = typeof c.needTypes === "string" ? JSON.parse(c.needTypes) : c.needTypes;
          return Array.isArray(arr) ? arr.join("|") : "";
        } catch {
          return "";
        }
      },
    },
    { header: isRtl ? "أُنشِئَت في" : "Created at", get: (c) => c.createdAt ?? "" },
  ];
}

/** Project an arbitrary case-shaped row to the export-allowed subset. */
function toExportable(c: any): ExportableCase {
  return {
    caseId: c?.caseId,
    governorate: c?.governorate,
    area: c?.area,
    status: c?.status,
    priorityScore: c?.priorityScore,
    familySize: c?.familySize,
    needTypes: c?.needTypes,
    createdAt: c?.createdAt,
  };
}

const STATUS_COLORS: Record<string, string> = {
  new: "bg-sky-100 text-sky-700 border-sky-200",
  under_review: "bg-amber-100 text-amber-700 border-amber-200",
  verified: "bg-emerald-100 text-emerald-700 border-emerald-200",
  assigned: "bg-violet-100 text-violet-700 border-violet-200",
  resolved: "bg-green-100 text-green-700 border-green-200",
  rejected: "bg-red-100 text-red-700 border-red-200",
  escalated: "bg-red-100 text-red-700 border-red-200",
};

const PRIORITY_COLORS: Record<string, string> = {
  critical: "bg-red-50 text-red-700 border-red-200",
  high: "bg-orange-50 text-orange-700 border-orange-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-gray-50 text-gray-600 border-gray-200",
};

// A quiet priority "spine" down the start edge of each case card — the same
// semantics as PRIORITY_COLORS, expressed as a calm left/start accent so a
// glance at the column reads urgency without shouting.
const PRIORITY_SPINE: Record<string, string> = {
  critical: "before:bg-red-400/80",
  high: "before:bg-orange-400/80",
  medium: "before:bg-amber-400/70",
  low: "before:bg-border",
};

function getPriorityLabel(score: number): string {
  if (score >= 70) return "critical";
  if (score >= 50) return "high";
  if (score >= 30) return "medium";
  return "low";
}

const ACTIVE_STATES = new Set(["new", "under_review", "verified", "assigned", "escalated"]);
const STALE_THRESHOLD_DAYS = 7;
const UNTRIAGED_THRESHOLD_DAYS = 2;

function ageInDays(iso?: string | null): number {
  if (!iso) return 0;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms) || ms < 0) return 0;
  return Math.floor(ms / 86_400_000);
}

function isStale(c: { status?: string; createdAt?: string }): boolean {
  return ACTIVE_STATES.has(c.status ?? "") && ageInDays(c.createdAt) >= STALE_THRESHOLD_DAYS;
}

function isUntriaged(c: { status?: string; createdAt?: string }): boolean {
  return c.status === "new" && ageInDays(c.createdAt) >= UNTRIAGED_THRESHOLD_DAYS;
}

type QuickFilter = "all" | "critical" | "stale" | "untriaged";

export default function Cases() {
  const { t, isRtl } = useLanguage();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");

  const { data, isLoading, isError } = useListCases({
    status: statusFilter !== "all" ? statusFilter : undefined,
    search: search.trim() || undefined,
  });

  const allCases: any[] = (data as any)?.cases ?? (Array.isArray(data) ? data : []);
  const total = (data as any)?.total ?? allCases.length;

  const priorityFiltered = priorityFilter === "all"
    ? allCases
    : allCases.filter((c: any) => getPriorityLabel(c.priorityScore) === priorityFilter);

  const cases = priorityFiltered.filter((c: any) => {
    switch (quickFilter) {
      case "critical":  return getPriorityLabel(c.priorityScore) === "critical";
      case "stale":     return isStale(c);
      case "untriaged": return isUntriaged(c);
      default:          return true;
    }
  });

  // Triage counters: computed from the FULL loaded set, ignoring the
  // priority dropdown — so the chip counts reflect what the user would see
  // after clicking the chip (which auto-resets dropdowns), not the current
  // filtered intersection. This avoids the "chip says 5 but list is empty"
  // mismatch when status/priority dropdowns conflict with the chip.
  const criticalCount  = allCases.filter((c: any) => getPriorityLabel(c.priorityScore) === "critical").length;
  const staleCount     = allCases.filter((c: any) => isStale(c)).length;
  const untriagedCount = allCases.filter((c: any) => isUntriaged(c)).length;

  // Selecting a quick filter resets the dropdowns so what staff see matches
  // the chip's intent (e.g. "Untriaged" shouldn't be silently AND-ed with
  // status="resolved" and produce zero rows).
  function selectQuickFilter(id: QuickFilter) {
    setQuickFilter(id);
    if (id !== "all") {
      if (id === "untriaged") {
        setStatusFilter("new");
      } else {
        setStatusFilter("all");
      }
      setPriorityFilter("all");
    }
  }

  const QUICK_FILTERS: ReadonlyArray<{ id: QuickFilter; ar: string; en: string; count: number; tone: string }> = [
    { id: "all",       ar: "الكُلّ",         en: "All",       count: priorityFiltered.length, tone: "bg-muted text-foreground border-border" },
    { id: "critical",  ar: "حَرِجة",         en: "Critical",  count: criticalCount,           tone: "bg-red-50 text-red-700 border-red-200" },
    { id: "stale",     ar: `مُتَوَقِّفة ${STALE_THRESHOLD_DAYS}+ يوم`, en: `Stale ${STALE_THRESHOLD_DAYS}d+`, count: staleCount, tone: "bg-amber-50 text-amber-700 border-amber-200" },
    { id: "untriaged", ar: "بِلا فَرز",      en: "Untriaged", count: untriagedCount,          tone: "bg-sky-50 text-sky-700 border-sky-200" },
  ];

  function handleExportCsv() {
    const cols = buildCaseExportColumns(isRtl, t);
    // toExportable strips every field that is not on the typed allow-list,
    // so the rowsToCsv call literally cannot see fullName / phone / etc.
    const safeRows: ExportableCase[] = cases.map(toExportable);
    const csv = rowsToCsv(safeRows, cols);
    downloadCsv(`cases-${isoDateStamp()}.csv`, csv);
  }

  return (
    <DashboardLayout>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold text-foreground">{t("cases.title")}</h1>
          <HonestyBadge status="live" size="sm" />
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-sm text-muted-foreground">{total} {t("dashboard.total_cases").toLowerCase()}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={cases.length === 0}
            data-testid="button-cases-export-csv"
            title={
              cases.length === 0
                ? isRtl ? "لا تُوجَد صُفوف لِلتَّصدير" : "No rows to export"
                : isRtl ? "تَصدير المَعروض إِلى CSV (بِدون بَيانات شَخصيّة)" : "Export visible rows to CSV (no PII)"
            }
          >
            {isRtl ? "تَصدير CSV" : "Export CSV"}
          </Button>
        </div>
      </div>

      {/* Triage quick-filter chips — client-side over the loaded set */}
      <div
        className="flex items-center gap-2 mb-4 flex-wrap"
        role="tablist"
        aria-label={isRtl ? "فِلتَر فَرز سَريع" : "Triage quick filters"}
      >
        {QUICK_FILTERS.map((f) => {
          const active = quickFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectQuickFilter(f.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium transition ${f.tone} ${
                active ? "ring-2 ring-primary/40 shadow-sm" : "opacity-80 hover:opacity-100"
              }`}
              data-testid={`quick-filter-${f.id}`}
            >
              <span>{isRtl ? f.ar : f.en}</span>
              <span className="bg-white/70 dark:bg-black/20 rounded-full px-1.5 text-[10px] tabular-nums">
                {f.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden />
          <Input
            className="ps-9"
            aria-label={t("cases.search")}
            placeholder={t("cases.search")}
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44" aria-label={t("cases.all_statuses")}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("cases.all_statuses")}</SelectItem>
            {["new","under_review","verified","assigned","escalated","resolved","rejected"].map(s => (
              <SelectItem key={s} value={s}>{t(`status.${s}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger className="w-44" aria-label={t("cases.all_priorities")}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("cases.all_priorities")}</SelectItem>
            {["critical","high","medium","low"].map(p => (
              <SelectItem key={p} value={p}>{t(`priority.${p}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Case list — each case rendered as a dignified person-card, not a row */}
      <DataState
        isLoading={isLoading}
        isError={isError}
        isEmpty={cases.length === 0}
        icon={FolderOpen}
        skeletonRows={6}
        skeleton={
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3">
            <span className="sr-only" aria-live="polite">{t("common.loading")}</span>
            {[1,2,3,4,5,6].map(i => (
              <div
                key={i}
                aria-hidden
                className={`bg-card rounded-2xl border border-border p-5 elevation-1 rc-fade-up rc-stagger-${Math.min(6,i)}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2">
                    <div className="h-3 w-20 rounded bg-muted rc-shimmer" />
                    <div className="h-4 w-40 rounded bg-muted rc-shimmer" />
                    <div className="h-3 w-28 rounded bg-muted rc-shimmer" />
                  </div>
                  <div className="h-6 w-16 rounded-full bg-muted rc-shimmer" />
                </div>
                <div className="mt-4 flex gap-1.5">
                  <div className="h-5 w-14 rounded-full bg-muted rc-shimmer" />
                  <div className="h-5 w-16 rounded-full bg-muted rc-shimmer" />
                </div>
              </div>
            ))}
          </div>
        }
        errorTitle={t("common.error")}
        emptyTitle={t("cases.empty")}
        emptyDescription={t("cases.empty_desc")}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3">
          {cases.map((c: any, idx: number) => {
            const pl = getPriorityLabel(c.priorityScore);
            const needTypes: string[] = (() => {
              try { return typeof c.needTypes === "string" ? JSON.parse(c.needTypes) : c.needTypes; }
              catch { return []; }
            })();
            const stagger = Math.min(8, (idx % 8) + 1);
            const days = ageInDays(c.createdAt);
            const stale = isStale(c);
            const untriaged = isUntriaged(c);
            const ageLabel = days === 0 ? (isRtl ? "اليَوم" : "Today") : isRtl ? `قَبل ${days} يوم` : `${days}d ago`;
            return (
              <Link
                key={c.id}
                href={`/dashboard/cases/${c.id}`}
                data-testid={`case-card-${c.id}`}
                className={`group relative block overflow-hidden rounded-2xl border border-border bg-card p-5 elevation-1 transition-all hover:elevation-3 hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 before:absolute before:inset-y-0 before:start-0 before:w-1 before:content-[''] ${PRIORITY_SPINE[pl]} rc-fade-up rc-stagger-${stagger}`}
              >
                {/* Header: identity + status */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-primary/80 tabular-nums">{c.caseId}</div>
                    <h2 className="mt-0.5 font-display text-lg font-medium text-foreground leading-snug truncate">
                      {c.fullName}
                    </h2>
                  </div>
                  <span className={`shrink-0 text-xs px-2.5 py-1 rounded-full border font-medium ${STATUS_COLORS[c.status] || ""}`}>
                    {t(`status.${c.status}`)}
                  </span>
                </div>

                {/* Place + family + recency — the human context */}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                  {c.governorate && (
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden />
                      <span className="truncate">{c.governorate}</span>
                    </span>
                  )}
                  {typeof c.familySize === "number" && c.familySize > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden />
                      <span className="tabular-nums">{c.familySize}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5" title={new Date(c.createdAt).toLocaleDateString()}>
                    <Clock className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden />
                    <span>{ageLabel}</span>
                  </span>
                </div>

                {/* Needs */}
                {needTypes.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {needTypes.slice(0, 4).map((n: string) => (
                      <span key={n} className="text-[11px] px-2 py-0.5 rounded-md bg-muted text-muted-foreground">{t(`need.${n}`)}</span>
                    ))}
                    {needTypes.length > 4 && (
                      <span className="text-[11px] px-2 py-0.5 rounded-md text-muted-foreground">+{needTypes.length - 4}</span>
                    )}
                  </div>
                )}

                {/* Footer: priority + triage flags + view affordance */}
                <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${PRIORITY_COLORS[pl]}`}>
                      {t(`priority.${pl}`)}
                    </span>
                    <span className="text-xs text-muted-foreground font-mono tabular-nums">{c.priorityScore}</span>
                    {untriaged && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded-full border font-semibold bg-sky-50 text-sky-700 border-sky-200"
                        title={isRtl ? "حالة جَديدة وَلَم تُفرَز بَعد" : "New case, not yet triaged"}
                        data-testid="badge-untriaged"
                      >
                        {isRtl ? "بِلا فَرز" : "Untriaged"}
                      </span>
                    )}
                    {stale && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded-full border font-semibold bg-amber-50 text-amber-700 border-amber-200"
                        title={isRtl ? `لَم تَتَحَرَّك مُنذُ ${days} يوم` : `No movement for ${days} days`}
                        data-testid="badge-stale"
                      >
                        {isRtl ? `مُتَوَقِّفة ${days}ي` : `Stale ${days}d`}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-primary transition-all group-hover:gap-1.5">
                    {t("cases.view")}
                    {isRtl
                      ? <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden />
                      : <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </DataState>
    </DashboardLayout>
  );
}
