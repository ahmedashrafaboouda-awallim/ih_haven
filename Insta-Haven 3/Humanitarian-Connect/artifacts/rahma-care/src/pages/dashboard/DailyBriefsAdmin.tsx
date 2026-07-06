import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/lib/i18n";
import {
  Newspaper,
  Plus,
  Pencil,
  Send,
  Archive,
  Undo2,
  Trash2,
  Calendar,
  Eye,
  AlertCircle,
  CheckCircle2,
  Save,
  X,
  Tag,
  Link2,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type BriefStatus = "draft" | "published" | "archived";

type AdminBrief = {
  id: string;
  briefDate: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  bodyAr: string;
  bodyEn: string;
  martyrsToday: number;
  injuredToday: number;
  displacedToday: number;
  aidTrucksEntered: number;
  governoratesAffected: string[];
  sourceUrls: string[];
  pullQuoteAr: string;
  pullQuoteEn: string;
  pullQuoteAttribution: string;
  status: BriefStatus;
  authoredByUserId: string | null;
  publishedAt: string | null;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
};

type FormState = {
  briefDate: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  bodyAr: string;
  bodyEn: string;
  martyrsToday: string;
  injuredToday: string;
  displacedToday: string;
  aidTrucksEntered: string;
  governoratesAffected: string;
  sourceUrls: string;
  pullQuoteAr: string;
  pullQuoteEn: string;
  pullQuoteAttribution: string;
};

function emptyForm(): FormState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    briefDate: today,
    titleAr: "",
    titleEn: "",
    summaryAr: "",
    summaryEn: "",
    bodyAr: "",
    bodyEn: "",
    martyrsToday: "0",
    injuredToday: "0",
    displacedToday: "0",
    aidTrucksEntered: "0",
    governoratesAffected: "",
    sourceUrls: "",
    pullQuoteAr: "",
    pullQuoteEn: "",
    pullQuoteAttribution: "",
  };
}

function fromBrief(b: AdminBrief): FormState {
  return {
    briefDate: b.briefDate,
    titleAr: b.titleAr,
    titleEn: b.titleEn,
    summaryAr: b.summaryAr,
    summaryEn: b.summaryEn,
    bodyAr: b.bodyAr,
    bodyEn: b.bodyEn,
    martyrsToday: String(b.martyrsToday),
    injuredToday: String(b.injuredToday),
    displacedToday: String(b.displacedToday),
    aidTrucksEntered: String(b.aidTrucksEntered),
    governoratesAffected: b.governoratesAffected.join(", "),
    sourceUrls: b.sourceUrls.join("\n"),
    pullQuoteAr: b.pullQuoteAr,
    pullQuoteEn: b.pullQuoteEn,
    pullQuoteAttribution: b.pullQuoteAttribution,
  };
}

function toPayload(f: FormState) {
  const govs = f.governoratesAffected
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const urls = f.sourceUrls
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    briefDate: f.briefDate,
    titleAr: f.titleAr.trim(),
    titleEn: f.titleEn.trim(),
    summaryAr: f.summaryAr.trim(),
    summaryEn: f.summaryEn.trim(),
    bodyAr: f.bodyAr.trim(),
    bodyEn: f.bodyEn.trim(),
    martyrsToday: Math.max(0, parseInt(f.martyrsToday) || 0),
    injuredToday: Math.max(0, parseInt(f.injuredToday) || 0),
    displacedToday: Math.max(0, parseInt(f.displacedToday) || 0),
    aidTrucksEntered: Math.max(0, parseInt(f.aidTrucksEntered) || 0),
    governoratesAffected: govs,
    sourceUrls: urls,
    pullQuoteAr: f.pullQuoteAr.trim(),
    pullQuoteEn: f.pullQuoteEn.trim(),
    pullQuoteAttribution: f.pullQuoteAttribution.trim(),
  };
}

function StatusPill({ status, isRtl }: { status: BriefStatus; isRtl: boolean }) {
  const map: Record<BriefStatus, { en: string; ar: string; className: string }> = {
    draft: {
      en: "Draft",
      ar: "مُسَوَّدة",
      className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    },
    published: {
      en: "Published",
      ar: "مَنشور",
      className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    },
    archived: {
      en: "Archived",
      ar: "مَحفوظ",
      className: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    },
  };
  const v = map[status];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${v.className}`}>
      {isRtl ? v.ar : v.en}
    </span>
  );
}

export default function DailyBriefsAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<BriefStatus | "all">("all");
  const [editing, setEditing] = useState<AdminBrief | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);

  const queueQuery = useQuery({
    queryKey: ["daily-briefs", "admin", "queue", statusFilter],
    queryFn: async () => {
      const url =
        statusFilter === "all"
          ? `${API_BASE}/daily-briefs/admin/queue`
          : `${API_BASE}/daily-briefs/admin/queue?status=${statusFilter}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as { ok: boolean; items: AdminBrief[] };
    },
  });

  const items = queueQuery.data?.items ?? [];

  const counts = useMemo(() => {
    const c = { draft: 0, published: 0, archived: 0 };
    for (const i of items) c[i.status]++;
    return c;
  }, [items]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["daily-briefs"] });

  const handleApiError = async (res: Response, fallback: string) => {
    let msg = fallback;
    try {
      const body = await res.json();
      msg = (isRtl && body.error_ar) || body.error_ar || body.error || fallback;
    } catch {}
    toast({ title: isRtl ? "تعذَّر الحفظ" : "Action failed", description: msg, variant: "destructive" });
  };

  const createMut = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_BASE}/daily-briefs/admin`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toPayload(form)),
      });
      if (!res.ok) {
        await handleApiError(res, isRtl ? "تعذَّر إنشاء التقرير." : "Could not create brief.");
        throw new Error("create failed");
      }
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: isRtl ? "تَمّ" : "Saved",
        description: isRtl ? "تَمّ إنشاء المُسَوَّدة." : "Draft created.",
      });
      setCreating(false);
      setForm(emptyForm());
      invalidate();
    },
  });

  const updateMut = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${API_BASE}/daily-briefs/admin/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toPayload(form)),
      });
      if (!res.ok) {
        await handleApiError(res, isRtl ? "تعذَّر تحديث التقرير." : "Could not update brief.");
        throw new Error("update failed");
      }
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: isRtl ? "تَمّ" : "Saved",
        description: isRtl ? "تَمّ تحديث المُسَوَّدة." : "Draft updated.",
      });
      setEditing(null);
      invalidate();
    },
  });

  const transitionMut = useMutation({
    mutationFn: async (args: { id: string; action: "publish" | "unpublish" | "archive" }) => {
      const res = await fetch(
        `${API_BASE}/daily-briefs/admin/${args.id}/${args.action}`,
        { method: "POST", credentials: "include" },
      );
      if (!res.ok) {
        await handleApiError(
          res,
          isRtl ? "تعذَّر تنفيذ الإجراء." : "Action failed.",
        );
        throw new Error("transition failed");
      }
      return await res.json();
    },
    onSuccess: (_d, args) => {
      const map = {
        publish: isRtl ? "تَمّ النَشر" : "Published",
        unpublish: isRtl ? "أُعيد للمُسَوَّدة" : "Reverted to draft",
        archive: isRtl ? "حُفِظ في الأرشيف" : "Archived",
      };
      toast({ title: map[args.action] });
      invalidate();
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${API_BASE}/daily-briefs/admin/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        await handleApiError(res, isRtl ? "تعذَّر الحذف." : "Delete failed.");
        throw new Error("delete failed");
      }
      return await res.json();
    },
    onSuccess: () => {
      toast({ title: isRtl ? "حُذِفَت المُسَوَّدة" : "Draft deleted" });
      invalidate();
    },
  });

  const startEdit = (b: AdminBrief) => {
    setEditing(b);
    setCreating(false);
    setForm(fromBrief(b));
  };

  const startCreate = () => {
    setCreating(true);
    setEditing(null);
    setForm(emptyForm());
  };

  const cancel = () => {
    setEditing(null);
    setCreating(false);
    setForm(emptyForm());
  };

  const showForm = creating || editing !== null;

  const filterButton = (key: BriefStatus | "all", labelEn: string, labelAr: string) => (
    <button
      type="button"
      key={key}
      onClick={() => setStatusFilter(key)}
      className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
        statusFilter === key
          ? "bg-primary text-primary-foreground"
          : "bg-muted text-muted-foreground hover:bg-muted/80"
      }`}
    >
      {isRtl ? labelAr : labelEn}
    </button>
  );

  return (
    <DashboardLayout>
      <div className="container mx-auto px-4 py-6 max-w-6xl">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Newspaper className="h-6 w-6 text-primary" />
              {isRtl ? "يَوْميّات غزّة — التحرير" : "Gaza Daily Brief — Editorial"}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {isRtl
                ? "حَرِّر التقرير اليوميّ، اضْبِط الأرقام والمَصادر، ثُمّ انشُر للعالم."
                : "Compose the daily brief, set numbers and sources, then publish for the world."}
            </p>
          </div>
          {!showForm && (
            <Button onClick={startCreate} data-testid="btn-new-brief">
              <Plus className="h-4 w-4 me-1" />
              {isRtl ? "تقرير جديد" : "New brief"}
            </Button>
          )}
        </div>

        {showForm && (
          <Card className="mb-6 border-primary/40">
            <CardContent className="p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  {creating ? <Plus className="h-5 w-5" /> : <Pencil className="h-5 w-5" />}
                  {creating
                    ? isRtl
                      ? "إنشاء مُسَوَّدة"
                      : "Create draft"
                    : isRtl
                      ? "تحرير المُسَوَّدة"
                      : "Edit draft"}
                </h2>
                <Button variant="ghost" size="sm" onClick={cancel}>
                  <X className="h-4 w-4 me-1" />
                  {isRtl ? "إلغاء" : "Cancel"}
                </Button>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="briefDate">
                    {isRtl ? "تاريخ التقرير" : "Brief date"}
                  </Label>
                  <Input
                    id="briefDate"
                    type="date"
                    value={form.briefDate}
                    onChange={(e) => setForm({ ...form, briefDate: e.target.value })}
                    data-testid="input-brief-date"
                  />
                </div>
                <div>
                  <Label htmlFor="govs">
                    {isRtl
                      ? "المحافظات المتأثّرة (مفصولة بفواصل)"
                      : "Governorates affected (comma-separated)"}
                  </Label>
                  <Input
                    id="govs"
                    placeholder={isRtl ? "غزة، خان يونس، رفح" : "Gaza, Khan Younis, Rafah"}
                    value={form.governoratesAffected}
                    onChange={(e) => setForm({ ...form, governoratesAffected: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="titleAr">العنوان (عربي)</Label>
                  <Input
                    id="titleAr"
                    dir="rtl"
                    value={form.titleAr}
                    onChange={(e) => setForm({ ...form, titleAr: e.target.value })}
                    data-testid="input-title-ar"
                  />
                </div>
                <div>
                  <Label htmlFor="titleEn">Title (English)</Label>
                  <Input
                    id="titleEn"
                    value={form.titleEn}
                    onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
                    data-testid="input-title-en"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="summaryAr">المُلَخَّص (عربي)</Label>
                  <Textarea
                    id="summaryAr"
                    rows={3}
                    dir="rtl"
                    value={form.summaryAr}
                    onChange={(e) => setForm({ ...form, summaryAr: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="summaryEn">Summary (English)</Label>
                  <Textarea
                    id="summaryEn"
                    rows={3}
                    value={form.summaryEn}
                    onChange={(e) => setForm({ ...form, summaryEn: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="bodyAr">المَتْن (عربي)</Label>
                  <Textarea
                    id="bodyAr"
                    rows={8}
                    dir="rtl"
                    value={form.bodyAr}
                    onChange={(e) => setForm({ ...form, bodyAr: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="bodyEn">Body (English)</Label>
                  <Textarea
                    id="bodyEn"
                    rows={8}
                    value={form.bodyEn}
                    onChange={(e) => setForm({ ...form, bodyEn: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <Label htmlFor="martyrs">{isRtl ? "شهداء" : "Martyred"}</Label>
                  <Input
                    id="martyrs"
                    type="number"
                    min={0}
                    value={form.martyrsToday}
                    onChange={(e) => setForm({ ...form, martyrsToday: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="injured">{isRtl ? "جرحى" : "Injured"}</Label>
                  <Input
                    id="injured"
                    type="number"
                    min={0}
                    value={form.injuredToday}
                    onChange={(e) => setForm({ ...form, injuredToday: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="displaced">{isRtl ? "نازحون" : "Displaced"}</Label>
                  <Input
                    id="displaced"
                    type="number"
                    min={0}
                    value={form.displacedToday}
                    onChange={(e) => setForm({ ...form, displacedToday: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="trucks">{isRtl ? "شاحنات إغاثة" : "Aid trucks"}</Label>
                  <Input
                    id="trucks"
                    type="number"
                    min={0}
                    value={form.aidTrucksEntered}
                    onChange={(e) => setForm({ ...form, aidTrucksEntered: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="quoteAr">اقتباس بارز (عربي)</Label>
                  <Textarea
                    id="quoteAr"
                    rows={3}
                    dir="rtl"
                    value={form.pullQuoteAr}
                    onChange={(e) => setForm({ ...form, pullQuoteAr: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="quoteEn">Pull quote (English)</Label>
                  <Textarea
                    id="quoteEn"
                    rows={3}
                    value={form.pullQuoteEn}
                    onChange={(e) => setForm({ ...form, pullQuoteEn: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="quoteAttr">
                  {isRtl ? "نِسبة الاقتباس (شخص أو منظّمة)" : "Quote attribution (person or org)"}
                </Label>
                <Input
                  id="quoteAttr"
                  value={form.pullQuoteAttribution}
                  onChange={(e) => setForm({ ...form, pullQuoteAttribution: e.target.value })}
                />
              </div>

              <div>
                <Label htmlFor="urls">
                  <Link2 className="inline h-3 w-3 me-1" />
                  {isRtl ? "روابط المَصادر (واحد في كلّ سطر)" : "Source URLs (one per line)"}
                </Label>
                <Textarea
                  id="urls"
                  rows={4}
                  placeholder="https://…"
                  value={form.sourceUrls}
                  onChange={(e) => setForm({ ...form, sourceUrls: e.target.value })}
                />
              </div>

              <div className="flex items-center gap-2 pt-2 flex-wrap">
                <Button
                  onClick={() => (creating ? createMut.mutate() : updateMut.mutate(editing!.id))}
                  disabled={
                    createMut.isPending ||
                    updateMut.isPending ||
                    !form.titleAr.trim() ||
                    !form.titleEn.trim() ||
                    !form.briefDate
                  }
                  data-testid="btn-save"
                >
                  <Save className="h-4 w-4 me-1" />
                  {createMut.isPending || updateMut.isPending
                    ? isRtl
                      ? "جارٍ الحفظ…"
                      : "Saving…"
                    : isRtl
                      ? "حفظ المُسَوَّدة"
                      : "Save draft"}
                </Button>
                {editing && editing.status === "draft" && (
                  <Button
                    variant="default"
                    className="bg-emerald-700 hover:bg-emerald-800"
                    onClick={() => transitionMut.mutate({ id: editing.id, action: "publish" })}
                    disabled={transitionMut.isPending}
                  >
                    <Send className="h-4 w-4 me-1" />
                    {isRtl ? "حفظ ونَشر" : "Save & publish"}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-wrap items-center gap-2 mb-4">
          {filterButton("all", `All (${items.length})`, `الكلّ (${items.length})`)}
          {filterButton("draft", `Drafts (${counts.draft})`, `مُسَوَّدات (${counts.draft})`)}
          {filterButton("published", `Published (${counts.published})`, `منشور (${counts.published})`)}
          {filterButton("archived", `Archived (${counts.archived})`, `مَحفوظ (${counts.archived})`)}
        </div>

        {queueQuery.isLoading && (
          <div className="text-center py-12 text-muted-foreground">
            {isRtl ? "جارٍ التحميل…" : "Loading…"}
          </div>
        )}

        {!queueQuery.isLoading && items.length === 0 && (
          <Card>
            <CardContent className="text-center py-12">
              <Newspaper className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
              <p className="text-muted-foreground">
                {isRtl ? "لا توجد تقارير في هذه الحالة." : "No briefs in this state."}
              </p>
            </CardContent>
          </Card>
        )}

        <div className="space-y-3">
          {items.map((b) => (
            <Card key={b.id} data-testid={`brief-row-${b.id}`}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <StatusPill status={b.status} isRtl={isRtl} />
                    <span className="text-xs text-muted-foreground tabular-nums flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {b.briefDate}
                    </span>
                    {b.status === "published" && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Eye className="h-3 w-3" />
                        {b.viewCount}
                      </span>
                    )}
                  </div>
                  <div className="font-medium truncate">{isRtl ? b.titleAr : b.titleEn}</div>
                  <div className="text-xs text-muted-foreground truncate mt-0.5">
                    {isRtl ? b.summaryAr : b.summaryEn}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  {b.status === "draft" && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => startEdit(b)}>
                        <Pencil className="h-3.5 w-3.5 me-1" />
                        {isRtl ? "تحرير" : "Edit"}
                      </Button>
                      <Button
                        size="sm"
                        className="bg-emerald-700 hover:bg-emerald-800 text-white"
                        onClick={() => transitionMut.mutate({ id: b.id, action: "publish" })}
                        disabled={transitionMut.isPending}
                      >
                        <Send className="h-3.5 w-3.5 me-1" />
                        {isRtl ? "نَشر" : "Publish"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => transitionMut.mutate({ id: b.id, action: "archive" })}
                        disabled={transitionMut.isPending}
                      >
                        <Archive className="h-3.5 w-3.5 me-1" />
                        {isRtl ? "أَرشَفة" : "Archive"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950"
                        aria-label={isRtl ? `حذف ${b.titleAr}` : `Delete ${b.titleEn}`}
                        onClick={() => {
                          if (window.confirm(isRtl ? "حذف نهائيّ؟" : "Delete permanently?")) {
                            deleteMut.mutate(b.id);
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                  {b.status === "published" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => transitionMut.mutate({ id: b.id, action: "unpublish" })}
                        disabled={transitionMut.isPending}
                      >
                        <Undo2 className="h-3.5 w-3.5 me-1" />
                        {isRtl ? "إلغاء النَشر" : "Unpublish"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => transitionMut.mutate({ id: b.id, action: "archive" })}
                        disabled={transitionMut.isPending}
                      >
                        <Archive className="h-3.5 w-3.5 me-1" />
                        {isRtl ? "أَرشَفة" : "Archive"}
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
