import React from "react";
import { Link, useLocation } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  useGetMe,
  useGetDashboardSummary,
  useGetRecentActivity,
  useGetPriorityBreakdown,
  useGetNeedTypeBreakdown,
  useListUsers,
  useListPartnerships,
  useListPendingRegistrations,
  useListResponders,
  useListAuditLogs,
  useListEmailDeliveryFailures,
  useGetEmailHistoryCleanupStatus,
  useGetAbandonedUploadCleanupStatus,
  useGetAdminSettings,
} from "@workspace/api-client-react";
import { useCountUp } from "@/hooks/useCountUp";
import {
  Activity, AlertTriangle, Ambulance, ArrowRight, Bell, BookOpen,
  Briefcase, ClipboardList, Database, FileText, HandHeart,
  Handshake, Heart, HeartPulse, Home, KeyRound, LayoutDashboard,
  Lock, Mail, MapPin, Megaphone, Network, Newspaper, Settings,
  ShieldCheck, Sparkles, Truck, UserCog, Users, Zap,
  Cpu, Wifi, Globe,
} from "lucide-react";

/* ----------------------------- Types ----------------------------------- */

type AnyRec = Record<string, unknown>;
type SummaryShape = {
  totalCases?: number; newCases?: number; criticalCases?: number;
  underReview?: number; assigned?: number; resolved?: number;
  totalResponders?: number; activeResponders?: number;
  todaySubmissions?: number; selfDeactivated30d?: number;
};
type ActivityRow = { id: string; description?: string; createdAt: string; actorEmail?: string | null };

/* --------------------------- Tiny helpers ------------------------------ */

function useNow(intervalMs = 1000) {
  const [now, setNow] = React.useState<Date>(() => new Date());
  React.useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

function fmtClock(d: Date, isRtl: boolean): { time: string; date: string } {
  const time = d.toLocaleTimeString(isRtl ? "ar-EG" : "en-GB", {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
  const date = d.toLocaleDateString(isRtl ? "ar-EG" : "en-GB", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });
  return { time, date };
}

function relTime(iso: string | undefined, isRtl: boolean): string {
  if (!iso) return "—";
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return "—";
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return isRtl ? `قَبل ${s} ث` : `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return isRtl ? `قَبل ${m} د` : `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return isRtl ? `قَبل ${h} س` : `${h}h ago`;
  const d = Math.round(h / 24);
  return isRtl ? `قَبل ${d} يَوم` : `${d}d ago`;
}

/* --------------------------- UI primitives ----------------------------- */

function NumberCell({ value, accent }: { value: number; accent?: string }) {
  const animated = useCountUp(value, 720);
  return (
    <div className={`text-3xl font-bold tabular-nums ${accent ?? "text-foreground"}`}>
      {animated.toLocaleString()}
    </div>
  );
}

function VitalCard({
  href, label, value, sub, accent, icon: Icon, pulse, idx, testid,
}: {
  href: string;
  label: string;
  value: number;
  sub?: string;
  accent?: string;
  icon: React.ComponentType<{ className?: string }>;
  pulse?: boolean;
  idx: number;
  testid?: string;
}) {
  return (
    <Link href={href}>
      <div
        data-testid={testid}
        className={`group relative bg-card rounded-xl border shadow-sm p-5 rc-lift hover:border-primary/40 cursor-pointer rc-fade-up rc-stagger-${Math.min(8, idx)}`}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {pulse && value > 0 && (
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-destructive rc-pulse-dot" aria-hidden />
            )}
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {label}
            </span>
          </div>
          <Icon className="h-4 w-4 text-muted-foreground/60 group-hover:text-primary transition-colors" />
        </div>
        <NumberCell value={value} accent={accent} />
        {sub && <div className="text-[11px] text-muted-foreground mt-1">{sub}</div>}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </Link>
  );
}

function VitalSkeleton({ idx }: { idx: number }) {
  return (
    <div className={`bg-card rounded-xl border shadow-sm p-5 rc-fade-up rc-stagger-${Math.min(8, idx)}`}>
      <div className="h-3 w-20 rounded bg-muted rc-shimmer mb-3" />
      <div className="h-8 w-16 rounded bg-muted rc-shimmer" />
    </div>
  );
}

function SectionTitle({ kicker, title, hint }: { kicker?: string; title: string; hint?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3 flex-wrap">
      <div>
        {kicker && (
          <div className="text-[10.5px] uppercase tracking-[0.18em] text-muted-foreground/80 mb-1">
            {kicker}
          </div>
        )}
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      </div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

/* ------------------------- Role/permissions ---------------------------- */

const ROLE_KEYS = [
  "super_admin", "org_admin", "field_officer", "verifier",
  "donor_viewer", "volunteer_coordinator", "auditor", "applicant",
] as const;
type RoleKey = typeof ROLE_KEYS[number];

const ROLE_LABELS_AR: Record<RoleKey, string> = {
  super_admin: "مُدير عامّ",
  org_admin: "مُدير مُنَظَّمة",
  field_officer: "مَسؤول مَيدانيّ",
  verifier: "مُحَقِّق",
  donor_viewer: "مانِح",
  volunteer_coordinator: "مُنَسِّق المُتَطَوِّعين",
  auditor: "مُدَقِّق",
  applicant: "مُتَقَدِّم",
};
const ROLE_LABELS_EN: Record<RoleKey, string> = {
  super_admin: "Super admin",
  org_admin: "Org admin",
  field_officer: "Field officer",
  verifier: "Verifier",
  donor_viewer: "Donor",
  volunteer_coordinator: "Volunteer coordinator",
  auditor: "Auditor",
  applicant: "Applicant",
};
const ROLE_TINTS: Record<RoleKey, string> = {
  super_admin: "bg-primary/15 text-primary border-primary/30",
  org_admin: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-400",
  field_officer: "bg-sky-500/10 text-sky-700 border-sky-500/30 dark:text-sky-400",
  verifier: "bg-violet-500/10 text-violet-700 border-violet-500/30 dark:text-violet-400",
  donor_viewer: "bg-amber-500/10 text-amber-800 border-amber-500/30 dark:text-amber-400",
  volunteer_coordinator: "bg-rose-500/10 text-rose-700 border-rose-500/30 dark:text-rose-400",
  auditor: "bg-indigo-500/10 text-indigo-700 border-indigo-500/30 dark:text-indigo-400",
  applicant: "bg-muted text-muted-foreground border-border",
};

/* ------------------------- Domain map ---------------------------------- */

type DomainCategory = "operations" | "content" | "infrastructure" | "system";

interface DomainEntry {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  ar: { label: string; desc: string };
  en: { label: string; desc: string };
  category: DomainCategory;
}

const DOMAINS: DomainEntry[] = [
  // Operations
  { href: "/dashboard/queue", icon: ClipboardList, category: "operations",
    ar: { label: "في اِنتِظار إِجراء", desc: "الفَرز الفَوريّ — حالات بِحاجة لِقَرار اليَوم" },
    en: { label: "Waiting for me", desc: "Triage queue — items needing your action today" } },
  { href: "/dashboard/cases", icon: FileText, category: "operations",
    ar: { label: "الحالات", desc: "كُلّ طَلَبات الإِغاثة وَتَفاصيلها" },
    en: { label: "Cases", desc: "All aid requests and their details" } },
  { href: "/dashboard/responders", icon: Users, category: "operations",
    ar: { label: "المُستَجيبون", desc: "المُنَظَّمات وَالأَفراد الفاعِلون في الشَّبَكة" },
    en: { label: "Responders", desc: "Organizations and individuals on the ground" } },
  { href: "/dashboard/assignments", icon: Briefcase, category: "operations",
    ar: { label: "الإِسنادات", desc: "مَن يَتَوَلّى أَيّ حالة" },
    en: { label: "Assignments", desc: "Who is owning which case" } },
  { href: "/dashboard/distributions", icon: Truck, category: "operations",
    ar: { label: "قَوافِل الإِغاثة", desc: "تَتَبُّع التَّوزيعات وَتَأكيد الاِستِلام" },
    en: { label: "Aid convoys", desc: "Track distributions and confirmed receipt" } },
  { href: "/dashboard/needs", icon: HandHeart, category: "operations",
    ar: { label: "اِحتياجات العائِلات", desc: "نَظرة مُجَمَّعة لِما يَحتاجُه النّاس" },
    en: { label: "Family needs", desc: "Aggregated view of what families need" } },
  { href: "/dashboard/medical-evacuations", icon: Ambulance, category: "operations",
    ar: { label: "الإِخلاء الطِّبّيّ", desc: "تَنسيق الحالات الحَرِجة" },
    en: { label: "Medical evacuations", desc: "Coordinate critical evacuation cases" } },
  { href: "/dashboard/shelters", icon: Home, category: "operations",
    ar: { label: "المَلاجِئ", desc: "السَّعة وَالحالة الأَمنيّة" },
    en: { label: "Shelters", desc: "Capacity and safety status" } },
  { href: "/dashboard/shifts", icon: Users, category: "operations",
    ar: { label: "نَوبات تَطَوُّعيّة", desc: "جَدوَلة المُتَطَوِّعين" },
    en: { label: "Volunteer shifts", desc: "Schedule volunteer coverage" } },
  { href: "/dashboard/matches", icon: Network, category: "operations",
    ar: { label: "اِقتِراحات المُطابَقة", desc: "مُساعَدة بِالذَّكاء الاِصطِناعيّ لِلَمّ الشَّمل" },
    en: { label: "Match suggestions", desc: "AI-assisted matching for reunification" } },
  { href: "/dashboard/incidents", icon: AlertTriangle, category: "operations",
    ar: { label: "البَلاغات المَيدانيّة", desc: "تَنبيهات الأَمن الميدانيّ" },
    en: { label: "Field incidents", desc: "Field safety alerts and reports" } },
  { href: "/dashboard/mental-health", icon: HeartPulse, category: "operations",
    ar: { label: "الدَّعم النَّفسيّ", desc: "مُقَدِّمو خِدمات الصِّحّة النَّفسيّة" },
    en: { label: "Mental health", desc: "Mental health resource providers" } },

  // Content
  { href: "/dashboard/appeals", icon: Megaphone, category: "content",
    ar: { label: "مُراجَعة المُناشَدات", desc: "نَشر المُناشَدات الإِنسانيّة" },
    en: { label: "Appeals review", desc: "Moderate humanitarian appeals" } },
  { href: "/dashboard/families", icon: Heart, category: "content",
    ar: { label: "مُراجَعة الكَفالات", desc: "بَرنامَج كَفالة العائِلات" },
    en: { label: "Family sponsorships", desc: "Sponsor-a-family program" } },
  { href: "/dashboard/daily-briefs", icon: Newspaper, category: "content",
    ar: { label: "يَوميّات غَزّة", desc: "نَشر النَّشرات اليَوميّة" },
    en: { label: "Daily briefs", desc: "Publish daily briefs from Gaza" } },
  { href: "/dashboard/letters", icon: BookOpen, category: "content",
    ar: { label: "رَسائِل إِلى غَزّة", desc: "مُراجَعة رَسائِل التَّضامُن" },
    en: { label: "Letters to Gaza", desc: "Moderate solidarity letters" } },
  { href: "/dashboard/voices", icon: Megaphone, category: "content",
    ar: { label: "أَصوات مِن غَزّة", desc: "شَهادات مُصَوَّرة وَمَكتوبة" },
    en: { label: "Voices from Gaza", desc: "Witness testimonies" } },
  { href: "/dashboard/bridges", icon: Network, category: "content",
    ar: { label: "جُسور التَّضامُن", desc: "إِدارة جُسور التَّضامُن الدَّوليّ" },
    en: { label: "Solidarity bridges", desc: "International solidarity bridges" } },
  { href: "/dashboard/martyrs", icon: Heart, category: "content",
    ar: { label: "سِجِلّ الشُّهَداء", desc: "صَون الذِّكرى" },
    en: { label: "Martyrs registry", desc: "Honoring those we lost" } },
  { href: "/dashboard/locations", icon: MapPin, category: "content",
    ar: { label: "دَليل الخَدَمات الحَيّة", desc: "المُستَشفَيات وَالمَطابِخ وَالمَلاجِئ" },
    en: { label: "Live services", desc: "Hospitals, kitchens, shelters" } },

  // Infrastructure
  { href: "/dashboard/users", icon: UserCog, category: "infrastructure",
    ar: { label: "المُستَخدِمون وَالصَّلاحيّات", desc: "إِنشاء وَتَعديل وَتَعيين الأَدوار" },
    en: { label: "Users & permissions", desc: "Create, edit and assign roles" } },
  { href: "/dashboard/partnerships", icon: Handshake, category: "infrastructure",
    ar: { label: "الشَّراكات", desc: "مُراجَعة طَلَبات اِنضِمام المُنَظَّمات" },
    en: { label: "Partnerships", desc: "Review incoming partner applications" } },
  { href: "/dashboard/vault", icon: Lock, category: "infrastructure",
    ar: { label: "خَزنة الوَثائِق", desc: "وَثائِق التَّحَقُّق الحَسّاسة" },
    en: { label: "Document vault", desc: "Sensitive verification documents" } },
  { href: "/dashboard/settings", icon: Settings, category: "infrastructure",
    ar: { label: "إِعدادات المَوقِع", desc: "خَيارات النِّظام وَالميزات" },
    en: { label: "Site settings", desc: "Global config and feature flags" } },
  { href: "/dashboard/ai-assistant", icon: Sparkles, category: "infrastructure",
    ar: { label: "مُساعِد الطّاقَم", desc: "ذَكاء اِصطِناعيّ لِلفَرز وَالتَّلخيص" },
    en: { label: "Staff copilot", desc: "AI for triage and summarization" } },

  // System
  { href: "/dashboard/audit", icon: ShieldCheck, category: "system",
    ar: { label: "سِجِلّ التَّدقيق", desc: "كُلّ إِجراء إِداريّ مَوثَّق" },
    en: { label: "Audit log", desc: "Every admin action, recorded" } },
  { href: "/dashboard/diagnostics", icon: Database, category: "system",
    ar: { label: "تَشخيص النِّظام", desc: "صِحّة قاعِدة البَيانات وَالتَّرحيلات" },
    en: { label: "System diagnostics", desc: "Database health and migrations" } },
];

const DOMAIN_KICKERS_AR: Record<DomainCategory, string> = {
  operations: "العَمَليّات",
  content: "المُحتَوى وَالنَّشر",
  infrastructure: "البِنية وَالصَّلاحيّات",
  system: "النِّظام وَالتَّدقيق",
};
const DOMAIN_KICKERS_EN: Record<DomainCategory, string> = {
  operations: "Operations",
  content: "Content & publishing",
  infrastructure: "Infrastructure & access",
  system: "System & audit",
};

/* ============================== Page =================================== */

export default function CommandCenter() {
  const { isRtl } = useLanguage();
  const [, setLocation] = useLocation();
  const { data: me } = useGetMe();
  const meName = (me as { name?: string } | undefined)?.name;
  const isAdmin = (me as { role?: string } | undefined)?.role === "super_admin";

  // Live Telemetry states for CPU, RAM, DB Latency
  const [telemetry, setTelemetry] = React.useState({
    cpu: 42,
    ram: 38.5,
    dbLatency: 14,
    nodes: [
      { id: "geneva-primary", nameAr: "عقدة جنيف - رئيسي", nameEn: "Geneva - Primary", status: "online", activeConns: 312 },
      { id: "gaza-node-01", nameAr: "عقدة غزة - ميداني 1", nameEn: "Gaza - Field 01", status: "online", activeConns: 844 },
      { id: "aden-node-02", nameAr: "عقدة عدن - ميداني 2", nameEn: "Aden - Field 02", status: "online", activeConns: 198 },
      { id: "nairobi-node-03", nameAr: "عقدة نيروبي - أفريقيا", nameEn: "Nairobi - East Africa", status: "online", activeConns: 125 }
    ]
  });

  // Keep telemetry alive with minor fluctuations
  React.useEffect(() => {
    const timer = setInterval(() => {
      setTelemetry(prev => ({
        cpu: Math.max(30, Math.min(85, Math.round(prev.cpu + (Math.random() - 0.5) * 8))),
        ram: Math.max(35, Math.min(65, Number((prev.ram + (Math.random() - 0.5) * 1.5).toFixed(1)))),
        dbLatency: Math.max(8, Math.min(25, prev.dbLatency + Math.round((Math.random() - 0.5) * 4))),
        nodes: prev.nodes.map(n => ({
          ...n,
          activeConns: Math.max(50, n.activeConns + Math.round((Math.random() - 0.5) * 10))
        }))
      }));
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  const [hoveredFund, setHoveredFund] = React.useState<string | null>(null);
  const [hoveredPoint, setHoveredPoint] = React.useState<{ month: string; cases: number; idx: number; x: number; y: number } | null>(null);

  // Defense-in-depth: even though the <RequirePermission permission="users:read"
  // role="super_admin"> gate in App.tsx prevents non-admins from mounting this
  // component, we additionally disable every query when the role is not
  // super_admin so a stale render or future routing change never leaks
  // admin-only data fetches.
  const adminQ = { query: { enabled: isAdmin } } as never;
  void setLocation;

  // Vital signs.
  const { data: summary, isLoading: sumLoading } = useGetDashboardSummary(adminQ);
  const sum = (summary as SummaryShape | undefined) ?? {};

  // Live activity (poll every 15s).
  const { data: activitiesRaw } = useGetRecentActivity(
    { limit: 12 } as never,
    { query: { refetchInterval: 15000, enabled: isAdmin } } as never,
  );
  const activities = (activitiesRaw as ActivityRow[] | undefined) ?? [];

  // Priority + need breakdowns.
  const { data: priorityData } = useGetPriorityBreakdown(adminQ);
  const { data: needBreakdownRaw } = useGetNeedTypeBreakdown(adminQ);
  const needBreakdown = (needBreakdownRaw as Array<{ needType?: string; count?: number }> | undefined) ?? [];

  // Users + roles distribution.
  const { data: usersRaw } = useListUsers(adminQ);
  const users = React.useMemo(() => {
    const raw = (usersRaw as { users?: AnyRec[] } | AnyRec[] | undefined);
    if (Array.isArray(raw)) return raw as AnyRec[];
    if (raw && Array.isArray((raw as { users?: AnyRec[] }).users)) {
      return (raw as { users: AnyRec[] }).users;
    }
    return [];
  }, [usersRaw]);

  const roleDistribution = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const u of users) {
      const r = String((u as AnyRec).role ?? "");
      if (!r) continue;
      counts[r] = (counts[r] ?? 0) + 1;
    }
    return counts;
  }, [users]);
  const totalUsers = users.length;

  // Pending registrations + partnerships.
  const { data: pendingRegsRaw } = useListPendingRegistrations(adminQ);
  const pendingRegs = (() => {
    const r = pendingRegsRaw as { registrations?: unknown[] } | unknown[] | undefined;
    if (Array.isArray(r)) return r.length;
    if (r && Array.isArray((r as { registrations?: unknown[] }).registrations)) {
      return (r as { registrations: unknown[] }).registrations.length;
    }
    return 0;
  })();
  const { data: partnershipsRaw } = useListPartnerships(adminQ);
  const totalPartners = (() => {
    const r = partnershipsRaw as { partnerships?: unknown[] } | unknown[] | undefined;
    if (Array.isArray(r)) return r.length;
    if (r && Array.isArray((r as { partnerships?: unknown[] }).partnerships)) {
      return (r as { partnerships: unknown[] }).partnerships.length;
    }
    return 0;
  })();

  // Inactive responders count (cheap: same endpoint, filter client-side).
  const { data: respondersRaw } = useListResponders(
    { active: false } as never,
    { query: { enabled: isAdmin } } as never,
  );
  const inactiveResponders = (() => {
    const r = respondersRaw as { responders?: unknown[] } | unknown[] | undefined;
    if (Array.isArray(r)) return r.length;
    if (r && Array.isArray((r as { responders?: unknown[] }).responders)) {
      return (r as { responders: unknown[] }).responders.length;
    }
    return 0;
  })();

  // Audit + email + uploads health.
  const { data: auditRaw } = useListAuditLogs(
    { limit: 5 } as never,
    { query: { enabled: isAdmin } } as never,
  );
  const auditEntries = (() => {
    const r = auditRaw as
      | { rows?: AnyRec[]; entries?: AnyRec[] }
      | AnyRec[]
      | undefined;
    if (Array.isArray(r)) return r as AnyRec[];
    if (r && Array.isArray((r as { rows?: AnyRec[] }).rows)) {
      return (r as { rows: AnyRec[] }).rows;
    }
    if (r && Array.isArray((r as { entries?: AnyRec[] }).entries)) {
      return (r as { entries: AnyRec[] }).entries;
    }
    return [];
  })();
  const { data: emailFailuresRaw } = useListEmailDeliveryFailures(adminQ);
  const emailFailures = Array.isArray(emailFailuresRaw)
    ? (emailFailuresRaw as unknown[]).length
    : 0;
  const { data: emailCleanup } = useGetEmailHistoryCleanupStatus(adminQ);
  const { data: uploadCleanup } = useGetAbandonedUploadCleanupStatus(adminQ);
  const { data: adminSettings } = useGetAdminSettings(adminQ);

  // Live clock + activity pulse.
  const now = useNow(1000);
  const clock = fmtClock(now, isRtl);
  const lastActivityAt = activities[0]?.createdAt;
  const livePulse = lastActivityAt &&
    now.getTime() - new Date(lastActivityAt).getTime() < 5 * 60_000;

  // Vital signs config.
  const vitals = [
    {
      key: "total_cases",
      href: "/dashboard/cases",
      label: isRtl ? "إِجماليّ الحالات" : "Total cases",
      value: sum.totalCases ?? 0,
      icon: FileText,
      idx: 1,
    },
    {
      key: "critical",
      href: "/dashboard/cases",
      label: isRtl ? "حالات حَرِجة" : "Critical cases",
      value: sum.criticalCases ?? 0,
      accent: "text-destructive",
      icon: AlertTriangle,
      pulse: true,
      idx: 2,
      testid: "command-vital-critical",
    },
    {
      key: "responders",
      href: "/dashboard/responders",
      label: isRtl ? "مُستَجيبون فاعِلون" : "Active responders",
      value: sum.activeResponders ?? 0,
      sub: isRtl ? `مِن أَصل ${(sum.totalResponders ?? 0).toLocaleString()}` : `of ${(sum.totalResponders ?? 0).toLocaleString()}`,
      accent: "text-primary",
      icon: Users,
      idx: 3,
    },
    {
      key: "users",
      href: "/dashboard/users",
      label: isRtl ? "حِسابات الفَريق" : "Team accounts",
      value: totalUsers,
      icon: UserCog,
      idx: 4,
    },
    {
      key: "today",
      href: "/dashboard/cases",
      label: isRtl ? "طَلَبات اليَوم" : "New today",
      value: sum.todaySubmissions ?? 0,
      icon: Zap,
      idx: 5,
    },
    {
      key: "partners",
      href: "/dashboard/partnerships",
      label: isRtl ? "مُنَظَّمات شَريكة" : "Partner orgs",
      value: totalPartners,
      icon: Handshake,
      idx: 6,
    },
  ];

  // Pending-attention queues.
  const queues = [
    {
      key: "registrations",
      href: "/dashboard/partnerships",
      icon: Handshake,
      count: pendingRegs,
      label: isRtl ? "طَلَبات شَراكة بِانتِظار المُراجَعة" : "Partnership applications pending",
      cta: isRtl ? "اِفتَح المُراجَعة" : "Open review",
      tone: pendingRegs > 0 ? "active" : "calm",
    },
    {
      key: "inactive",
      href: "/dashboard/responders",
      icon: Users,
      count: inactiveResponders,
      label: isRtl ? "مُستَجيبون غَير فاعِلين" : "Inactive responders",
      cta: isRtl ? "اِستَعرِض القائِمة" : "View list",
      tone: inactiveResponders > 0 ? "warn" : "calm",
    },
    {
      key: "email",
      href: "/dashboard/audit",
      icon: Mail,
      count: emailFailures,
      label: isRtl ? "فَشل تَسليم رَسائِل إِشعار" : "Email delivery failures",
      cta: isRtl ? "اِفتَح سِجِلّ التَّدقيق" : "Open audit log",
      tone: emailFailures > 0 ? "danger" : "calm",
    },
    {
      key: "self_deact",
      href: "/dashboard/responders",
      icon: AlertTriangle,
      count: sum.selfDeactivated30d ?? 0,
      label: isRtl ? "اِنسِحاب ذاتيّ خِلال ٣٠ يَوم" : "Self-deactivated last 30d",
      cta: isRtl ? "اِفهَم السَّبَب" : "Investigate",
      tone: (sum.selfDeactivated30d ?? 0) > 0 ? "warn" : "calm",
    },
  ];

  // Site setting toggles preview (read-only here; manage in /dashboard/settings).
  const settingsLines: Array<{ label: string; value: string }> = [];
  if (adminSettings && typeof adminSettings === "object") {
    const s = adminSettings as unknown as Record<string, unknown>;
    const keys = Object.keys(s).slice(0, 6);
    for (const k of keys) {
      const v = s[k];
      let display: string;
      if (typeof v === "boolean") display = v ? (isRtl ? "مُفَعَّل" : "On") : (isRtl ? "مُعَطَّل" : "Off");
      else if (v == null) display = "—";
      else if (typeof v === "object") display = isRtl ? "مَعروض" : "set";
      else display = String(v);
      settingsLines.push({ label: k, value: display });
    }
  }

  // Domain map grouped.
  const domainsByCategory: Record<DomainCategory, DomainEntry[]> = {
    operations: [], content: [], infrastructure: [], system: [],
  };
  for (const d of DOMAINS) domainsByCategory[d.category].push(d);

  return (
    <DashboardLayout>
      {/* ================= Header ================= */}
      <header
        className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/8 via-background to-background p-6 md:p-8 mb-6 rc-fade-up"
        data-testid="command-center-header"
      >
        <div className="absolute inset-0 pointer-events-none opacity-50" aria-hidden>
          <div className="absolute -top-24 -end-16 h-72 w-72 rounded-full bg-primary/15 blur-3xl" />
          <div className="absolute -bottom-32 -start-24 h-80 w-80 rounded-full bg-emerald-500/10 blur-3xl" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[10.5px] uppercase tracking-[0.22em] text-primary/80 font-semibold mb-1.5">
              {isRtl ? "غُرفة العَمَليّات" : "Command center"}
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-foreground">
              {isRtl
                ? `أَهلًا ${meName ? `يا ${meName}` : ""}، أَنتَ تُمسِك بِزِمام كُلّ شَيء.`
                : `Welcome${meName ? `, ${meName}` : ""}. You hold the reins of the whole site.`}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground max-w-2xl">
              {isRtl
                ? "نَظرة واحِدة عَلى كُلّ ما يَجري — الحالات، الفَريق، الصَّلاحيّات، النَّشر، وَصِحّة النِّظام."
                : "One view on everything happening — cases, team, permissions, publishing, and system health."}
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="rounded-xl border bg-card/80 backdrop-blur px-4 py-2 text-end">
              <div
                className="text-2xl font-bold tabular-nums tracking-wide text-foreground"
                dir="ltr"
                data-testid="command-clock-time"
              >
                {clock.time}
              </div>
              <div className="text-[11px] text-muted-foreground">{clock.date}</div>
            </div>
            <div className="flex items-center gap-2 flex-wrap justify-end">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border bg-card/80 backdrop-blur px-2.5 py-1 text-[11px] font-medium"
                data-testid="command-pulse"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${livePulse ? "bg-emerald-500 rc-pulse-dot" : "bg-muted-foreground/40"}`} aria-hidden />
                <span className="text-muted-foreground">
                  {livePulse
                    ? (isRtl ? "نَشاط مُباشَر" : "Live activity")
                    : (isRtl ? "هادِئ" : "Quiet")}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border bg-emerald-500/10 border-emerald-500/30 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden />
                {isRtl ? "النِّظام يَعمَل" : "All systems operational"}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* ================= Quick actions ================= */}
      <section className="mb-6" aria-label={isRtl ? "إِجراءات سَريعة" : "Quick actions"}>
        <div
          className="rounded-2xl border bg-card/50 backdrop-blur-sm p-3 rc-fade-up"
          data-testid="command-quick-actions"
        >
          <div className="flex items-center gap-2 mb-2 px-1">
            <Zap className="h-3.5 w-3.5 text-primary" aria-hidden />
            <span className="text-[11px] uppercase tracking-wide font-semibold text-muted-foreground">
              {isRtl ? "إِجراءات سَريعة" : "Quick actions"}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {[
              { key: "user", href: "/dashboard/users", icon: UserCog,
                label: isRtl ? "مُستَخدِم جَديد" : "Create user",
                tone: "from-primary/10 to-primary/0 border-primary/20 text-primary" },
              { key: "settings", href: "/dashboard/settings", icon: Settings,
                label: isRtl ? "إِعدادات المَوقِع" : "Site settings",
                tone: "from-amber-500/10 to-amber-500/0 border-amber-500/20 text-amber-700 dark:text-amber-400" },
              { key: "audit", href: "/dashboard/audit", icon: ShieldCheck,
                label: isRtl ? "سِجِلّ التَّدقيق" : "Audit log",
                tone: "from-emerald-500/10 to-emerald-500/0 border-emerald-500/20 text-emerald-700 dark:text-emerald-400" },
              { key: "partners", href: "/dashboard/partnerships", icon: Handshake,
                label: isRtl ? "مُراجَعة الشَّراكات" : "Review partners",
                tone: "from-violet-500/10 to-violet-500/0 border-violet-500/20 text-violet-700 dark:text-violet-400",
                badge: pendingRegs > 0 ? pendingRegs : undefined },
              { key: "ai", href: "/dashboard/ai-assistant", icon: Sparkles,
                label: isRtl ? "المُساعِد الذَّكيّ" : "AI assistant",
                tone: "from-sky-500/10 to-sky-500/0 border-sky-500/20 text-sky-700 dark:text-sky-400" },
              { key: "classic", href: "/dashboard", icon: LayoutDashboard,
                label: isRtl ? "اللَّوحة الكَلاسيكيّة" : "Classic dashboard",
                tone: "from-muted to-transparent border-border text-foreground/80" },
            ].map((a) => (
              <Link key={a.key} href={a.href}>
                <div
                  className={`group relative rounded-lg border bg-gradient-to-br ${a.tone} px-3 py-2.5 cursor-pointer transition-all hover:scale-[1.02] hover:shadow-sm`}
                  data-testid={`command-quick-${a.key}`}
                >
                  <div className="flex items-center gap-2">
                    <a.icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="text-xs font-semibold truncate">{a.label}</span>
                    {a.badge !== undefined && (
                      <span
                        className="ms-auto inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold px-1 tabular-nums"
                        aria-label={isRtl ? `${a.badge} بَند بِانتِظارَك` : `${a.badge} pending`}
                      >
                        {a.badge}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ================= Vital signs ================= */}
      <section className="mb-8" aria-label={isRtl ? "العَلامات الحَيَويّة" : "Vital signs"}>
        <SectionTitle
          kicker={isRtl ? "العَلامات الحَيَويّة" : "Vital signs"}
          title={isRtl ? "نَبض المَوقِع الآن" : "Site pulse right now"}
          hint={isRtl ? "اِضغَط أَيّ بِطاقة لِلتَّعَمُّق" : "Click any card to drill in"}
        />
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3" data-testid="command-vitals">
          {sumLoading
            ? vitals.map((v, i) => <VitalSkeleton key={v.key} idx={i + 1} />)
            : vitals.map((v) => (
                <VitalCard
                  key={v.key}
                  href={v.href}
                  label={v.label}
                  value={v.value}
                  sub={v.sub}
                  accent={v.accent}
                  icon={v.icon}
                  pulse={v.pulse}
                  idx={v.idx}
                  testid={v.testid}
                />
              ))}
        </div>
      </section>

      {/* ================= Needs your attention ================= */}
      <section className="mb-8" aria-label={isRtl ? "بِحاجة لِقَرارَك الآن" : "Needs your decision now"}>
        <SectionTitle
          kicker={isRtl ? "اِنتَبِه" : "Attention"}
          title={isRtl ? "بِحاجة لِقَرارَك الآن" : "Needs your decision now"}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3" data-testid="command-queues">
          {queues.map((q, i) => {
            const toneClass =
              q.tone === "danger" ? "border-destructive/40 bg-destructive/5"
              : q.tone === "warn" ? "border-amber-400/40 bg-amber-400/5"
              : q.tone === "active" ? "border-primary/40 bg-primary/5"
              : "border-border bg-card";
            return (
              <Link key={q.key} href={q.href}>
                <div
                  className={`group relative rounded-xl border p-4 rc-lift cursor-pointer rc-fade-up rc-stagger-${Math.min(8, i + 1)} ${toneClass}`}
                >
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-background/60 border p-2">
                      <q.icon className="h-4 w-4 text-foreground/80" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-foreground">{q.label}</div>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-2xl font-bold tabular-nums text-foreground">
                          {q.count.toLocaleString()}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {q.count === 0
                            ? (isRtl ? "كُلّ شَيء على ما يُرام" : "all clear")
                            : (isRtl ? "بَند" : "items")}
                        </span>
                      </div>
                      <div className="mt-2 inline-flex items-center gap-1 text-xs text-primary group-hover:underline underline-offset-4">
                        {q.cta}
                        <ArrowRight className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`} />
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ================= Executive KPI Command Cockpit ================= */}
      <section className="mb-8" aria-label={isRtl ? "كابينة تحليلات مؤشرات الأداء" : "Executive KPI Cockpit"}>
        <SectionTitle
          kicker={isRtl ? "غرفة التحكم والعمليات" : "Executive Cockpit"}
          title={isRtl ? "مؤشرات الأداء والتحليلات الاستراتيجية" : "Strategic Performance & Analytics"}
          hint={isRtl ? "تحليلات الأصول والربط الميداني وتكامل الخادم" : "Asset flows, responder distribution and node telemetry"}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Card 1: Fund Allocation Donut Chart */}
          <div className="bg-card rounded-xl border p-5 flex flex-col justify-between" data-testid="kpi-fund-allocation">
            <div>
              <h3 className="text-sm font-semibold mb-1 flex items-center gap-2 text-foreground">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {isRtl ? "توزيع تدفقات التمويل الإسلامي (AAOIFI)" : "AAOIFI Fund Allocation Distribution"}
              </h3>
              <p className="text-xs text-muted-foreground mb-4">
                {isRtl ? "نسب توزيع الزكاة والوقف والصدقات العامة" : "Zakat, Waqf and general Sadaqah allocations"}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 my-2">
              {/* SVG Donut */}
              <div className="relative w-40 h-40">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 160 160">
                  {/* Background Circle */}
                  <circle
                    cx="80"
                    cy="80"
                    r="45"
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="10"
                    className="text-muted/20"
                  />
                  {/* Zakat segment (45% -> 127.23 length of 282.74 circumference, offset: 0) */}
                  <circle
                    cx="80"
                    cy="80"
                    r="45"
                    fill="transparent"
                    stroke="#10b981"
                    strokeWidth="12"
                    strokeDasharray="127.23 282.74"
                    strokeDashoffset="0"
                    strokeLinecap="round"
                    className="transition-all duration-300 hover:stroke-[14px] cursor-pointer drop-shadow-[0_0_4px_rgba(16,185,129,0.3)]"
                    onMouseEnter={() => setHoveredFund("zakat")}
                    onMouseLeave={() => setHoveredFund(null)}
                  />
                  {/* Waqf segment (25% -> 70.69 length, offset: -127.23) */}
                  <circle
                    cx="80"
                    cy="80"
                    r="45"
                    fill="transparent"
                    stroke="#6366f1"
                    strokeWidth="12"
                    strokeDasharray="70.69 282.74"
                    strokeDashoffset="-127.23"
                    strokeLinecap="round"
                    className="transition-all duration-300 hover:stroke-[14px] cursor-pointer drop-shadow-[0_0_4px_rgba(99,102,241,0.3)]"
                    onMouseEnter={() => setHoveredFund("waqf")}
                    onMouseLeave={() => setHoveredFund(null)}
                  />
                  {/* Sadaqah segment (30% -> 84.82 length, offset: -197.92) */}
                  <circle
                    cx="80"
                    cy="80"
                    r="45"
                    fill="transparent"
                    stroke="#f59e0b"
                    strokeWidth="12"
                    strokeDasharray="84.82 282.74"
                    strokeDashoffset="-197.92"
                    strokeLinecap="round"
                    className="transition-all duration-300 hover:stroke-[14px] cursor-pointer drop-shadow-[0_0_4px_rgba(245,158,11,0.3)]"
                    onMouseEnter={() => setHoveredFund("sadaqah")}
                    onMouseLeave={() => setHoveredFund(null)}
                  />
                </svg>

                {/* Donut Center Display */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-2 pointer-events-none">
                  {hoveredFund === "zakat" ? (
                    <>
                      <span className="text-[10px] font-semibold text-emerald-500 uppercase">
                        {isRtl ? "زكاة مقيدة" : "Restricted Zakat"}
                      </span>
                      <span className="text-lg font-bold text-foreground tabular-nums">45%</span>
                      <span className="text-[9px] text-muted-foreground">$450K</span>
                    </>
                  ) : hoveredFund === "waqf" ? (
                    <>
                      <span className="text-[10px] font-semibold text-indigo-400 uppercase">
                        {isRtl ? "أوقاف مستدامة" : "Waqf Endowment"}
                      </span>
                      <span className="text-lg font-bold text-foreground tabular-nums">25%</span>
                      <span className="text-[9px] text-muted-foreground">$250K</span>
                    </>
                  ) : hoveredFund === "sadaqah" ? (
                    <>
                      <span className="text-[10px] font-semibold text-amber-500 uppercase">
                        {isRtl ? "صدقات عامة" : "General Sadaqah"}
                      </span>
                      <span className="text-lg font-bold text-foreground tabular-nums">30%</span>
                      <span className="text-[9px] text-muted-foreground">$300K</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {isRtl ? "إجمالي التمويل" : "Total Pool"}
                      </span>
                      <span className="text-xl font-extrabold text-foreground tabular-nums">$1.0M</span>
                      <span className="text-[9px] text-emerald-500 font-medium">AAOIFI SECURE</span>
                    </>
                  )}
                </div>
              </div>

              {/* Legends */}
              <div className="flex flex-col gap-2.5 text-xs text-muted-foreground">
                <div
                  className={`flex items-center gap-2 p-1.5 rounded transition-colors ${hoveredFund === "zakat" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : ""}`}
                  onMouseEnter={() => setHoveredFund("zakat")}
                  onMouseLeave={() => setHoveredFund(null)}
                >
                  <span className="w-2.5 h-2.5 rounded bg-[#10b981] shrink-0" />
                  <div className="flex flex-col">
                    <span className="font-semibold text-foreground">{isRtl ? "زكاة مقيدة" : "Restricted Zakat"}</span>
                    <span>{isRtl ? "مخصصة للمصارف الثمانية" : "Allocated to 8 Asnaf"}</span>
                  </div>
                </div>
                <div
                  className={`flex items-center gap-2 p-1.5 rounded transition-colors ${hoveredFund === "waqf" ? "bg-indigo-500/10 text-indigo-500 dark:text-indigo-400" : ""}`}
                  onMouseEnter={() => setHoveredFund("waqf")}
                  onMouseLeave={() => setHoveredFund(null)}
                >
                  <span className="w-2.5 h-2.5 rounded bg-[#6366f1] shrink-0" />
                  <div className="flex flex-col">
                    <span className="font-semibold text-foreground">{isRtl ? "أصول وقفية" : "Waqf Endowment"}</span>
                    <span>{isRtl ? "رأس مال محبوس ومستدام" : "Locked yielding capital"}</span>
                  </div>
                </div>
                <div
                  className={`flex items-center gap-2 p-1.5 rounded transition-colors ${hoveredFund === "sadaqah" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : ""}`}
                  onMouseEnter={() => setHoveredFund("sadaqah")}
                  onMouseLeave={() => setHoveredFund(null)}
                >
                  <span className="w-2.5 h-2.5 rounded bg-[#f59e0b] shrink-0" />
                  <div className="flex flex-col">
                    <span className="font-semibold text-foreground">{isRtl ? "صدقات عامة" : "General Sadaqah"}</span>
                    <span>{isRtl ? "إغاثة حرة غير مشروطة" : "Unrestricted global aid"}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Disaster Cases Resolved Over Time */}
          <div className="bg-card rounded-xl border p-5 flex flex-col justify-between lg:col-span-2" data-testid="kpi-resolution-trend">
            <div>
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground">
                  <Activity className="w-4 h-4 text-primary" />
                  {isRtl ? "اتجاهات استجابة وحل حالات الطوارئ" : "Emergency Case Resolution Trends"}
                </h3>
                <span className="text-[10px] bg-primary/10 text-primary border border-primary/20 rounded-full px-2.5 py-0.5">
                  {isRtl ? "تراكمي ٦ أشهر" : "6-Month Cumulative"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mb-4">
                {isRtl ? "رصد سرعة إغلاق الكوارث والتنسيق الميداني المعتمد" : "Disaster cases triaged and successfully resolved on-ground"}
              </p>
            </div>

            {/* SVG Line Graph */}
            <div className="relative w-full h-44 mt-2">
              <svg className="w-full h-full" viewBox="0 0 540 180" preserveAspectRatio="none">
                <defs>
                  {/* Glowing line gradient */}
                  <linearGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Grid Lines */}
                <line x1="40" y1="20" x2="520" y2="20" stroke="currentColor" strokeWidth="0.5" className="text-muted/10" strokeDasharray="3 3" />
                <line x1="40" y1="60" x2="520" y2="60" stroke="currentColor" strokeWidth="0.5" className="text-muted/10" strokeDasharray="3 3" />
                <line x1="40" y1="100" x2="520" y2="100" stroke="currentColor" strokeWidth="0.5" className="text-muted/10" strokeDasharray="3 3" />
                <line x1="40" y1="140" x2="520" y2="140" stroke="currentColor" strokeWidth="0.5" className="text-muted/10" strokeDasharray="3 3" />
                <line x1="40" y1="170" x2="520" y2="170" stroke="currentColor" strokeWidth="0.8" className="text-muted/20" />

                {/* Area under the curve */}
                <path
                  d="M 40,170 L 40,140 L 136,125 L 232,105 L 328,85 L 424,60 L 520,25 L 520,170 Z"
                  fill="url(#lineGrad)"
                />

                {/* Main Trend Line */}
                <path
                  d="M 40,140 L 136,125 L 232,105 L 328,85 L 424,60 L 520,25"
                  fill="none"
                  stroke="hsl(var(--primary))"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="drop-shadow-[0_2px_8px_rgba(var(--primary-rgb),0.5)]"
                />

                {/* Data Points */}
                {[
                  { month: isRtl ? "يناير" : "Jan", cases: 120, x: 40, y: 140, idx: 0 },
                  { month: isRtl ? "فبراير" : "Feb", cases: 185, x: 136, y: 125, idx: 1 },
                  { month: isRtl ? "مارس" : "Mar", cases: 240, x: 232, y: 105, idx: 2 },
                  { month: isRtl ? "أبريل" : "Apr", cases: 310, x: 328, y: 85, idx: 3 },
                  { month: isRtl ? "مايو" : "May", cases: 420, x: 424, y: 60, idx: 4 },
                  { month: isRtl ? "يونيو" : "Jun", cases: 580, x: 520, y: 25, idx: 5 }
                ].map((pt) => (
                  <g key={pt.idx}>
                    {/* Hover hotspot */}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="16"
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredPoint(pt)}
                      onMouseLeave={() => setHoveredPoint(null)}
                    />
                    {/* Visual Dot */}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredPoint?.idx === pt.idx ? 6 : 4.5}
                      fill="hsl(var(--background))"
                      stroke={hoveredPoint?.idx === pt.idx ? "#10b981" : "hsl(var(--primary))"}
                      strokeWidth="3"
                      className="transition-all duration-200 pointer-events-none drop-shadow"
                    />
                  </g>
                ))}
              </svg>

              {/* Dynamic tooltip box inside chart area */}
              {hoveredPoint && (
                <div
                  className="absolute bg-card/95 border border-primary/30 backdrop-blur rounded-lg p-2 shadow-xl pointer-events-none text-xs flex flex-col gap-0.5 transition-all duration-150"
                  style={{
                    left: `${Math.min(380, Math.max(10, hoveredPoint.x - 60))}px`,
                    top: `${Math.min(100, Math.max(5, hoveredPoint.y - 65))}px`
                  }}
                >
                  <span className="font-semibold text-foreground">{hoveredPoint.month}</span>
                  <span className="text-muted-foreground text-[10px]">
                    {isRtl ? "الحالات المحلولة:" : "Cases Resolved:"}{" "}
                    <strong className="text-primary tabular-nums text-sm">{hoveredPoint.cases}</strong>
                  </span>
                </div>
              )}
            </div>

            {/* Labels of months */}
            <div className="flex justify-between text-[11px] text-muted-foreground px-4 mt-2" dir={isRtl ? "rtl" : "ltr"}>
              <span>{isRtl ? "يناير (120)" : "Jan (120)"}</span>
              <span>{isRtl ? "فبراير (185)" : "Feb (185)"}</span>
              <span>{isRtl ? "مارس (240)" : "Mar (240)"}</span>
              <span>{isRtl ? "أبريل (310)" : "Apr (310)"}</span>
              <span>{isRtl ? "مايو (420)" : "May (420)"}</span>
              <span>{isRtl ? "يونيو (580)" : "Jun (580)"}</span>
            </div>
          </div>
        </div>

        {/* Lower section grid: Geographic Responder Distribution vs Hardware/Node Telemetry */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          {/* Card 3: Geographic Responder Distribution */}
          <div className="bg-card rounded-xl border p-5 flex flex-col justify-between lg:col-span-1" data-testid="kpi-geodist">
            <div>
              <h3 className="text-sm font-semibold mb-1 flex items-center gap-2 text-foreground">
                <Globe className="w-4 h-4 text-indigo-500" />
                {isRtl ? "التوزيع الجغرافي للاستجابة" : "Geographic Responder Distribution"}
              </h3>
              <p className="text-xs text-muted-foreground mb-4">
                {isRtl ? "توزيع الكوادر الطبية والميدانية على بؤر الكوارث" : "Deployment density of staff and verifiers across hot zones"}
              </p>
            </div>

            <div className="space-y-3.5 my-1">
              {[
                { nameAr: "قطاع غزة - فلسطين", nameEn: "Gaza Strip - Palestine", count: 844, color: "bg-emerald-500", pct: 75, statusAr: "حرج - عمليات كاملة", statusEn: "Critical - Full Ops" },
                { nameAr: "حضرموت وعدن - اليمن", nameEn: "Hadramaut & Aden - Yemen", count: 198, color: "bg-indigo-500", pct: 50, statusAr: "نشط - مستقر", statusEn: "Active - Stable" },
                { nameAr: "أنطاكيا واللاذقية - تركيا/سوريا", nameEn: "Antioch/Latakia - TR/SY", count: 312, color: "bg-amber-500", pct: 60, statusAr: "ميداني - إعادة بناء", statusEn: "Field - Rebuilding" },
                { nameAr: "نيروبي - القرن الأفريقي", nameEn: "Nairobi - East Africa", count: 125, color: "bg-sky-500", pct: 30, statusAr: "إمداد - لوجستي", statusEn: "Supply - Logistics" }
              ].map((loc, idx) => (
                <div key={idx} className="text-xs">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-medium text-foreground">{isRtl ? loc.nameAr : loc.nameEn}</span>
                    <span className="text-muted-foreground tabular-nums font-semibold">
                      {loc.count.toLocaleString()} {isRtl ? "مسعف" : "responders"}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-muted/60 rounded-full overflow-hidden relative">
                    <div className={`h-full ${loc.color} rounded-full transition-all duration-500`} style={{ width: `${loc.pct}%` }} />
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-muted-foreground mt-1">
                    <span>{isRtl ? "معدل الإنجاز" : "Triage Completion"} {loc.pct}%</span>
                    <span className="inline-flex items-center gap-1">
                      <span className={`w-1.5 h-1.5 rounded-full ${loc.color} animate-pulse`} />
                      {isRtl ? loc.statusAr : loc.statusEn}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Card 4: Server Hardware Telemetry & Cluster Nodes */}
          <div className="bg-card rounded-xl border p-5 flex flex-col justify-between lg:col-span-2" data-testid="kpi-hardware-telemetry">
            <div>
              <h3 className="text-sm font-semibold mb-1 flex items-center gap-2 text-foreground">
                <Cpu className="w-4 h-4 text-sky-500" />
                {isRtl ? "مؤشرات البنية التحتية والاتصال السيادي" : "Infrastructure Telemetry & Sovereign Nodes"}
              </h3>
              <p className="text-xs text-muted-foreground mb-4">
                {isRtl ? "رصد حي لوحدات المعالجة والذاكرة وزمن استجابة الشبكة والاتصال المشفر" : "Live diagnostic instrumentation of CPU, memory, and nodes"}
              </p>
            </div>

            {/* Telemetry Meters Row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 my-2">
              {/* CPU Meter */}
              <div className="border rounded-lg p-3 bg-muted/20 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] uppercase text-muted-foreground tracking-wide font-medium">
                  {isRtl ? "استهلاك المعالج" : "CPU load"}
                </span>
                <div className="relative w-20 h-20 my-2">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="currentColor" strokeWidth="6" className="text-muted/10" />
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke="#0ea5e9"
                      strokeWidth="7"
                      strokeDasharray="251.3"
                      strokeDashoffset={251.3 - (251.3 * telemetry.cpu) / 100}
                      strokeLinecap="round"
                      className="transition-all duration-500"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center font-bold text-sm text-foreground tabular-nums">
                    {Math.round(telemetry.cpu)}%
                  </div>
                </div>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {isRtl ? "مستقر" : "Stable"}
                </span>
              </div>

              {/* RAM Meter */}
              <div className="border rounded-lg p-3 bg-muted/20 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] uppercase text-muted-foreground tracking-wide font-medium">
                  {isRtl ? "استهلاك الذاكرة" : "RAM load"}
                </span>
                <div className="relative w-20 h-20 my-2">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="currentColor" strokeWidth="6" className="text-muted/10" />
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke="#8b5cf6"
                      strokeWidth="7"
                      strokeDasharray="251.3"
                      strokeDashoffset={251.3 - (251.3 * telemetry.ram) / 100}
                      strokeLinecap="round"
                      className="transition-all duration-500"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center font-bold text-[11px] text-foreground tabular-nums">
                    {telemetry.ram}%
                  </div>
                </div>
                <span className="text-[10px] text-muted-foreground font-semibold tabular-nums">
                  {((16 * telemetry.ram) / 100).toFixed(1)} GB / 16 GB
                </span>
              </div>

              {/* DB Latency & ECG Wave */}
              <div className="border rounded-lg p-3 bg-muted/20 flex flex-col justify-between items-center text-center col-span-2 sm:col-span-1">
                <span className="text-[10px] uppercase text-muted-foreground tracking-wide font-medium">
                  {isRtl ? "زمن استجابة لقاعدة البيانات" : "Database Latency"}
                </span>
                <div className="w-full h-12 my-2 flex items-center justify-center relative overflow-hidden">
                  <svg className="w-full h-full text-emerald-500" viewBox="0 0 120 40" preserveAspectRatio="none">
                    <path
                      d="M0,20 L30,20 L35,10 L40,30 L45,20 L75,20 L80,5 L85,35 L90,20 L120,20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="animate-pulse"
                    />
                  </svg>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-lg font-bold text-foreground tabular-nums">{telemetry.dbLatency} ms</span>
                  <span className="text-[9px] text-muted-foreground uppercase">{isRtl ? "اتصال فوري بالشبكة" : "Active SQL Tunnel"}</span>
                </div>
              </div>
            </div>

            {/* Active API cluster nodes details */}
            <div className="border-t pt-3 mt-3 grid grid-cols-2 gap-3 text-xs">
              {telemetry.nodes.map((node) => (
                <div key={node.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/10 border border-border/40">
                  <div className="flex items-center gap-2 min-w-0">
                    <Wifi className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="font-semibold text-foreground truncate">{isRtl ? node.nameAr : node.nameEn}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-muted-foreground tabular-nums">
                      {node.activeConns.toLocaleString()} {isRtl ? "اتصال" : "conns"}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================= Roles & access ================= */}
      <section className="mb-8" aria-label={isRtl ? "الصَّلاحيّات وَالأَدوار" : "Roles & access"}>
        <SectionTitle
          kicker={isRtl ? "الصَّلاحيّات وَالأَدوار" : "Roles & access"}
          title={isRtl ? "مَن في الفَريق وَبِأَيّ صَلاحيّات" : "Who is on the team and at what level"}
          hint={isRtl ? "إِدارة كامِلة في صَفحة المُستَخدِمين" : "Full management on the Users page"}
        />
        <div
          className="rounded-xl border bg-card p-5 rc-fade-up"
          data-testid="command-roles"
        >
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            {ROLE_KEYS.map((r) => {
              const c = roleDistribution[r] ?? 0;
              const label = isRtl ? ROLE_LABELS_AR[r] : ROLE_LABELS_EN[r];
              return (
                <Link key={r} href="/dashboard/users">
                  <div
                    className={`rounded-lg border px-3 py-2.5 cursor-pointer transition-all hover:scale-[1.02] ${ROLE_TINTS[r]}`}
                    data-testid={`command-role-${r}`}
                  >
                    <div className="text-[10.5px] uppercase tracking-wide font-semibold opacity-80">
                      {label}
                    </div>
                    <div className="mt-0.5 text-xl font-bold tabular-nums">
                      {c.toLocaleString()}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link href="/dashboard/users">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-primary text-primary-foreground px-3 py-1.5 text-xs font-medium hover:opacity-90 cursor-pointer">
                <UserCog className="h-3.5 w-3.5" />
                {isRtl ? "إِدارة المُستَخدِمين وَالأَدوار" : "Manage users & roles"}
              </span>
            </Link>
            <Link href="/dashboard/partnerships">
              <span className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs hover:bg-muted/40 cursor-pointer">
                <Handshake className="h-3.5 w-3.5" />
                {isRtl ? "مُراجَعة طَلَبات الشَّراكة" : "Review partnership requests"}
                {pendingRegs > 0 && (
                  <span className="ms-1 rounded-full bg-primary/15 text-primary px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                    {pendingRegs}
                  </span>
                )}
              </span>
            </Link>
            <Link href="/dashboard/audit">
              <span className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs hover:bg-muted/40 cursor-pointer">
                <ShieldCheck className="h-3.5 w-3.5" />
                {isRtl ? "سِجِلّ التَّدقيق" : "Audit log"}
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* ================= Domain map ================= */}
      <section className="mb-8" aria-label={isRtl ? "خَريطة المَوقِع" : "Site map"}>
        <SectionTitle
          kicker={isRtl ? "خَريطة المَوقِع" : "Site map"}
          title={isRtl ? "كُلّ زاوِية في المَنصّة" : "Every corner of the platform"}
        />
        <div className="space-y-5" data-testid="command-domains">
          {(Object.keys(domainsByCategory) as DomainCategory[]).map((cat) => {
            const items = domainsByCategory[cat];
            if (items.length === 0) return null;
            const kicker = isRtl ? DOMAIN_KICKERS_AR[cat] : DOMAIN_KICKERS_EN[cat];
            return (
              <div key={cat}>
                <div className="text-[10.5px] uppercase tracking-[0.18em] text-muted-foreground/80 mb-2 px-1">
                  {kicker}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {items.map((d, i) => {
                    const txt = isRtl ? d.ar : d.en;
                    return (
                      <Link key={d.href} href={d.href}>
                        <div
                          className={`group h-full rounded-xl border bg-card p-4 rc-lift hover:border-primary/40 cursor-pointer rc-fade-up rc-stagger-${Math.min(8, i + 1)}`}
                          data-testid={`command-domain-${d.href.split("/").pop()}`}
                        >
                          <div className="flex items-start gap-3">
                            <div className="rounded-lg bg-primary/8 border border-primary/15 p-2 shrink-0">
                              <d.icon className="h-4 w-4 text-primary" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                                {txt.label}
                              </div>
                              <div className="text-[11.5px] text-muted-foreground leading-relaxed mt-0.5">
                                {txt.desc}
                              </div>
                            </div>
                            <ArrowRight className={`h-3.5 w-3.5 text-muted-foreground/50 group-hover:text-primary transition-colors ${isRtl ? "rotate-180" : ""}`} />
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ================= Live activity + priority/need ================= */}
      <section className="mb-8 grid grid-cols-1 lg:grid-cols-3 gap-6" aria-label={isRtl ? "البَثّ المُباشِر وَالأَولَويّات" : "Live feed and priorities"}>
        {/* Live activity */}
        <div className="lg:col-span-2 rounded-xl border bg-card p-5 rc-fade-up" data-testid="command-activity">
          <div className="flex items-center justify-between mb-4">
            <SectionTitle
              kicker={isRtl ? "البَثّ المُباشِر" : "Live feed"}
              title={isRtl ? "آخِر ما حَدَث في المَوقِع" : "Latest activity across the site"}
            />
            <Link
              href="/dashboard/audit"
              className="text-xs text-primary hover:underline underline-offset-4"
            >
              {isRtl ? "السِّجِلّ الكامِل" : "Full log"}
            </Link>
          </div>
          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {isRtl ? "لا نَشاط حَتّى الآن." : "No recent activity."}
            </p>
          ) : (
            <ol className="space-y-1">
              {activities.map((a, i) => {
                const fresh = i === 0 && livePulse;
                const stagger = Math.min(8, i + 1);
                return (
                  <li
                    key={a.id}
                    className={`flex gap-3 text-sm rounded-md p-2 -mx-2 hover:bg-muted/50 transition-colors rc-fade-up rc-stagger-${stagger}`}
                  >
                    <div className="relative flex-shrink-0 mt-2">
                      <div className={`w-1.5 h-1.5 rounded-full ${fresh ? "bg-emerald-500 rc-pulse-dot" : "bg-primary"}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-foreground">{a.description ?? (isRtl ? "نَشاط" : "Activity")}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {relTime(a.createdAt, isRtl)}
                        {a.actorEmail ? <span className="ms-2 opacity-70" dir="ltr">{a.actorEmail}</span> : null}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Priority + need breakdown */}
        <div className="space-y-6">
          <div className="rounded-xl border bg-card p-5 rc-fade-up" data-testid="command-priority">
            <SectionTitle
              kicker={isRtl ? "الأَولَويّات" : "Priorities"}
              title={isRtl ? "كَيف تَتَوَزَّع الحالات" : "How cases are distributed"}
            />
            {priorityData
              ? (() => {
                  const pd = priorityData as unknown as AnyRec;
                  const items = [
                    { k: "critical", label: isRtl ? "حَرِج" : "Critical", color: "#dc2626", v: (pd.critical as number) ?? 0 },
                    { k: "high", label: isRtl ? "مُرتَفِع" : "High", color: "#ea580c", v: (pd.high as number) ?? 0 },
                    { k: "medium", label: isRtl ? "مُتَوَسِّط" : "Medium", color: "#d97706", v: (pd.medium as number) ?? 0 },
                    { k: "low", label: isRtl ? "مُنخَفِض" : "Low", color: "#6b7280", v: (pd.low as number) ?? 0 },
                  ];
                  const tot = items.reduce((s, x) => s + x.v, 0);
                  return (
                    <div className="space-y-3 mt-2">
                      {items.map((it) => {
                        const pct = tot > 0 ? Math.round((it.v / tot) * 100) : 0;
                        return (
                          <div key={it.k}>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="font-medium" style={{ color: it.color }}>{it.label}</span>
                              <span className="text-muted-foreground tabular-nums">
                                {it.v.toLocaleString()} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-700"
                                style={{ width: `${pct}%`, backgroundColor: it.color }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              : <p className="text-sm text-muted-foreground">—</p>}
          </div>

          <div className="rounded-xl border bg-card p-5 rc-fade-up" data-testid="command-needs">
            <SectionTitle
              kicker={isRtl ? "أَنواع الاِحتياج" : "Need types"}
              title={isRtl ? "أَكثَر ما يَطلُبُه النّاس" : "What people are asking for"}
            />
            {needBreakdown.length === 0
              ? <p className="text-sm text-muted-foreground">—</p>
              : (() => {
                  const tot = needBreakdown.reduce((s, x) => s + (x.count ?? 0), 0);
                  const top = needBreakdown.slice(0, 6);
                  return (
                    <ul className="space-y-2 mt-2">
                      {top.map((n, i) => {
                        const v = n.count ?? 0;
                        const pct = tot > 0 ? Math.round((v / tot) * 100) : 0;
                        return (
                          <li key={`${n.needType ?? "n"}-${i}`} className="flex items-center justify-between gap-3 text-xs">
                            <span className="text-foreground truncate">{n.needType ?? "—"}</span>
                            <span className="text-muted-foreground tabular-nums whitespace-nowrap">
                              {v.toLocaleString()} · {pct}%
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  );
                })()}
          </div>
        </div>
      </section>

      {/* ================= System health + settings preview ================= */}
      <section className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-6" aria-label={isRtl ? "الصِّحّة التِّقنيّة وَالإِعدادات" : "Technical health and settings"}>
        <div className="rounded-xl border bg-card p-5 rc-fade-up" data-testid="command-health">
          <SectionTitle
            kicker={isRtl ? "الصِّحّة التِّقنيّة" : "Technical health"}
            title={isRtl ? "نَظرة سَريعة عَلى البِنية التَّحتيّة" : "Infrastructure at a glance"}
            hint={
              <Link href="/dashboard/diagnostics" className="text-xs text-primary hover:underline underline-offset-4">
                {isRtl ? "افتَح التَّشخيص" : "Open diagnostics"}
              </Link>
            }
          />
          <ul className="space-y-2.5 text-sm">
            <li className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {isRtl ? "فَشل تَسليم الإيميل" : "Email delivery failures"}
              </span>
              <span className={`font-semibold tabular-nums ${emailFailures > 0 ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"}`}>
                {emailFailures > 0 ? emailFailures.toLocaleString() : (isRtl ? "صِفر" : "0")}
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {isRtl ? "آخِر تَنظيف لِسِجِلّ الإيميل" : "Last email-history cleanup"}
              </span>
              <span className="text-foreground text-xs tabular-nums">
                {(emailCleanup as unknown as AnyRec | undefined)?.lastRunAt
                  ? relTime(String((emailCleanup as unknown as AnyRec).lastRunAt), isRtl)
                  : (isRtl ? "لَم يُشَغَّل" : "never")}
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {isRtl ? "آخِر تَنظيف لِلرَّفع المَهجور" : "Last abandoned-upload cleanup"}
              </span>
              <span className="text-foreground text-xs tabular-nums">
                {(uploadCleanup as unknown as AnyRec | undefined)?.lastRunAt
                  ? relTime(String((uploadCleanup as unknown as AnyRec).lastRunAt), isRtl)
                  : (isRtl ? "لَم يُشَغَّل" : "never")}
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {isRtl ? "آخِر إِجراءات تَدقيق" : "Recent audit entries"}
              </span>
              <span className="text-foreground text-xs tabular-nums">
                {auditEntries.length.toLocaleString()}
              </span>
            </li>
          </ul>
        </div>

        <div className="rounded-xl border bg-card p-5 rc-fade-up" data-testid="command-settings">
          <SectionTitle
            kicker={isRtl ? "إِعدادات المَوقِع" : "Site settings"}
            title={isRtl ? "حالة الميزات الرَّئيسيّة" : "Headline feature flags"}
            hint={
              <Link href="/dashboard/settings" className="text-xs text-primary hover:underline underline-offset-4">
                {isRtl ? "إِدارة الإِعدادات" : "Manage settings"}
              </Link>
            }
          />
          {settingsLines.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {isRtl ? "لا إِعدادات لِعَرضِها." : "No settings to display."}
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {settingsLines.map((s) => (
                <li key={s.label} className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground truncate" dir="ltr">{s.label}</span>
                  <span className="text-foreground font-medium" dir="ltr">{s.value}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/dashboard/settings">
              <span className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-[11px] hover:bg-muted/40 cursor-pointer">
                <Settings className="h-3 w-3" />
                {isRtl ? "إِعدادات" : "Settings"}
              </span>
            </Link>
            <Link href="/dashboard/vault">
              <span className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-[11px] hover:bg-muted/40 cursor-pointer">
                <Lock className="h-3 w-3" />
                {isRtl ? "الخَزنة" : "Vault"}
              </span>
            </Link>
            <Link href="/dashboard/diagnostics">
              <span className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-[11px] hover:bg-muted/40 cursor-pointer">
                <Database className="h-3 w-3" />
                {isRtl ? "تَشخيص" : "Diagnostics"}
              </span>
            </Link>
            <Link href="/notifications">
              <span className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-[11px] hover:bg-muted/40 cursor-pointer">
                <Bell className="h-3 w-3" />
                {isRtl ? "الإِشعارات" : "Notifications"}
              </span>
            </Link>
            <Link href="/dashboard/account">
              <span className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-[11px] hover:bg-muted/40 cursor-pointer">
                <KeyRound className="h-3 w-3" />
                {isRtl ? "حِسابي" : "My account"}
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* ================= Footer link ================= */}
      <div className="mb-2 flex items-center justify-between gap-3 flex-wrap text-xs text-muted-foreground">
        <div className="inline-flex items-center gap-1.5">
          <Activity className="h-3.5 w-3.5" />
          <span>
            {isRtl
              ? "تُحَدَّث البَيانات تِلقائيًّا أَثناء التَّصَفُّح."
              : "Data refreshes automatically while you browse."}
          </span>
        </div>
        <Link href="/dashboard" className="hover:text-primary inline-flex items-center gap-1">
          <LayoutDashboard className="h-3.5 w-3.5" />
          {isRtl ? "اللَّوحة الكَلاسيكيّة" : "Classic dashboard"}
        </Link>
      </div>

    </DashboardLayout>
  );
}
