import { useEffect, useMemo, useState, type FormEvent } from "react";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { useAnnounce } from "@/components/A11yAnnouncer";
import {
  AlertCircle,
  CalendarDays,
  HeartHandshake,
  Loader2,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type EntryType = "looking_for" | "i_am_here";
type Relation =
  | "parent"
  | "child"
  | "sibling"
  | "spouse"
  | "relative"
  | "friend"
  | "self"
  | "other";
type AgeRange = "0-5" | "6-12" | "13-18" | "19-30" | "31-50" | "51+" | "unknown";
type Gender = "male" | "female" | "unknown";

type Entry = {
  id: string;
  entryType: EntryType;
  subjectName: string;
  subjectAgeRange: AgeRange;
  subjectGender: Gender;
  lastKnownGov: string;
  lastKnownArea: string;
  lastSeenDate: string | null;
  relation: Relation;
  contactName: string;
  contactPhone: string;
  contactPhoneVisible: boolean;
  additionalInfo: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  matchSuggestions?: Entry[];
};

const RELATIONS: Relation[] = [
  "parent",
  "child",
  "sibling",
  "spouse",
  "relative",
  "friend",
  "self",
  "other",
];
const AGE_RANGES: AgeRange[] = ["0-5", "6-12", "13-18", "19-30", "31-50", "51+", "unknown"];
const GENDERS: Gender[] = ["male", "female", "unknown"];

const T = {
  hero_eyebrow: { ar: "خدمة إنسانية مفتوحة · مجانية", en: "Open humanitarian service · free of charge" },
  hero_title: { ar: "لمّ شمل العائلات", en: "Family Reunification" },
  hero_lede: {
    ar: "في غزة فُصلت عائلات كثيرة عن أحبائها. هذه مساحة آمنة لتسجيل اسم من تبحث عنه، أو لتعلن أنك حيّ ليصل إليك أهلك. تطابق ذكي بالاسم والمكان، مع احترام كامل للخصوصية.",
    en: "Across Gaza, families have been torn apart. This is a safe space to register a loved one you are searching for, or to let your family know you are alive. Smart matching by name and last-known location, with full respect for your privacy.",
  },
  privacy_title: { ar: "خصوصيتك أولًا", en: "Your privacy comes first" },
  privacy_body: {
    ar: "رقم هاتفك مخفي افتراضيًا ولا يظهر علنًا إلا إذا فعّلت الخيار صراحة. تواصل دائمًا بحذر وتأكد من هوية الشخص قبل أيّ لقاء. لا نشارك بياناتك مع أيّ جهة تجارية.",
    en: "Your phone number is hidden by default and never shown publicly unless you explicitly choose to share it. Always verify identity carefully before meeting in person. Your data is never sold or shared with any commercial party.",
  },
  tab_looking: { ar: "ابحث عن مفقود", en: "Search for missing" },
  tab_iamhere: { ar: "أنا هنا، أبحثوا عنّي", en: "I am here · look for me" },
  cta_post_lf: { ar: "تسجيل اسم مفقود", en: "Register a missing person" },
  cta_post_ih: { ar: "أعلن أنك حيّ", en: "Let your family know you are alive" },
  search_placeholder: { ar: "ابحث بالاسم…", en: "Search by name…" },
  filter_gov: { ar: "كل المحافظات", en: "All governorates" },
  filter_relation: { ar: "كل الصلات", en: "All relations" },
  filter_age: { ar: "كل الأعمار", en: "All ages" },
  loading: { ar: "جارٍ التحميل…", en: "Loading…" },
  err: { ar: "تعذّر تحميل السجل. حاول مرة أخرى.", en: "Could not load the registry. Please try again." },
  empty_lf: {
    ar: "لا توجد بلاغات بحث حتى الآن. كن أول من يسجّل اسم من يبحث عنه.",
    en: "No search reports yet. Be the first to register a missing loved one.",
  },
  empty_ih: {
    ar: "لا أحد سجّل وجوده بعد. شارك صفحتنا حتى يصل أهلك إليك.",
    en: "No one has registered their presence yet. Share this page so families can find their loved ones.",
  },
  match_badge: { ar: "تطابق محتمل", en: "Possible match" },
  status_open: { ar: "مفتوح", en: "Open" },
  status_matched: { ar: "تم التواصل", en: "Connected" },
  status_closed: { ar: "مغلق", en: "Closed" },
  last_seen: { ar: "آخر مشاهدة", en: "Last seen" },
  posted: { ar: "نُشر", en: "Posted" },
  details: { ar: "التفاصيل", en: "View details" },
  modal_post_lf_title: { ar: "تسجيل شخص مفقود", en: "Register a missing person" },
  modal_post_ih_title: { ar: "أعلن أنك حيّ", en: "I am here · let my family find me" },
  modal_post_desc_lf: {
    ar: "اكتب ما تعرفه عن من تبحث عنه. كل معلومة، مهما كانت بسيطة، قد تساعد في لمّ الشمل.",
    en: "Tell us what you know about the person you are searching for. Every detail, however small, may help reunite a family.",
  },
  modal_post_desc_ih: {
    ar: "ضع اسمك ومكانك حتى تجدك عائلتك. شارك رقم هاتفك علنًا فقط إذا كنت مرتاحًا لذلك.",
    en: "Share your name and location so your family can find you. Only make your phone public if you are comfortable.",
  },
  field_name: { ar: "الاسم", en: "Name" },
  field_name_lf: { ar: "اسم الشخص المفقود", en: "Name of the missing person" },
  field_name_ih: { ar: "اسمك", en: "Your name" },
  field_relation: { ar: "صلتك بالشخص", en: "Your relation" },
  field_age: { ar: "الفئة العمرية", en: "Age range" },
  field_gender: { ar: "الجنس", en: "Gender" },
  field_gov: { ar: "آخر محافظة معروفة", en: "Last known governorate" },
  field_area: { ar: "المنطقة / الحيّ (اختياري)", en: "Area / neighborhood (optional)" },
  field_last_seen: { ar: "تاريخ آخر مشاهدة (اختياري)", en: "Last seen date (optional)" },
  field_contact_name: { ar: "اسم جهة الاتصال (اختياري)", en: "Your contact name (optional)" },
  field_phone: { ar: "رقم هاتفك (يبقى مخفيًا افتراضيًا)", en: "Your phone (kept private by default)" },
  field_show_phone: { ar: "أوافق على إظهار رقم هاتفي علنًا في هذا البلاغ", en: "Allow my phone to be shown publicly on this listing" },
  field_info: { ar: "معلومات إضافية تساعد في التعرّف", en: "Additional information that may help identify" },
  submit: { ar: "نشر البلاغ", en: "Publish listing" },
  submitting: { ar: "جارٍ النشر…", en: "Publishing…" },
  submit_ok: { ar: "تم نشر البلاغ. نسأل الله لمّ الشمل قريبًا.", en: "Your listing has been published. May this lead to a swift reunion." },
  submit_err: { ar: "تعذّر نشر البلاغ. تأكد من البيانات وحاول مجددًا.", en: "Could not publish the listing. Please review and try again." },
  modal_detail_title: { ar: "تفاصيل البلاغ", en: "Listing details" },
  contact_hidden: { ar: "رقم الهاتف مخفي حمايةً للخصوصية. تواصل عبر القناة الإنسانية.", en: "Phone is hidden to protect privacy. Reach out through humanitarian channels." },
  matches_title: { ar: "تطابقات مقترحة", en: "Suggested matches" },
  no_matches: { ar: "لا توجد تطابقات مقترحة بعد.", en: "No suggested matches yet." },
  count_label: { ar: "بلاغ", en: "listing(s)" },
  cancel: { ar: "إلغاء", en: "Cancel" },
};

function tr(k: keyof typeof T, lang: "ar" | "en") {
  return T[k][lang];
}

const REL_LABELS: Record<Relation, { ar: string; en: string }> = {
  parent: { ar: "والد/والدة", en: "Parent" },
  child: { ar: "ابن/ابنة", en: "Child" },
  sibling: { ar: "أخ/أخت", en: "Sibling" },
  spouse: { ar: "زوج/زوجة", en: "Spouse" },
  relative: { ar: "قريب", en: "Relative" },
  friend: { ar: "صديق", en: "Friend" },
  self: { ar: "أنا نفسي", en: "Self" },
  other: { ar: "أخرى", en: "Other" },
};
const AGE_LABELS: Record<AgeRange, { ar: string; en: string }> = {
  "0-5": { ar: "٠–٥ سنوات", en: "0–5 years" },
  "6-12": { ar: "٦–١٢ سنة", en: "6–12 years" },
  "13-18": { ar: "١٣–١٨ سنة", en: "13–18 years" },
  "19-30": { ar: "١٩–٣٠ سنة", en: "19–30 years" },
  "31-50": { ar: "٣١–٥٠ سنة", en: "31–50 years" },
  "51+": { ar: "٥١ سنة فأكثر", en: "51+ years" },
  unknown: { ar: "غير معروف", en: "Unknown" },
};
const GENDER_LABELS: Record<Gender, { ar: string; en: string }> = {
  male: { ar: "ذكر", en: "Male" },
  female: { ar: "أنثى", en: "Female" },
  unknown: { ar: "غير محدد", en: "Unspecified" },
};

function govLabel(value: string, isRtl: boolean): string {
  if (!value) return "";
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

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join("")
    .toUpperCase();
}

function formatDate(iso: string | null, lang: "ar" | "en"): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

type FormState = {
  subjectName: string;
  subjectAgeRange: AgeRange;
  subjectGender: Gender;
  lastKnownGov: string;
  lastKnownArea: string;
  lastSeenDate: string;
  relation: Relation;
  contactName: string;
  contactPhone: string;
  contactPhoneVisible: boolean;
  additionalInfo: string;
};

function emptyForm(entryType: EntryType): FormState {
  return {
    subjectName: "",
    subjectAgeRange: "unknown",
    subjectGender: "unknown",
    lastKnownGov: "",
    lastKnownArea: "",
    lastSeenDate: "",
    relation: entryType === "i_am_here" ? "self" : "relative",
    contactName: "",
    contactPhone: "",
    contactPhoneVisible: false,
    additionalInfo: "",
  };
}

export default function Reunification() {
  const { language, isRtl } = useLanguage();
  const lang: "ar" | "en" = language === "ar" ? "ar" : "en";

  const [tab, setTab] = useState<EntryType>("looking_for");
  const [q, setQ] = useState("");
  const [gov, setGov] = useState<string>("all");
  const [relation, setRelation] = useState<string>("all");
  const [age, setAge] = useState<string>("all");

  const [data, setData] = useState<Entry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [postOpen, setPostOpen] = useState(false);
  const [form, setForm] = useState<FormState>(() => emptyForm("looking_for"));
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const { announce, announceAssertive } = useAnnounce();

  const [detail, setDetail] = useState<Entry | null>(null);

  const fetchEntries = () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    params.set("entryType", tab);
    if (q.trim()) params.set("q", q.trim());
    if (gov !== "all") params.set("gov", gov);
    if (relation !== "all") params.set("relation", relation);
    if (age !== "all") params.set("ageRange", age);
    params.set("pageSize", "60");
    fetch(`${API_BASE}/reunification/entries?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error("network");
        return r.json() as Promise<{ entries: Entry[]; total: number }>;
      })
      .then((res) => {
        setData(res.entries);
        setTotal(res.total);
      })
      .catch(() => setError(tr("err", lang)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchEntries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, gov, relation, age]);

  // Debounce search query
  useEffect(() => {
    const id = setTimeout(fetchEntries, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const openPost = (entryType: EntryType) => {
    setForm(emptyForm(entryType));
    setSubmitMsg(null);
    setTab(entryType);
    setPostOpen(true);
  };

  const submitPost = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitMsg(null);
    try {
      const payload = {
        entryType: tab,
        subjectName: form.subjectName.trim(),
        subjectAgeRange: form.subjectAgeRange,
        subjectGender: form.subjectGender,
        lastKnownGov: form.lastKnownGov,
        lastKnownArea: form.lastKnownArea.trim(),
        lastSeenDate: form.lastSeenDate || null,
        relation: form.relation,
        contactName: form.contactName.trim(),
        contactPhone: form.contactPhone.trim(),
        contactPhoneVisible: form.contactPhoneVisible,
        additionalInfo: form.additionalInfo.trim(),
      };
      const r = await fetch(`${API_BASE}/reunification/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!r.ok) throw new Error("submit");
      const okMsg = tr("submit_ok", lang);
      setSubmitMsg({ kind: "ok", text: okMsg });
      announce(okMsg);
      setForm(emptyForm(tab));
      fetchEntries();
      setTimeout(() => setPostOpen(false), 1400);
    } catch {
      const errMsg = tr("submit_err", lang);
      setSubmitMsg({ kind: "err", text: errMsg });
      announceAssertive(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (entryId: string) => {
    try {
      const r = await fetch(`${API_BASE}/reunification/entries/${entryId}`);
      if (!r.ok) throw new Error("detail");
      const data = (await r.json()) as Entry;
      setDetail(data);
    } catch {
      // ignore
    }
  };

  const emptyMsg = useMemo(
    () => (tab === "looking_for" ? tr("empty_lf", lang) : tr("empty_ih", lang)),
    [tab, lang],
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" className="flex-1">
        {/* HERO */}
        <section className="border-b bg-gradient-to-b from-primary/[0.07] via-primary/[0.03] to-transparent">
          <div className="container mx-auto px-4 py-12 md:py-16 max-w-6xl">
            <Badge variant="outline" className="mb-4 inline-flex items-center gap-1.5">
              <HeartHandshake className="h-3.5 w-3.5" />
              {tr("hero_eyebrow", lang)}
            </Badge>
            <h1 className="text-display-2 text-balance mb-4">
              {tr("hero_title", lang)}
            </h1>
            <p className="text-lg text-muted-foreground max-w-3xl leading-relaxed">
              {tr("hero_lede", lang)}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button
                size="lg"
                onClick={() => openPost("looking_for")}
                className="gap-2"
                data-testid="reunif-cta-post-lf"
              >
                <Search className="h-4 w-4" />
                {tr("cta_post_lf", lang)}
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => openPost("i_am_here")}
                className="gap-2"
                data-testid="reunif-cta-post-ih"
              >
                <UserPlus className="h-4 w-4" />
                {tr("cta_post_ih", lang)}
              </Button>
            </div>

            {/* Privacy notice */}
            <div className="mt-8 rounded-xl border border-primary/20 bg-primary/[0.04] p-5 flex gap-3">
              <ShieldCheck className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-foreground mb-1">{tr("privacy_title", lang)}</p>
                <p className="text-muted-foreground leading-relaxed">{tr("privacy_body", lang)}</p>
              </div>
            </div>
          </div>
        </section>

        {/* TABS + FILTERS + RESULTS */}
        <section className="container mx-auto px-4 py-8 max-w-6xl">
          <Tabs value={tab} onValueChange={(v) => setTab(v as EntryType)} className="w-full">
            <TabsList className="grid w-full grid-cols-2 h-auto p-1.5" data-testid="reunif-tabs">
              <TabsTrigger value="looking_for" className="text-sm md:text-base py-2.5 gap-2" data-testid="reunif-tab-lf">
                <Search className="h-4 w-4" />
                {tr("tab_looking", lang)}
              </TabsTrigger>
              <TabsTrigger value="i_am_here" className="text-sm md:text-base py-2.5 gap-2" data-testid="reunif-tab-ih">
                <Users className="h-4 w-4" />
                {tr("tab_iamhere", lang)}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mt-6">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={tr("search_placeholder", lang)}
              aria-label={tr("search_placeholder", lang)}
              data-testid="reunif-search"
            />
            <Select value={gov} onValueChange={setGov}>
              <SelectTrigger data-testid="reunif-filter-gov" aria-label={tr("filter_gov", lang)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tr("filter_gov", lang)}</SelectItem>
                {GOVERNORATES.map((g) => (
                  <SelectItem key={g.slug} value={g.value}>
                    {govLabel(g.value, isRtl)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={relation} onValueChange={setRelation}>
              <SelectTrigger data-testid="reunif-filter-relation" aria-label={tr("filter_relation", lang)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tr("filter_relation", lang)}</SelectItem>
                {RELATIONS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {REL_LABELS[r][lang]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={age} onValueChange={setAge}>
              <SelectTrigger data-testid="reunif-filter-age" aria-label={tr("filter_age", lang)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tr("filter_age", lang)}</SelectItem>
                {AGE_RANGES.map((a) => (
                  <SelectItem key={a} value={a}>
                    {AGE_LABELS[a][lang]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mt-4 text-sm text-muted-foreground">
            {!loading && !error && (
              <span>
                {total} {tr("count_label", lang)}
              </span>
            )}
          </div>

          {loading && (
            <div className="flex items-center gap-3 text-muted-foreground py-12 justify-center">
              <Loader2 className="h-5 w-5 animate-spin" />
              {tr("loading", lang)}
            </div>
          )}
          {error && (
            <div className="flex items-center gap-3 text-destructive py-8 justify-center">
              <AlertCircle className="h-5 w-5" />
              {error}
            </div>
          )}
          {!loading && !error && data.length === 0 && (
            <div className="text-center py-16 text-muted-foreground">
              <Users className="h-10 w-10 mx-auto mb-3 opacity-40" />
              <p className="max-w-md mx-auto">{emptyMsg}</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
            {data.map((e) => {
              const hasMatches = (e.matchSuggestions?.length ?? 0) > 0;
              const showName = e.contactPhoneVisible || e.entryType === "i_am_here";
              const display = showName ? e.subjectName : initials(e.subjectName);
              const statusKey =
                e.status === "matched" ? "status_matched" : e.status === "closed" ? "status_closed" : "status_open";
              return (
                <button
                  key={e.id}
                  onClick={() => openDetail(e.id)}
                  className="text-start"
                  data-testid={`reunif-card-${e.id}`}
                >
                  <Card className="h-full hover:border-primary/50 transition-colors">
                    <CardContent className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-11 w-11 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold shrink-0">
                            {initials(e.subjectName) || "?"}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{display || "—"}</div>
                            <div className="text-xs text-muted-foreground">
                              {REL_LABELS[e.relation][lang]} · {AGE_LABELS[e.subjectAgeRange][lang]}
                            </div>
                          </div>
                        </div>
                        <Badge
                          variant={e.entryType === "looking_for" ? "secondary" : "default"}
                          className="text-[10.5px] shrink-0"
                        >
                          {e.entryType === "looking_for" ? tr("tab_looking", lang) : tr("tab_iamhere", lang)}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs">
                        {e.lastKnownGov && (
                          <Badge variant="outline" className="font-normal">
                            <MapPin className="h-3 w-3 me-1" />
                            {govLabel(e.lastKnownGov, isRtl)}
                            {e.lastKnownArea ? ` · ${e.lastKnownArea}` : ""}
                          </Badge>
                        )}
                        {e.lastSeenDate && (
                          <Badge variant="outline" className="font-normal">
                            <CalendarDays className="h-3 w-3 me-1" />
                            {tr("last_seen", lang)}: {formatDate(e.lastSeenDate, lang)}
                          </Badge>
                        )}
                        <Badge variant="outline" className="font-normal">
                          {tr(statusKey as keyof typeof T, lang)}
                        </Badge>
                      </div>

                      {hasMatches && (
                        <div className="flex items-center gap-2 text-xs text-primary font-medium pt-1 border-t">
                          <Sparkles className="h-3.5 w-3.5" />
                          {tr("match_badge", lang)} ({e.matchSuggestions!.length})
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </button>
              );
            })}
          </div>
        </section>
      </main>
      <Footer />

      {/* POST DIALOG */}
      <Dialog open={postOpen} onOpenChange={setPostOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" dir={isRtl ? "rtl" : "ltr"}>
          <DialogHeader>
            <DialogTitle>
              {tab === "looking_for" ? tr("modal_post_lf_title", lang) : tr("modal_post_ih_title", lang)}
            </DialogTitle>
            <DialogDescription>
              {tab === "looking_for" ? tr("modal_post_desc_lf", lang) : tr("modal_post_desc_ih", lang)}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submitPost} className="space-y-4">
            <div>
              <Label htmlFor="subjectName">
                {tab === "looking_for" ? tr("field_name_lf", lang) : tr("field_name_ih", lang)} *
              </Label>
              <Input
                id="subjectName"
                required
                aria-required="true"
                aria-invalid={submitMsg?.kind === "err" || undefined}
                aria-describedby={submitMsg ? "reunif-submit-msg" : undefined}
                value={form.subjectName}
                onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
                data-testid="reunif-form-name"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>{tr("field_relation", lang)}</Label>
                <Select
                  value={form.relation}
                  onValueChange={(v) => setForm({ ...form, relation: v as Relation })}
                >
                  <SelectTrigger data-testid="reunif-form-relation" aria-label={isRtl ? "صلتك بالشخص" : "Your relation"}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {RELATIONS.map((r) => (
                      <SelectItem key={r} value={r}>{REL_LABELS[r][lang]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{tr("field_age", lang)}</Label>
                <Select
                  value={form.subjectAgeRange}
                  onValueChange={(v) => setForm({ ...form, subjectAgeRange: v as AgeRange })}
                >
                  <SelectTrigger data-testid="reunif-form-age" aria-label={isRtl ? "الفئة العمرية" : "Age range"}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {AGE_RANGES.map((a) => (
                      <SelectItem key={a} value={a}>{AGE_LABELS[a][lang]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{tr("field_gender", lang)}</Label>
                <Select
                  value={form.subjectGender}
                  onValueChange={(v) => setForm({ ...form, subjectGender: v as Gender })}
                >
                  <SelectTrigger data-testid="reunif-form-gender" aria-label={isRtl ? "الجنس" : "Gender"}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {GENDERS.map((g) => (
                      <SelectItem key={g} value={g}>{GENDER_LABELS[g][lang]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{tr("field_gov", lang)}</Label>
                <Select
                  value={form.lastKnownGov}
                  onValueChange={(v) => setForm({ ...form, lastKnownGov: v })}
                >
                  <SelectTrigger data-testid="reunif-form-gov" aria-label={isRtl ? "آخر محافظة معروفة" : "Last known governorate"}><SelectValue placeholder="—" /></SelectTrigger>
                  <SelectContent>
                    {GOVERNORATES.map((g) => (
                      <SelectItem key={g.slug} value={g.value}>{govLabel(g.value, isRtl)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="lastKnownArea">{tr("field_area", lang)}</Label>
                <Input
                  id="lastKnownArea"
                  value={form.lastKnownArea}
                  onChange={(e) => setForm({ ...form, lastKnownArea: e.target.value })}
                  data-testid="reunif-form-area"
                />
              </div>
              <div>
                <Label htmlFor="lastSeenDate">{tr("field_last_seen", lang)}</Label>
                <Input
                  id="lastSeenDate"
                  type="date"
                  value={form.lastSeenDate}
                  onChange={(e) => setForm({ ...form, lastSeenDate: e.target.value })}
                  data-testid="reunif-form-date"
                />
              </div>
              <div>
                <Label htmlFor="contactName">{tr("field_contact_name", lang)}</Label>
                <Input
                  id="contactName"
                  value={form.contactName}
                  onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  data-testid="reunif-form-contact-name"
                />
              </div>
              <div>
                <Label htmlFor="contactPhone">{tr("field_phone", lang)}</Label>
                <Input
                  id="contactPhone"
                  type="tel"
                  dir="ltr"
                  value={form.contactPhone}
                  onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                  data-testid="reunif-form-phone"
                />
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-4">
              <Switch
                id="phoneVisible"
                checked={form.contactPhoneVisible}
                onCheckedChange={(v) => setForm({ ...form, contactPhoneVisible: v })}
                data-testid="reunif-form-phone-visible"
              />
              <Label htmlFor="phoneVisible" className="text-sm leading-relaxed cursor-pointer">
                {tr("field_show_phone", lang)}
              </Label>
            </div>

            <div>
              <Label htmlFor="additionalInfo">{tr("field_info", lang)}</Label>
              <Textarea
                id="additionalInfo"
                rows={3}
                value={form.additionalInfo}
                onChange={(e) => setForm({ ...form, additionalInfo: e.target.value })}
                data-testid="reunif-form-info"
              />
            </div>

            {submitMsg && (
              <div
                id="reunif-submit-msg"
                className={`text-sm rounded-md p-3 ${
                  submitMsg.kind === "ok"
                    ? "bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900"
                    : "bg-destructive/10 text-destructive border border-destructive/20"
                }`}
                role={submitMsg.kind === "err" ? "alert" : "status"}
                aria-live={submitMsg.kind === "err" ? "assertive" : "polite"}
              >
                {submitMsg.text}
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setPostOpen(false)} data-testid="reunif-form-cancel">
                {tr("cancel", lang)}
              </Button>
              <Button type="submit" disabled={submitting || !form.subjectName.trim()} data-testid="reunif-form-submit">
                {submitting ? tr("submitting", lang) : tr("submit", lang)}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DETAIL DIALOG */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" dir={isRtl ? "rtl" : "ltr"}>
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold">
                    {initials(detail.subjectName) || "?"}
                  </div>
                  {detail.subjectName}
                </DialogTitle>
                <DialogDescription>
                  {detail.entryType === "looking_for" ? tr("tab_looking", lang) : tr("tab_iamhere", lang)} ·{" "}
                  {REL_LABELS[detail.relation][lang]}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <DetailRow label={tr("field_age", lang)} value={AGE_LABELS[detail.subjectAgeRange][lang]} />
                  <DetailRow label={tr("field_gender", lang)} value={GENDER_LABELS[detail.subjectGender][lang]} />
                  <DetailRow label={tr("field_gov", lang)} value={govLabel(detail.lastKnownGov, isRtl) || "—"} />
                  <DetailRow label={tr("field_area", lang)} value={detail.lastKnownArea || "—"} />
                  {detail.lastSeenDate && (
                    <DetailRow label={tr("last_seen", lang)} value={formatDate(detail.lastSeenDate, lang)} />
                  )}
                  <DetailRow label={tr("posted", lang)} value={formatDate(detail.createdAt, lang)} />
                </div>

                {detail.additionalInfo && (
                  <div className="rounded-md bg-muted/40 p-3">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
                      {tr("field_info", lang)}
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed">{detail.additionalInfo}</p>
                  </div>
                )}

                <div className="rounded-md border p-3">
                  {detail.contactPhoneVisible && detail.contactPhone ? (
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-primary" />
                      <a href={`tel:${detail.contactPhone}`} dir="ltr" className="font-medium underline">
                        {detail.contactPhone}
                      </a>
                      {detail.contactName && (
                        <span className="text-muted-foreground">· {detail.contactName}</span>
                      )}
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-xs">{tr("contact_hidden", lang)}</p>
                  )}
                </div>

                <div>
                  <h3 className="font-semibold text-sm mb-2 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    {tr("matches_title", lang)}
                  </h3>
                  {(detail.matchSuggestions ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground">{tr("no_matches", lang)}</p>
                  ) : (
                    <ul className="space-y-2">
                      {detail.matchSuggestions!.map((m) => (
                        <li key={m.id}>
                          <button
                            onClick={() => openDetail(m.id)}
                            className="w-full text-start rounded-md border p-3 hover:border-primary/60 transition-colors"
                          >
                            <div className="font-medium">{m.subjectName}</div>
                            <div className="text-xs text-muted-foreground">
                              {m.entryType === "looking_for" ? tr("tab_looking", lang) : tr("tab_iamhere", lang)} ·{" "}
                              {govLabel(m.lastKnownGov, isRtl) || "—"} · {AGE_LABELS[m.subjectAgeRange][lang]}
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="font-medium">{value}</div>
    </div>
  );
}
