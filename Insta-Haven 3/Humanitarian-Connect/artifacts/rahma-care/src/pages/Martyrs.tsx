import { useCallback, useEffect, useMemo, useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { GOVERNORATES } from "@/components/ListingCard";
import {
  Loader2,
  Search,
  Heart,
  ShieldCheck,
  Send,
  MapPin,
  Calendar,
  Globe2,
  Download,
  CheckCircle2,
  MessageSquareQuote,
  Sparkles,
  Flower2,
} from "lucide-react";
import { DataState } from "@/components/ui/data-state";
import { PageMeta, ogImageUrl } from "@/components/seo/PageMeta";
import { ShareButtons } from "@/components/share/ShareButtons";
import VoiceMemorial from "@/components/VoiceMemorial";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const CAUSES = ["airstrike", "shelling", "sniper", "medical_collapse", "other"] as const;
const GENDERS = ["male", "female", "unknown"] as const;
const RELATIONS = ["parent", "child", "sibling", "spouse", "relative", "friend", "neighbor", "other"] as const;

type MartyrPublic = {
  id: string;
  fullName: string;
  ageAtMartyrdom: number | null;
  gender: string;
  governorate: string;
  area: string;
  dateOfMartyrdom: string | null;
  causeBrief: string;
  memorialNoteAr: string;
  memorialNoteEn: string;
  verifiedAt: string | null;
  createdAt: string;
};

type ListResponse = { total: number; page: number; pageSize: number; entries: MartyrPublic[] };

type GlobalPledgeAggregate = {
  totalPledges: number;
  distinctCountries: number;
  distinctNamesCarried: number;
  topCarried: { id: string; fullName: string; pledgeCount: number }[];
};

type PledgeRecord = {
  carrierFirstName: string;
  city: string;
  countryCode: string;
  message: string;
  createdAt: string;
};

type MartyrPledgeView = {
  martyrId: string;
  totalPledges: number;
  distinctCountries: number;
  recent: PledgeRecord[];
};

const COUNTRIES: { code: string; ar: string; en: string }[] = [
  { code: "PS", ar: "فلسطين", en: "Palestine" },
  { code: "JO", ar: "الأردن", en: "Jordan" },
  { code: "EG", ar: "مصر", en: "Egypt" },
  { code: "LB", ar: "لبنان", en: "Lebanon" },
  { code: "SY", ar: "سوريا", en: "Syria" },
  { code: "IQ", ar: "العراق", en: "Iraq" },
  { code: "SA", ar: "السعودية", en: "Saudi Arabia" },
  { code: "AE", ar: "الإمارات", en: "United Arab Emirates" },
  { code: "QA", ar: "قطر", en: "Qatar" },
  { code: "KW", ar: "الكويت", en: "Kuwait" },
  { code: "OM", ar: "عُمان", en: "Oman" },
  { code: "BH", ar: "البحرين", en: "Bahrain" },
  { code: "YE", ar: "اليمن", en: "Yemen" },
  { code: "TR", ar: "تركيا", en: "Türkiye" },
  { code: "MA", ar: "المغرب", en: "Morocco" },
  { code: "DZ", ar: "الجزائر", en: "Algeria" },
  { code: "TN", ar: "تونس", en: "Tunisia" },
  { code: "LY", ar: "ليبيا", en: "Libya" },
  { code: "SD", ar: "السودان", en: "Sudan" },
  { code: "MY", ar: "ماليزيا", en: "Malaysia" },
  { code: "ID", ar: "إندونيسيا", en: "Indonesia" },
  { code: "PK", ar: "باكستان", en: "Pakistan" },
  { code: "BD", ar: "بنغلاديش", en: "Bangladesh" },
  { code: "IN", ar: "الهند", en: "India" },
  { code: "ZA", ar: "جنوب أفريقيا", en: "South Africa" },
  { code: "GB", ar: "المملكة المتحدة", en: "United Kingdom" },
  { code: "IE", ar: "أيرلندا", en: "Ireland" },
  { code: "FR", ar: "فرنسا", en: "France" },
  { code: "DE", ar: "ألمانيا", en: "Germany" },
  { code: "NL", ar: "هولندا", en: "Netherlands" },
  { code: "BE", ar: "بلجيكا", en: "Belgium" },
  { code: "ES", ar: "إسبانيا", en: "Spain" },
  { code: "IT", ar: "إيطاليا", en: "Italy" },
  { code: "PT", ar: "البرتغال", en: "Portugal" },
  { code: "NO", ar: "النرويج", en: "Norway" },
  { code: "SE", ar: "السويد", en: "Sweden" },
  { code: "DK", ar: "الدنمارك", en: "Denmark" },
  { code: "FI", ar: "فنلندا", en: "Finland" },
  { code: "CH", ar: "سويسرا", en: "Switzerland" },
  { code: "AT", ar: "النمسا", en: "Austria" },
  { code: "PL", ar: "بولندا", en: "Poland" },
  { code: "GR", ar: "اليونان", en: "Greece" },
  { code: "RU", ar: "روسيا", en: "Russia" },
  { code: "UA", ar: "أوكرانيا", en: "Ukraine" },
  { code: "US", ar: "الولايات المتحدة", en: "United States" },
  { code: "CA", ar: "كندا", en: "Canada" },
  { code: "MX", ar: "المكسيك", en: "Mexico" },
  { code: "BR", ar: "البرازيل", en: "Brazil" },
  { code: "AR", ar: "الأرجنتين", en: "Argentina" },
  { code: "CL", ar: "تشيلي", en: "Chile" },
  { code: "CO", ar: "كولومبيا", en: "Colombia" },
  { code: "AU", ar: "أستراليا", en: "Australia" },
  { code: "NZ", ar: "نيوزيلندا", en: "New Zealand" },
  { code: "JP", ar: "اليابان", en: "Japan" },
  { code: "KR", ar: "كوريا الجنوبية", en: "South Korea" },
  { code: "CN", ar: "الصين", en: "China" },
  { code: "TH", ar: "تايلاند", en: "Thailand" },
  { code: "PH", ar: "الفلبين", en: "Philippines" },
  { code: "VN", ar: "فيتنام", en: "Vietnam" },
  { code: "SG", ar: "سنغافورة", en: "Singapore" },
  { code: "IR", ar: "إيران", en: "Iran" },
  { code: "AF", ar: "أفغانستان", en: "Afghanistan" },
  { code: "ZZ", ar: "بلد آخر", en: "Other / unspecified" },
];

function countryLabel(code: string, isRtl: boolean): string {
  if (!code) return "";
  const m = COUNTRIES.find((c) => c.code === code);
  if (!m) return code;
  return isRtl ? m.ar : m.en;
}

function detectDefaultCountry(): string {
  if (typeof navigator === "undefined") return "";
  const langs = [navigator.language, ...(navigator.languages ?? [])].filter(Boolean);
  for (const l of langs) {
    const parts = l.split(/[-_]/);
    const region = parts[1]?.toUpperCase();
    if (region && COUNTRIES.find((c) => c.code === region)) return region;
  }
  return "";
}

const CAUSE_AR: Record<string, string> = {
  airstrike: "غارة جوية",
  shelling: "قصف",
  sniper: "قنّاص",
  medical_collapse: "انهيار طبي",
  other: "أخرى",
};
const CAUSE_EN: Record<string, string> = {
  airstrike: "Airstrike",
  shelling: "Shelling",
  sniper: "Sniper",
  medical_collapse: "Medical collapse",
  other: "Other",
};
const RELATION_AR: Record<string, string> = {
  parent: "والد/والدة",
  child: "ابن/ابنة",
  sibling: "أخ/أخت",
  spouse: "زوج/زوجة",
  relative: "قريب",
  friend: "صديق",
  neighbor: "جار",
  other: "أخرى",
};
const RELATION_EN: Record<string, string> = {
  parent: "Parent",
  child: "Child",
  sibling: "Sibling",
  spouse: "Spouse",
  relative: "Relative",
  friend: "Friend",
  neighbor: "Neighbor",
  other: "Other",
};
const GENDER_AR: Record<string, string> = { male: "ذكر", female: "أنثى", unknown: "غير محدد" };
const GENDER_EN: Record<string, string> = { male: "Male", female: "Female", unknown: "Unspecified" };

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

function formatDate(iso: string | null, isRtl: boolean): string {
  if (!iso) return isRtl ? "تاريخ غير معروف" : "Date unknown";
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(isRtl ? "ar" : "en", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

const initialForm = {
  fullName: "",
  ageAtMartyrdom: "",
  gender: "unknown" as (typeof GENDERS)[number],
  governorate: GOVERNORATES[0]?.value ?? "",
  area: "",
  dateOfMartyrdom: "",
  causeBrief: "" as "" | (typeof CAUSES)[number],
  submittedByName: "",
  submittedByContact: "",
  relationToSubmitter: "" as "" | (typeof RELATIONS)[number],
  memorialNoteAr: "",
  memorialNoteEn: "",
};

export default function Martyrs() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const [gov, setGov] = useState("all");
  const [page, setPage] = useState(1);
  const [openSubmit, setOpenSubmit] = useState(false);
  const [openDetail, setOpenDetail] = useState<MartyrPublic | null>(null);
  const [openConfirmation, setOpenConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(initialForm);

  // ── Carry a Name ──────────────────────────────────────────────
  const [globalAgg, setGlobalAgg] = useState<GlobalPledgeAggregate | null>(null);
  const [pledgeView, setPledgeView] = useState<MartyrPledgeView | null>(null);
  const [pledgeViewLoading, setPledgeViewLoading] = useState(false);
  const [pledgeForm, setPledgeForm] = useState<{
    carrierFirstName: string;
    city: string;
    countryCode: string;
    message: string;
  }>({ carrierFirstName: "", city: "", countryCode: "", message: "" });
  const [pledging, setPledging] = useState(false);
  const [showPledgeForm, setShowPledgeForm] = useState(false);
  const [justPledgedFor, setJustPledgedFor] = useState<MartyrPublic | null>(null);
  const [carriedNamesMemory, setCarriedNamesMemory] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const raw = window.localStorage.getItem("rahma_carried_names");
      return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      return new Set();
    }
  });

  function rememberCarried(martyrId: string) {
    setCarriedNamesMemory((prev) => {
      const next = new Set(prev);
      next.add(martyrId);
      try {
        window.localStorage.setItem("rahma_carried_names", JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
  }

  // Fetch the global pledge aggregate on mount and after each new pledge.
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/martyrs/aggregate/pledges`)
      .then((r) => (r.ok ? (r.json() as Promise<GlobalPledgeAggregate>) : null))
      .then((j) => {
        if (!cancelled && j) setGlobalAgg(j);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [justPledgedFor]);

  // Fetch per-martyr pledges whenever the detail modal opens.
  useEffect(() => {
    if (!openDetail) {
      setPledgeView(null);
      setShowPledgeForm(false);
      return;
    }
    let cancelled = false;
    setPledgeViewLoading(true);
    fetch(`${API_BASE}/martyrs/${openDetail.id}/pledges?limit=20`)
      .then((r) => (r.ok ? (r.json() as Promise<MartyrPledgeView>) : null))
      .then((j) => {
        if (!cancelled && j) setPledgeView(j);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPledgeViewLoading(false);
      });
    // Pre-fill country from browser locale
    setPledgeForm((f) => (f.countryCode ? f : { ...f, countryCode: detectDefaultCountry() }));
    return () => {
      cancelled = true;
    };
  }, [openDetail]);

  async function submitPledge() {
    if (!openDetail) return;
    setPledging(true);
    try {
      const r = await fetch(`${API_BASE}/martyrs/${openDetail.id}/pledge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carrierFirstName: pledgeForm.carrierFirstName.trim().slice(0, 60),
          city: pledgeForm.city.trim().slice(0, 80),
          countryCode: pledgeForm.countryCode === "ZZ" ? "" : pledgeForm.countryCode,
          message: pledgeForm.message.trim().slice(0, 240),
        }),
      });
      if (r.status === 409) {
        toast({
          title: isRtl ? "لقد حملت هذا الاسم من قبل" : "You already carry this name",
          description: isRtl
            ? "كل اسم يُحمل مرة واحدة من كل قلب — وهذا بَرَكة."
            : "Each name is carried once from each heart — and that is a blessing.",
        });
        rememberCarried(openDetail.id);
        return;
      }
      if (!r.ok) throw new Error("pledge_failed");
      const body = (await r.json()) as { totalPledges: number };
      rememberCarried(openDetail.id);
      setPledgeView((cur) =>
        cur
          ? {
              ...cur,
              totalPledges: body.totalPledges,
              recent: [
                {
                  carrierFirstName: pledgeForm.carrierFirstName.trim(),
                  city: pledgeForm.city.trim(),
                  countryCode: pledgeForm.countryCode === "ZZ" ? "" : pledgeForm.countryCode,
                  message: pledgeForm.message.trim(),
                  createdAt: new Date().toISOString(),
                },
                ...cur.recent,
              ].slice(0, 20),
            }
          : cur,
      );
      setShowPledgeForm(false);
      setJustPledgedFor(openDetail);
    } catch {
      toast({
        title: isRtl ? "تعذّر تسجيل العهد" : "Could not record your pledge",
        description: isRtl ? "الرجاء المحاولة مرة أخرى." : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setPledging(false);
    }
  }

  const loadRegistry = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (gov !== "all") params.set("gov", gov);
    params.set("page", String(page));
    params.set("pageSize", "60");
    fetch(`${API_BASE}/martyrs?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error("registry");
        return r.json() as Promise<ListResponse>;
      })
      .then((j) => {
        if (!cancelled) setData(j);
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
          toast({
            title: isRtl ? "تعذّر تحميل السجل" : "Could not load registry",
            variant: "destructive",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [q, gov, page, isRtl, toast]);

  useEffect(() => loadRegistry(), [loadRegistry]);

  const totalDisplay = useMemo(() => {
    if (!data) return "—";
    return data.total.toLocaleString(isRtl ? "ar-EG" : "en");
  }, [data, isRtl]);

  async function submit() {
    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      toast({
        title: isRtl ? "الاسم مطلوب" : "Name required",
        description: isRtl ? "يرجى كتابة الاسم الكامل للشهيد." : "Please enter the martyr's full name.",
        variant: "destructive",
      });
      return;
    }
    if (!form.governorate) {
      toast({
        title: isRtl ? "المحافظة مطلوبة" : "Governorate required",
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        fullName: form.fullName.trim(),
        gender: form.gender,
        governorate: form.governorate,
        area: form.area.trim(),
        causeBrief: form.causeBrief,
        submittedByName: form.submittedByName.trim(),
        submittedByContact: form.submittedByContact.trim(),
        relationToSubmitter: form.relationToSubmitter,
        memorialNoteAr: form.memorialNoteAr.trim(),
        memorialNoteEn: form.memorialNoteEn.trim(),
      };
      if (form.ageAtMartyrdom.trim() !== "") {
        const n = Number(form.ageAtMartyrdom);
        if (!Number.isNaN(n)) body.ageAtMartyrdom = n;
      }
      if (form.dateOfMartyrdom) body.dateOfMartyrdom = form.dateOfMartyrdom;

      const r = await fetch(`${API_BASE}/martyrs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err?.error ?? "submit_failed");
      }
      setOpenSubmit(false);
      setForm(initialForm);
      setOpenConfirmation(true);
      toast({
        title: isRtl ? "تم استلام المُدخَل للمراجعة" : "Submission received for review",
      });
    } catch {
      toast({
        title: isRtl ? "تعذّر الإرسال" : "Submission failed",
        description: isRtl
          ? "يرجى المحاولة مرة أخرى بعد قليل."
          : "Please try again in a moment.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const pageTitle = isRtl
    ? "في ذِكراهُم — سِجِلّ شُهَداء غَزّة"
    : "In Their Memory — Gaza's Martyrs Registry";
  const pageDesc = isRtl
    ? "أَسماء شُهَداء غَزّة المُوَثَّقة. خَلفَ كُلّ اِسم وَجه، وَحِكاية، وَحَياة. نَحفَظُها هُنا بِرِفق."
    : "The verified names of Gaza's martyrs. Behind each name is a face, a story, a life. We keep them here with care.";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <PageMeta
        title={pageTitle}
        description={pageDesc}
        image={ogImageUrl({
          title: pageTitle,
          subtitle: pageDesc,
          kind: "martyr",
          bg: "/about/protocol.webp",
        })}
        type="website"
      />
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Reverent hero */}
        <section className="hero-grain relative isolate bg-slate-950 text-slate-100 border-b border-slate-800">
          <div className="container mx-auto px-4 py-16 md:py-24 max-w-5xl text-center">
            <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.32em] text-slate-400 mb-6">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              {isRtl ? "سجلّ موثّق · مراجعة بشرية" : "Verified registry · Human-reviewed"}
            </div>
            <h1
              className="hero-clip-reveal text-display-1 text-balance text-slate-50"
              data-testid="martyrs-hero-title"
            >
              {isRtl ? "في ذكراهم" : "In Their Memory"}
            </h1>
            <p className="mt-4 text-base md:text-lg text-slate-300/90 max-w-2xl mx-auto leading-relaxed">
              {isRtl
                ? "أسماء شهداء غزّة الموثّقة. خلف كلّ اسم وجه، وحكاية، وحياة. نحفظها هنا برفق."
                : "The verified names of Gaza's martyrs. Behind each name is a face, a story, a life. We keep them here with care."}
            </p>
            <div className="mt-12 inline-flex flex-col items-center">
              <div
                className="font-display text-6xl md:text-7xl font-light tabular-nums text-slate-50"
                data-testid="martyrs-total-counter"
              >
                {loading && !data ? "…" : totalDisplay}
              </div>
              <div className="mt-3 text-xs uppercase tracking-[0.28em] text-slate-400">
                {isRtl ? "اسم موثّق على هذا الجدار" : "Verified names on this wall"}
              </div>
              <div className="mt-6">
                <a
                  href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/recital`}
                  className="inline-flex items-center gap-2 rounded-full border border-amber-200/30 bg-amber-200/5 px-5 py-2 text-xs uppercase tracking-[0.28em] text-amber-200 hover:bg-amber-200/10 transition-colors"
                  data-testid="link-recital-from-martyrs"
                >
                  <span aria-hidden>·</span>
                  {isRtl ? "ابدأ تلاوة الأسماء" : "Begin the Reading of the Names"}
                  <span aria-hidden>·</span>
                </a>
              </div>
              <div className="mt-8 flex justify-center">
                <ShareButtons
                  title={pageTitle}
                  text={pageDesc}
                  testIdPrefix="martyrs-share"
                  variant="compact"
                  tone="onDark"
                />
              </div>
            </div>

            {/* Global "Carry a Name" counter — only shown after first pledge exists. */}
            {globalAgg && globalAgg.totalPledges > 0 && (
              <div
                className="mt-12 mx-auto max-w-2xl rounded-2xl border border-slate-700/60 bg-slate-900/50 backdrop-blur-sm px-6 py-5"
                data-testid="martyrs-global-pledges"
              >
                <div className="flex items-center justify-center gap-2 text-[10px] uppercase tracking-[0.28em] text-slate-400 mb-3">
                  <Globe2 className="h-3.5 w-3.5" aria-hidden />
                  {isRtl ? "حول العالم" : "Around the world"}
                </div>
                <p className="text-base md:text-lg text-slate-200/95 leading-relaxed text-center">
                  {isRtl ? (
                    <>
                      <strong className="text-slate-50 tabular-nums">
                        {globalAgg.totalPledges.toLocaleString("ar-EG")}
                      </strong>{" "}
                      إنسانًا في{" "}
                      <strong className="text-slate-50 tabular-nums">
                        {globalAgg.distinctCountries.toLocaleString("ar-EG")}
                      </strong>{" "}
                      دولة يحملون{" "}
                      <strong className="text-slate-50 tabular-nums">
                        {globalAgg.distinctNamesCarried.toLocaleString("ar-EG")}
                      </strong>{" "}
                      من هذه الأسماء في قلوبهم.
                    </>
                  ) : (
                    <>
                      <strong className="text-slate-50 tabular-nums">
                        {globalAgg.totalPledges.toLocaleString("en")}
                      </strong>{" "}
                      people across{" "}
                      <strong className="text-slate-50 tabular-nums">
                        {globalAgg.distinctCountries.toLocaleString("en")}
                      </strong>{" "}
                      countries are carrying{" "}
                      <strong className="text-slate-50 tabular-nums">
                        {globalAgg.distinctNamesCarried.toLocaleString("en")}
                      </strong>{" "}
                      of these names in their hearts.
                    </>
                  )}
                </p>
                <div className="mt-4 flex justify-center">
                  <a
                    href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/carriers`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200 underline-offset-4 hover:underline transition-colors"
                    data-testid="link-solidarity-wall"
                  >
                    {isRtl ? "افتح جدار التضامن العالمي" : "Open the Global Wall of Solidarity"}
                    <Globe2 className="h-3.5 w-3.5" aria-hidden />
                  </a>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Filters + CTA */}
        <section className="border-b bg-card/40">
          <div className="container mx-auto px-4 py-6 max-w-5xl">
            <div className="grid grid-cols-1 md:grid-cols-[1fr_220px_auto] gap-3 items-center">
              <div className="relative">
                <Search className="absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-muted-foreground" aria-hidden />
                <Input
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  placeholder={isRtl ? "ابحث باسم الشهيد أو منطقته…" : "Search by name or area…"}
                  className="ps-9"
                  aria-label={isRtl ? "بحث" : "Search"}
                  data-testid="martyrs-search-input"
                />
              </div>
              <Select
                value={gov}
                onValueChange={(v) => {
                  setGov(v);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label={isRtl ? "المحافظة" : "Governorate"} data-testid="martyrs-gov-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{isRtl ? "كل المحافظات" : "All governorates"}</SelectItem>
                  {GOVERNORATES.map((g) => (
                    <SelectItem key={g.slug} value={g.value}>
                      {govLabel(g.value, isRtl)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Dialog open={openSubmit} onOpenChange={setOpenSubmit}>
                <DialogTrigger asChild>
                  <Button size="lg" className="gap-2" data-testid="martyrs-submit-cta">
                    <Heart className="h-4 w-4" aria-hidden />
                    {isRtl ? "أضف اسم شهيد" : "Submit a name"}
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="font-display text-2xl font-light">
                      {isRtl ? "إضافة اسم شهيد" : "Submit a martyr's name"}
                    </DialogTitle>
                    <DialogDescription>
                      {isRtl
                        ? "نتعامل مع كلّ مُدخَل بِرفقٍ واحترام. سيُراجع فريق التوثيق المعلومات قبل النشر — قد يستغرق ذلك حتى 48 ساعة."
                        : "Every submission is treated with care and respect. Our verification team will review before publishing — this may take up to 48 hours."}
                    </DialogDescription>
                  </DialogHeader>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="space-y-1.5 md:col-span-2">
                      <Label htmlFor="m-fullname">
                        {isRtl ? "الاسم الكامل للشهيد" : "Martyr's full name"}{" "}
                        <span aria-hidden="true">*</span>
                        <span className="sr-only">({isRtl ? "مطلوب" : "required"})</span>
                      </Label>
                      <Input
                        id="m-fullname"
                        required
                        aria-required="true"
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        data-testid="martyrs-form-fullname"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="m-age">{isRtl ? "العمر عند الاستشهاد" : "Age at martyrdom"}</Label>
                      <Input
                        id="m-age"
                        inputMode="numeric"
                        value={form.ageAtMartyrdom}
                        onChange={(e) => setForm({ ...form, ageAtMartyrdom: e.target.value })}
                        data-testid="martyrs-form-age"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="m-gender">{isRtl ? "النوع" : "Gender"}</Label>
                      <Select
                        value={form.gender}
                        onValueChange={(v) => setForm({ ...form, gender: v as (typeof GENDERS)[number] })}
                      >
                        <SelectTrigger id="m-gender"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {GENDERS.map((g) => (
                            <SelectItem key={g} value={g}>{(isRtl ? GENDER_AR : GENDER_EN)[g]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="m-gov">
                        {isRtl ? "المحافظة" : "Governorate"} <span aria-hidden="true">*</span>
                        <span className="sr-only">({isRtl ? "مطلوب" : "required"})</span>
                      </Label>
                      <Select value={form.governorate} onValueChange={(v) => setForm({ ...form, governorate: v })}>
                        <SelectTrigger id="m-gov" aria-required="true"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {GOVERNORATES.map((g) => (
                            <SelectItem key={g.slug} value={g.value}>{govLabel(g.value, isRtl)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="m-area">{isRtl ? "الحي / المنطقة" : "Area / neighborhood"}</Label>
                      <Input
                        id="m-area"
                        value={form.area}
                        onChange={(e) => setForm({ ...form, area: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="m-date">{isRtl ? "تاريخ الاستشهاد" : "Date of martyrdom"}</Label>
                      <Input
                        id="m-date"
                        type="date"
                        value={form.dateOfMartyrdom}
                        onChange={(e) => setForm({ ...form, dateOfMartyrdom: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="m-cause">{isRtl ? "سبب الاستشهاد (موجز)" : "Cause (brief)"}</Label>
                      <Select
                        value={form.causeBrief || "none"}
                        onValueChange={(v) => setForm({ ...form, causeBrief: v === "none" ? "" : (v as (typeof CAUSES)[number]) })}
                      >
                        <SelectTrigger id="m-cause"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{isRtl ? "بدون تحديد" : "Not specified"}</SelectItem>
                          {CAUSES.map((c) => (
                            <SelectItem key={c} value={c}>{(isRtl ? CAUSE_AR : CAUSE_EN)[c]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="md:col-span-2 mt-2 pt-3 border-t">
                      <p className="text-xs text-muted-foreground mb-3">
                        {isRtl
                          ? "معلومات المُرسِل — نستخدمها فقط للتحقق ولن تظهر علنًا."
                          : "Submitter details — used only for verification, never shown publicly."}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="m-sub-name">{isRtl ? "اسمك" : "Your name"}</Label>
                      <Input
                        id="m-sub-name"
                        value={form.submittedByName}
                        onChange={(e) => setForm({ ...form, submittedByName: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="m-sub-rel">{isRtl ? "صلتك بالشهيد" : "Relation to martyr"}</Label>
                      <Select
                        value={form.relationToSubmitter || "none"}
                        onValueChange={(v) => setForm({ ...form, relationToSubmitter: v === "none" ? "" : (v as (typeof RELATIONS)[number]) })}
                      >
                        <SelectTrigger id="m-sub-rel"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{isRtl ? "بدون تحديد" : "Not specified"}</SelectItem>
                          {RELATIONS.map((r) => (
                            <SelectItem key={r} value={r}>{(isRtl ? RELATION_AR : RELATION_EN)[r]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 md:col-span-2">
                      <Label htmlFor="m-sub-contact">{isRtl ? "هاتف للتواصل (سرّي)" : "Contact phone (private)"}</Label>
                      <Input
                        id="m-sub-contact"
                        value={form.submittedByContact}
                        onChange={(e) => setForm({ ...form, submittedByContact: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5 md:col-span-2">
                      <Label htmlFor="m-note-ar">{isRtl ? "كلمة في ذكراه (اختياري)" : "A word in their memory (Arabic, optional)"}</Label>
                      <Textarea
                        id="m-note-ar"
                        rows={3}
                        value={form.memorialNoteAr}
                        onChange={(e) => setForm({ ...form, memorialNoteAr: e.target.value })}
                        dir="rtl"
                      />
                    </div>
                    <div className="space-y-1.5 md:col-span-2">
                      <Label htmlFor="m-note-en">{isRtl ? "كلمة بالإنجليزية (اختياري)" : "A word (English, optional)"}</Label>
                      <Textarea
                        id="m-note-en"
                        rows={3}
                        value={form.memorialNoteEn}
                        onChange={(e) => setForm({ ...form, memorialNoteEn: e.target.value })}
                        dir="ltr"
                      />
                    </div>
                  </div>

                  <DialogFooter>
                    <Button variant="outline" onClick={() => setOpenSubmit(false)} disabled={submitting}>
                      {isRtl ? "إلغاء" : "Cancel"}
                    </Button>
                    <Button onClick={() => void submit()} disabled={submitting} data-testid="martyrs-form-submit">
                      {submitting ? <Loader2 className="h-4 w-4 me-2 animate-spin" aria-hidden /> : <Send className="h-4 w-4 me-2" aria-hidden />}
                      {isRtl ? "إرسال للمراجعة" : "Submit for review"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </section>

        {/* Memorial wall */}
        <section className="container mx-auto px-4 py-10 max-w-5xl">
          <DataState
            isLoading={loading && !data}
            isError={error && !data}
            isEmpty={!!data && data.entries.length === 0}
            onRetry={() => loadRegistry()}
            icon={Flower2}
            skeletonRows={6}
            emptyTitle={
              isRtl
                ? "لا توجد سجلّات للعرض بعد"
                : "No records to display yet"
            }
            emptyDescription={
              isRtl
                ? "لا توجد أسماء موثّقة ضمن هذه التصفية بعد. إن كنت تعرف اسمًا يستحق التوثيق، يمكنك إرساله الآن وسيراجعه فريقنا برفق."
                : "No verified names match this filter yet. If you know a name that deserves to be remembered, you can submit it — our team will review it with care."
            }
          >
            {data && (
            <>
              <div className="mb-6 flex items-baseline justify-between text-sm text-muted-foreground">
                <span>
                  {isRtl
                    ? `يُعرض ${data.entries.length} من أصل ${data.total.toLocaleString("ar-EG")} اسم`
                    : `Showing ${data.entries.length} of ${data.total.toLocaleString("en")} names`}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.entries.map((m) => {
                  const note = isRtl ? m.memorialNoteAr : m.memorialNoteEn;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setOpenDetail(m)}
                      className="text-start"
                      data-testid={`martyr-card-${m.id}`}
                    >
                      <Card className="h-full transition-colors hover:border-primary/40">
                        <CardContent className="p-5 space-y-3">
                          <div className="font-display text-xl md:text-2xl font-normal leading-snug text-foreground">
                            {m.fullName}
                          </div>
                          <div className="flex flex-wrap gap-2 text-[11px]">
                            {typeof m.ageAtMartyrdom === "number" && (
                              <Badge variant="outline" className="font-normal">
                                {isRtl ? `${m.ageAtMartyrdom} سنة` : `Age ${m.ageAtMartyrdom}`}
                              </Badge>
                            )}
                            <Badge variant="outline" className="font-normal">
                              <MapPin className="inline h-3 w-3 me-1" aria-hidden />
                              {govLabel(m.governorate, isRtl)}
                              {m.area ? ` · ${m.area}` : ""}
                            </Badge>
                            <Badge variant="outline" className="font-normal">
                              <Calendar className="inline h-3 w-3 me-1" aria-hidden />
                              {formatDate(m.dateOfMartyrdom, isRtl)}
                            </Badge>
                          </div>
                          {note && (
                            <p className="text-xs text-muted-foreground line-clamp-2 italic">
                              "{note}"
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    </button>
                  );
                })}
              </div>

              {data.total > data.pageSize && (
                <div className="flex justify-center gap-3 mt-10">
                  <Button
                    variant="outline"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1 || loading}
                    data-testid="martyrs-page-prev"
                  >
                    {isRtl ? "السابق" : "Previous"}
                  </Button>
                  <span className="self-center text-sm text-muted-foreground">
                    {isRtl ? `صفحة ${page}` : `Page ${page}`}
                  </span>
                  <Button
                    variant="outline"
                    onClick={() => setPage((p) => p + 1)}
                    disabled={loading || page * data.pageSize >= data.total}
                    data-testid="martyrs-page-next"
                  >
                    {isRtl ? "التالي" : "Next"}
                  </Button>
                </div>
              )}
            </>
            )}
          </DataState>

          <p className="text-xs text-muted-foreground text-center mt-16 max-w-xl mx-auto leading-relaxed">
            {isRtl
              ? "كلّ مُدخَل يُراجَع يدويًا من قِبَل بشر قبل نشره. هذه الصفحة بُنيت من أجل الكرامة، لا من أجل الأرقام."
              : "All entries are verified by humans before publishing. This page is built for dignity, not metrics."}
          </p>
        </section>
      </main>

      {/* Detail modal */}
      <Dialog open={!!openDetail} onOpenChange={(v) => !v && setOpenDetail(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          {openDetail && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-2xl font-light text-start">
                  {openDetail.fullName}
                </DialogTitle>
                <DialogDescription className="text-start">
                  {isRtl ? "اسم موثّق على جدار الذكرى" : "A verified name on the memorial wall"}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  {typeof openDetail.ageAtMartyrdom === "number" && (
                    <Badge variant="outline">{isRtl ? `${openDetail.ageAtMartyrdom} سنة` : `Age ${openDetail.ageAtMartyrdom}`}</Badge>
                  )}
                  <Badge variant="outline">
                    <MapPin className="inline h-3 w-3 me-1" aria-hidden />
                    {govLabel(openDetail.governorate, isRtl)}
                    {openDetail.area ? ` · ${openDetail.area}` : ""}
                  </Badge>
                  <Badge variant="outline">
                    <Calendar className="inline h-3 w-3 me-1" aria-hidden />
                    {formatDate(openDetail.dateOfMartyrdom, isRtl)}
                  </Badge>
                  {openDetail.causeBrief && (
                    <Badge variant="secondary">
                      {(isRtl ? CAUSE_AR : CAUSE_EN)[openDetail.causeBrief] ?? openDetail.causeBrief}
                    </Badge>
                  )}
                </div>
                {(isRtl ? openDetail.memorialNoteAr : openDetail.memorialNoteEn) && (
                  <blockquote className="border-s-2 border-primary/40 ps-4 py-2 italic text-foreground/80">
                    {isRtl ? openDetail.memorialNoteAr : openDetail.memorialNoteEn}
                  </blockquote>
                )}
                <div className="text-xs text-muted-foreground pt-2 border-t">
                  {isRtl ? "تمّ التحقّق في " : "Verified on "}
                  {formatDate(openDetail.verifiedAt, isRtl)}
                </div>

                {/* ── Voice Memorial ───────────────────────────────── */}
                <VoiceMemorial
                  martyrId={openDetail.id}
                  canUpload={
                    typeof window !== "undefined" &&
                    !!localStorage.getItem("rahma_token")
                  }
                />

                {/* ── Carry a Name ─────────────────────────────────── */}
                <div className="mt-2 pt-4 border-t border-dashed">
                  <div className="flex items-start gap-2.5 mb-3">
                    <Heart
                      className="h-4 w-4 text-primary mt-0.5 shrink-0"
                      aria-hidden
                      fill="currentColor"
                    />
                    <div className="text-xs text-muted-foreground leading-relaxed">
                      {isRtl
                        ? "كلّ اسم يستحقّ أن يُذكَر. تستطيع أن تتعهّد بحمل هذا الاسم في قلبك — دون تسجيل دخول، دون بريد، فقط عهد منك."
                        : "Every name deserves to be remembered. You can pledge to carry this name in your heart — no sign-in, no email, just your word."}
                    </div>
                  </div>

                  {pledgeViewLoading && !pledgeView && (
                    <div className="text-xs text-muted-foreground py-2">
                      <Loader2 className="inline h-3 w-3 animate-spin me-1.5" aria-hidden />
                      {isRtl ? "تحميل…" : "Loading…"}
                    </div>
                  )}

                  {pledgeView && (
                    <>
                      <div className="rounded-lg bg-primary/[0.05] border border-primary/15 p-3.5 mb-3">
                        {pledgeView.totalPledges === 0 ? (
                          <p className="text-sm text-foreground/85 leading-relaxed">
                            {isRtl
                              ? "لم يحمل أحدٌ هذا الاسم بعد. كن أوّل قلب."
                              : "No one carries this name yet. Be the first heart."}
                          </p>
                        ) : (
                          <p className="text-sm text-foreground/90 leading-relaxed tabular-nums">
                            {isRtl ? (
                              <>
                                <strong>{pledgeView.totalPledges.toLocaleString("ar-EG")}</strong>{" "}
                                {pledgeView.totalPledges === 1 ? "إنسانٌ يحمل" : "إنسانًا يحملون"} هذا
                                الاسم
                                {pledgeView.distinctCountries > 0 && (
                                  <>
                                    {" "}من{" "}
                                    <strong>
                                      {pledgeView.distinctCountries.toLocaleString("ar-EG")}
                                    </strong>{" "}
                                    {pledgeView.distinctCountries === 1 ? "دولة" : "دول"}
                                  </>
                                )}
                                .
                              </>
                            ) : (
                              <>
                                <strong>{pledgeView.totalPledges.toLocaleString("en")}</strong>{" "}
                                {pledgeView.totalPledges === 1 ? "person carries" : "people carry"}{" "}
                                this name
                                {pledgeView.distinctCountries > 0 && (
                                  <>
                                    {" "}from{" "}
                                    <strong>
                                      {pledgeView.distinctCountries.toLocaleString("en")}
                                    </strong>{" "}
                                    {pledgeView.distinctCountries === 1 ? "country" : "countries"}
                                  </>
                                )}
                                .
                              </>
                            )}
                          </p>
                        )}
                      </div>

                      {/* Recent carriers wall */}
                      {pledgeView.recent.length > 0 && (
                        <div className="mb-3 max-h-44 overflow-y-auto pe-1 space-y-1.5">
                          {pledgeView.recent.slice(0, 8).map((p, i) => {
                            const where = [
                              p.city,
                              countryLabel(p.countryCode, isRtl),
                            ]
                              .filter(Boolean)
                              .join(isRtl ? "، " : ", ");
                            const who = p.carrierFirstName.trim()
                              ? p.carrierFirstName
                              : isRtl
                              ? "قلبٌ مجهول"
                              : "An anonymous heart";
                            return (
                              <div
                                key={`${p.createdAt}-${i}`}
                                className="text-xs text-muted-foreground leading-snug flex items-baseline gap-2"
                              >
                                <Heart
                                  className="h-2.5 w-2.5 text-primary/70 shrink-0"
                                  aria-hidden
                                  fill="currentColor"
                                />
                                <span>
                                  <span className="text-foreground/90 font-medium">{who}</span>
                                  {where && (
                                    <span className="text-muted-foreground"> · {where}</span>
                                  )}
                                  {p.message && (
                                    <span className="block text-foreground/70 italic mt-0.5 ps-4">
                                      "{p.message}"
                                    </span>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Pledge action */}
                      {carriedNamesMemory.has(openDetail.id) && !showPledgeForm ? (
                        <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                          <span>
                            {isRtl
                              ? "أنت تحمل هذا الاسم في قلبك."
                              : "You are carrying this name in your heart."}
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setJustPledgedFor(openDetail)}
                            className="ms-auto text-xs text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
                            data-testid="martyrs-view-card-again"
                          >
                            <Sparkles className="h-3 w-3 me-1" aria-hidden />
                            {isRtl ? "البطاقة" : "Card"}
                          </Button>
                        </div>
                      ) : !showPledgeForm ? (
                        <Button
                          onClick={() => setShowPledgeForm(true)}
                          className="w-full gap-2"
                          data-testid="martyrs-carry-cta"
                        >
                          <Heart className="h-4 w-4" aria-hidden fill="currentColor" />
                          {isRtl ? "أحمل هذا الاسم" : "Carry this name"}
                        </Button>
                      ) : (
                        <div className="space-y-2.5 rounded-lg border border-primary/30 bg-primary/[0.03] p-3.5">
                          <div className="text-xs text-muted-foreground leading-relaxed">
                            {isRtl
                              ? "كل الحقول اختيارية. اعهد بالعهد فقط إن صدقت النيّة."
                              : "Every field is optional. Pledge only if your heart truly means it."}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <Label htmlFor="carry-first-name" className="text-xs">
                                {isRtl ? "اسمك الأول" : "Your first name"}
                              </Label>
                              <Input
                                id="carry-first-name"
                                value={pledgeForm.carrierFirstName}
                                onChange={(e) =>
                                  setPledgeForm({
                                    ...pledgeForm,
                                    carrierFirstName: e.target.value,
                                  })
                                }
                                maxLength={60}
                                data-testid="carry-first-name"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label htmlFor="carry-city" className="text-xs">
                                {isRtl ? "مدينتك" : "Your city"}
                              </Label>
                              <Input
                                id="carry-city"
                                value={pledgeForm.city}
                                onChange={(e) =>
                                  setPledgeForm({ ...pledgeForm, city: e.target.value })
                                }
                                maxLength={80}
                                data-testid="carry-city"
                              />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="carry-country" className="text-xs">
                              {isRtl ? "بلدك" : "Your country"}
                            </Label>
                            <Select
                              value={pledgeForm.countryCode || "ZZ"}
                              onValueChange={(v) =>
                                setPledgeForm({ ...pledgeForm, countryCode: v })
                              }
                            >
                              <SelectTrigger id="carry-country" data-testid="carry-country">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="max-h-72">
                                {COUNTRIES.map((c) => (
                                  <SelectItem key={c.code} value={c.code}>
                                    {isRtl ? c.ar : c.en}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="carry-message" className="text-xs">
                              {isRtl
                                ? "كلمة من قلبك (اختياري · حتى ٢٤٠ حرفًا)"
                                : "A word from your heart (optional · up to 240 chars)"}
                            </Label>
                            <Textarea
                              id="carry-message"
                              value={pledgeForm.message}
                              onChange={(e) =>
                                setPledgeForm({ ...pledgeForm, message: e.target.value.slice(0, 240) })
                              }
                              rows={3}
                              maxLength={240}
                              placeholder={
                                isRtl
                                  ? "لن أنساك. سأذكر اسمك حين أعدّ الناجين."
                                  : "I will not forget you. I will say your name when I count the survivors."
                              }
                              data-testid="carry-message"
                            />
                            <div className="text-[10px] text-muted-foreground text-end tabular-nums">
                              {pledgeForm.message.length}/240
                            </div>
                          </div>
                          <div className="flex gap-2 pt-1">
                            <Button
                              onClick={submitPledge}
                              disabled={pledging}
                              className="flex-1 gap-2"
                              data-testid="carry-submit"
                            >
                              {pledging ? (
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                              ) : (
                                <Heart className="h-4 w-4" fill="currentColor" aria-hidden />
                              )}
                              {isRtl ? "أعهد بحمله" : "Make my pledge"}
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() => setShowPledgeForm(false)}
                              disabled={pledging}
                            >
                              {isRtl ? "إلغاء" : "Cancel"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Pledge confirmation card preview */}
      <CarryCardDialog
        martyr={justPledgedFor}
        carrier={pledgeForm}
        isRtl={isRtl}
        onClose={() => setJustPledgedFor(null)}
      />

      {/* Confirmation modal */}
      <Dialog open={openConfirmation} onOpenChange={setOpenConfirmation}>
        <DialogContent className="max-w-md text-center">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-light">
              {isRtl ? "تم استلام الاسم" : "Submission received"}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {isRtl
              ? "شكرًا لك. تَلقّى فريق التوثيق المُدخَل وسيراجعه برفقٍ خلال 48 ساعة قبل نشره على الجدار التذكاري. رحمهم الله وأسكنهم فسيح جناته."
              : "Thank you. Our verification team has received the submission and will review it with care within 48 hours before publishing it on the memorial wall. May they rest in peace."}
          </p>
          <DialogFooter className="sm:justify-center">
            <Button onClick={() => setOpenConfirmation(false)} data-testid="martyrs-confirm-close">
              {isRtl ? "حسنًا" : "Close"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────
// CarryCardDialog — beautiful 1200×630 PNG card the carrier can save
// or share. Rendered client-side via Canvas 2D so we have zero new
// server dependencies. The card is dignified parchment-on-deep-green
// with serif typography. Bilingual aware — the language-active line
// rendered on top, the other on the bottom in lighter weight.
// ───────────────────────────────────────────────────────────────────

function drawCarryCard(opts: {
  martyrName: string;
  martyrAge: number | null;
  governorate: string;
  causeBrief: string;
  carrierFirstName: string;
  carrierCity: string;
  carrierCountry: string;
  isRtl: boolean;
}): Promise<Blob | null> {
  return new Promise((resolve) => {
    const W = 1200;
    const H = 630;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      resolve(null);
      return;
    }

    // Parchment-on-deep-green palette — dignified, archival.
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0f2a24");
    bg.addColorStop(1, "#0a1f1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Inner parchment frame
    const padding = 48;
    const innerX = padding;
    const innerY = padding;
    const innerW = W - padding * 2;
    const innerH = H - padding * 2;
    ctx.fillStyle = "#f5efe1";
    roundRect(ctx, innerX, innerY, innerW, innerH, 14);
    ctx.fill();

    // Subtle interior border
    ctx.strokeStyle = "rgba(15, 42, 36, 0.12)";
    ctx.lineWidth = 1.5;
    roundRect(ctx, innerX + 10, innerY + 10, innerW - 20, innerH - 20, 8);
    ctx.stroke();

    // Top eyebrow
    ctx.fillStyle = "#7a5f30";
    ctx.font = "600 18px ui-sans-serif, 'Inter', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const eyebrow = opts.isRtl
      ? "نصبٌ تذكاريّ شخصيّ · أحملُ هذا الاسم"
      : "A PERSONAL MEMORIAL · I CARRY THIS NAME";
    ctx.fillText(eyebrow, W / 2, innerY + 56);

    // Decorative line
    ctx.strokeStyle = "rgba(122, 95, 48, 0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 60, innerY + 92);
    ctx.lineTo(W / 2 + 60, innerY + 92);
    ctx.stroke();

    // Martyr name (the heart of the card) — large serif
    ctx.fillStyle = "#0f2a24";
    const arabicFont = `"Noto Naskh Arabic", "Amiri", "Tahoma", "Geneva", serif`;
    const latinFont = `"Cormorant Garamond", "Playfair Display", Georgia, serif`;
    const nameFont = opts.isRtl ? arabicFont : latinFont;
    let nameSize = 72;
    ctx.font = `400 ${nameSize}px ${nameFont}`;
    while (ctx.measureText(opts.martyrName).width > innerW - 120 && nameSize > 36) {
      nameSize -= 4;
      ctx.font = `400 ${nameSize}px ${nameFont}`;
    }
    ctx.fillText(opts.martyrName, W / 2, innerY + 130);

    // Bio strip — age + governorate + cause
    const bioParts: string[] = [];
    if (opts.martyrAge != null) {
      bioParts.push(opts.isRtl ? `${opts.martyrAge} سنة` : `Age ${opts.martyrAge}`);
    }
    if (opts.governorate) bioParts.push(opts.governorate);
    if (opts.causeBrief) bioParts.push(opts.causeBrief);
    if (bioParts.length > 0) {
      ctx.fillStyle = "#5a4530";
      ctx.font = `500 22px ${opts.isRtl ? arabicFont : "ui-sans-serif, system-ui, sans-serif"}`;
      ctx.fillText(bioParts.join(opts.isRtl ? "  ·  " : "  ·  "), W / 2, innerY + 130 + nameSize + 18);
    }

    // Pledge sentence
    const carrierLabel = opts.carrierFirstName.trim() || (opts.isRtl ? "قلبٌ" : "A heart");
    const where = [opts.carrierCity, opts.carrierCountry].filter(Boolean).join(opts.isRtl ? "، " : ", ");
    const pledgeSentence = opts.isRtl
      ? `${carrierLabel}${where ? `، من ${where}` : ""}، يعهد بحمل هذا الاسم.`
      : `${carrierLabel}${where ? ` from ${where}` : ""} pledges to carry this name.`;
    ctx.fillStyle = "#0f2a24";
    ctx.font = `500 26px ${opts.isRtl ? arabicFont : "ui-sans-serif, 'Inter', system-ui, sans-serif"}`;
    wrapText(ctx, pledgeSentence, W / 2, innerY + innerH - 180, innerW - 140, 36);

    // Footer brand strip
    ctx.fillStyle = "rgba(15, 42, 36, 0.08)";
    ctx.fillRect(innerX + 30, innerY + innerH - 78, innerW - 60, 1);
    ctx.fillStyle = "#5a4530";
    ctx.font = `600 18px ui-sans-serif, 'Inter', system-ui, sans-serif`;
    ctx.textAlign = "center";
    const brand = opts.isRtl
      ? "BuildersPalestine · جدار الذكرى · rahma.care"
      : "BuildersPalestine · Memorial Wall · rahma.care";
    ctx.fillText(brand, W / 2, innerY + innerH - 50);

    canvas.toBlob((blob) => resolve(blob), "image/png", 0.95);
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = candidate;
    }
  }
  if (cur) lines.push(cur);
  const total = lines.length * lineHeight;
  let y = cy - total / 2 + lineHeight / 2;
  for (const ln of lines) {
    ctx.fillText(ln, cx, y);
    y += lineHeight;
  }
}

function CarryCardDialog({
  martyr,
  carrier,
  isRtl,
  onClose,
}: {
  martyr: MartyrPublic | null;
  carrier: { carrierFirstName: string; city: string; countryCode: string; message: string };
  isRtl: boolean;
  onClose: () => void;
}) {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [building, setBuilding] = useState(false);

  useEffect(() => {
    if (!martyr) {
      setImgUrl(null);
      return;
    }
    let cancelled = false;
    let url: string | null = null;
    setBuilding(true);
    drawCarryCard({
      martyrName: martyr.fullName,
      martyrAge: martyr.ageAtMartyrdom,
      governorate: govLabel(martyr.governorate, isRtl),
      causeBrief: martyr.causeBrief
        ? (isRtl ? CAUSE_AR : CAUSE_EN)[martyr.causeBrief] ?? ""
        : "",
      carrierFirstName: carrier.carrierFirstName.trim(),
      carrierCity: carrier.city.trim(),
      carrierCountry:
        carrier.countryCode && carrier.countryCode !== "ZZ"
          ? countryLabel(carrier.countryCode, isRtl)
          : "",
      isRtl,
    })
      .then((blob) => {
        if (cancelled || !blob) return;
        url = URL.createObjectURL(blob);
        setImgUrl(url);
      })
      .finally(() => {
        if (!cancelled) setBuilding(false);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [martyr, carrier, isRtl]);

  function download() {
    if (!imgUrl || !martyr) return;
    const a = document.createElement("a");
    a.href = imgUrl;
    const safe = martyr.fullName.replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 60);
    a.download = `rahmacare-carry-${safe}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function shareCard() {
    if (!imgUrl || !martyr) return;
    try {
      const res = await fetch(imgUrl);
      const blob = await res.blob();
      const file = new File([blob], `rahmacare-carry-${martyr.id}.png`, { type: "image/png" });
      const navAny = navigator as unknown as {
        share?: (data: ShareData & { files?: File[] }) => Promise<void>;
        canShare?: (data: { files: File[] }) => boolean;
      };
      if (navAny.share && navAny.canShare && navAny.canShare({ files: [file] })) {
        await navAny.share({
          files: [file],
          title: isRtl ? "أحمل هذا الاسم" : "I carry this name",
          text: isRtl
            ? `أحمل اسم ${martyr.fullName} في قلبي. BuildersPalestine`
            : `I carry the name of ${martyr.fullName} in my heart. BuildersPalestine`,
        });
      } else {
        download();
      }
    } catch {
      download();
    }
  }

  return (
    <Dialog open={!!martyr} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl">
        {martyr && (
          <>
            <DialogHeader>
              <DialogTitle className="font-display text-2xl font-light flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" aria-hidden />
                {isRtl ? "عهدُك مسجَّل" : "Your pledge is recorded"}
              </DialogTitle>
              <DialogDescription>
                {isRtl
                  ? `اسم ${martyr.fullName} الآن محمولٌ على قلبك. خذ بطاقة الذكرى معك.`
                  : `The name of ${martyr.fullName} is now carried in your heart. Take this memorial card with you.`}
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-xl overflow-hidden border bg-muted/40 aspect-[1200/630]">
              {imgUrl ? (
                <img
                  src={imgUrl}
                  alt={
                    isRtl
                      ? `بطاقة ذكرى لاسم ${martyr.fullName}`
                      : `Memorial card for ${martyr.fullName}`
                  }
                  className="w-full h-full object-contain"
                  data-testid="carry-card-image"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm text-muted-foreground">
                  {building ? (
                    <div role="status">
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                      <span className="sr-only">{isRtl ? "جارٍ إنشاء البطاقة…" : "Generating card…"}</span>
                    </div>
                  ) : isRtl ? (
                    "تعذّر إنشاء البطاقة"
                  ) : (
                    "Could not generate card"
                  )}
                </div>
              )}
            </div>
            {carrier.message.trim() && (
              <div className="rounded-lg border-s-4 border-primary/60 ps-4 py-2 bg-primary/[0.04]">
                <MessageSquareQuote
                  className="h-3.5 w-3.5 text-primary/70 mb-1"
                  aria-hidden
                />
                <p className="text-sm italic text-foreground/85 leading-snug">
                  "{carrier.message.trim()}"
                </p>
              </div>
            )}
            <DialogFooter className="sm:justify-between gap-2 flex-wrap">
              <Button variant="ghost" onClick={onClose} data-testid="carry-card-close">
                {isRtl ? "أغلق" : "Close"}
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={download}
                  disabled={!imgUrl}
                  data-testid="carry-card-download"
                  className="gap-1.5"
                >
                  <Download className="h-4 w-4" aria-hidden />
                  {isRtl ? "تنزيل" : "Download"}
                </Button>
                <Button
                  onClick={shareCard}
                  disabled={!imgUrl}
                  data-testid="carry-card-share"
                  className="gap-1.5"
                >
                  <Send className="h-4 w-4" aria-hidden />
                  {isRtl ? "مشاركة" : "Share"}
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
