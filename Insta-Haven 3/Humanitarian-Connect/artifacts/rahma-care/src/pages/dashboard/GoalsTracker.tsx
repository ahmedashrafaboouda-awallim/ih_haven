import React from "react";
import { Link, useRoute } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  Trophy,
  Plus,
  Target,
  User,
  Clock,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Search,
  Filter,
  Trash2,
  Loader2,
  Calendar,
  Lock,
  ArrowLeft,
  Sliders,
  Bookmark,
} from "lucide-react";

type Goal = {
  id: string;
  workspaceId: string | null;
  assigneeId: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  status: "pending" | "in_progress" | "completed" | "failed";
  progress: number;
  targetDate: string | null;
  createdAt: string;
  assigneeName: string;
  assigneeEmail: string;
  assigneeTitle: string | null;
};

type Member = {
  userId: string;
  userName: string | null;
  orgRole: string;
  title: string | null;
};

type Workspace = {
  id: string;
  nameAr: string;
  nameEn: string;
};

type FeatureStatus = {
  enabled: boolean;
  limit: number;
  nameAr: string;
  nameEn: string;
};

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function GoalsTracker() {
  const [, params] = useRoute<{ slug: string }>("/org/:slug/admin/goals");
  const slug = params?.slug ?? "";
  const { isRtl } = useLanguage();
  const { toast } = useToast();

  // Query parameter if arriving from workspace detail
  const queryParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const initialWorkspaceId = queryParams?.get("workspaceId") ?? "";

  const [goals, setGoals] = React.useState<Goal[]>([]);
  const [members, setMembers] = React.useState<Member[]>([]);
  const [workspaces, setWorkspaces] = React.useState<Workspace[]>([]);
  const [features, setFeatures] = React.useState<Record<string, FeatureStatus> | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Filter states
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [workspaceFilter, setWorkspaceFilter] = React.useState<string>(initialWorkspaceId || "all");

  // Create Goal States
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [titleAr, setTitleAr] = React.useState("");
  const [titleEn, setTitleEn] = React.useState("");
  const [descAr, setDescAr] = React.useState("");
  const [descEn, setDescEn] = React.useState("");
  const [assigneeId, setAssigneeId] = React.useState("");
  const [workspaceId, setWorkspaceId] = React.useState(initialWorkspaceId || "");
  const [targetDate, setTargetDate] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  // Progress Update States (inline slider update)
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);
  const [updatingProgress, setUpdatingProgress] = React.useState<number>(0);

  const reloadData = React.useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const headers = getAuthHeader();
      const [gRes, mRes, wRes, fRes] = await Promise.all([
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/goals`, { headers }),
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/members`, { headers }),
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/workspaces`, { headers }),
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/features`, { headers }),
      ]);

      if (gRes.ok) {
        const data = await gRes.json();
        setGoals(data.goals ?? []);
      }
      if (mRes.ok) {
        const data = await mRes.json();
        setMembers((data.members ?? []).filter((m: any) => m.status === "active"));
      }
      if (wRes.ok) {
        const data = await wRes.json();
        setWorkspaces(data.workspaces ?? []);
      }
      if (fRes.ok) {
        const data = await fRes.json();
        setFeatures(data.features);
      }
    } catch (err) {
      console.error("Failed to load goals tracker data", err);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  React.useEffect(() => {
    void reloadData();
  }, [reloadData]);

  // Modal a11y: Escape closes the create-goal modal.
  React.useEffect(() => {
    if (!showAddModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowAddModal(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showAddModal]);

  const hasGoalsFeature = features?.goals_tracking?.enabled ?? true;

  async function handleCreateGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!titleAr || !titleEn || !assigneeId) {
      toast({
        title: isRtl ? "يرجى ملء الحقول المطلوبة" : "Please fill in required fields",
        variant: "destructive",
      });
      return;
    }

    setCreating(true);
    try {
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/goals`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({
          titleAr,
          titleEn,
          descriptionAr: descAr,
          descriptionEn: descEn,
          assigneeId,
          workspaceId: workspaceId || null,
          targetDate: targetDate || null,
        }),
      });

      if (r.ok) {
        toast({
          title: isRtl ? "تم إسناد الهدف بنجاح" : "Goal assigned successfully",
        });
        setTitleAr("");
        setTitleEn("");
        setDescAr("");
        setDescEn("");
        setAssigneeId("");
        setTargetDate("");
        setShowAddModal(false);
        await reloadData();
      } else {
        const errData = await r.json().catch(() => ({}));
        toast({
          title: isRtl ? "فشل إسناد الهدف" : "Failed to assign goal",
          description: errData.messageAr || errData.error,
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: isRtl ? "حدث خطأ غير متوقع" : "An unexpected error occurred",
        variant: "destructive",
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateProgress(goalId: string, finalProgress: number) {
    setBusyId(goalId);
    try {
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/goals/${encodeURIComponent(goalId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({ progress: finalProgress }),
      });

      if (r.ok) {
        toast({
          title: isRtl ? "تم تحديث التقدم بنجاح" : "Progress updated successfully",
        });
        setUpdatingId(null);
        await reloadData();
      } else {
        toast({
          title: isRtl ? "فشل التحديث" : "Update failed",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: isRtl ? "خطأ شبكة" : "Network error",
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteGoal(goalId: string) {
    if (!confirm(isRtl ? "هل أنت متأكد من حذف هذا الهدف؟" : "Are you sure you want to delete this goal?")) return;
    setBusyId(goalId);
    try {
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/goals/${encodeURIComponent(goalId)}`, {
        method: "DELETE",
        headers: getAuthHeader(),
      });

      if (r.ok) {
        toast({
          title: isRtl ? "تم حذف الهدف بنجاح" : "Goal deleted successfully",
        });
        await reloadData();
      } else {
        toast({
          title: isRtl ? "تعذر الحذف" : "Failed to delete",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: isRtl ? "خطأ شبكة" : "Network error",
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  }

  const filteredGoals = goals.filter((g) => {
    const matchesSearch =
      g.titleAr.toLowerCase().includes(searchQuery.toLowerCase()) ||
      g.titleEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
      g.assigneeName.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === "all" || g.status === statusFilter;
    const matchesWorkspace = workspaceFilter === "all" || g.workspaceId === workspaceFilter;

    return matchesSearch && matchesStatus && matchesWorkspace;
  });

  // KPI Computations
  const totalGoals = goals.length;
  const completedGoals = goals.filter((g) => g.status === "completed").length;
  const inProgressGoals = goals.filter((g) => g.status === "in_progress").length;
  const failedGoals = goals.filter((g) => g.status === "failed").length;

  const averageProgress = totalGoals > 0 
    ? Math.round(goals.reduce((acc, curr) => acc + curr.progress, 0) / totalGoals) 
    : 0;

  return (
    <DashboardLayout>
      <div className="space-y-6" dir={isRtl ? "rtl" : "ltr"}>
        {/* Loading spinner */}
        {loading && (
          <div className="rc-spinner-container">
            <div className="rc-spinner" />
            <p className="rc-spinner-text">
              {isRtl ? "جاري تحميل لوحة الأهداف..." : "Loading Goals Dashboard..."}
            </p>
          </div>
        )}

        {/* Feature Lock View */}
        {!loading && !hasGoalsFeature && (
          <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-background to-amber-500/5 p-12 text-center max-w-3xl mx-auto shadow-2xl backdrop-blur-md">
            <Lock className="h-16 w-16 text-amber-500 mx-auto mb-4" />
            <h1 className="text-2xl font-display font-semibold text-foreground tracking-tight">
              {isRtl ? "ميزة تتبع الأهداف مقفلة" : "KPI & Goals Tracking is Locked"}
            </h1>
            <p className="text-sm text-muted-foreground mt-3 leading-relaxed max-w-lg mx-auto">
              {isRtl
                ? "تحديد وإسناد الأهداف الوظيفية للموظفين ومتابعة مؤشرات الأداء يتطلب ترقية خطة الاشتراك الحالية."
                : "Setting employee targets, OKRs, and monitoring performance indicators requires a plan upgrade."}
            </p>
            <div className="mt-8 flex justify-center gap-4">
              <Link href={`/org/${slug}/admin/billing`}>
                <Button className="bg-amber-600 hover:bg-amber-700 text-white font-semibold px-6 shadow-lg shadow-amber-600/20">
                  {isRtl ? "ترقية الخطة الآن" : "Upgrade Plan Now"}
                </Button>
              </Link>
              <Link href={`/org/${slug}/admin`}>
                <Button variant="ghost">{isRtl ? "العودة للرئيسية" : "Back to dashboard"}</Button>
              </Link>
            </div>
          </div>
        )}

        {/* Premium Header */}
        {!loading && hasGoalsFeature && (
          <>
            <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-emerald-500/10 via-background to-teal-500/5 p-6 md:p-8 shadow-2xl backdrop-blur-xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
                <div className="flex items-start gap-4">
                  <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/20">
                    <Target className="h-7 w-7" />
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-[0.2em] text-emerald-500/80 font-bold mb-1">
                      {isRtl ? "إدارة وتقييم الأداء والموظفين" : "Performance & Target OS"}
                    </div>
                    <h1 className="text-2xl md:text-3xl font-display font-semibold text-foreground tracking-tight">
                      {isRtl ? "الأهداف ومؤشرات الأداء" : "Employee Goals & KPIs"}
                    </h1>
                    <p className="text-sm text-muted-foreground mt-2 max-w-2xl leading-relaxed">
                      {isRtl
                        ? "من المدير للمستجيب الميداني - أسند الأهداف التنظيمية، حدد جداول التسليم، وتابع التقدم بشكل مباشر ودقيق."
                        : "From Director to Field Responder - Assign organizational targets, configure deadlines, and monitor completion rates in real-time."}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                  <Link href={`/org/${slug}/admin/workspaces`}>
                    <Button variant="outline" size="sm" className="gap-1.5 h-10 border-border/80">
                      <ArrowLeft className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} />
                      {isRtl ? "العودة للمساحات" : "Back to Spaces"}
                    </Button>
                  </Link>
                  <Button
                    onClick={() => setShowAddModal(true)}
                    className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-semibold shadow-lg shadow-emerald-600/20 h-10 px-5 gap-2"
                  >
                    <Plus className="h-4 w-4" />
                    {isRtl ? "هدف جديد" : "Assign Goal"}
                  </Button>
                </div>
              </div>
            </div>

            {/* KPI Metrics Dashboard */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="rounded-xl border border-border/60 bg-card/40 p-5 shadow-lg backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                      {isRtl ? "إجمالي الأهداف المسندة" : "Assigned Goals"}
                    </span>
                    <span className="text-2xl font-bold font-display text-foreground mt-1.5 block">
                      {totalGoals}
                    </span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                    <Target className="h-5 w-5" />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/40 p-5 shadow-lg backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                      {isRtl ? "معدل الإنجاز العام" : "Average Progress"}
                    </span>
                    <span className="text-2xl font-bold font-display text-emerald-500 mt-1.5 block">
                      {averageProgress}%
                    </span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                    <TrendingUp className="h-5 w-5" />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/40 p-5 shadow-lg backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                      {isRtl ? "أهداف مكتملة" : "Completed Goals"}
                    </span>
                    <span className="text-2xl font-bold font-display text-foreground mt-1.5 block text-teal-600 dark:text-teal-400">
                      {completedGoals}
                    </span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-teal-500/10 text-teal-500 flex items-center justify-center">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border/60 bg-card/40 p-5 shadow-lg backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                      {isRtl ? "أهداف معلقة" : "Pending/Failed"}
                    </span>
                    <span className="text-2xl font-bold font-display text-rose-500 mt-1.5 block">
                      {inProgressGoals} <span className="text-xs text-muted-foreground font-normal">/ {failedGoals}</span>
                    </span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center">
                    <AlertCircle className="h-5 w-5" />
                  </div>
                </div>
              </div>
            </div>

            {/* Filter controls */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="relative sm:col-span-2">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isRtl ? "ابحث بالهدف أو الموظف..." : "Search by goal or employee..."}
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-border bg-card/40 text-sm focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full rounded-xl border border-border bg-card/40 px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                >
                  <option value="all">{isRtl ? "جميع الحالات" : "All Statuses"}</option>
                  <option value="pending">{isRtl ? "قيد الانتظار" : "Pending"}</option>
                  <option value="in_progress">{isRtl ? "قيد التنفيذ" : "In Progress"}</option>
                  <option value="completed">{isRtl ? "مكتملة" : "Completed"}</option>
                  <option value="failed">{isRtl ? "غير منجزة" : "Failed"}</option>
                </select>
              </div>

              <div>
                <select
                  value={workspaceFilter}
                  onChange={(e) => setWorkspaceFilter(e.target.value)}
                  className="w-full rounded-xl border border-border bg-card/40 px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                >
                  <option value="all">{isRtl ? "جميع مساحات العمل" : "All Workspaces"}</option>
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {isRtl ? w.nameAr : w.nameEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Goals Display List */}
            {filteredGoals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/60 bg-card/10 p-12 text-center">
                <Target className="h-12 w-12 text-muted-foreground/75 mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-foreground">
                  {isRtl ? "لم يتم العثور على أهداف" : "No goals found"}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {isRtl ? "قم بتعيين وإسناد أهداف للموظفين للبدء في تنظيم فريقك." : "Assign targets to staff members to start tracking progress."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredGoals.map((g) => (
                  <div
                    key={g.id}
                    className="relative overflow-hidden rounded-xl border border-border/60 bg-card p-5 hover:border-emerald-500/20 transition-all duration-300 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6"
                  >
                    <div className="space-y-2 max-w-xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          g.status === "completed" 
                            ? "bg-teal-500/10 text-teal-600" 
                            : g.status === "in_progress" 
                              ? "bg-sky-500/10 text-sky-600" 
                              : g.status === "failed" 
                                ? "bg-rose-500/10 text-rose-600" 
                                : "bg-muted text-muted-foreground"
                        }`}>
                          {isRtl 
                            ? g.status === "completed" ? "مكتمل" : g.status === "in_progress" ? "جاري" : g.status === "failed" ? "فشل" : "معلق"
                            : g.status.replace("_", " ")}
                        </span>
                        
                        {g.workspaceId && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 inline-flex items-center gap-1 font-semibold">
                            <Bookmark className="h-2.5 w-2.5" />
                            {isRtl 
                              ? workspaces.find(w => w.id === g.workspaceId)?.nameAr || "مساحة"
                              : workspaces.find(w => w.id === g.workspaceId)?.nameEn || "Space"}
                          </span>
                        )}
                      </div>

                      <h3 className="font-semibold text-foreground text-base tracking-tight">
                        {isRtl ? g.titleAr : g.titleEn}
                      </h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {isRtl ? g.descriptionAr : g.descriptionEn}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-[11px] text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <User className="h-3.5 w-3.5 text-emerald-500" />
                          <span className="font-semibold text-foreground">{g.assigneeName}</span>
                          {g.assigneeTitle && <span className="text-[10px] text-muted-foreground">({g.assigneeTitle})</span>}
                        </div>
                        {g.targetDate && (
                          <div className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            <span>{new Date(g.targetDate).toLocaleDateString(isRtl ? "ar" : "en", { dateStyle: "medium" })}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Progress Slider and Actions */}
                    <div className="flex flex-col sm:flex-row items-center gap-6 md:w-80 shrink-0 border-t md:border-t-0 border-border/40 pt-4 md:pt-0">
                      <div className="w-full space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-muted-foreground">{isRtl ? "التقدم المحرز" : "Progress"}</span>
                          <span className="font-mono font-bold text-foreground">{g.progress}%</span>
                        </div>
                        
                        {updatingId === g.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={updatingProgress}
                              onChange={(e) => setUpdatingProgress(Number(e.target.value))}
                              className="w-full accent-emerald-500 h-1.5 bg-muted rounded-lg appearance-none cursor-pointer"
                            />
                            <Button 
                              size="sm" 
                              onClick={() => handleUpdateProgress(g.id, updatingProgress)}
                              disabled={busyId === g.id}
                              className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                            >
                              {busyId === g.id ? <Loader2 className="h-3 w-3 animate-spin" /> : (isRtl ? "حفظ" : "Save")}
                            </Button>
                          </div>
                        ) : (
                          <div 
                            className="group/slider relative cursor-pointer pt-1"
                            onClick={() => {
                              setUpdatingId(g.id);
                              setUpdatingProgress(g.progress);
                            }}
                          >
                            <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                                style={{ width: `${g.progress}%` }}
                              />
                            </div>
                            <span className="absolute right-0 -top-4 text-[10px] text-emerald-500 opacity-0 group-hover/slider:opacity-100 transition-opacity">
                              {isRtl ? "اضغط للتعديل" : "Click to edit"}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={busyId === g.id}
                          onClick={() => handleDeleteGoal(g.id)}
                          className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-500/5 rounded-lg shrink-0"
                        >
                          {busyId === g.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Create Goal Dialog */}
        {showAddModal && (
          <div
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm"
            onClick={() => setShowAddModal(false)}
          >
            <div
              className="w-full max-w-lg rounded-2xl border border-border/80 bg-card shadow-2xl p-6 relative overflow-hidden focus:outline-none"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="goal-modal-title"
              tabIndex={-1}
            >
              <div className="flex items-center justify-between mb-5 border-b border-border/40 pb-3">
                <h3 id="goal-modal-title" className="text-lg font-display font-semibold text-foreground inline-flex items-center gap-2">
                  <Target className="h-5 w-5 text-emerald-600" aria-hidden />
                  {isRtl ? "إسناد هدف جديد للموظفين" : "Assign New Goal"}
                </h3>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={isRtl ? "إغلاق" : "Close"} onClick={() => setShowAddModal(false)}>
                  <Plus className="h-4 w-4 rotate-45" aria-hidden />
                </Button>
              </div>

              <form onSubmit={handleCreateGoal} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "الهدف (بالعربية) *" : "Goal Title (Arabic) *"}
                    </label>
                    <input
                      type="text"
                      required
                      value={titleAr}
                      onChange={(e) => setTitleAr(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                      placeholder="تأمين شحنة حليب أطفال للشمال"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "الهدف (بالإنكليزية) *" : "Goal Title (English) *"}
                    </label>
                    <input
                      type="text"
                      required
                      value={titleEn}
                      onChange={(e) => setTitleEn(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                      placeholder="Secure infant milk shipment to north"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "تخصيص الموظف المسؤول *" : "Assignee *"}
                    </label>
                    <select
                      required
                      value={assigneeId}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                    >
                      <option value="">{isRtl ? "اختر موظفاً..." : "Select assignee..."}</option>
                      {members.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.userName} {m.title ? `(${m.title})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "مساحة العمل / القسم" : "Workspace / Department"}
                    </label>
                    <select
                      value={workspaceId}
                      onChange={(e) => setWorkspaceId(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                    >
                      <option value="">{isRtl ? "بدون تحديد" : "None"}</option>
                      {workspaces.map((w) => (
                        <option key={w.id} value={w.id}>
                          {isRtl ? w.nameAr : w.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "تاريخ الاستحقاق والتسليم" : "Target Deadline"}
                    </label>
                    <input
                      type="date"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                    {isRtl ? "تفاصيل وملاحظات الهدف (بالعربية)" : "Description (Arabic)"}
                  </label>
                  <textarea
                    value={descAr}
                    onChange={(e) => setDescAr(e.target.value)}
                    rows={2}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                    placeholder="ملاحظات تفصيلية حول كيفية تحقيق الهدف..."
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                    {isRtl ? "تفاصيل وملاحظات الهدف (بالإنكليزية)" : "Description (English)"}
                  </label>
                  <textarea
                    value={descEn}
                    onChange={(e) => setDescEn(e.target.value)}
                    rows={2}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                    placeholder="Detailed instructions..."
                  />
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-border/40">
                  <Button type="button" variant="outline" onClick={() => setShowAddModal(false)}>
                    {isRtl ? "إلغاء" : "Cancel"}
                  </Button>
                  <Button
                    type="submit"
                    disabled={creating}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-5 shadow-lg shadow-emerald-600/20"
                  >
                    {creating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin me-1.5" />
                        {isRtl ? "جاري الإسناد..." : "Assigning..."}
                      </>
                    ) : (
                      isRtl ? "إسناد الهدف" : "Assign Goal"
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
