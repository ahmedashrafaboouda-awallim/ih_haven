import React from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useGetMe } from "@workspace/api-client-react";
import {
  ShieldAlert,
  Sparkles,
  Settings,
  ShieldCheck,
  Building2,
  Users,
  LayoutGrid,
  Zap,
  Globe,
  Sliders,
  CheckCircle,
  XCircle,
  TrendingUp,
  Loader2,
  ArrowRight,
  ArrowLeft,
  Info,
} from "lucide-react";

type PlatformOrg = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  subscriptionTier: string;
  verificationStatus: string;
  isActive: boolean;
  workspacesCount: number;
  membersCount: number;
};

type DbFeature = {
  id: string;
  tier: string;
  featureKey: string;
  featureNameAr: string;
  featureNameEn: string;
  isEnabled: boolean;
  limitValue: number;
};

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const TIERS = [
  "initiator",
  "verified_initiator",
  "local_org",
  "national_ngo",
  "international",
  "sovereign",
];

const FEATURES_LIST = [
  { key: "workspace_creation", nameAr: "إنشاء مساحات العمل والأقسام", nameEn: "Workspace Creation & Departments" },
  { key: "employee_management", nameAr: "إدارة الموظفين والفرق المتقدمة", nameEn: "Advanced Employee Management" },
  { key: "goals_tracking", nameAr: "تتبع الأهداف والـ KPIs", nameEn: "Goal Tracking & KPIs" },
  { key: "ai_assistant", nameAr: "مساعد الذكاء الاصطناعي أثير Ather-AI", nameEn: "Ather-AI Copilot" },
  { key: "custom_branding", nameAr: "تخصيص الهوية واللوغو الخاص", nameEn: "Custom Branding & Branding Profiles" },
];

export default function PlatformPlansConsole() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const { data: me, isLoading: meLoading } = useGetMe();

  const [orgs, setOrgs] = React.useState<PlatformOrg[]>([]);
  const [dbFeatures, setDbFeatures] = React.useState<DbFeature[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Override State
  const [selectedOrg, setSelectedOrg] = React.useState<PlatformOrg | null>(null);
  const [targetTier, setTargetTier] = React.useState("initiator");
  const [submittingTier, setSubmittingTier] = React.useState(false);

  // Active Tab
  const [activeTab, setActiveTab] = React.useState<"orgs" | "matrix">("orgs");

  const isSuper = me?.role === "super_admin";

  const reloadData = React.useCallback(async () => {
    if (!isSuper) return;
    setLoading(true);
    try {
      const headers = getAuthHeader();
      const [oRes, fRes] = await Promise.all([
        fetch(`${apiBase}/super/orgs`, { headers }),
        fetch(`${apiBase}/super/plans`, { headers }),
      ]);

      if (oRes.ok) {
        const data = await oRes.json();
        setOrgs(data.organizations ?? []);
      }
      if (fRes.ok) {
        const data = await fRes.json();
        setDbFeatures(data.planFeatures ?? []);
      }
    } catch (err) {
      console.error("Failed to load super admin plan data", err);
    } finally {
      setLoading(false);
    }
  }, [isSuper]);

  React.useEffect(() => {
    if (isSuper) {
      void reloadData();
    }
  }, [isSuper, reloadData]);

  // Modal a11y: Escape closes the edit-tier modal.
  React.useEffect(() => {
    if (!selectedOrg) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedOrg(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedOrg]);

  // Handle forcing / overriding organization subscription tier
  async function handleForceTier(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrg) return;
    setSubmittingTier(true);

    try {
      const r = await fetch(`${apiBase}/super/orgs/${encodeURIComponent(selectedOrg.slug)}/tier`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({ subscriptionTier: targetTier }),
      });

      if (r.ok) {
        toast({
          title: isRtl ? "تمت ترقية/تعديل الباقة للمؤسسة" : "Organization plan updated successfully",
          description: isRtl 
            ? `تم تعديل باقة (${selectedOrg.nameAr}) إلى ${targetTier} بنجاح`
            : `Updated (${selectedOrg.nameEn}) plan to ${targetTier}`,
        });
        setSelectedOrg(null);
        await reloadData();
      } else {
        toast({
          title: isRtl ? "فشل التحديث" : "Failed to update",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: isRtl ? "خطأ شبكة" : "Network error",
        variant: "destructive",
      });
    } finally {
      setSubmittingTier(false);
    }
  }

  // Handle toggling plan feature flag
  async function handleToggleFeature(tier: string, featureKey: string, nameAr: string, nameEn: string, currentVal: boolean) {
    const nextVal = !currentVal;
    setBusyId(`${tier}-${featureKey}`);
    try {
      const r = await fetch(`${apiBase}/super/plans/features`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({
          tier,
          featureKey,
          featureNameAr: nameAr,
          featureNameEn: nameEn,
          isEnabled: nextVal,
          limitValue: -1,
        }),
      });

      if (r.ok) {
        toast({
          title: isRtl ? "تم تحديث صلاحية الميزة" : "Feature permission updated",
          description: `${tier} -> ${featureKey} -> ${nextVal ? "ON" : "OFF"}`,
        });
        await reloadData();
      } else {
        toast({
          title: isRtl ? "فشل الحفظ" : "Failed to save",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: isRtl ? "خطأ في الاتصال بالخادم" : "Connection error",
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  }

  // Function to resolve state of feature for a tier (default + DB overrides)
  function getFeatureState(tier: string, featureKey: string): { enabled: boolean; isOverridden: boolean } {
    const override = dbFeatures.find((f) => f.tier === tier && f.featureKey === featureKey);
    if (override) {
      return { enabled: override.isEnabled, isOverridden: true };
    }
    
    // Fallback to default presets
    let defaultVal = true;
    if (featureKey === "workspace_creation") {
      defaultVal = tier !== "initiator";
    } else if (featureKey === "goals_tracking") {
      defaultVal = tier !== "initiator";
    } else if (featureKey === "ai_assistant") {
      defaultVal = ["national_ngo", "international", "sovereign"].includes(tier);
    } else if (featureKey === "custom_branding") {
      defaultVal = ["international", "sovereign"].includes(tier);
    }

    return { enabled: defaultVal, isOverridden: false };
  }

  if (meLoading) {
    return (
      <DashboardLayout>
        <div className="rounded-xl border border-border/60 bg-card p-12 text-center text-sm text-muted-foreground">
          {isRtl ? "جارٍ التَحقّق…" : "Checking access…"}
        </div>
      </DashboardLayout>
    );
  }

  if (!isSuper) {
    return (
      <DashboardLayout>
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-10 text-center" data-testid="super-admin-forbidden">
          <ShieldAlert className="h-10 w-10 text-rose-500 mx-auto mb-3" />
          <h1 className="text-xl font-display font-semibold text-foreground">
            {isRtl ? "هذه الصَفحة مَحجوزة للسوبَر أَدمِن فَقَط" : "Super admins only"}
          </h1>
          <Link href="/dashboard" className="inline-block mt-4 text-sm text-primary hover:underline">
            {isRtl ? "العَودة للوحة التَحكّم" : "Back to dashboard"}
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6" dir={isRtl ? "rtl" : "ltr"}>
        {/* Spinner */}
        {loading && (
          <div className="rc-spinner-container">
            <div className="rc-spinner" />
            <p className="rc-spinner-text">{isRtl ? "جاري تحميل البيانات..." : "Loading platform catalog..."}</p>
          </div>
        )}

        {/* Premium Banner */}
        <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-rose-500/10 via-background to-amber-500/5 p-6 shadow-xl backdrop-blur-md">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-xl bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0">
                <Sliders className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xs uppercase tracking-[0.2em] text-rose-500 font-semibold mb-1">
                  {isRtl ? "إعدادات المنصة المتقدمة" : "Platform Orchestration"}
                </div>
                <h1 className="text-2xl md:text-3xl font-display font-semibold text-foreground tracking-tight">
                  {isRtl ? "إدارة خطط الاشتراكات والمميزات" : "Plan Packages & Feature Matrix"}
                </h1>
                <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
                  {isRtl
                    ? "بصفتك مالك المنصة، يمكنك تعديل باقات الاشتراكات، قفل أو فتح المميزات (مثل مساحات العمل والمساعد أثير الذكي) للخطط، وترقية وتعديل اشتراكات المؤسسات يدوياً."
                    : "As the platform owner, customize subscription packages, enable/disable features (like spaces or Ather-AI) for plan tiers, and force-upgrade organization subscriptions."}
                </p>
              </div>
            </div>

            <Link href="/dashboard/super-admin">
              <Button variant="outline" size="sm" className="gap-1.5 h-10 border-border/80">
                <ArrowLeft className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} />
                {isRtl ? "لوحة التحكم الرئيسية" : "Back to Super Console"}
              </Button>
            </Link>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-border/40 gap-6">
          <button
            onClick={() => setActiveTab("orgs")}
            className={`pb-3 text-sm font-semibold tracking-wide border-b-2 transition-all ${
              activeTab === "orgs"
                ? "border-rose-500 text-rose-600"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {isRtl ? "فرز اشتراكات المنظمات" : "Organizations & Subscriptions"}
          </button>
          <button
            onClick={() => setActiveTab("matrix")}
            className={`pb-3 text-sm font-semibold tracking-wide border-b-2 transition-all ${
              activeTab === "matrix"
                ? "border-rose-500 text-rose-600"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {isRtl ? "تخصيص مميزات الباقات" : "Granular Feature Matrix"}
          </button>
        </div>

        {/* Tab 1: Organization Directory & Force Tier */}
        {!loading && activeTab === "orgs" && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
              {isRtl ? "دليل اشتراكات المنظمات" : "Organization Workspace Directory"}
            </h2>

            <div className="rounded-xl border border-border/60 bg-card overflow-hidden shadow-lg">
              {orgs.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  {isRtl ? "لا توجد منظمات مسجلة حالياً" : "No registered organizations found"}
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-muted/40">
                    <tr className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      <th className="text-start px-4 py-3">{isRtl ? "اسم المنظمة" : "Organization"}</th>
                      <th className="text-start px-4 py-3">{isRtl ? "باقة الاشتراك" : "Subscription Plan"}</th>
                      <th className="text-start px-4 py-3 hidden md:table-cell">{isRtl ? "الحالة" : "Verification"}</th>
                      <th className="text-start px-4 py-3 text-center">{isRtl ? "مساحات العمل" : "Spaces"}</th>
                      <th className="text-start px-4 py-3 text-center">{isRtl ? "الموظفين" : "Staff"}</th>
                      <th className="text-end px-4 py-3">{isRtl ? "التحكم بالباقة" : "Action"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orgs.map((org) => (
                      <tr key={org.id} className="border-t border-border/40 hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium text-foreground">
                          {isRtl ? org.nameAr || org.nameEn : org.nameEn || org.nameAr}
                          <span className="block text-[10px] text-muted-foreground/75 font-mono">@{org.slug}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 text-xs font-bold uppercase tracking-wider">
                            {org.subscriptionTier.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded ${
                            org.verificationStatus === "verified" 
                              ? "bg-emerald-100 text-emerald-700" 
                              : "bg-muted text-muted-foreground"
                          }`}>
                            {org.verificationStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center font-mono font-bold text-foreground">
                          {org.workspacesCount}
                        </td>
                        <td className="px-4 py-3 text-center font-mono font-bold text-foreground">
                          {org.membersCount}
                        </td>
                        <td className="px-4 py-3 text-end">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setSelectedOrg(org);
                              setTargetTier(org.subscriptionTier);
                            }}
                            className="text-rose-600 hover:text-rose-700 hover:bg-rose-500/5 text-xs font-semibold gap-1"
                          >
                            <Zap className="h-3.5 w-3.5" />
                            {isRtl ? "تعديل الباقة" : "Override"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Granular Feature Matrix */}
        {!loading && activeTab === "matrix" && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
              {isRtl ? "مصفوفة تفعيل وإلغاء مميزات الباقات" : "Granular Feature Matrix Control"}
            </h2>

            <div className="rounded-xl border border-border/60 bg-card overflow-hidden shadow-lg overflow-x-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead className="bg-muted/40">
                  <tr className="text-xs font-semibold text-muted-foreground uppercase tracking-wider border-b border-border/40">
                    <th className="text-start px-5 py-4">{isRtl ? "المميزات / الخصائص" : "Plan Feature"}</th>
                    {TIERS.map((tier) => (
                      <th key={tier} className="text-center px-4 py-4 uppercase font-bold text-[10px] tracking-wider">
                        {tier.replace("_", " ")}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {FEATURES_LIST.map((feat) => (
                    <tr key={feat.key} className="border-t border-border/40 hover:bg-muted/10">
                      <td className="px-5 py-4">
                        <span className="font-semibold text-foreground text-sm block">
                          {isRtl ? feat.nameAr : feat.nameEn}
                        </span>
                        <span className="text-[10px] font-mono text-muted-foreground/80 mt-0.5 block">
                          {feat.key}
                        </span>
                      </td>
                      
                      {TIERS.map((tier) => {
                        const { enabled, isOverridden } = getFeatureState(tier, feat.key);
                        const isBusy = busyId === `${tier}-${feat.key}`;
                        return (
                          <td key={tier} className="px-4 py-4 text-center">
                            <button
                              disabled={isBusy || tier === "sovereign"}
                              onClick={() => handleToggleFeature(tier, feat.key, feat.nameAr, feat.nameEn, enabled)}
                              className={`inline-flex items-center justify-center p-1.5 rounded-lg border transition-all ${
                                enabled
                                  ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/20"
                                  : "bg-rose-500/5 text-rose-400 border-rose-500/20 hover:bg-rose-500/10"
                              } ${isOverridden ? "ring-1 ring-amber-500/30" : ""} ${tier === "sovereign" ? "opacity-75 cursor-not-allowed" : ""}`}
                              title={isOverridden ? (isRtl ? "مخصصة يدوياً" : "Manually overridden") : (isRtl ? "القيمة الافتراضية" : "Default preset")}
                            >
                              {isBusy ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : enabled ? (
                                <CheckCircle className="h-4 w-4" />
                              ) : (
                                <XCircle className="h-4 w-4" />
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-lg bg-muted/40 p-4 border border-border/60 flex items-start gap-2 max-w-2xl">
              <Info className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground leading-relaxed">
                {isRtl
                  ? "المميزات المحاطة بحدود ذهبية خفيفة تم تعديلها يدوياً وتخزينها في قاعدة البيانات. المميزات الأخرى تتبع الإعدادات الافتراضية المحددة في النظام لتوفير مساحة الذاكرة."
                  : "Features highlighted with gold bounds are customized and saved to the database. All others use default plan presets to optimize memory footprints."}
              </p>
            </div>
          </div>
        )}

        {/* Edit Tier Modal Dialog */}
        {selectedOrg && (
          <div
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm"
            onClick={() => setSelectedOrg(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-border/80 bg-card shadow-2xl p-6 relative overflow-hidden focus:outline-none"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="plan-modal-title"
              tabIndex={-1}
            >
              <div className="flex items-center justify-between mb-5 border-b border-border/40 pb-3">
                <h3 id="plan-modal-title" className="text-lg font-display font-semibold text-foreground inline-flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-rose-500" aria-hidden />
                  {isRtl ? "تعديل وترقية اشتراك المؤسسة" : "Override Organization Plan"}
                </h3>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={isRtl ? "إغلاق" : "Close"} onClick={() => setSelectedOrg(null)}>
                  <XCircle className="h-4 w-4" aria-hidden />
                </Button>
              </div>

              <form onSubmit={handleForceTier} className="space-y-4">
                <div>
                  <span className="text-xs text-muted-foreground font-semibold block uppercase tracking-wider mb-1">
                    {isRtl ? "المؤسسة المستهدفة" : "Target Organization"}
                  </span>
                  <span className="text-base font-bold text-foreground block">
                    {isRtl ? selectedOrg.nameAr : selectedOrg.nameEn}
                  </span>
                </div>

                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">
                    {isRtl ? "باقة الاشتراك الجديدة" : "Select Subscription Plan"}
                  </label>
                  <select
                    value={targetTier}
                    onChange={(e) => setTargetTier(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-rose-500/50 uppercase tracking-wide font-semibold text-foreground"
                  >
                    {TIERS.map((tier) => (
                      <option key={tier} value={tier}>
                        {tier.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-border/40">
                  <Button type="button" variant="outline" onClick={() => setSelectedOrg(null)}>
                    {isRtl ? "إلغاء" : "Cancel"}
                  </Button>
                  <Button
                    type="submit"
                    disabled={submittingTier}
                    className="bg-rose-600 hover:bg-rose-700 text-white font-semibold px-5 shadow-lg shadow-rose-600/20"
                  >
                    {submittingTier ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin me-1.5" />
                        {isRtl ? "جاري التحديث..." : "Updating..."}
                      </>
                    ) : (
                      isRtl ? "حفظ التغييرات" : "Save Plan Override"
                    )}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
