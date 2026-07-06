import React from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input as UiInput } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useGetMe } from "@workspace/api-client-react";
import {
  ShieldAlert,
  AlertTriangle,
  Anchor,
  Loader2,
  Power,
  PlusCircle,
  Database,
  ShieldCheck,
  Users as UsersIcon,
  FileText,
  Bell,
  ArrowRight,
  Sliders,
} from "lucide-react";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

type Crisis = {
  id: string;
  slug: string;
  kind: string;
  regionAr: string;
  regionEn: string;
  headlineAr: string;
  headlineEn: string;
  severity: number;
  isActive: boolean;
  startedAt: string;
  endedAt: string | null;
};

type AnchorRow = {
  date: string;
  rootHex: string;
  eventCount: number;
  signedAt: string;
};

export default function SuperAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const { data: me, isLoading: meLoading } = useGetMe();

  const isSuper = me?.role === "super_admin";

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
        <div
          className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-10 text-center"
          data-testid="super-admin-forbidden"
        >
          <ShieldAlert className="h-10 w-10 text-rose-500 mx-auto mb-3" />
          <h1 className="text-xl font-display font-semibold text-foreground">
            {isRtl
              ? "هذه الصَفحة مَحجوزة للسوبَر أَدمِن فَقَط"
              : "Super admins only"}
          </h1>
          <Link
            href="/dashboard"
            className="inline-block mt-4 text-sm text-primary hover:underline"
          >
            {isRtl ? "العَودة للوحة التَحكّم" : "Back to dashboard"}
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6" dir={isRtl ? "rtl" : "ltr"}>
        <Header isRtl={isRtl} />

        <div className="grid gap-6 lg:grid-cols-2">
          <CrisisModeCard isRtl={isRtl} toast={toast} />
          <LedgerAnchorCard isRtl={isRtl} toast={toast} />
        </div>

        <ShortcutsCard isRtl={isRtl} />
      </div>
    </DashboardLayout>
  );
}

function Header({ isRtl }: { isRtl: boolean }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-rose-500/10 via-background to-amber-500/5 p-6">
      <div className="flex items-start gap-4">
        <div className="h-12 w-12 rounded-xl bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground/80 font-semibold mb-1">
            {isRtl ? "تحكّم المنصّة" : "Platform Controls"}
          </div>
          <h1 className="text-2xl md:text-3xl font-display font-semibold text-foreground tracking-tight">
            {isRtl ? "لَوْحة السوبَر أَدمِن" : "Super Admin Console"}
          </h1>
          <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
            {isRtl
              ? "كلّ التَحكّمات الحَسّاسة لِلمنصّة في مَكان واحِد. كلّ إِجراء يُسجَّل في سِجل التَدقيق ويَنعكس على المُستخدمين فَوراً."
              : "All sensitive platform controls in one place. Every action is recorded in the audit log and takes effect immediately."}
          </p>
        </div>
      </div>
    </div>
  );
}

function CrisisModeCard({
  isRtl,
  toast,
}: {
  isRtl: boolean;
  toast: ReturnType<typeof useToast>["toast"];
}) {
  const [crises, setCrises] = React.useState<Crisis[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [showCreate, setShowCreate] = React.useState(false);

  // Create form
  const [form, setForm] = React.useState({
    slug: "",
    regionAr: "",
    regionEn: "",
    headlineAr: "",
    headlineEn: "",
    severity: 3,
  });

  const reload = React.useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${apiBase}/crisis`, { headers: getAuthHeader() });
      if (r.ok) {
        const j = await r.json();
        setCrises(j.events ?? []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  async function toggleCrisis(slug: string, nextActive: boolean) {
    setBusy(slug);
    try {
      const r = await fetch(`${apiBase}/crisis/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({ isActive: nextActive }),
      });
      if (r.ok) {
        toast({
          title: isRtl
            ? nextActive
              ? "تَمّ تَفعيل وَضع الأَزمة"
              : "تَمّ إِيقاف وَضع الأَزمة"
            : nextActive
              ? "Crisis mode enabled"
              : "Crisis mode disabled",
        });
        await reload();
      } else {
        toast({
          title: isRtl ? "فَشَل التَنفيذ" : "Action failed",
          variant: "destructive",
        });
      }
    } finally {
      setBusy(null);
    }
  }

  async function changeSeverity(slug: string, severity: number) {
    setBusy(slug);
    try {
      const r = await fetch(`${apiBase}/crisis/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({ severity }),
      });
      if (r.ok) {
        await reload();
      } else {
        toast({
          title: isRtl ? "فَشَل التَنفيذ" : "Action failed",
          variant: "destructive",
        });
      }
    } finally {
      setBusy(null);
    }
  }

  async function createCrisis() {
    if (!form.slug || !form.regionAr || !form.headlineAr) {
      toast({
        title: isRtl
          ? "أَكمِل الحُقول المَطلوبة"
          : "Fill the required fields",
        variant: "destructive",
      });
      return;
    }
    setCreating(true);
    try {
      const r = await fetch(`${apiBase}/crisis`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({
          slug: form.slug,
          regionAr: form.regionAr,
          regionEn: form.regionEn || form.regionAr,
          headlineAr: form.headlineAr,
          headlineEn: form.headlineEn || form.headlineAr,
          severity: form.severity,
        }),
      });
      if (r.status === 201) {
        toast({ title: isRtl ? "تَمّ إِنشاء الأَزمة" : "Crisis created" });
        setForm({
          slug: "",
          regionAr: "",
          regionEn: "",
          headlineAr: "",
          headlineEn: "",
          severity: 3,
        });
        setShowCreate(false);
        await reload();
      } else {
        const j = await r.json().catch(() => ({}));
        toast({
          title: isRtl ? "فَشَل الإِنشاء" : "Create failed",
          description: j.error,
          variant: "destructive",
        });
      }
    } finally {
      setCreating(false);
    }
  }

  return (
    <section
      className="rounded-2xl border border-border/60 bg-card p-5"
      data-testid="super-admin-crisis-card"
    >
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          <h2 className="text-base font-display font-semibold text-foreground">
            {isRtl ? "وَضع الأَزمة" : "Crisis Mode"}
          </h2>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setShowCreate((s) => !s)}
          data-testid="super-admin-toggle-create-crisis"
          className="gap-1"
        >
          <PlusCircle className="h-3.5 w-3.5" />
          {isRtl ? "أَزمة جَديدة" : "New crisis"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        {isRtl
          ? "تَفعيل وَضع الأَزمة يَرفع حُدود الـ rate limiting ويُظهِر شَريط التَحذير في كلّ الصَفحات العامّة."
          : "Enabling crisis mode raises rate limits and shows the alert banner across public pages."}
      </p>

      {showCreate && (
        <div className="rounded-lg border border-dashed border-border p-4 mb-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Input
              placeholder={isRtl ? "مُعرّف (gaza)" : "slug (gaza)"}
              value={form.slug}
              onChange={(v) =>
                setForm((f) => ({
                  ...f,
                  slug: v.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                }))
              }
              testId="crisis-form-slug"
            />
            <select
              value={form.severity}
              onChange={(e) =>
                setForm((f) => ({ ...f, severity: Number(e.target.value) }))
              }
              className="rounded-md border border-input bg-background px-3 py-1.5 text-sm"
              data-testid="crisis-form-severity"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {isRtl ? `شِدّة ${n}` : `Severity ${n}`}
                </option>
              ))}
            </select>
            <Input
              placeholder={isRtl ? "المِنطقة (عربي)" : "Region (AR)"}
              value={form.regionAr}
              onChange={(v) => setForm((f) => ({ ...f, regionAr: v }))}
              testId="crisis-form-region-ar"
            />
            <Input
              placeholder={isRtl ? "المِنطقة (إنكليزي)" : "Region (EN)"}
              value={form.regionEn}
              onChange={(v) => setForm((f) => ({ ...f, regionEn: v }))}
              testId="crisis-form-region-en"
            />
          </div>
          <Input
            placeholder={isRtl ? "العُنوان (عربي)" : "Headline (AR)"}
            value={form.headlineAr}
            onChange={(v) => setForm((f) => ({ ...f, headlineAr: v }))}
            testId="crisis-form-headline-ar"
          />
          <Input
            placeholder={isRtl ? "العُنوان (إنكليزي)" : "Headline (EN)"}
            value={form.headlineEn}
            onChange={(v) => setForm((f) => ({ ...f, headlineEn: v }))}
            testId="crisis-form-headline-en"
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowCreate(false)}
            >
              {isRtl ? "إِلغاء" : "Cancel"}
            </Button>
            <Button
              size="sm"
              onClick={createCrisis}
              disabled={creating}
              data-testid="crisis-form-submit"
            >
              {creating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin me-1" />
              ) : null}
              {isRtl ? "إِنشاء" : "Create"}
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-muted-foreground py-4">
          {isRtl ? "جارٍ التَحميل…" : "Loading…"}
        </div>
      ) : crises.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {isRtl ? "لا تُوجَد أَزَمات نَشِطة." : "No active crises."}
        </div>
      ) : (
        <div className="space-y-2">
          {crises.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3"
              data-testid={`crisis-row-${c.slug}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="font-mono text-xs text-muted-foreground">
                    {c.slug}
                  </span>
                  <SeverityPill severity={c.severity} isRtl={isRtl} />
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded ${
                      c.isActive
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {c.isActive
                      ? isRtl
                        ? "نَشِط"
                        : "Active"
                      : isRtl
                        ? "مُتَوقّف"
                        : "Stopped"}
                  </span>
                </div>
                <div className="text-sm text-foreground truncate">
                  {isRtl ? c.headlineAr : c.headlineEn}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  value={c.severity}
                  disabled={busy === c.slug || !c.isActive}
                  onChange={(e) =>
                    changeSeverity(c.slug, Number(e.target.value))
                  }
                  className="rounded-md border border-input bg-background px-2 py-1 text-xs"
                  data-testid={`crisis-sev-${c.slug}`}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant={c.isActive ? "outline" : "default"}
                  disabled={busy === c.slug}
                  onClick={() => toggleCrisis(c.slug, !c.isActive)}
                  data-testid={`crisis-toggle-${c.slug}`}
                  className="gap-1"
                >
                  {busy === c.slug ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Power className="h-3 w-3" />
                  )}
                  {c.isActive
                    ? isRtl
                      ? "إيقاف"
                      : "Stop"
                    : isRtl
                      ? "تَفعيل"
                      : "Enable"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function SeverityPill({
  severity,
  isRtl,
}: {
  severity: number;
  isRtl: boolean;
}) {
  const tone =
    severity >= 4
      ? "bg-rose-100 text-rose-700"
      : severity === 3
        ? "bg-amber-100 text-amber-700"
        : "bg-sky-100 text-sky-700";
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${tone}`}>
      {isRtl ? `شِدّة ${severity}` : `S${severity}`}
    </span>
  );
}

function LedgerAnchorCard({
  isRtl,
  toast,
}: {
  isRtl: boolean;
  toast: ReturnType<typeof useToast>["toast"];
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = React.useState(today);
  const [busy, setBusy] = React.useState(false);
  const [recent, setRecent] = React.useState<AnchorRow[]>([]);
  const [loading, setLoading] = React.useState(true);

  const reload = React.useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${apiBase}/ledger/anchors`, {
        headers: getAuthHeader(),
      });
      if (r.ok) {
        const j = await r.json();
        const list = (j.anchors ?? j) as AnchorRow[];
        setRecent(Array.isArray(list) ? list.slice(0, 5) : []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  async function buildAnchor() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      toast({
        title: isRtl ? "صيغة التاريخ غَير صَحيحة" : "Invalid date format",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(
        `${apiBase}/ledger/anchors/${date}/build`,
        {
          method: "POST",
          headers: getAuthHeader(),
        },
      );
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        toast({
          title: isRtl
            ? `تَمّ تَثبيت ${date}`
            : `Anchor built for ${date}`,
          description: j.eventCount
            ? isRtl
              ? `${j.eventCount} حَدَث`
              : `${j.eventCount} events`
            : undefined,
        });
        await reload();
      } else {
        toast({
          title: isRtl ? "فَشَل التَثبيت" : "Anchor failed",
          description: j.error,
          variant: "destructive",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="rounded-2xl border border-border/60 bg-card p-5"
      data-testid="super-admin-anchor-card"
    >
      <div className="flex items-center gap-2 mb-1">
        <Anchor className="h-5 w-5 text-primary" />
        <h2 className="text-base font-display font-semibold text-foreground">
          {isRtl ? "تَثبيت الدَفتَر يَدَوياً" : "Manual Ledger Anchor"}
        </h2>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        {isRtl
          ? "بَناء جَذع شَجرة Merkle لِيَوْم مُعيّن وتَوقيعه. يُستَخدَم عَند فَشَل المَهمّة الدَوْريّة أو لِإِعادة المُعالَجة."
          : "Build and sign the Merkle root for a specific day. Use this if the daily job failed or for backfill."}
      </p>

      <div className="flex items-end gap-2 mb-4">
        <div className="flex-1">
          <label className="text-xs text-muted-foreground block mb-1">
            {isRtl ? "التاريخ (YYYY-MM-DD)" : "Date (YYYY-MM-DD)"}
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
            data-testid="anchor-date-input"
          />
        </div>
        <Button
          onClick={buildAnchor}
          disabled={busy}
          data-testid="anchor-build-button"
          className="gap-1.5"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Anchor className="h-3.5 w-3.5" />
          )}
          {isRtl ? "ثَبِّت" : "Build anchor"}
        </Button>
      </div>

      <div>
        <div className="text-xs uppercase tracking-wider text-muted-foreground/80 font-semibold mb-2">
          {isRtl ? "آخر التَثبيتات" : "Recent anchors"}
        </div>
        {loading ? (
          <div className="text-sm text-muted-foreground py-2">
            {isRtl ? "جارٍ التَحميل…" : "Loading…"}
          </div>
        ) : recent.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {isRtl ? "لا يُوجَد تَثبيتات بَعد." : "No anchors yet."}
          </div>
        ) : (
          <div className="space-y-1">
            {recent.map((a) => (
              <div
                key={a.date}
                className="flex items-center justify-between text-xs rounded border border-border/60 px-3 py-1.5"
                data-testid={`anchor-row-${a.date}`}
              >
                <span className="font-mono text-foreground">{a.date}</span>
                <span className="text-muted-foreground">
                  {a.eventCount ?? 0}{" "}
                  {isRtl ? "حَدَث" : "events"}
                </span>
                <span className="font-mono text-muted-foreground truncate max-w-[140px]">
                  {a.rootHex?.slice(0, 12)}…
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function ShortcutsCard({ isRtl }: { isRtl: boolean }) {
  const items = [
    {
      href: "/dashboard/users",
      icon: UsersIcon,
      label: isRtl ? "إِدارة المستخدمين والصلاحيات" : "Users & roles",
      desc: isRtl
        ? "تَغيير الأَدوار، تَأكيد التَحقّق، إِعادة تَعيين كَلِمة السِرّ"
        : "Change roles, verification, password reset",
    },
    {
      href: "/dashboard/super-admin/plans",
      icon: Sliders,
      label: isRtl ? "إِدارة الباقات والمميزات" : "Plan Tiers & Feature Matrix",
      desc: isRtl
        ? "تعديل ميزات الخطط يدوياً، ترقية اشتراكات المؤسسات، أتمتة الفرز"
        : "Toggle capabilities, forced overrides, automatic subscription sorting",
    },
    {
      href: "/admin/dsar",
      icon: ShieldCheck,
      label: isRtl ? "طَلَبات الخُصوصيّة (DSAR)" : "DSAR queue",
      desc: isRtl
        ? "تَنفيذ أو إِلغاء طَلَبات حَذف البَيانات"
        : "Force or cancel data-deletion requests",
    },
    {
      href: "/dashboard/audit",
      icon: FileText,
      label: isRtl ? "سِجل التَدقيق" : "Audit log",
      desc: isRtl
        ? "كلّ الإِجراءات الحَسّاسة المُسَجّلة على المنصّة"
        : "Every sensitive action recorded on the platform",
    },
    {
      href: "/dashboard/audit-alerts",
      icon: Bell,
      label: isRtl ? "تَنبيهات التَدقيق" : "Audit alerts",
      desc: isRtl
        ? "إِشعارات تِلقائيّة عَلى أَحداث مُحَدّدة"
        : "Automatic alerts on specific events",
    },
    {
      href: "/dashboard/diagnostics",
      icon: Database,
      label: isRtl ? "تَشخيص النِظام" : "System diagnostics",
      desc: isRtl
        ? "حالة الـ migrations والمَهامّ الفاشِلة"
        : "Migration status and failed jobs",
    },
    {
      href: "/dashboard/command",
      icon: ShieldAlert,
      label: isRtl ? "غُرفة العَمَليّات" : "Command center",
      desc: isRtl
        ? "اللَوْحة العامّة لِصِحّة المنصّة"
        : "Platform health overview",
    },
  ];

  return (
    <section className="rounded-2xl border border-border/60 bg-card p-5">
      <div className="text-xs uppercase tracking-wider text-muted-foreground/80 font-semibold mb-3">
        {isRtl ? "روابِط سَريعة" : "Quick admin links"}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg border border-border/60 p-3 hover:border-primary/40 hover:bg-primary/5 transition-colors group"
              data-testid={`super-admin-shortcut-${item.href.replace(/\//g, "-")}`}
            >
              <div className="flex items-start gap-2">
                <Icon className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-foreground flex items-center gap-1">
                    {item.label}
                    <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-60 transition-opacity" />
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {item.desc}
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function Input({
  placeholder,
  value,
  onChange,
  testId,
}: {
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  testId?: string;
}) {
  return (
    <UiInput
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      data-testid={testId}
      className="h-9 text-sm"
    />
  );
}
