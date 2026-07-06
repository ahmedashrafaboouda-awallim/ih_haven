import { useCallback, useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Heart,
  Send,
  Globe2,
  PenLine,
  Sparkles,
  Loader2,
  CheckCircle2,
  MapPin,
  Flame,
  Languages,
  Quote,
  Mail,
} from "lucide-react";
import { PageMeta, ogImageUrl } from "@/components/seo/PageMeta";
import { ShareButtons } from "@/components/share/ShareButtons";
import { DataState } from "@/components/ui/data-state";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Lang = "ar" | "en" | "both";

interface LetterPublic {
  id: string;
  authorName: string;
  authorCountry: string;
  authorCity: string;
  language: Lang;
  messageAr: string;
  messageEn: string;
  echoCount: number;
  createdAt: string;
}

interface LettersStats {
  totalApproved: number;
  totalEchoes: number;
  countries: number;
  approvedToday: number;
}

const COUNTRY_FLAG: Record<string, string> = {
  Palestine: "🇵🇸", "فلسطين": "🇵🇸",
  Egypt: "🇪🇬", "مصر": "🇪🇬",
  Jordan: "🇯🇴", "الأردن": "🇯🇴",
  Lebanon: "🇱🇧", "لبنان": "🇱🇧",
  Tunisia: "🇹🇳", "تونس": "🇹🇳",
  Morocco: "🇲🇦", "المغرب": "🇲🇦",
  Algeria: "🇩🇿", "الجزائر": "🇩🇿",
  Yemen: "🇾🇪", "اليمن": "🇾🇪",
  "Saudi Arabia": "🇸🇦", "السعودية": "🇸🇦",
  "United Kingdom": "🇬🇧", UK: "🇬🇧", Britain: "🇬🇧",
  "United States": "🇺🇸", USA: "🇺🇸", America: "🇺🇸",
  Canada: "🇨🇦", "كندا": "🇨🇦",
  France: "🇫🇷", "فرنسا": "🇫🇷",
  Germany: "🇩🇪", "ألمانيا": "🇩🇪",
  Spain: "🇪🇸", "إسبانيا": "🇪🇸",
  Italy: "🇮🇹", "إيطاليا": "🇮🇹",
  Ireland: "🇮🇪", "أيرلندا": "🇮🇪",
  Norway: "🇳🇴", "النرويج": "🇳🇴",
  Sweden: "🇸🇪", Netherlands: "🇳🇱",
  Turkey: "🇹🇷", "تركيا": "🇹🇷",
  Pakistan: "🇵🇰", "باكستان": "🇵🇰",
  Indonesia: "🇮🇩", Malaysia: "🇲🇾",
  India: "🇮🇳", Bangladesh: "🇧🇩",
  "South Africa": "🇿🇦", Brazil: "🇧🇷",
  Mexico: "🇲🇽", Argentina: "🇦🇷",
  Australia: "🇦🇺", "أستراليا": "🇦🇺",
  Japan: "🇯🇵", "China": "🇨🇳",
};

function flagFor(country: string): string {
  return COUNTRY_FLAG[country.trim()] ?? "🌍";
}

function timeAgo(iso: string, isRtl: boolean): string {
  const d = new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - d);
  const m = Math.floor(diff / 60000);
  if (m < 1) return isRtl ? "الآن" : "just now";
  if (m < 60) return isRtl ? `قبل ${m} د` : `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return isRtl ? `قبل ${h} س` : `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return isRtl ? `قبل ${days} يوم` : `${days}d ago`;
  return new Date(iso).toLocaleDateString(isRtl ? "ar-EG" : "en-GB");
}

function StatTile({
  label,
  value,
  Icon,
  tone,
}: {
  label: string;
  value: string;
  Icon: React.ComponentType<{ className?: string }>;
  tone: "rose" | "amber" | "sky" | "emerald";
}) {
  const toneCls = {
    rose: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:ring-rose-900/60",
    amber: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/60",
    sky: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:ring-sky-900/60",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900/60",
  }[tone];
  return (
    <div className={`rounded-xl ring-1 px-4 py-3 ${toneCls}`}>
      <div className="flex items-center gap-2 text-xs uppercase tracking-wide opacity-80">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-1">{value}</div>
    </div>
  );
}

function LetterCard({
  letter,
  onEcho,
  echoed,
}: {
  letter: LetterPublic;
  onEcho: (id: string) => void;
  echoed: boolean;
}) {
  const { isRtl } = useLanguage();
  const text = letter.language === "ar"
    ? letter.messageAr
    : letter.language === "en"
    ? letter.messageEn
    : (isRtl ? letter.messageAr : letter.messageEn) || letter.messageAr || letter.messageEn;
  const altText =
    letter.language === "both"
      ? isRtl ? letter.messageEn : letter.messageAr
      : "";
  const langLabel =
    letter.language === "both"
      ? isRtl ? "ثنائيّ اللغة" : "Bilingual"
      : letter.language === "ar"
      ? isRtl ? "عربيّ" : "Arabic"
      : isRtl ? "إنجليزيّ" : "English";
  return (
    <article
      className="group rounded-2xl bg-card border border-border/60 p-5 sm:p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col"
      data-testid={`letter-card-${letter.id}`}
      dir={letter.language === "ar" || (letter.language === "both" && isRtl) ? "rtl" : letter.language === "en" ? "ltr" : undefined}
    >
      <header className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="text-2xl shrink-0" aria-hidden>{flagFor(letter.authorCountry)}</div>
          <div className="min-w-0">
            <div className="font-semibold text-sm truncate">{letter.authorName}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-1.5 truncate">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {letter.authorCity ? `${letter.authorCity}, ` : ""}{letter.authorCountry}
              </span>
            </div>
          </div>
        </div>
        <Badge variant="outline" className="text-xs whitespace-nowrap shrink-0 gap-1">
          <Languages className="h-3 w-3" /> {langLabel}
        </Badge>
      </header>
      <Quote className="h-4 w-4 text-rose-400/70 mb-2 rtl:scale-x-[-1]" aria-hidden />
      <p className="text-sm sm:text-base leading-relaxed whitespace-pre-wrap font-serif italic flex-1">
        {text || "—"}
      </p>
      {altText && (
        <p className="mt-3 text-xs text-muted-foreground whitespace-pre-wrap border-s-2 border-rose-200/60 ps-3" dir={isRtl ? "ltr" : "rtl"}>
          {altText}
        </p>
      )}
      <footer className="mt-4 pt-3 border-t border-border/40 flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{timeAgo(letter.createdAt, isRtl)}</span>
        <Button
          size="sm"
          variant={echoed ? "default" : "outline"}
          onClick={() => !echoed && onEcho(letter.id)}
          disabled={echoed}
          className={`h-8 gap-1.5 ${echoed ? "bg-rose-600 hover:bg-rose-700 text-white" : ""}`}
          data-testid={`echo-btn-${letter.id}`}
        >
          <Heart className={`h-3.5 w-3.5 ${echoed ? "fill-current" : ""}`} />
          <span className="tabular-nums">{letter.echoCount.toLocaleString(isRtl ? "ar-EG" : "en-US")}</span>
          <span className="hidden sm:inline">{isRtl ? "صدى" : "Echo"}</span>
        </Button>
      </footer>
    </article>
  );
}

const COUNTRY_OPTIONS = [
  "", "Palestine", "Egypt", "Jordan", "Lebanon", "Tunisia", "Morocco", "Algeria",
  "Yemen", "Saudi Arabia", "United Kingdom", "United States", "Canada",
  "France", "Germany", "Spain", "Italy", "Ireland", "Norway", "Sweden",
  "Netherlands", "Turkey", "Pakistan", "Indonesia", "Malaysia", "India",
  "Bangladesh", "South Africa", "Brazil", "Mexico", "Argentina", "Australia",
  "Japan", "China",
];

export default function LettersToGazaPage() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [items, setItems] = useState<LetterPublic[]>([]);
  const [featured, setFeatured] = useState<LetterPublic[]>([]);
  const [stats, setStats] = useState<LettersStats | null>(null);
  const [topCountries, setTopCountries] = useState<{ country: string; count: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filterLang, setFilterLang] = useState<string>("all");
  const [filterCountry, setFilterCountry] = useState<string>("");
  const [sort, setSort] = useState<"recent" | "echoes">("recent");
  const [composeOpen, setComposeOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [echoedSet, setEchoedSet] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem("rahma_letter_echoes");
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  });

  const [form, setForm] = useState({
    authorName: "",
    authorCountry: "",
    authorCity: "",
    language: "en" as Lang,
    messageAr: "",
    messageEn: "",
  });
  const [submitted, setSubmitted] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      params.set("limit", "60");
      params.set("sort", sort);
      if (filterLang !== "all") params.set("language", filterLang);
      if (filterCountry) params.set("country", filterCountry);
      const [list, st, feat, ctry] = await Promise.all([
        fetch(`${API_BASE}/letters/public?${params.toString()}`).then((r) => r.json()),
        fetch(`${API_BASE}/letters/public/stats`).then((r) => r.json()),
        fetch(`${API_BASE}/letters/public/featured`).then((r) => r.json()),
        fetch(`${API_BASE}/letters/public/countries`).then((r) => r.json()),
      ]);
      if (list?.ok) setItems(list.items);
      if (st?.ok) setStats(st.stats);
      if (feat?.ok) setFeatured(feat.items);
      if (ctry?.ok) setTopCountries(ctry.countries);
    } catch (err) {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [sort, filterLang, filterCountry]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleEcho = async (id: string) => {
    if (echoedSet.has(id)) return;
    setItems((prev) =>
      prev.map((l) => (l.id === id ? { ...l, echoCount: l.echoCount + 1 } : l)),
    );
    setEchoedSet((prev) => {
      const next = new Set(prev);
      next.add(id);
      try {
        localStorage.setItem("rahma_letter_echoes", JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
    try {
      const r = await fetch(`${API_BASE}/letters/public/${id}/echo`, { method: "POST" });
      const j = await r.json();
      if (j?.ok && typeof j.echoCount === "number") {
        setItems((prev) => prev.map((l) => (l.id === id ? { ...l, echoCount: j.echoCount } : l)));
      }
    } catch {}
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.authorCountry.trim()) {
      toast({
        variant: "destructive",
        title: isRtl ? "البَلَد مَطلوب" : "Country required",
      });
      return;
    }
    const requiredLen =
      form.language === "ar"
        ? form.messageAr.trim().length
        : form.language === "en"
        ? form.messageEn.trim().length
        : Math.min(form.messageAr.trim().length, form.messageEn.trim().length);
    if (requiredLen < 8) {
      toast({
        variant: "destructive",
        title: isRtl ? "الرَسالة قَصيرة جدًّا" : "Message too short",
        description: isRtl ? "8 أَحرف عَلى الأَقَلّ" : "At least 8 characters",
      });
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${API_BASE}/letters/public`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const j = await r.json();
      if (!r.ok || !j?.ok) {
        toast({
          variant: "destructive",
          title: isRtl ? (j?.error_ar ?? "فشل الإرسال") : (j?.error ?? "Submission failed"),
        });
        return;
      }
      setSubmitted(true);
      toast({
        title: isRtl ? "وَصَلَت رَسالَتُك" : "Your letter is on its way",
        description: isRtl ? "ستُراجَع وتُنشَر قَريبًا" : "Will be reviewed and published soon",
      });
    } catch (err) {
      toast({ variant: "destructive", title: isRtl ? "خَطأ في الشَبكة" : "Network error" });
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setForm({
      authorName: "",
      authorCountry: "",
      authorCity: "",
      language: "en",
      messageAr: "",
      messageEn: "",
    });
    setSubmitted(false);
  };

  const fmt = (n: number) => n.toLocaleString(isRtl ? "ar-EG" : "en-US");

  const showAr = form.language === "ar" || form.language === "both";
  const showEn = form.language === "en" || form.language === "both";

  const pageTitle = isRtl
    ? "رَسائل إِلى غَزّة — العالَم يَكتُب"
    : "Letters to Gaza — The World Writes";
  const pageDesc = isRtl
    ? "رَسالةٌ مِن أَيِّ مَكانٍ في العالَم — تُكتَبُ بِكُلِّ لُغة، تُقرَأ هُنا، تَصِلُ كَصَدى مِن إِنسانٍ إِلى إِنسان."
    : "A short letter from anywhere in the world — written in any language, read here, carried as an echo from one human to another.";

  return (
    <div className="min-h-screen bg-background flex flex-col" dir={isRtl ? "rtl" : "ltr"}>
      <PageMeta
        title={pageTitle}
        description={pageDesc}
        image={ogImageUrl({
          title: pageTitle,
          subtitle: pageDesc,
          kind: "letter",
          bg: "/partners/audience-international.webp",
        })}
        type="website"
      />
      <Navbar />
      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden bg-gradient-to-br from-rose-700 via-orange-700 to-amber-700 text-white">
          <div className="absolute inset-0 opacity-20 pointer-events-none" aria-hidden>
            <div className="absolute -top-24 -end-24 h-96 w-96 rounded-full bg-rose-300 blur-3xl" />
            <div className="absolute -bottom-24 -start-24 h-96 w-96 rounded-full bg-amber-300 blur-3xl" />
          </div>
          <div className="relative mx-auto max-w-6xl px-5 sm:px-8 py-12 sm:py-16">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] opacity-90 mb-5">
              <Sparkles className="h-4 w-4" />
              {isRtl ? "العالم يَكتب لِغزّة" : "The world writes to Gaza"}
            </div>
            <h1 className="text-display-1 text-balance max-w-3xl">
              {isRtl ? "رَسائل إلى غَزّة" : "Letters to Gaza"}
            </h1>
            <p className="mt-5 text-lg sm:text-xl opacity-95 max-w-2xl leading-relaxed">
              {isRtl
                ? "رَسالةٌ مِن أَيِّ مَكانٍ في العالم — تُكتَبُ بِكُلِّ لُغة، تُقرَأ هُنا، تَصِلُ كَصَدى مِن إنسانٍ إلى إنسان."
                : "A short letter from anywhere in the world — written in any language, read here, carried as an echo from one human to another."}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button
                size="lg"
                onClick={() => setComposeOpen(true)}
                className="bg-white text-rose-800 hover:bg-rose-50 gap-2"
                data-testid="open-compose"
              >
                <PenLine className="h-4 w-4" />
                {isRtl ? "اُكتُب رَسالَتَك" : "Write your letter"}
              </Button>
              <a
                href="#wall"
                className="inline-flex items-center gap-2 rounded-md bg-white/10 ring-1 ring-white/30 hover:bg-white/20 transition-colors px-5 py-2.5 text-sm font-medium"
              >
                {isRtl ? "اقرأ الجِدار" : "Read the wall"}
              </a>
            </div>

            {/* Stats */}
            {stats && (
              <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatTile label={isRtl ? "رَسالة" : "Letters"} value={fmt(stats.totalApproved)} Icon={PenLine} tone="rose" />
                <StatTile label={isRtl ? "بَلَد" : "Countries"} value={fmt(stats.countries)} Icon={Globe2} tone="amber" />
                <StatTile label={isRtl ? "صَدى" : "Echoes"} value={fmt(stats.totalEchoes)} Icon={Heart} tone="sky" />
                <StatTile label={isRtl ? "اليوم" : "Today"} value={fmt(stats.approvedToday)} Icon={Flame} tone="emerald" />
              </div>
            )}

            <div className="mt-8">
              <ShareButtons
                title={pageTitle}
                text={pageDesc}
                testIdPrefix="letters-share"
                variant="compact"
                tone="onDark"
              />
            </div>
          </div>
        </section>

        {/* Featured */}
        {featured.length > 0 && (
          <section className="border-b border-border/60 bg-muted/40">
            <div className="mx-auto max-w-6xl px-5 sm:px-8 py-10">
              <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground mb-4">
                <Flame className="h-3.5 w-3.5 text-rose-500" />
                {isRtl ? "الأَكثر صَدى" : "Most echoed"}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {featured.map((l) => (
                  <LetterCard
                    key={l.id}
                    letter={l}
                    echoed={echoedSet.has(l.id)}
                    onEcho={handleEcho}
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Wall */}
        <section id="wall" className="mx-auto max-w-6xl px-5 sm:px-8 py-12">
          <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
            <div>
              <h2 className="text-display-3 text-balance">
                {isRtl ? "جِدار الرَسائل" : "The Wall of Letters"}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {isRtl
                  ? "كُلُّ رَسالةٍ مَكتوبةٍ بِيَد إنسانٍ — اضغَط ❤ لِتُضيفَ صَدَاكَ."
                  : "Every letter written by a human hand — tap ❤ to add your echo."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Select value={filterLang} onValueChange={setFilterLang}>
                <SelectTrigger className="w-[140px] h-9" aria-label={isRtl ? "تصفية حسب اللغة" : "Filter by language"}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{isRtl ? "كل اللغات" : "All languages"}</SelectItem>
                  <SelectItem value="ar">{isRtl ? "عَرَبيّ" : "Arabic"}</SelectItem>
                  <SelectItem value="en">{isRtl ? "إنكليزيّ" : "English"}</SelectItem>
                  <SelectItem value="both">{isRtl ? "ثنائيّ" : "Bilingual"}</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterCountry || "all"} onValueChange={(v) => setFilterCountry(v === "all" ? "" : v)}>
                <SelectTrigger className="w-[180px] h-9" aria-label={isRtl ? "تصفية حسب البلد" : "Filter by country"}>
                  <SelectValue placeholder={isRtl ? "كُلّ البِلاد" : "All countries"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{isRtl ? "كُلّ البِلاد" : "All countries"}</SelectItem>
                  {topCountries.map((c) => (
                    <SelectItem key={c.country} value={c.country}>
                      {flagFor(c.country)} {c.country} ({c.count})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sort} onValueChange={(v) => setSort(v as "recent" | "echoes")}>
                <SelectTrigger className="w-[140px] h-9" aria-label={isRtl ? "ترتيب الرسائل" : "Sort letters"}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">{isRtl ? "الأَحدث" : "Recent"}</SelectItem>
                  <SelectItem value="echoes">{isRtl ? "الأَكثر صَدى" : "Most echoes"}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </header>

          <DataState
            isLoading={loading}
            isError={error}
            isEmpty={items.length === 0}
            onRetry={() => fetchAll()}
            icon={Mail}
            skeletonRows={6}
            emptyTitle={isRtl ? "لا تُوجد رَسائل بَعد" : "No letters yet"}
            emptyDescription={
              isRtl
                ? "كُن أوَّل مَن يَكتُب رِسالة تَضامُن إلى أَهل غَزّة."
                : "Be the first to write a message of solidarity to the people of Gaza."
            }
            emptyAction={
              <Button onClick={() => setComposeOpen(true)} className="gap-2" data-testid="empty-compose">
                <PenLine className="h-4 w-4" /> {isRtl ? "كُن أوَّل مَن يَكتُب" : "Be the first to write"}
              </Button>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {items.map((l) => (
                <LetterCard key={l.id} letter={l} echoed={echoedSet.has(l.id)} onEcho={handleEcho} />
              ))}
            </div>
          </DataState>
        </section>
      </main>
      <Footer />

      {/* Compose Dialog */}
      <Dialog
        open={composeOpen}
        onOpenChange={(o) => {
          setComposeOpen(o);
          if (!o) resetForm();
        }}
      >
        <DialogContent className="sm:max-w-[560px]" dir={isRtl ? "rtl" : "ltr"}>
          {!submitted ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-xl font-serif">
                  {isRtl ? "اُكتُب رَسالَة إلى غَزّة" : "Write a letter to Gaza"}
                </DialogTitle>
                <DialogDescription>
                  {isRtl
                    ? "كَلِماتُك ستُقرأ هُنا. تُراجَعُ قَبل النَشر لِمَنع الإساءة."
                    : "Your words will be read here. Letters are reviewed before publishing."}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="authorName" className="text-xs">
                      {isRtl ? "اسمُك (اختياريّ)" : "Your name (optional)"}
                    </Label>
                    <Input
                      id="authorName"
                      value={form.authorName}
                      onChange={(e) => setForm({ ...form, authorName: e.target.value })}
                      placeholder={isRtl ? "مَجهول" : "Anonymous"}
                      maxLength={100}
                      data-testid="input-author-name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="authorCity" className="text-xs">
                      {isRtl ? "المَدينة (اختياريّ)" : "City (optional)"}
                    </Label>
                    <Input
                      id="authorCity"
                      value={form.authorCity}
                      onChange={(e) => setForm({ ...form, authorCity: e.target.value })}
                      maxLength={100}
                      data-testid="input-author-city"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="authorCountry" className="text-xs">
                      {isRtl ? "البَلَد *" : "Country *"}
                    </Label>
                    <Select
                      value={form.authorCountry || undefined}
                      onValueChange={(v) => setForm({ ...form, authorCountry: v })}
                    >
                      <SelectTrigger id="authorCountry" data-testid="select-country">
                        <SelectValue placeholder={isRtl ? "اختَر…" : "Choose…"} />
                      </SelectTrigger>
                      <SelectContent className="max-h-[280px]">
                        {COUNTRY_OPTIONS.filter(Boolean).map((c) => (
                          <SelectItem key={c} value={c}>
                            {flagFor(c)} {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="language" className="text-xs">
                      {isRtl ? "اللُغة" : "Language"}
                    </Label>
                    <Select
                      value={form.language}
                      onValueChange={(v) => setForm({ ...form, language: v as Lang })}
                    >
                      <SelectTrigger id="language" data-testid="select-language">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en">{isRtl ? "إنكليزيّ" : "English"}</SelectItem>
                        <SelectItem value="ar">{isRtl ? "عَرَبيّ" : "Arabic"}</SelectItem>
                        <SelectItem value="both">{isRtl ? "كِلاهُما" : "Both"}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {showAr && (
                  <div>
                    <Label htmlFor="messageAr" className="text-xs">
                      {isRtl ? "الرَسالة بالعَربيّة" : "Message in Arabic"}
                    </Label>
                    <Textarea
                      id="messageAr"
                      dir="rtl"
                      value={form.messageAr}
                      onChange={(e) => setForm({ ...form, messageAr: e.target.value })}
                      placeholder={"إلى أَهلِنا في غَزّة…"}
                      rows={4}
                      maxLength={800}
                      className="font-serif"
                      data-testid="input-message-ar"
                    />
                    <div className="text-xs text-muted-foreground mt-1 text-end">
                      {form.messageAr.length}/800
                    </div>
                  </div>
                )}
                {showEn && (
                  <div>
                    <Label htmlFor="messageEn" className="text-xs">
                      {isRtl ? "الرَسالة بالإنكليزيّة" : "Message in English"}
                    </Label>
                    <Textarea
                      id="messageEn"
                      dir="ltr"
                      value={form.messageEn}
                      onChange={(e) => setForm({ ...form, messageEn: e.target.value })}
                      placeholder="To the people of Gaza…"
                      rows={4}
                      maxLength={800}
                      className="font-serif"
                      data-testid="input-message-en"
                    />
                    <div className="text-xs text-muted-foreground mt-1 text-end">
                      {form.messageEn.length}/800
                    </div>
                  </div>
                )}
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setComposeOpen(false)}>
                    {isRtl ? "إلغاء" : "Cancel"}
                  </Button>
                  <Button type="submit" disabled={submitting} className="gap-2" data-testid="btn-submit-letter">
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    {isRtl ? "أَرسِل الرَسالة" : "Send letter"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          ) : (
            <div className="text-center py-6">
              <CheckCircle2 className="h-12 w-12 mx-auto text-emerald-500 mb-3" />
              <DialogTitle className="text-xl font-serif mb-2">
                {isRtl ? "وَصَلَت رَسالَتُك" : "Your letter is in"}
              </DialogTitle>
              <DialogDescription>
                {isRtl
                  ? "ستُراجَع كَلِماتُك بِعِناية ثُمّ تُنشَر عَلى الجِدار."
                  : "Your words will be carefully reviewed and then published on the wall."}
              </DialogDescription>
              <Button onClick={() => setComposeOpen(false)} className="mt-5">
                {isRtl ? "تَمام" : "Close"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
