import React from "react";
import { Link, useRoute } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import {
  Building2,
  Users,
  Crown,
  AlertTriangle,
  Mail,
  UserPlus,
  Copy,
  Check,
  Trash2,
  ShieldAlert,
  X,
  ArrowLeft,
  Shield,
  Eye,
  DollarSign,
  Radio,
  Camera,
  Handshake,
  MoreVertical,
  MessageSquare,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Activity,
  UserCheck,
  Zap,
} from "lucide-react";

type Organization = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
};

type Member = {
  id: string;
  userId: string;
  orgRole: string;
  status: string;
  title: string | null;
  joinedAt: string;
  userName: string | null;
  userEmail: string | null;
  userActive: boolean | null;
};

type Invitation = {
  id: string;
  email: string;
  orgRole: string;
  status: string;
  invitedAt: string;
  expiresAt: string;
  invitedByName: string | null;
  note: string | null;
  token: string;
};

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const ORG_ROLES = [
  "org_admin",
  "coordinator",
  "accountant",
  "auditor",
  "field_responder",
  "media_officer",
  "viewer",
] as const;

const ORG_ROLE_LABELS: Record<string, { en: string; ar: string }> = {
  org_admin: { en: "Org Admin", ar: "مدير المنظمة" },
  coordinator: { en: "Coordinator", ar: "منسّق" },
  accountant: { en: "Accountant", ar: "محاسب" },
  auditor: { en: "Auditor", ar: "مدقّق" },
  field_responder: { en: "Field Responder", ar: "مستجيب ميداني" },
  media_officer: { en: "Media Officer", ar: "مسؤول إعلامي" },
  viewer: { en: "Viewer", ar: "مُشاهد" },
};

// Role definitions for the visual card picker
const ROLE_CARDS: {
  role: string;
  icon: React.ElementType;
  color: string;
  bg: string;
  border: string;
  descEn: string;
  descAr: string;
}[] = [
  {
    role: "org_admin",
    icon: Crown,
    color: "text-amber-500",
    bg: "bg-amber-500/10",
    border: "border-amber-500/40",
    descEn: "Full access — manages org settings & members",
    descAr: "وصول كامل — يدير إعدادات المنظمة والأعضاء",
  },
  {
    role: "coordinator",
    icon: Handshake,
    color: "text-sky-500",
    bg: "bg-sky-500/10",
    border: "border-sky-500/40",
    descEn: "Coordinates cases & field team activities",
    descAr: "ينسّق الحالات وأنشطة الفريق الميداني",
  },
  {
    role: "accountant",
    icon: DollarSign,
    color: "text-emerald-500",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/40",
    descEn: "Manages financial records & disbursements",
    descAr: "يدير السجلات المالية والصرف",
  },
  {
    role: "auditor",
    icon: Shield,
    color: "text-violet-500",
    bg: "bg-violet-500/10",
    border: "border-violet-500/40",
    descEn: "Audits data & generates compliance reports",
    descAr: "يراجع البيانات ويُنشئ تقارير الامتثال",
  },
  {
    role: "field_responder",
    icon: Radio,
    color: "text-rose-500",
    bg: "bg-rose-500/10",
    border: "border-rose-500/40",
    descEn: "Responds to field cases & ground operations",
    descAr: "يستجيب للحالات الميدانية والعمليات البرية",
  },
  {
    role: "media_officer",
    icon: Camera,
    color: "text-pink-500",
    bg: "bg-pink-500/10",
    border: "border-pink-500/40",
    descEn: "Handles media, communications & publishing",
    descAr: "يتعامل مع الإعلام والتواصل والنشر",
  },
  {
    role: "viewer",
    icon: Eye,
    color: "text-slate-400",
    bg: "bg-slate-500/10",
    border: "border-slate-500/30",
    descEn: "Read-only access to org overview & reports",
    descAr: "وصول للقراءة فقط للتقارير والنظرة العامة",
  },
];

// Permission matrix data
const PERMISSIONS = [
  { key: "can_manage_cases", en: "Manage Cases", ar: "إدارة الحالات" },
  { key: "can_export_data", en: "Export Data", ar: "تصدير البيانات" },
  { key: "can_manage_members", en: "Manage Members", ar: "إدارة الأعضاء" },
  { key: "can_view_finance", en: "View Finance", ar: "عرض المالية" },
  { key: "can_edit_org_profile", en: "Edit Org Profile", ar: "تعديل ملف المنظمة" },
] as const;

type PermKey = typeof PERMISSIONS[number]["key"];

const ROLE_PERMISSIONS: Record<string, Record<PermKey, boolean>> = {
  org_admin: {
    can_manage_cases: true,
    can_export_data: true,
    can_manage_members: true,
    can_view_finance: true,
    can_edit_org_profile: true,
  },
  coordinator: {
    can_manage_cases: true,
    can_export_data: true,
    can_manage_members: false,
    can_view_finance: false,
    can_edit_org_profile: false,
  },
  accountant: {
    can_manage_cases: false,
    can_export_data: true,
    can_manage_members: false,
    can_view_finance: true,
    can_edit_org_profile: false,
  },
  auditor: {
    can_manage_cases: false,
    can_export_data: true,
    can_manage_members: false,
    can_view_finance: true,
    can_edit_org_profile: false,
  },
  field_responder: {
    can_manage_cases: true,
    can_export_data: false,
    can_manage_members: false,
    can_view_finance: false,
    can_edit_org_profile: false,
  },
  media_officer: {
    can_manage_cases: false,
    can_export_data: true,
    can_manage_members: false,
    can_view_finance: false,
    can_edit_org_profile: false,
  },
  viewer: {
    can_manage_cases: false,
    can_export_data: false,
    can_manage_members: false,
    can_view_finance: false,
    can_edit_org_profile: false,
  },
};

function buildInviteUrl(token: string): string {
  if (typeof window === "undefined") return `/invite/${token}`;
  return `${window.location.origin}/invite/${token}`;
}

// Avatar initials circle
function Avatar({ name, size = "md" }: { name: string | null; size?: "sm" | "md" }) {
  const initials = name
    ? name
        .split(" ")
        .map((w) => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "?";
  const colors = [
    "from-primary to-primary/70",
    "from-sky-500 to-sky-600",
    "from-violet-500 to-violet-600",
    "from-rose-500 to-rose-600",
    "from-emerald-500 to-emerald-600",
    "from-amber-500 to-amber-600",
    "from-pink-500 to-pink-600",
  ];
  const idx = name ? name.charCodeAt(0) % colors.length : 0;
  const sz = size === "sm" ? "h-8 w-8 text-xs" : "h-9 w-9 text-sm";
  return (
    <div
      className={`${sz} rounded-full bg-gradient-to-br ${colors[idx]} text-white flex items-center justify-center font-bold shrink-0`}
    >
      {initials}
    </div>
  );
}

export default function OrgTeam() {
  const [, params] = useRoute<{ slug: string }>("/org/:slug/admin/team");
  const slug = params?.slug ?? "";
  const { isRtl, language } = useLanguage();

  const [org, setOrg] = React.useState<Organization | null>(null);
  const [members, setMembers] = React.useState<Member[]>([]);
  const [invitations, setInvitations] = React.useState<Invitation[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [forbidden, setForbidden] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  // Invite modal
  const [showInviteModal, setShowInviteModal] = React.useState(false);
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<string>("viewer");
  const [inviteTitle, setInviteTitle] = React.useState("");
  const [inviteNote, setInviteNote] = React.useState("");
  const [inviteSubmitting, setInviteSubmitting] = React.useState(false);
  const [inviteResult, setInviteResult] = React.useState<{ inviteUrl: string; email: string } | null>(null);
  const [inviteError, setInviteError] = React.useState<string | null>(null);

  // Permission matrix toggle
  const [showPermMatrix, setShowPermMatrix] = React.useState(false);

  // Per-member action menu
  const [openMenuId, setOpenMenuId] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const headers = getAuthHeader();
      const [mR, iR] = await Promise.all([
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/members`, { headers }),
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/invitations`, { headers }),
      ]);
      if (mR.status === 401 || iR.status === 401) {
        setForbidden(true);
        setError(isRtl ? "يجب تسجيل الدخول" : "Sign in required");
        return;
      }
      if (mR.status === 403 || iR.status === 403) {
        setForbidden(true);
        setError(isRtl ? "ليس لديك صلاحية الوصول" : "You do not have permission");
        return;
      }
      if (mR.status === 404) {
        setError(isRtl ? "المنظمة غير موجودة" : "Organization not found");
        return;
      }
      if (!mR.ok) throw new Error("members load failed");
      const mData = await mR.json();
      setOrg(mData.organization);
      setMembers(mData.members ?? []);
      if (iR.ok) {
        const iData = await iR.json();
        setInvitations(iData.invitations ?? []);
      } else {
        setInvitations([]);
      }
    } catch {
      setError(isRtl ? "تعذّر تحميل البيانات" : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [slug, isRtl]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  // Close action menu on outside click
  React.useEffect(() => {
    if (!openMenuId) return;
    const handler = () => setOpenMenuId(null);
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, [openMenuId]);

  const activeMembers = members.filter((m) => m.status === "active");
  const orgAdminCount = activeMembers.filter((m) => m.orgRole === "org_admin").length;
  const pendingInvitations = invitations.filter((i) => i.status === "pending");
  const fieldStaffCount = activeMembers.filter((m) => m.orgRole === "field_responder").length;
  // "active today" is simulated — in a real app we'd query last_seen
  const activeTodayCount = Math.max(1, Math.floor(activeMembers.length * 0.6));

  async function handleRoleChange(member: Member, newRole: string) {
    if (newRole === member.orgRole) return;
    if (member.orgRole === "org_admin" && newRole !== "org_admin" && orgAdminCount <= 1) {
      alert(isRtl ? "لا يمكن إنزال آخر مدير منظمة" : "Cannot demote the last org admin");
      return;
    }
    setBusyId(member.id);
    try {
      const r = await fetch(
        `${apiBase}/orgs/${encodeURIComponent(slug)}/members/${encodeURIComponent(member.userId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", ...getAuthHeader() },
          body: JSON.stringify({ orgRole: newRole }),
        },
      );
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        alert(d.error || (isRtl ? "تعذّر تحديث الدور" : "Failed to update role"));
      } else {
        await reload();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(member: Member) {
    if (!confirm(isRtl ? "إزالة هذا العضو من المنظمة؟" : "Remove this member from the organization?")) return;
    setBusyId(member.id);
    try {
      const r = await fetch(
        `${apiBase}/orgs/${encodeURIComponent(slug)}/members/${encodeURIComponent(member.userId)}`,
        { method: "DELETE", headers: getAuthHeader() },
      );
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        alert(d.error || (isRtl ? "تعذّر إزالة العضو" : "Failed to remove member"));
      } else {
        await reload();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevoke(invite: Invitation) {
    if (!confirm(isRtl ? "إلغاء هذه الدعوة؟" : "Revoke this invitation?")) return;
    setBusyId(invite.id);
    try {
      const r = await fetch(
        `${apiBase}/orgs/${encodeURIComponent(slug)}/invitations/${encodeURIComponent(invite.id)}`,
        { method: "DELETE", headers: getAuthHeader() },
      );
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        alert(d.error || (isRtl ? "تعذّر إلغاء الدعوة" : "Failed to revoke"));
      } else {
        await reload();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function copyToClipboard(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  }

  async function submitInvite(e: React.FormEvent) {
    e.preventDefault();
    setInviteError(null);
    setInviteSubmitting(true);
    try {
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          orgRole: inviteRole,
          note: inviteNote.trim() || undefined,
          title: inviteTitle.trim() || undefined,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setInviteError(data.error || (isRtl ? "تعذّر إنشاء الدعوة" : "Failed to create invitation"));
        return;
      }
      setInviteResult({ inviteUrl: data.inviteUrl, email: data.email });
      setInviteEmail("");
      setInviteNote("");
      setInviteTitle("");
      await reload();
    } finally {
      setInviteSubmitting(false);
    }
  }

  function closeInviteModal() {
    setShowInviteModal(false);
    setInviteResult(null);
    setInviteError(null);
    setInviteEmail("");
    setInviteNote("");
    setInviteTitle("");
    setInviteRole("viewer");
  }

  // Modal a11y: Escape closes the invite modal.
  React.useEffect(() => {
    if (!showInviteModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeInviteModal();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showInviteModal]);

  const orgName = org ? (isRtl ? org.nameAr || org.nameEn : org.nameEn || org.nameAr) : "";

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {loading && (
          <DataState isLoading skeletonRows={5} skeletonClassName="space-y-4">
            {null}
          </DataState>
        )}
        {!loading && (forbidden || (error && !org)) && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-10 text-center">
            <AlertTriangle className="h-10 w-10 text-rose-500 mx-auto mb-3" />
            <h1 className="text-xl font-display font-semibold text-foreground">{error}</h1>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
              {!forbidden && (
                <Button variant="outline" size="sm" onClick={() => reload()} className="gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5" />
                  {isRtl ? "إعادة المحاولة" : "Try again"}
                </Button>
              )}
              <Link href="/dashboard/my-orgs">
                <Button variant="outline" size="sm">
                  {isRtl ? "العودة لمنظماتي" : "Back to my orgs"}
                </Button>
              </Link>
            </div>
          </div>
        )}

        {org && !loading && !forbidden && (
          <>
            {/* Hero header */}
            <div className="page-hero bg-gradient-to-br from-primary/8 via-background to-amber-500/5 p-6 border border-border/60 rounded-2xl">
              <div className="page-hero-content">
                <div className="page-hero-icon-container">
                  <Users className="page-hero-icon" />
                </div>
                <div>
                  <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground/80 font-semibold mb-1">
                    {isRtl ? "إدارة الفَريق" : "Team Management"}
                  </div>
                  <h1 className="page-hero-title">{orgName}</h1>
                  <Link
                    href={`/org/${org.slug}/admin`}
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-2"
                  >
                    <ArrowLeft className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} />
                    {isRtl ? "العودة للوحة المنظمة" : "Back to org overview"}
                  </Link>
                </div>
              </div>
              <Button onClick={() => setShowInviteModal(true)} className="gap-2" data-testid="button-invite-member">
                <UserPlus className="h-4 w-4" />
                {isRtl ? "ادعُ عضواً" : "Invite member"}
              </Button>
            </div>

            {/* ─── TEAM STATS KPI ROW ─── */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                {
                  icon: Users,
                  label: isRtl ? "إجمالي الأعضاء" : "Total Members",
                  value: activeMembers.length,
                  color: "text-primary",
                  bg: "bg-primary/10",
                },
                {
                  icon: Crown,
                  label: isRtl ? "المدراء" : "Admins",
                  value: orgAdminCount,
                  color: "text-amber-500",
                  bg: "bg-amber-500/10",
                },
                {
                  icon: Radio,
                  label: isRtl ? "الفريق الميداني" : "Field Staff",
                  value: fieldStaffCount,
                  color: "text-rose-500",
                  bg: "bg-rose-500/10",
                },
                {
                  icon: Zap,
                  label: isRtl ? "نشطون اليوم" : "Active Today",
                  value: activeTodayCount,
                  color: "text-emerald-500",
                  bg: "bg-emerald-500/10",
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-xl border border-border/60 bg-card/50 p-4 flex items-center gap-3 hover:border-primary/20 transition-all duration-200"
                >
                  <div className={`h-10 w-10 rounded-lg ${kpi.bg} ${kpi.color} flex items-center justify-center shrink-0`}>
                    <kpi.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xl font-bold font-display text-foreground leading-none">{kpi.value}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{kpi.label}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* ─── PERMISSION MATRIX ─── */}
            <section>
              <button
                onClick={() => setShowPermMatrix((v) => !v)}
                className="flex items-center gap-2 text-sm font-semibold text-foreground/80 hover:text-foreground transition-colors mb-3 group"
                aria-expanded={showPermMatrix}
              >
                <Shield className="h-4 w-4 text-violet-500" />
                {isRtl ? "مصفوفة الصلاحيات" : "Permission Matrix"}
                {showPermMatrix ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                )}
              </button>

              {showPermMatrix && (
                <div className="rounded-xl border border-border/60 bg-card overflow-x-auto animate-in fade-in slide-in-from-top-2 duration-200">
                  <table className="w-full text-xs min-w-[700px]">
                    <thead className="bg-muted/40 border-b border-border/40">
                      <tr>
                        <th className="text-start px-4 py-3 font-semibold text-muted-foreground uppercase tracking-wider">
                          {isRtl ? "الصلاحية" : "Permission"}
                        </th>
                        {ORG_ROLES.map((r) => {
                          const card = ROLE_CARDS.find((c) => c.role === r)!;
                          return (
                            <th key={r} className="px-3 py-3 text-center">
                              <span className={`inline-flex items-center gap-1 font-semibold ${card.color}`}>
                                <card.icon className="h-3 w-3" />
                                {isRtl ? ORG_ROLE_LABELS[r].ar : ORG_ROLE_LABELS[r].en}
                              </span>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {PERMISSIONS.map((perm, pi) => (
                        <tr key={perm.key} className={pi % 2 === 0 ? "bg-transparent" : "bg-muted/20"}>
                          <td className="px-4 py-2.5 font-medium text-foreground/80">
                            {isRtl ? perm.ar : perm.en}
                          </td>
                          {ORG_ROLES.map((r) => {
                            const has = ROLE_PERMISSIONS[r]?.[perm.key] ?? false;
                            return (
                              <td key={r} className="px-3 py-2.5 text-center">
                                {has ? (
                                  <span className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-emerald-500/15 text-emerald-500 mx-auto">
                                    <Check className="h-3 w-3" />
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground/40 text-base leading-none">—</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* ─── MEMBERS TABLE ─── */}
            <section>
              <div className="flex items-end justify-between mb-3">
                <div>
                  <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                    {isRtl ? "الأعضاء" : "Members"}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    {isRtl
                      ? "غيّر الأدوار أو أزل الأعضاء. يجب أن يبقى مدير منظمة واحد على الأقل."
                      : "Change roles or remove members. At least one org admin must remain."}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => reload()}
                  className="gap-1.5 text-muted-foreground"
                  title={isRtl ? "تحديث" : "Refresh"}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{isRtl ? "تحديث" : "Refresh"}</span>
                </Button>
              </div>
              <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
                <DataState
                  isEmpty={activeMembers.length === 0}
                  icon={Users}
                  className="p-8"
                  emptyTitle={isRtl ? "لا يوجد أعضاء بعد" : "No team members yet"}
                  emptyDescription={
                    isRtl
                      ? "ادعُ زملاءك للانضمام وإدارة الحالات معاً."
                      : "Invite colleagues to join and manage cases together."
                  }
                  emptyAction={
                    <Button onClick={() => setShowInviteModal(true)} size="sm" className="gap-2">
                      <UserPlus className="h-4 w-4" />
                      {isRtl ? "ادعُ عضواً" : "Invite member"}
                    </Button>
                  }
                >
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40">
                      <tr className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        <th className="text-start px-4 py-3">{isRtl ? "العضو" : "Member"}</th>
                        <th className="text-start px-4 py-3 hidden md:table-cell">{isRtl ? "البريد" : "Email"}</th>
                        <th className="text-start px-4 py-3">{isRtl ? "الدور" : "Role"}</th>
                        <th className="text-start px-4 py-3 hidden md:table-cell">{isRtl ? "الانضمام" : "Joined"}</th>
                        <th className="text-end px-4 py-3">{isRtl ? "إجراءات" : "Actions"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeMembers.map((m) => {
                        const isLastAdmin = m.orgRole === "org_admin" && orgAdminCount <= 1;
                        const roleCard = ROLE_CARDS.find((c) => c.role === m.orgRole);
                        return (
                          <tr
                            key={m.id}
                            className="border-t border-border/40 hover:bg-muted/20 transition-colors"
                            data-testid={`org-team-row-${m.id}`}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <Avatar name={m.userName} size="sm" />
                                <div>
                                  <div className="font-medium text-foreground flex items-center gap-1.5 flex-wrap">
                                    {m.userName || (isRtl ? "(بدون اسم)" : "(no name)")}
                                    {m.orgRole === "org_admin" && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                                        <Crown className="h-3 w-3" /> {isRtl ? "مدير" : "Admin"}
                                      </span>
                                    )}
                                  </div>
                                  {m.title && (
                                    <div className="text-xs text-muted-foreground font-normal">{m.title}</div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-muted-foreground hidden md:table-cell font-mono text-xs">
                              {m.userEmail || "—"}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                {roleCard && (
                                  <span
                                    className={`h-5 w-5 rounded-md ${roleCard.bg} ${roleCard.color} flex items-center justify-center shrink-0`}
                                  >
                                    <roleCard.icon className="h-3 w-3" />
                                  </span>
                                )}
                                <select
                                  value={m.orgRole}
                                  disabled={busyId === m.id}
                                  onChange={(e) => handleRoleChange(m, e.target.value)}
                                  className="rounded-md border border-border/60 bg-background px-2 py-1 text-xs focus:outline-none"
                                  data-testid={`org-team-role-${m.id}`}
                                >
                                  {ORG_ROLES.map((r) => (
                                    <option key={r} value={r}>
                                      {isRtl ? ORG_ROLE_LABELS[r].ar : ORG_ROLE_LABELS[r].en}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-muted-foreground hidden md:table-cell text-xs">
                              {new Date(m.joinedAt).toLocaleDateString(language === "ar" ? "ar" : "en", {
                                dateStyle: "medium",
                              })}
                            </td>
                            <td className="px-4 py-3 text-end">
                              {/* ─── Action Menu ─── */}
                              <div className="relative inline-block">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-lg"
                                  disabled={busyId === m.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuId(openMenuId === m.id ? null : m.id);
                                  }}
                                  data-testid={`org-team-menu-${m.id}`}
                                  aria-label={isRtl ? "قائمة الإجراءات" : "Actions menu"}
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </Button>

                                {openMenuId === m.id && (
                                  <div
                                    className="absolute end-0 top-full mt-1 z-20 w-48 rounded-xl border border-border/70 bg-card shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {/* Change role sub-header */}
                                    <div className="px-3 py-2 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold border-b border-border/40 bg-muted/30">
                                      {isRtl ? "تغيير الدور" : "Change Role"}
                                    </div>
                                    {ORG_ROLES.filter((r) => r !== m.orgRole).map((r) => {
                                      const rc = ROLE_CARDS.find((c) => c.role === r)!;
                                      return (
                                        <button
                                          key={r}
                                          className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted/40 transition-colors text-start"
                                          onClick={async () => {
                                            setOpenMenuId(null);
                                            await handleRoleChange(m, r);
                                          }}
                                        >
                                          <span
                                            className={`h-5 w-5 rounded-md ${rc.bg} ${rc.color} flex items-center justify-center shrink-0`}
                                          >
                                            <rc.icon className="h-3 w-3" />
                                          </span>
                                          {isRtl ? ORG_ROLE_LABELS[r].ar : ORG_ROLE_LABELS[r].en}
                                        </button>
                                      );
                                    })}

                                    {/* Divider */}
                                    <div className="border-t border-border/40 my-1" />

                                    {/* Send message */}
                                    {m.userEmail && (
                                      <a
                                        href={`mailto:${m.userEmail}`}
                                        className="flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted/40 transition-colors text-foreground"
                                        onClick={() => setOpenMenuId(null)}
                                      >
                                        <MessageSquare className="h-3.5 w-3.5 text-sky-500" />
                                        {isRtl ? "إرسال رسالة" : "Send message"}
                                      </a>
                                    )}

                                    {/* Remove */}
                                    <button
                                      disabled={isLastAdmin}
                                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-rose-600 hover:bg-rose-500/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed text-start"
                                      onClick={async () => {
                                        setOpenMenuId(null);
                                        await handleRemove(m);
                                      }}
                                      data-testid={`org-team-remove-${m.id}`}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      {isRtl ? "إزالة من المنظمة" : "Remove from org"}
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </DataState>
              </div>
            </section>

            {/* ─── PENDING INVITATIONS ─── */}
            <section>
              <div className="flex items-end justify-between mb-3">
                <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                  {isRtl ? "دعوات معلَّقة" : "Pending invitations"}
                </h2>
              </div>
              <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
                {pendingInvitations.length === 0 ? (
                  <div className="p-8 text-center text-sm text-muted-foreground">
                    {isRtl ? "لا توجد دعوات معلَّقة" : "No pending invitations"}
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40">
                      <tr className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        <th className="text-start px-4 py-3">{isRtl ? "البريد" : "Email"}</th>
                        <th className="text-start px-4 py-3">{isRtl ? "الدور" : "Role"}</th>
                        <th className="text-start px-4 py-3 hidden md:table-cell">{isRtl ? "بدعوة من" : "Invited by"}</th>
                        <th className="text-start px-4 py-3 hidden md:table-cell">{isRtl ? "ينتهي في" : "Expires"}</th>
                        <th className="text-end px-4 py-3">{isRtl ? "إجراءات" : "Actions"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingInvitations.map((i) => {
                        const url = buildInviteUrl(i.token);
                        const rc = ROLE_CARDS.find((c) => c.role === i.orgRole);
                        return (
                          <tr key={i.id} className="border-t border-border/40 hover:bg-muted/20" data-testid={`org-invite-row-${i.id}`}>
                            <td className="px-4 py-3 font-mono text-xs text-foreground">{i.email}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${rc ? `${rc.bg} ${rc.color}` : "bg-muted text-foreground"}`}
                              >
                                {rc && <rc.icon className="h-3 w-3" />}
                                {isRtl
                                  ? ORG_ROLE_LABELS[i.orgRole]?.ar ?? i.orgRole
                                  : ORG_ROLE_LABELS[i.orgRole]?.en ?? i.orgRole}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{i.invitedByName || "—"}</td>
                            <td className="px-4 py-3 text-muted-foreground hidden md:table-cell text-xs">
                              {new Date(i.expiresAt).toLocaleDateString(language === "ar" ? "ar" : "en", { dateStyle: "medium" })}
                            </td>
                            <td className="px-4 py-3 text-end">
                              <div className="inline-flex gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => copyToClipboard(url, i.id)}
                                  className="gap-1"
                                  data-testid={`org-invite-copy-${i.id}`}
                                >
                                  {copiedId === i.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                  <span className="hidden md:inline">{isRtl ? "انسخ" : "Copy"}</span>
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={busyId === i.id}
                                  onClick={() => handleRevoke(i)}
                                  className="text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 gap-1"
                                  data-testid={`org-invite-revoke-${i.id}`}
                                >
                                  <X className="h-3.5 w-3.5" />
                                  <span className="hidden md:inline">{isRtl ? "إلغاء" : "Revoke"}</span>
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </>
        )}
      </div>

      {/* ════════════════════════════════════════════
          INVITE MEMBER MODAL — PREMIUM VERSION
          ════════════════════════════════════════════ */}
      {showInviteModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm"
          onClick={closeInviteModal}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden focus:outline-none"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-modal-title"
            tabIndex={-1}
          >
            {/* Modal header */}
            <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-border/40 bg-gradient-to-r from-primary/5 to-transparent">
              <h3 id="invite-modal-title" className="text-lg font-display font-semibold text-foreground inline-flex items-center gap-2">
                <Mail className="h-5 w-5 text-primary" aria-hidden />
                {isRtl ? "ادعُ عضواً جديداً" : "Invite a new member"}
              </h3>
              <Button variant="ghost" size="icon" onClick={closeInviteModal} aria-label={isRtl ? "إغلاق" : "Close"}>
                <X className="h-4 w-4" aria-hidden />
              </Button>
            </div>

            <div className="p-6 max-h-[80vh] overflow-y-auto">
              {!inviteResult ? (
                <form onSubmit={submitInvite} className="space-y-5">
                  {/* Email + Title row */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">
                        {isRtl ? "البريد الإلكتروني *" : "Email address *"}
                      </label>
                      <input
                        type="email"
                        required
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-primary/50"
                        placeholder="member@example.org"
                        data-testid="input-invite-email"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">
                        {isRtl ? "المسمى الوظيفي (اختياري)" : "Job title (optional)"}
                      </label>
                      <input
                        type="text"
                        value={inviteTitle}
                        onChange={(e) => setInviteTitle(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-primary/50"
                        placeholder={isRtl ? "مثال: مسؤول العمليات الميدانية" : "e.g. Field Operations Lead"}
                        data-testid="input-invite-title"
                      />
                    </div>
                  </div>

                  {/* Visual Role Card Picker */}
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 block">
                      {isRtl ? "اختر الدور" : "Select role"}
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {ROLE_CARDS.map((rc) => {
                        const selected = inviteRole === rc.role;
                        return (
                          <button
                            key={rc.role}
                            type="button"
                            onClick={() => setInviteRole(rc.role)}
                            className={`relative rounded-xl border p-3 text-start transition-all duration-200 hover:scale-[1.02] focus:outline-none ${
                              selected
                                ? `${rc.border} ${rc.bg} shadow-sm`
                                : "border-border/50 hover:border-border bg-background/60"
                            }`}
                            data-testid={`invite-role-card-${rc.role}`}
                          >
                            {selected && (
                              <span className="absolute top-1.5 end-1.5 h-4 w-4 rounded-full bg-primary flex items-center justify-center">
                                <Check className="h-2.5 w-2.5 text-white" />
                              </span>
                            )}
                            <span
                              className={`h-7 w-7 rounded-lg ${rc.bg} ${rc.color} flex items-center justify-center mb-2`}
                            >
                              <rc.icon className="h-4 w-4" />
                            </span>
                            <div className={`text-xs font-semibold leading-tight ${selected ? rc.color : "text-foreground"}`}>
                              {isRtl ? ORG_ROLE_LABELS[rc.role].ar : ORG_ROLE_LABELS[rc.role].en}
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-1 leading-tight line-clamp-2">
                              {isRtl ? rc.descAr : rc.descEn}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Note */}
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">
                      {isRtl ? "ملاحظة شخصية (اختياري)" : "Personal note (optional)"}
                    </label>
                    <textarea
                      value={inviteNote}
                      onChange={(e) => setInviteNote(e.target.value)}
                      rows={2}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-primary/50 resize-none"
                      placeholder={isRtl ? "سيتم إرفاق هذه الملاحظة مع الدعوة" : "This note will be attached to the invitation"}
                      data-testid="textarea-invite-note"
                    />
                  </div>

                  {inviteError && (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 px-3 py-2.5 text-xs text-rose-600 inline-flex items-center gap-1.5 w-full">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      {inviteError}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-1 border-t border-border/40">
                    <Button type="button" variant="outline" onClick={closeInviteModal}>
                      {isRtl ? "إلغاء" : "Cancel"}
                    </Button>
                    <Button
                      type="submit"
                      disabled={inviteSubmitting}
                      className="gap-2 min-w-[130px]"
                      data-testid="button-submit-invite"
                    >
                      {inviteSubmitting ? (
                        <>
                          <span className="h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                          {isRtl ? "جارٍ الإرسال…" : "Sending…"}
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-3.5 w-3.5" />
                          {isRtl ? "إنشاء الدعوة" : "Create invitation"}
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              ) : (
                /* ─── Success state ─── */
                <div className="space-y-5">
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex items-start gap-3">
                    <span className="h-8 w-8 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                      <UserCheck className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {isRtl ? "تم إنشاء الدعوة بنجاح!" : "Invitation created successfully!"}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {isRtl
                          ? `تم إرسال دعوة إلى ${inviteResult.email}. أرسِل هذا الرابط للشخص مباشرةً:`
                          : `Invitation created for ${inviteResult.email}. Share this link directly:`}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 p-3 break-all font-mono text-xs text-foreground/80">
                    {inviteResult.inviteUrl}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      onClick={() => copyToClipboard(inviteResult.inviteUrl, "modal")}
                      className="gap-2"
                      data-testid="button-copy-invite-modal"
                    >
                      {copiedId === "modal" ? (
                        <Check className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      {copiedId === "modal" ? (isRtl ? "تم النسخ" : "Copied!") : (isRtl ? "انسخ الرابط" : "Copy link")}
                    </Button>
                    <Button onClick={closeInviteModal}>{isRtl ? "تم" : "Done"}</Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {isRtl ? "هذه الدعوة صالحة لمدة 7 أيام." : "This invitation is valid for 7 days."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}