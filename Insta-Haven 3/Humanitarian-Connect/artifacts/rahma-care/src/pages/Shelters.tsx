import { useCallback, useEffect, useState, type FormEvent } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { GOVERNORATES } from "@/components/ListingCard";
import { FeatureCard } from "@/components/ui/feature-card";
import { DataState } from "@/components/ui/data-state";
import { useToast } from "@/hooks/use-toast";
import {
  Home,
  MapPin,
  Users,
  ShieldCheck,
  Plus,
  Loader2,
  Building2,
  Tent,
  Hospital,
  School as SchoolIcon,
  Landmark,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const SHELTER_TYPES = ["school", "mosque", "hospital", "private", "tent_camp"] as const;
type ShelterType = (typeof SHELTER_TYPES)[number];

const NEED_KEYS = [
  "water",
  "food",
  "blankets",
  "hygiene",
  "electricity",
  "medicine",
  "clothing",
  "fuel",
  "baby_supplies",
] as const;
type NeedKey = (typeof NEED_KEYS)[number];

type Shelter = {
  id: string;
  nameAr: string;
  nameEn: string;
  typeKey: string;
  governorate: string;
  area: string;
  capacityMax: number;
  currentOccupancy: number;
  familiesCount: number;
  openForNewFamilies: boolean;
  contactName: string | null;
  contactPhone: string | null;
  currentNeeds: string[];
  status: string;
};

const TYPE_LABEL: Record<string, { ar: string; en: string; Icon: React.ComponentType<{ className?: string }> }> = {
  school: { ar: "مدرسة", en: "School", Icon: SchoolIcon },
  mosque: { ar: "مسجد", en: "Mosque", Icon: Landmark },
  hospital: { ar: "مستشفى", en: "Hospital", Icon: Hospital },
  private: { ar: "منزل خاص", en: "Private home", Icon: Building2 },
  tent_camp: { ar: "مخيّم خيام", en: "Tent camp", Icon: Tent },
};

const NEED_LABEL: Record<string, { ar: string; en: string; tone: string }> = {
  water: { ar: "ماء", en: "Water", tone: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900" },
  food: { ar: "طعام", en: "Food", tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900" },
  blankets: { ar: "بطّانيات", en: "Blankets", tone: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900" },
  hygiene: { ar: "نظافة", en: "Hygiene", tone: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900" },
  electricity: { ar: "كهرباء", en: "Electricity", tone: "bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-300 dark:border-yellow-900" },
  medicine: { ar: "دواء", en: "Medicine", tone: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900" },
  clothing: { ar: "ملابس", en: "Clothing", tone: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-900" },
  fuel: { ar: "وقود", en: "Fuel", tone: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-900" },
  baby_supplies: { ar: "مستلزمات أطفال", en: "Baby supplies", tone: "bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-900" },
};

function govLabel(value: string, isRtl: boolean): string {
  if (!isRtl) return value;
  const slug = GOVERNORATES.find((g) => g.value === value)?.slug;
  switch (slug) {
    case "north_gaza": return "شمال غزة";
    case "gaza_city": return "مدينة غزة";
    case "central_gaza": return "المنطقة الوسطى";
    case "khan_yunis": return "خان يونس";
    case "rafah": return "رفح";
    default: return value;
  }
}

export default function Shelters() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [items, setItems] = useState<Shelter[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const [gov, setGov] = useState<string>("");
  const [typeKey, setTypeKey] = useState<string>("");
  const [openOnly, setOpenOnly] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (gov) params.set("governorate", gov);
      if (typeKey) params.set("type", typeKey);
      if (openOnly) params.set("openForNewFamilies", "true");
      const r = await fetch(`${API_BASE}/shelters?${params.toString()}`);
      if (!r.ok) throw new Error("load");
      const j = (await r.json()) as { entries: Shelter[] };
      setItems(j.entries);
    } catch {
      setError(true);
      toast({
        title: isRtl ? "تعذّر التحميل" : "Failed to load",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [q, gov, typeKey, openOnly, isRtl, toast]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gov, typeKey, openOnly]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <section className="border-b border-border/60 bg-gradient-to-br from-amber-50/40 via-background to-rose-50/30 dark:from-amber-950/10 dark:to-rose-950/10">
          <div className="container mx-auto max-w-6xl px-5 lg:px-8 py-12 md:py-16">
            <Badge variant="outline" className="mb-4 text-[11px] uppercase tracking-wider">
              {isRtl ? "خدمة إنسانية مفتوحة" : "Open humanitarian service"}
            </Badge>
            <h1 className="text-display-2 text-balance">
              {isRtl ? "أين تجد مأوى الآن؟" : "Find Shelter Now"}
            </h1>
            <p className="mt-4 max-w-2xl text-muted-foreground leading-relaxed">
              {isRtl
                ? "خريطة حيّة لمراكز الإيواء الموثّقة في غزة — مدارس، مساجد، مستشفيات ومخيّمات. كلّ مأوى يعرض سعته الحاليّة واحتياجاته العاجلة. ساهم بالإضافة أو التحديث."
                : "A live directory of verified shelters across Gaza — schools, mosques, hospitals, and tent camps. Each shelter shows current capacity and urgent needs. Help by adding or updating."}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
                <DialogTrigger asChild>
                  <Button size="lg" className="gap-2" data-testid="shelters-add-cta">
                    <Plus className="h-4 w-4" />
                    {isRtl ? "أضف مأوى" : "Add Shelter"}
                  </Button>
                </DialogTrigger>
                <SubmitShelterDialog onClose={() => setSubmitOpen(false)} onSubmitted={() => { setSubmitOpen(false); void load(); }} />
              </Dialog>
            </div>
          </div>
        </section>

        <section className="border-b border-border/60 bg-muted/20">
          <div className="container mx-auto max-w-6xl px-5 lg:px-8 py-5">
            <div className="rounded-lg border border-border/60 bg-card/60 p-4 flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                {isRtl
                  ? "كلّ مأوى يُراجَع قبل النشر. أرقام التواصل مخفيّة افتراضيًا حمايةً للخصوصية ولا تظهر إلا بإذن صريح من المسؤول."
                  : "Every shelter is reviewed before publishing. Contact numbers are hidden by default and shown only with explicit permission."}
              </p>
            </div>
          </div>
        </section>

        <section className="container mx-auto max-w-6xl px-5 lg:px-8 py-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-6">
            <Input
              aria-label={isRtl ? "ابحث بالاسم أو المنطقة" : "Search by name or area"}
              placeholder={isRtl ? "ابحث بالاسم أو المنطقة…" : "Search by name or area…"}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void load()}
              data-testid="shelters-search"
            />
            <Select value={gov || "all"} onValueChange={(v) => setGov(v === "all" ? "" : v)}>
              <SelectTrigger data-testid="shelters-gov-filter" aria-label={isRtl ? "تصفية حسب المحافظة" : "Filter by governorate"}>
                <SelectValue placeholder={isRtl ? "كل المحافظات" : "All governorates"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل المحافظات" : "All governorates"}</SelectItem>
                {GOVERNORATES.map((g) => (
                  <SelectItem key={g.slug} value={g.value}>{govLabel(g.value, isRtl)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={typeKey || "all"} onValueChange={(v) => setTypeKey(v === "all" ? "" : v)}>
              <SelectTrigger data-testid="shelters-type-filter" aria-label={isRtl ? "تصفية حسب النوع" : "Filter by type"}>
                <SelectValue placeholder={isRtl ? "كل الأنواع" : "All types"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل الأنواع" : "All types"}</SelectItem>
                {SHELTER_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>{isRtl ? TYPE_LABEL[t].ar : TYPE_LABEL[t].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex items-center gap-3 px-3 rounded-md border border-border/60 bg-card text-sm">
              <Switch checked={openOnly} onCheckedChange={setOpenOnly} data-testid="shelters-open-toggle" />
              <span>{isRtl ? "مفتوحة لعائلات جديدة فقط" : "Open to new families only"}</span>
            </label>
          </div>

          <DataState
            isLoading={loading}
            isError={error}
            onRetry={() => void load()}
            skeleton={
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-44 rounded-xl border border-border/60 bg-muted/30 rc-shimmer" />
                ))}
              </div>
            }
          >
            {items.length === 0 ? (
              (q || gov || typeKey || openOnly) ? (
                <div className="rounded-2xl border border-border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
                  {isRtl ? "لا توجد مَواقِع مَأوى تُطابِق هَذِه التَصفية." : "No shelters match this filter."}
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-8 text-center space-y-3">
                  <Home className="h-8 w-8 mx-auto text-amber-600 dark:text-amber-400" />
                  <h3 className="text-lg font-semibold text-foreground">
                    {isRtl ? "تَجريبيّ — يَنتَظِر بَيانات المَأوى المَيدانيّة" : "Pilot — awaiting field shelter data"}
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">
                    {isRtl
                      ? "نِظام المَأوى جاهِز تِقنيًّا — إِدخال البَيانات والفَلتَرة والتَحديث الحَيّ كُلّها تَعمَل. نَنتَظِر اِتِّفاقات مَع شُرَكاء مَيدانيّين لِإِدخال مَواقِع المَأوى الحَقيقيّة."
                      : "The shelter system is technically ready — data entry, filtering, and live updates all work. We are awaiting agreements with field partners to onboard real shelter locations."}
                  </p>
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((s) => <ShelterCard key={s.id} shelter={s} />)}
              </div>
            )}
          </DataState>
        </section>
      </main>
      <Footer />
    </div>
  );
}

function ShelterCard({ shelter }: { shelter: Shelter }) {
  const { isRtl } = useLanguage();
  const meta = TYPE_LABEL[shelter.typeKey] ?? TYPE_LABEL.private;
  const Icon = meta.Icon;
  const name = (isRtl ? shelter.nameAr : shelter.nameEn) || shelter.nameAr || shelter.nameEn || (isRtl ? "بدون اسم" : "Unnamed");
  const cap = Math.max(0, shelter.capacityMax);
  const occ = Math.max(0, shelter.currentOccupancy);
  const pct = cap > 0 ? Math.min(100, Math.round((occ / cap) * 100)) : 0;
  const barColor = pct >= 95 ? "bg-rose-500" : pct >= 75 ? "bg-amber-500" : "bg-emerald-500";

  return (
    <FeatureCard
      data-testid={`shelter-card-${shelter.id}`}
      motif
      motifTone="primary"
      badge={<Icon className="h-5 w-5" aria-hidden />}
      title={name}
      category={isRtl ? meta.ar : meta.en}
      status={{
        label: shelter.openForNewFamilies ? (isRtl ? "مفتوح" : "Open") : (isRtl ? "مغلق" : "Closed"),
        tone: shelter.openForNewFamilies ? "emerald" : "neutral",
      }}
    >
      <div className="mt-3 text-xs text-muted-foreground inline-flex items-center gap-1.5">
        <MapPin className="h-3.5 w-3.5" />
        {govLabel(shelter.governorate, isRtl)}{shelter.area ? ` · ${shelter.area}` : ""}
      </div>

      {cap > 0 && (
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {isRtl ? `${occ} من ${cap}` : `${occ} of ${cap}`}
            </span>
            <span>{pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div className={`h-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {shelter.familiesCount > 0 && (
        <div className="mt-2 text-xs text-muted-foreground">
          {isRtl ? `${shelter.familiesCount} عائلة مقيمة` : `${shelter.familiesCount} families hosted`}
        </div>
      )}

      {shelter.currentNeeds.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold mb-1.5">
            {isRtl ? "الاحتياجات العاجلة" : "Current needs"}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {shelter.currentNeeds.map((n) => {
              const m = NEED_LABEL[n];
              if (!m) return null;
              return (
                <span key={n} className={`text-[11px] px-2 py-0.5 rounded-full border ${m.tone}`}>
                  {isRtl ? m.ar : m.en}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {shelter.contactPhone && (
        <a
          href={`tel:${shelter.contactPhone}`}
          className="mt-auto pt-4 border-t border-border text-sm text-foreground hover:text-primary inline-flex items-center gap-2"
        >
          <span dir="ltr" className="font-medium">{shelter.contactPhone}</span>
          {shelter.contactName && <span className="text-muted-foreground text-xs">— {shelter.contactName}</span>}
        </a>
      )}
    </FeatureCard>
  );
}

function SubmitShelterDialog({ onClose, onSubmitted }: { onClose: () => void; onSubmitted: () => void }) {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    nameAr: "",
    nameEn: "",
    typeKey: "school" as ShelterType,
    governorate: "",
    area: "",
    capacityMax: "",
    currentOccupancy: "",
    familiesCount: "",
    openForNewFamilies: true,
    contactName: "",
    contactPhone: "",
    contactPhoneVisible: false,
    currentNeeds: [] as NeedKey[],
  });

  function toggleNeed(n: NeedKey) {
    setForm((f) => ({
      ...f,
      currentNeeds: f.currentNeeds.includes(n)
        ? f.currentNeeds.filter((x) => x !== n)
        : [...f.currentNeeds, n],
    }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.governorate) {
      toast({ title: isRtl ? "المحافظة مطلوبة" : "Governorate required", variant: "destructive" });
      return;
    }
    if (!form.nameAr.trim() && !form.nameEn.trim()) {
      toast({ title: isRtl ? "اسم المأوى مطلوب" : "Shelter name required", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${API_BASE}/shelters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameAr: form.nameAr.trim(),
          nameEn: form.nameEn.trim(),
          typeKey: form.typeKey,
          governorate: form.governorate,
          area: form.area.trim(),
          capacityMax: Number(form.capacityMax) || 0,
          currentOccupancy: Number(form.currentOccupancy) || 0,
          familiesCount: Number(form.familiesCount) || 0,
          openForNewFamilies: form.openForNewFamilies,
          contactName: form.contactName.trim(),
          contactPhone: form.contactPhone.trim(),
          contactPhoneVisible: form.contactPhoneVisible,
          currentNeeds: form.currentNeeds,
        }),
      });
      if (!r.ok) throw new Error("submit");
      const j = (await r.json()) as { message: { ar: string; en: string } };
      toast({ title: isRtl ? j.message.ar : j.message.en });
      onSubmitted();
    } catch {
      toast({ title: isRtl ? "فشل الإرسال" : "Submission failed", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{isRtl ? "أضف مأوى للمراجعة" : "Add a shelter for review"}</DialogTitle>
        <DialogDescription>
          {isRtl
            ? "ستظهر بياناتك بعد المراجعة. لا تُنشر معلومات تواصل خاصة دون إذن."
            : "Your submission appears after review. Private contact info is never published without permission."}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label>{isRtl ? "الاسم بالعربية" : "Name (Arabic)"}</Label>
            <Input aria-label={isRtl ? "الاسم بالعربية" : "Name (Arabic)"} value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "الاسم بالإنجليزية" : "Name (English)"}</Label>
            <Input aria-label={isRtl ? "الاسم بالإنجليزية" : "Name (English)"} value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "النوع" : "Type"}</Label>
            <Select value={form.typeKey} onValueChange={(v) => setForm({ ...form, typeKey: v as ShelterType })}>
              <SelectTrigger aria-label={isRtl ? "النوع" : "Type"}><SelectValue /></SelectTrigger>
              <SelectContent>
                {SHELTER_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>{isRtl ? TYPE_LABEL[t].ar : TYPE_LABEL[t].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{isRtl ? "المحافظة" : "Governorate"} *</Label>
            <Select value={form.governorate} onValueChange={(v) => setForm({ ...form, governorate: v })}>
              <SelectTrigger aria-label={isRtl ? "المحافظة" : "Governorate"}><SelectValue placeholder={isRtl ? "اختر…" : "Select…"} /></SelectTrigger>
              <SelectContent>
                {GOVERNORATES.map((g) => (
                  <SelectItem key={g.slug} value={g.value}>{govLabel(g.value, isRtl)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "المنطقة / الحيّ" : "Area / neighborhood"}</Label>
            <Input aria-label={isRtl ? "المنطقة / الحيّ" : "Area / neighborhood"} value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "السعة القصوى" : "Max capacity"}</Label>
            <Input aria-label={isRtl ? "السعة القصوى" : "Max capacity"} type="number" min={0} value={form.capacityMax} onChange={(e) => setForm({ ...form, capacityMax: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "العدد الحالي" : "Current occupancy"}</Label>
            <Input aria-label={isRtl ? "العدد الحالي" : "Current occupancy"} type="number" min={0} value={form.currentOccupancy} onChange={(e) => setForm({ ...form, currentOccupancy: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "عدد العائلات" : "Families count"}</Label>
            <Input aria-label={isRtl ? "عدد العائلات" : "Families count"} type="number" min={0} value={form.familiesCount} onChange={(e) => setForm({ ...form, familiesCount: e.target.value })} />
          </div>
          <div className="flex items-center gap-3 pt-6">
            <Switch aria-label={isRtl ? "مفتوح لعائلات جديدة" : "Open to new families"} checked={form.openForNewFamilies} onCheckedChange={(v) => setForm({ ...form, openForNewFamilies: v })} />
            <span className="text-sm">{isRtl ? "مفتوح لعائلات جديدة" : "Open to new families"}</span>
          </div>
          <div>
            <Label>{isRtl ? "اسم جهة الاتصال" : "Contact name"}</Label>
            <Input aria-label={isRtl ? "اسم جهة الاتصال" : "Contact name"} value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "رقم الهاتف" : "Phone"}</Label>
            <Input aria-label={isRtl ? "رقم الهاتف" : "Phone"} value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} dir="ltr" />
          </div>
          <div className="md:col-span-2 flex items-center gap-3">
            <Switch aria-label={isRtl ? "أوافق على إظهار الهاتف للعموم" : "I consent to show the phone publicly"} checked={form.contactPhoneVisible} onCheckedChange={(v) => setForm({ ...form, contactPhoneVisible: v })} />
            <span className="text-sm">{isRtl ? "أوافق على إظهار الهاتف للعموم" : "I consent to show the phone publicly"}</span>
          </div>
        </div>

        <div>
          <Label className="mb-2 block">{isRtl ? "الاحتياجات العاجلة" : "Current needs"}</Label>
          <div className="flex flex-wrap gap-2">
            {NEED_KEYS.map((n) => {
              const active = form.currentNeeds.includes(n);
              const meta = NEED_LABEL[n];
              return (
                <button
                  type="button"
                  key={n}
                  onClick={() => toggleNeed(n)}
                  className={`text-[12px] px-3 py-1 rounded-full border transition-colors ${active ? meta.tone : "bg-card text-muted-foreground border-border hover:border-primary/40"}`}
                >
                  {isRtl ? meta.ar : meta.en}
                </button>
              );
            })}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            {isRtl ? "إلغاء" : "Cancel"}
          </Button>
          <Button type="submit" disabled={submitting} data-testid="shelters-submit">
            {submitting ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <Home className="h-4 w-4 me-2" />}
            {isRtl ? "إرسال للمراجعة" : "Submit for review"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
