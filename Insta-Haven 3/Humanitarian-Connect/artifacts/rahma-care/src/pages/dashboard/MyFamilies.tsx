import { useEffect, useState } from "react";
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
  Heart,
  Plus,
  Loader2,
  Eye,
  Users,
  CheckCircle2,
  ShieldCheck,
  Pencil,
  Trash2,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
const NEEDS = [
  "food",
  "water",
  "medicine",
  "shelter",
  "clothing",
  "fuel",
  "school",
  "hygiene",
  "infant_care",
  "elder_care",
  "disability_care",
  "rent",
] as const;
const GOVS = ["North Gaza", "Gaza City", "Central Gaza", "Khan Yunis", "Rafah"] as const;
const STATUS_LABEL: Record<string, { ar: string; en: string; cls: string }> = {
  pending_review: { ar: "بانتظار المراجعة", en: "Pending review", cls: "bg-amber-500/15 text-amber-200 border-amber-500/30" },
  active: { ar: "نَشِطَة", en: "Active", cls: "bg-emerald-500/15 text-emerald-200 border-emerald-500/30" },
  fulfilled: { ar: "مُكتَمِلة الكَفالة", en: "Fulfilled", cls: "bg-sky-500/15 text-sky-200 border-sky-500/30" },
  paused: { ar: "موقوفة مؤقَّتًا", en: "Paused", cls: "bg-slate-500/15 text-slate-200 border-slate-500/30" },
  closed: { ar: "مُغلَقة", en: "Closed", cls: "bg-rose-500/15 text-rose-200 border-rose-500/30" },
};

interface Family {
  id: string;
  familyCodeAr: string;
  familyCodeEn: string;
  householdSize: number;
  childrenCount: number;
  elderCount: number;
  disabilityCount: number;
  governorate: string;
  originAreaAr: string;
  originAreaEn: string;
  storyAr: string;
  storyEn: string;
  urgentNeeds: string[];
  monthlyNeedUsd: number;
  targetSponsors: number;
  activeSponsorCount: number;
  pledgedAmountUsd: number;
  status: string;
  rejectionReason: string;
  verificationNotes: string;
  publishedAt: string | null;
  fulfilledAt: string | null;
  lastVerifiedAt: string | null;
  viewCount: number;
}

interface Sponsor {
  id: string;
  pledgeReference: string;
  sponsorName: string;
  sponsorEmail: string;
  sponsorCountry: string;
  monthlyAmountUsd: number;
  commitmentMonths: number;
  noteAr: string;
  noteEn: string;
  status: string;
  createdAt: string;
}

const blank = (): Partial<Family> => ({
  familyCodeAr: "",
  familyCodeEn: "",
  householdSize: 1,
  childrenCount: 0,
  elderCount: 0,
  disabilityCount: 0,
  governorate: "Gaza City",
  originAreaAr: "",
  originAreaEn: "",
  storyAr: "",
  storyEn: "",
  urgentNeeds: [],
  monthlyNeedUsd: 200,
  targetSponsors: 4,
  verificationNotes: "",
});

export default function MyFamilies() {
  const { language } = useLanguage();
  const isAr = language === "ar";
  const [entries, setEntries] = useState<Family[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<(Partial<Family> & { id?: string }) | null>(null);
  const [viewing, setViewing] = useState<Family | null>(null);
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [submitting, setSubmitting] = useState(false);

  async function reload() {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/family-sponsorships/me`, {
        credentials: "include",
      });
      const j = await res.json();
      setEntries(j.entries ?? []);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    reload();
  }, []);

  async function loadSponsors(f: Family) {
    setViewing(f);
    setSponsors([]);
    const r = await fetch(`${API_BASE}/family-sponsorships/me/${f.id}/sponsors`, {
      credentials: "include",
    });
    const j = await r.json();
    setSponsors(j.entries ?? []);
  }

  async function save() {
    if (!editing) return;
    setSubmitting(true);
    try {
      const url = editing.id
        ? `${API_BASE}/family-sponsorships/me/${editing.id}`
        : `${API_BASE}/family-sponsorships/me`;
      const method = editing.id ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      });
      if (res.ok) {
        setEditing(null);
        await reload();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function close(id: string) {
    if (!confirm(isAr ? "إغلاق ملفّ هذه العائلة؟" : "Close this family record?")) return;
    await fetch(`${API_BASE}/family-sponsorships/me/${id}/close`, {
      method: "POST",
      credentials: "include",
    });
    await reload();
  }

  async function reverify(id: string) {
    await fetch(`${API_BASE}/family-sponsorships/me/${id}/reverify`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes: "" }),
    });
    await reload();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Heart className="h-6 w-6 text-rose-400" />
              {isAr ? "عائلاتي للكَفالة" : "My Sponsored Families"}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              {isAr
                ? "سَجِّل عائلات نازحة تحتاج كَفالة شهريّة، وتابع التعَهُّدات الواردة."
                : "Register displaced families needing monthly sponsorship and track pledges."}
            </p>
          </div>
          <Button
            onClick={() => setEditing(blank())}
            className="bg-rose-500 hover:bg-rose-400"
            data-testid="btn-add-family"
          >
            <Plus className="me-2 h-4 w-4" />
            {isAr ? "تسجيل عائلة" : "Register family"}
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : entries.length === 0 ? (
          <Card className="p-12 text-center text-slate-400">
            {isAr
              ? "لم تُسَجِّل أيّ عائلة بعد."
              : "You haven't registered any families yet."}
          </Card>
        ) : (
          <div className="grid gap-4">
            {entries.map((f) => {
              const lbl = STATUS_LABEL[f.status];
              return (
                <Card key={f.id} className="p-5" data-testid={`row-family-${f.id}`}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex-1 min-w-[260px]">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-lg">
                          {isAr ? f.familyCodeAr : f.familyCodeEn}
                        </h3>
                        {lbl && (
                          <Badge className={`border ${lbl.cls}`}>
                            {lbl[isAr ? "ar" : "en"]}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        {f.householdSize} {isAr ? "أفراد" : "members"} · {f.childrenCount}{" "}
                        {isAr ? "أطفال" : "children"} · {f.governorate}
                      </p>
                      {f.rejectionReason && (
                        <p className="mt-2 text-xs text-rose-300">
                          {isAr ? "سبب الرفض" : "Rejection reason"}: {f.rejectionReason}
                        </p>
                      )}
                    </div>
                    <div className="text-end">
                      <p className="text-xs text-slate-400">
                        {isAr ? "كافلون" : "Sponsors"}
                      </p>
                      <p className="text-2xl font-bold text-emerald-300 tabular-nums">
                        {f.activeSponsorCount}/{f.targetSponsors}
                      </p>
                      <p className="text-xs text-slate-500">
                        ${f.pledgedAmountUsd}/{isAr ? "شهر" : "mo"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => loadSponsors(f)}
                    >
                      <Eye className="me-1 h-3 w-3" />
                      {isAr ? "الكافلون" : "Sponsors"}
                    </Button>
                    {f.status !== "closed" && (
                      <Button size="sm" variant="outline" onClick={() => setEditing(f)}>
                        <Pencil className="me-1 h-3 w-3" />
                        {isAr ? "تعديل" : "Edit"}
                      </Button>
                    )}
                    {(f.status === "active" || f.status === "paused") && (
                      <Button size="sm" variant="outline" onClick={() => reverify(f.id)}>
                        <ShieldCheck className="me-1 h-3 w-3" />
                        {isAr ? "تجديد التحقُّق" : "Re-verify"}
                      </Button>
                    )}
                    {f.status !== "closed" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-300"
                        onClick={() => close(f.id)}
                      >
                        <Trash2 className="me-1 h-3 w-3" />
                        {isAr ? "إغلاق" : "Close"}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit dialog */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing?.id
                ? isAr
                  ? "تعديل عائلة"
                  : "Edit family"
                : isAr
                  ? "تسجيل عائلة جديدة"
                  : "Register new family"}
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? "استخدم رمزًا مستعارًا (مثل عائلة الياسمين) ولا تُدرج أسماءً حقيقيّة."
                : "Use an alias (e.g. Family Yasmin); do not include real names."}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  aria-label={isAr ? "رمز العائلة (عربي)" : "Family code (Arabic)"}
                  placeholder="رمز العائلة (عربي)"
                  value={editing.familyCodeAr ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, familyCodeAr: e.target.value })
                  }
                />
                <Input
                  aria-label={isAr ? "رمز العائلة (إنجليزي)" : "Family code (English)"}
                  placeholder="Family code (English)"
                  value={editing.familyCodeEn ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, familyCodeEn: e.target.value })
                  }
                />
              </div>
              <div className="grid grid-cols-4 gap-3">
                <NumField
                  label={isAr ? "أفراد" : "Members"}
                  value={editing.householdSize ?? 1}
                  onChange={(v) => setEditing({ ...editing, householdSize: v })}
                />
                <NumField
                  label={isAr ? "أطفال" : "Children"}
                  value={editing.childrenCount ?? 0}
                  onChange={(v) => setEditing({ ...editing, childrenCount: v })}
                />
                <NumField
                  label={isAr ? "كبار سنّ" : "Elders"}
                  value={editing.elderCount ?? 0}
                  onChange={(v) => setEditing({ ...editing, elderCount: v })}
                />
                <NumField
                  label={isAr ? "إعاقة" : "Disability"}
                  value={editing.disabilityCount ?? 0}
                  onChange={(v) => setEditing({ ...editing, disabilityCount: v })}
                />
              </div>
              <Select
                value={editing.governorate ?? "Gaza City"}
                onValueChange={(v) => setEditing({ ...editing, governorate: v })}
              >
                <SelectTrigger aria-label={isAr ? "المحافظة" : "Governorate"}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GOVS.map((g) => (
                    <SelectItem key={g} value={g}>
                      {g}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  aria-label={isAr ? "الحيّ الأصليّ (عربي)" : "Origin area (Arabic)"}
                  placeholder="الحيّ الأصليّ (عربي)"
                  value={editing.originAreaAr ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, originAreaAr: e.target.value })
                  }
                />
                <Input
                  aria-label={isAr ? "الحيّ الأصليّ (إنجليزي)" : "Origin area (English)"}
                  placeholder="Origin area (English)"
                  value={editing.originAreaEn ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, originAreaEn: e.target.value })
                  }
                />
              </div>
              <Textarea
                aria-label={isAr ? "القصّة (عربي)" : "Story (Arabic)"}
                placeholder="القصّة (عربي) — مُختصَرة، بدون أسماء حقيقيّة"
                rows={3}
                value={editing.storyAr ?? ""}
                onChange={(e) => setEditing({ ...editing, storyAr: e.target.value })}
              />
              <Textarea
                aria-label={isAr ? "القصّة (إنجليزي)" : "Story (English)"}
                placeholder="Story (English)"
                rows={3}
                value={editing.storyEn ?? ""}
                onChange={(e) => setEditing({ ...editing, storyEn: e.target.value })}
              />
              <div>
                <p className="text-xs text-slate-400 mb-2">
                  {isAr ? "الاحتياجات العاجلة" : "Urgent needs"}
                </p>
                <div className="flex flex-wrap gap-2">
                  {NEEDS.map((n) => {
                    const on = (editing.urgentNeeds ?? []).includes(n);
                    return (
                      <Badge
                        key={n}
                        onClick={() => {
                          const cur = new Set(editing.urgentNeeds ?? []);
                          if (on) cur.delete(n);
                          else cur.add(n);
                          setEditing({ ...editing, urgentNeeds: Array.from(cur) });
                        }}
                        className={`cursor-pointer ${on ? "bg-rose-500/30 border-rose-400" : "bg-slate-800 border-white/10"} border`}
                      >
                        {n}
                      </Badge>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <NumField
                  label={isAr ? "الحاجة الشهريّة ($)" : "Monthly need ($)"}
                  value={editing.monthlyNeedUsd ?? 0}
                  onChange={(v) => setEditing({ ...editing, monthlyNeedUsd: v })}
                />
                <NumField
                  label={isAr ? "عدد الكافلين المطلوب" : "Target sponsors"}
                  value={editing.targetSponsors ?? 1}
                  onChange={(v) => setEditing({ ...editing, targetSponsors: v })}
                />
              </div>
              <Textarea
                aria-label={
                  isAr
                    ? "ملاحظات التحقُّق (تظهر للإدارة فقط)"
                    : "Verification notes (admin-only)"
                }
                placeholder={
                  isAr
                    ? "ملاحظات التحقُّق (تظهر للإدارة فقط)"
                    : "Verification notes (admin-only)"
                }
                rows={2}
                value={editing.verificationNotes ?? ""}
                onChange={(e) =>
                  setEditing({ ...editing, verificationNotes: e.target.value })
                }
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              {isAr ? "إلغاء" : "Cancel"}
            </Button>
            <Button onClick={save} disabled={submitting} data-testid="btn-save-family">
              {submitting && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {isAr ? "حفظ" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sponsors view */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              {isAr ? "كافلو" : "Sponsors of"} {viewing && (isAr ? viewing.familyCodeAr : viewing.familyCodeEn)}
            </DialogTitle>
          </DialogHeader>
          {sponsors.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              {isAr ? "لا يوجد كافلون بعد." : "No sponsors yet."}
            </p>
          ) : (
            <div className="space-y-3">
              {sponsors.map((s) => (
                <Card key={s.id} className="p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold">{s.sponsorName}</p>
                      <p className="text-xs text-slate-400">
                        {s.sponsorEmail} · {s.sponsorCountry || "—"}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-emerald-300 font-bold">
                        ${s.monthlyAmountUsd}/{isAr ? "شهر" : "mo"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {s.commitmentMonths} {isAr ? "أشهر" : "months"} · {s.pledgeReference}
                      </p>
                    </div>
                  </div>
                  {(s.noteAr || s.noteEn) && (
                    <p className="mt-2 text-sm text-slate-300 italic">
                      "{isAr ? s.noteAr || s.noteEn : s.noteEn || s.noteAr}"
                    </p>
                  )}
                </Card>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

function NumField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label className="text-xs text-slate-400">{label}</label>
      <Input
        type="number"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
