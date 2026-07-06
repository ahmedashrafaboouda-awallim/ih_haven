import React from "react";
import { Link, useLocation } from "wouter";
import { useLanguage } from "@/lib/i18n";
import { useGetMe, useLogout, useListCases } from "@workspace/api-client-react";
import {
  LayoutDashboard, FileText, Users, ClipboardList, ListChecks, LogOut, Globe, Menu,
  Handshake, ShieldCheck, UserCog, IdCard, Settings as SettingsIcon, FileBadge, Bell,
  KeyRound, Database, MapPin, Heart, Ambulance, Truck, Home, HandHeart, Network, Lock,
  AlertTriangle, HeartPulse, Megaphone, Newspaper, Sparkles, Radar, PenSquare, Building2,
  ShieldAlert, QrCode, Banknote, Fingerprint, MessageSquare, ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import RahmaMark from "@/components/brand/RahmaMark";
import RecentReviewActivity from "@/components/dashboard/RecentReviewActivity";

type NavSection = "operations" | "administration" | "account";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { t, language, setLanguage, isRtl } = useLanguage();
  const [location, setLocation] = useLocation();
  const { data: user, isLoading, error } = useGetMe();
  const logoutMut = useLogout();

  const [orgSlug, setOrgSlug] = React.useState<string | null>(null);
  const [orgData, setOrgData] = React.useState<any | null>(null);
  const [loadingOrg, setLoadingOrg] = React.useState(false);

  React.useEffect(() => {
    const match = location.match(/^\/org\/([^/]+)/);
    setOrgSlug(match ? match[1] : null);
  }, [location]);

  const apiBase = React.useMemo(() => {
    const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
    return `${base}/api`;
  }, []);

  React.useEffect(() => {
    if (!orgSlug) {
      setOrgData(null);
      // Reset colors
      document.documentElement.style.setProperty("--primary", "178 70% 22%");
      document.documentElement.style.setProperty("--ring", "178 70% 22%");
      document.documentElement.style.setProperty("--primary-foreground", "38 30% 97%");
      return;
    }
    let cancelled = false;
    setLoadingOrg(true);
    fetch(`${apiBase}/orgs/${encodeURIComponent(orgSlug)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load org");
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const org = data.organization;
        setOrgData(org);
        if (org && org.customTheme) {
          const primary = org.customTheme.primary;
          const primaryForeground = org.customTheme.primaryForeground;
          if (primary) {
            document.documentElement.style.setProperty("--primary", primary);
            document.documentElement.style.setProperty("--ring", primary);
          }
          if (primaryForeground) {
            document.documentElement.style.setProperty("--primary-foreground", primaryForeground);
          }
        }
      })
      .catch((err) => {
        console.warn("Layout failed to load org details:", err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingOrg(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orgSlug, apiBase]);

  React.useEffect(() => {
    if (isLoading) return;
    if (error) {
      const err = error as { status?: number; data?: { code?: string } };
      const code = err?.data?.code;
      if (code === "must_change_password") {
        setLocation("/change-password");
      } else {
        setLocation("/login");
      }
      return;
    }
    if (user?.mustChangePassword && location !== "/change-password") {
      setLocation("/change-password");
    }
  }, [isLoading, error, user, location, setLocation]);

  // IMPORTANT: every hook below must be called on every render — including
  // the initial loading render — otherwise React throws "Rendered more
  // hooks than during the previous render" the moment `useGetMe` resolves
  // and we skip the early `return null` further down. Before this was
  // reordered, any /dashboard/* page would crash on first paint for users
  // whose session resolved after the first commit.
  const perms = new Set(user?.permissions ?? []);
  const can = (p: string) => perms.has(p);
  const canReadCases = perms.has("cases:read");

  // Sidebar badge for /dashboard/queue — counts cases that the queue page
  // would actually surface as "waiting for me" (any status other than
  // completed/closed/cancelled/declined). React Query reuses this fetch
  // with the StaffQueue page when present, so this is essentially free
  // for navigation. We never block render on it: while loading, the badge
  // is simply not shown.
  //
  // Cast through `any` only because the generated `UseQueryOptions` type
  // pedantically requires queryKey, but the underlying hook fills it from
  // its own `getListCasesQueryOptions(...)` builder. Keeping the runtime
  // shape minimal (just `enabled`) matches every other call site here.
  // We pass limit:100 to mirror what StaffQueue itself fetches, so React
  // Query reuses the cache between this badge and the queue page.
  const { data: queueCasesRaw } = useListCases(
    { limit: 100 as any } as any,
    { query: { enabled: canReadCases } as any },
  );
  const queueWaitingCount = React.useMemo(() => {
    // The generated client returns `CasesListResponse` ({ cases, total, ... })
    // for the paginated path, but a few historical callers normalize it to
    // a bare array. Tolerate both shapes here so the badge is correct in
    // either case rather than silently zero.
    const raw =
      (queueCasesRaw as any)?.cases ??
      (Array.isArray(queueCasesRaw) ? (queueCasesRaw as any[]) : []);
    if (!Array.isArray(raw)) return 0;
    const closed = new Set(["completed", "closed", "cancelled", "declined", "rejected"]);
    return (raw as Array<{ status?: string | null }>).filter(
      (c) => !closed.has(String(c.status ?? "").toLowerCase()),
    ).length;
  }, [queueCasesRaw]);

  const orgNavItems: Array<{
    href: string; label: string; icon: typeof LayoutDashboard;
    section: NavSection; badgeCounter?: "queue"; staticBadge?: string;
  }> = React.useMemo(() => {
    if (!orgSlug) return [];
    return [
      { href: `/org/${orgSlug}/admin`, label: isRtl ? "لوحة تحكم المنظمة" : "Org Overview", icon: LayoutDashboard, section: "operations" as const },
      { href: `/org/${orgSlug}/admin/workspaces`, label: isRtl ? "مساحات العمل والتواصل" : "Workspace OS", icon: MessageSquare, section: "operations" as const },
      { href: `/org/${orgSlug}/admin/staff`, label: isRtl ? "صلاحيات وبصمة الموظفين" : "Permissions & Attendance", icon: Fingerprint, section: "operations" as const },
      { href: `/org/${orgSlug}/admin/team`, label: isRtl ? "أعضاء الفريق والدعوات" : "Manage Team", icon: Users, section: "operations" as const },
      { href: `/org/${orgSlug}/admin/profile`, label: isRtl ? "الملف التعريفي والهوية" : "Profile & Branding", icon: Building2, section: "administration" as const },
      { href: `/org/${orgSlug}/admin/developer`, label: isRtl ? "ربط الموقع والمطورين" : "Developer Portal", icon: KeyRound, section: "administration" as const },
      { href: `/org/${orgSlug}/admin/billing`, label: isRtl ? "الخطط والفوترة" : "Billing & Plans", icon: Banknote, section: "administration" as const },
      { href: "/dashboard", label: isRtl ? "الخروج للوحة العامة" : "Exit Org Portal", icon: ArrowLeft, section: "account" as const },
    ];
  }, [orgSlug, isRtl]);

  // Now safe to early-return: every hook above is unconditional.
  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex items-center gap-3 text-muted-foreground">
        <span className="rc-dots" aria-hidden><span /><span /><span /></span>
        <span className="text-sm">{isRtl ? "جارٍ التحميل" : "Loading"}</span>
      </div>
    </div>
  );
  if (!user) return null;

  const toggleLang = () => setLanguage(language === "en" ? "ar" : "en");

  const handleLogout = () => {
    logoutMut.mutate(undefined, {
      onSuccess: () => {
        localStorage.removeItem("rahma_token");
        setLocation("/");
      },
    });
  };

  const isOwnerScoped = user.role === "org_admin" || user.role === "volunteer_coordinator";

  const allItems: Array<{
    href: string; label: string; icon: typeof LayoutDashboard;
    perm: string; show: boolean; section: NavSection;
    badgeCounter?: "queue";
    staticBadge?: string;
  }> = [
    { href: "/dashboard", label: t("dashboard.overview"), icon: LayoutDashboard, perm: "dashboard:read", show: true, section: "operations" },
    { href: "/gov/dashboard", label: isRtl ? "البوابة الحكومية السيادية" : "Sovereign Government Hub", icon: Building2, perm: "dashboard:read", show: true, section: "operations" },
    { href: "/dashboard/command", label: isRtl ? "غُرفة العَمَليّات" : "Command center", icon: Radar, perm: "users:read", show: user.role === "super_admin", section: "operations" },
    { href: "/dashboard/super-admin", label: isRtl ? "تَحكّم المنصّة" : "Super admin", icon: ShieldAlert, perm: "users:read", show: user.role === "super_admin", section: "administration" },
    { href: "/dashboard/permissions-sim", label: isRtl ? "الصلاحيات والتحكم" : "Permissions Sim", icon: KeyRound, perm: "dashboard:read", show: true, section: "administration", staticBadge: isRtl ? "مهم" : "Key" },
    { href: "/dashboard/queue", label: isRtl ? "في انتِظار إِجراء" : "Waiting for me", icon: ClipboardList, perm: "cases:read", show: true, section: "operations", badgeCounter: "queue" as const },
    { href: "/dashboard/data-center", label: isRtl ? "مركز البيانات (إكسل)" : "Spreadsheet Data Center", icon: Database, perm: "dashboard:read", show: true, section: "operations" },
    { href: "/dashboard/accounting", label: isRtl ? "المحاسبة والمالية" : "Accounting & Finance", icon: Banknote, perm: "dashboard:read", show: true, section: "operations" },
    { href: "/dashboard/reports", label: isRtl ? "التقارير التنفيذية" : "Executive Reports", icon: FileText, perm: "dashboard:read", show: true, section: "operations" },
    { href: "/dashboard/ather-ai", label: isRtl ? "أثير AI للتقارير" : "Ather AI Reports", icon: Sparkles, perm: "dashboard:read", show: true, section: "operations" },
    { href: "/dashboard/dawri-scanner", label: isRtl ? "ماسح الطوابير" : "Dawri Scanner", icon: QrCode, perm: "cases:read", show: true, section: "operations" },
    { href: "/dashboard/cases", label: t("dashboard.cases"), icon: FileText, perm: "cases:read", show: true, section: "operations" },
    { href: "/dashboard/responders", label: t("dashboard.responders"), icon: Users, perm: "responders:read", show: true, section: "operations" },
    { href: "/dashboard/assignments", label: t("dashboard.assignments"), icon: ClipboardList, perm: "assignments:read", show: true, section: "operations" },
    { href: "/dashboard/tasks", label: isRtl ? "المهام والتواصل" : "Tasks & Comms", icon: ListChecks, perm: "tasks:read", show: true, section: "operations" },
    { href: "/dashboard/my-listing", label: t("my_listing.nav"), icon: IdCard, perm: "responders:write", show: isOwnerScoped, section: "operations" },
    { href: "/dashboard/my-documents", label: isRtl ? "مستنداتي" : "My Documents", icon: FileBadge, perm: "dashboard:read", show: isOwnerScoped, section: "operations" },
    { href: "/dashboard/my-appeals", label: isRtl ? "مناشداتي" : "My Appeals", icon: Megaphone, perm: "responders:write", show: isOwnerScoped, section: "operations" },
    { href: "/dashboard/my-families", label: isRtl ? "عائلاتي للكفالة" : "My Families", icon: Heart, perm: "responders:write", show: isOwnerScoped, section: "operations" },
    { href: "/dashboard/partnerships", label: isRtl ? "الشراكات" : "Partnerships", icon: Handshake, perm: "partnerships:read", show: true, section: "administration" },
    { href: "/dashboard/appeals", label: isRtl ? "مراجعة المناشدات" : "Appeals review", icon: Megaphone, perm: "partnerships:read", show: true, section: "administration" },
    { href: "/dashboard/families", label: isRtl ? "مراجعة الكفالات" : "Family Sponsorships", icon: Heart, perm: "partnerships:read", show: true, section: "administration" },
    { href: "/dashboard/content", label: isRtl ? "لَوحة المحتوى" : "Content Hub", icon: PenSquare, perm: "content:write", show: true, section: "administration" },
    { href: "/dashboard/my-orgs", label: isRtl ? "مُنظَّماتي" : "My Organizations", icon: Building2, perm: "dashboard:read", show: true, section: "operations" },
    { href: "/dashboard/daily-briefs", label: isRtl ? "يَوْميّات غزّة" : "Daily Briefs", icon: Newspaper, perm: "partnerships:read", show: true, section: "administration" },
    { href: "/dashboard/letters", label: isRtl ? "رَسائل إلى غَزّة" : "Letters to Gaza", icon: Megaphone, perm: "partnerships:read", show: true, section: "administration" },
    { href: "/dashboard/voices", label: isRtl ? "أَصوات مِن غَزّة" : "Voices from Gaza", icon: Megaphone, perm: "partnerships:read", show: true, section: "administration" },
    { href: "/dashboard/my-voices", label: isRtl ? "شَهاداتي" : "My Voices", icon: Megaphone, perm: "responders:write", show: isOwnerScoped, section: "operations" },
    { href: "/dashboard/bridges", label: isRtl ? "جُسور التَضامُن" : "Solidarity Bridges", icon: Megaphone, perm: "partnerships:read", show: true, section: "administration" },
    { href: "/dashboard/users", label: isRtl ? "المستخدمون" : "Users", icon: UserCog, perm: "users:read", show: true, section: "administration" },
    { href: "/dashboard/audit", label: isRtl ? "سجل التدقيق" : "Audit Log", icon: ShieldCheck, perm: "audit:read", show: true, section: "administration" },
    { href: "/dashboard/diagnostics", label: isRtl ? "تشخيص النظام" : "System Diagnostics", icon: Database, perm: "diagnostics:read", show: true, section: "administration" },
    { href: "/dashboard/ai-assistant", label: isRtl ? "مُساعِد الطاقِم" : "Staff Copilot", icon: Sparkles, perm: "dashboard:read", show: !["applicant", "donor_viewer"].includes(user.role), section: "administration" },
    { href: "/dashboard/locations", label: isRtl ? "دليل الخدمات الحيّة" : "Live Services", icon: MapPin, perm: "responders:write", show: true, section: "administration" },
    { href: "/dashboard/medical-evacuations", label: isRtl ? "الإخلاء الطبّي" : "Medical Evacuations", icon: Ambulance, perm: "users:read", show: true, section: "operations" },
    { href: "/dashboard/shelters", label: isRtl ? "الملاجئ" : "Shelters", icon: Home, perm: "users:read", show: true, section: "operations" },
    { href: "/dashboard/needs", label: isRtl ? "احتياجات العائلات" : "Family Needs", icon: HandHeart, perm: "users:read", show: true, section: "operations" },
    { href: "/dashboard/distributions", label: isRtl ? "قوافل الإغاثة" : "Aid Convoys", icon: Truck, perm: "users:read", show: true, section: "operations" },
    { href: "/dashboard/shifts", label: isRtl ? "نوبات تطوّعية" : "Volunteer Shifts", icon: Users, perm: "users:read", show: true, section: "operations" },
    { href: "/dashboard/matches", label: isRtl ? "اقتراحات المطابقة" : "Match suggestions", icon: Network, perm: "users:read", show: true, section: "operations" },
    { href: "/dashboard/incidents", label: isRtl ? "البلاغات الميدانية" : "Field Incidents", icon: AlertTriangle, perm: "users:read", show: true, section: "operations" },
    { href: "/dashboard/mental-health", label: isRtl ? "الدعم النفسي" : "Mental Health", icon: HeartPulse, perm: "users:read", show: true, section: "operations" },
    { href: "/dashboard/vault", label: isRtl ? "خزنة الوثائق" : "Document Vault", icon: Lock, perm: "users:read", show: true, section: "operations" },
    { href: "/dashboard/martyrs", label: isRtl ? "سجلّ الشهداء" : "Martyrs Registry", icon: Heart, perm: "users:read", show: true, section: "administration" },
    { href: "/dashboard/settings", label: isRtl ? "الإعدادات" : "Settings", icon: Bell, perm: "dashboard:read", show: true, section: "administration" },
    { href: "/dashboard/account", label: isRtl ? "إعدادات الحساب" : "Account Settings", icon: SettingsIcon, perm: "dashboard:read", show: true, section: "account" },
  ];



  const navItems = orgSlug ? orgNavItems : allItems.filter((i) => i.show && can(i.perm));

  const sectionLabels: Record<NavSection, string> = {
    operations: isRtl ? "العمليات" : "Operations",
    administration: isRtl ? "الإدارة" : "Administration",
    account: isRtl ? "الحساب" : "Account",
  };

  const grouped: Record<NavSection, typeof navItems> = {
    operations: [],
    administration: [],
    account: [],
  };
  navItems.forEach((it) => grouped[it.section].push(it));

  const initials = (user.name || user.email || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("") || "?";

  const roleLabel = (() => {
    const r = user.role;
    if (!r) return "";
    return r.replace(/_/g, " ");
  })();

  // Derive current page label for the top bar.
  const currentItem = navItems.find(
    (it) => location === it.href || (it.href !== "/dashboard" && location.startsWith(it.href))
  );
  const currentLabel = currentItem?.label
    ?? (location === "/change-password" ? (isRtl ? "تغيير كلمة المرور" : "Change Password") : (isRtl ? "لوحة التحكم" : "Dashboard"));

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* ── Sidebar Header ── */}
      <div className="px-4 pt-5 pb-4 border-b border-border/50">
        {orgData ? (
          // Org Portal header — premium branding strip
          <div className="flex flex-col gap-3">
            <Link href={`/org/${orgData.slug}/admin`} className="flex items-center gap-3 group">
              <div className="relative shrink-0">
                <div className="h-10 w-10 rounded-xl border border-primary/20 bg-muted overflow-hidden flex items-center justify-center shadow-sm transition-all group-hover:shadow-md group-hover:border-primary/40">
                  {orgData.logoUrl ? (
                    <img src={orgData.logoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Building2 className="h-5 w-5 text-primary" />
                  )}
                </div>
                {/* Live dot */}
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 border-2 border-card" aria-hidden />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold font-display text-foreground truncate leading-tight group-hover:text-primary transition-colors">
                  {isRtl ? orgData.nameAr || orgData.nameEn : orgData.nameEn || orgData.nameAr}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-500 mt-0.5">
                  {isRtl ? "بَوّابة شريك إغاثي" : "NGO Partner Portal"}
                </div>
              </div>
            </Link>
            {/* Org slug pill */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-muted/50 border border-border/50 w-fit">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-mono text-[10px] text-muted-foreground">{orgData.slug}</span>
            </div>
          </div>
        ) : (
          // Platform header
          <>
            <Link href="/" className="inline-flex items-center gap-2.5 group">
              <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center transition-all group-hover:bg-primary/20 group-hover:shadow-sm">
                <RahmaMark className="h-6 w-6 text-primary" />
              </div>
              <div>
                <div className="font-display text-base font-bold text-foreground tracking-tight leading-tight">
                  {t("app.name")}
                </div>
                <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70 font-medium">
                  {isRtl ? "وَحدة التحكّم" : "Control Center"}
                </div>
              </div>
            </Link>
          </>
        )}
      </div>

      <nav className="flex-1 min-h-0 px-3 py-4 overflow-y-auto overscroll-contain">
        {(Object.keys(grouped) as NavSection[]).map((section) => {
          const items = grouped[section];
          if (items.length === 0) return null;
          return (
            <div key={section} className="mb-5 last:mb-0">
              <div className="px-3 mb-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
                {sectionLabels[section]}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const isActive = location === item.href || (item.href !== "/dashboard" && location.startsWith(item.href));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={`group relative flex items-center gap-3 px-3 py-2 rounded-md text-[13.5px] transition-all duration-150 ${
                        isActive
                          ? "bg-primary/10 text-primary font-medium"
                          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                      }`}
                    >
                      <span
                        className={`absolute inset-y-1.5 start-0 w-[2.5px] rounded-full bg-primary transition-opacity ${
                          isActive ? "opacity-100" : "opacity-0"
                        }`}
                        aria-hidden
                      />
                      <item.icon className={`h-4 w-4 shrink-0 ${isActive ? "text-primary" : ""}`} />
                      <span className="truncate">{item.label}</span>
                      {item.badgeCounter === "queue" && queueWaitingCount > 0 && (
                        <span
                          className={`ms-auto inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full text-[10.5px] font-semibold tabular-nums ${
                            isActive
                              ? "bg-primary text-primary-foreground"
                              : "bg-primary/15 text-primary"
                          }`}
                          aria-label={isRtl ? `${queueWaitingCount} حالة بِانتِظار إِجراء` : `${queueWaitingCount} cases waiting`}
                          data-testid="sidebar-queue-badge"
                        >
                          {queueWaitingCount > 99 ? "99+" : queueWaitingCount}
                        </span>
                      )}
                      {item.staticBadge && (
                        <span className="ms-auto inline-flex items-center rounded-full bg-primary/15 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-primary">
                          {item.staticBadge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* ── Sidebar Footer: User Panel ── */}
      <div className="border-t border-border/50 p-3 space-y-2">
        {/* User identity */}
        <div className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-muted/40 transition-colors cursor-default">
          <div className="relative shrink-0">
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-primary/20 to-primary/5 text-primary flex items-center justify-center text-sm font-bold border border-primary/20">
              {initials}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-card" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-foreground truncate">{user.name}</div>
            <div className="text-[10.5px] text-muted-foreground truncate font-mono" dir="ltr">{user.email}</div>
          </div>
        </div>

        {/* Role badge */}
        <div className="px-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-muted/60 border border-border/50 rounded-full px-2.5 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {roleLabel}
          </span>
        </div>

        <Link
          href="/change-password"
          className="flex items-center gap-2 px-3 py-1.5 text-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-lg transition-colors"
        >
          <KeyRound className="h-3.5 w-3.5" />
          {isRtl ? "تغيير كلمة المرور" : "Change password"}
        </Link>
        <Button variant="outline" size="sm" className="w-full justify-start gap-2 h-9 hover:bg-rose-500/5 hover:text-rose-600 hover:border-rose-500/30 transition-colors" onClick={handleLogout}>
          <LogOut className="h-4 w-4" />
          {t("dashboard.logout")}
        </Button>
      </div>
    </div>
  );

  const simRole = typeof window !== "undefined" ? localStorage.getItem("rahma_sim_role") : null;
  const exitSimulation = () => {
    localStorage.removeItem("rahma_sim_role");
    localStorage.removeItem("rahma_sim_perms");
    window.location.reload();
  };

  return (
    <div className="flex flex-col min-h-screen bg-muted/30">
      {simRole && (
        <div className="bg-amber-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between shadow z-50 sticky top-0">
          <span className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-white animate-pulse" />
            {isRtl
              ? `وضعية المحاكاة نشطة: أنت تعرض النظام بصفتك [${simRole.toUpperCase()}].`
              : `Simulation Active: Viewing system pages as employee role [${simRole.toUpperCase()}].`}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="border-white text-white bg-transparent hover:bg-white/10 text-[10px] h-6 px-2.5"
            onClick={exitSimulation}
          >
            {isRtl ? "إنهاء المحاكاة" : "Exit Simulation"}
          </Button>
        </div>
      )}
      <div className="flex flex-1 min-h-0">
        <aside className="hidden md:block w-64 border-e border-border/60 bg-card shrink-0 h-screen sticky top-0">
          <SidebarContent />
        </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile header */}
        <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 border-b border-border/60 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/70">
          {orgData ? (
            <Link href={`/org/${orgData.slug}/admin`} className="inline-flex items-center gap-2">
              {orgData.logoUrl ? (
                <img src={orgData.logoUrl} alt="" className="h-6 w-6 rounded object-cover bg-muted shrink-0" />
              ) : (
                <Building2 className="h-6 w-6 text-primary" />
              )}
              <span className="font-display text-sm font-semibold text-foreground truncate max-w-[150px]">
                {isRtl ? orgData.nameAr || orgData.nameEn : orgData.nameEn || orgData.nameAr}
              </span>
            </Link>
          ) : (
            <Link href="/" className="inline-flex items-center gap-2">
              <RahmaMark className="h-6 w-6 text-primary" />
              <span className="font-display text-base font-semibold text-foreground">{t("app.name")}</span>
            </Link>
          )}
          <div className="flex items-center gap-1.5">
            {can("users:read") && <RecentReviewActivity />}
            <Button variant="ghost" size="icon" onClick={toggleLang} aria-label={isRtl ? "تبديل اللغة" : "Toggle language"}>
              <Globe className="h-5 w-5" />
            </Button>
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon"><Menu className="h-5 w-5" /></Button>
              </SheetTrigger>
              <SheetContent side={isRtl ? "right" : "left"} className="p-0 w-72">
                <SheetTitle className="sr-only">{isRtl ? "قائِمة التَّحَكُّم" : "Control menu"}</SheetTitle>
                <SheetDescription className="sr-only">
                  {isRtl ? "قائِمة لَوحة التَّحَكُّم لِلوُصول لِكُلّ الأَقسام" : "Dashboard navigation for all sections"}
                </SheetDescription>
                <SidebarContent />
              </SheetContent>
            </Sheet>
          </div>
        </header>

        {/* ── Desktop Top Bar ── */}
        <header className="hidden md:flex sticky top-0 z-20 items-center justify-between gap-4 h-14 px-6 lg:px-8 border-b border-border/50 bg-background/90 backdrop-blur-xl supports-[backdrop-filter]:bg-background/75 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            {/* Breadcrumb current page */}
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground/60">
              {isRtl ? "الصفحة" : "Page"}
            </span>
            <span className="text-[10px] text-muted-foreground/50">›</span>
            <span className="text-sm font-semibold text-foreground truncate">{currentLabel}</span>
            {/* Org badge in top bar when in org mode */}
            {orgData && (
              <span className="hidden lg:inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary/80 bg-primary/8 border border-primary/15 rounded-full px-2.5 py-1 ms-1">
                <Building2 className="h-3 w-3" />
                {isRtl ? orgData.nameAr || orgData.nameEn : orgData.nameEn || orgData.nameAr}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {/* System status */}
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 bg-emerald-500/8 border border-emerald-500/15 rounded-full px-3 py-1">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              {isRtl ? "نظام يعمل — 99.8%" : "System Live — 99.8%"}
            </span>
            {can("users:read") && <RecentReviewActivity />}
            <Button variant="ghost" size="sm" onClick={toggleLang} className="gap-1.5 h-8 text-xs font-semibold border border-border/50 hover:border-primary/30">
              <Globe className="h-3.5 w-3.5" />
              {language.toUpperCase()}
            </Button>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 md:p-8 lg:p-10 focus:outline-none">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
      </div>
    </div>
  );
}
