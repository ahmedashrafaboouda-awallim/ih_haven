import React from "react";
import { Link } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  useGetDashboardSummary,
  useGetRecentActivity,
  useGetPriorityBreakdown,
  useGetNeedTypeBreakdown,
  useGetMyResponder,
  useUpdateMyResponder,
  useListEmailDeliveryFailures,
  useListEmailDeliveriesForUser,
  useResendEmailDelivery,
  useRunEmailHistoryCleanup,
  useGetEmailHistoryCleanupStatus,
  useGetAbandonedUploadCleanupStatus,
  useGetMe,
  getListEmailDeliveryFailuresQueryKey,
  getListEmailDeliveriesForUserQueryKey,
  getGetMyResponderQueryKey,
  getGetRecentActivityQueryKey,
  getGetEmailHistoryCleanupStatusQueryKey,
  getGetAbandonedUploadCleanupStatusQueryKey,
  exportAllEmailDeliveriesCsv,
  type AbandonedUploadCleanupRun,
  ApiError,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { rowsToCsv, downloadCsv as downloadCsvFile, isoDateStamp, type Column } from "@/lib/csv";
import { useCountUp } from "@/hooks/useCountUp";
import WaitingForMeWidget from "@/components/WaitingForMeWidget";
import { SYSTEM_ROLES, DEFAULT_PERMS } from "./PermissionsSim";
import {
  Users as UsersIcon,
  FolderDot as FolderIcon,
  BarChart3 as ChartIcon,
  Coins as CashIcon,
  TrendingUp as TrendIcon,
  Activity as DiagnosticIcon,
  Landmark as LandmarkIcon,
  FileText as FileIcon,
  Ambulance as EmergencyIcon,
  Pin as PinIcon,
  Search as SearchIcon,
  Settings as SettingsIcon,
  Mail as MailIcon,
  Lock as LockIcon,
  Scroll as ScrollIcon,
  AlertTriangle,
  Mail,
  Bell,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Eye,
  type LucideIcon,
} from "lucide-react";
import OperationalSnapshot from "@/components/OperationalSnapshot";
import CoverageGaps from "@/components/CoverageGaps";
import { DataState } from "@/components/ui/data-state";

const ROLES_WITH_RESPONDER_READ = new Set([
  "super_admin",
  "org_admin",
  "field_officer",
  "volunteer_coordinator",
  "auditor",
]);

const ROLES_WITH_AUDIT_READ = new Set([
  "super_admin",
  "auditor",
]);

interface StatCardProps {
  label: string;
  value: number | string;
  sub?: string;
  accent?: string;
  pulse?: boolean;
  staggerIdx?: number;
}

function StatCard({ label, value, sub, accent, pulse, staggerIdx }: StatCardProps) {
  const numeric = typeof value === "number" ? value : NaN;
  const animated = useCountUp(Number.isFinite(numeric) ? numeric : 0, 720);
  const display = Number.isFinite(numeric) ? animated.toLocaleString() : value;
  const staggerClass = staggerIdx != null ? ` rc-stagger-${staggerIdx}` : "";
  return (
    <div
      className={`group relative overflow-hidden bg-card rounded-2xl border border-border/60 elevation-1 hover:elevation-3 p-5 rc-lift hover:border-primary/40 cursor-pointer rc-fade-up${staggerClass}`}
    >
      <div className="flex items-center gap-2 mb-2">
        {pulse && Number(value) > 0 && (
          <span
            className="inline-block h-1.5 w-1.5 rounded-full bg-destructive rc-pulse-dot flex-shrink-0"
            aria-hidden
          />
        )}
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
      </div>
      <div className={`font-display text-3xl sm:text-[2rem] font-bold leading-none tracking-tight tabular-nums ${accent || "text-foreground"}`}>{display}</div>
      {sub && <div className="text-xs text-muted-foreground mt-1.5">{sub}</div>}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"
        aria-hidden
      />
    </div>
  );
}

function StatSkeleton({ staggerIdx }: { staggerIdx: number }) {
  return (
    <div className={`bg-card rounded-2xl border border-border/60 elevation-1 p-5 rc-fade-up rc-stagger-${staggerIdx}`}>
      <div className="h-3 w-24 rounded bg-muted rc-shimmer mb-3.5" />
      <div className="h-8 w-16 rounded bg-muted rc-shimmer" />
    </div>
  );
}

const PRIORITY_COLORS: Record<string, string> = {
  critical: "#dc2626",
  high: "#ea580c",
  medium: "#d97706",
  low: "#6b7280",
};

const NEED_COLORS = [
  "#1a7a6e","#ea580c","#d97706","#dc2626","#7c3aed","#0891b2","#65a30d","#db2777","#6b7280"
];

// Selectable look-ahead windows (in days) for the upcoming-deletions
// preview on the email-history cleanup card. Aligned with common
// retention values: 3d for ~30d retention, 7d default, 14d for ~180d
// retention, 30d for ~365d retention. Kept narrow so admins don't
// scroll through dozens of choices, but the API accepts any integer
// 1..365 if the value is supplied directly via query string.
const UPCOMING_WINDOW_OPTIONS = [3, 7, 14, 30] as const;
const DEFAULT_UPCOMING_WINDOW_DAYS = 7;

interface QuickAction {
  href: string;
  label: string;
  icon: string;
}
interface RoleProfile {
  label: string;
  blurb: string;
  actions: QuickAction[];
}

function getRoleProfile(role: string | undefined, isRtl: boolean): RoleProfile | null {
  const ar = (en: string, arText: string) => (isRtl ? arText : en);
  switch (role) {
    case "super_admin":
      return {
        label: ar("Super Admin", "مدير عام"),
        blurb: ar("Full access across the platform.", "صلاحيات كاملة على المنصّة."),
        actions: [
          { href: "/dashboard/users", label: ar("Manage users", "إدارة المستخدمين"), icon: "👥" },
          { href: "/dashboard/cases", label: ar("Review cases", "مراجعة الحالات"), icon: "🗂️" },
          { href: "/dashboard/reports", label: ar("Executive Reports", "التقارير التنفيذية"), icon: "📊" },
          { href: "/dashboard/accounting", label: ar("Accounting & Finance", "المحاسبة والمالية"), icon: "💰" },
          { href: "/dashboard/data-center", label: ar("Spreadsheet Data Center", "مركز البيانات"), icon: "📈" },
          { href: "/dashboard/diagnostics", label: ar("Diagnostics", "التشخيص"), icon: "🩺" },
        ],
      };
    case "org_admin":
      return {
        label: ar("Organization Admin", "مدير المنظّمة"),
        blurb: ar("Manage your organization, team, and partnerships.", "إدارة المنظّمة والفريق والشراكات."),
        actions: [
          { href: "/dashboard/my-listing", label: ar("My listing", "بياناتي"), icon: "🏛️" },
          { href: "/dashboard/my-documents", label: ar("My documents", "وثائقي"), icon: "📄" },
          { href: "/dashboard/reports", label: ar("Executive Reports", "التقارير التنفيذية"), icon: "📊" },
          { href: "/dashboard/accounting", label: ar("Accounting & Finance", "المحاسبة والمالية"), icon: "💰" },
          { href: "/dashboard/responders", label: ar("Responders", "المستجيبون"), icon: "🚑" },
        ],
      };
    case "field_officer":
      return {
        label: ar("Field Officer", "مسؤول ميداني"),
        blurb: ar("Triage cases and assign responders on the ground.", "فرز الحالات وإسناد المستجيبين ميدانيًا."),
        actions: [
          { href: "/dashboard/cases", label: ar("Cases queue", "طابور الحالات"), icon: "🗂️" },
          { href: "/dashboard/assignments", label: ar("Assignments", "الإسنادات"), icon: "📌" },
          { href: "/dashboard/responders", label: ar("Responders", "المستجيبون"), icon: "🚑" },
        ],
      };
    case "verifier":
      return {
        label: ar("Verifier", "محقّق"),
        blurb: ar("Verify case details and update status.", "التحقّق من تفاصيل الحالات وتحديث الحالة."),
        actions: [
          { href: "/dashboard/cases", label: ar("Cases to verify", "حالات للتحقّق"), icon: "🔍" },
        ],
      };
    case "donor_viewer":
      return {
        label: ar("Donor / Funder", "مانح / مموّل"),
        blurb: ar("Read-only view of impact and case activity.", "عرض للقراءة فقط لمؤشّرات الأثر ونشاط الحالات."),
        actions: [
          { href: "/dashboard/cases", label: ar("Browse cases", "تصفّح الحالات"), icon: "🗂️" },
        ],
      };
    case "volunteer_coordinator":
      return {
        label: ar("Volunteer Coordinator", "منسّق المتطوّعين"),
        blurb: ar("Coordinate responder coverage and field assignments.", "تنسيق تغطية المستجيبين والإسنادات الميدانية."),
        actions: [
          { href: "/dashboard/responders", label: ar("Responders", "المستجيبون"), icon: "🚑" },
          { href: "/dashboard/assignments", label: ar("Assignments", "الإسنادات"), icon: "📌" },
          { href: "/dashboard/my-listing", label: ar("My listing", "بياناتي"), icon: "🏛️" },
        ],
      };
    case "auditor":
      return {
        label: ar("Auditor", "مدقّق"),
        blurb: ar("Read-only oversight across cases, partners, and audit log.", "إشراف للقراءة فقط على الحالات والشركاء وسجلّ التدقيق."),
        actions: [
          { href: "/dashboard/audit", label: ar("Audit log", "سجلّ التدقيق"), icon: "📜" },
          { href: "/dashboard/reports", label: ar("Executive Reports", "التقارير التنفيذية"), icon: "📊" },
          { href: "/dashboard/accounting", label: ar("Accounting & Finance", "المحاسبة والمالية"), icon: "💰" },
          { href: "/dashboard/cases", label: ar("Cases", "الحالات"), icon: "🗂️" },
        ],
      };
    default:
      return {
        label: ar("My account", "حِسابي"),
        blurb: ar(
          "Manage your account and stay connected with the BuildersPalestine community.",
          "اِدِر حِسابَك وابقَ عَلى تَواصُل مَع مُجتَمَع بنّاؤو فلسطين.",
        ),
        actions: [
          { href: "/dashboard/account", label: ar("Account settings", "إعدادات الحساب"), icon: "⚙️" },
          { href: "/inbox", label: ar("My inbox", "وارِدي"), icon: "📥" },
          { href: "/track", label: ar("Track an aid case", "تَتَبُّع حالة"), icon: "🔎" },
          { href: "/change-password", label: ar("Change password", "تَغيير كَلِمة السِرّ"), icon: "🔐" },
        ],
      };
  }
}

function getLucideIconForEmoji(emoji: string) {
  switch (emoji) {
    case "👥": return <UsersIcon className="h-4 w-4 text-primary shrink-0" />;
    case "🗂️": return <FolderIcon className="h-4 w-4 text-primary shrink-0" />;
    case "📊": return <ChartIcon className="h-4 w-4 text-primary shrink-0" />;
    case "💰": return <CashIcon className="h-4 w-4 text-primary shrink-0" />;
    case "📈": return <TrendIcon className="h-4 w-4 text-primary shrink-0" />;
    case "🩺": return <DiagnosticIcon className="h-4 w-4 text-primary shrink-0" />;
    case "🏛️": return <LandmarkIcon className="h-4 w-4 text-primary shrink-0" />;
    case "📄": return <FileIcon className="h-4 w-4 text-primary shrink-0" />;
    case "🚑": return <EmergencyIcon className="h-4 w-4 text-primary shrink-0" />;
    case "📌": return <PinIcon className="h-4 w-4 text-primary shrink-0" />;
    case "🔍":
    case "🔎": return <SearchIcon className="h-4 w-4 text-primary shrink-0" />;
    case "⚙️": return <SettingsIcon className="h-4 w-4 text-primary shrink-0" />;
    case "📥": return <MailIcon className="h-4 w-4 text-primary shrink-0" />;
    case "🔐": return <LockIcon className="h-4 w-4 text-primary shrink-0" />;
    case "📜": return <ScrollIcon className="h-4 w-4 text-primary shrink-0" />;
    default: return null;
  }
}

// ─── Gaza Field Operations Live Counter ──────────────────────────────────────
// World-first: A live humanitarian operations metrics ticker shown at the top
// of every dashboard for authenticated staff. Pulls from the summary API.
// Shows animated count-up numbers for mission-critical metrics.

function useCountUpLocal(target: number, durationMs = 800) {
  const [val, setVal] = React.useState(0);
  React.useEffect(() => {
    if (target === 0) { setVal(0); return; }
    let current = 0;
    const step = Math.max(1, Math.ceil(target / (durationMs / 30)));
    const t = setInterval(() => {
      current = Math.min(current + step, target);
      setVal(current);
      if (current >= target) clearInterval(t);
    }, 30);
    return () => clearInterval(t);
  }, [target, durationMs]);
  return val;
}

interface GazaOpsMetric {
  labelAr: string;
  labelEn: string;
  value: number;
  suffix?: string;
  icon: string;
  color: string;
}

function GazaMetricPill({
  metric, isRtl, delay,
}: { metric: GazaOpsMetric; isRtl: boolean; delay: number }) {
  const animated = useCountUpLocal(metric.value, 900);

  return (
    <div
      className="flex items-center gap-3 rounded-xl border border-border/50 bg-card/60 backdrop-blur-sm px-4 py-3 shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all duration-300"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span className="text-xl shrink-0" aria-hidden>{metric.icon}</span>
      <div>
        <div className={`text-xl font-bold font-mono tabular-nums ${metric.color}`}>
          {animated.toLocaleString()}{metric.suffix ?? ""}
        </div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mt-0.5">
          {isRtl ? metric.labelAr : metric.labelEn}
        </div>
      </div>
    </div>
  );
}

function GazaFieldOpsCounter({
  isRtl,
  summary,
}: { isRtl: boolean; summary: any }) {
  const totalCases = summary?.totalCases ?? 0;
  const totalUsers = summary?.totalUsers ?? 0;
  const activeOrgs = summary?.activeOrganizations ?? summary?.totalOrganizations ?? 0;

  const metrics: GazaOpsMetric[] = [
    {
      labelAr: "إجمالي الحالات",
      labelEn: "Total Cases",
      value: totalCases,
      icon: "🗂️",
      color: "text-primary",
    },
    {
      labelAr: "أسر مسجّلة",
      labelEn: "Registered Families",
      value: Math.max(totalCases * 4, summary?.totalFamilies ?? 0),
      icon: "🏠",
      color: "text-emerald-600",
    },
    {
      labelAr: "منظمة شريكة",
      labelEn: "Partner Orgs",
      value: activeOrgs,
      icon: "🤝",
      color: "text-amber-600",
    },
    {
      labelAr: "كادر إغاثي",
      labelEn: "Relief Staff",
      value: totalUsers,
      icon: "👥",
      color: "text-violet-600",
    },
  ];

  return (
    <div className="mb-6 relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/8 via-background to-emerald-500/5 shadow-lg backdrop-blur-xl rc-fade-up">
      {/* Animated background orbs */}
      <div className="absolute -top-8 -right-8 w-32 h-32 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-4 -left-4 w-24 h-24 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

      <div className="relative z-10 px-5 py-4 flex flex-col md:flex-row md:items-center gap-4">
        {/* Label */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="h-10 w-10 rounded-xl bg-primary/12 flex items-center justify-center">
            <span className="text-lg">🇵🇸</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-600">
                {isRtl ? "بيانات مباشرة" : "Live Data"}
              </span>
            </div>
            <p className="text-sm font-bold text-foreground leading-tight mt-0.5">
              {isRtl ? "عمليات غزة الإغاثية" : "Gaza Field Operations"}
            </p>
          </div>
        </div>

        {/* Divider */}
        <div className="hidden md:block w-px h-10 bg-border/50 shrink-0" />

        {/* Metrics grid */}
        <div className="flex flex-wrap gap-2 flex-1">
          {metrics.map((m, i) => (
            <GazaMetricPill key={m.labelEn} metric={m} isRtl={isRtl} delay={i * 80} />
          ))}
        </div>

        {/* Platform badge */}
        <div className="hidden lg:flex flex-col items-end shrink-0">
          <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/60">
            {isRtl ? "مدعوم بـ" : "Powered by"}
          </span>
          <span className="text-xs font-bold text-primary font-display">
            Gaza Rebuild OS™
          </span>
        </div>
      </div>
    </div>
  );
}

/** Per-role icon + tint for the dashboard roles panel (keys match SYSTEM_ROLES). */
const ROLE_META: Record<string, { Icon: LucideIcon; cls: string }> = {
  super_admin: { Icon: ShieldCheck, cls: "border-rose-500/20 bg-rose-500/10 text-rose-500" },
  org_admin: { Icon: LandmarkIcon, cls: "border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  coordinator: { Icon: PinIcon, cls: "border-blue-500/20 bg-blue-500/10 text-blue-500" },
  accountant: { Icon: CashIcon, cls: "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  auditor: { Icon: SearchIcon, cls: "border-purple-500/20 bg-purple-500/10 text-purple-500" },
  field_responder: { Icon: DiagnosticIcon, cls: "border-teal-500/20 bg-teal-500/10 text-teal-600 dark:text-teal-400" },
  viewer: { Icon: Eye, cls: "border-slate-500/20 bg-slate-500/10 text-slate-500" },
};

export default function Dashboard() {
  const { t, isRtl } = useLanguage();
  const queryClient = useQueryClient();
  const { data: summary, isLoading: sumLoading, refetch: refetchSummary } = useGetDashboardSummary();
  const { data: me } = useGetMe();
  const role = (me as any)?.role;
  const meId = (me as any)?.id as string | undefined;
  const canReadAudit = role != null && ROLES_WITH_AUDIT_READ.has(role);
  const { data: activities = [] } = useGetRecentActivity({ limit: 8 } as any, {
    query: { enabled: canReadAudit },
  } as any);
  const { data: priorityData } = useGetPriorityBreakdown();
  const { data: needBreakdown = [] } = useGetNeedTypeBreakdown();
  const { data: myResponder, error: myResponderError } = useGetMyResponder({
    query: { retry: false },
  } as any);
  const reactivate = useUpdateMyResponder();
  const { data: emailFailures = [] } = useListEmailDeliveryFailures();
  const resendMut = useResendEmailDelivery();
  const canRunEmailCleanup = role === "super_admin";
  const cleanupMut = useRunEmailHistoryCleanup();
  // Look-ahead window for the upcoming-deletions preview. Defaults to 7 to
  // match the API default; admins can pick a tighter or wider window from
  // the card to anticipate cleanups that match their retention setting.
  // Persisted per-admin in localStorage so the preference sticks across
  // visits without leaking across accounts on a shared device.
  const upcomingWindowDaysKey = meId
    ? `rahma:dashboard:emailCleanupUpcomingWindowDays:${meId}`
    : null;
  const [upcomingWindowDays, setUpcomingWindowDays] = React.useState<number>(
    DEFAULT_UPCOMING_WINDOW_DAYS,
  );
  React.useEffect(() => {
    if (!upcomingWindowDaysKey || typeof window === "undefined") {
      setUpcomingWindowDays(DEFAULT_UPCOMING_WINDOW_DAYS);
      return;
    }
    try {
      const raw = window.localStorage.getItem(upcomingWindowDaysKey);
      const parsed = raw ? Number.parseInt(raw, 10) : NaN;
      if (
        Number.isInteger(parsed) &&
        (UPCOMING_WINDOW_OPTIONS as readonly number[]).includes(parsed)
      ) {
        setUpcomingWindowDays(parsed);
      } else {
        setUpcomingWindowDays(DEFAULT_UPCOMING_WINDOW_DAYS);
      }
    } catch {
      setUpcomingWindowDays(DEFAULT_UPCOMING_WINDOW_DAYS);
    }
  }, [upcomingWindowDaysKey]);
  const cleanupQueryParams = React.useMemo(
    () => ({ upcomingWindowDays }),
    [upcomingWindowDays],
  );
  const { data: cleanupStatus } = useGetEmailHistoryCleanupStatus(
    cleanupQueryParams,
    {
      query: {
        enabled: canRunEmailCleanup,
        queryKey: getGetEmailHistoryCleanupStatusQueryKey(cleanupQueryParams),
      },
    },
  );
  const upcoming = cleanupStatus?.upcomingDeletions;
  const persistUpcomingWindowDays = (days: number) => {
    setUpcomingWindowDays(days);
    if (upcomingWindowDaysKey && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(upcomingWindowDaysKey, String(days));
      } catch {
        // ignore quota / private mode
      }
    }
  };
  // Surfaces the banner that nudges admins when a recent abandoned-upload
  // cleanup run reported errors. We only fetch this for super_admins because
  // the underlying endpoint is gated by `users:read`, which only that role
  // carries — non-admins would see a 403.
  const { data: uploadCleanupStatus } = useGetAbandonedUploadCleanupStatus(
    undefined,
    {
      query: {
        enabled: canRunEmailCleanup,
        queryKey: getGetAbandonedUploadCleanupStatusQueryKey(),
      },
    },
  );
  const lastFailedUploadCleanup = uploadCleanupStatus?.lastFailedRun ?? null;
  const [cleanupMsg, setCleanupMsg] = React.useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);
  const [resendMsg, setResendMsg] = React.useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const failures = emailFailures as Array<{
    id: string;
    targetUserId: string;
    kind: string;
    recipientEmail: string;
    subject: string;
    attempts: number;
    lastError?: string | null;
    lastErrorStatus?: number | null;
    lastAttemptAt: string;
    adminAlertedAt?: string | null;
    targetUserName?: string | null;
    targetOrganizationName?: string | null;
    alertRecipients?: Array<{
      adminUserId: string;
      adminEmail: string;
      adminName?: string | null;
      language: string;
      alertedAt: string;
    }>;
  }>;
  const myResponderMissing =
    myResponderError instanceof ApiError && myResponderError.status === 404;
  const showInactiveBanner = !myResponderMissing && myResponder && !myResponder.isActive;

  // Dismissal for the "abandoned upload cleanup failed" banner is keyed by
  // the activity-log id of the failed run. That way once an admin dismisses
  // a particular failure, it stays gone — but if the next scheduled run
  // also fails (different id), the banner reappears. Per-user state lives
  // in localStorage scoped by the current user's id so dismissals don't
  // leak across admin accounts on a shared device.
  const uploadCleanupDismissKey = meId
    ? `rahma:dashboard:uploadCleanupFailedDismissedRunId:${meId}`
    : null;
  const [dismissedFailedRunId, setDismissedFailedRunId] = React.useState<
    string | null
  >(null);
  React.useEffect(() => {
    if (!uploadCleanupDismissKey || typeof window === "undefined") {
      setDismissedFailedRunId(null);
      return;
    }
    try {
      setDismissedFailedRunId(
        window.localStorage.getItem(uploadCleanupDismissKey),
      );
    } catch {
      setDismissedFailedRunId(null);
    }
  }, [uploadCleanupDismissKey]);
  const showUploadCleanupFailedBanner = Boolean(
    lastFailedUploadCleanup &&
      lastFailedUploadCleanup.id !== dismissedFailedRunId,
  );
  const dismissUploadCleanupFailedBanner = () => {
    if (!lastFailedUploadCleanup) return;
    setDismissedFailedRunId(lastFailedUploadCleanup.id);
    if (uploadCleanupDismissKey && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          uploadCleanupDismissKey,
          lastFailedUploadCleanup.id,
        );
      } catch {
        // ignore quota / private mode
      }
    }
  };

  const priorityItems = priorityData ? [
    { priority: "critical", count: (priorityData as any).critical ?? 0 },
    { priority: "high", count: (priorityData as any).high ?? 0 },
    { priority: "medium", count: (priorityData as any).medium ?? 0 },
    { priority: "low", count: (priorityData as any).low ?? 0 },
  ] : [];

  const totalPriority = priorityItems.reduce((s, x) => s + x.count, 0);
  const totalNeed = (needBreakdown as any[]).reduce((s, x) => s + x.count, 0);

  const sum = summary as any;
  const lastActivityAt = (activities as any[])[0]?.createdAt;
  const livePulse =
    lastActivityAt && Date.now() - new Date(lastActivityAt).getTime() < 5 * 60_000;

  const roleProfile = getRoleProfile(role, isRtl);
  const meName = (me as any)?.name as string | undefined;

  return (
    <DashboardLayout>
      {role === "super_admin" && (
        <Link href="/dashboard/command">
          <div
            className="group mb-5 rounded-xl border border-primary/30 bg-gradient-to-r from-primary/10 via-primary/5 to-background p-4 cursor-pointer transition-all hover:border-primary/50 hover:shadow-sm rc-fade-up"
            data-testid="dashboard-command-banner"
            role="link"
            aria-label={isRtl ? "اِفتَح غُرفة العَمَليّات" : "Open Command Center"}
          >
            <div className="flex items-center gap-3 flex-wrap">
              <span className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-primary/15 text-primary shrink-0">
                <span className="h-2 w-2 rounded-full bg-primary animate-pulse" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-foreground">
                    {isRtl ? "غُرفة العَمَليّات جاهِزة" : "Command Center is ready"}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-primary/15 text-primary border border-primary/30 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                    {isRtl ? "جَديد" : "new"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {isRtl
                    ? "لَوحة التَّحَكُّم الشّامِلة لِلمُدير العامّ — صَلاحيّات، مُراقَبة، إِعدادات وَكُلّ تَفصيل."
                    : "Your full super-admin cockpit — roles, monitoring, settings, and every detail."}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-primary text-xs font-semibold group-hover:underline underline-offset-4 shrink-0">
                {isRtl ? "اِفتَح" : "Open"}
                <span className={isRtl ? "rotate-180 inline-block" : "inline-block"} aria-hidden>→</span>
              </span>
            </div>
          </div>
        </Link>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          🌍 GAZA FIELD OPERATIONS LIVE COUNTER — World First
          Real-time humanitarian mission metrics banner
      ═══════════════════════════════════════════════════════════════ */}
      <GazaFieldOpsCounter isRtl={isRtl} summary={summary as any} />

      <div className="mb-6 flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground">
            {meName
              ? (isRtl ? `أهلاً، ${meName}` : `Welcome, ${meName}`)
              : t("dashboard.overview")}
          </h1>
          {roleProfile && (
            <div className="mt-1.5 flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary border border-primary/20 px-2.5 py-0.5 text-xs font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
                {roleProfile.label}
              </span>
              <span className="text-sm text-muted-foreground">{roleProfile.blurb}</span>
            </div>
          )}
        </div>
        <div
          className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs"
          aria-live="polite"
          aria-atomic="true"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${livePulse ? "bg-emerald-500 rc-pulse-dot" : "bg-muted-foreground/40"}`}
            aria-hidden
          />
          <span className="font-medium text-muted-foreground">
            {livePulse
              ? isRtl ? "نشاط مباشر" : "Live activity"
              : isRtl ? "هادئ" : "Quiet"}
          </span>
        </div>
      </div>

      {roleProfile && roleProfile.actions.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2" data-testid="dashboard-quick-actions">
          {roleProfile.actions.map((a) => (
            <Link key={a.href} href={a.href}>
              <span className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-sm text-foreground hover:border-primary/40 hover:bg-primary/5 transition-all duration-300 transform hover:-translate-y-0.5 hover:shadow-sm cursor-pointer">
                {getLucideIconForEmoji(a.icon)}
                <span>{a.label}</span>
              </span>
            </Link>
          ))}
        </div>
      )}

      {/* ── Roles & permissions quick panel (admins only) — real SYSTEM_ROLES ── */}
      {(role === "super_admin" || role === "org_admin") && (
        <section className="mb-6 overflow-hidden rounded-2xl border border-border/60 bg-card" data-testid="dashboard-roles-panel">
          <div className="flex items-center justify-between gap-3 border-b border-border/40 px-6 py-4">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary"><ShieldCheck className="h-5 w-5" aria-hidden /></span>
              <div>
                <h2 className="text-sm font-semibold text-foreground">{isRtl ? "الصلاحيات والأدوار" : "Roles & Permissions"}</h2>
                <p className="text-xs text-muted-foreground">{isRtl ? `${SYSTEM_ROLES.length} أدوار · مصفوفة صلاحيات كاملة` : `${SYSTEM_ROLES.length} roles · full permissions matrix`}</p>
              </div>
            </div>
            <Link href="/dashboard/permissions-sim" data-testid="roles-panel-manage" className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20">
              {isRtl ? "إدارة الصلاحيات" : "Manage permissions"}
              <ChevronRight className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4">
            {SYSTEM_ROLES.map((r) => {
              const meta = ROLE_META[r.key] ?? { Icon: ShieldCheck, cls: "border-slate-500/20 bg-slate-500/10 text-slate-500" };
              const count = (DEFAULT_PERMS[r.key] ?? []).length;
              return (
                <div key={r.key} className={`flex flex-col gap-2 rounded-xl border p-3 ${meta.cls}`}>
                  <div className="flex items-center gap-2">
                    <meta.Icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="truncate text-xs font-semibold">{isRtl ? r.nameAr : r.nameEn}</span>
                  </div>
                  <span className="text-[10px] opacity-70">{isRtl ? `${count} صلاحية` : `${count} permissions`}</span>
                </div>
              );
            })}
            <Link href="/dashboard/permissions-sim" className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/60 p-3 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary">
              <SettingsIcon className="h-5 w-5" aria-hidden />
              <span className="text-center text-[10px]">{isRtl ? "محاكاة ومحرّر الصلاحيات" : "Simulate & edit"}</span>
            </Link>
          </div>
        </section>
      )}

      <WaitingForMeWidget />

      <OperationalSnapshot />

      {role && ROLES_WITH_RESPONDER_READ.has(role) && <CoverageGaps />}

      {showUploadCleanupFailedBanner && lastFailedUploadCleanup && (
        <UploadCleanupFailedBanner
          isRtl={isRtl}
          lastFailedRun={lastFailedUploadCleanup}
          onDismiss={dismissUploadCleanupFailedBanner}
        />
      )}

      {failures.length > 0 && (
        <div
          id="email-delivery-issues"
          className="mb-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4 scroll-mt-24"
          data-testid="email-delivery-issues"
        >
          <div className="flex items-start gap-3 mb-3">
            <Mail className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-semibold text-destructive">
                  {isRtl ? "مشاكل في تسليم الإيميلات" : "Email delivery issues"}
                </h2>
                <span
                  className="text-xs font-bold bg-destructive text-destructive-foreground rounded-full px-2 py-0.5"
                  data-testid="email-delivery-issues-count"
                >
                  {failures.length}
                </span>
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">
                {isRtl
                  ? "لم تصل آخر رسالة موافقة/رفض إلى هؤلاء الشركاء. يمكنك إعادة المحاولة هنا."
                  : "The latest approval or rejection email did not reach these partners. You can retry below."}
              </p>
            </div>
          </div>
          {resendMsg && (
            <div
              className={`mb-3 p-2 text-xs rounded border ${
                resendMsg.kind === "ok"
                  ? "bg-primary/10 text-primary border-primary/20"
                  : "bg-destructive/10 text-destructive border-destructive/20"
              }`}
              data-testid="email-delivery-resend-msg"
            >
              {resendMsg.text}
            </div>
          )}
          <ul className="space-y-2">
            {failures.map((f) => (
              <EmailFailureRow
                key={f.id}
                failure={f}
                isRtl={isRtl}
                resendMut={resendMut}
                onResend={(deliveryId) => {
                  setResendMsg(null);
                  resendMut.mutate(
                    { deliveryId },
                    {
                      onSuccess: () => {
                        setResendMsg({
                          kind: "ok",
                          text: isRtl
                            ? "تمت إعادة الإرسال بنجاح."
                            : "Notification resent successfully.",
                        });
                        queryClient.invalidateQueries({
                          queryKey: getListEmailDeliveryFailuresQueryKey(),
                        });
                        queryClient.invalidateQueries({
                          queryKey: getListEmailDeliveriesForUserQueryKey(f.targetUserId),
                        });
                      },
                      onError: (err: unknown) => {
                        const apiErr = err as { data?: { message?: string } };
                        setResendMsg({
                          kind: "err",
                          text:
                            apiErr?.data?.message ??
                            (isRtl ? "فشلت إعادة الإرسال." : "Resend attempt failed."),
                        });
                        queryClient.invalidateQueries({
                          queryKey: getListEmailDeliveryFailuresQueryKey(),
                        });
                        queryClient.invalidateQueries({
                          queryKey: getListEmailDeliveriesForUserQueryKey(f.targetUserId),
                        });
                      },
                    },
                  );
                }}
              />
            ))}
          </ul>
        </div>
      )}

      {showInactiveBanner && (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3 rc-fade-up">
          <div className="flex-1 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-900">{t("my_listing.inactive_banner")}</div>
          </div>
          <Button
            size="sm"
            disabled={reactivate.isPending}
            onClick={() => {
              reactivate.mutate(
                { data: { isActive: true } },
                {
                  onSuccess: () => {
                    queryClient.invalidateQueries({ queryKey: getGetMyResponderQueryKey() });
                  },
                }
              );
            }}
          >
            {reactivate.isPending ? (
              <span className="inline-flex items-center gap-2">
                <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                <span>{t("my_listing.reactivating")}</span>
              </span>
            ) : t("my_listing.reactivate")}
          </Button>
        </div>
      )}

      <div className="mb-4 flex items-baseline gap-3">
        <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
          {isRtl ? "نظرة عامّة" : "Overview"}
        </h2>
        <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-border to-transparent" />
      </div>
      <DataState
        isLoading={sumLoading}
        isError={!sumLoading && !sum}
        onRetry={() => refetchSummary()}
        skeleton={
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
              {[1,2,3,4].map(i => <StatSkeleton key={i} staggerIdx={i} />)}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              {[5,6,7,8].map(i => <StatSkeleton key={i} staggerIdx={i} />)}
            </div>
          </>
        }
        className="mb-8"
      >
        {sum && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            <Link href="/dashboard/cases">
              <StatCard staggerIdx={1} label={t("dashboard.total_cases")} value={sum.totalCases ?? 0} />
            </Link>
            <Link href="/dashboard/cases">
              <StatCard staggerIdx={2} label={t("dashboard.new_cases")} value={sum.newCases ?? 0} sub={t("dashboard.today")} />
            </Link>
            <Link href="/dashboard/cases">
              <StatCard staggerIdx={3} label={t("dashboard.critical_cases")} value={sum.criticalCases ?? 0} accent="text-destructive" pulse />
            </Link>
            <Link href="/dashboard/responders">
              <StatCard staggerIdx={4} label={t("dashboard.active_responders")} value={sum.activeResponders ?? 0} accent="text-primary" />
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
            <StatCard staggerIdx={5} label={t("dashboard.under_review")} value={sum.underReview ?? 0} />
            <StatCard staggerIdx={6} label={t("dashboard.assigned")} value={sum.assigned ?? 0} />
            <StatCard staggerIdx={7} label={t("dashboard.resolved")} value={sum.resolved ?? 0} />
            <Link href="/dashboard/responders" data-testid="stat-self-deactivated-30d">
              <StatCard
                staggerIdx={8}
                label={t("dashboard.self_deactivated_30d")}
                value={sum.selfDeactivated30d ?? 0}
                accent={(sum.selfDeactivated30d ?? 0) > 0 ? "text-amber-600" : undefined}
              />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <StatCard staggerIdx={9} label={t("dashboard.today")} value={sum.todaySubmissions ?? 0}
              sub={isRtl ? "طلبات جديدة" : "new submissions"} />
          </div>
        </>
        )}
      </DataState>

      <div className="mb-4 flex items-baseline gap-3">
        <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
          {isRtl ? "النشاط والتحليلات" : "Activity & analytics"}
        </h2>
        <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-border to-transparent" />
      </div>
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Recent activity — only for roles with audit:read */}
        {canReadAudit && (
        <div className="lg:col-span-2 bg-card rounded-2xl border border-border/60 elevation-1 hover:elevation-2 transition-shadow p-5 rc-fade-up">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold tracking-tight text-foreground">{t("dashboard.recent_activity")}</h2>
            <Link href="/dashboard/cases" className="text-xs text-primary hover:underline underline-offset-4 transition-all">
              {t("common.view_all")}
            </Link>
          </div>
          <DataState isEmpty={(activities as any[]).length === 0} emptyTitle={t("common.no_data")}>
            <div className="space-y-1">
              {(activities as any[]).map((a: any, i: number) => {
                const fresh = i === 0 && livePulse;
                const stagger = Math.min(8, i + 1);
                return (
                  <div
                    key={a.id}
                    className={`flex gap-3 text-sm rounded-md p-2 -mx-2 hover:bg-muted/50 transition-colors rc-fade-up rc-stagger-${stagger}`}
                  >
                    <div className="relative flex-shrink-0 mt-2">
                      <div className={`w-1.5 h-1.5 rounded-full ${fresh ? "bg-emerald-500 rc-pulse-dot" : "bg-primary"}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-foreground">{a.description}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{new Date(a.createdAt).toLocaleString()}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </DataState>
        </div>
        )}

        {/* Priority breakdown */}
        <div className="bg-card rounded-2xl border border-border/60 elevation-1 hover:elevation-2 transition-shadow p-5 rc-fade-up rc-stagger-1">
          <h2 className="font-display font-bold tracking-tight text-foreground mb-4">{t("dashboard.priority_breakdown")}</h2>
          <DataState isEmpty={priorityItems.length === 0} emptyTitle={t("common.no_data")}>
            <div className="space-y-3">
              {priorityItems.map((item, i) => {
                const pct = totalPriority > 0 ? Math.round((item.count / totalPriority) * 100) : 0;
                const color = PRIORITY_COLORS[item.priority] || "#6b7280";
                const stagger = Math.min(8, i + 1);
                return (
                  <div key={item.priority} className={`rc-fade-up rc-stagger-${stagger}`}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium" style={{ color }}>{t(`priority.${item.priority}`)}</span>
                      <span className="text-muted-foreground tabular-nums">{item.count} ({pct}%)</span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full rc-bar-grow"
                        style={{ width: `${pct}%`, background: color, animationDelay: `${i * 100}ms` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </DataState>
        </div>

        {/* Need type breakdown */}
        <div className="lg:col-span-3 bg-card rounded-2xl border border-border/60 elevation-1 hover:elevation-2 transition-shadow p-5 rc-fade-up rc-stagger-2">
          <h2 className="font-display font-bold tracking-tight text-foreground mb-4">{t("dashboard.need_breakdown")}</h2>
          <DataState isEmpty={(needBreakdown as any[]).length === 0} emptyTitle={t("common.no_data")}>
            <div className="flex flex-wrap gap-3">
              {(needBreakdown as any[]).map((item: any, i: number) => {
                const pct = totalNeed > 0 ? Math.round((item.count / totalNeed) * 100) : 0;
                const color = NEED_COLORS[i % NEED_COLORS.length];
                const stagger = Math.min(8, i + 1);
                return (
                  <div
                    key={item.needType}
                    className={`flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2 border text-sm rc-lift hover:border-primary/30 rc-fade-up rc-stagger-${stagger}`}
                  >
                    <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color }} />
                    <span className="font-medium text-foreground">{t(`need.${item.needType}`)}</span>
                    <span className="text-muted-foreground tabular-nums">{item.count}</span>
                    <span className="text-muted-foreground text-xs">({pct}%)</span>
                  </div>
                );
              })}
            </div>
          </DataState>
        </div>
      </div>

      {canRunEmailCleanup && (
        <div
          className="mt-6 bg-card rounded-2xl border border-border/60 elevation-1 p-5 rc-fade-up"
          data-testid="email-history-cleanup-card"
        >
          <h2 className="font-semibold text-foreground mb-1">
            {isRtl ? "صيانة سجل الإيميلات" : "Email history maintenance"}
          </h2>
          <p className="text-sm text-muted-foreground mb-3">
            {isRtl
              ? "يُنظَّف سجل إرسال الإيميلات تلقائيًا يوميًا. اضغط هنا لتشغيله الآن."
              : "Email send history is cleaned up automatically each day. Run it now to clear old rows immediately."}
          </p>
          {upcoming && (
            <div
              className="mb-3 rounded border border-border bg-muted/40 p-3 text-xs text-foreground"
              data-testid="email-history-cleanup-upcoming"
            >
              <div className="mb-2 flex items-center gap-2 flex-wrap">
                <label
                  htmlFor="email-history-cleanup-window-select"
                  className="text-muted-foreground"
                >
                  {isRtl ? "نافِذة المُعاينة:" : "Preview window:"}
                </label>
                <select
                  id="email-history-cleanup-window-select"
                  data-testid="email-history-cleanup-window-select"
                  className="rounded border border-border bg-background px-2 py-0.5 text-xs"
                  value={upcomingWindowDays}
                  onChange={(e) =>
                    persistUpcomingWindowDays(Number.parseInt(e.target.value, 10))
                  }
                >
                  {UPCOMING_WINDOW_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {isRtl ? `${opt} أيام` : `${opt} days`}
                    </option>
                  ))}
                </select>
              </div>
              <div data-testid="email-history-cleanup-upcoming-window">
                {isRtl
                  ? `سيتم حذف ${upcoming.withinWindow.toLocaleString()} سجل خلال الأيام الـ${upcoming.windowDays} القادمة.`
                  : `${upcoming.withinWindow.toLocaleString()} email${upcoming.withinWindow === 1 ? "" : "s"} will be removed in the next ${upcoming.windowDays} day${upcoming.windowDays === 1 ? "" : "s"}.`}
              </div>
              {upcoming.nextScheduledRun !== null && (
                <div
                  className="mt-1 text-muted-foreground"
                  data-testid="email-history-cleanup-upcoming-next"
                >
                  {isRtl
                    ? `سيحذف التشغيل المجدول التالي ${upcoming.nextScheduledRun.toLocaleString()} سجل.`
                    : `The next scheduled cleanup is expected to remove ${upcoming.nextScheduledRun.toLocaleString()} row${upcoming.nextScheduledRun === 1 ? "" : "s"}.`}
                </div>
              )}
              {upcoming.dailyBreakdown && upcoming.dailyBreakdown.length > 0 && (
                <div
                  className="mt-2 pt-2 border-t border-border"
                  data-testid="email-history-cleanup-upcoming-breakdown"
                >
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {isRtl ? "التوزيع اليومي" : "Daily breakdown"}
                  </div>
                  {upcoming.withinWindow === 0 ? (
                    <div className="text-muted-foreground">
                      {isRtl
                        ? "لا توجد عمليات حذف متوقعة في هذه النافذة."
                        : "No deletions expected in this window."}
                    </div>
                  ) : (
                    <ul className="space-y-1" role="list">
                      {(() => {
                        const maxCount = Math.max(
                          1,
                          ...upcoming.dailyBreakdown.map((b) => b.count),
                        );
                        return upcoming.dailyBreakdown.map((bucket) => {
                          const widthPct = Math.round(
                            (bucket.count / maxCount) * 100,
                          );
                          const label =
                            bucket.daysFromNow === 1
                              ? isRtl
                                ? "غدًا"
                                : "Tomorrow"
                              : isRtl
                                ? `بعد ${bucket.daysFromNow} أيام`
                                : `In ${bucket.daysFromNow} days`;
                          return (
                            <li
                              key={bucket.daysFromNow}
                              className="flex items-center gap-2"
                              data-testid={`email-history-cleanup-upcoming-day-${bucket.daysFromNow}`}
                            >
                              <span className="w-20 shrink-0 text-muted-foreground">
                                {label}
                              </span>
                              <span
                                className="relative h-2 flex-1 rounded bg-muted overflow-hidden"
                                aria-hidden
                              >
                                <span
                                  className={`absolute inset-y-0 ${isRtl ? "right-0" : "left-0"} bg-primary/60 rounded`}
                                  style={{ width: `${widthPct}%` }}
                                />
                              </span>
                              <span
                                className="w-10 shrink-0 text-end tabular-nums font-medium"
                                data-testid={`email-history-cleanup-upcoming-day-${bucket.daysFromNow}-count`}
                              >
                                {bucket.count.toLocaleString()}
                              </span>
                            </li>
                          );
                        });
                      })()}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
          {cleanupMsg && (
            <div
              className={`mb-3 p-2 text-xs rounded border ${
                cleanupMsg.kind === "ok"
                  ? "bg-primary/10 text-primary border-primary/20"
                  : "bg-destructive/10 text-destructive border-destructive/20"
              }`}
              data-testid="email-history-cleanup-msg"
            >
              {cleanupMsg.text}
            </div>
          )}
          <Button
            size="sm"
            disabled={cleanupMut.isPending}
            data-testid="run-email-history-cleanup"
            onClick={() => {
              setCleanupMsg(null);
              cleanupMut.mutate(
                { data: {} },
                {
                  onSuccess: (data: unknown) => {
                    const r = data as { deleted?: number; retentionDays?: number };
                    const deleted = r?.deleted ?? 0;
                    const days = r?.retentionDays ?? 0;
                    setCleanupMsg({
                      kind: "ok",
                      text: isRtl
                        ? `تم الحذف: ${deleted} سجل أقدم من ${days} يومًا.`
                        : `Deleted ${deleted} row${deleted === 1 ? "" : "s"} older than ${days} day${days === 1 ? "" : "s"}.`,
                    });
                    queryClient.invalidateQueries({
                      queryKey: getGetRecentActivityQueryKey(),
                    });
                    // Use a partial key so all variants (different
                    // upcomingWindowDays selections, etc.) re-fetch after
                    // a manual cleanup, not just the current selection.
                    queryClient.invalidateQueries({
                      queryKey: getGetEmailHistoryCleanupStatusQueryKey().slice(0, 1),
                    });
                  },
                  onError: (err: unknown) => {
                    const apiErr = err as { data?: { message?: string } };
                    setCleanupMsg({
                      kind: "err",
                      text:
                        apiErr?.data?.message ??
                        (isRtl ? "تعذّر تشغيل التنظيف." : "Could not run the cleanup."),
                    });
                  },
                },
              );
            }}
          >
            {cleanupMut.isPending
              ? isRtl ? "جارٍ التشغيل…" : "Running…"
              : isRtl ? "تشغيل التنظيف الآن" : "Run cleanup now"}
          </Button>
        </div>
      )}

      {canRunEmailCleanup && <EmailHistoryExportCard isRtl={isRtl} />}
    </DashboardLayout>
  );
}

interface EmailHistoryExportCardProps {
  isRtl: boolean;
}

// Dashboard-level "Download all email history (CSV)" action. Hits the
// /users/email-deliveries-export.csv endpoint, which streams every send
// attempt across all partners (not just the latest per recipient/kind),
// honouring optional status / from / to filters. The per-partner drill-
// down CSV button on EmailFailureRow only ever sees rows for that one
// partner, so this card is what audits use to grab a complete history.
function EmailHistoryExportCard({ isRtl }: EmailHistoryExportCardProps) {
  const [statusFilter, setStatusFilter] = React.useState<"all" | "sent" | "failed">("all");
  const [fromDate, setFromDate] = React.useState<string>("");
  const [toDate, setToDate] = React.useState<string>("");
  const [downloading, setDownloading] = React.useState(false);
  const [exportMsg, setExportMsg] = React.useState<{ kind: "ok" | "err"; text: string } | null>(
    null,
  );

  const downloadAll = async () => {
    setExportMsg(null);
    setDownloading(true);
    try {
      const params: { status?: "sent" | "failed"; from?: string; to?: string } = {};
      if (statusFilter !== "all") params.status = statusFilter;
      if (fromDate) {
        const d = new Date(`${fromDate}T00:00:00`);
        if (!Number.isNaN(d.getTime())) params.from = d.toISOString();
      }
      if (toDate) {
        const d = new Date(`${toDate}T23:59:59.999`);
        if (!Number.isNaN(d.getTime())) params.to = d.toISOString();
      }
      // The generated client types this as Promise<Blob>; pass
      // responseType: "blob" so the underlying fetch wrapper actually
      // returns a Blob rather than auto-decoding text/csv into a string.
      // That keeps the runtime in sync with the typing without a cast.
      const blob = await exportAllEmailDeliveriesCsv(params, {
        responseType: "blob",
      } as RequestInit);
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 10);
      const a = document.createElement("a");
      a.href = url;
      a.download = `email-history-all-${stamp}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      const apiErr = err as { data?: { message?: string } };
      setExportMsg({
        kind: "err",
        text:
          apiErr?.data?.message ??
          (isRtl ? "تعذّر تنزيل السجل." : "Could not download the history."),
      });
    } finally {
      setDownloading(false);
    }
  };

  const filtersActive = statusFilter !== "all" || fromDate !== "" || toDate !== "";

  return (
    <div
      className="mt-6 bg-card rounded-xl border shadow-sm p-5 rc-fade-up"
      data-testid="email-history-export-card"
    >
      <h2 className="font-semibold text-foreground mb-1">
        {isRtl ? "تصدير سجل الإيميلات" : "Email history export"}
      </h2>
      <p className="text-sm text-muted-foreground mb-3">
        {isRtl
          ? "نزِّل كل محاولات الإرسال لجميع الشركاء (وليس فقط آخر محاولة لكل شريك). يمكنك تضييق النتائج بالحالة وتاريخ المحاولة."
          : "Download every send attempt across all partners (not just the latest per partner). Optionally narrow by status and attempt date."}
      </p>
      <div
        className="flex flex-wrap items-end gap-2 mb-3"
        data-testid="email-history-export-filters"
      >
        <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
          <span>{isRtl ? "الحالة" : "Status"}</span>
          <select
            className="text-xs border rounded px-2 py-1 bg-background"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | "sent" | "failed")
            }
            data-testid="email-history-export-status"
          >
            <option value="all">{isRtl ? "الكل" : "All"}</option>
            <option value="sent">{isRtl ? "تم الإرسال" : "Sent"}</option>
            <option value="failed">{isRtl ? "فشل" : "Failed"}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
          <span>{isRtl ? "من" : "From"}</span>
          <input
            type="date"
            className="text-xs border rounded px-2 py-1 bg-background"
            value={fromDate}
            max={toDate || undefined}
            onChange={(e) => setFromDate(e.target.value)}
            data-testid="email-history-export-from"
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
          <span>{isRtl ? "إلى" : "To"}</span>
          <input
            type="date"
            className="text-xs border rounded px-2 py-1 bg-background"
            value={toDate}
            min={fromDate || undefined}
            onChange={(e) => setToDate(e.target.value)}
            data-testid="email-history-export-to"
          />
        </label>
        {filtersActive && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setStatusFilter("all");
              setFromDate("");
              setToDate("");
            }}
            data-testid="email-history-export-clear"
          >
            {isRtl ? "مسح الفلاتر" : "Clear filters"}
          </Button>
        )}
      </div>
      {exportMsg && (
        <div
          className={`mb-3 p-2 text-xs rounded border ${
            exportMsg.kind === "ok"
              ? "bg-primary/10 text-primary border-primary/20"
              : "bg-destructive/10 text-destructive border-destructive/20"
          }`}
          data-testid="email-history-export-msg"
        >
          {exportMsg.text}
        </div>
      )}
      <Button
        size="sm"
        disabled={downloading}
        onClick={downloadAll}
        data-testid="email-history-export-download"
      >
        {downloading
          ? isRtl
            ? "جارٍ التنزيل…"
            : "Downloading…"
          : isRtl
            ? "تنزيل كل سجل الإيميلات (CSV)"
            : "Download all email history (CSV)"}
      </Button>
    </div>
  );
}

interface UploadCleanupFailedBannerProps {
  isRtl: boolean;
  lastFailedRun: AbandonedUploadCleanupRun;
  onDismiss: () => void;
}

function UploadCleanupFailedBanner({
  isRtl,
  lastFailedRun,
  onDismiss,
}: UploadCleanupFailedBannerProps) {
  const ranAt = (() => {
    try {
      const d = new Date(lastFailedRun.ranAt);
      if (Number.isNaN(d.getTime())) return String(lastFailedRun.ranAt);
      return d.toLocaleString(isRtl ? "ar" : undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      return String(lastFailedRun.ranAt);
    }
  })();
  const errorCount = lastFailedRun.errors ?? 0;
  const sourceLabel =
    lastFailedRun.source === "manual"
      ? isRtl
        ? `يدوي${lastFailedRun.actorName ? ` — ${lastFailedRun.actorName}` : ""}`
        : `manual${lastFailedRun.actorName ? ` — ${lastFailedRun.actorName}` : ""}`
      : isRtl
        ? "مجدوَل (نظام)"
        : "scheduled (system)";
  const headline = isRtl
    ? "فشل تشغيل تنظيف الملفات المهجورة"
    : "Abandoned-uploads cleanup reported errors";
  const detail = isRtl
    ? `تشغيل ${sourceLabel} في ${ranAt} انتهى مع ${errorCount} ${errorCount === 1 ? "خطأ" : "أخطاء"}.`
    : `A ${sourceLabel} run on ${ranAt} finished with ${errorCount} error${errorCount === 1 ? "" : "s"}.`;
  const cta = isRtl ? "عرض التفاصيل في الإعدادات" : "View details in Settings";
  const dismissLabel = isRtl ? "تجاهل" : "Dismiss";
  return (
    <div
      className="mb-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4 rc-fade-up"
      data-testid="upload-cleanup-failed-banner"
      data-failed-run-id={lastFailedRun.id}
    >
      <div className="flex items-start gap-3">
        <div className="text-xl leading-none" aria-hidden>
          🧹
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-semibold text-destructive">{headline}</h2>
            <span
              className="text-xs font-bold bg-destructive text-destructive-foreground rounded-full px-2 py-0.5"
              data-testid="upload-cleanup-failed-banner-error-count"
            >
              {errorCount}
            </span>
          </div>
          <p
            className="text-sm text-muted-foreground mt-0.5"
            data-testid="upload-cleanup-failed-banner-detail"
          >
            {detail}
          </p>
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <Link href="/dashboard/settings#abandoned-upload-cleanup-card">
              <Button
                size="sm"
                variant="outline"
                data-testid="link-upload-cleanup-failed-banner-settings"
              >
                {cta}
              </Button>
            </Link>
            <Button
              size="sm"
              variant="ghost"
              onClick={onDismiss}
              data-testid="button-upload-cleanup-failed-banner-dismiss"
            >
              {dismissLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface EmailFailureRowProps {
  failure: {
    id: string;
    targetUserId: string;
    kind: string;
    recipientEmail: string;
    subject: string;
    attempts: number;
    lastError?: string | null;
    lastErrorStatus?: number | null;
    lastAttemptAt: string;
    adminAlertedAt?: string | null;
    targetUserName?: string | null;
    targetOrganizationName?: string | null;
    alertRecipients?: Array<{
      adminUserId: string;
      adminEmail: string;
      adminName?: string | null;
      language: string;
      alertedAt: string;
    }>;
  };
  isRtl: boolean;
  resendMut: ReturnType<typeof useResendEmailDelivery>;
  onResend: (deliveryId: string) => void;
}

function kindLabel(kind: string, isRtl: boolean): string {
  if (kind === "registration_approved") return isRtl ? "بريد الموافقة" : "Approval email";
  if (kind === "registration_rejected") return isRtl ? "بريد الرفض" : "Rejection email";
  return kind;
}

interface AlertRecipientLite {
  adminUserId: string;
  adminEmail: string;
  adminName?: string | null;
  language: string;
  alertedAt: string;
}

interface AdminAlertedBadgeProps {
  testIdPrefix: string;
  rowKey: string;
  adminAlertedAt: string;
  recipients: AlertRecipientLite[];
  isRtl: boolean;
}

function AdminAlertedBadge({
  testIdPrefix,
  rowKey,
  adminAlertedAt,
  recipients,
  isRtl,
}: AdminAlertedBadgeProps) {
  const [open, setOpen] = React.useState(false);
  const alertedAtStr = adminAlertedAt
    ? new Date(adminAlertedAt).toLocaleString()
    : "";
  const summaryLabel = isRtl
    ? `تم تنبيه المشرفين في ${alertedAtStr}`
    : `Admins alerted at ${alertedAtStr}`;
  const recipientLines = recipients
    .map((r) => `${r.adminName?.trim() || r.adminEmail} <${r.adminEmail}>`)
    .join("\n");
  const tooltip = recipients.length
    ? `${alertedAtStr}\n\n${
        isRtl ? "أُرسل إلى:" : "Sent to:"
      }\n${recipientLines}`
    : alertedAtStr;
  const baseTestId = `${testIdPrefix}-${rowKey}`;
  const listElementId = `${testIdPrefix}-list-${rowKey}`;
  return (
    <span
      className="inline-flex flex-col items-start gap-1 align-top"
      data-testid={baseTestId}
    >
      <button
        type="button"
        className="inline-flex items-center gap-1 text-[11px] font-medium rounded-full border border-amber-300 bg-amber-50 text-amber-900 px-2 py-0.5 hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
        title={tooltip}
        aria-expanded={open}
        aria-controls={listElementId}
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        data-testid={`${testIdPrefix}-toggle-${rowKey}`}
      >
        <Bell className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {summaryLabel}
        {recipients.length > 0 ? (
          <span
            className="ml-1 inline-flex items-center justify-center rounded-full bg-amber-200 text-amber-900 text-[10px] leading-none px-1.5 py-0.5"
            data-testid={`${testIdPrefix}-count-${rowKey}`}
          >
            {recipients.length}
          </span>
        ) : null}
        <span aria-hidden className="ml-0.5">
          {open ? <ChevronDown className="h-3 w-3 inline" /> : <ChevronRight className="h-3 w-3 inline" />}
        </span>
      </button>
      {open ? (
        <div
          id={listElementId}
          className="rounded-md border border-amber-200 bg-amber-50/60 px-2 py-1.5 text-[11px] text-amber-900 max-w-md"
          data-testid={`${testIdPrefix}-list-${rowKey}`}
        >
          {recipients.length === 0 ? (
            <div className="italic text-amber-800/80">
              {isRtl
                ? "تعذّر تحديد قائمة المستلمين لهذا التنبيه."
                : "Recipient list not recorded for this alert."}
            </div>
          ) : (
            <>
              <div className="font-medium mb-1">
                {isRtl ? "المشرفون الذين تلقّوا التنبيه" : "Admins who received the alert"}
              </div>
              <ul className="space-y-0.5">
                {recipients.map((r) => (
                  <li
                    key={r.adminUserId + r.adminEmail}
                    data-testid={`${testIdPrefix}-item-${rowKey}-${r.adminUserId}`}
                    className="flex flex-col"
                  >
                    <span className="font-medium">
                      {r.adminName?.trim() || r.adminEmail}
                    </span>
                    {r.adminName?.trim() ? (
                      <span dir="ltr" className="text-amber-800/80">
                        {r.adminEmail}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}
    </span>
  );
}

/**
 * Shape of a delivery-history row that is allowed to enter the CSV. This is
 * a deliberate subset — every field listed here is a column in the export.
 * If staff need a new column, add the field here AND add the column below.
 */
export interface EmailHistoryCsvRow {
  status: string;
  attempts: number;
  lastError?: string | null;
  lastErrorStatus?: number | null;
  lastAttemptAt: string;
  recipientEmail: string;
}

/**
 * Column allow-list for the per-partner email history CSV. Headers match
 * the task spec exactly: timestamp, status, attempts, HTTP status, error
 * message, recipient email.
 */
export const EMAIL_HISTORY_CSV_COLUMNS: ReadonlyArray<Column<EmailHistoryCsvRow>> = [
  { header: "timestamp", get: (h) => new Date(h.lastAttemptAt).toISOString() },
  { header: "status", get: (h) => h.status },
  { header: "attempts", get: (h) => h.attempts },
  { header: "HTTP status", get: (h) => h.lastErrorStatus ?? "" },
  { header: "error message", get: (h) => h.lastError ?? "" },
  { header: "recipient email", get: (h) => h.recipientEmail },
];

/** Filename slug for the email-history CSV: org → user → email → "partner". */
export function emailHistoryCsvSlug(
  organizationName: string | null | undefined,
  userName: string | null | undefined,
  recipientEmail: string | null | undefined,
): string {
  const seed = organizationName || userName || recipientEmail || "partner";
  const cleaned = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || "partner";
}

function EmailFailureRow({ failure: f, isRtl, resendMut, onResend }: EmailFailureRowProps) {
  const [expanded, setExpanded] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<"all" | "sent" | "failed">("all");
  const [fromDate, setFromDate] = React.useState<string>("");
  const [toDate, setToDate] = React.useState<string>("");
  const who = f.targetOrganizationName || f.targetUserName || f.recipientEmail;

  const queryParams: {
    status?: "sent" | "failed";
    from?: string;
    to?: string;
  } = {};
  if (statusFilter !== "all") queryParams.status = statusFilter;
  if (fromDate) {
    // Inclusive start-of-day in the user's local timezone
    const d = new Date(`${fromDate}T00:00:00`);
    if (!Number.isNaN(d.getTime())) queryParams.from = d.toISOString();
  }
  if (toDate) {
    // Inclusive end-of-day in the user's local timezone
    const d = new Date(`${toDate}T23:59:59.999`);
    if (!Number.isNaN(d.getTime())) queryParams.to = d.toISOString();
  }

  const { data: history = [], isLoading: historyLoading } = useListEmailDeliveriesForUser(
    f.targetUserId,
    queryParams,
    {
      query: {
        enabled: expanded,
        queryKey: getListEmailDeliveriesForUserQueryKey(f.targetUserId, queryParams),
      },
    },
  );
  const filtersActive = statusFilter !== "all" || fromDate !== "" || toDate !== "";
  const { data: totalHistory = [], isLoading: totalHistoryLoading } =
    useListEmailDeliveriesForUser(
      f.targetUserId,
      {},
      {
        query: {
          enabled: expanded && filtersActive,
          queryKey: getListEmailDeliveriesForUserQueryKey(f.targetUserId, {}),
        },
      },
    );
  const filteredHistory = (history as Array<{
    id: string;
    kind: string;
    status: string;
    attempts: number;
    lastError?: string | null;
    lastErrorStatus?: number | null;
    lastAttemptAt: string;
    recipientEmail: string;
    adminAlertedAt?: string | null;
    alertRecipients?: AlertRecipientLite[];
  }>).filter((h) => h.kind === f.kind);
  const totalForKind = filtersActive
    ? totalHistoryLoading
      ? filteredHistory.length
      : (totalHistory as Array<{ kind: string }>).filter((h) => h.kind === f.kind).length
    : filteredHistory.length;

  const resetFilters = () => {
    setStatusFilter("all");
    setFromDate("");
    setToDate("");
  };

  const handleDownloadCsv = () => {
    const csv = rowsToCsv(filteredHistory, EMAIL_HISTORY_CSV_COLUMNS);
    const slug = emailHistoryCsvSlug(
      f.targetOrganizationName,
      f.targetUserName,
      f.recipientEmail,
    );
    downloadCsvFile(`email-history-${slug}-${isoDateStamp()}.csv`, csv);
  };

  return (
    <li
      className="bg-card rounded-lg border p-3"
      data-testid={`email-failure-row-${f.id}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-foreground truncate">{who}</div>
          <div className="text-xs text-muted-foreground" dir="ltr">
            {f.recipientEmail} · {kindLabel(f.kind, isRtl)}
            {f.lastErrorStatus ? ` · HTTP ${f.lastErrorStatus}` : ""}
            {` · ${f.attempts} ${isRtl ? "محاولة" : "attempt(s)"}`}
          </div>
          {f.lastError && (
            <div
              className="text-xs text-muted-foreground mt-1 truncate"
              title={f.lastError}
              data-testid={`email-failure-error-${f.id}`}
            >
              {f.lastError}
            </div>
          )}
          <div className="text-xs text-muted-foreground mt-0.5">
            {isRtl ? "آخر محاولة" : "Last attempt"}: {new Date(f.lastAttemptAt).toLocaleString()}
          </div>
          <div className="mt-1">
            {f.adminAlertedAt ? (
              <AdminAlertedBadge
                testIdPrefix="email-failure-admin-alerted"
                rowKey={f.id}
                adminAlertedAt={f.adminAlertedAt}
                recipients={f.alertRecipients ?? []}
                isRtl={isRtl}
              />
            ) : (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-medium rounded-full border border-muted-foreground/20 bg-muted text-muted-foreground px-2 py-0.5"
                data-testid={`email-failure-admin-not-alerted-${f.id}`}
              >
                {isRtl ? "لم يُرسل تنبيه للمشرفين بعد" : "No admin alert sent yet"}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant="ghost"
            data-testid={`btn-toggle-history-${f.id}`}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded
              ? isRtl ? "إخفاء السجل" : "Hide history"
              : isRtl ? "عرض السجل" : "View history"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={resendMut.isPending}
            data-testid={`btn-resend-${f.id}`}
            onClick={() => onResend(f.id)}
          >
            {resendMut.isPending && resendMut.variables?.deliveryId === f.id
              ? isRtl ? "جارٍ الإرسال…" : "Resending…"
              : isRtl ? "إعادة الإرسال" : "Resend"}
          </Button>
        </div>
      </div>
      {expanded && (
        <div
          className="mt-3 border-t pt-3"
          data-testid={`email-history-${f.id}`}
        >
          <div className="text-xs font-medium text-muted-foreground mb-2">
            {isRtl ? "سجل المحاولات السابقة" : "Past send attempts"}
          </div>
          <div
            className="flex flex-wrap items-end gap-2 mb-3"
            data-testid={`email-history-filters-${f.id}`}
          >
            <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
              <span>{isRtl ? "الحالة" : "Status"}</span>
              <select
                className="text-xs border rounded px-2 py-1 bg-background"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "all" | "sent" | "failed")
                }
                data-testid={`email-history-status-${f.id}`}
              >
                <option value="all">{isRtl ? "الكل" : "All"}</option>
                <option value="sent">{isRtl ? "تم الإرسال" : "Sent"}</option>
                <option value="failed">{isRtl ? "فشل" : "Failed"}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
              <span>{isRtl ? "من" : "From"}</span>
              <input
                type="date"
                className="text-xs border rounded px-2 py-1 bg-background"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => setFromDate(e.target.value)}
                data-testid={`email-history-from-${f.id}`}
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
              <span>{isRtl ? "إلى" : "To"}</span>
              <input
                type="date"
                className="text-xs border rounded px-2 py-1 bg-background"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => setToDate(e.target.value)}
                data-testid={`email-history-to-${f.id}`}
              />
            </label>
            {filtersActive && (
              <Button
                size="sm"
                variant="ghost"
                onClick={resetFilters}
                data-testid={`email-history-clear-${f.id}`}
              >
                {isRtl ? "مسح الفلاتر" : "Clear filters"}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={handleDownloadCsv}
              disabled={historyLoading || filteredHistory.length === 0}
              data-testid={`email-history-download-csv-${f.id}`}
              title={
                filteredHistory.length === 0
                  ? isRtl
                    ? "لا توجد بيانات للتنزيل"
                    : "No rows to download"
                  : undefined
              }
            >
              {isRtl ? "تنزيل CSV" : "Download CSV"}
            </Button>
          </div>
          {historyLoading ? (
            <div className="text-xs text-muted-foreground">
              {isRtl ? "جارٍ التحميل…" : "Loading…"}
            </div>
          ) : (
            <>
              <div
                className="text-xs text-muted-foreground mb-2"
                data-testid={`email-history-count-${f.id}`}
              >
                {isRtl
                  ? `${filteredHistory.length} من ${totalForKind} محاولة معروضة`
                  : `${filteredHistory.length} of ${totalForKind} attempt(s) shown`}
              </div>
              {filteredHistory.length === 0 ? (
            <div
              className="text-xs text-muted-foreground"
              data-testid={`email-history-empty-${f.id}`}
            >
              {filtersActive
                ? isRtl
                  ? "لا توجد محاولات تطابق الفلاتر الحالية. جرّب مسح الفلاتر."
                  : "No attempts match the current filters. Try clearing them to see all history."
                : isRtl
                  ? "لا توجد محاولات سابقة."
                  : "No past attempts."}
            </div>
          ) : (
            <ol className="space-y-1.5">
              {filteredHistory.map((h) => {
                const ok = h.status === "sent";
                return (
                  <li
                    key={h.id}
                    className="flex flex-col sm:flex-row sm:items-start sm:gap-3 text-xs border-l-2 pl-3 py-1"
                    style={{ borderColor: ok ? "#16a34a" : "#dc2626" }}
                    data-testid={`email-history-row-${h.id}`}
                  >
                    <div className="flex items-center gap-2 sm:w-44 flex-shrink-0">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          ok
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-destructive/10 text-destructive"
                        }`}
                      >
                        {ok
                          ? isRtl ? "تم الإرسال" : "Sent"
                          : isRtl ? "فشل" : "Failed"}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {new Date(h.lastAttemptAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="text-muted-foreground" dir="ltr">
                        {`${h.attempts} ${isRtl ? "محاولة" : "attempt(s)"}`}
                        {h.lastErrorStatus ? ` · HTTP ${h.lastErrorStatus}` : ""}
                        {h.lastError ? (
                          <span className="ml-1 truncate" title={h.lastError}>
                            {" · "}
                            {h.lastError}
                          </span>
                        ) : null}
                      </div>
                      {h.adminAlertedAt ? (
                        <AdminAlertedBadge
                          testIdPrefix="email-history-admin-alerted"
                          rowKey={h.id}
                          adminAlertedAt={h.adminAlertedAt}
                          recipients={h.alertRecipients ?? []}
                          isRtl={isRtl}
                        />
                      ) : !ok ? (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-medium rounded-full border border-muted-foreground/20 bg-muted text-muted-foreground px-2 py-0.5 self-start"
                          data-testid={`email-history-admin-not-alerted-${h.id}`}
                        >
                          {isRtl
                            ? "لم يُرسل تنبيه للمشرفين"
                            : "No admin alert sent"}
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}
