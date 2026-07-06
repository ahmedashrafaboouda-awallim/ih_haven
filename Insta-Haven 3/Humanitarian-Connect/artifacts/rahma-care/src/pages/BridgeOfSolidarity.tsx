import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { DataState } from "@/components/ui/data-state";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Heart,
  MapPin,
  Globe2,
  Quote,
  Mail,
  HandHeart,
  Star,
  Languages,
  Check,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Mood = "hope" | "grief" | "urgency" | "gratitude" | "prayer";
type Governorate =
  | "north_gaza"
  | "gaza_city"
  | "deir_al_balah"
  | "khan_younis"
  | "rafah";

const MOOD_LABEL_AR: Record<Mood, string> = {
  hope: "أَمَل",
  grief: "حُزن",
  urgency: "نِداء عاجِل",
  gratitude: "اِمتِنان",
  prayer: "دُعاء",
};
const MOOD_LABEL_EN: Record<Mood, string> = {
  hope: "Hope",
  grief: "Grief",
  urgency: "Urgent",
  gratitude: "Gratitude",
  prayer: "Prayer",
};
const GOV_LABEL_AR: Record<Governorate, string> = {
  north_gaza: "شَمال غَزّة",
  gaza_city: "مَدينة غَزّة",
  deir_al_balah: "دير البَلَح",
  khan_younis: "خانيونس",
  rafah: "رَفَح",
};
const GOV_LABEL_EN: Record<Governorate, string> = {
  north_gaza: "North Gaza",
  gaza_city: "Gaza City",
  deir_al_balah: "Deir al-Balah",
  khan_younis: "Khan Younis",
  rafah: "Rafah",
};

const MOOD_RING: Record<Mood, string> = {
  hope: "ring-emerald-400/40",
  grief: "ring-indigo-400/40",
  urgency: "ring-rose-400/50",
  gratitude: "ring-amber-400/40",
  prayer: "ring-teal-400/40",
};

interface Letter {
  id: string;
  authorName: string;
  authorCountry: string;
  authorCity: string;
  language: "ar" | "en" | "both";
  messageAr: string;
  messageEn: string;
  echoCount: number;
  createdAt: string;
}

interface Voice {
  id: string;
  authorDisplayName: string;
  authorOrgAr: string;
  authorOrgEn: string;
  governorate: Governorate;
  mood: Mood;
  language: "ar" | "en" | "both";
  bodyAr: string;
  bodyEn: string;
}

interface Bridge {
  id: string;
  noteAr: string;
  noteEn: string;
  noteLanguage: string;
  featured: boolean;
  createdAt: string;
  letter: Letter;
  voice: Voice;
}

interface Stats {
  totalApproved: number;
  approvedToday: number;
  topCountries: { country: string; count: number }[];
  governorateCounts: { governorate: Governorate; count: number }[];
}

export default function BridgeOfSolidarity() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();

  const [stats, setStats] = useState<Stats | null>(null);
  const [featured, setFeatured] = useState<Bridge[]>([]);
  const [bridges, setBridges] = useState<Bridge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [letters, setLetters] = useState<Letter[]>([]);
  const [selectedLetter, setSelectedLetter] = useState<Letter | null>(null);
  const [suggestions, setSuggestions] = useState<Voice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<Voice | null>(null);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  const [noteLanguage, setNoteLanguage] = useState<"ar" | "en" | "both" | "none">("none");
  const [noteAr, setNoteAr] = useState("");
  const [noteEn, setNoteEn] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [moodFilter, setMoodFilter] = useState<Mood | null>(null);
  const [govFilter, setGovFilter] = useState<Governorate | null>(null);
  const [sort, setSort] = useState<"recent" | "featured">("recent");

  const fetchAll = async () => {
    setLoading(true);
    setError(false);
    const params = new URLSearchParams({ sort, limit: "30" });
    if (moodFilter) params.set("mood", moodFilter);
    if (govFilter) params.set("governorate", govFilter);
    try {
      const [s, f, b, lt] = await Promise.all([
        fetch(`${API_BASE}/bridges/public/stats`).then((r) => r.json()),
        fetch(`${API_BASE}/bridges/public/featured`).then((r) => r.json()),
        fetch(`${API_BASE}/bridges/public?${params}`).then((r) => r.json()),
        fetch(`${API_BASE}/letters/public?limit=24&sort=recent`).then((r) => r.json()),
      ]);
      if (s?.ok) setStats(s.stats);
      if (f?.ok) setFeatured(f.items);
      if (b?.ok) setBridges(b.items);
      if (lt?.ok) setLetters(lt.items);
    } catch (err) {
      setError(true);
      toast({
        title: isRtl ? "تَعَذَّر تَحميل الجُسور" : "Could not load bridges",
        description: isRtl
          ? "تَحَقَّق مِن اِتِّصالك بِالإِنتَرنِت وحاوِل مَرَّة أُخرى"
          : "Check your connection and try again",
        variant: "destructive",
      });
    }
    setLoading(false);
  };

  const step2Ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetchAll();
  }, [sort, moodFilter, govFilter]);

  useEffect(() => {
    if (selectedLetter && step2Ref.current) {
      step2Ref.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selectedLetter?.id]);

  useEffect(() => {
    if (!selectedLetter) {
      setSuggestions([]);
      setSelectedVoice(null);
      return;
    }
    setLoadingSuggestions(true);
    setSelectedVoice(null);
    fetch(`${API_BASE}/bridges/public/suggest/by-letter/${selectedLetter.id}`)
      .then((r) => r.json())
      .then((j) => {
        if (j?.ok) setSuggestions(j.suggestions ?? []);
      })
      .catch(() => {})
      .finally(() => setLoadingSuggestions(false));
  }, [selectedLetter]);

  const buildBridge = async () => {
    if (!selectedLetter || !selectedVoice) return;
    setSubmitting(true);
    try {
      const r = await fetch(`${API_BASE}/bridges/public`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          letterId: selectedLetter.id,
          voiceId: selectedVoice.id,
          noteLanguage,
          noteAr: noteAr.trim(),
          noteEn: noteEn.trim(),
        }),
      });
      const j = await r.json();
      if (j?.ok && j.alreadyBridged) {
        toast({
          title: isRtl ? "تَمّ بِناء هذا الجِسر سابِقًا" : "Bridge already built",
        });
        resetWizard();
      } else if (j?.ok) {
        toast({
          title: isRtl
            ? "تَمّ بِناء الجِسر — قَيد المُراجَعة"
            : "Bridge built — pending review",
          description: isRtl
            ? "سَيَظهَر بَعد اعتِمادِه مِن فَريق التَوثيق"
            : "It will appear after our verification team approves it",
        });
        resetWizard();
        fetchAll();
      } else {
        toast({
          variant: "destructive",
          title: isRtl ? (j?.error_ar ?? "فَشَل البِناء") : (j?.error ?? "Build failed"),
        });
      }
    } catch {
      toast({
        variant: "destructive",
        title: isRtl ? "خَطأ في الشَبَكة" : "Network error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const resetWizard = () => {
    setSelectedLetter(null);
    setSelectedVoice(null);
    setNoteAr("");
    setNoteEn("");
    setNoteLanguage("none");
  };

  const arrow = isRtl ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />;
  const govEntries = useMemo<Governorate[]>(
    () => ["north_gaza", "gaza_city", "deir_al_balah", "khan_younis", "rafah"],
    [],
  );
  const moodEntries = useMemo<Mood[]>(
    () => ["hope", "grief", "urgency", "gratitude", "prayer"],
    [],
  );

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen flex flex-col bg-gradient-to-br from-rose-50 via-white to-emerald-50 dark:from-rose-950/40 dark:via-slate-950 dark:to-emerald-950/40"
    >
      <Navbar />
      <main id="main-content" className="flex-1">
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-rose-500/10 via-amber-400/10 to-emerald-500/10 dark:from-rose-700/20 dark:via-amber-600/10 dark:to-emerald-700/20" />
        <div className="relative max-w-6xl mx-auto px-4 pt-20 pb-14 text-center">
          <Badge className="bg-gradient-to-r from-rose-500 to-emerald-600 text-white border-0 mb-5 px-3 py-1.5 text-xs">
            <Sparkles className="h-3 w-3 me-1" />
            {isRtl ? "المَوجة الثامِنة عَشَرة • جِسر التَلاقي" : "Wave 9 • Solidarity Bridge"}
          </Badge>
          <h1 className="text-display-2 text-balance bg-gradient-to-r from-rose-600 via-amber-500 to-emerald-600 dark:from-rose-300 dark:via-amber-200 dark:to-emerald-300 bg-clip-text text-transparent">
            {isRtl ? "جِسر التَضامُن" : "Bridge of Solidarity"}
          </h1>
          <p className="mt-4 text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {isRtl
              ? "رِسالة مِن العالَم تُلاقي صَوتًا مِن غَزّة. اِختَر، تَأَمَّل، اِبنِ جِسرًا — يَظهَر هُنا لِيَراه الجَميع."
              : "A letter from the world meets a voice from Gaza. Choose, reflect, build a bridge — it appears here for all to see."}
          </p>

          {stats && (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
              <Badge className="bg-white/80 dark:bg-slate-900/60 text-foreground border border-rose-200 dark:border-rose-900/50 px-3 py-1.5">
                <HandHeart className="h-3.5 w-3.5 me-1.5 text-rose-600" />
                {isRtl ? "جِسر مَبنيّ" : "bridges built"}: <b className="ms-1 tabular-nums">{stats.totalApproved}</b>
              </Badge>
              <Badge className="bg-white/80 dark:bg-slate-900/60 text-foreground border border-amber-200 dark:border-amber-900/50 px-3 py-1.5">
                <Sparkles className="h-3.5 w-3.5 me-1.5 text-amber-600" />
                {isRtl ? "اليَوم" : "today"}: <b className="ms-1 tabular-nums">{stats.approvedToday}</b>
              </Badge>
              <Badge className="bg-white/80 dark:bg-slate-900/60 text-foreground border border-emerald-200 dark:border-emerald-900/50 px-3 py-1.5">
                <Globe2 className="h-3.5 w-3.5 me-1.5 text-emerald-600" />
                {isRtl ? "دَوْلة شارَكَت" : "countries"}: <b className="ms-1 tabular-nums">{stats.topCountries.length}</b>
              </Badge>
              <Badge className="bg-white/80 dark:bg-slate-900/60 text-foreground border border-teal-200 dark:border-teal-900/50 px-3 py-1.5">
                <MapPin className="h-3.5 w-3.5 me-1.5 text-teal-600" />
                {isRtl ? "مُحافَظات" : "governorates"}: <b className="ms-1 tabular-nums">{stats.governorateCounts.length}</b>
              </Badge>
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-center gap-2 text-sm">
            <Link href="/letters-to-gaza">
              <Button variant="outline" size="sm" className="border-rose-300 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 gap-1">
                <Mail className="h-4 w-4" />
                {isRtl ? "اُكتُب رِسالة إلى غَزّة" : "Write a Letter"}
              </Button>
            </Link>
            <span className="text-muted-foreground">·</span>
            <Link href="/voices-from-gaza">
              <Button variant="outline" size="sm" className="border-emerald-300 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 gap-1">
                <Quote className="h-4 w-4" />
                {isRtl ? "اِسمَع صَوتًا مِن غَزّة" : "Hear a Voice"}
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* WIZARD: 3-STEP BRIDGE BUILDER */}
      <section className="max-w-6xl mx-auto px-4 pb-12">
        <Card className="overflow-hidden shadow-xl border-0 bg-gradient-to-br from-white via-rose-50/50 to-emerald-50/50 dark:from-slate-900 dark:via-rose-950/20 dark:to-emerald-950/20">
          <div className="px-6 py-4 bg-gradient-to-r from-rose-100/80 via-amber-100/80 to-emerald-100/80 dark:from-rose-900/30 dark:via-amber-900/20 dark:to-emerald-900/30 border-b border-border/50">
            <h2 className="text-lg md:text-xl font-bold flex items-center gap-2">
              <HandHeart className="h-5 w-5 text-rose-600" />
              {isRtl ? "اِبنِ جِسرَك" : "Build your bridge"}
            </h2>
            <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
              {isRtl
                ? "ثَلاث خَطَوات: اِختَر رِسالة، اِختَر صَوتًا يُلائِمها، أَضِف تَأَمُّلًا (اِختياريّ)."
                : "Three steps: pick a letter, pick a voice that fits, optionally add a reflection."}
            </p>
          </div>

          {/* STEP 1 */}
          <div className="p-5 border-b border-border/50">
            <div className="flex items-center gap-2 mb-3">
              <Badge className="bg-rose-600 text-white border-0">1</Badge>
              <h3 className="font-semibold text-sm">
                {isRtl ? "اِختَر رِسالة مِن العالَم" : "Pick a letter from the world"}
              </h3>
              {selectedLetter && (
                <Button size="sm" variant="ghost" onClick={resetWizard} className="ms-auto text-xs h-7">
                  {isRtl ? "إعادة" : "Reset"}
                </Button>
              )}
            </div>
            {selectedLetter ? (
              <Card className="p-4 border-2 border-rose-300 bg-rose-50/50 dark:bg-rose-950/20" data-testid="selected-letter">
                <div className="text-xs text-muted-foreground mb-1.5">
                  <Mail className="inline h-3 w-3 me-1" />
                  {selectedLetter.authorName || (isRtl ? "مَجهول" : "Anonymous")} · {selectedLetter.authorCountry}
                </div>
                <p className="text-sm whitespace-pre-wrap line-clamp-4">
                  {isRtl ? selectedLetter.messageAr || selectedLetter.messageEn : selectedLetter.messageEn || selectedLetter.messageAr}
                </p>
              </Card>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-72 overflow-y-auto p-1">
                {letters.slice(0, 12).map((l) => (
                  <button
                    key={l.id}
                    onClick={() => setSelectedLetter(l)}
                    className="text-start p-3 rounded-lg border border-border hover:border-rose-400 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 transition-colors group"
                    data-testid={`pick-letter-${l.id}`}
                  >
                    <div className="text-[10px] text-muted-foreground mb-1 flex items-center gap-1">
                      <Globe2 className="h-3 w-3" />
                      {l.authorCountry || "—"}
                    </div>
                    <p className="text-xs line-clamp-3 leading-relaxed">
                      {isRtl ? l.messageAr || l.messageEn : l.messageEn || l.messageAr}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* STEP 2 */}
          {selectedLetter && (
            <div ref={step2Ref} className="p-5 border-b border-border/50">
              <div className="flex items-center gap-2 mb-3">
                <Badge className="bg-emerald-600 text-white border-0">2</Badge>
                <h3 className="font-semibold text-sm">
                  {isRtl ? "اِختَر صَوتًا مِن غَزّة يُلاقي رِسالَتَك" : "Pick a voice from Gaza to meet your letter"}
                </h3>
              </div>
              {loadingSuggestions ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : suggestions.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  {isRtl ? "لا تُوجَد أَصوات مُتاحة الآن." : "No voices available right now."}
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto p-1">
                  {suggestions.map((v) => {
                    const picked = selectedVoice?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        onClick={() => setSelectedVoice(v)}
                        className={`text-start p-3 rounded-lg border-2 transition-all ${
                          picked
                            ? `border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 ring-2 ${MOOD_RING[v.mood]}`
                            : "border-border hover:border-emerald-400 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                        }`}
                        data-testid={`pick-voice-${v.id}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                          <Badge variant="outline" className="text-[9px] border-emerald-300">
                            <MapPin className="h-2.5 w-2.5 me-0.5" />
                            {isRtl ? GOV_LABEL_AR[v.governorate] : GOV_LABEL_EN[v.governorate]}
                          </Badge>
                          <Badge variant="outline" className="text-[9px] border-amber-300">
                            {isRtl ? MOOD_LABEL_AR[v.mood] : MOOD_LABEL_EN[v.mood]}
                          </Badge>
                          {picked && <Check className="h-3.5 w-3.5 text-emerald-600 ms-auto" />}
                        </div>
                        <p className="text-xs line-clamp-3 leading-relaxed">
                          {isRtl ? v.bodyAr || v.bodyEn : v.bodyEn || v.bodyAr}
                        </p>
                        <div className="text-[10px] text-muted-foreground mt-1.5 truncate">
                          {isRtl ? v.authorOrgAr : v.authorOrgEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* STEP 3 */}
          {selectedLetter && selectedVoice && (
            <div className="p-5">
              <div className="flex items-center gap-2 mb-3">
                <Badge className="bg-amber-500 text-white border-0">3</Badge>
                <h3 className="font-semibold text-sm">
                  {isRtl ? "أَضِف تَأَمُّلًا قَصيرًا (اِختياريّ)" : "Add a short reflection (optional)"}
                </h3>
              </div>
              <div className="flex gap-2 mb-3 text-xs flex-wrap">
                {(["none", "ar", "en", "both"] as const).map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setNoteLanguage(opt)}
                    className={`px-3 py-1 rounded-full border transition-colors ${
                      noteLanguage === opt
                        ? "bg-amber-500 text-white border-amber-500"
                        : "border-border text-muted-foreground hover:border-amber-300"
                    }`}
                    data-testid={`note-lang-${opt}`}
                  >
                    {opt === "none"
                      ? isRtl ? "بِلا تَأَمُّل" : "No note"
                      : opt === "ar"
                        ? isRtl ? "عَرَبي" : "Arabic"
                        : opt === "en"
                          ? isRtl ? "إنجليزي" : "English"
                          : isRtl ? "كِلاهُما" : "Both"}
                  </button>
                ))}
              </div>
              {(noteLanguage === "ar" || noteLanguage === "both") && (
                <Textarea
                  value={noteAr}
                  onChange={(e) => setNoteAr(e.target.value.slice(0, 300))}
                  rows={2}
                  dir="rtl"
                  placeholder={isRtl ? "اِكتُب تَأَمُّلَك بِالعَرَبيّة (٦–٣٠٠ حَرف)..." : "Write your reflection in Arabic (6–300)..."}
                  className="mb-2"
                  data-testid="note-ar"
                />
              )}
              {(noteLanguage === "en" || noteLanguage === "both") && (
                <Textarea
                  value={noteEn}
                  onChange={(e) => setNoteEn(e.target.value.slice(0, 300))}
                  rows={2}
                  dir="ltr"
                  placeholder="Write your reflection in English (6–300)..."
                  className="mb-2"
                  data-testid="note-en"
                />
              )}
              <Button
                onClick={buildBridge}
                disabled={submitting}
                className="w-full sm:w-auto bg-gradient-to-r from-rose-600 via-amber-500 to-emerald-600 hover:from-rose-700 hover:via-amber-600 hover:to-emerald-700 text-white border-0 gap-2 mt-2"
                data-testid="build-bridge"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <HandHeart className="h-4 w-4" />}
                {isRtl ? "اِبنِ الجِسر" : "Build the bridge"}
              </Button>
            </div>
          )}
        </Card>
      </section>

      {/* FEATURED BRIDGES */}
      {featured.length > 0 && (
        <section className="max-w-6xl mx-auto px-4 pb-10">
          <div className="flex items-center gap-2 mb-4">
            <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
            <h2 className="text-xl font-bold">
              {isRtl ? "جُسور مُمَيَّزة" : "Featured bridges"}
            </h2>
          </div>
          <div className="grid lg:grid-cols-3 gap-4">
            {featured.map((b) => (
              <BridgeCard key={b.id} bridge={b} isRtl={isRtl} prominent />
            ))}
          </div>
        </section>
      )}

      {/* WALL */}
      <section className="max-w-6xl mx-auto px-4 pb-20">
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <HandHeart className="h-5 w-5 text-rose-600" />
            {isRtl ? "جِدار التَلاقي" : "The Wall of Meeting"}
          </h2>
          <div className="ms-auto flex gap-1">
            <button
              onClick={() => setSort("recent")}
              className={`text-xs px-3 py-1 rounded-full border transition-colors ${
                sort === "recent"
                  ? "bg-foreground text-background border-foreground"
                  : "border-border text-muted-foreground"
              }`}
              data-testid="sort-recent"
            >
              {isRtl ? "الأَحدَث" : "Recent"}
            </button>
            <button
              onClick={() => setSort("featured")}
              className={`text-xs px-3 py-1 rounded-full border transition-colors ${
                sort === "featured"
                  ? "bg-foreground text-background border-foreground"
                  : "border-border text-muted-foreground"
              }`}
              data-testid="sort-featured"
            >
              {isRtl ? "المُمَيَّزة" : "Featured"}
            </button>
          </div>
        </div>

        {/* Filter chips */}
        <div className="flex gap-1.5 mb-3 flex-wrap items-center text-xs">
          <span className="text-muted-foreground">{isRtl ? "الإحساس:" : "Feeling:"}</span>
          <button
            onClick={() => setMoodFilter(null)}
            className={`px-2.5 py-0.5 rounded-full border ${moodFilter === null ? "bg-foreground text-background border-foreground" : "border-border"}`}
            data-testid="mood-all"
          >
            {isRtl ? "كُلّ" : "All"}
          </button>
          {moodEntries.map((m) => (
            <button
              key={m}
              onClick={() => setMoodFilter(moodFilter === m ? null : m)}
              className={`px-2.5 py-0.5 rounded-full border ${moodFilter === m ? "bg-amber-500 text-white border-amber-500" : "border-border"}`}
              data-testid={`mood-${m}`}
            >
              {isRtl ? MOOD_LABEL_AR[m] : MOOD_LABEL_EN[m]}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 mb-6 flex-wrap items-center text-xs">
          <span className="text-muted-foreground">{isRtl ? "المُحافَظة:" : "Governorate:"}</span>
          <button
            onClick={() => setGovFilter(null)}
            className={`px-2.5 py-0.5 rounded-full border ${govFilter === null ? "bg-foreground text-background border-foreground" : "border-border"}`}
            data-testid="gov-all"
          >
            {isRtl ? "كُلّ" : "All"}
          </button>
          {govEntries.map((g) => (
            <button
              key={g}
              onClick={() => setGovFilter(govFilter === g ? null : g)}
              className={`px-2.5 py-0.5 rounded-full border ${govFilter === g ? "bg-emerald-600 text-white border-emerald-600" : "border-border"}`}
              data-testid={`gov-${g}`}
            >
              {isRtl ? GOV_LABEL_AR[g] : GOV_LABEL_EN[g]}
            </button>
          ))}
        </div>

        <DataState
          isLoading={loading}
          isError={error}
          onRetry={() => fetchAll()}
          icon={HandHeart}
        >
          {bridges.length === 0 ? (
            <Card className="p-12 text-center">
              <HandHeart className="h-12 w-12 mx-auto text-muted-foreground/40 mb-3" />
              <p className="text-muted-foreground">
                {isRtl
                  ? "لا تُوجَد جُسور بَعد بِهذا الفِلتَر — كُن أَوّل مَن يَبني واحِدًا."
                  : "No bridges yet with this filter — be the first to build one."}
              </p>
            </Card>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {bridges.map((b) => (
                <BridgeCard key={b.id} bridge={b} isRtl={isRtl} />
              ))}
            </div>
          )}
        </DataState>

        <div className="text-center mt-12 pt-8 border-t border-border/40">
          <p className="text-sm text-muted-foreground">
            {isRtl ? "تُريد أَن تَبني جِسرًا آخَر؟" : "Want to build another bridge?"}
          </p>
          <div className="mt-3 flex justify-center gap-2 flex-wrap">
            <Link href="/letters-to-gaza">
              <Button size="sm" className="bg-rose-600 hover:bg-rose-700 gap-1.5">
                <Mail className="h-4 w-4" /> {isRtl ? "رِسالة جَديدة" : "New letter"}
              </Button>
            </Link>
            <Link href="/voices-from-gaza">
              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 gap-1.5">
                <Quote className="h-4 w-4" /> {isRtl ? "اِسمَع المَزيد" : "Hear more"}
              </Button>
            </Link>
          </div>
        </div>
      </section>
      </main>
      <Footer />
    </div>
  );
}

function BridgeCard({
  bridge: b,
  isRtl,
  prominent,
}: {
  bridge: Bridge;
  isRtl: boolean;
  prominent?: boolean;
}) {
  const arrow = isRtl ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />;
  const showAr = isRtl;
  const letterText = showAr
    ? b.letter.messageAr || b.letter.messageEn
    : b.letter.messageEn || b.letter.messageAr;
  const voiceText = showAr ? b.voice.bodyAr || b.voice.bodyEn : b.voice.bodyEn || b.voice.bodyAr;
  const noteText = showAr ? b.noteAr || b.noteEn : b.noteEn || b.noteAr;

  return (
    <Card
      className={`overflow-hidden border-0 shadow-lg ${
        prominent ? "ring-2 ring-amber-300" : ""
      }`}
      data-testid={`bridge-card-${b.id}`}
    >
      {b.featured && (
        <div className="bg-gradient-to-r from-amber-100 to-amber-50 dark:from-amber-900/40 dark:to-amber-950/30 px-3 py-1 text-[10px] font-medium text-amber-900 dark:text-amber-200 flex items-center gap-1">
          <Star className="h-2.5 w-2.5 fill-amber-500" />
          {isRtl ? "مُمَيَّز" : "Featured"}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-y sm:divide-y-0 divide-border/40">
        {/* LETTER SIDE */}
        <div className="p-4 bg-gradient-to-br from-rose-50 to-amber-50 dark:from-rose-950/30 dark:to-amber-950/20">
          <div className="text-[10px] font-medium text-rose-700 dark:text-rose-300 uppercase tracking-wide mb-1.5 flex items-center gap-1">
            <Mail className="h-3 w-3" />
            {isRtl ? "رِسالة" : "Letter"}
          </div>
          <div className="text-[10px] text-muted-foreground mb-2">
            <Globe2 className="inline h-2.5 w-2.5 me-1" />
            {b.letter.authorName || (isRtl ? "مَجهول" : "Anonymous")} · {b.letter.authorCountry}
          </div>
          <p className="text-xs leading-relaxed line-clamp-5 whitespace-pre-wrap">{letterText}</p>
        </div>
        {/* VOICE SIDE */}
        <div className="p-4 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20">
          <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 uppercase tracking-wide mb-1.5 flex items-center gap-1">
            <Quote className="h-3 w-3" />
            {isRtl ? "صَوت مِن غَزّة" : "Voice from Gaza"}
          </div>
          <div className="text-[10px] text-muted-foreground mb-2 flex flex-wrap gap-1">
            <span>
              <MapPin className="inline h-2.5 w-2.5 me-1" />
              {isRtl ? GOV_LABEL_AR[b.voice.governorate] : GOV_LABEL_EN[b.voice.governorate]}
            </span>
            <span>·</span>
            <span>{isRtl ? MOOD_LABEL_AR[b.voice.mood] : MOOD_LABEL_EN[b.voice.mood]}</span>
          </div>
          <p className="text-xs leading-relaxed line-clamp-5 whitespace-pre-wrap">{voiceText}</p>
        </div>
      </div>
      {/* BRIDGE ICON DIVIDER */}
      <div className="relative h-px bg-gradient-to-r from-rose-200 via-amber-300 to-emerald-200 dark:from-rose-800 dark:via-amber-700 dark:to-emerald-800">
        <div className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 bg-background border-2 border-amber-300 rounded-full p-1.5">
          <HandHeart className="h-3 w-3 text-amber-600" />
        </div>
      </div>
      {/* REFLECTION + META */}
      {noteText && (
        <div className="px-4 py-3 bg-amber-50/60 dark:bg-amber-950/20 border-t border-amber-100 dark:border-amber-900/40">
          <div className="text-[10px] font-medium text-amber-800 dark:text-amber-200 uppercase mb-1 flex items-center gap-1">
            <Languages className="h-3 w-3" />
            {isRtl ? "تَأَمُّل بانٍ الجِسر" : "Bridge-builder's reflection"}
          </div>
          <p
            className="text-xs italic text-foreground/80 whitespace-pre-wrap"
            dir={showAr ? "rtl" : "ltr"}
          >
            "{noteText}"
          </p>
        </div>
      )}
      <div className="px-4 py-2 text-[10px] text-muted-foreground tabular-nums border-t border-border/30 flex items-center justify-between">
        <span>{new Date(b.createdAt).toLocaleString(isRtl ? "ar-EG" : "en-GB")}</span>
        <span className="flex items-center gap-1 text-rose-600">
          {arrow}
          <Heart className="h-3 w-3 fill-rose-500" />
          {arrow}
        </span>
      </div>
    </Card>
  );
}
