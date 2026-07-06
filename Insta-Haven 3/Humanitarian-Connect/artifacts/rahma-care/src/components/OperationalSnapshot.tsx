/**
 * OperationalSnapshot
 *
 * Live, single-glance staff KPI card. Lives on /dashboard between the
 * "Waiting for me" widget and the email-delivery card. The snapshot
 * answers the three questions a Gaza-rooted staff lead asks every shift:
 *
 *   1. "Where is the load right now?" — by-governorate counts on the
 *      canonical 5-governorate axis from `gaza-data.ts` (so we use the
 *      same labels with تَشكيل as the public atlas, not raw API strings).
 *   2. "What's escalating?" — counts by status, with the 'new' /
 *      'under_review' / 'verified' / 'assigned' / 'escalated' active
 *      buckets visually separated from terminal 'resolved' / 'rejected'.
 *   3. "What are people actually asking for?" — top 5 need-types pulled
 *      from the loaded case set.
 *
 * Data source: `useListCases({ limit: 1000 })`. We deliberately cap the
 * snapshot at the most recent 1000 cases — this is a triage indicator,
 * not a system-of-record. The stamp at the top says exactly when the
 * snapshot was rendered so staff don't mistake it for live streaming.
 *
 * Privacy: aggregate-only. No name, phone, address, or any other PII
 * touches the DOM. Counts only.
 */

import React, { useMemo } from "react";
import { useListCases } from "@workspace/api-client-react";
import { useLanguage } from "@/lib/i18n";
import { GAZA_GOVERNORATES, findGovernorate, type Governorate } from "@/lib/gaza-data";

const ACTIVE_STATUSES = ["new", "under_review", "verified", "assigned", "escalated"] as const;
const TERMINAL_STATUSES = ["resolved", "rejected"] as const;
type CaseStatus = (typeof ACTIVE_STATUSES)[number] | (typeof TERMINAL_STATUSES)[number];

interface CaseLike {
  governorate?: string | null;
  status?: string;
  needTypes?: string | string[] | null;
  priorityScore?: number;
}

function parseNeeds(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
    } catch {
      return [];
    }
  }
  return [];
}

interface Snapshot {
  total: number;
  active: number;
  byGovernorate: ReadonlyArray<{ gov: Governorate; count: number; activeCount: number }>;
  unmappedGovernorate: number;
  byStatus: Record<string, number>;
  topNeeds: ReadonlyArray<{ key: string; count: number }>;
  highestPriority: number;
}

export function computeSnapshot(rows: readonly CaseLike[]): Snapshot {
  const byGovMap = new Map<string, { count: number; activeCount: number }>();
  let unmappedGovernorate = 0;
  const byStatus: Record<string, number> = {};
  const needCounts = new Map<string, number>();
  let highestPriority = 0;
  let active = 0;

  for (const c of rows) {
    const gov = findGovernorate(c.governorate);
    if (gov) {
      const e = byGovMap.get(gov.code) ?? { count: 0, activeCount: 0 };
      e.count += 1;
      if ((ACTIVE_STATUSES as readonly string[]).includes(c.status ?? "")) e.activeCount += 1;
      byGovMap.set(gov.code, e);
    } else {
      unmappedGovernorate += 1;
    }
    const s = c.status ?? "unknown";
    byStatus[s] = (byStatus[s] ?? 0) + 1;
    if ((ACTIVE_STATUSES as readonly string[]).includes(s)) active += 1;
    for (const n of parseNeeds(c.needTypes)) {
      needCounts.set(n, (needCounts.get(n) ?? 0) + 1);
    }
    if (typeof c.priorityScore === "number" && c.priorityScore > highestPriority) {
      highestPriority = c.priorityScore;
    }
  }

  const byGovernorate = GAZA_GOVERNORATES.map((gov) => {
    const e = byGovMap.get(gov.code) ?? { count: 0, activeCount: 0 };
    return { gov, count: e.count, activeCount: e.activeCount };
  });

  const topNeeds = Array.from(needCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([key, count]) => ({ key, count }));

  return {
    total: rows.length,
    active,
    byGovernorate,
    unmappedGovernorate,
    byStatus,
    topNeeds,
    highestPriority,
  };
}

const STATUS_TONE: Record<string, string> = {
  new: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-900/60",
  under_review: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900/60",
  verified: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900/60",
  assigned: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-200 dark:border-violet-900/60",
  escalated: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60",
  resolved: "bg-green-50 text-green-700 border-green-200 dark:bg-green-950/40 dark:text-green-200 dark:border-green-900/60",
  rejected: "bg-gray-50 text-gray-600 border-gray-200 dark:bg-gray-900/40 dark:text-gray-300 dark:border-gray-800",
  unknown: "bg-muted text-muted-foreground border-border",
};

interface Props {
  /** Optional override for tests so we can render with a synthetic case set. */
  cases?: readonly CaseLike[];
  /** Optional injected stamp for deterministic snapshot tests. */
  stampOverride?: Date;
}

export default function OperationalSnapshot({ cases, stampOverride }: Props = {}) {
  const { t, isRtl } = useLanguage();
  const lang: "ar" | "en" = isRtl ? "ar" : "en";

  // We deliberately don't pass any filter; this is the platform-wide
  // snapshot. The hook tolerates a missing prefix and is already cached
  // by React Query, so two callers (this widget + a queue page) share
  // the same fetch.
  const { data, isLoading, isError } = useListCases({});
  const allCases = useMemo<readonly CaseLike[]>(() => {
    if (cases) return cases;
    if (!data) return [];
    const list = (data as any).cases ?? (Array.isArray(data) ? data : []);
    return list as readonly CaseLike[];
  }, [cases, data]);

  const snapshot = useMemo(() => computeSnapshot(allCases), [allCases]);
  const stamp = stampOverride ?? new Date();
  const stampLabel = stamp.toLocaleString(isRtl ? "ar-EG" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "short",
  });

  if (!cases && isLoading) {
    return (
      <div
        className="mb-6 rounded-2xl border bg-card p-5 shadow-sm"
        data-testid="operational-snapshot-loading"
        aria-busy="true"
      >
        <div className="h-5 w-48 rounded bg-muted rc-shimmer mb-3" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-16 rounded-lg bg-muted rc-shimmer" />
          ))}
        </div>
      </div>
    );
  }

  if (!cases && isError) {
    return (
      <div
        className="mb-6 rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"
        data-testid="operational-snapshot-error"
        role="alert"
      >
        {isRtl ? "تَعَذَّرَ تَحميل لَوحة الحالة الآن." : "Couldn't load the snapshot right now."}
      </div>
    );
  }

  return (
    <section
      className="mb-6 rounded-2xl border bg-card p-5 shadow-sm"
      aria-label={isRtl ? "لَوحة الحالة التَّشغيليّة" : "Operational snapshot"}
      data-testid="operational-snapshot"
    >
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {isRtl ? "لَوحة الحالة التَّشغيليّة" : "Operational snapshot"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {isRtl
              ? `إجمالي ${snapshot.total} حالة · ${snapshot.active} نَشِطة الآن`
              : `${snapshot.total} cases total · ${snapshot.active} active right now`}
          </p>
        </div>
        <div className="text-[11px] text-muted-foreground tabular-nums" data-testid="operational-snapshot-stamp">
          {isRtl ? "آخِر تَحديث" : "Updated"} · {stampLabel}
        </div>
      </header>

      {/* By-governorate row */}
      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {isRtl ? "التَّوزيع حَسَب المُحافَظة" : "By governorate"}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {snapshot.byGovernorate.map(({ gov, count, activeCount }) => (
            <div
              key={gov.code}
              className="rounded-lg border bg-background p-3 text-center"
              data-testid={`snapshot-gov-${gov.code}`}
            >
              <div className="text-xs font-medium text-foreground">{gov[lang]}</div>
              <div className="mt-1 text-2xl font-bold text-foreground tabular-nums" data-testid={`snapshot-gov-${gov.code}-count`}>
                {count}
              </div>
              <div className="text-[11px] text-muted-foreground tabular-nums">
                {isRtl ? `نَشِطة ${activeCount}` : `${activeCount} active`}
              </div>
            </div>
          ))}
        </div>
        {snapshot.unmappedGovernorate > 0 && (
          <div
            className="mt-2 text-[11px] text-muted-foreground"
            data-testid="snapshot-unmapped"
          >
            {isRtl
              ? `+ ${snapshot.unmappedGovernorate} حالة بِدون مُحافَظة مَعروفة`
              : `+ ${snapshot.unmappedGovernorate} with unrecognized governorate`}
          </div>
        )}
      </div>

      {/* By-status row */}
      <div className="mt-5">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {isRtl ? "التَّوزيع حَسَب الحالة" : "By status"}
        </div>
        <div className="flex flex-wrap gap-2">
          {[...ACTIVE_STATUSES, ...TERMINAL_STATUSES].map((s) => {
            const count = snapshot.byStatus[s] ?? 0;
            return (
              <span
                key={s}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${STATUS_TONE[s]}`}
                data-testid={`snapshot-status-${s}`}
              >
                <span>{t(`status.${s}`)}</span>
                <span className="font-bold tabular-nums">{count}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Top needs row */}
      {snapshot.topNeeds.length > 0 && (
        <div className="mt-5">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {isRtl ? "أَكثَر الاِحتِياجات طَلَبًا" : "Top needs requested"}
          </div>
          <div className="flex flex-wrap gap-2">
            {snapshot.topNeeds.map(({ key, count }) => (
              <span
                key={key}
                className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-1 text-xs"
                data-testid={`snapshot-need-${key}`}
              >
                <span className="text-muted-foreground">{t(`need.${key}`)}</span>
                <span className="font-bold text-foreground tabular-nums">{count}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
