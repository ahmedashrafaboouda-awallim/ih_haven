import { useEffect, useState, type FormEvent } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { useToast } from "@/hooks/use-toast";
import {
  HandHeart,
  ShieldCheck,
  Plus,
  Loader2,
  Pill,
  Stethoscope,
  Baby,
  Utensils,
  Snowflake,
  Sun,
  Hammer,
  Bus,
  Banknote,
  HelpCircle,
  Users,
  MapPin,
  Flame,
} from "lucide-react";
import { PageMeta, ogImageUrl } from "@/components/seo/PageMeta";
import { ShareButtons } from "@/components/share/ShareButtons";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const URGENCY_LEVELS = ["life_critical", "urgent", "important", "routine"] as const;
type Urgency = (typeof URGENCY_LEVELS)[number];

const CATEGORIES = [
  "medicine",
  "medical_equipment",
  "infant_formula",
  "specialized_food",
  "clothing_winter",
  "clothing_summer",
  "shelter_repair",
  "transport",
  "cash_aid",
  "other",
] as const;
type Category = (typeof CATEGORIES)[number];

type Need = {
  id: string;
  familyName: string;
  governorate: string;
  area: string;
  needCategoryKey: string;
  needTitleAr: string;
  needDescriptionAr: string;
  needDescriptionEn: string;
  urgencyLevel: string;
  childrenAffected: number;
  elderlyAffected: number;
  status: string;
  trackingCode: string;
};

const URGENCY_META: Record<string, { ar: string; en: string; tone: string; glow?: boolean }> = {
  life_critical: { ar: "خطر على الحياة", en: "Life-critical", tone: "bg-rose-500 text-white border-rose-600", glow: true },
  urgent: { ar: "عاجل", en: "Urgent", tone: "bg-amber-500 text-white border-amber-600" },
  important: { ar: "مهم", en: "Important", tone: "bg-sky-500 text-white border-sky-600" },
  routine: { ar: "اعتيادي", en: "Routine", tone: "bg-slate-400 text-white border-slate-500" },
};

const CATEGORY_META: Record<string, { ar: string; en: string; Icon: React.ComponentType<{ className?: string }> }> = {
  medicine: { ar: "دواء", en: "Medicine", Icon: Pill },
  medical_equipment: { ar: "معدات طبية", en: "Medical equipment", Icon: Stethoscope },
  infant_formula: { ar: "حليب أطفال", en: "Infant formula", Icon: Baby },
  specialized_food: { ar: "طعام خاص", en: "Specialized food", Icon: Utensils },
  clothing_winter: { ar: "ملابس شتاء", en: "Winter clothing", Icon: Snowflake },
  clothing_summer: { ar: "ملابس صيف", en: "Summer clothing", Icon: Sun },
  shelter_repair: { ar: "إصلاح مأوى", en: "Shelter repair", Icon: Hammer },
  transport: { ar: "نقل", en: "Transport", Icon: Bus },
  cash_aid: { ar: "مساعدة نقدية", en: "Cash aid", Icon: Banknote },
  other: { ar: "أخرى", en: "Other", Icon: HelpCircle },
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

export default function PersonalNeeds() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [items, setItems] = useState<Need[]>([]);
  const [loading, setLoading] = useState(false);
  const [urgency, setUrgency] = useState<string>("");
  const [category, setCategory] = useState<string>("");
  const [gov, setGov] = useState<string>("");
  const [postOpen, setPostOpen] = useState(false);
  const [claimFor, setClaimFor] = useState<Need | null>(null);

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (urgency) params.set("urgencyLevel", urgency);
      if (category) params.set("needCategoryKey", category);
      if (gov) params.set("governorate", gov);
      const r = await fetch(`${API_BASE}/personal-needs?${params.toString()}`);
      if (!r.ok) throw new Error("load");
      const j = (await r.json()) as { entries: Need[] };
      setItems(j.entries);
    } catch {
      toast({ title: isRtl ? "تعذّر التحميل" : "Failed to load", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urgency, category, gov]);

  const pageTitle = isRtl
    ? "اِحتياجات عائِلات حَقيقيّة في غَزّة"
    : "Real Family Needs in Gaza";
  const pageDesc = isRtl
    ? "عائِلات نازِحة تَنشُر اِحتياجاتها العاجِلة — أَنسولين، حَليب رُضَّع، غَسيل كُلى. اِختَر اِحتياجًا وَتَعَهَّد بِتَلبيَتِه."
    : "Displaced families post their urgent needs — insulin, infant formula, dialysis. Choose one and commit to meeting it.";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <PageMeta
        title={pageTitle}
        description={pageDesc}
        image={ogImageUrl({
          title: pageTitle,
          subtitle: pageDesc,
          kind: "need",
          bg: "/home/voice.webp",
        })}
        type="website"
      />
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <section className="border-b border-border/60 bg-gradient-to-br from-rose-50/40 via-background to-amber-50/30 dark:from-rose-950/10 dark:to-amber-950/10">
          <div className="container mx-auto max-w-6xl px-5 lg:px-8 py-12 md:py-16">
            <Badge variant="outline" className="mb-4 text-[11px] uppercase tracking-wider">
              {isRtl ? "احتياجات حقيقية · لا وسطاء" : "Real needs · no middlemen"}
            </Badge>
            <h1 className="text-display-2 text-balance">
              {isRtl ? "احتياجات عائلات حقيقية" : "Real Family Needs"}
            </h1>
            <p className="mt-4 max-w-2xl text-muted-foreground leading-relaxed">
              {isRtl
                ? "عائلات نازحة تنشر احتياجاتها العاجلة — أنسولين، حليب رضّع، غسيل كلى. اختر احتياجًا وتعهّد بتلبيته. كلّ تعهّد يتمّ تتبّعه في صندوق الوارد."
                : "Displaced families post their urgent needs — insulin, infant formula, dialysis. Choose one and commit to meeting it. Every commitment is tracked in the family's inbox."}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Dialog open={postOpen} onOpenChange={setPostOpen}>
                <DialogTrigger asChild>
                  <Button size="lg" className="gap-2" data-testid="needs-post-cta">
                    <Plus className="h-4 w-4" />
                    {isRtl ? "أعلن احتياج" : "Post a need"}
                  </Button>
                </DialogTrigger>
                <PostNeedDialog onClose={() => setPostOpen(false)} onSubmitted={() => { setPostOpen(false); void load(); }} />
              </Dialog>
            </div>

            <div className="mt-8">
              <ShareButtons
                title={pageTitle}
                text={pageDesc}
                testIdPrefix="needs-share"
                variant="compact"
              />
            </div>
          </div>
        </section>

        <section className="border-b border-border/60 bg-muted/20">
          <div className="container mx-auto max-w-6xl px-5 lg:px-8 py-5">
            <div className="rounded-lg border border-border/60 bg-card/60 p-4 flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                {isRtl
                  ? "هذه قائمة مفتوحة لمساعدة العائلات مباشرة. أرقام التواصل لا تظهر إلا بإذن صريح. تأكد من المتبرّع/المستقبل قبل أيّ لقاء."
                  : "This is an open list to help families directly. Contact info is shown only with explicit consent. Always verify identity before meeting."}
              </p>
            </div>
          </div>
        </section>

        <section className="container mx-auto max-w-6xl px-5 lg:px-8 py-8">
          <div className="mb-6 flex flex-wrap gap-2">
            <button
              onClick={() => setUrgency("")}
              className={`text-[12px] px-3 py-1.5 rounded-full border ${urgency === "" ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground border-border hover:border-primary/40"}`}
            >
              {isRtl ? "كل الأولويات" : "All urgency"}
            </button>
            {URGENCY_LEVELS.map((u) => {
              const m = URGENCY_META[u];
              const active = urgency === u;
              return (
                <button
                  key={u}
                  onClick={() => setUrgency(u)}
                  className={`text-[12px] px-3 py-1.5 rounded-full border ${active ? m.tone : "bg-card text-foreground border-border hover:border-primary/40"} ${u === "life_critical" && !active ? "ring-1 ring-rose-300/50 animate-pulse" : ""}`}
                  data-testid={`needs-urgency-${u}`}
                >
                  {isRtl ? m.ar : m.en}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
            <Select value={category || "all"} onValueChange={(v) => setCategory(v === "all" ? "" : v)}>
              <SelectTrigger aria-label={isRtl ? "تصفية حسب الفئة" : "Filter by category"} data-testid="needs-cat-filter">
                <SelectValue placeholder={isRtl ? "كل الفئات" : "All categories"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل الفئات" : "All categories"}</SelectItem>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>{isRtl ? CATEGORY_META[c].ar : CATEGORY_META[c].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={gov || "all"} onValueChange={(v) => setGov(v === "all" ? "" : v)}>
              <SelectTrigger aria-label={isRtl ? "تصفية حسب المحافظة" : "Filter by governorate"} data-testid="needs-gov-filter">
                <SelectValue placeholder={isRtl ? "كل المحافظات" : "All governorates"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل المحافظات" : "All governorates"}</SelectItem>
                {GOVERNORATES.map((g) => (
                  <SelectItem key={g.slug} value={g.value}>{govLabel(g.value, isRtl)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="text-sm text-muted-foreground py-12 text-center">
              <Loader2 className="inline h-4 w-4 me-2 animate-spin" />
              {isRtl ? "جارٍ التحميل…" : "Loading…"}
            </div>
          ) : items.length === 0 ? (
            (urgency || category || gov) ? (
              <div className="rounded-2xl border border-border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
                {isRtl ? "لا تُوجَد اِحتياجات تُطابِق هَذِه التَصفية." : "No needs match this filter."}
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-8 text-center space-y-3">
                <HandHeart className="h-8 w-8 mx-auto text-amber-600 dark:text-amber-400" />
                <h3 className="text-lg font-semibold text-foreground">
                  {isRtl ? "تَجريبيّ — الاِحتياجات سَتُنشَر هُنا قَريبًا" : "Pilot — needs will be posted here soon"}
                </h3>
                <p className="text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">
                  {isRtl
                    ? "لَوحة الاِحتياجات جاهِزة لِلاِستِخدام — النَشر والتَعَهُّد والمُتابَعة كُلّها تَعمَل. بِمُجَرَّد أَن تَبدَأ العائِلات بِنَشر اِحتياجاتِها، سَتَظهَر هُنا فَورًا."
                    : "The needs board is ready for use — posting, pledging, and tracking all work. As soon as families begin posting their needs, they will appear here."}
                </p>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {items.map((n) => <NeedCard key={n.id} need={n} onHelp={() => setClaimFor(n)} />)}
            </div>
          )}
        </section>
      </main>
      <Footer />

      <Dialog open={!!claimFor} onOpenChange={(v) => !v && setClaimFor(null)}>
        {claimFor && (
          <ClaimDialog need={claimFor} onClose={() => setClaimFor(null)} onClaimed={() => { setClaimFor(null); void load(); }} />
        )}
      </Dialog>
    </div>
  );
}

function NeedCard({ need, onHelp }: { need: Need; onHelp: () => void }) {
  const { isRtl } = useLanguage();
  const cat = CATEGORY_META[need.needCategoryKey] ?? CATEGORY_META.other;
  const u = URGENCY_META[need.urgencyLevel] ?? URGENCY_META.routine;
  const Icon = cat.Icon;
  const desc = isRtl ? need.needDescriptionAr : need.needDescriptionEn || need.needDescriptionAr;

  return (
    <article
      className={`rounded-xl border bg-card p-5 flex flex-col gap-3 transition-colors ${need.urgencyLevel === "life_critical" ? "border-rose-300 ring-1 ring-rose-200/50 hover:ring-rose-300" : "border-border/60 hover:border-primary/40"}`}
      data-testid={`need-card-${need.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex items-start gap-3">
          <div className="h-10 w-10 rounded-lg bg-muted/60 flex items-center justify-center text-muted-foreground shrink-0">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-medium text-base leading-snug">{need.needTitleAr || (isRtl ? "احتياج" : "Need")}</h3>
            {need.familyName && (
              <p className="text-xs text-muted-foreground mt-0.5">
                {isRtl ? `عائلة ${need.familyName}` : `The ${need.familyName} family`}
              </p>
            )}
          </div>
        </div>
        <Badge className={`${u.tone} ${u.glow ? "shadow-[0_0_12px_rgba(244,63,94,0.45)]" : ""}`}>
          {need.urgencyLevel === "life_critical" && <Flame className="h-3 w-3 me-1" />}
          {isRtl ? u.ar : u.en}
        </Badge>
      </div>

      {desc && (
        <p className="text-sm text-muted-foreground line-clamp-3">
          {desc}
        </p>
      )}

      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        <Badge variant="outline" className="text-[10.5px]">
          <MapPin className="h-3 w-3 me-1" />
          {govLabel(need.governorate, isRtl)}{need.area ? ` · ${need.area}` : ""}
        </Badge>
        <Badge variant="outline" className="text-[10.5px]">
          {isRtl ? CATEGORY_META[need.needCategoryKey]?.ar : CATEGORY_META[need.needCategoryKey]?.en}
        </Badge>
        {(need.childrenAffected > 0 || need.elderlyAffected > 0) && (
          <Badge variant="outline" className="text-[10.5px]">
            <Users className="h-3 w-3 me-1" />
            {isRtl
              ? `أطفال: ${need.childrenAffected} · مسنّون: ${need.elderlyAffected}`
              : `Children: ${need.childrenAffected} · Elderly: ${need.elderlyAffected}`}
          </Badge>
        )}
      </div>

      <div className="mt-auto pt-3 border-t border-border flex items-center justify-between gap-2">
        <Badge variant={need.status === "open" ? "default" : "secondary"} className={need.status === "open" ? "bg-emerald-600" : ""}>
          {need.status === "open" ? (isRtl ? "مفتوح" : "Open") : (isRtl ? "تمّ التعهّد" : "Claimed")}
        </Badge>
        {need.status === "open" && (
          <Button size="sm" onClick={onHelp} data-testid={`need-help-${need.id}`}>
            <HandHeart className="h-4 w-4 me-1.5" />
            {isRtl ? "ساعد هذه العائلة" : "Help this family"}
          </Button>
        )}
      </div>
    </article>
  );
}

function ClaimDialog({ need, onClose, onClaimed }: { need: Need; onClose: () => void; onClaimed: () => void }) {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ claimerName: "", claimerContact: "", intendedAction: "" });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.claimerName.trim() || !form.claimerContact.trim()) {
      toast({ title: isRtl ? "الاسم وطريقة التواصل مطلوبان" : "Name and contact required", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${API_BASE}/personal-needs/${need.id}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!r.ok) throw new Error("claim");
      const j = (await r.json()) as { message: { ar: string; en: string } };
      toast({ title: isRtl ? j.message.ar : j.message.en });
      onClaimed();
    } catch {
      toast({ title: isRtl ? "فشل التعهّد" : "Commit failed", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>{isRtl ? "تعهّد بمساعدة هذه العائلة" : "Commit to help this family"}</DialogTitle>
        <DialogDescription>
          {isRtl
            ? "ستظهر بياناتك للإدارة فقط لتنسيق التواصل. ستصل العائلة تحديث في صندوق الوارد."
            : "Your details are shown only to admins for coordination. The family receives an inbox update."}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <Label>{isRtl ? "اسمك" : "Your name"} *</Label>
          <Input aria-label={isRtl ? "اسمك" : "Your name"} value={form.claimerName} onChange={(e) => setForm({ ...form, claimerName: e.target.value })} />
        </div>
        <div>
          <Label>{isRtl ? "وسيلة التواصل" : "Contact method"} *</Label>
          <Input
            aria-label={isRtl ? "وسيلة التواصل" : "Contact method"}
            value={form.claimerContact}
            onChange={(e) => setForm({ ...form, claimerContact: e.target.value })}
            placeholder={isRtl ? "هاتف أو واتساب أو بريد" : "Phone, WhatsApp, or email"}
          />
        </div>
        <div>
          <Label>{isRtl ? "ماذا ستقدّم؟" : "What will you provide?"}</Label>
          <Textarea
            aria-label={isRtl ? "ماذا ستقدّم؟" : "What will you provide?"}
            rows={3}
            value={form.intendedAction}
            onChange={(e) => setForm({ ...form, intendedAction: e.target.value })}
            placeholder={isRtl ? "مثال: سأحضر علبتين من الأنسولين" : "e.g. I will bring two boxes of insulin"}
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            {isRtl ? "إلغاء" : "Cancel"}
          </Button>
          <Button type="submit" disabled={submitting} data-testid="need-claim-submit">
            {submitting ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <HandHeart className="h-4 w-4 me-2" />}
            {isRtl ? "تأكيد التعهّد" : "Confirm commitment"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function PostNeedDialog({ onClose, onSubmitted }: { onClose: () => void; onSubmitted: () => void }) {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    familyName: "",
    requesterName: "",
    requesterContact: "",
    requesterContactVisible: false,
    governorate: "",
    area: "",
    needCategoryKey: "medicine" as Category,
    needTitleAr: "",
    needDescriptionAr: "",
    needDescriptionEn: "",
    urgencyLevel: "important" as Urgency,
    childrenAffected: "0",
    elderlyAffected: "0",
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.governorate) {
      toast({ title: isRtl ? "المحافظة مطلوبة" : "Governorate required", variant: "destructive" });
      return;
    }
    if (!form.needTitleAr.trim()) {
      toast({ title: isRtl ? "عنوان الاحتياج مطلوب" : "Need title required", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${API_BASE}/personal-needs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          childrenAffected: Number(form.childrenAffected) || 0,
          elderlyAffected: Number(form.elderlyAffected) || 0,
        }),
      });
      if (!r.ok) throw new Error("submit");
      const j = (await r.json()) as { message: { ar: string; en: string }; trackingCode: string };
      toast({
        title: isRtl ? j.message.ar : j.message.en,
        description: isRtl ? `رمز المتابعة: ${j.trackingCode}` : `Tracking code: ${j.trackingCode}`,
      });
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
        <DialogTitle>{isRtl ? "أعلن عن احتياج عاجل" : "Post an urgent need"}</DialogTitle>
        <DialogDescription>
          {isRtl
            ? "ستحصل على رمز متابعة لمعرفة من تعهّد بمساعدتك. لا نشارك رقمك إلا بإذنك."
            : "You will receive a tracking code to see who commits to help. Your number is never shared without consent."}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label>{isRtl ? "اسم العائلة" : "Family name"}</Label>
            <Input aria-label={isRtl ? "اسم العائلة" : "Family name"} value={form.familyName} onChange={(e) => setForm({ ...form, familyName: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "اسم مقدّم الطلب" : "Requester name"}</Label>
            <Input aria-label={isRtl ? "اسم مقدّم الطلب" : "Requester name"} value={form.requesterName} onChange={(e) => setForm({ ...form, requesterName: e.target.value })} />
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
          <div>
            <Label>{isRtl ? "المنطقة" : "Area"}</Label>
            <Input aria-label={isRtl ? "المنطقة" : "Area"} value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "فئة الاحتياج" : "Category"}</Label>
            <Select value={form.needCategoryKey} onValueChange={(v) => setForm({ ...form, needCategoryKey: v as Category })}>
              <SelectTrigger aria-label={isRtl ? "فئة الاحتياج" : "Category"}><SelectValue /></SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>{isRtl ? CATEGORY_META[c].ar : CATEGORY_META[c].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{isRtl ? "مستوى الإلحاح" : "Urgency"}</Label>
            <Select value={form.urgencyLevel} onValueChange={(v) => setForm({ ...form, urgencyLevel: v as Urgency })}>
              <SelectTrigger aria-label={isRtl ? "مستوى الإلحاح" : "Urgency"}><SelectValue /></SelectTrigger>
              <SelectContent>
                {URGENCY_LEVELS.map((u) => (
                  <SelectItem key={u} value={u}>{isRtl ? URGENCY_META[u].ar : URGENCY_META[u].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "عنوان الاحتياج (بالعربية)" : "Need title (Arabic)"} *</Label>
            <Input aria-label={isRtl ? "عنوان الاحتياج (بالعربية)" : "Need title (Arabic)"} value={form.needTitleAr} onChange={(e) => setForm({ ...form, needTitleAr: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "وصف بالعربية" : "Description (Arabic)"}</Label>
            <Textarea aria-label={isRtl ? "وصف بالعربية" : "Description (Arabic)"} rows={3} value={form.needDescriptionAr} onChange={(e) => setForm({ ...form, needDescriptionAr: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "وصف بالإنجليزية (اختياري)" : "Description (English, optional)"}</Label>
            <Textarea aria-label={isRtl ? "وصف بالإنجليزية (اختياري)" : "Description (English, optional)"} rows={2} value={form.needDescriptionEn} onChange={(e) => setForm({ ...form, needDescriptionEn: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "عدد الأطفال المتأثّرين" : "Children affected"}</Label>
            <Input aria-label={isRtl ? "عدد الأطفال المتأثّرين" : "Children affected"} type="number" min={0} value={form.childrenAffected} onChange={(e) => setForm({ ...form, childrenAffected: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "عدد المسنّين المتأثّرين" : "Elderly affected"}</Label>
            <Input aria-label={isRtl ? "عدد المسنّين المتأثّرين" : "Elderly affected"} type="number" min={0} value={form.elderlyAffected} onChange={(e) => setForm({ ...form, elderlyAffected: e.target.value })} />
          </div>
          <div>
            <Label>{isRtl ? "وسيلة التواصل" : "Contact"}</Label>
            <Input aria-label={isRtl ? "وسيلة التواصل" : "Contact"} value={form.requesterContact} onChange={(e) => setForm({ ...form, requesterContact: e.target.value })} dir="ltr" />
          </div>
          <div className="flex items-center gap-3 pt-6">
            <Switch aria-label={isRtl ? "أوافق على إظهار التواصل" : "Show contact publicly"} checked={form.requesterContactVisible} onCheckedChange={(v) => setForm({ ...form, requesterContactVisible: v })} />
            <span className="text-sm">{isRtl ? "أوافق على إظهار التواصل" : "Show contact publicly"}</span>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            {isRtl ? "إلغاء" : "Cancel"}
          </Button>
          <Button type="submit" disabled={submitting} data-testid="needs-submit">
            {submitting ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <HandHeart className="h-4 w-4 me-2" />}
            {isRtl ? "إرسال الاحتياج" : "Submit need"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
