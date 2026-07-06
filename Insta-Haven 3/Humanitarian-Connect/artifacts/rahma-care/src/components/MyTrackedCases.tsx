import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import {
  Clock,
  CheckCircle2,
  Shield,
  XCircle,
  FileText,
  AlertCircle,
  Trash2,
  RefreshCw,
  Bookmark,
  Bell,
  BellOff,
  Sparkles,
} from "lucide-react";

export interface TrackedCase {
  id: string;
  status: string;
  priorityLevel: string;
  governorate: string;
  firstTrackedAt: string;
  lastCheckedAt: string;
  hasUpdate?: boolean;
  previousStatus?: string;
}

const STORAGE_KEY = "rahmacare:tracked-cases:v1";
const POLL_LOCK_KEY = "rahmacare:tracked-cases:poll-lock:v1";
const MAX_TRACKED = 20;
const POLL_INTERVAL_MS = 90_000;
const INITIAL_POLL_DELAY_MS = 8_000;
const POLL_LOCK_TTL_MS = 75_000;

function maskCaseId(id: string): string {
  if (id.length <= 4) return id;
  return `\u2026${id.slice(-4)}`;
}

function tryAcquirePollLeadership(): boolean {
  try {
    const now = Date.now();
    const raw = localStorage.getItem(POLL_LOCK_KEY);
    if (raw) {
      const t = parseInt(raw, 10);
      if (Number.isFinite(t) && now - t < POLL_LOCK_TTL_MS) return false;
    }
    localStorage.setItem(POLL_LOCK_KEY, String(now));
    return true;
  } catch {
    return true;
  }
}

interface StoredShape {
  cases: TrackedCase[];
  updatedAt: string;
}

function isValidTrackedCase(v: unknown): v is TrackedCase {
  if (!v || typeof v !== "object") return false;
  const c = v as Record<string, unknown>;
  return (
    typeof c.id === "string" &&
    c.id.length > 0 &&
    c.id.length <= 64 &&
    typeof c.status === "string" &&
    typeof c.priorityLevel === "string" &&
    typeof c.governorate === "string" &&
    typeof c.firstTrackedAt === "string" &&
    typeof c.lastCheckedAt === "string"
  );
}

function readStored(): TrackedCase[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<StoredShape>;
    if (!parsed || !Array.isArray(parsed.cases)) return [];
    return parsed.cases.filter(isValidTrackedCase).slice(0, MAX_TRACKED);
  } catch {
    return [];
  }
}

function writeStored(cases: TrackedCase[]): boolean {
  try {
    const payload: StoredShape = { cases, updatedAt: new Date().toISOString() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function rememberTrackedCase(c: {
  id: string;
  status: string;
  priorityLevel: string;
  governorate: string;
}): boolean {
  const now = new Date().toISOString();
  const existing = readStored();
  const others = existing.filter((e) => e.id !== c.id);
  const prior = existing.find((e) => e.id === c.id);
  const next: TrackedCase = {
    id: c.id,
    status: c.status,
    priorityLevel: c.priorityLevel,
    governorate: c.governorate,
    firstTrackedAt: prior?.firstTrackedAt ?? now,
    lastCheckedAt: now,
    hasUpdate: false,
  };
  const ok = writeStored([next, ...others].slice(0, MAX_TRACKED));
  if (ok) {
    window.dispatchEvent(new CustomEvent("rahmacare:tracked-cases-changed"));
  }
  return ok;
}

export function forgetTrackedCase(id: string): boolean {
  const ok = writeStored(readStored().filter((c) => c.id !== id));
  if (ok) {
    window.dispatchEvent(new CustomEvent("rahmacare:tracked-cases-changed"));
  }
  return ok;
}

export function forgetAllTrackedCases(): boolean {
  const ok = writeStored([]);
  if (ok) {
    window.dispatchEvent(new CustomEvent("rahmacare:tracked-cases-changed"));
  }
  return ok;
}

function clearUpdateFlag(id: string): void {
  const list = readStored();
  let changed = false;
  const next = list.map((c) => {
    if (c.id === id && c.hasUpdate) {
      changed = true;
      return { ...c, hasUpdate: false, previousStatus: undefined };
    }
    return c;
  });
  if (changed && writeStored(next)) {
    window.dispatchEvent(new CustomEvent("rahmacare:tracked-cases-changed"));
  }
}

const STATUS_META: Record<
  string,
  {
    icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
    cls: string;
    labelEn: string;
    labelAr: string;
  }
> = {
  new: { icon: FileText, cls: "bg-blue-50 text-blue-800 border-blue-200", labelEn: "New", labelAr: "جَديدة" },
  under_review: { icon: Clock, cls: "bg-yellow-50 text-yellow-800 border-yellow-200", labelEn: "Under Review", labelAr: "قَيد المُراجَعة" },
  verified: { icon: Shield, cls: "bg-teal-50 text-teal-800 border-teal-200", labelEn: "Verified", labelAr: "مُحَقَّقة" },
  assigned: { icon: CheckCircle2, cls: "bg-indigo-50 text-indigo-800 border-indigo-200", labelEn: "Assigned", labelAr: "مُسنَدة" },
  resolved: { icon: CheckCircle2, cls: "bg-green-50 text-green-800 border-green-200", labelEn: "Resolved", labelAr: "مَحلولة" },
  rejected: { icon: XCircle, cls: "bg-red-50 text-red-800 border-red-200", labelEn: "Rejected", labelAr: "مَرفوضة" },
};

const PRIORITY_LABEL_AR: Record<string, string> = {
  critical: "حَرِجة",
  high: "عالية",
  medium: "مُتَوَسِّطة",
  low: "مُنخَفِضة",
};
const PRIORITY_LABEL_EN: Record<string, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};
const PRIORITY_CLS: Record<string, string> = {
  critical: "bg-red-100 text-red-800 border-red-200",
  high: "bg-orange-100 text-orange-800 border-orange-200",
  medium: "bg-yellow-100 text-yellow-800 border-yellow-200",
  low: "bg-green-100 text-green-800 border-green-200",
};

const GOV_LABEL_AR: Record<string, string> = {
  north_gaza: "شَمال غَزّة",
  gaza_city: "مَدينة غَزّة",
  deir_al_balah: "دير البَلَح",
  khan_younis: "خانيونس",
  rafah: "رَفَح",
};

interface RemoteCase {
  caseId?: string;
  status?: string;
  priorityLevel?: string;
  governorate?: string;
}

async function fetchRemoteCase(id: string): Promise<RemoteCase | null> {
  try {
    const res = await fetch(`/api/cases/track/${encodeURIComponent(id)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as RemoteCase;
    return data;
  } catch {
    return null;
  }
}

function fireLocalNotification(opts: {
  title: string;
  body: string;
  tag: string;
  isRtl: boolean;
}): void {
  try {
    if (typeof window === "undefined") return;
    if (!("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    new Notification(opts.title, {
      body: opts.body,
      tag: opts.tag,
      icon: "/favicon.svg",
      badge: "/favicon.svg",
      lang: opts.isRtl ? "ar" : "en",
      dir: opts.isRtl ? "rtl" : "ltr",
    });
  } catch {
    /* notifications not supported or blocked */
  }
}

interface Props {
  onPick: (id: string) => void;
}

export default function MyTrackedCases({ onPick }: Props) {
  const { isRtl } = useLanguage();
  const [cases, setCases] = useState<TrackedCase[]>([]);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    () => {
      if (typeof window === "undefined") return "unsupported";
      if (!("Notification" in window)) return "unsupported";
      return Notification.permission;
    },
  );
  const [requestingPerm, setRequestingPerm] = useState(false);
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const isPollingRef = useRef(false);

  const refresh = useCallback(() => setCases(readStored()), []);

  useEffect(() => {
    refresh();
    window.addEventListener("rahmacare:tracked-cases-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("rahmacare:tracked-cases-changed", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [refresh]);

  const runBackgroundCheck = useCallback(async () => {
    if (isPollingRef.current) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (!tryAcquirePollLeadership()) return;
    isPollingRef.current = true;
    try {
      const initialList = readStored();
      if (initialList.length === 0) return;
      const now = new Date().toISOString();
      const remoteResults = new Map<
        string,
        { status: string; priority: string; governorate: string }
      >();
      const fetched = new Set<string>();
      for (const c of initialList) {
        const remote = await fetchRemoteCase(c.id);
        fetched.add(c.id);
        if (remote && remote.status) {
          remoteResults.set(c.id, {
            status: remote.status,
            priority: remote.priorityLevel ?? c.priorityLevel,
            governorate: remote.governorate ?? c.governorate,
          });
        }
      }

      const currentList = readStored();
      let anyChanged = false;
      const merged: TrackedCase[] = currentList.map((c) => {
        if (!fetched.has(c.id)) return c;
        const remote = remoteResults.get(c.id);
        if (!remote) return { ...c, lastCheckedAt: now };
        const statusChanged = remote.status !== c.status;
        if (statusChanged) {
          anyChanged = true;
          const prevStatus = c.status;
          const newMeta = STATUS_META[remote.status] ?? STATUS_META["new"];
          const label = isRtl ? newMeta.labelAr : newMeta.labelEn;
          const masked = maskCaseId(c.id);
          fireLocalNotification({
            title: isRtl ? "تَحَدَّثَت حالة طَلَبك" : "Your case status changed",
            body: isRtl
              ? `طَلَبك (${masked}) أَصبَحَ: ${label}`
              : `Your request (${masked}) is now: ${label}`,
            tag: `rc-track-${c.id}`,
            isRtl,
          });
          return {
            ...c,
            status: remote.status,
            priorityLevel: remote.priority,
            governorate: remote.governorate,
            lastCheckedAt: now,
            hasUpdate: true,
            previousStatus: prevStatus,
          };
        }
        return {
          ...c,
          priorityLevel: remote.priority,
          governorate: remote.governorate,
          lastCheckedAt: now,
        };
      });

      if (writeStored(merged)) {
        if (anyChanged) {
          window.dispatchEvent(new CustomEvent("rahmacare:tracked-cases-changed"));
        } else {
          setCases(merged);
        }
      }
      setLastChecked(Date.now());
    } finally {
      isPollingRef.current = false;
    }
  }, [isRtl]);

  useEffect(() => {
    if (cases.length === 0) return;
    const initial = window.setTimeout(() => {
      void runBackgroundCheck();
    }, INITIAL_POLL_DELAY_MS);
    const interval = window.setInterval(() => {
      void runBackgroundCheck();
    }, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (!document.hidden) void runBackgroundCheck();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [cases.length, runBackgroundCheck]);

  const requestNotifications = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "default") return;
    setRequestingPerm(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === "granted") {
        fireLocalNotification({
          title: isRtl ? "تَمّ تَفعيل الإِشعارات" : "Notifications enabled",
          body: isRtl
            ? "سَنُنَبِّهك حالَما تَتَغَيَّر حالة أَيّ مِن طَلَباتك أَثناء فَتح الموقِع."
            : "We'll alert you when your case status changes while the site is open.",
          tag: "rc-notif-welcome",
          isRtl,
        });
      }
    } finally {
      setRequestingPerm(false);
    }
  }, [isRtl]);

  if (cases.length === 0) return null;

  const fmt = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays === 0) {
      const diffH = Math.floor(diffMs / (1000 * 60 * 60));
      if (diffH === 0) return isRtl ? "الآن" : "just now";
      return isRtl ? `قَبل ${diffH} ساعة` : `${diffH}h ago`;
    }
    if (diffDays === 1) return isRtl ? "أَمس" : "yesterday";
    if (diffDays < 7) return isRtl ? `قَبل ${diffDays} أَيّام` : `${diffDays}d ago`;
    return d.toLocaleDateString(isRtl ? "ar-EG" : "en-GB", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const updatedCount = cases.filter((c) => c.hasUpdate).length;

  return (
    <section
      className="mt-8 bg-card border rounded-2xl p-6 sm:p-7 shadow-sm rc-fade-up"
      data-testid="my-tracked-cases"
      aria-labelledby="my-tracked-cases-heading"
    >
      <header className="flex items-start justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-primary/10 p-2 text-primary relative">
            <Bookmark className="h-4 w-4" aria-hidden />
            {updatedCount > 0 && (
              <span
                className="absolute -top-1 -end-1 inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px] font-bold w-4 h-4 ring-2 ring-card"
                aria-hidden
              >
                {updatedCount}
              </span>
            )}
          </div>
          <div>
            <h2
              id="my-tracked-cases-heading"
              className="text-base sm:text-lg font-bold text-foreground leading-tight"
            >
              {isRtl ? "حالاتي المُتَتَبَّعة عَلى هذا الجِهاز" : "My tracked cases on this device"}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {updatedCount > 0
                ? isRtl
                  ? `${updatedCount} حالة تَحَدَّثَت — اِفتَحها لِلتَفاصيل`
                  : `${updatedCount} updated — open for details`
                : isRtl
                  ? `${cases.length} حالة مَحفوظة محليًّا — اِضغط لِلتَحديث`
                  : `${cases.length} ${cases.length === 1 ? "case" : "cases"} saved locally — tap to refresh`}
            </p>
          </div>
        </div>
        {cases.length > 1 && (
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  isRtl
                    ? "هل تَرغَب في حَذف جَميع الحالات المَحفوظة؟ لَن يَتأَثَّر طَلَبُكَ في النِظام."
                    : "Forget all saved cases on this device? Your records in the system are not affected.",
                )
              ) {
                forgetAllTrackedCases();
              }
            }}
            className="text-xs text-muted-foreground hover:text-destructive underline-offset-2 hover:underline"
            data-testid="my-tracked-cases-forget-all"
          >
            {isRtl ? "حَذف الكُلّ" : "Forget all"}
          </button>
        )}
      </header>

      {permission === "default" && (
        <div
          className="rounded-lg bg-primary/5 border border-primary/20 p-3 mb-3 flex items-start gap-2.5"
          data-testid="notif-optin-banner"
        >
          <Bell className="h-4 w-4 flex-shrink-0 mt-0.5 text-primary" aria-hidden />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-foreground leading-relaxed mb-2">
              {isRtl
                ? "فَعِّل الإِشعارات لِنُنَبِّهك فَورًا عِندَ تَحَدُّث حالة طَلَبك أَثناء فَتح هذه الصَفحة. (لِفَحص دائِم في الخَلفيّة، ثَبِّت التَطبيق عَلى الشاشة الرَئيسيّة.)"
                : "Enable notifications and we'll ping you the moment your case status changes while this page is open. (For continuous background checks, install the app to your home screen.)"}
            </p>
            <button
              type="button"
              onClick={requestNotifications}
              disabled={requestingPerm}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary text-primary-foreground text-[11px] font-bold px-2.5 py-1.5 hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
              data-testid="notif-optin-enable"
            >
              <Bell className="h-3 w-3" aria-hidden />
              {requestingPerm
                ? isRtl
                  ? "..."
                  : "..."
                : isRtl
                  ? "فَعِّل الإِشعارات"
                  : "Enable notifications"}
            </button>
          </div>
        </div>
      )}

      {permission === "granted" && (
        <div
          className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 mb-3 flex items-center gap-2 text-[11px] text-emerald-900"
          data-testid="notif-optin-status"
        >
          <Bell className="h-3.5 w-3.5 flex-shrink-0 text-emerald-700" aria-hidden />
          <span className="leading-relaxed">
            {isRtl
              ? "الإِشعارات مُفَعَّلة. نَفحَص حالاتك تِلقائيًّا كُلّ بِضع دَقائِق ما دامَت هذه الصَفحة مَفتوحة."
              : "Notifications on. We auto-check your cases every couple of minutes while this page stays open."}
            {lastChecked && (
              <span className="text-emerald-700/80">
                {" "}
                ·{" "}
                {isRtl ? "آخِر فَحص تِلقائيّ" : "last auto-check"}{" "}
                {fmt(new Date(lastChecked).toISOString())}
              </span>
            )}
          </span>
        </div>
      )}

      {permission === "denied" && (
        <div
          className="rounded-lg bg-muted/40 border p-2.5 mb-3 flex items-center gap-2 text-[11px] text-muted-foreground"
          data-testid="notif-optin-denied"
        >
          <BellOff className="h-3.5 w-3.5 flex-shrink-0" aria-hidden />
          <span>
            {isRtl
              ? "الإِشعارات مَحجوبة في هذا المُتَصَفِّح. سَنَستَمِرّ بِالفَحص التِلقائيّ ونَعرِض شارة \u201Cتَحَدَّثَت\u201D عَلى البِطاقة."
              : "Notifications are blocked. We'll keep auto-checking and show an \u201CUpdated\u201D badge on the card."}
          </span>
        </div>
      )}

      <div
        className="rounded-lg bg-amber-50 border border-amber-200 p-3 mb-4 flex items-start gap-2.5 text-xs text-amber-900"
        role="note"
      >
        <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" aria-hidden />
        <p className="leading-relaxed">
          {isRtl
            ? "هذه القائِمة مَحفوظة عَلى جِهازك فَقَط (ذاكِرة المُتَصَفِّح). لا تُشارَك مَع أَيّ خادِم، ويُمكِنك حَذفها في أَيّ وَقت."
            : "This list lives only on your device (browser storage). It is never sent to a server, and you can clear it at any time."}
        </p>
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="my-tracked-cases-list">
        {cases.map((c) => {
          const meta = STATUS_META[c.status] ?? STATUS_META["new"];
          const Icon = meta.icon;
          const statusLabel = isRtl ? meta.labelAr : meta.labelEn;
          const priLabel = isRtl
            ? PRIORITY_LABEL_AR[c.priorityLevel] ?? c.priorityLevel
            : PRIORITY_LABEL_EN[c.priorityLevel] ?? c.priorityLevel;
          const priCls = PRIORITY_CLS[c.priorityLevel] ?? "bg-muted text-muted-foreground border-border";
          const govLabel = isRtl
            ? GOV_LABEL_AR[c.governorate] ?? c.governorate
            : c.governorate.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
          const previousMeta = c.previousStatus
            ? STATUS_META[c.previousStatus]
            : undefined;
          const previousLabel = previousMeta
            ? isRtl
              ? previousMeta.labelAr
              : previousMeta.labelEn
            : null;
          return (
            <li key={c.id} className="relative">
              <button
                type="button"
                onClick={() => {
                  clearUpdateFlag(c.id);
                  onPick(c.id);
                }}
                className={`w-full text-start rounded-xl border bg-background hover:bg-muted/30 hover:border-primary/40 transition-colors p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  c.hasUpdate
                    ? "ring-2 ring-primary/40 border-primary/30 shadow-md"
                    : ""
                }`}
                data-testid={`tracked-case-${c.id}`}
                aria-label={
                  isRtl
                    ? `أَعِد فَحص الحالة ${c.id}، الحالة الحاليّة ${statusLabel}${c.hasUpdate ? "، تَحَدَّثَت" : ""}`
                    : `Re-check case ${c.id}, current status ${statusLabel}${c.hasUpdate ? ", updated" : ""}`
                }
              >
                {c.hasUpdate && (
                  <div
                    className="mb-2 inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary text-[10px] font-bold px-2 py-0.5 animate-pulse"
                    data-testid={`tracked-case-updated-${c.id}`}
                  >
                    <Sparkles className="h-3 w-3" aria-hidden />
                    {isRtl ? "تَحَدَّثَت" : "Updated"}
                    {previousLabel && (
                      <span className="font-normal opacity-80">
                        {isRtl ? ` (مِن ${previousLabel})` : ` (was ${previousLabel})`}
                      </span>
                    )}
                  </div>
                )}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <span className="font-mono text-xs sm:text-sm font-bold text-primary tracking-wider" dir="ltr">
                    {c.id}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${meta.cls}`}
                  >
                    <Icon className="h-3 w-3" aria-hidden />
                    {statusLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${priCls}`}
                  >
                    {priLabel}
                  </span>
                  <span className="text-xs text-muted-foreground">·</span>
                  <span className="text-xs text-muted-foreground">{govLabel}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <RefreshCw className="h-3 w-3" aria-hidden />
                    {isRtl ? `آخِر فَحص: ${fmt(c.lastCheckedAt)}` : `Last checked: ${fmt(c.lastCheckedAt)}`}
                  </span>
                </div>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  forgetTrackedCase(c.id);
                }}
                className="absolute top-2 end-2 rounded p-1.5 text-muted-foreground/70 hover:text-destructive hover:bg-destructive/10 opacity-0 group-hover:opacity-100 focus:opacity-100"
                aria-label={
                  isRtl ? `اِنسَ الحالة ${c.id}` : `Forget case ${c.id}`
                }
                data-testid={`tracked-case-forget-${c.id}`}
                style={{ opacity: 1 }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
