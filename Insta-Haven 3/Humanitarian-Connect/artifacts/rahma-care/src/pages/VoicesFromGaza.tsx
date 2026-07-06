import { useCallback, useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  MapPin,
  Eye,
  Sparkles,
  Star,
  Quote,
  HeartHandshake,
  Flame,
  Leaf,
  Heart,
  Hand,
  Languages,
  MessageSquare,
} from "lucide-react";

import { DataState } from "@/components/ui/data-state";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Lang = "ar" | "en" | "both";
type Mood = "hope" | "grief" | "urgency" | "gratitude" | "prayer";
type Governorate =
  | "north_gaza"
  | "gaza_city"
  | "deir_al_balah"
  | "khan_younis"
  | "rafah";

interface VoicePublic {
  id: string;
  authorDisplayName: string;
  authorOrgAr: string;
  authorOrgEn: string;
  governorate: Governorate;
  mood: Mood;
  language: Lang;
  bodyAr: string;
  bodyEn: string;
  viewCount: number;
  featured: boolean;
  createdAt: string;
}

interface VoicesStats {
  totalApproved: number;
  totalViews: number;
  governorates: number;
  approvedToday: number;
  moodCounts: Record<Mood, number>;
}

const MOODS: Mood[] = ["hope", "grief", "urgency", "gratitude", "prayer"];
const GOVS: Governorate[] = [
  "north_gaza",
  "gaza_city",
  "deir_al_balah",
  "khan_younis",
  "rafah",
];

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

const MOOD_ICON: Record<Mood, React.ComponentType<{ className?: string }>> = {
  hope: Sparkles,
  grief: Heart,
  urgency: Flame,
  gratitude: HeartHandshake,
  prayer: Hand,
};

const MOOD_RING: Record<Mood, string> = {
  hope: "ring-amber-300/60",
  grief: "ring-slate-400/60",
  urgency: "ring-rose-400/70",
  gratitude: "ring-emerald-300/60",
  prayer: "ring-indigo-300/60",
};

const MOOD_BADGE: Record<Mood, string> = {
  hope: "bg-amber-100 text-amber-900 border-amber-300",
  grief: "bg-slate-100 text-slate-800 border-slate-300",
  urgency: "bg-rose-100 text-rose-900 border-rose-300",
  gratitude: "bg-emerald-100 text-emerald-900 border-emerald-300",
  prayer: "bg-indigo-100 text-indigo-900 border-indigo-300",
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

function timeAgo(iso: string, isRtl: boolean): string {
  const d = new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - d);
  const m = Math.floor(diff / 60000);
  if (m < 1) return isRtl ? "الآن" : "just now";
  if (m < 60) return isRtl ? `قبل ${m} د` : `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return isRtl ? `قبل ${h} س` : `${h}h ago`;
  const d2 = Math.floor(h / 24);
  return isRtl ? `قبل ${d2} ي` : `${d2}d ago`;
}

function pickBody(v: VoicePublic, isRtl: boolean): string {
  if (v.language === "ar") return v.bodyAr;
  if (v.language === "en") return v.bodyEn;
  return isRtl ? v.bodyAr : v.bodyEn;
}

function altBody(v: VoicePublic, isRtl: boolean): string | null {
  if (v.language !== "both") return null;
  return isRtl ? v.bodyEn : v.bodyAr;
}

export default function VoicesFromGaza() {
  const { setLanguage, isRtl } = useLanguage();
  const { toast } = useToast();

  const [items, setItems] = useState<VoicePublic[]>([]);
  const [featured, setFeatured] = useState<VoicePublic[]>([]);
  const [stats, setStats] = useState<VoicesStats | null>(null);
  const [govCounts, setGovCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [moodFilter, setMoodFilter] = useState<Mood | "">("");
  const [govFilter, setGovFilter] = useState<Governorate | "">("");
  const [sort, setSort] = useState<"recent" | "views" | "featured">("recent");
  const [showAlt, setShowAlt] = useState<Record<string, boolean>>({});

  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (moodFilter) p.set("mood", moodFilter);
    if (govFilter) p.set("governorate", govFilter);
    p.set("sort", sort);
    p.set("limit", "60");
    return p;
  }, [moodFilter, govFilter, sort]);

  const load = useCallback(
    (signal?: { cancelled: boolean }) => {
      setLoading(true);
      setError(false);
      return Promise.all([
        fetch(`${API_BASE}/voices/public?${params.toString()}`).then((r) => r.json()),
        fetch(`${API_BASE}/voices/public/stats`).then((r) => r.json()),
        fetch(`${API_BASE}/voices/public/featured`).then((r) => r.json()),
        fetch(`${API_BASE}/voices/public/governorates`).then((r) => r.json()),
      ])
        .then(([listRes, statsRes, featRes, govRes]) => {
          if (signal?.cancelled) return;
          setItems(listRes.ok ? listRes.items : []);
          setStats(statsRes.ok ? statsRes.stats : null);
          setFeatured(featRes.ok ? featRes.items : []);
          setGovCounts(govRes.ok ? govRes.governorates : {});
        })
        .catch(() => {
          if (signal?.cancelled) return;
          setError(true);
          toast({
            title: isRtl ? "تَعَذَّر التَحميل" : "Failed to load",
            variant: "destructive",
          });
        })
        .finally(() => {
          if (!signal?.cancelled) setLoading(false);
        });
    },
    [params, toast, isRtl],
  );

  useEffect(() => {
    const signal = { cancelled: false };
    load(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [load]);

  return (
    <div className="min-h-screen flex flex-col bg-[#0a1628]" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      {/* HERO */}
      <header className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-950 via-teal-900 to-indigo-950" />
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 30%, rgba(16,185,129,0.4), transparent 50%), radial-gradient(circle at 80% 70%, rgba(99,102,241,0.4), transparent 50%), radial-gradient(circle at 50% 50%, rgba(20,184,166,0.3), transparent 60%)",
          }}
        />
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              "radial-gradient(2px 2px at 12% 20%, white, transparent), radial-gradient(1.5px 1.5px at 35% 60%, white, transparent), radial-gradient(2.5px 2.5px at 70% 30%, white, transparent), radial-gradient(1px 1px at 85% 80%, white, transparent), radial-gradient(2px 2px at 50% 90%, white, transparent), radial-gradient(1.5px 1.5px at 92% 15%, white, transparent), radial-gradient(2px 2px at 5% 75%, white, transparent), radial-gradient(1px 1px at 60% 50%, white, transparent)",
            backgroundSize: "100% 100%",
          }}
        />
        <div className="relative max-w-6xl mx-auto px-4 py-16 md:py-24">
          <div className="flex items-center gap-2 mb-4">
            <Badge className="bg-emerald-500/20 text-emerald-100 border-emerald-300/40 backdrop-blur-sm">
              <Leaf className="h-3 w-3 me-1" />
              {isRtl ? "جَديد — المَوجة الثامِنة" : "New — Wave 8"}
            </Badge>
          </div>
          <h1 className="text-display-1 text-balance text-white">
            {isRtl ? "أَصوات مِن غَزّة" : "Voices from Gaza"}
          </h1>
          <p className="mt-4 text-lg md:text-xl text-emerald-100/90 max-w-3xl leading-relaxed">
            {isRtl
              ? "شَهادات قَصيرة مِن أَطِبّاء وَمُعَلِّمين وَمَطابِخ شَعبيّة وَفِرَق إنقاذ داخِل غَزّة. كُلّ صَوت تَمّ التَحَقُّق مِنه قَبل النَشر."
              : "Short testimonies from doctors, teachers, community kitchens and rescue teams inside Gaza. Every voice is verified before publication."}
          </p>

          {stats && (
            <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-3">
              <StatPill
                value={stats.totalApproved.toLocaleString(isRtl ? "ar" : "en")}
                label={isRtl ? "صَوت مَنشور" : "voices live"}
                icon={<Quote className="h-4 w-4" />}
              />
              <StatPill
                value={stats.totalViews.toLocaleString(isRtl ? "ar" : "en")}
                label={isRtl ? "مَن أَصغوا" : "people listened"}
                icon={<Eye className="h-4 w-4" />}
              />
              <StatPill
                value={`${stats.governorates}/5`}
                label={isRtl ? "مُحافَظات تَتَكَلَّم" : "governorates speaking"}
                icon={<MapPin className="h-4 w-4" />}
              />
              <StatPill
                value={stats.approvedToday.toLocaleString(isRtl ? "ar" : "en")}
                label={isRtl ? "اليَوم" : "today"}
                icon={<Sparkles className="h-4 w-4" />}
              />
            </div>
          )}
        </div>
      </header>

      <main id="main-content" className="flex-1 max-w-6xl mx-auto w-full px-4 py-10 space-y-12">
        {/* FEATURED SPOTLIGHT */}
        {featured.length > 0 && (
          <section data-testid="voices-featured">
            <div className="flex items-center gap-2 mb-4">
              <Star className="h-5 w-5 text-amber-400 fill-amber-400" />
              <h2 className="text-display-3 text-balance text-white">
                {isRtl ? "أَصوات اليَوم" : "Today's Voices"}
              </h2>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              {featured.slice(0, 3).map((v) => (
                <FeaturedCard key={v.id} v={v} isRtl={isRtl} />
              ))}
            </div>
          </section>
        )}

        {/* FILTERS */}
        <section className="rounded-2xl bg-white/5 backdrop-blur-sm border border-white/10 p-4 md:p-5 space-y-4">
          <div>
            <div className="text-sm text-emerald-100/70 mb-2 font-medium">
              {isRtl ? "حَسَب الإحساس" : "By feeling"}
            </div>
            <div className="flex flex-wrap gap-2">
              <Chip
                active={moodFilter === ""}
                onClick={() => setMoodFilter("")}
                label={isRtl ? "الكُلّ" : "All"}
              />
              {MOODS.map((m) => {
                const Icon = MOOD_ICON[m];
                return (
                  <Chip
                    key={m}
                    active={moodFilter === m}
                    onClick={() => setMoodFilter(moodFilter === m ? "" : m)}
                    label={
                      <span className="inline-flex items-center gap-1.5">
                        <Icon className="h-3.5 w-3.5" />
                        {isRtl ? MOOD_LABEL_AR[m] : MOOD_LABEL_EN[m]}
                        {stats && (
                          <span className="opacity-60 text-xs">
                            ({stats.moodCounts[m] ?? 0})
                          </span>
                        )}
                      </span>
                    }
                  />
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-sm text-emerald-100/70 mb-2 font-medium">
              {isRtl ? "حَسَب المُحافَظة" : "By governorate"}
            </div>
            <div className="flex flex-wrap gap-2">
              <Chip
                active={govFilter === ""}
                onClick={() => setGovFilter("")}
                label={isRtl ? "كُلّ غَزّة" : "All Gaza"}
              />
              {GOVS.map((g) => (
                <Chip
                  key={g}
                  active={govFilter === g}
                  onClick={() => setGovFilter(govFilter === g ? "" : g)}
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {isRtl ? GOV_LABEL_AR[g] : GOV_LABEL_EN[g]}
                      <span className="opacity-60 text-xs">
                        ({govCounts[g] ?? 0})
                      </span>
                    </span>
                  }
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <span className="text-sm text-emerald-100/70 me-2">
              {isRtl ? "تَرتيب:" : "Sort:"}
            </span>
            {(["recent", "featured", "views"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSort(s)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition ${
                  sort === s
                    ? "bg-emerald-400 text-emerald-950 border-emerald-300"
                    : "bg-transparent text-emerald-100/80 border-white/20 hover:bg-white/10"
                }`}
                data-testid={`voices-sort-${s}`}
              >
                {s === "recent"
                  ? isRtl
                    ? "الأَحدَث"
                    : "Latest"
                  : s === "featured"
                    ? isRtl
                      ? "المُمَيَّزة"
                      : "Featured"
                    : isRtl
                      ? "الأَكثَر اِستِماعاً"
                      : "Most heard"}
              </button>
            ))}
            <div className="flex-1" />
            <Button
              size="sm"
              variant="ghost"
              className="text-emerald-100 hover:bg-white/10"
              onClick={() => setLanguage(isRtl ? "en" : "ar")}
              data-testid="voices-lang-toggle"
            >
              <Languages className="h-4 w-4 me-1" />
              {isRtl ? "EN" : "AR"}
            </Button>
          </div>
        </section>

        {/* VOICES LIST */}
        <section>
          <DataState
            isLoading={loading}
            isError={error}
            isEmpty={items.length === 0}
            onRetry={() => load()}
            icon={MessageSquare}
            skeletonRows={5}
            emptyTitle={isRtl ? "لا أَصوات مَنشورة بَعد" : "No voices published yet"}
            emptyDescription={
              isRtl
                ? "لا تُوجد أَصوات تُطابِق هذا الفِلتَر حاليًّا — جَرِّب تَصفية مُختَلِفة."
                : "No voices match this filter yet — try a different filter."
            }
          >
            <div className="space-y-4">
              {items.map((v) => {
                const Icon = MOOD_ICON[v.mood];
                const showingAlt = showAlt[v.id] ?? false;
                const alt = altBody(v, isRtl);
                return (
                  <article
                    key={v.id}
                    data-testid={`voice-card-${v.id}`}
                    className={`group rounded-2xl bg-white/95 backdrop-blur-sm shadow-xl ring-2 ${MOOD_RING[v.mood]} hover:shadow-2xl transition p-5 md:p-6`}
                  >
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-11 h-11 rounded-full flex items-center justify-center border ${MOOD_BADGE[v.mood]}`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900 leading-tight">
                            {v.authorDisplayName}
                          </div>
                          <div className="text-xs text-slate-600 leading-tight">
                            {isRtl ? v.authorOrgAr : v.authorOrgEn}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {v.featured && (
                          <Badge className="bg-amber-100 text-amber-900 border-amber-300">
                            <Star className="h-3 w-3 me-1 fill-amber-600" />
                            {isRtl ? "مُمَيَّز" : "Featured"}
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-xs">
                          <MapPin className="h-3 w-3 me-1" />
                          {isRtl ? GOV_LABEL_AR[v.governorate] : GOV_LABEL_EN[v.governorate]}
                        </Badge>
                      </div>
                    </div>

                    <blockquote className="relative ps-5 my-3">
                      <Quote className="absolute -start-1 top-0 h-5 w-5 text-emerald-700/30" />
                      <p
                        className="text-slate-800 text-base md:text-lg leading-relaxed whitespace-pre-wrap"
                        dir={
                          v.language === "ar"
                            ? "rtl"
                            : v.language === "en"
                              ? "ltr"
                              : isRtl
                                ? "rtl"
                                : "ltr"
                        }
                      >
                        {pickBody(v, isRtl)}
                      </p>
                      {alt && showingAlt && (
                        <p
                          className="mt-3 pt-3 border-t border-slate-200 text-slate-600 text-sm leading-relaxed whitespace-pre-wrap"
                          dir={isRtl ? "ltr" : "rtl"}
                        >
                          {alt}
                        </p>
                      )}
                    </blockquote>

                    <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-100">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5" />
                          {v.viewCount.toLocaleString(isRtl ? "ar" : "en")}
                        </span>
                        <span>{timeAgo(v.createdAt, isRtl)}</span>
                      </div>
                      {alt && (
                        <button
                          className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-medium"
                          onClick={() =>
                            setShowAlt((p) => ({ ...p, [v.id]: !showingAlt }))
                          }
                          data-testid={`voice-toggle-alt-${v.id}`}
                        >
                          <Languages className="h-3.5 w-3.5" />
                          {showingAlt
                            ? isRtl
                              ? "إخفاء التَرجَمة"
                              : "Hide translation"
                            : isRtl
                              ? "عَرض التَرجَمة"
                              : "Show translation"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </DataState>
        </section>

        {/* DUAL-LINK FOOTER STRIP */}
        <section className="rounded-2xl bg-gradient-to-r from-emerald-900/40 to-indigo-900/40 border border-white/10 p-6 md:p-8 text-center">
          <h3 className="text-xl md:text-2xl font-semibold text-white mb-2">
            {isRtl ? "وَفي الاِتِّجاه المُعاكِس..." : "And in the other direction..."}
          </h3>
          <p className="text-emerald-100/80 mb-4 max-w-2xl mx-auto">
            {isRtl
              ? "كَما تَصِل أَصوات غَزّة إلى العالَم، يَستَطيع العالَم أَن يَكتُب رِسالة إلى أَهل غَزّة."
              : "As Gaza's voices reach the world, the world can write back to Gaza."}
          </p>
          <Button
            asChild
            className="bg-white text-emerald-900 hover:bg-emerald-50"
            data-testid="voices-cta-letters"
          >
            <a href="/letters-to-gaza">
              {isRtl ? "اِكتُب رِسالة إلى غَزّة" : "Write a letter to Gaza"}
            </a>
          </Button>
        </section>
      </main>

      <Footer />
    </div>
  );
}

function StatPill({
  value,
  label,
  icon,
}: {
  value: string;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl bg-white/10 backdrop-blur-md border border-white/20 px-4 py-3 text-white">
      <div className="flex items-center gap-2 text-emerald-100/80 text-xs">
        {icon}
        {label}
      </div>
      <div className="text-2xl font-bold mt-1">{value}</div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-sm border transition ${
        active
          ? "bg-emerald-400 text-emerald-950 border-emerald-300 font-medium"
          : "bg-transparent text-emerald-100/90 border-white/20 hover:bg-white/10"
      }`}
    >
      {label}
    </button>
  );
}

function FeaturedCard({ v, isRtl }: { v: VoicePublic; isRtl: boolean }) {
  const Icon = MOOD_ICON[v.mood];
  const body = pickBody(v, isRtl);
  return (
    <a
      href="#"
      className={`block rounded-2xl bg-white/95 p-5 ring-2 ${MOOD_RING[v.mood]} hover:scale-[1.02] hover:shadow-2xl transition shadow-xl`}
    >
      <div className="flex items-center gap-2 mb-3">
        <div
          className={`w-9 h-9 rounded-full flex items-center justify-center border ${MOOD_BADGE[v.mood]}`}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-slate-900 text-sm truncate">
            {v.authorDisplayName}
          </div>
          <div className="text-xs text-slate-500 truncate">
            <MapPin className="inline h-3 w-3 me-0.5" />
            {isRtl ? GOV_LABEL_AR[v.governorate] : GOV_LABEL_EN[v.governorate]}
          </div>
        </div>
      </div>
      <p
        className="text-slate-800 text-sm leading-relaxed line-clamp-4"
        dir={
          v.language === "ar"
            ? "rtl"
            : v.language === "en"
              ? "ltr"
              : isRtl
                ? "rtl"
                : "ltr"
        }
      >
        {body}
      </p>
      <div className="flex items-center gap-2 mt-3 text-xs text-slate-500">
        <Eye className="h-3 w-3" />
        {v.viewCount.toLocaleString(isRtl ? "ar" : "en")}
      </div>
    </a>
  );
}
