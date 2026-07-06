import React, { useState, useEffect } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  KeyRound,
  ShieldCheck,
  UserCheck,
  ToggleLeft,
  XCircle,
  HelpCircle,
  Users,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface RoleDef {
  key: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
}

interface PermissionDef {
  key: string;
  nameEn: string;
  nameAr: string;
  category: string;
}

export const SYSTEM_ROLES: RoleDef[] = [
  { key: "super_admin", nameEn: "Super Admin", nameAr: "المدير العام", descriptionEn: "Platform owner with total rights over users, databases, audits, and settings.", descriptionAr: "مالك المنصة بصلاحيات كاملة للتحكم في الحسابات، قواعد البيانات، التدقيق والإعدادات." },
  { key: "org_admin", nameEn: "Organization Admin", nameAr: "مدير المنظمة", descriptionEn: "Manages team invites, billing, and organizational profile properties.", descriptionAr: "يدير دعوات الفريق، الاشتراكات والفوترة وخصائص ملف المنظمة التعريفي." },
  { key: "coordinator", nameEn: "Operations Coordinator", nameAr: "منسق العمليات", descriptionEn: "Approves building permits, coordinates aid distributions, and edits cases.", descriptionAr: "يعتمد تصاريح البناء، ينسق توزيع المساعدات وإدخال وتعديل الحالات." },
  { key: "accountant", nameEn: "Finance Accountant", nameAr: "المحاسب المالي", descriptionEn: "Records double-entry financial journals and generates balance sheets.", descriptionAr: "يسجل القيود المحاسبية اليومية المزدوجة ويولد التقارير والميزانيات المالية." },
  { key: "auditor", nameEn: "Donor Auditor", nameAr: "مدقق المانحين", descriptionEn: "Audits supply chain logs and reviews case validation audit trails.", descriptionAr: "يدقق سجلات سلاسل الإمداد ومكافحة التلاعب ويراجع صحة التحقق من الحالات." },
  { key: "field_responder", nameEn: "Field Responder", nameAr: "المستجيب الميداني", descriptionEn: "Submits local needs, reports incidents, and uploads documents in Gaza.", descriptionAr: "يدخل الاحتياجات الميدانية، يبلغ عن الأحداث الطارئة ويرفع الوثائق من غزة." },
  { key: "viewer", nameEn: "General Viewer", nameAr: "مشاهد عام", descriptionEn: "Read-only access to standard operational metrics and live indexes.", descriptionAr: "وصول للقراءة فقط للمؤشرات التشغيلية والتقارير العامة للخدمات." },
];

export const PERMISSIONS: PermissionDef[] = [
  { key: "users:read", nameEn: "View Staff & Users", nameAr: "عرض الموظفين والمستخدمين", category: "Users" },
  { key: "users:write", nameEn: "Manage Staff & Invites", nameAr: "إدارة الموظفين والدعوات", category: "Users" },
  { key: "cases:read", nameEn: "View Case Directory", nameAr: "عرض سجل الحالات", category: "Cases" },
  { key: "cases:write", nameEn: "Create & Edit Cases", nameAr: "إنشاء وتعديل الحالات", category: "Cases" },
  { key: "responders:read", nameEn: "View Humanitarian Agencies", nameAr: "عرض الوكالات الإغاثية", category: "Agencies" },
  { key: "responders:write", nameEn: "Manage Agency Details", nameAr: "إدارة بيانات الوكالات", category: "Agencies" },
  { key: "assignments:read", nameEn: "View Staff Assignments", nameAr: "عرض المهام والتكليفات", category: "Operations" },
  { key: "tasks:read", nameEn: "View Tasks & Communication", nameAr: "عرض المهام والتواصل", category: "Operations" },
  { key: "tasks:write", nameEn: "Manage Tasks & Comments", nameAr: "إدارة المهام والتعليقات", category: "Operations" },
  { key: "content:write", nameEn: "Publish & Edit Content", nameAr: "نشر وتعديل المحتوى", category: "Dashboard" },
  { key: "audit:read", nameEn: "Read Cryptographic Audits", nameAr: "عرض تدقيق الأمان المشفر", category: "Security" },
  { key: "diagnostics:read", nameEn: "Read System Diagnostics", nameAr: "عرض تشخيصات النظام", category: "Security" },
  { key: "dashboard:read", nameEn: "Access Dashboard Metrics", nameAr: "دخول مؤشرات لوحة التحكم", category: "Dashboard" },
];

// Initial default mapping of permissions
export const DEFAULT_PERMS: Record<string, string[]> = {
  super_admin: ["users:read", "users:write", "cases:read", "cases:write", "responders:read", "responders:write", "assignments:read", "content:write", "audit:read", "diagnostics:read", "dashboard:read", "tasks:read", "tasks:write"],
  org_admin: ["users:read", "users:write", "cases:read", "cases:write", "responders:read", "responders:write", "assignments:read", "content:write", "dashboard:read", "tasks:read", "tasks:write"],
  coordinator: ["cases:read", "cases:write", "responders:read", "assignments:read", "content:write", "dashboard:read", "tasks:read", "tasks:write"],
  accountant: ["cases:read", "dashboard:read", "tasks:read"],
  auditor: ["cases:read", "audit:read", "dashboard:read", "tasks:read"],
  field_responder: ["cases:read", "cases:write", "assignments:read", "dashboard:read", "tasks:read", "tasks:write"],
  viewer: ["dashboard:read", "tasks:read"],
};

export default function PermissionsSim() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();

  const [simRole, setSimRole] = useState<string>("");
  const [matrix, setMatrix] = useState<Record<string, string[]>>(() => {
    const saved = localStorage.getItem("rahma_sim_matrix");
    return saved ? JSON.parse(saved) : DEFAULT_PERMS;
  });

  const t = (ar: string, en: string) => (isRtl ? ar : en);

  // Load current simulation from localStorage
  useEffect(() => {
    const activeSim = localStorage.getItem("rahma_sim_role");
    if (activeSim) {
      setSimRole(activeSim);
    }
  }, []);

  // Save matrix locally
  const togglePermission = (roleKey: string, permKey: string) => {
    const updated = { ...matrix };
    const current = updated[roleKey] || [];
    
    if (current.includes(permKey)) {
      updated[roleKey] = current.filter((p) => p !== permKey);
    } else {
      updated[roleKey] = [...current, permKey];
    }
    
    setMatrix(updated);
    localStorage.setItem("rahma_sim_matrix", JSON.stringify(updated));

    // If currently simulating this role, update active permissions as well
    if (simRole === roleKey) {
      localStorage.setItem("rahma_sim_perms", JSON.stringify(updated[roleKey]));
    }

    toast({
      title: t("تم تحديث المصفوفة", "Matrix updated"),
      description: t(`تعديل الصلاحيات لـ ${roleKey}`, `Permissions customized for ${roleKey}`),
    });
  };

  // Turn Simulation ON
  const startSimulation = (roleKey: string) => {
    const rolePermissions = matrix[roleKey] || [];
    localStorage.setItem("rahma_sim_role", roleKey);
    localStorage.setItem("rahma_sim_perms", JSON.stringify(rolePermissions));
    setSimRole(roleKey);

    toast({
      title: t("تم تفعيل المحاكاة للموظف", "Simulation Active"),
      description: t(`أنت الآن تتصفح النظام بصلاحيات: ${roleKey}`, `You are now browsing the app as: ${roleKey}`),
    });

    // Refresh window to trigger the global interceptor in custom-fetch
    setTimeout(() => {
      window.location.reload();
    }, 800);
  };

  // Turn Simulation OFF
  const stopSimulation = () => {
    localStorage.removeItem("rahma_sim_role");
    localStorage.removeItem("rahma_sim_perms");
    setSimRole("");

    toast({
      title: t("تم إلغاء المحاكاة", "Simulation Ended"),
      description: t("تمت استعادة حسابك الإداري الأصلي بالكامل", "Reverted to your original account role settings"),
    });

    setTimeout(() => {
      window.location.reload();
    }, 800);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header Block */}
        <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-primary/8 via-background to-amber-500/5 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <KeyRound className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <span className="text-xs uppercase tracking-[0.18em] text-muted-foreground/80 font-semibold mb-1 block">
                  {t("لوحة صلاحيات الموظفين الشاملة", "Role-Based Access Controls")}
                </span>
                <h1 className="text-2xl md:text-3xl font-display font-semibold tracking-tight">
                  {t("إدارة الصلاحيات ومحاكاة الأدوار", "Permissions & Role Simulation")}
                </h1>
                <p className="text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
                  {t(
                    "نظام إدارة تحكم الموظفين الكامل. يمكنك محاكاة لوحات التحكم لجميع أدوار المؤسسة تلقائياً بنقرة واحدة لاختبار تجربة المستخدم والتحقق من أمن البيانات.",
                    "An enterprise access center to manage privileges and simulate exact employee views. Simply select a role below to simulate how the system appears under their restricted interface."
                  )}
                </p>
              </div>
            </div>
            {simRole && (
              <Button
                variant="destructive"
                onClick={stopSimulation}
                className="gap-1.5"
              >
                <XCircle className="h-4 w-4" />
                {t("إنهاء المحاكاة والعودة للأدمن", "Exit Simulation Mode")}
              </Button>
            )}
          </div>
        </div>

        {/* Quick stats — derived from the real role/permission source (never hardcoded) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: t("الأدوار", "Roles"), value: SYSTEM_ROLES.length, Icon: Users, color: "text-primary" },
            { label: t("الصلاحيات", "Permissions"), value: PERMISSIONS.length, Icon: ShieldCheck, color: "text-amber-500" },
            { label: t("فئات الصلاحيات", "Categories"), value: new Set(PERMISSIONS.map((p) => p.category)).size, Icon: KeyRound, color: "text-emerald-500" },
            { label: t("أدوار قابلة للمحاكاة", "Simulatable roles"), value: SYSTEM_ROLES.length, Icon: UserCheck, color: "text-purple-500" },
          ].map(({ label, value, Icon, color }) => (
            <div key={label} className="flex items-center gap-3 rounded-xl border border-border/60 bg-card p-4">
              <Icon className={`h-8 w-8 shrink-0 ${color}`} aria-hidden />
              <div>
                <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Warning Banner if simulating */}
        {simRole && (
          <Card className="border-amber-300 bg-amber-50 dark:bg-amber-950/20 shadow-sm animate-pulse">
            <CardContent className="p-4 flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-semibold">
                <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
                {t(
                  `وضعية المحاكاة نشطة حالياً: أنت تتصفح بصفتك [${simRole.toUpperCase()}]. تم تقييد/توسيع الشريط الجانبي والروابط لتطابق الصلاحيات.`,
                  `Simulation Active: You are viewing pages as [${simRole.toUpperCase()}]. Nav links and permissions are overridden.`
                )}
              </span>
              <Button size="sm" variant="outline" className="border-amber-400 text-amber-900 bg-amber-100 hover:bg-amber-200 text-[10px] h-7 px-2" onClick={stopSimulation}>
                {t("عودة للأدمن الأصلي", "Revert to Admin")}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* RBAC Control Grid */}
        <Card className="border-border/60 bg-card overflow-hidden">
          <CardHeader className="py-4 px-5 bg-muted/20 border-b border-border/40">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <ToggleLeft className="h-4 w-4 text-primary" />
              {t("مصفوفة صلاحيات أدوار الموظفين", "Role-Permission Allocation Matrix")}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table className="text-xs min-w-[800px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="ps-4 w-48">{t("صلاحيات البوابات", "Permissions Key / Role")}</TableHead>
                  {SYSTEM_ROLES.map((role) => (
                    <TableHead key={role.key} className="text-center font-semibold py-3">
                      <div>{isRtl ? role.nameAr : role.nameEn}</div>
                      <button
                        onClick={() => startSimulation(role.key)}
                        className={`mt-1.5 px-2 py-0.5 rounded text-[10px] font-medium border transition-colors inline-flex items-center gap-1 ${
                          simRole === role.key
                            ? "bg-amber-600 text-white border-amber-600"
                            : "bg-background border-border hover:border-primary text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <UserCheck className="h-3 w-3" />
                        {simRole === role.key ? t("نشط", "Active") : t("محاكاة", "Simulate")}
                      </button>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {PERMISSIONS.map((perm) => (
                  <TableRow key={perm.key} className="hover:bg-muted/10 border-t border-border/40">
                    <TableCell className="ps-4 py-3">
                      <span className="font-semibold block">{isRtl ? perm.nameAr : perm.nameEn}</span>
                      <span className="text-[10px] font-mono text-muted-foreground">{perm.key} · {perm.category}</span>
                    </TableCell>
                    {SYSTEM_ROLES.map((role) => {
                      const hasPerm = (matrix[role.key] || []).includes(perm.key);
                      return (
                        <TableCell key={role.key} className="text-center py-3">
                          <input
                            type="checkbox"
                            checked={hasPerm}
                            title={t(
                              `منح صلاحية "${perm.nameAr}" لدور "${role.nameAr}"`,
                              `Grant "${perm.nameEn}" to "${role.nameEn}"`
                            )}
                            onChange={() => togglePermission(role.key, perm.key)}
                            className="h-4 w-4 rounded border-border text-teal-600 focus:ring-teal-500 cursor-pointer transition-all duration-150 hover:scale-110"
                          />
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Info on Seeded Accounts */}
        <div className="grid gap-6 md:grid-cols-2">
          
          <Card className="border-border/60 bg-card">
            <CardHeader className="py-3 px-4 border-b border-border/40 bg-muted/10">
              <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                <Users className="h-4 w-4 text-teal-600" />
                {t("بيانات الموظفين والوكالات المحملة (Demo)", "Seeded Demo Accounts Directory")}
              </span>
            </CardHeader>
            <CardContent className="p-4 space-y-3 text-xs leading-relaxed">
              <p className="text-muted-foreground mb-2">
                {t(
                  "تأتي البيئة محملة بـ 7 حسابات تجريبية للمنظمات الرئيسية العاملة في غزة. كلمة مرور جميع هذه الحسابات المشتركة هي <username>@@ لتسجيل الدخول الفعلي:",
                  "The application is fully seeded with 7 demo accounts representing Gaza relief hubs. You can log in directly using the account name and password '<username>@@':"
                )}
              </p>
              <div className="space-y-2 font-mono text-[11px] bg-muted/20 p-3 rounded border border-border/40">
                <div>• <span className="font-bold">unrwa_coordinator</span> (Role: Coordinator - UNRWA)</div>
                <div>• <span className="font-bold">wfp_logistics</span> (Role: Coordinator - World Food Program)</div>
                <div>• <span className="font-bold">map_medical</span> (Role: Field Responder - Medical Aid for Palestinians)</div>
                <div>• <span className="font-bold">irw_auditor</span> (Role: Auditor - Islamic Relief Worldwide)</div>
                <div>• <span className="font-bold">super_admin</span> (Role: Super Admin - Rahma Care Owner)</div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card">
            <CardHeader className="py-3 px-4 border-b border-border/40 bg-muted/10">
              <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                <Unlock className="h-4 w-4 text-emerald-600" />
                {t("دليل استخدام المحاكاة في المبيعات والعروض", "Sales Pitch Simulation Tips")}
              </span>
            </CardHeader>
            <CardContent className="p-4 space-y-3.5 text-xs leading-relaxed">
              <div className="flex gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block text-foreground">{t("عرض لوحة المنسق", "Demonstrate Field Operations")}</span>
                  <p className="text-muted-foreground mt-0.5">{t("اختر محاكاة 'Operations Coordinator' لمشاهدة تصاريح البناء ومراحل التوزيع الجغرافي دون أي وصول لبيانات الفوترة والأكواد.", "Select 'Operations Coordinator' to demonstrate approval charts and permit processing without showing billing configurations.")}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block text-foreground">{t("عرض لوحة التدقيق المالي", "Demonstrate Audit & Finance")}</span>
                  <p className="text-muted-foreground mt-0.5">{t("اختر محاكاة 'Finance Accountant' للتركيز على القيود المحاسبية، وتوليد قائمة الأرباح والخسائر، وتفعيل التدقيق الرقمي الموثق.", "Select 'Finance Accountant' to focus on balanced transactions logs, Income Statements, and dynamic General Ledgers.")}</p>
                </div>
              </div>
            </CardContent>
          </Card>

        </div>
      </div>
    </DashboardLayout>
  );
}
