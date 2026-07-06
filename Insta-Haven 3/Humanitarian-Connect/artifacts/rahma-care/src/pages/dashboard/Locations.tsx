import { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { GOVERNORATES } from "@/components/ListingCard";
import { Plus, RefreshCw, Pencil, Trash2, CheckCircle2, Loader2 } from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const TYPES = ["hospital", "clinic", "bakery", "water_point", "shelter", "fuel", "telecom", "other"] as const;
const STATUSES = ["open", "partial", "closed", "unknown"] as const;

type Location = {
  id: string;
  nameAr: string;
  nameEn: string;
  type: string;
  governorate: string;
  area: string;
  lat: number | null;
  lng: number | null;
  status: string;
  notesAr: string;
  notesEn: string;
  contactPhone: string;
  openingHoursAr: string;
  lastVerifiedAt: string | null;
};

type FormState = {
  nameAr: string;
  nameEn: string;
  type: (typeof TYPES)[number];
  governorate: string;
  area: string;
  lat: string;
  lng: string;
  status: (typeof STATUSES)[number];
  notesAr: string;
  notesEn: string;
  contactPhone: string;
  openingHoursAr: string;
};

const EMPTY_FORM: FormState = {
  nameAr: "",
  nameEn: "",
  type: "hospital",
  governorate: GOVERNORATES[0]?.value ?? "",
  area: "",
  lat: "",
  lng: "",
  status: "unknown",
  notesAr: "",
  notesEn: "",
  contactPhone: "",
  openingHoursAr: "",
};

function authHeaders(): HeadersInit {
  const token = localStorage.getItem("rahma_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function freshness(iso: string | null, isRtl: boolean): string {
  if (!iso) return isRtl ? "لم تُتحقَّق بعد" : "Not yet verified";
  const ms = Date.now() - new Date(iso).getTime();
  const hours = Math.round(ms / 3_600_000);
  if (hours < 1) return isRtl ? "تحقَّقت الآن" : "Just now";
  if (hours < 24) return isRtl ? `قبل ${hours} ساعة` : `${hours}h ago`;
  return isRtl ? `قبل ${Math.round(hours / 24)} يوم` : `${Math.round(hours / 24)}d ago`;
}

export default function LocationsAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [data, setData] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Location | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/locations`);
      const j = (await r.json()) as { locations: Location[] };
      setData(j.locations);
    } catch {
      toast({
        title: isRtl ? "تعذّر التحميل" : "Failed to load",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setOpen(true);
  }
  function startEdit(l: Location) {
    setEditing(l);
    setForm({
      nameAr: l.nameAr,
      nameEn: l.nameEn,
      type: (TYPES as readonly string[]).includes(l.type) ? (l.type as FormState["type"]) : "other",
      governorate: l.governorate,
      area: l.area,
      lat: l.lat == null ? "" : String(l.lat),
      lng: l.lng == null ? "" : String(l.lng),
      status: (STATUSES as readonly string[]).includes(l.status) ? (l.status as FormState["status"]) : "unknown",
      notesAr: l.notesAr,
      notesEn: l.notesEn,
      contactPhone: l.contactPhone,
      openingHoursAr: l.openingHoursAr,
    });
    setOpen(true);
  }

  async function save() {
    if (!form.nameAr.trim() || !form.nameEn.trim() || !form.governorate.trim()) {
      toast({
        title: isRtl ? "حقول مطلوبة" : "Missing required fields",
        description: isRtl ? "الاسم بالعربية والإنجليزية والمحافظة مطلوبة." : "Name (AR + EN) and governorate are required.",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const body = {
        nameAr: form.nameAr.trim(),
        nameEn: form.nameEn.trim(),
        type: form.type,
        governorate: form.governorate,
        area: form.area.trim(),
        lat: form.lat.trim() === "" ? null : Number(form.lat),
        lng: form.lng.trim() === "" ? null : Number(form.lng),
        status: form.status,
        notesAr: form.notesAr.trim(),
        notesEn: form.notesEn.trim(),
        contactPhone: form.contactPhone.trim(),
        openingHoursAr: form.openingHoursAr.trim(),
      };
      const url = editing ? `${API_BASE}/locations/${editing.id}` : `${API_BASE}/locations`;
      const r = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error("save");
      toast({
        title: editing
          ? isRtl ? "تم التحديث" : "Updated"
          : isRtl ? "تمت الإضافة" : "Created",
      });
      setOpen(false);
      await load();
    } catch {
      toast({ title: isRtl ? "فشل الحفظ" : "Save failed", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function verify(id: string) {
    try {
      const r = await fetch(`${API_BASE}/locations/${id}/verify`, {
        method: "POST",
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("verify");
      toast({ title: isRtl ? "تمّ التحديث" : "Verified" });
      await load();
    } catch {
      toast({ title: isRtl ? "فشل" : "Failed", variant: "destructive" });
    }
  }

  async function remove(id: string) {
    if (!confirm(isRtl ? "هل تريد حذف هذا الموقع؟" : "Delete this location?")) return;
    try {
      const r = await fetch(`${API_BASE}/locations/${id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!r.ok && r.status !== 204) throw new Error("delete");
      toast({ title: isRtl ? "تم الحذف" : "Deleted" });
      await load();
    } catch {
      toast({ title: isRtl ? "فشل الحذف" : "Delete failed", variant: "destructive" });
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold">
              {isRtl ? "دليل الخدمات الحيّة" : "Live Services Directory"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {isRtl
                ? "أضف وحدِّث المستشفيات والمخابز ونقاط المياه. كل تعديل يحدِّث شارة \"تمّ التحقق\"."
                : "Add and update hospitals, bakeries, and water points. Every change refreshes the verification badge."}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${isRtl ? "ms-2" : "me-2"} ${loading ? "animate-spin" : ""}`} />
              {isRtl ? "تحديث" : "Refresh"}
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button onClick={startCreate}>
                  <Plus className={`h-4 w-4 ${isRtl ? "ms-2" : "me-2"}`} />
                  {isRtl ? "إضافة موقع" : "Add location"}
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>
                    {editing
                      ? isRtl ? "تعديل موقع" : "Edit location"
                      : isRtl ? "إضافة موقع جديد" : "Add new location"}
                  </DialogTitle>
                </DialogHeader>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="loc-name-ar">{isRtl ? "الاسم بالعربية" : "Name (Arabic)"}</Label>
                    <Input
                      id="loc-name-ar"
                      value={form.nameAr}
                      onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="loc-name-en">{isRtl ? "الاسم بالإنجليزية" : "Name (English)"}</Label>
                    <Input
                      id="loc-name-en"
                      value={form.nameEn}
                      onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="loc-type">{isRtl ? "النوع" : "Type"}</Label>
                    <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as FormState["type"] })}>
                      <SelectTrigger id="loc-type"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="loc-status">{isRtl ? "الحالة" : "Status"}</Label>
                    <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as FormState["status"] })}>
                      <SelectTrigger id="loc-status"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="loc-gov">{isRtl ? "المحافظة" : "Governorate"}</Label>
                    <Select value={form.governorate} onValueChange={(v) => setForm({ ...form, governorate: v })}>
                      <SelectTrigger id="loc-gov"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {GOVERNORATES.map((g) => (
                          <SelectItem key={g.slug} value={g.value}>{g.value}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="loc-area">{isRtl ? "الحي / المنطقة" : "Area"}</Label>
                    <Input id="loc-area" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="loc-lat">{isRtl ? "خط العرض (اختياري)" : "Latitude (optional)"}</Label>
                    <Input id="loc-lat" inputMode="decimal" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="loc-lng">{isRtl ? "خط الطول (اختياري)" : "Longitude (optional)"}</Label>
                    <Input id="loc-lng" inputMode="decimal" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="loc-phone">{isRtl ? "هاتف للتواصل" : "Contact phone"}</Label>
                    <Input id="loc-phone" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="loc-hours">{isRtl ? "ساعات العمل" : "Opening hours"}</Label>
                    <Input id="loc-hours" value={form.openingHoursAr} onChange={(e) => setForm({ ...form, openingHoursAr: e.target.value })} placeholder={isRtl ? "مثال: ٨ ص - ٤ م" : "e.g. 8am - 4pm"} />
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="loc-notes-ar">{isRtl ? "ملاحظات بالعربية" : "Notes (Arabic)"}</Label>
                    <Textarea id="loc-notes-ar" rows={2} value={form.notesAr} onChange={(e) => setForm({ ...form, notesAr: e.target.value })} />
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="loc-notes-en">{isRtl ? "ملاحظات بالإنجليزية" : "Notes (English)"}</Label>
                    <Textarea id="loc-notes-en" rows={2} value={form.notesEn} onChange={(e) => setForm({ ...form, notesEn: e.target.value })} />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                    {isRtl ? "إلغاء" : "Cancel"}
                  </Button>
                  <Button onClick={() => void save()} disabled={saving}>
                    {saving && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
                    {isRtl ? "حفظ" : "Save"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{isRtl ? `${data.length} موقع` : `${data.length} locations`}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-sm text-muted-foreground">
                <Loader2 className="inline h-4 w-4 me-2 animate-spin" />
                {isRtl ? "جارٍ التحميل…" : "Loading…"}
              </div>
            ) : data.length === 0 ? (
              <div className="text-sm text-muted-foreground py-6 text-center">
                {isRtl ? "لا توجد مواقع بعد." : "No locations yet."}
              </div>
            ) : (
              <div className="divide-y">
                {data.map((l) => (
                  <div key={l.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium">
                        {isRtl ? l.nameAr : l.nameEn}{" "}
                        <span className="text-xs text-muted-foreground">
                          ({isRtl ? l.nameEn : l.nameAr})
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-2">
                        <Badge variant="outline">{l.type}</Badge>
                        <Badge variant="outline">{l.governorate}{l.area ? ` · ${l.area}` : ""}</Badge>
                        <Badge
                          variant={l.status === "closed" ? "destructive" : l.status === "open" ? "default" : "secondary"}
                        >
                          {l.status}
                        </Badge>
                        <span>{freshness(l.lastVerifiedAt, isRtl)}</span>
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="sm" variant="ghost" onClick={() => void verify(l.id)} title={isRtl ? "تحقق الآن" : "Verify now"} aria-label={isRtl ? "تحقق الآن" : "Verify now"}>
                        <CheckCircle2 className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => startEdit(l)} aria-label={isRtl ? "تعديل" : "Edit"}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void remove(l.id)} className="text-destructive" aria-label={isRtl ? "حذف" : "Delete"}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
