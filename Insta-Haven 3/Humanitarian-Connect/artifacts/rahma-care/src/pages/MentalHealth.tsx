import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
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
import { DataState } from "@/components/ui/data-state";
import { useToast } from "@/hooks/use-toast";
import {
  HeartPulse,
  Phone,
  MessageCircle,
  ExternalLink,
  Loader2,
  Plus,
  MapPin,
  Clock,
  Globe as GlobeIcon,
  Hospital,
  Headset,
  Users,
  Baby,
  Brain,
  ShieldCheck,
  Sparkles,
  HelpCircle,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const TYPES = [
  "hotline",
  "clinic",
  "online_therapy",
  "peer_support",
  "psychiatric",
  "childrens",
  "womens",
  "trauma_specialist",
  "other",
] as const;
type Type = (typeof TYPES)[number];

const AUDIENCES = [
  "children",
  "adolescents",
  "adults",
  "elderly",
  "women",
  "men",
  "families",
  "all",
] as const;
type Audience = (typeof AUDIENCES)[number];

const LANGUAGES = ["ar", "en", "he", "tr", "fr"] as const;

const TYPE_META: Record<string, { ar: string; en: string; Icon: React.ComponentType<{ className?: string }> }> = {
  hotline: { ar: "خط ساخن", en: "Hotline", Icon: Headset },
  clinic: { ar: "عيادة", en: "Clinic", Icon: Hospital },
  online_therapy: { ar: "علاج عن بعد", en: "Online therapy", Icon: GlobeIcon },
  peer_support: { ar: "دعم أقران", en: "Peer support", Icon: Users },
  psychiatric: { ar: "طب نفسي", en: "Psychiatric", Icon: Brain },
  childrens: { ar: "للأطفال", en: "Children", Icon: Baby },
  womens: { ar: "للنساء", en: "Women", Icon: Sparkles },
  trauma_specialist: { ar: "اختصاص صدمات", en: "Trauma specialist", Icon: HeartPulse },
  other: { ar: "أخرى", en: "Other", Icon: HelpCircle },
};

const AUDIENCE_LABEL: Record<string, { ar: string; en: string }> = {
  children: { ar: "الأطفال", en: "Children" },
  adolescents: { ar: "المراهقون", en: "Adolescents" },
  adults: { ar: "البالغون", en: "Adults" },
  elderly: { ar: "كبار السن", en: "Elderly" },
  women: { ar: "النساء", en: "Women" },
  men: { ar: "الرجال", en: "Men" },
  families: { ar: "الأسر", en: "Families" },
  all: { ar: "للجميع", en: "All" },
};

const LANG_LABEL: Record<string, { ar: string; en: string }> = {
  ar: { ar: "العربية", en: "Arabic" },
  en: { ar: "الإنجليزية", en: "English" },
  he: { ar: "العبرية", en: "Hebrew" },
  tr: { ar: "التركية", en: "Turkish" },
  fr: { ar: "الفرنسية", en: "French" },
};

type Resource = {
  id: string;
  nameAr: string;
  nameEn: string;
  orgName: string | null;
  typeKey: string;
  descriptionAr: string;
  descriptionEn: string;
  phoneNumbers: string | null;
  whatsappNumber: string | null;
  websiteUrl: string | null;
  addressAr: string | null;
  addressEn: string | null;
  governorate: string | null;
  languages: string;
  availabilityNote: string | null;
  audienceKeys: string;
  freeOfCharge: boolean;
  status: string;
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

function splitCsv(s: string | null | undefined): string[] {
  if (!s) return [];
  return s.split(",").map((x) => x.trim()).filter(Boolean);
}

function whatsappLink(num: string): string {
  const cleaned = num.replace(/[^\d+]/g, "");
  return `https://wa.me/${cleaned.startsWith("+") ? cleaned.slice(1) : cleaned}`;
}

export default function MentalHealth() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [items, setItems] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [gov, setGov] = useState("");
  const [type, setType] = useState("");
  const [audience, setAudience] = useState("");
  const [language, setLanguageFilter] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      if (gov) params.set("governorate", gov);
      if (type) params.set("type", type);
      if (audience) params.set("audience", audience);
      if (language) params.set("language", language);
      if (freeOnly) params.set("freeOnly", "true");
      params.set("pageSize", "100");
      const r = await fetch(`${API_BASE}/mental-health?${params.toString()}`);
      if (!r.ok) throw new Error("load");
      const j = (await r.json()) as { entries: Resource[] };
      setItems(j.entries);
    } catch {
      setError(true);
      toast({ title: isRtl ? "تعذّر التحميل" : "Failed to load", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [gov, type, audience, language, freeOnly, isRtl, toast]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gov, type, audience, language, freeOnly]);

  const hotlines = useMemo(
    () =>
      items.filter(
        (r) =>
          r.typeKey === "hotline" &&
          (r.audienceKeys.includes("all") || r.audienceKeys.split(",").map((s) => s.trim()).includes("all")) &&
          (r.availabilityNote ?? "").toLowerCase().includes("24"),
      ),
    [items],
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <section className="border-b border-border/60 bg-gradient-to-br from-teal-50/60 via-background to-amber-50/40 dark:from-teal-950/15 dark:to-amber-950/10">
          <div className="container mx-auto max-w-6xl px-5 lg:px-8 py-12 md:py-16">
            <Badge variant="outline" className="mb-4 text-[11px] uppercase tracking-wider border-teal-300/60 text-teal-800 dark:text-teal-200 bg-teal-50/60 dark:bg-teal-950/20">
              <HeartPulse className="h-3 w-3 me-1" />
              {isRtl ? "أنت لستَ وحدك" : "You are not alone"}
            </Badge>
            <h1 className="text-display-2 text-balance text-teal-950 dark:text-teal-50">
              {isRtl ? "دعم نفسي ومرافقة" : "Mental Health Support"}
            </h1>
            <p className="mt-4 max-w-2xl text-muted-foreground leading-relaxed">
              {isRtl
                ? "دليل بالخدمات النفسيّة والخطوط الساخنة في غزة وحولها — كلّها مجّانية أو منخفضة التكلفة، باللغة العربية وبلغات أخرى. اطلب المساعدة، فالشجاعة بطلبها لا بإخفائها."
                : "A directory of mental health services and hotlines in Gaza and beyond — most are free or low-cost, in Arabic and other languages. Asking for help is courage, not weakness."}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Dialog open={suggestOpen} onOpenChange={setSuggestOpen}>
                <DialogTrigger asChild>
                  <Button size="lg" className="gap-2 bg-teal-700 hover:bg-teal-800 text-white" data-testid="mh-suggest-cta">
                    <Plus className="h-4 w-4" />
                    {isRtl ? "اقترح موردًا" : "Suggest a resource"}
                  </Button>
                </DialogTrigger>
                <SuggestResourceDialog onClose={() => setSuggestOpen(false)} onSubmitted={() => { setSuggestOpen(false); void load(); }} />
              </Dialog>
            </div>
          </div>
        </section>

        {hotlines.length > 0 && (
          <section className="border-b border-border/60 bg-rose-50/40 dark:bg-rose-950/15">
            <div className="container mx-auto max-w-6xl px-5 lg:px-8 py-8">
              <h2 className="text-lg font-semibold mb-4 inline-flex items-center gap-2 text-rose-900 dark:text-rose-100">
                <Headset className="h-5 w-5" />
                {isRtl ? "خطوط طوارئ ٢٤/٧" : "24/7 Emergency Hotlines"}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {hotlines.map((r) => <HotlineCard key={r.id} resource={r} />)}
              </div>
            </div>
          </section>
        )}

        <section className="container mx-auto max-w-6xl px-5 lg:px-8 py-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
            <Select value={gov || "all"} onValueChange={(v) => setGov(v === "all" ? "" : v)}>
              <SelectTrigger data-testid="mh-gov-filter" aria-label={isRtl ? "تصفية حسب المحافظة" : "Filter by governorate"}><SelectValue placeholder={isRtl ? "كل المحافظات" : "All governorates"} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل المحافظات" : "All governorates"}</SelectItem>
                {GOVERNORATES.map((g) => (
                  <SelectItem key={g.slug} value={g.value}>{govLabel(g.value, isRtl)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={type || "all"} onValueChange={(v) => setType(v === "all" ? "" : v)}>
              <SelectTrigger data-testid="mh-type-filter" aria-label={isRtl ? "تصفية حسب النوع" : "Filter by type"}><SelectValue placeholder={isRtl ? "كل الأنواع" : "All types"} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل الأنواع" : "All types"}</SelectItem>
                {TYPES.map((tk) => (
                  <SelectItem key={tk} value={tk}>{isRtl ? TYPE_META[tk].ar : TYPE_META[tk].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={audience || "all"} onValueChange={(v) => setAudience(v === "all" ? "" : v)}>
              <SelectTrigger data-testid="mh-audience-filter" aria-label={isRtl ? "تصفية حسب الفئة" : "Filter by audience"}><SelectValue placeholder={isRtl ? "كل الفئات" : "All audiences"} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل الفئات" : "All audiences"}</SelectItem>
                {AUDIENCES.map((a) => (
                  <SelectItem key={a} value={a}>{isRtl ? AUDIENCE_LABEL[a].ar : AUDIENCE_LABEL[a].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={language || "all"} onValueChange={(v) => setLanguageFilter(v === "all" ? "" : v)}>
              <SelectTrigger data-testid="mh-language-filter" aria-label={isRtl ? "تصفية حسب اللغة" : "Filter by language"}><SelectValue placeholder={isRtl ? "كل اللغات" : "All languages"} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل اللغات" : "All languages"}</SelectItem>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l} value={l}>{isRtl ? LANG_LABEL[l].ar : LANG_LABEL[l].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-3 mb-6">
            <Switch checked={freeOnly} onCheckedChange={setFreeOnly} id="freeOnly" data-testid="mh-free-toggle" />
            <Label htmlFor="freeOnly" className="text-sm">{isRtl ? "مجّاني فقط" : "Free of charge only"}</Label>
            <span className="ms-auto text-sm text-muted-foreground">
              {isRtl ? `${items.length} مورد` : `${items.length} resource${items.length === 1 ? "" : "s"}`}
            </span>
          </div>

          <div className="rounded-lg border border-border/60 bg-card/60 p-4 mb-6 flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-teal-600 shrink-0 mt-0.5" />
            <p className="text-sm text-muted-foreground leading-relaxed">
              {isRtl
                ? "كلّ الموارد مُتحقَّقة من قِبَل فريقنا قبل النشر. اتّصلْ بهم مباشرةً للاطمئنان على ساعات العمل."
                : "All resources are verified by our team before publication. Contact them directly to confirm current hours."}
            </p>
          </div>

          <DataState
            isLoading={loading}
            isError={error}
            isEmpty={items.length === 0}
            onRetry={() => void load()}
            icon={HeartPulse}
            emptyTitle={isRtl ? "لا توجد موارد متاحة الآن" : "No resources available right now"}
            emptyDescription={
              isRtl
                ? "لم نعثر على موارد تطابق هذه الفلاتر. جرّب توسيع البحث أو اقترح موردًا لإضافته."
                : "We couldn’t find resources matching these filters. Try widening your search, or suggest a resource to add."
            }
            skeleton={
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-56 rounded-xl border border-border/60 bg-muted/30 rc-shimmer" />
                ))}
              </div>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {items.map((r) => <ResourceCard key={r.id} resource={r} />)}
            </div>
          </DataState>
        </section>
      </main>
      <Footer />
    </div>
  );
}

function HotlineCard({ resource: r }: { resource: Resource }) {
  const { isRtl } = useLanguage();
  const phones = splitCsv(r.phoneNumbers);
  const primary = phones[0];
  const name = isRtl ? (r.nameAr || r.nameEn) : (r.nameEn || r.nameAr);

  return (
    <article
      className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-card p-5 flex flex-col gap-3 shadow-sm"
      data-testid={`mh-hotline-${r.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-lg leading-tight">{name}</h3>
          {r.orgName && <p className="text-xs text-muted-foreground mt-0.5">{r.orgName}</p>}
        </div>
        <Badge className="bg-rose-600 text-white border-rose-700">{isRtl ? "٢٤/٧" : "24/7"}</Badge>
      </div>
      {primary && (
        <a
          href={`tel:${primary.replace(/\s/g, "")}`}
          className="flex items-center justify-between gap-2 rounded-xl border border-teal-300 bg-teal-50 dark:bg-teal-950/30 dark:border-teal-800 px-4 py-3 hover:bg-teal-100 dark:hover:bg-teal-950/50 transition-colors"
          data-testid={`mh-call-${r.id}`}
        >
          <div className="flex items-center gap-2 text-teal-900 dark:text-teal-100">
            <Phone className="h-5 w-5" />
            <span className="text-xl font-bold tracking-wider" dir="ltr">{primary}</span>
          </div>
          <span className="text-sm font-semibold text-teal-700 dark:text-teal-300">
            {isRtl ? "اتصل الآن" : "Call now"}
          </span>
        </a>
      )}
      {r.whatsappNumber && (
        <a
          href={whatsappLink(r.whatsappNumber)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-md border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 dark:border-emerald-900 px-3 py-2 text-sm font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100"
        >
          <MessageCircle className="h-4 w-4" />
          {isRtl ? "تواصل عبر واتساب" : "WhatsApp message"}
        </a>
      )}
      {(isRtl ? r.descriptionAr : (r.descriptionEn || r.descriptionAr)) && (
        <p className="text-sm text-muted-foreground line-clamp-3">
          {isRtl ? r.descriptionAr : (r.descriptionEn || r.descriptionAr)}
        </p>
      )}
    </article>
  );
}

function ResourceCard({ resource: r }: { resource: Resource }) {
  const { isRtl } = useLanguage();
  const meta = TYPE_META[r.typeKey] ?? TYPE_META.other;
  const Icon = meta.Icon;
  const name = isRtl ? (r.nameAr || r.nameEn) : (r.nameEn || r.nameAr);
  const desc = isRtl ? r.descriptionAr : (r.descriptionEn || r.descriptionAr);
  const phones = splitCsv(r.phoneNumbers);
  const audiences = splitCsv(r.audienceKeys);
  const langs = splitCsv(r.languages);

  return (
    <article
      className="rounded-xl border border-border/60 bg-card p-5 flex flex-col gap-3 hover:border-teal-300 transition-colors"
      data-testid={`mh-resource-${r.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="h-10 w-10 rounded-lg bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-medium text-base leading-tight">{name}</h3>
            {r.orgName && <p className="text-xs text-muted-foreground mt-0.5">{r.orgName}</p>}
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Badge variant="outline" className="text-[10.5px]">{isRtl ? meta.ar : meta.en}</Badge>
              {r.governorate && (
                <Badge variant="outline" className="text-[10.5px]">
                  <MapPin className="h-3 w-3 me-1" />{govLabel(r.governorate, isRtl)}
                </Badge>
              )}
              {r.freeOfCharge && (
                <Badge className="text-[10.5px] bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200">
                  {isRtl ? "مجّاني" : "Free"}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      {desc && <p className="text-sm text-muted-foreground line-clamp-3">{desc}</p>}

      {audiences.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {audiences.map((a) => (
            <Badge key={a} variant="secondary" className="text-[10.5px]">
              {AUDIENCE_LABEL[a] ? (isRtl ? AUDIENCE_LABEL[a].ar : AUDIENCE_LABEL[a].en) : a}
            </Badge>
          ))}
        </div>
      )}

      {langs.length > 0 && (
        <div className="flex flex-wrap gap-1 text-[10.5px] text-muted-foreground">
          <span className="me-1">{isRtl ? "اللغات:" : "Languages:"}</span>
          {langs.map((l) => (
            <Badge key={l} variant="outline" className="text-[10.5px]">
              {LANG_LABEL[l] ? (isRtl ? LANG_LABEL[l].ar : LANG_LABEL[l].en) : l}
            </Badge>
          ))}
        </div>
      )}

      {r.availabilityNote && (
        <div className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" />
          {r.availabilityNote}
        </div>
      )}

      {(r.addressAr || r.addressEn) && (
        <div className="text-xs text-muted-foreground inline-flex items-start gap-1.5">
          <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          <span>{isRtl ? (r.addressAr || r.addressEn) : (r.addressEn || r.addressAr)}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-2 border-t border-border/60">
        {phones.map((p, i) => (
          <a
            key={`${p}-${i}`}
            href={`tel:${p.replace(/\s/g, "")}`}
            className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md border border-teal-300 bg-teal-50 dark:bg-teal-950/30 dark:border-teal-800 text-teal-800 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-950/50 font-medium"
            dir="ltr"
          >
            <Phone className="h-3.5 w-3.5" />{p}
          </a>
        ))}
        {r.whatsappNumber && (
          <a
            href={whatsappLink(r.whatsappNumber)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 font-medium"
          >
            <MessageCircle className="h-3.5 w-3.5" />{isRtl ? "واتساب" : "WhatsApp"}
          </a>
        )}
        {r.websiteUrl && (
          <a
            href={r.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md border border-border bg-muted/50 text-muted-foreground hover:text-foreground hover:border-primary/40 font-medium"
          >
            <ExternalLink className="h-3.5 w-3.5" />{isRtl ? "موقع" : "Website"}
          </a>
        )}
      </div>
    </article>
  );
}

function SuggestResourceDialog({ onClose, onSubmitted }: { onClose: () => void; onSubmitted: () => void }) {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    nameAr: "",
    nameEn: "",
    orgName: "",
    typeKey: "hotline" as Type,
    descriptionAr: "",
    descriptionEn: "",
    phoneNumbers: "",
    whatsappNumber: "",
    websiteUrl: "",
    addressAr: "",
    addressEn: "",
    governorate: "",
    languages: "ar",
    availabilityNote: "",
    audienceKeys: "all",
    freeOfCharge: true,
  });

  function toggleAudience(a: Audience) {
    const current = new Set(form.audienceKeys.split(",").map((s) => s.trim()).filter(Boolean));
    if (current.has(a)) current.delete(a);
    else current.add(a);
    setForm({ ...form, audienceKeys: Array.from(current).join(",") });
  }
  function toggleLang(l: string) {
    const current = new Set(form.languages.split(",").map((s) => s.trim()).filter(Boolean));
    if (current.has(l)) current.delete(l);
    else current.add(l);
    setForm({ ...form, languages: Array.from(current).join(",") });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.nameAr.trim() || !form.nameEn.trim()) {
      toast({ title: isRtl ? "الاسم مطلوب بالعربية والإنجليزية" : "Both Arabic and English names required", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${API_BASE}/mental-health`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          orgName: form.orgName || null,
          phoneNumbers: form.phoneNumbers || null,
          whatsappNumber: form.whatsappNumber || null,
          websiteUrl: form.websiteUrl || null,
          addressAr: form.addressAr || null,
          addressEn: form.addressEn || null,
          governorate: form.governorate || null,
          availabilityNote: form.availabilityNote || null,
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

  const audSet = new Set(form.audienceKeys.split(",").map((s) => s.trim()).filter(Boolean));
  const langSet = new Set(form.languages.split(",").map((s) => s.trim()).filter(Boolean));

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{isRtl ? "اقترح موردًا للدعم النفسي" : "Suggest a mental health resource"}</DialogTitle>
        <DialogDescription>
          {isRtl
            ? "نراجع كلّ مقترح قبل النشر للتحقّق من صحّة أرقام الاتصال وساعات العمل."
            : "We review every suggestion before publishing to verify contact details and hours."}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label>{isRtl ? "الاسم بالعربية" : "Name (Arabic)"} *</Label>
            <Input value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} aria-label={isRtl ? "الاسم بالعربية" : "Name (Arabic)"} />
          </div>
          <div>
            <Label>{isRtl ? "الاسم بالإنجليزية" : "Name (English)"} *</Label>
            <Input value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} aria-label={isRtl ? "الاسم بالإنجليزية" : "Name (English)"} />
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "اسم المنظّمة" : "Organization name"}</Label>
            <Input value={form.orgName} onChange={(e) => setForm({ ...form, orgName: e.target.value })} aria-label={isRtl ? "اسم المنظّمة" : "Organization name"} />
          </div>
          <div>
            <Label>{isRtl ? "النوع" : "Type"}</Label>
            <Select value={form.typeKey} onValueChange={(v) => setForm({ ...form, typeKey: v as Type })}>
              <SelectTrigger aria-label={isRtl ? "النوع" : "Type"}><SelectValue /></SelectTrigger>
              <SelectContent>
                {TYPES.map((tk) => (
                  <SelectItem key={tk} value={tk}>{isRtl ? TYPE_META[tk].ar : TYPE_META[tk].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{isRtl ? "المحافظة (اختياري)" : "Governorate (optional)"}</Label>
            <Select value={form.governorate || "any"} onValueChange={(v) => setForm({ ...form, governorate: v === "any" ? "" : v })}>
              <SelectTrigger aria-label={isRtl ? "المحافظة (اختياري)" : "Governorate (optional)"}><SelectValue placeholder={isRtl ? "يخدم كل غزة" : "Serves all Gaza"} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">{isRtl ? "يخدم كل غزة" : "Serves all Gaza"}</SelectItem>
                {GOVERNORATES.map((g) => (
                  <SelectItem key={g.slug} value={g.value}>{govLabel(g.value, isRtl)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "وصف بالعربية" : "Description (Arabic)"}</Label>
            <Textarea rows={2} value={form.descriptionAr} onChange={(e) => setForm({ ...form, descriptionAr: e.target.value })} aria-label={isRtl ? "وصف بالعربية" : "Description (Arabic)"} />
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "وصف بالإنجليزية" : "Description (English)"}</Label>
            <Textarea rows={2} value={form.descriptionEn} onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })} aria-label={isRtl ? "وصف بالإنجليزية" : "Description (English)"} />
          </div>
          <div>
            <Label>{isRtl ? "أرقام الهواتف (مفصولة بفواصل)" : "Phone numbers (comma-separated)"}</Label>
            <Input value={form.phoneNumbers} onChange={(e) => setForm({ ...form, phoneNumbers: e.target.value })} dir="ltr" placeholder="+970..." aria-label={isRtl ? "أرقام الهواتف (مفصولة بفواصل)" : "Phone numbers (comma-separated)"} />
          </div>
          <div>
            <Label>{isRtl ? "رقم واتساب" : "WhatsApp number"}</Label>
            <Input value={form.whatsappNumber} onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })} dir="ltr" placeholder="+970..." aria-label={isRtl ? "رقم واتساب" : "WhatsApp number"} />
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "موقع إلكتروني" : "Website URL"}</Label>
            <Input value={form.websiteUrl} onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })} dir="ltr" placeholder="https://" aria-label={isRtl ? "موقع إلكتروني" : "Website URL"} />
          </div>
          <div>
            <Label>{isRtl ? "العنوان بالعربية" : "Address (Arabic)"}</Label>
            <Input value={form.addressAr} onChange={(e) => setForm({ ...form, addressAr: e.target.value })} aria-label={isRtl ? "العنوان بالعربية" : "Address (Arabic)"} />
          </div>
          <div>
            <Label>{isRtl ? "العنوان بالإنجليزية" : "Address (English)"}</Label>
            <Input value={form.addressEn} onChange={(e) => setForm({ ...form, addressEn: e.target.value })} aria-label={isRtl ? "العنوان بالإنجليزية" : "Address (English)"} />
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "ساعات العمل" : "Availability"}</Label>
            <Input value={form.availabilityNote} onChange={(e) => setForm({ ...form, availabilityNote: e.target.value })} placeholder={isRtl ? "مثلاً: ٢٤/٧ أو الأحد-الخميس ٩-٥" : "e.g. 24/7 or Sun-Thu 9am-5pm"} aria-label={isRtl ? "ساعات العمل" : "Availability"} />
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "الفئات المستفيدة" : "Audiences"}</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {AUDIENCES.map((a) => {
                const on = audSet.has(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAudience(a)}
                    className={`text-xs px-2.5 py-1 rounded-full border ${on ? "bg-teal-700 text-white border-teal-700" : "bg-card text-muted-foreground border-border"}`}
                  >
                    {isRtl ? AUDIENCE_LABEL[a].ar : AUDIENCE_LABEL[a].en}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "اللغات المتوفّرة" : "Languages available"}</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {LANGUAGES.map((l) => {
                const on = langSet.has(l);
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => toggleLang(l)}
                    className={`text-xs px-2.5 py-1 rounded-full border ${on ? "bg-teal-700 text-white border-teal-700" : "bg-card text-muted-foreground border-border"}`}
                  >
                    {isRtl ? LANG_LABEL[l].ar : LANG_LABEL[l].en}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="md:col-span-2 inline-flex items-center gap-3">
            <Switch checked={form.freeOfCharge} onCheckedChange={(v) => setForm({ ...form, freeOfCharge: v })} id="free" />
            <Label htmlFor="free">{isRtl ? "خدمة مجّانية" : "Free of charge"}</Label>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            {isRtl ? "إلغاء" : "Cancel"}
          </Button>
          <Button type="submit" disabled={submitting} className="bg-teal-700 hover:bg-teal-800" data-testid="mh-submit">
            {submitting ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <HeartPulse className="h-4 w-4 me-2" />}
            {isRtl ? "أرسل الاقتراح" : "Submit suggestion"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
