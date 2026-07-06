import React from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import {
  PenSquare,
  Megaphone,
  Newspaper,
  Mic,
  Heart,
  Globe,
  Save,
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Sparkles,
  Layout,
  FileText,
  Users,
} from "lucide-react";

type SiteContentBlock = {
  key: string;
  type: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  isActive: boolean;
  metadata?: string | null;
  updatedAt?: string;
};

type BlockMeta = {
  key: string;
  labelEn: string;
  labelAr: string;
  descriptionEn: string;
  descriptionAr: string;
  hasTitle?: boolean;
  hasToggle?: boolean;
  rows?: number;
  icon: typeof Megaphone;
};

const BLOCK_DEFINITIONS: BlockMeta[] = [
  {
    key: "announcement_banner",
    labelEn: "Announcement Banner",
    labelAr: "شريط الإعلان",
    descriptionEn: "A site-wide banner shown at the top of the homepage. Use for urgent updates.",
    descriptionAr: "شريط يظهر أعلى الصفحة الرئيسية لكل الزوّار. استخدمه للتنبيهات العاجلة.",
    hasTitle: true,
    hasToggle: true,
    rows: 2,
    icon: Megaphone,
  },
  {
    key: "platform_alert",
    labelEn: "Platform-Wide Alert",
    labelAr: "تنبيه على مستوى المنصة",
    descriptionEn: "An emergency alert shown across all pages.",
    descriptionAr: "تنبيه طارئ يظهر في كل الصفحات.",
    hasTitle: true,
    hasToggle: true,
    rows: 2,
    icon: AlertTriangle,
  },
  {
    key: "homepage_hero_subtitle",
    labelEn: "Homepage Hero Tagline",
    labelAr: "شِعار الصفحة الرئيسية",
    descriptionEn: "The headline tagline shown under the main title on the homepage.",
    descriptionAr: "العبارة الرئيسية أسفل العنوان الكبير في الصفحة الرئيسية.",
    hasToggle: true,
    rows: 2,
    icon: Sparkles,
  },
  {
    key: "homepage_mission",
    labelEn: "Homepage Mission Statement",
    labelAr: "بيان مهمتنا في الرئيسية",
    descriptionEn: "Short mission statement shown on the homepage.",
    descriptionAr: "بيان مهمتنا المختصر الظاهر في الصفحة الرئيسية.",
    hasToggle: true,
    rows: 3,
    icon: Heart,
  },
  {
    key: "homepage_cta_primary",
    labelEn: "Primary Call-to-Action",
    labelAr: "زر الإجراء الأساسي",
    descriptionEn: "The primary action button text on the homepage hero.",
    descriptionAr: "نص الزر الرئيسي في الصفحة الرئيسية.",
    hasToggle: true,
    rows: 1,
    icon: Layout,
  },
  {
    key: "homepage_impact_caption",
    labelEn: "Impact Bar Caption",
    labelAr: "وصف شريط التأثير",
    descriptionEn: "Caption shown above the live impact statistics.",
    descriptionAr: "النص الذي يظهر فوق إحصائيات التأثير الحيّة.",
    hasToggle: true,
    rows: 1,
    icon: FileText,
  },
  {
    key: "footer_message",
    labelEn: "Footer Message",
    labelAr: "رسالة التذييل",
    descriptionEn: "Custom message shown in the site footer.",
    descriptionAr: "رسالة مخصصة في تذييل الموقع.",
    hasToggle: true,
    rows: 1,
    icon: Globe,
  },
  {
    key: "about_mission",
    labelEn: "About Page — Mission",
    labelAr: "صفحة من نحن — المهمة",
    descriptionEn: "Mission section text on the About page.",
    descriptionAr: "نص قسم المهمة في صفحة من نحن.",
    hasTitle: true,
    hasToggle: true,
    rows: 4,
    icon: Heart,
  },
  {
    key: "about_vision",
    labelEn: "About Page — Vision",
    labelAr: "صفحة من نحن — الرؤية",
    descriptionEn: "Vision section text on the About page.",
    descriptionAr: "نص قسم الرؤية في صفحة من نحن.",
    hasTitle: true,
    hasToggle: true,
    rows: 4,
    icon: Sparkles,
  },
];

const QUICK_LINKS = [
  {
    href: "/dashboard/daily-briefs",
    labelEn: "Daily Briefs",
    labelAr: "يَوْميّات غزّة",
    descEn: "Write and publish daily situation reports",
    descAr: "اكتب وانشُر تقارير الوضع اليومية",
    icon: Newspaper,
    color: "from-emerald-500/15 to-emerald-500/5 text-emerald-700 dark:text-emerald-300",
  },
  {
    href: "/dashboard/letters",
    labelEn: "Letters to Gaza",
    labelAr: "رَسائل إلى غَزّة",
    descEn: "Moderate global solidarity letters",
    descAr: "راجع رسائل التضامن العالمية",
    icon: Megaphone,
    color: "from-amber-500/15 to-amber-500/5 text-amber-700 dark:text-amber-300",
  },
  {
    href: "/dashboard/voices",
    labelEn: "Voices from Gaza",
    labelAr: "أَصوات مِن غَزّة",
    descEn: "Review and feature audio testimonies",
    descAr: "راجع وابرز الشهادات الصوتية",
    icon: Mic,
    color: "from-rose-500/15 to-rose-500/5 text-rose-700 dark:text-rose-300",
  },
  {
    href: "/dashboard/martyrs",
    labelEn: "Martyrs Registry",
    labelAr: "سجلّ الشهداء",
    descEn: "Curate the martyrs registry entries",
    descAr: "أدِر سجل الشهداء",
    icon: Heart,
    color: "from-stone-500/15 to-stone-500/5 text-stone-700 dark:text-stone-300",
  },
  {
    href: "/dashboard/bridges",
    labelEn: "Solidarity Bridges",
    labelAr: "جُسور التَضامُن",
    descEn: "Connect global letters with local voices",
    descAr: "اربط الرسائل العالمية بالأصوات المحلية",
    icon: Users,
    color: "from-sky-500/15 to-sky-500/5 text-sky-700 dark:text-sky-300",
  },
];

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function ContentHub() {
  const { language, isRtl } = useLanguage();
  const [blocks, setBlocks] = React.useState<Record<string, SiteContentBlock>>({});
  const [drafts, setDrafts] = React.useState<Record<string, Partial<SiteContentBlock>>>({});
  const [loading, setLoading] = React.useState(true);
  const [savingKey, setSavingKey] = React.useState<string | null>(null);
  const [savedKey, setSavedKey] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const loadBlocks = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/content/blocks`);
      if (!res.ok) throw new Error("load failed");
      const data = await res.json();
      const map: Record<string, SiteContentBlock> = {};
      for (const b of data.blocks ?? []) map[b.key] = b;
      setBlocks(map);
      setDrafts({});
      setError(null);
    } catch {
      setError(isRtl ? "تعذّر تحميل المحتوى" : "Failed to load content");
    } finally {
      setLoading(false);
    }
  }, [isRtl]);

  React.useEffect(() => {
    void loadBlocks();
  }, [loadBlocks]);

  const getValue = <K extends keyof SiteContentBlock>(key: string, field: K): SiteContentBlock[K] => {
    const draft = drafts[key];
    if (draft && field in draft) return draft[field] as SiteContentBlock[K];
    const block = blocks[key];
    if (block) return block[field];
    return ("" as unknown) as SiteContentBlock[K];
  };

  const updateDraft = (key: string, field: keyof SiteContentBlock, value: string | boolean) => {
    setDrafts((prev) => ({ ...prev, [key]: { ...(prev[key] ?? {}), [field]: value } }));
    setSavedKey(null);
  };

  const isDirty = (key: string) => Boolean(drafts[key] && Object.keys(drafts[key]!).length > 0);

  const saveBlock = async (key: string) => {
    const draft = drafts[key];
    if (!draft) return;
    setSavingKey(key);
    setSavedKey(null);
    try {
      const res = await fetch(`${apiBase}/content/blocks/${encodeURIComponent(key)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify(draft),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(txt || "save failed");
      }
      const data = await res.json();
      setBlocks((prev) => ({ ...prev, [key]: data.block }));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setSavedKey(key);
      window.setTimeout(() => setSavedKey((curr) => (curr === key ? null : curr)), 2400);
    } catch {
      setError(isRtl ? "تعذّر حفظ التعديلات" : "Failed to save changes");
    } finally {
      setSavingKey(null);
    }
  };

  const activeCount = Object.values(blocks).filter((b) => b.isActive).length;
  const totalCount = Object.values(blocks).length;
  const announcementActive = blocks["announcement_banner"]?.isActive ?? false;
  const alertActive = blocks["platform_alert"]?.isActive ?? false;

  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* Header */}
        <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-primary/8 via-background to-amber-500/5 p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <PenSquare className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl md:text-3xl font-display font-semibold text-foreground tracking-tight">
                  {isRtl ? "لَوحة كاتِب المحتوى" : "Content Writer Hub"}
                </h1>
                <p className="mt-1.5 text-sm text-muted-foreground max-w-2xl">
                  {isRtl
                    ? "تحكّم في كل محتوى الموقع — التنبيهات، شعار الرئيسية، بيان المهمة، يوميّات غزّة، الرسائل، والأصوات. كل تعديل يُسجَّل ويظهر فوراً."
                    : "Control every piece of website content — banners, hero text, mission, daily briefs, letters, and voices. Every edit is logged and goes live instantly."}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {activeCount} {isRtl ? "نَشِط" : "Active"}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted text-muted-foreground text-xs font-medium">
                <Layout className="h-3.5 w-3.5" />
                {totalCount} {isRtl ? "كَتَلة" : "Blocks"}
              </span>
              {announcementActive && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-medium">
                  <Megaphone className="h-3.5 w-3.5" />
                  {isRtl ? "شريط الإعلان مُفعَّل" : "Banner live"}
                </span>
              )}
              {alertActive && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {isRtl ? "تنبيه طارئ" : "Alert live"}
                </span>
              )}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Quick links to other content management areas */}
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80 mb-3">
            {isRtl ? "أَقسام المحتوى" : "Content Sections"}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {QUICK_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="group rounded-xl border border-border/60 bg-card hover:border-primary/40 hover:shadow-md transition-all p-4"
              >
                <div className="flex items-start gap-3">
                  <div className={`h-10 w-10 rounded-lg bg-gradient-to-br ${link.color} flex items-center justify-center shrink-0`}>
                    <link.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-base font-semibold text-foreground group-hover:text-primary transition-colors">
                      {isRtl ? link.labelAr : link.labelEn}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {isRtl ? link.descAr : link.descEn}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Content blocks editor */}
        <section>
          <div className="flex items-end justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                {isRtl ? "كَتَل محتوى الموقع" : "Site Content Blocks"}
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                {isRtl
                  ? "حرّر النصوص ثنائية اللغة، فعّل أو عطّل أي كَتَلة، وستنعكس التغييرات مباشرة على الموقع."
                  : "Edit bilingual content, toggle any block on/off, and changes go live immediately."}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="rounded-xl border border-border/60 bg-card p-12 text-center text-sm text-muted-foreground">
              {isRtl ? "جارٍ تحميل المحتوى…" : "Loading content…"}
            </div>
          ) : (
            <div className="space-y-4">
              {BLOCK_DEFINITIONS.map((meta) => {
                const block = blocks[meta.key];
                const dirty = isDirty(meta.key);
                const isSaving = savingKey === meta.key;
                const isSaved = savedKey === meta.key;
                const active = (getValue(meta.key, "isActive") as boolean) ?? false;
                const titleAr = (getValue(meta.key, "titleAr") as string) ?? "";
                const titleEn = (getValue(meta.key, "titleEn") as string) ?? "";
                const bodyAr = (getValue(meta.key, "bodyAr") as string) ?? "";
                const bodyEn = (getValue(meta.key, "bodyEn") as string) ?? "";

                return (
                  <div
                    key={meta.key}
                    data-testid={`content-block-${meta.key}`}
                    className={`rounded-xl border bg-card overflow-hidden transition-all ${
                      active ? "border-emerald-500/30 shadow-sm" : "border-border/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                          active ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground"
                        }`}>
                          <meta.icon className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-semibold text-foreground">
                            {isRtl ? meta.labelAr : meta.labelEn}
                          </h3>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {isRtl ? meta.descriptionAr : meta.descriptionEn}
                          </p>
                          {block?.updatedAt && (
                            <p className="text-[10.5px] text-muted-foreground/70 mt-1 font-mono">
                              {isRtl ? "آخر تعديل: " : "Updated: "}
                              {new Date(block.updatedAt).toLocaleString(language === "ar" ? "ar" : "en", {
                                dateStyle: "medium", timeStyle: "short",
                              })}
                            </p>
                          )}
                        </div>
                      </div>
                      {meta.hasToggle && (
                        <button
                          type="button"
                          onClick={() => updateDraft(meta.key, "isActive", !active)}
                          aria-pressed={active}
                          className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                            active
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25"
                              : "bg-muted text-muted-foreground hover:bg-muted/80"
                          }`}
                          data-testid={`toggle-${meta.key}`}
                        >
                          {active ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          {active ? (isRtl ? "ظاهر" : "Live") : (isRtl ? "مخفي" : "Hidden")}
                        </button>
                      )}
                    </div>

                    <div className="px-5 pb-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Arabic */}
                      <div className="space-y-2">
                        <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                          العربية
                        </label>
                        {meta.hasTitle && (
                          <input
                            type="text"
                            value={titleAr}
                            onChange={(e) => updateDraft(meta.key, "titleAr", e.target.value)}
                            placeholder="العنوان"
                            dir="rtl"
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            data-testid={`title-ar-${meta.key}`}
                          />
                        )}
                        {(meta.rows ?? 2) <= 1 ? (
                          <input
                            type="text"
                            value={bodyAr}
                            onChange={(e) => updateDraft(meta.key, "bodyAr", e.target.value)}
                            placeholder="النص"
                            dir="rtl"
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            data-testid={`body-ar-${meta.key}`}
                          />
                        ) : (
                          <textarea
                            value={bodyAr}
                            onChange={(e) => updateDraft(meta.key, "bodyAr", e.target.value)}
                            placeholder="النص"
                            dir="rtl"
                            rows={meta.rows ?? 2}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y"
                            data-testid={`body-ar-${meta.key}`}
                          />
                        )}
                      </div>

                      {/* English */}
                      <div className="space-y-2">
                        <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                          English
                        </label>
                        {meta.hasTitle && (
                          <input
                            type="text"
                            value={titleEn}
                            onChange={(e) => updateDraft(meta.key, "titleEn", e.target.value)}
                            placeholder="Title"
                            dir="ltr"
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            data-testid={`title-en-${meta.key}`}
                          />
                        )}
                        {(meta.rows ?? 2) <= 1 ? (
                          <input
                            type="text"
                            value={bodyEn}
                            onChange={(e) => updateDraft(meta.key, "bodyEn", e.target.value)}
                            placeholder="Text"
                            dir="ltr"
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            data-testid={`body-en-${meta.key}`}
                          />
                        ) : (
                          <textarea
                            value={bodyEn}
                            onChange={(e) => updateDraft(meta.key, "bodyEn", e.target.value)}
                            placeholder="Text"
                            dir="ltr"
                            rows={meta.rows ?? 2}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y"
                            data-testid={`body-en-${meta.key}`}
                          />
                        )}
                      </div>
                    </div>

                    <div className="px-5 pb-5 flex items-center justify-between gap-3 border-t border-border/40 pt-3">
                      <span className="text-xs text-muted-foreground font-mono">{meta.key}</span>
                      <div className="flex items-center gap-2">
                        {isSaved && (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {isRtl ? "تمّ الحفظ" : "Saved"}
                          </span>
                        )}
                        <Button
                          size="sm"
                          variant={dirty ? "default" : "outline"}
                          disabled={!dirty || isSaving}
                          onClick={() => saveBlock(meta.key)}
                          data-testid={`save-${meta.key}`}
                        >
                          <Save className="h-3.5 w-3.5 me-1.5" />
                          {isSaving
                            ? (isRtl ? "يُحفظ…" : "Saving…")
                            : (isRtl ? "حفظ التغييرات" : "Save changes")}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="rounded-xl border border-dashed border-border/60 bg-muted/20 p-5 text-xs text-muted-foreground leading-relaxed">
          <strong className="text-foreground font-semibold">
            {isRtl ? "ملاحظة:" : "Note:"}
          </strong>{" "}
          {isRtl
            ? "كل تعديل هنا يُسجَّل في سجل التدقيق ويظهر فوراً للزوّار. تأكّد من المحتوى قبل التفعيل."
            : "Every edit here is logged in the audit trail and goes live instantly to visitors. Double-check your content before activating."}
        </div>
      </div>
    </DashboardLayout>
  );
}
