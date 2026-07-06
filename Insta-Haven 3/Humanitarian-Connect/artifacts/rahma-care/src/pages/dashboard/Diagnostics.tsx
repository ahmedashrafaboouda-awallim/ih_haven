import React from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  useGetMigrationHistory,
  useResolveMigrationFailure,
  useUnresolveMigrationFailure,
  useRefineApplyTimes,
  getGetMigrationHistoryQueryKey,
  useGetMe,
} from "@workspace/api-client-react";
import type { MigrationFailure } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Copy, AlertTriangle as AlertWarn } from "lucide-react";

// Sentinel for the URL filter that explicitly means "show every boot" so the
// share link round-trips a user's "Show all boots" choice instead of silently
// defaulting back to the latest boot on reload.
const ALL_BOOTS_PARAM = "all";

function readBootParam(): number | "all" | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("boot");
  if (raw == null) return null;
  if (raw === ALL_BOOTS_PARAM) return "all";
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const HIDE_NOOP_BOOTS_STORAGE_KEY = "rahma_diagnostics_hide_noop_boots";

function readInitialHideNoOpBoots(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const saved = window.localStorage.getItem(HIDE_NOOP_BOOTS_STORAGE_KEY);
    if (saved === "true") return true;
    if (saved === "false") return false;
  } catch {
    /* ignore */
  }
  return true;
}

// Persist the selected boot row across reloads so admins who keep
// returning to the same older deploy don't have to re-click it every
// time. Mirrors the hide-no-op-boots toggle key.
const SELECTED_BOOT_STORAGE_KEY = "rahma_diagnostics_selected_boot";

function readSavedBootSelection(): number | "all" | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(SELECTED_BOOT_STORAGE_KEY);
    if (saved == null) return null;
    if (saved === ALL_BOOTS_PARAM) return "all";
    const n = Number.parseInt(saved, 10);
    if (Number.isFinite(n) && n > 0) return n;
  } catch {
    /* ignore */
  }
  return null;
}

// URL wins over storage so shared `?boot=` links keep deterministic
// behavior; otherwise restore whichever row the admin was last viewing.
function readInitialBootSelection(): number | "all" | null {
  return readBootParam() ?? readSavedBootSelection();
}

// Given a 1-based character cursor returned by postgres alongside the
// failing SQL, figure out which slice of the statement to highlight.
// Postgres typically points at the start of the offending token, so we
// extend the highlight to the end of that token (an identifier-like run
// of word characters). For non-word characters we just highlight a
// single character so the cursor is still visible. Returns null when
// the position is missing or out of range — the caller falls back to
// rendering the statement without any highlight in that case.
function computeHighlightRange(
  statement: string,
  position: number | null | undefined,
): { start: number; end: number } | null {
  if (position == null) return null;
  if (!Number.isFinite(position) || position < 1) return null;
  const start = Math.floor(position) - 1;
  if (start >= statement.length) return null;
  const ch = statement.charAt(start);
  if (/[A-Za-z0-9_]/.test(ch)) {
    let end = start + 1;
    while (end < statement.length && /[A-Za-z0-9_]/.test(statement.charAt(end))) {
      end++;
    }
    return { start, end };
  }
  return { start, end: start + 1 };
}

// Translate a 1-based character offset into a (line, column) pair so we
// can show admins something like "line 7, col 12" alongside the
// underline. Both line and column are 1-based.
function positionToLineCol(
  statement: string,
  position: number,
): { line: number; column: number } {
  const idx = Math.max(0, Math.min(statement.length, Math.floor(position) - 1));
  let line = 1;
  let lastNl = -1;
  for (let i = 0; i < idx; i++) {
    if (statement.charCodeAt(i) === 10 /* \n */) {
      line++;
      lastNl = i;
    }
  }
  return { line, column: idx - lastNl };
}

export default function Diagnostics() {
  const { isRtl } = useLanguage();
  const { data, isLoading, error } = useGetMigrationHistory();
  const { data: me } = useGetMe();
  const { toast } = useToast();
  const qc = useQueryClient();
  const canResolve = !!(me as { permissions?: string[] } | undefined)
    ?.permissions?.includes?.("diagnostics:write");
  const resolveFailure = useResolveMigrationFailure();
  const unresolveFailure = useUnresolveMigrationFailure();
  const refineApplyTimes = useRefineApplyTimes();
  // Holds the failure whose full SQL should be shown in the modal. Null
  // means the modal is closed. We capture the entire failure object (not
  // just the id) so the modal can render even after a refetch removes the
  // row from the table — the user-facing dialog won't suddenly go blank
  // mid-read.
  const [openFailure, setOpenFailure] = React.useState<MigrationFailure | null>(
    null,
  );
  // Tracks the "just copied" state for each modal copy button so we can flip
  // the icon to a checkmark and disable the button briefly. We reset both
  // whenever the modal opens for a different failure.
  const [copiedSql, setCopiedSql] = React.useState(false);
  const [copiedError, setCopiedError] = React.useState(false);
  React.useEffect(() => {
    setCopiedSql(false);
    setCopiedError(false);
  }, [openFailure?.id]);
  const copyToClipboard = async (
    text: string,
    kind: "sql" | "error",
  ) => {
    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard?.writeText
      ) {
        await navigator.clipboard.writeText(text);
      } else {
        // Fallback for older browsers / non-secure contexts where the async
        // Clipboard API is unavailable.
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "absolute";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      if (kind === "sql") {
        setCopiedSql(true);
        window.setTimeout(() => setCopiedSql(false), 2000);
      } else {
        setCopiedError(true);
        window.setTimeout(() => setCopiedError(false), 2000);
      }
      toast({
        title: isRtl ? "تم النسخ" : "Copied",
        description: isRtl
          ? kind === "sql"
            ? "تم نسخ عبارة SQL إلى الحافظة"
            : "تم نسخ رسالة الخطأ إلى الحافظة"
          : kind === "sql"
            ? "SQL statement copied to clipboard"
            : "Error message copied to clipboard",
      });
    } catch {
      toast({
        title: isRtl ? "فشل النسخ" : "Copy failed",
        description: isRtl
          ? "تعذّر النسخ إلى الحافظة"
          : "Could not copy to the clipboard",
        variant: "destructive",
      });
    }
  };
  const onCopySql = () => {
    if (!openFailure?.statementText) return;
    void copyToClipboard(openFailure.statementText, "sql");
  };
  const onCopyError = () => {
    if (!openFailure?.errorMessage) return;
    void copyToClipboard(openFailure.errorMessage, "error");
  };
  const onRefineApplyTimes = () => {
    refineApplyTimes.mutate(undefined, {
      onSuccess: (data: any) => {
        qc.invalidateQueries({ queryKey: getGetMigrationHistoryQueryKey() });
        toast({
          title: isRtl ? "اكتمل الضبط" : "Refinement complete",
          description:
            data.refined === 0
              ? isRtl
                ? "لا توجد طوابع تقريبية تحتاج إلى تحديث — جميعها تمتلك الحد الأمثل بالفعل."
                : "No approximate timestamps needed updating — all were already at the tightest available bound."
              : isRtl
                ? `تم تحديث ${data.refined} طابع زمني تقريبي إلى حد أدق.`
                : `${data.refined} approximate timestamp${data.refined === 1 ? "" : "s"} updated to a tighter bound.`,
        });
      },
      onError: () => {
        toast({
          title: isRtl ? "تعذّر الضبط" : "Refinement failed",
          description: isRtl
            ? "حدث خطأ أثناء إعادة تشغيل الاستدلال. حاول مرة أخرى."
            : "Something went wrong re-running the backfill. Try again.",
          variant: "destructive",
        });
      },
    });
  };

  const onResolveFailure = (failureId: number) => {
    resolveFailure.mutate(
      { id: failureId },
      {
        onSuccess: () => {
          // Refetch the migration history so the row immediately renders
          // with its new muted "Resolved" badge instead of full red.
          qc.invalidateQueries({
            queryKey: getGetMigrationHistoryQueryKey(),
          });
          toast({
            title: isRtl ? "تمّ التأشير كمحلول" : "Marked as resolved",
            description: isRtl
              ? "سيظل الإخفاق ظاهرًا في السجل بنمط مكتوم."
              : "The failure will stay in the log in a muted style.",
          });
        },
        onError: () => {
          toast({
            title: isRtl ? "تعذّر التأشير كمحلول" : "Could not mark resolved",
            description: isRtl
              ? "حدث خطأ أثناء تحديث الحالة."
              : "Something went wrong updating the status.",
            variant: "destructive",
          });
        },
      },
    );
  };
  // Reopen a previously-resolved failure: clears resolved_at server-side
  // and re-paints the row red. Used when an admin clicked "Mark resolved"
  // on the wrong row, or when the underlying issue actually re-surfaced
  // on a later boot. The previous resolved timestamp is preserved in
  // `resolutionHistory` so the toggle audit trail isn't lost.
  const onUnresolveFailure = (failureId: number) => {
    unresolveFailure.mutate(
      { id: failureId },
      {
        onSuccess: () => {
          qc.invalidateQueries({
            queryKey: getGetMigrationHistoryQueryKey(),
          });
          toast({
            title: isRtl ? "تمّت إعادة الفتح" : "Marked as open again",
            description: isRtl
              ? "سيظهر الإخفاق مجددًا بنمط بارز حتى تتم معالجته."
              : "The failure will render in red again until it's acknowledged.",
          });
        },
        onError: () => {
          toast({
            title: isRtl ? "تعذّرت إعادة الفتح" : "Could not reopen",
            description: isRtl
              ? "حدث خطأ أثناء تحديث الحالة."
              : "Something went wrong updating the status.",
            variant: "destructive",
          });
        },
      },
    );
  };

  const migrations = data?.migrations ?? [];
  const boots = data?.boots ?? [];
  const latestBoot = data?.latestBoot ?? null;

  // selectedBootId encodes the visible scope:
  //   number  -> filter the migrations table to just that boot
  //   "all"   -> explicitly show every boot (shareable via ?boot=all)
  //   null    -> uninitialised; fall back to the most recent boot
  const [selectedBootId, setSelectedBootId] = React.useState<
    number | "all" | null
  >(() => readInitialBootSelection());

  const [hideNoOpBoots, setHideNoOpBoots] = React.useState<boolean>(
    readInitialHideNoOpBoots,
  );

  // Sort state for the past-deploys table. A single column is active at a
  // time; clicking a different header resets the previous indicator. The
  // first click on any column jumps to "desc" (largest / slowest / most
  // failures first) because the user story across every sortable column
  // is "find the worst offenders". Subsequent clicks cycle to asc, then
  // back to null (the API's chronological order). Rows missing the sort
  // key (e.g. durationMs == null, startedAt == null) always pin to the
  // bottom regardless of direction so "missing data" rows don't bubble
  // to the top.
  type BootSortColumn = "started" | "migrations" | "duration" | "failures";
  const [bootsSort, setBootsSort] = React.useState<{
    column: BootSortColumn;
    direction: "asc" | "desc";
  } | null>(null);

  const cycleBootsSort = React.useCallback((column: BootSortColumn) => {
    setBootsSort((prev) => {
      if (prev == null || prev.column !== column) {
        return { column, direction: "desc" };
      }
      if (prev.direction === "desc") return { column, direction: "asc" };
      return null;
    });
  }, []);

  // Back-compat alias used by tests that target the duration column directly.
  const bootsDurationSort: "asc" | "desc" | null =
    bootsSort?.column === "duration" ? bootsSort.direction : null;
  const cycleBootsDurationSort = React.useCallback(
    () => cycleBootsSort("duration"),
    [cycleBootsSort],
  );

  React.useEffect(() => {
    try {
      window.localStorage.setItem(
        HIDE_NOOP_BOOTS_STORAGE_KEY,
        hideNoOpBoots ? "true" : "false",
      );
    } catch {
      /* ignore */
    }
  }, [hideNoOpBoots]);

  const visibleBoots = React.useMemo(() => {
    const filtered = hideNoOpBoots
      ? boots.filter((b) => b.migrationCount > 0)
      : boots;
    if (bootsSort == null) return filtered;
    // Pluck the comparable key for each row, returning null when the row
    // has no value for the active column. Null rows always sort last
    // regardless of direction, mirroring the duration column's behavior.
    const keyOf = (b: (typeof filtered)[number]): number | null => {
      switch (bootsSort.column) {
        case "duration":
          return b.durationMs ?? null;
        case "migrations":
          return b.migrationCount ?? null;
        case "failures":
          return (b.failures ?? []).length;
        case "started": {
          const t = b.startedAt ? Date.parse(b.startedAt) : NaN;
          return Number.isFinite(t) ? t : null;
        }
      }
    };
    // Copy before sorting — the underlying array comes straight from the
    // query cache and must not be mutated.
    const sorted = filtered.slice();
    sorted.sort((a, b) => {
      const ak = keyOf(a);
      const bk = keyOf(b);
      if (ak == null && bk == null) return 0;
      if (ak == null) return 1;
      if (bk == null) return -1;
      const diff = ak - bk;
      return bootsSort.direction === "asc" ? diff : -diff;
    });
    return sorted;
  }, [boots, hideNoOpBoots, bootsSort]);
  const hiddenBootCount = boots.length - visibleBoots.length;

  // Listen for browser Back/Forward navigation so the filter follows the URL.
  // We don't subscribe to wouter here because it only notifies on path
  // changes, not query-string changes.
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    function onPopState() {
      setSelectedBootId(readBootParam());
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Compute the URL that would represent a given filter value, or null if
  // the URL already matches (so callers can skip a no-op history write).
  const buildUrlForFilter = React.useCallback(
    (value: number | "all" | null): string | null => {
      if (typeof window === "undefined") return null;
      const params = new URLSearchParams(window.location.search);
      const current = params.get("boot");
      let desired: string | null;
      if (value === "all") desired = ALL_BOOTS_PARAM;
      else if (typeof value === "number") desired = String(value);
      else desired = null;
      if (current === desired) return null;
      if (desired == null) params.delete("boot");
      else params.set("boot", desired);
      const qs = params.toString();
      return (
        window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash
      );
    },
    [],
  );

  // Explicit user action (row click, "Show all boots", "Clear filter") —
  // push a new history entry so Back/Forward step through the admin's
  // previous filter selections.
  const selectBoot = React.useCallback(
    (value: number | "all") => {
      setSelectedBootId(value);
      if (typeof window === "undefined") return;
      const newUrl = buildUrlForFilter(value);
      if (newUrl != null) window.history.pushState(null, "", newUrl);
    },
    [buildUrlForFilter],
  );

  // Resolve the selection once data lands. Three cases:
  //   1. selectedBootId is null (first-time visit, no URL or storage) ->
  //      fall back to the most recent boot so admins land on the current
  //      deploy instead of an unfiltered ledger.
  //   2. selectedBootId is a number that no longer matches any boot (e.g.
  //      a stale localStorage value pointing at a pruned deploy) -> also
  //      fall back to the most recent boot, otherwise the migration table
  //      would render empty with no obvious recovery.
  //   3. selectedBootId is "all" or a still-valid number -> keep as-is.
  // In every case we also reconcile the URL via replaceState so the
  // address bar reflects the displayed scope without adding a spurious
  // history entry.
  React.useEffect(() => {
    if (boots.length === 0) return;
    const fallbackId = boots[0]!.id;
    let resolved: number | "all";
    if (selectedBootId === "all") {
      resolved = "all";
    } else if (
      typeof selectedBootId === "number" &&
      boots.some((b) => b.id === selectedBootId)
    ) {
      resolved = selectedBootId;
    } else {
      resolved = fallbackId;
    }
    if (resolved !== selectedBootId) {
      setSelectedBootId(resolved);
    }
    if (typeof window !== "undefined") {
      const newUrl = buildUrlForFilter(resolved);
      if (newUrl != null) window.history.replaceState(null, "", newUrl);
    }
  }, [boots, selectedBootId, buildUrlForFilter]);

  // Persist the current selection so the next page load starts on the
  // same deploy. We skip the transient "uninitialised" null state to
  // avoid clobbering a previously-saved selection before the resolver
  // effect above has had a chance to pick a real value.
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (selectedBootId == null) return;
    try {
      window.localStorage.setItem(
        SELECTED_BOOT_STORAGE_KEY,
        selectedBootId === "all" ? ALL_BOOTS_PARAM : String(selectedBootId),
      );
    } catch {
      /* ignore */
    }
  }, [selectedBootId]);

  // Resolve the active filter to a concrete boot id (or null = no filter).
  const activeBootId: number | null =
    typeof selectedBootId === "number" ? selectedBootId : null;

  // Capture the document title that was present when this page mounted so we
  // can restore it exactly on unmount, regardless of how many times the
  // title-update effect below fires (it may run multiple times as boots data
  // arrives or the selection changes). Using a ref means the value is
  // captured once and never overwritten by subsequent renders.
  const preMountTitle = React.useRef<string>(
    typeof document !== "undefined" ? document.title : "",
  );
  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const captured = document.title;
    preMountTitle.current = captured;
    return () => {
      document.title = preMountTitle.current;
    };
    // Empty deps — runs only on mount/unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mirror the active boot filter into document.title so the browser tab and
  // history entries make it obvious which deploy each one corresponds to.
  // Triaging multiple boots side-by-side previously meant every tab said
  // "Diagnostics" — now they say "Diagnostics — boot #42" / "all boots" /
  // just "Diagnostics" before the filter has been resolved.
  // When the selected boot (or any boot in "all" view) has unresolved
  // failures we append a "(N failed)" marker so admins can spot the broken
  // tab at a glance without clicking into each one.
  // Restoration on unmount is handled by the effect above — this one only
  // writes, never reads back, so adding `boots` to the deps is safe.
  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const base = isRtl ? "تشخيصات" : "Diagnostics";
    let suffix = "";
    let failureMarker = "";
    if (typeof selectedBootId === "number") {
      suffix = isRtl
        ? ` — الإقلاع رقم ${selectedBootId}`
        : ` — boot #${selectedBootId}`;
      const boot = boots.find((b) => b.id === selectedBootId);
      const openCount = (boot?.failures ?? []).filter(
        (f) => f.resolvedAt == null,
      ).length;
      if (openCount > 0) {
        failureMarker = isRtl
          ? ` (${openCount} فشل)`
          : ` (${openCount} failed)`;
      }
    } else if (selectedBootId === "all") {
      suffix = isRtl ? " — كل الإقلاعات" : " — all boots";
      const openCount = boots.reduce(
        (sum, b) =>
          sum + (b.failures ?? []).filter((f) => f.resolvedAt == null).length,
        0,
      );
      if (openCount > 0) {
        failureMarker = isRtl
          ? ` (${openCount} فشل)`
          : ` (${openCount} failed)`;
      }
    }
    document.title = `${base}${suffix}${failureMarker}`;
  }, [selectedBootId, isRtl, boots]);
  const selectedBoot = React.useMemo(
    () =>
      activeBootId == null
        ? null
        : boots.find((b) => b.id === activeBootId) ?? null,
    [boots, activeBootId],
  );

  // Newest migrations first within the visible set.
  const ordered = React.useMemo(
    () => [...migrations].sort((a, b) => b.id - a.id),
    [migrations],
  );

  const visibleMigrations = React.useMemo(() => {
    if (activeBootId == null) return ordered;
    return ordered.filter((m) => m.bootId === activeBootId);
  }, [ordered, activeBootId]);

  const newThisBoot = ordered.filter((m) => m.appliedThisBoot);
  const unknownMigrations = ordered.filter((m) => m.tag == null);
  // Only count still-open failures in the latest-boot header pill so that
  // once an admin has acknowledged the bad deploy the red "N failed" badge
  // stops nagging them. The full list (including resolved entries) is still
  // available in the past-deploys table below.
  const latestBootFailuresAll = latestBoot?.failures ?? [];
  const latestBootFailures = latestBootFailuresAll.filter(
    (f) => f.resolvedAt == null,
  );

  // Group migration tags per boot so each row in the past-deploys list can
  // show a compact "0007_foo, 0008_bar" summary instead of forcing admins to
  // filter the table by hash to discover what shipped together.
  const tagsByBoot = React.useMemo(() => {
    const map = new Map<number, string[]>();
    // Walk migrations in ascending id order so the per-boot tag list stays
    // in apply order ("0007_foo, 0008_bar"), not reverse-display order.
    const ascending = [...migrations].sort((a, b) => a.id - b.id);
    for (const m of ascending) {
      if (m.bootId == null) continue;
      const existing = map.get(m.bootId);
      const label = m.tag ?? `#${m.id}`;
      if (existing) existing.push(label);
      else map.set(m.bootId, [label]);
    }
    return map;
  }, [migrations]);

  const MAX_TAGS_PER_BOOT = 3;

  // Threshold for flagging a boot as unusually slow. A boot is considered
  // "slow" if its migrate-run duration is at least this many times the median
  // duration of boots with a recorded duration. Tuned conservatively so only
  // genuine outliers (e.g. a 10s run when the median is 200ms) light up; bump
  // this up to suppress noise or down to catch milder regressions.
  const SLOW_BOOT_MULTIPLIER = 3;
  // Don't bother flagging boots that finished quickly in absolute terms even
  // if they technically exceed the multiple — a 90 ms run is never a problem
  // worth surfacing, regardless of how fast the median is.
  const SLOW_BOOT_MIN_MS = 250;

  // Compute the median of the recorded durations once so the threshold check
  // is O(1) per row. Boots without a recorded duration are excluded so they
  // neither inflate the median nor get flagged themselves.
  const slowBootThresholdMs = React.useMemo<number | null>(() => {
    const durations = boots
      .map((b) => b.durationMs)
      .filter((d): d is number => d != null && d >= 0)
      .sort((a, b) => a - b);
    if (durations.length === 0) return null;
    const mid = Math.floor(durations.length / 2);
    const median =
      durations.length % 2 === 0
        ? (durations[mid - 1]! + durations[mid]!) / 2
        : durations[mid]!;
    if (median <= 0) return null;
    return Math.max(median * SLOW_BOOT_MULTIPLIER, SLOW_BOOT_MIN_MS);
  }, [boots]);

  // Render a boot's migrate-run duration in a human-friendly form. Sub-second
  // runs show milliseconds, runs under a minute show seconds, longer runs
  // collapse to minutes + seconds. Null values mean the boot predates the
  // finished_at column or was still in flight when surveyed.
  function formatDuration(ms: number | null): string {
    if (ms == null) return "—";
    if (ms < 1000) return `${ms} ms`;
    const seconds = ms / 1000;
    if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 2 : 1)} s`;
    const wholeMinutes = Math.floor(seconds / 60);
    const remSeconds = Math.round(seconds - wholeMinutes * 60);
    return `${wholeMinutes} min ${remSeconds} s`;
  }

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">
          {isRtl ? "سجل ترحيلات قاعدة البيانات" : "Database Migration History"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isRtl
            ? "كل ترحيل تم تطبيقه على قاعدة البيانات، مع تمييز ما طُبِّق خلال آخر إقلاع للخادم."
            : "Every migration applied to the database, with the ones run during the most recent server boot highlighted."}
        </p>
      </div>

      <div
        className="mb-6 rounded-xl border bg-card p-4"
        data-testid="diagnostics-latest-boot"
      >
        <div className="text-sm font-semibold">
          {isRtl ? "آخر إقلاع للخادم" : "Most recent boot"}
        </div>
        {latestBoot ? (
          <div className="mt-1 text-sm text-muted-foreground">
            <span data-testid="diagnostics-latest-boot-time">
              {new Date(latestBoot.startedAt).toLocaleString()}
            </span>
            {" — "}
            {newThisBoot.length === 0 ? (
              <span data-testid="diagnostics-latest-boot-summary">
                {isRtl
                  ? "لم يُطبَّق أي ترحيل جديد."
                  : "No new migrations were applied."}
              </span>
            ) : (
              <span data-testid="diagnostics-latest-boot-summary">
                {isRtl
                  ? `طُبِّق ${newThisBoot.length} ترحيلًا جديدًا.`
                  : `${newThisBoot.length} new migration${newThisBoot.length === 1 ? "" : "s"} applied.`}
              </span>
            )}
            {latestBootFailures.length > 0 && (
              <span
                className="ms-2 inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-0.5 font-semibold text-destructive"
                data-testid="diagnostics-latest-boot-failures"
                title={latestBootFailures
                  .map((f) => {
                    const stmt =
                      f.statementIndex != null && f.statementCount != null
                        ? ` (${isRtl ? `العبارة ${f.statementIndex} من ${f.statementCount}` : `statement ${f.statementIndex} of ${f.statementCount}`})`
                        : "";
                    const head = `${f.tag}${stmt}: ${f.errorMessage}`;
                    return f.statementSnippet
                      ? `${head}\nSQL: ${f.statementSnippet}`
                      : head;
                  })
                  .join("\n\n")}
              >
                <span aria-hidden="true">✕</span>
                {isRtl
                  ? `${latestBootFailures.length} فشل`
                  : `${latestBootFailures.length} failed`}
              </span>
            )}
          </div>
        ) : (
          <div className="mt-1 text-sm text-muted-foreground">
            {isRtl
              ? "لم يُسجَّل أي إقلاع بعد."
              : "No boots have been recorded yet."}
          </div>
        )}
      </div>

      {unknownMigrations.length > 0 && (
        <div
          className="mb-6 rounded-xl border border-amber-500/40 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
          data-testid="diagnostics-unknown-banner"
        >
          <div className="font-semibold">
            {isRtl
              ? `تحذير: ${unknownMigrations.length} ترحيل${unknownMigrations.length === 1 ? "" : "ًا"} غير معروف`
              : `Warning: ${unknownMigrations.length} unknown migration${unknownMigrations.length === 1 ? "" : "s"} detected`}
          </div>
          <div className="mt-1">
            {isRtl
              ? "هذه الصفوف تعني أن ترحيلًا طُبِّق على قاعدة البيانات سابقًا ولكنه لم يعد موجودًا في الشيفرة. يشير هذا عادةً إلى انحراف في المخطط: راجع تاريخ المستودع للعثور على الترحيل المحذوف، أو استشر فريق الهندسة قبل تطبيق ترحيلات جديدة."
              : "These rows mean a migration was applied to the database in a past deploy but no longer exists in the codebase. This usually signals schema drift: check the repo history to find the removed migration, or consult engineering before applying further migrations."}
          </div>
        </div>
      )}

      {/* Past deploys list. Each row is selectable; the migration table
          below filters to just the migrations applied during the chosen
          boot. An "All boots" toggle restores the unfiltered ledger view. */}
      <div
        className="mb-6 rounded-xl border bg-card overflow-x-auto"
        data-testid="diagnostics-boots"
      >
        <div className="flex items-center justify-between border-b p-3 gap-3 flex-wrap">
          <div className="text-sm font-semibold">
            {isRtl ? "سجل الإقلاعات السابقة" : "Past deploys"}
          </div>
          <div className="flex items-center gap-4">
            <label
              className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none"
              data-testid="diagnostics-hide-noop-boots-label"
            >
              <input
                type="checkbox"
                className="h-3.5 w-3.5"
                checked={hideNoOpBoots}
                onChange={(e) => setHideNoOpBoots(e.target.checked)}
                data-testid="diagnostics-hide-noop-boots"
              />
              <span>
                {isRtl
                  ? `إخفاء الإقلاعات بدون ترحيلات${hiddenBootCount > 0 ? ` (${hiddenBootCount})` : ""}`
                  : `Hide no-op boots${hiddenBootCount > 0 ? ` (${hiddenBootCount})` : ""}`}
              </span>
            </label>
            <button
              type="button"
              className={`text-xs underline-offset-2 hover:underline ${
                activeBootId == null
                  ? "text-muted-foreground"
                  : "text-primary"
              }`}
              onClick={() => selectBoot("all")}
              data-testid="diagnostics-show-all-boots"
              disabled={activeBootId == null}
            >
              {isRtl ? "عرض كل الإقلاعات" : "Show all boots"}
            </button>
          </div>
        </div>
        {boots.length === 0 ? (
          <div
            className="p-6 text-center text-sm text-muted-foreground"
            data-testid="diagnostics-boots-empty"
          >
            {isRtl ? "لا توجد إقلاعات مسجَّلة." : "No boots recorded yet."}
          </div>
        ) : (
          (() => {
            // Inline helper so each sortable header renders with the exact
            // same affordance (neutral ArrowUpDown when inactive, primary
            // ArrowDown/ArrowUp when active) and accessibility attributes
            // that the Duration column originally introduced. Defined inside
            // the JSX block to capture isRtl / bootsSort / cycleBootsSort
            // without adding props or moving everything to a module-scope
            // component.
            const renderSortHeader = (
              column: BootSortColumn,
              labelEn: string,
              labelAr: string,
              testId: string,
            ) => {
              const active = bootsSort?.column === column;
              const direction = active ? bootsSort!.direction : null;
              const ariaLabel = isRtl
                ? direction === "desc"
                  ? `ترتيب حسب ${labelAr} (تنازليًا، اضغط للترتيب التصاعدي)`
                  : direction === "asc"
                    ? `ترتيب حسب ${labelAr} (تصاعديًا، اضغط لإلغاء الترتيب)`
                    : `ترتيب حسب ${labelAr}`
                : direction === "desc"
                  ? `Sort by ${labelEn} (descending, click to sort ascending)`
                  : direction === "asc"
                    ? `Sort by ${labelEn} (ascending, click to clear)`
                    : `Sort by ${labelEn}`;
              return (
                <th
                  className="text-start p-3"
                  aria-sort={
                    direction === "asc"
                      ? "ascending"
                      : direction === "desc"
                        ? "descending"
                        : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => cycleBootsSort(column)}
                    className="inline-flex items-center gap-1 font-semibold hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                    data-testid={testId}
                    data-sort-direction={direction ?? "none"}
                    aria-label={ariaLabel}
                  >
                    <span>{isRtl ? labelAr : labelEn}</span>
                    {direction === "desc" ? (
                      <ArrowDown
                        className="h-3.5 w-3.5 text-primary"
                        aria-hidden="true"
                      />
                    ) : direction === "asc" ? (
                      <ArrowUp
                        className="h-3.5 w-3.5 text-primary"
                        aria-hidden="true"
                      />
                    ) : (
                      <ArrowUpDown
                        className="h-3.5 w-3.5 text-muted-foreground/60"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </th>
              );
            };
            return (
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/30">
              <tr>
                <th className="text-start p-3">{isRtl ? "المعرف" : "Boot"}</th>
                {renderSortHeader(
                  "started",
                  "Started",
                  "بدأ في",
                  "diagnostics-boots-sort-started",
                )}
                {renderSortHeader(
                  "migrations",
                  "Migrations",
                  "عدد الترحيلات",
                  "diagnostics-boots-sort-migrations",
                )}
                {renderSortHeader(
                  "duration",
                  "Duration",
                  "المدة",
                  "diagnostics-boots-sort-duration",
                )}
                <th className="text-start p-3">
                  {isRtl ? "الوسوم" : "Tags"}
                </th>
                {renderSortHeader(
                  "failures",
                  "Failures",
                  "إخفاقات",
                  "diagnostics-boots-sort-failures",
                )}
                <th className="text-start p-3" />
              </tr>
            </thead>
            <tbody>
              {visibleBoots.map((b) => {
                const selected = activeBootId === b.id;
                const isLatest = latestBoot?.id === b.id;
                const failures = b.failures ?? [];
                const hasFailures = failures.length > 0;
                // Only paint the entire row destructive while at least one
                // failure on it is still unresolved. Rows whose failures
                // have all been acknowledged drop back to the normal
                // selected/hover styling so the past-deploys list reflects
                // current health, not historical pain.
                const hasUnresolvedFailures = failures.some(
                  (f) => f.resolvedAt == null,
                );
                return (
                  <tr
                    key={b.id}
                    className={`border-b last:border-0 cursor-pointer hover:bg-muted/30 ${
                      hasUnresolvedFailures
                        ? "bg-destructive/5"
                        : selected
                          ? "bg-primary/5"
                          : ""
                    }`}
                    data-has-failures={hasFailures ? "true" : "false"}
                    data-has-unresolved-failures={
                      hasUnresolvedFailures ? "true" : "false"
                    }
                    onClick={() => selectBoot(b.id)}
                    data-testid={`diagnostics-boot-${b.id}`}
                    data-selected={selected ? "true" : "false"}
                  >
                    <td className="p-3 font-mono text-xs text-muted-foreground">
                      #{b.id}
                      {isLatest && (
                        <Badge
                          variant="outline"
                          className="ms-2 text-[10px]"
                          data-testid={`diagnostics-boot-${b.id}-latest`}
                        >
                          {isRtl ? "الأحدث" : "Latest"}
                        </Badge>
                      )}
                    </td>
                    <td className="p-3 text-muted-foreground whitespace-nowrap font-mono text-xs">
                      {new Date(b.startedAt).toLocaleString()}
                    </td>
                    <td
                      className="p-3 text-xs"
                      data-testid={`diagnostics-boot-${b.id}-count`}
                    >
                      {b.migrationCount}
                    </td>
                    <td
                      className="p-3 font-mono text-xs whitespace-nowrap"
                      data-testid={`diagnostics-boot-${b.id}-duration`}
                      title={
                        b.finishedAt
                          ? `${new Date(b.startedAt).toLocaleString()} → ${new Date(
                              b.finishedAt,
                            ).toLocaleString()}`
                          : isRtl
                            ? "لم يُسجَّل وقت الانتهاء لهذا الإقلاع."
                            : "No finish time was recorded for this boot."
                      }
                    >
                      {b.durationMs == null ? (
                        <span className="italic text-muted-foreground">—</span>
                      ) : (
                        <>
                          {formatDuration(b.durationMs)}
                          {slowBootThresholdMs != null &&
                            b.durationMs >= slowBootThresholdMs && (
                              <Badge
                                className="ms-2 border-amber-500/40 bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-900/40 dark:text-amber-100"
                                variant="outline"
                                data-testid={`diagnostics-boot-${b.id}-slow`}
                                title={
                                  isRtl
                                    ? `هذا الإقلاع استغرق ${SLOW_BOOT_MULTIPLIER}× متوسط المدة على الأقل.`
                                    : `This run took at least ${SLOW_BOOT_MULTIPLIER}× the median duration.`
                                }
                              >
                                {isRtl ? "بطيء" : "Slow"}
                              </Badge>
                            )}
                        </>
                      )}
                    </td>
                    <td
                      className="p-3 font-mono text-xs"
                      data-testid={`diagnostics-boot-${b.id}-tags`}
                    >
                      {(() => {
                        const tags = tagsByBoot.get(b.id) ?? [];
                        if (tags.length === 0) {
                          return (
                            <span className="italic text-muted-foreground">
                              {isRtl ? "لا ترحيلات" : "no migrations"}
                            </span>
                          );
                        }
                        const visible = tags.slice(0, MAX_TAGS_PER_BOOT);
                        const overflow = tags.length - visible.length;
                        return (
                          <>
                            <span>{visible.join(", ")}</span>
                            {overflow > 0 && (
                              <span
                                className="ms-1 text-muted-foreground"
                                title={tags.join(", ")}
                                data-testid={`diagnostics-boot-${b.id}-tags-more`}
                              >
                                {isRtl
                                  ? `+${overflow} المزيد`
                                  : `+${overflow} more`}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </td>
                    <td
                      className="p-3 font-mono text-xs"
                      data-testid={`diagnostics-boot-${b.id}-failures`}
                    >
                      {hasFailures ? (
                        <div className="flex flex-col gap-1">
                          {failures.map((f) => {
                            const isResolved = f.resolvedAt != null;
                            const hasStmt =
                              f.statementIndex != null &&
                              f.statementCount != null;
                            const stmtLabel = hasStmt
                              ? isRtl
                                ? `العبارة ${f.statementIndex} من ${f.statementCount}`
                                : `statement ${f.statementIndex} of ${f.statementCount}`
                              : null;
                            const badgeClass = isResolved
                              ? "inline-flex items-start gap-1 rounded-md border border-muted-foreground/30 bg-muted/40 px-2 py-0.5 font-semibold text-muted-foreground line-through decoration-muted-foreground/60 cursor-pointer hover:bg-muted/60 focus:outline-none focus:ring-2 focus:ring-ring"
                              : "inline-flex items-start gap-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-0.5 font-semibold text-destructive cursor-pointer hover:bg-destructive/20 focus:outline-none focus:ring-2 focus:ring-ring";
                            const baseTooltip = stmtLabel
                              ? `${stmtLabel}\n${f.errorMessage}`
                              : f.errorMessage;
                            // For resolved rows, append the timestamp
                            // and (when known) the resolving admin so
                            // hovering the badge tells the full audit
                            // story. Fall back to the raw user id when
                            // the resolver can't be looked up (e.g.
                            // account deleted), and to "unknown admin"
                            // on legacy rows resolved before tracking
                            // shipped. Also surface the failing SQL
                            // snippet (when captured) so admins can
                            // triage without opening source files.
                            const resolverLabel = f.resolvedByName
                              ? f.resolvedByName
                              : f.resolvedByUserId
                                ? f.resolvedByUserId
                                : isRtl
                                  ? "مسؤول غير معروف"
                                  : "unknown admin";
                            const withSnippet = f.statementSnippet
                              ? `${baseTooltip}\n\nSQL: ${f.statementSnippet}`
                              : baseTooltip;
                            // Render the toggle audit trail in the
                            // tooltip so admins can see every prior
                            // resolve / unresolve action without leaving
                            // the page. Empty for failures that have
                            // never been acknowledged.
                            const historyLines = (f.resolutionHistory ?? [])
                              .map((h) => {
                                const label =
                                  h.action === "resolved"
                                    ? isRtl
                                      ? "حُلّ"
                                      : "Resolved"
                                    : isRtl
                                      ? "أُعيد الفتح"
                                      : "Reopened";
                                // Show who toggled this entry alongside
                                // the timestamp so admins can audit the
                                // full back-and-forth without leaving the
                                // page. Falls back to the raw id, then to
                                // "unknown admin" for legacy entries that
                                // predate per-action actor tracking.
                                const actorLabel = h.userName
                                  ? h.userName
                                  : h.userId
                                    ? h.userId
                                    : isRtl
                                      ? "مسؤول غير معروف"
                                      : "unknown admin";
                                const byPrefix = isRtl ? "بواسطة" : "by";
                                return `• ${label}: ${new Date(h.at).toLocaleString()} (${byPrefix} ${actorLabel})`;
                              })
                              .join("\n");
                            const tooltip = isResolved
                              ? `${withSnippet}\n${
                                  isRtl ? "حُلّ في" : "Resolved at"
                                }: ${new Date(
                                  f.resolvedAt!,
                                ).toLocaleString()}\n${
                                  isRtl ? "بواسطة" : "By"
                                }: ${resolverLabel}${
                                  historyLines ? `\n\n${historyLines}` : ""
                                }`
                              : historyLines
                                ? `${withSnippet}\n\n${historyLines}`
                                : withSnippet;
                            return (
                              <div
                                key={f.id}
                                className="flex flex-wrap items-center gap-1.5"
                                data-failure-resolved={
                                  isResolved ? "true" : "false"
                                }
                              >
                                <button
                                  type="button"
                                  className={badgeClass}
                                  title={tooltip}
                                  onClick={(e) => {
                                    // Stop the row click from also
                                    // changing the boot filter when an
                                    // admin opens the SQL modal.
                                    e.stopPropagation();
                                    setOpenFailure(f);
                                  }}
                                  aria-label={
                                    isRtl
                                      ? `عرض عبارة SQL الكاملة لـ ${f.tag}`
                                      : `View full SQL statement for ${f.tag}`
                                  }
                                  data-testid={`diagnostics-boot-${b.id}-failure-${f.id}`}
                                >
                                  <span aria-hidden="true">
                                    {isResolved ? "✓" : "✕"}
                                  </span>
                                  <span className="break-all">{f.tag}</span>
                                  {stmtLabel && (
                                    <span
                                      className="ms-1 font-normal opacity-80"
                                      data-testid={`diagnostics-boot-${b.id}-failure-${f.id}-stmt`}
                                    >
                                      ({stmtLabel})
                                    </span>
                                  )}
                                </button>
                                {isResolved ? (
                                  <>
                                    <span
                                      className="text-[10px] uppercase tracking-wide text-muted-foreground"
                                      data-testid={`diagnostics-boot-${b.id}-failure-${f.id}-resolved`}
                                    >
                                      {isRtl ? "محلول" : "Resolved"}
                                      {/* Inline resolver byline so admins
                                          don't have to hover the badge to
                                          see who took ownership. Shown in
                                          a normal-case lighter weight to
                                          keep the row scannable. */}
                                      <span
                                        className="ms-1 normal-case font-normal text-muted-foreground/80"
                                        data-testid={`diagnostics-boot-${b.id}-failure-${f.id}-resolved-by`}
                                      >
                                        {isRtl ? "بواسطة" : "by"}{" "}
                                        {resolverLabel}
                                      </span>
                                    </span>
                                    {canResolve && (
                                      <button
                                        type="button"
                                        className="text-[11px] text-primary underline-offset-2 hover:underline disabled:opacity-50"
                                        onClick={(e) => {
                                          // Stop the row click from also
                                          // changing the boot filter when
                                          // an admin clicks the action.
                                          e.stopPropagation();
                                          onUnresolveFailure(f.id);
                                        }}
                                        disabled={
                                          unresolveFailure.isPending &&
                                          unresolveFailure.variables?.id ===
                                            f.id
                                        }
                                        title={
                                          isRtl
                                            ? "إعادة الفتح إذا تمّ التأشير عن طريق الخطأ أو إذا عاد الإخفاق."
                                            : "Reopen this row if it was resolved by mistake or the failure resurfaced."
                                        }
                                        data-testid={`diagnostics-boot-${b.id}-failure-${f.id}-unresolve`}
                                      >
                                        {isRtl ? "إعادة الفتح" : "Unresolve"}
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  canResolve && (
                                    <button
                                      type="button"
                                      className="text-[11px] text-primary underline-offset-2 hover:underline disabled:opacity-50"
                                      onClick={(e) => {
                                        // Stop the row click from also
                                        // changing the boot filter when an
                                        // admin clicks the action.
                                        e.stopPropagation();
                                        onResolveFailure(f.id);
                                      }}
                                      disabled={
                                        resolveFailure.isPending &&
                                        resolveFailure.variables?.id === f.id
                                      }
                                      data-testid={`diagnostics-boot-${b.id}-failure-${f.id}-resolve`}
                                    >
                                      {isRtl ? "تأشير كمحلول" : "Mark resolved"}
                                    </button>
                                  )
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="italic text-muted-foreground">
                          {isRtl ? "لا شيء" : "none"}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-end">
                      {selected ? (
                        <Badge
                          className="bg-primary/15 text-primary hover:bg-primary/15"
                          data-testid={`diagnostics-boot-${b.id}-selected`}
                        >
                          {isRtl ? "مُحدَّد" : "Selected"}
                        </Badge>
                      ) : (
                        <span className="text-xs text-primary">
                          {isRtl ? "عرض" : "View"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
            );
          })()
        )}
      </div>

      {error && (
        <div
          className="mb-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"
          data-testid="diagnostics-error"
        >
          {isRtl
            ? "تعذّر تحميل سجل الترحيلات."
            : "Could not load migration history."}
        </div>
      )}

      <div
        className="mb-2 flex flex-wrap items-center justify-between gap-2"
        data-testid="diagnostics-filter-indicator"
      >
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {activeBootId == null ? (
            <span>
              {isRtl ? "عرض كل الترحيلات." : "Showing all migrations."}
            </span>
          ) : (
            <>
              <span>
                {selectedBoot
                  ? isRtl
                    ? `عرض الترحيلات من ${new Date(selectedBoot.startedAt).toLocaleString()} (الإقلاع رقم ${activeBootId}).`
                    : `Showing migrations from ${new Date(selectedBoot.startedAt).toLocaleString()} (boot #${activeBootId}).`
                  : isRtl
                    ? `عرض الترحيلات المُطبَّقة خلال الإقلاع رقم ${activeBootId}.`
                    : `Showing migrations applied during boot #${activeBootId}.`}
              </span>
              <button
                type="button"
                onClick={() => selectBoot("all")}
                className="text-xs text-primary underline-offset-2 hover:underline"
                data-testid="diagnostics-clear-filter"
              >
                {isRtl ? "مسح التصفية" : "Clear filter"}
              </button>
            </>
          )}
        </div>
        {canResolve && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRefineApplyTimes}
            disabled={refineApplyTimes.isPending}
            data-testid="diagnostics-refine-apply-times"
            title={
              isRtl
                ? "إعادة تشغيل الاستدلال لتضييق الطوابع الزمنية التقريبية باستخدام سجل الإقلاع المتراكم. لن يُعيد الكتابة على الطوابع الدقيقة."
                : "Re-run the backfill to tighten approximate apply-time timestamps using accumulated boot history. Never overwrites exact timestamps."
            }
          >
            {refineApplyTimes.isPending
              ? isRtl
                ? "جارٍ الضبط…"
                : "Refining…"
              : isRtl
                ? "ضبط أوقات التطبيق التقريبية"
                : "Refine approximate apply times"}
          </Button>
        )}
      </div>

      <div className="bg-card border rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50">
            <tr>
              <th className="text-start p-3">{isRtl ? "المعرف" : "ID"}</th>
              <th className="text-start p-3">{isRtl ? "الوسم" : "Tag"}</th>
              <th className="text-start p-3">
                {isRtl ? "أُنشئ في" : "Generated"}
              </th>
              <th className="text-start p-3">
                {isRtl ? "طُبِّق أولًا" : "First applied"}
              </th>
              <th className="text-start p-3">
                {isRtl ? "البصمة" : "Hash"}
              </th>
              <th className="text-start p-3">
                {isRtl ? "الحالة" : "Status"}
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td
                  colSpan={6}
                  className="p-12 text-center text-muted-foreground"
                  aria-live="polite"
                >
                  {isRtl ? "جارٍ التحميل" : "Loading"}
                </td>
              </tr>
            )}
            {!isLoading && visibleMigrations.length === 0 && !error && (
              <tr>
                <td
                  colSpan={6}
                  className="p-12 text-center text-muted-foreground"
                  data-testid="diagnostics-empty"
                >
                  {activeBootId == null
                    ? isRtl
                      ? "لا توجد ترحيلات."
                      : "No migrations recorded."
                    : isRtl
                      ? "لم يُطبَّق أي ترحيل خلال هذا الإقلاع."
                      : "No migrations were applied during this boot."}
                </td>
              </tr>
            )}
            {visibleMigrations.map((m) => {
              const isUnknown = m.tag == null;
              const rowBg = isUnknown
                ? "bg-amber-50 dark:bg-amber-950/30"
                : m.appliedThisBoot
                  ? "bg-primary/5"
                  : "";
              return (
              <tr
                key={m.id}
                className={`border-b last:border-0 align-top ${rowBg}`}
                data-testid={`diagnostics-migration-${m.id}`}
                data-applied-this-boot={m.appliedThisBoot ? "true" : "false"}
                data-unknown-migration={isUnknown ? "true" : "false"}
                data-boot-id={m.bootId ?? ""}
              >
                <td className="p-3 font-mono text-xs text-muted-foreground">
                  {m.id}
                </td>
                <td className="p-3 font-mono text-xs">
                  {m.tag ?? (
                    <span
                      className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-100 px-2 py-0.5 font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100"
                      data-testid={`diagnostics-unknown-tag-${m.id}`}
                    >
                      <AlertWarn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {isRtl ? "غير معروف" : "unknown"}
                    </span>
                  )}
                </td>
                <td className="p-3 text-muted-foreground whitespace-nowrap font-mono text-xs">
                  {m.createdAt > 0
                    ? new Date(m.createdAt).toLocaleString()
                    : "—"}
                </td>
                <td
                  className="p-3 whitespace-nowrap font-mono text-xs"
                  data-testid={`diagnostics-applied-at-${m.id}`}
                >
                  {m.appliedAt ? (
                    m.appliedAtSource === "approximate" ? (
                      // Boot-history backfill stamped this — flag it as
                      // inferred so admins know it's only accurate to a
                      // single deploy window, not the second.
                      <span
                        className="inline-flex items-center gap-1 text-muted-foreground italic"
                        data-testid={`diagnostics-applied-at-source-${m.id}`}
                        data-applied-at-source="approximate"
                        title={
                          isRtl
                            ? "وقت تقريبي مُستنتَج من سجل الإقلاع — قد يختلف عن وقت التطبيق الفعلي بمقدار نشرة واحدة."
                            : "Approximate — inferred from boot history; may be off by up to one deploy window."
                        }
                      >
                        <span aria-hidden="true">≈</span>
                        {new Date(m.appliedAt).toLocaleString()}
                        <span className="text-[10px] uppercase tracking-wide text-amber-600 dark:text-amber-400">
                          {isRtl ? "تقريبي" : "approx"}
                        </span>
                      </span>
                    ) : (
                      <span
                        className="text-muted-foreground"
                        data-testid={`diagnostics-applied-at-source-${m.id}`}
                        data-applied-at-source="exact"
                      >
                        {new Date(m.appliedAt).toLocaleString()}
                      </span>
                    )
                  ) : m.tag == null ? (
                    <span
                      className="italic text-amber-600 dark:text-amber-400"
                      title={
                        isRtl
                          ? "هذا الترحيل طُبِّق قبل تتبّع وقت التطبيق."
                          : "Applied before first-applied tracking was added."
                      }
                    >
                      {isRtl ? "غير معروف" : "unknown"}
                    </span>
                  ) : (
                    <span className="italic text-muted-foreground">—</span>
                  )}
                </td>
                <td
                  className="p-3 font-mono text-xs text-muted-foreground"
                  title={m.hash}
                >
                  {m.hash.slice(0, 12)}…
                </td>
                <td className="p-3">
                  {m.appliedThisBoot ? (
                    <Badge
                      className="bg-primary/15 text-primary hover:bg-primary/15"
                      data-testid={`diagnostics-this-boot-${m.id}`}
                    >
                      {isRtl ? "هذا الإقلاع" : "This boot"}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs">
                      {isRtl ? "سابق" : "Older"}
                    </Badge>
                  )}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog
        open={openFailure != null}
        onOpenChange={(open) => {
          if (!open) setOpenFailure(null);
        }}
      >
        <DialogContent
          className="max-w-3xl"
          data-testid="diagnostics-failure-sql-modal"
        >
          <DialogHeader>
            <DialogTitle>
              {isRtl
                ? "عبارة SQL الكاملة الفاشلة"
                : "Full failing SQL statement"}
            </DialogTitle>
            <DialogDescription>
              {openFailure ? (
                <span data-testid="diagnostics-failure-sql-modal-meta">
                  {openFailure.tag}
                  {openFailure.statementIndex != null &&
                  openFailure.statementCount != null
                    ? isRtl
                      ? ` — العبارة ${openFailure.statementIndex} من ${openFailure.statementCount}`
                      : ` — statement ${openFailure.statementIndex} of ${openFailure.statementCount}`
                    : ""}
                  {/* "file line N" hint resolved server-side from the
                      cumulative offset of preceding `--> statement-breakpoint`
                      chunks, so admins can jump straight to the offending
                      line of the .sql file without counting statements
                      themselves. Gated on statementIndex + statementText so
                      we only render it once we have a concrete statement to
                      anchor it to; legacy rows that predate fileStartLine
                      simply fall back to the per-statement display above. */}
                  {openFailure.statementIndex != null &&
                  openFailure.statementText != null &&
                  openFailure.fileStartLine != null ? (
                    <span data-testid="diagnostics-failure-sql-modal-file-line">
                      {isRtl
                        ? ` — السطر ${openFailure.fileStartLine} في الملف`
                        : ` — file line ${openFailure.fileStartLine}`}
                    </span>
                  ) : null}
                </span>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          {openFailure && (
            <div className="flex flex-col gap-3">
              {/* The complete SQL statement that raised the postgres
                  error, captured server-side by the migrator. We render
                  it in a scrollable <pre> so long DDL doesn't blow out
                  the modal layout, and preserve whitespace so admins
                  can read formatted CREATE/ALTER blocks at a glance.
                  Older failure rows that predate the column show the
                  short error message and a hint to open the .sql file
                  instead. */}
              {openFailure.statementText ? (
                (() => {
                  const stmt = openFailure.statementText;
                  const range = computeHighlightRange(
                    stmt,
                    openFailure.errorPosition,
                  );
                  return (
                    <div className="flex flex-col gap-2">
                      {/* Header row with the Copy button positioned above
                          the SQL block. We use justify-end so the button
                          sits on the trailing edge in both LTR and RTL
                          layouts without extra direction logic. */}
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={onCopySql}
                          data-testid="diagnostics-failure-sql-modal-copy"
                          aria-label={
                            isRtl
                              ? "نسخ عبارة SQL إلى الحافظة"
                              : "Copy SQL statement to clipboard"
                          }
                        >
                          {copiedSql ? (
                            <Check
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <Copy
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            {copiedSql
                              ? isRtl
                                ? "تم النسخ"
                                : "Copied"
                              : isRtl
                                ? "نسخ"
                                : "Copy"}
                          </span>
                        </Button>
                      </div>
                      <pre
                        className="max-h-[60vh] overflow-auto rounded-md border bg-muted/40 p-3 text-xs font-mono whitespace-pre-wrap break-words"
                        data-testid="diagnostics-failure-sql-modal-statement"
                      >
                        {range ? (
                          <>
                            {stmt.slice(0, range.start)}
                            <mark
                              className="rounded-sm bg-destructive/20 text-destructive underline decoration-destructive decoration-wavy underline-offset-2"
                              data-testid="diagnostics-failure-sql-modal-highlight"
                            >
                              {stmt.slice(range.start, range.end)}
                            </mark>
                            {stmt.slice(range.end)}
                          </>
                        ) : (
                          stmt
                        )}
                      </pre>
                      {range && openFailure.errorPosition != null
                        ? (() => {
                            const { line, column } = positionToLineCol(
                              stmt,
                              openFailure.errorPosition,
                            );
                            return (
                              <div
                                className="text-xs text-muted-foreground"
                                data-testid="diagnostics-failure-sql-modal-position"
                              >
                                {isRtl
                                  ? `أبلغ خادم Postgres عن الخطأ عند السطر ${line}، العمود ${column} (الموضع ${openFailure.errorPosition}).`
                                  : `Postgres reported the error at line ${line}, column ${column} (position ${openFailure.errorPosition}).`}
                              </div>
                            );
                          })()
                        : null}
                    </div>
                  );
                })()
              ) : (
                <div
                  className="rounded-md border border-dashed bg-muted/20 p-3 text-xs text-muted-foreground"
                  data-testid="diagnostics-failure-sql-modal-statement-missing"
                >
                  {isRtl
                    ? "لم يتم تسجيل عبارة SQL لهذا الإخفاق (سجل قديم سابق لهذه الميزة). افتح ملف الترحيل لعرض المحتوى الكامل."
                    : "No SQL statement was recorded for this failure (legacy row predating this feature). Open the migration file to view the full statement."}
                </div>
              )}
              <div className="flex flex-col gap-2">
                {/* Header row pairs the section label with a Copy button so
                    admins can grab the postgres error text into the same
                    ticket as the SQL statement above. justify-between keeps
                    the label leading and the button trailing in both LTR
                    and RTL without extra direction logic. */}
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-muted-foreground">
                    {isRtl ? "رسالة الخطأ" : "Error message"}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onCopyError}
                    disabled={!openFailure.errorMessage}
                    data-testid="diagnostics-failure-error-modal-copy"
                    aria-label={
                      isRtl
                        ? "نسخ رسالة الخطأ إلى الحافظة"
                        : "Copy error message to clipboard"
                    }
                  >
                    {copiedError ? (
                      <Check
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {copiedError
                        ? isRtl
                          ? "تم النسخ"
                          : "Copied"
                        : isRtl
                          ? "نسخ"
                          : "Copy"}
                    </span>
                  </Button>
                </div>
                <pre
                  className="max-h-40 overflow-auto rounded-md border bg-muted/40 p-3 text-xs font-mono whitespace-pre-wrap break-words"
                  data-testid="diagnostics-failure-sql-modal-error"
                >
                  {openFailure.errorMessage}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
