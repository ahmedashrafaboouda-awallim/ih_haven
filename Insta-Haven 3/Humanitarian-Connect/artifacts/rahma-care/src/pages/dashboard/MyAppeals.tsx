import { useEffect, useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Megaphone,
  Plus,
  Send,
  Pencil,
  CheckCircle2,
  Trash2,
  Eye,
  Users,
  Clock,
  Loader2,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const STATUSES = [
  "draft",
  "pending_review",
  "published",
  "rejected",
  "fulfilled",
  "withdrawn",
] as const;
const URGENCIES = ["critical", "high", "medium", "low"] as const;
const CATEGORIES = [
  "food",
  "water",
  "medicine",
  "medical_supplies",
  "shelter",
  "clothing",
  "fuel",
  "evacuation",
  "psychosocial",
  "cash",
  "logistics",
  "other",
] as const;
const GOVS = [
  "North Gaza",
  "Gaza City",
  "Central Gaza",
  "Khan Yunis",
  "Rafah",
] as const;

const STATUS_LABEL: Record<string, { ar: string; en: string; cls: string }> = {
  draft: {
    ar: "مسوّدة",
    en: "Draft",
    cls: "bg-slate-100 text-slate-700 border-slate-200",
  },
  pending_review: {
    ar: "بانتظار المراجعة",
    en: "Pending review",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
  published: {
    ar: "منشورة",
    en: "Published",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  rejected: {
    ar: "مرفوضة",
    en: "Rejected",
    cls: "bg-red-50 text-red-700 border-red-200",
  },
  fulfilled: {
    ar: "مكتملة",
    en: "Fulfilled",
    cls: "bg-sky-50 text-sky-700 border-sky-200",
  },
  withdrawn: {
    ar: "مسحوبة",
    en: "Withdrawn",
    cls: "bg-stone-50 text-stone-600 border-stone-200",
  },
};

const URGENCY_LABEL: Record<string, { ar: string; en: string }> = {
  critical: { ar: "حرجة", en: "Critical" },
  high: { ar: "عالية", en: "High" },
  medium: { ar: "متوسّطة", en: "Medium" },
  low: { ar: "منخفضة", en: "Low" },
};

const CATEGORY_LABEL: Record<string, { ar: string; en: string }> = {
  food: { ar: "طعام", en: "Food" },
  water: { ar: "ماء", en: "Water" },
  medicine: { ar: "دواء", en: "Medicine" },
  medical_supplies: { ar: "مستلزمات طبيّة", en: "Medical supplies" },
  shelter: { ar: "مأوى", en: "Shelter" },
  clothing: { ar: "ملابس", en: "Clothing" },
  fuel: { ar: "وقود", en: "Fuel" },
  evacuation: { ar: "إخلاء", en: "Evacuation" },
  psychosocial: { ar: "دعم نفسي", en: "Psychosocial" },
  cash: { ar: "تبرّع نقديّ", en: "Cash" },
  logistics: { ar: "لوجستيّات", en: "Logistics" },
  other: { ar: "أخرى", en: "Other" },
};

type Appeal = {
  id: string;
  responderId: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  urgency: string;
  categories: string[];
  targetGovernorate: string;
  targetQuantity: string;
  deadline: string | null;
  contactPhone: string;
  contactEmail: string;
  contactNotes: string;
  status: string;
  publishedAt: string | null;
  fulfilledAt: string | null;
  rejectionReason: string;
  responseCount: number;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
};

type Responder = { id: string; name: string };

type FormState = {
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  urgency: string;
  categories: string[];
  targetGovernorate: string;
  targetQuantity: string;
  deadline: string;
  contactPhone: string;
  contactEmail: string;
  contactNotes: string;
};

const emptyForm: FormState = {
  titleAr: "",
  titleEn: "",
  bodyAr: "",
  bodyEn: "",
  urgency: "medium",
  categories: [],
  targetGovernorate: "",
  targetQuantity: "",
  deadline: "",
  contactPhone: "",
  contactEmail: "",
  contactNotes: "",
};

export default function MyAppeals() {
  const { isRtl } = useLanguage();
  const [entries, setEntries] = useState<Appeal[]>([]);
  const [responder, setResponder] = useState<Responder | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Appeal | "new" | null>(null);
  const [responsesFor, setResponsesFor] = useState<Appeal | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/appeals/me`, { credentials: "include" });
      if (r.ok) {
        const j = (await r.json()) as { entries: Appeal[]; responder: Responder | null };
        setEntries(j.entries);
        setResponder(j.responder);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const counters = useMemo(() => {
    const c: Record<string, number> = {};
    entries.forEach((a) => {
      c[a.status] = (c[a.status] ?? 0) + 1;
    });
    return c;
  }, [entries]);

  return (
    <DashboardLayout>
      <div dir={isRtl ? "rtl" : "ltr"} className="space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2">
              <Megaphone className="h-6 w-6 text-emerald-700" />
              {isRtl ? "مناشداتي" : "My Appeals"}
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              {isRtl
                ? "أَنشئ مناشدات نيابةً عن مؤسّستك. كلّ مناشدة تخضع لمراجعة سريعة من فريق التوثيق قبل ظهورها على الجدار العامّ."
                : "Create appeals on behalf of your organization. Each one is briefly reviewed by the verification team before appearing on the public board."}
            </p>
            {responder && (
              <p className="mt-2 text-xs text-slate-500">
                {isRtl ? "بصفتك ممثّل: " : "Posting as: "}
                <span className="font-medium text-slate-700">{responder.name}</span>
              </p>
            )}
          </div>
          {responder && (
            <Button
              onClick={() => setEditing("new")}
              className="bg-emerald-700 hover:bg-emerald-800"
              data-testid="appeals-new-button"
            >
              <Plus className="h-4 w-4 me-2" />
              {isRtl ? "مناشدة جديدة" : "New appeal"}
            </Button>
          )}
        </header>

        {!responder && !loading ? (
          <Card className="p-8 text-center bg-amber-50 border-amber-200">
            <Megaphone className="h-10 w-10 mx-auto text-amber-600/70" />
            <h3 className="mt-3 text-lg font-medium text-amber-900">
              {isRtl
                ? "تحتاج إلى ملفّ شريك معتمد قبل نشر المناشدات"
                : "You need an approved partner profile before posting appeals"}
            </h3>
            <p className="mt-2 text-sm text-amber-800/80">
              {isRtl
                ? "أَكمِل ملفّك في «بياناتي» وارفع وثائق التحقّق في «مستنداتي». بعد اعتماد فريق التوثيق ستتمكّن من إنشاء مناشدات."
                : "Complete your profile in My Listing and upload verification documents in My Documents. Once the team approves you, you can create appeals."}
            </p>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
              {STATUSES.map((s) => (
                <Card key={s} className="p-3 border-slate-200">
                  <div className="text-[10px] uppercase tracking-wide text-slate-500">
                    {isRtl ? STATUS_LABEL[s].ar : STATUS_LABEL[s].en}
                  </div>
                  <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
                    {isRtl
                      ? (counters[s] ?? 0).toLocaleString("ar-EG")
                      : (counters[s] ?? 0)}
                  </div>
                </Card>
              ))}
            </div>

            <Card className="overflow-hidden border-slate-200">
              {loading ? (
                <div className="p-10 grid place-items-center">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
                </div>
              ) : entries.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-sm text-slate-600">
                    {isRtl
                      ? "لم تُنشئ أيّ مناشدة بعد. ابدأ بأوّل واحدة."
                      : "You haven't created any appeals yet. Start your first one."}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {entries.map((a) => (
                    <AppealRow
                      key={a.id}
                      appeal={a}
                      isRtl={isRtl}
                      onEdit={() => setEditing(a)}
                      onViewResponses={() => setResponsesFor(a)}
                      onAfterAction={load}
                    />
                  ))}
                </div>
              )}
            </Card>
          </>
        )}
      </div>

      {editing && (
        <AppealEditor
          appeal={editing === "new" ? null : editing}
          isRtl={isRtl}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}

      {responsesFor && (
        <ResponsesDialog
          appeal={responsesFor}
          isRtl={isRtl}
          onClose={() => setResponsesFor(null)}
        />
      )}
    </DashboardLayout>
  );
}

function AppealRow({
  appeal,
  isRtl,
  onEdit,
  onViewResponses,
  onAfterAction,
}: {
  appeal: Appeal;
  isRtl: boolean;
  onEdit: () => void;
  onViewResponses: () => void;
  onAfterAction: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const status = STATUS_LABEL[appeal.status];
  const title = isRtl ? appeal.titleAr || appeal.titleEn : appeal.titleEn || appeal.titleAr;

  const doAction = async (path: string, action: string) => {
    setBusy(action);
    try {
      await fetch(`${API_BASE}/appeals/me/${appeal.id}/${path}`, {
        method: "POST",
        credentials: "include",
      });
      onAfterAction();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="p-4 flex flex-wrap items-start gap-4">
      <div className="flex-1 min-w-[220px]">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="outline" className={`${status.cls} text-[10px]`}>
            {isRtl ? status.ar : status.en}
          </Badge>
          <Badge variant="secondary" className="text-[10px] capitalize">
            {isRtl ? URGENCY_LABEL[appeal.urgency].ar : URGENCY_LABEL[appeal.urgency].en}
          </Badge>
          {appeal.targetGovernorate && (
            <span className="text-xs text-slate-500">{appeal.targetGovernorate}</span>
          )}
        </div>
        <h3 className="mt-2 text-sm font-medium text-slate-900 line-clamp-2">
          {title || (isRtl ? "(بدون عنوان)" : "(no title)")}
        </h3>
        {appeal.rejectionReason && (
          <p className="mt-1 text-xs text-red-600">
            {isRtl ? "سبب الرفض: " : "Reason: "} {appeal.rejectionReason}
          </p>
        )}
        <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3 w-3" />
            {appeal.viewCount}
          </span>
          <button
            type="button"
            onClick={onViewResponses}
            className="inline-flex items-center gap-1 hover:text-emerald-700"
          >
            <Users className="h-3 w-3" />
            {appeal.responseCount} {isRtl ? "عرض مساعدة" : "offers"}
          </button>
          {appeal.deadline && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {new Date(appeal.deadline).toLocaleDateString(
                isRtl ? "ar-EG" : "en-US",
              )}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(appeal.status === "draft" || appeal.status === "pending_review" || appeal.status === "published" || appeal.status === "withdrawn") && (
          <Button size="sm" variant="outline" onClick={onEdit} data-testid={`appeal-edit-${appeal.id}`}>
            <Pencil className="h-3.5 w-3.5 me-1" />
            {isRtl ? "تعديل" : "Edit"}
          </Button>
        )}
        {appeal.status === "published" && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => doAction("fulfill", "fulfill")}
              disabled={busy !== null}
              className="border-sky-300 text-sky-700 hover:bg-sky-50"
            >
              {busy === "fulfill" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 me-1" />
              )}
              {isRtl ? "تمّت تلبيتها" : "Mark fulfilled"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => doAction("withdraw", "withdraw")}
              disabled={busy !== null}
              className="border-red-200 text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5 me-1" />
              {isRtl ? "سحب" : "Withdraw"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function AppealEditor({
  appeal,
  isRtl,
  onClose,
  onSaved,
}: {
  appeal: Appeal | null;
  isRtl: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<FormState>(() =>
    appeal
      ? {
          titleAr: appeal.titleAr,
          titleEn: appeal.titleEn,
          bodyAr: appeal.bodyAr,
          bodyEn: appeal.bodyEn,
          urgency: appeal.urgency,
          categories: appeal.categories,
          targetGovernorate: appeal.targetGovernorate,
          targetQuantity: appeal.targetQuantity,
          deadline: appeal.deadline ? appeal.deadline.slice(0, 10) : "",
          contactPhone: appeal.contactPhone,
          contactEmail: appeal.contactEmail,
          contactNotes: appeal.contactNotes,
        }
      : emptyForm,
  );
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggleCategory = (c: string) => {
    setForm((f) =>
      f.categories.includes(c)
        ? { ...f, categories: f.categories.filter((x) => x !== c) }
        : { ...f, categories: [...f.categories, c] },
    );
  };

  const submit = async (submitForReview: boolean) => {
    setErr(null);
    if (!form.titleAr.trim() && !form.titleEn.trim()) {
      setErr(isRtl ? "أَدخل عنوانًا بالعربية أو بالإنجليزية." : "Enter a title in Arabic or English.");
      return;
    }
    if (!form.bodyAr.trim() && !form.bodyEn.trim()) {
      setErr(isRtl ? "أَدخل وصفًا للمناشدة." : "Add a description.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
        submitForReview,
      };
      const url = appeal ? `${API_BASE}/appeals/me/${appeal.id}` : `${API_BASE}/appeals`;
      const method = appeal ? "PATCH" : "POST";
      const r = await fetch(url, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!r.ok) {
        setErr(isRtl ? "تعذّر الحفظ." : "Could not save.");
        setSaving(false);
        return;
      }
      onSaved();
    } catch {
      setErr(isRtl ? "خطأ في الشبكة." : "Network error.");
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" dir={isRtl ? "rtl" : "ltr"}>
        <DialogHeader>
          <DialogTitle>
            {appeal
              ? isRtl
                ? "تعديل المناشدة"
                : "Edit appeal"
              : isRtl
                ? "إنشاء مناشدة جديدة"
                : "Create new appeal"}
          </DialogTitle>
          <DialogDescription>
            {isRtl
              ? "املأ الحقول بالعربية والإنجليزية لأكبر وصول. ستُراجَع المناشدة قبل النشر."
              : "Fill the fields in both Arabic and English for maximum reach. Each appeal is reviewed before publication."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-700">
                {isRtl ? "العنوان (عربي)" : "Title (Arabic)"}
              </label>
              <Input
                aria-label={isRtl ? "العنوان (عربي)" : "Title (Arabic)"}
                value={form.titleAr}
                onChange={(e) => setForm((f) => ({ ...f, titleAr: e.target.value }))}
                dir="rtl"
                placeholder="مناشدة عاجلة لـ…"
                data-testid="appeal-form-title-ar"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">
                {isRtl ? "العنوان (إنجليزي)" : "Title (English)"}
              </label>
              <Input
                aria-label={isRtl ? "العنوان (إنجليزي)" : "Title (English)"}
                value={form.titleEn}
                onChange={(e) => setForm((f) => ({ ...f, titleEn: e.target.value }))}
                placeholder="Urgent appeal for…"
                data-testid="appeal-form-title-en"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-700">
                {isRtl ? "الوصف (عربي)" : "Description (Arabic)"}
              </label>
              <Textarea
                aria-label={isRtl ? "الوصف (عربي)" : "Description (Arabic)"}
                value={form.bodyAr}
                onChange={(e) => setForm((f) => ({ ...f, bodyAr: e.target.value }))}
                dir="rtl"
                rows={5}
                data-testid="appeal-form-body-ar"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">
                {isRtl ? "الوصف (إنجليزي)" : "Description (English)"}
              </label>
              <Textarea
                aria-label={isRtl ? "الوصف (إنجليزي)" : "Description (English)"}
                value={form.bodyEn}
                onChange={(e) => setForm((f) => ({ ...f, bodyEn: e.target.value }))}
                rows={5}
                data-testid="appeal-form-body-en"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-700">
                {isRtl ? "الأولويّة" : "Urgency"}
              </label>
              <Select value={form.urgency} onValueChange={(v) => setForm((f) => ({ ...f, urgency: v }))}>
                <SelectTrigger aria-label={isRtl ? "الأولويّة" : "Urgency"}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {URGENCIES.map((u) => (
                    <SelectItem key={u} value={u}>
                      {isRtl ? URGENCY_LABEL[u].ar : URGENCY_LABEL[u].en}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">
                {isRtl ? "المحافظة" : "Governorate"}
              </label>
              <Select value={form.targetGovernorate || "__none"} onValueChange={(v) => setForm((f) => ({ ...f, targetGovernorate: v === "__none" ? "" : v }))}>
                <SelectTrigger aria-label={isRtl ? "المحافظة" : "Governorate"}><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">—</SelectItem>
                  {GOVS.map((g) => (
                    <SelectItem key={g} value={g}>{g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">
                {isRtl ? "المهلة (اختياريّة)" : "Deadline (optional)"}
              </label>
              <Input
                aria-label={isRtl ? "المهلة (اختياريّة)" : "Deadline (optional)"}
                type="date"
                value={form.deadline}
                onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700">
              {isRtl ? "الفئات" : "Categories"}
            </label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => {
                const active = form.categories.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCategory(c)}
                    className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                      active
                        ? "bg-emerald-700 text-white border-emerald-700"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                    data-testid={`appeal-cat-${c}`}
                  >
                    {isRtl ? CATEGORY_LABEL[c].ar : CATEGORY_LABEL[c].en}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700">
              {isRtl ? "الكميّة المستهدَفة (اختياريّة)" : "Target quantity (optional)"}
            </label>
            <Input
              aria-label={isRtl ? "الكميّة المستهدَفة (اختياريّة)" : "Target quantity (optional)"}
              value={form.targetQuantity}
              onChange={(e) => setForm((f) => ({ ...f, targetQuantity: e.target.value }))}
              placeholder={isRtl ? "مثال: ١٠٠٠ وجبة، ٢٠٠ بطّانية…" : "e.g. 1000 meals, 200 blankets…"}
            />
          </div>

          <fieldset className="rounded-lg border border-slate-200 p-3 space-y-2">
            <legend className="text-xs font-medium text-slate-700 px-1">
              {isRtl ? "كيف يصل إليك المتطوّعون" : "How helpers can reach you"}
            </legend>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input
                aria-label={isRtl ? "هاتف" : "Phone"}
                placeholder={isRtl ? "هاتف" : "Phone"}
                value={form.contactPhone}
                onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))}
              />
              <Input
                aria-label={isRtl ? "بريد إلكتروني" : "Email"}
                type="email"
                placeholder={isRtl ? "بريد إلكتروني" : "Email"}
                value={form.contactEmail}
                onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))}
              />
            </div>
            <Textarea
              aria-label={isRtl ? "تعليمات إضافيّة (اختياريّة)" : "Extra instructions (optional)"}
              rows={2}
              placeholder={isRtl ? "تعليمات إضافيّة (اختياريّة)" : "Extra instructions (optional)"}
              value={form.contactNotes}
              onChange={(e) => setForm((f) => ({ ...f, contactNotes: e.target.value }))}
            />
          </fieldset>

          {err && <p className="text-xs text-red-600">{err}</p>}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {isRtl ? "إلغاء" : "Cancel"}
          </Button>
          <Button variant="outline" onClick={() => submit(false)} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : isRtl ? "حفظ كمسوّدة" : "Save as draft"}
          </Button>
          <Button
            onClick={() => submit(true)}
            disabled={saving}
            className="bg-emerald-700 hover:bg-emerald-800"
            data-testid="appeal-form-submit"
          >
            <Send className="h-4 w-4 me-2" />
            {isRtl ? "أرسل للمراجعة" : "Submit for review"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResponsesDialog({
  appeal,
  isRtl,
  onClose,
}: {
  appeal: Appeal;
  isRtl: boolean;
  onClose: () => void;
}) {
  const [responses, setResponses] = useState<{
    id: string;
    helperName: string;
    helperContact: string;
    message: string;
    countryCode: string;
    createdAt: string;
  }[] | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/appeals/me/${appeal.id}/responses`, { credentials: "include" })
      .then((r) => r.json())
      .then((j) => setResponses(j.entries ?? []))
      .catch(() => setResponses([]));
  }, [appeal.id]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto" dir={isRtl ? "rtl" : "ltr"}>
        <DialogHeader>
          <DialogTitle>
            {isRtl ? "عروض المساعدة" : "Help offers"}
          </DialogTitle>
          <DialogDescription>
            {isRtl ? appeal.titleAr || appeal.titleEn : appeal.titleEn || appeal.titleAr}
          </DialogDescription>
        </DialogHeader>
        {responses === null ? (
          <div className="grid place-items-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
          </div>
        ) : responses.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">
            {isRtl ? "لا توجد عروض بعد." : "No offers yet."}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {responses.map((r) => (
              <div key={r.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium text-slate-900 text-sm">
                    {r.helperName}
                    {r.countryCode && (
                      <span className="ms-2 text-xs text-slate-500">({r.countryCode})</span>
                    )}
                  </div>
                  <span className="text-xs text-slate-400">
                    {new Date(r.createdAt).toLocaleString(isRtl ? "ar-EG" : "en-US")}
                  </span>
                </div>
                {r.helperContact && (
                  <div className="mt-1 text-xs text-emerald-700">
                    {r.helperContact}
                  </div>
                )}
                {r.message && (
                  <p className="mt-1 text-sm text-slate-700 whitespace-pre-wrap">
                    {r.message}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
