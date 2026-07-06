import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Globe2, Heart, Users, MapPin, ArrowRight, ArrowLeft } from "lucide-react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Tooltip as LeafletTooltip,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type CountryAgg = { countryCode: string; pledgeCount: number; distinctNames: number };
type RecentPledge = {
  martyrId: string;
  martyrName: string;
  carrierFirstName: string;
  city: string;
  countryCode: string;
  message: string;
  createdAt: string;
};
type GlobalAgg = {
  totalPledges: number;
  distinctCountries: number;
  distinctNamesCarried: number;
  topCarried: { id: string; fullName: string; pledgeCount: number }[];
};

const COUNTRY_GEO: Record<
  string,
  { ar: string; en: string; lat: number; lon: number; flag: string }
> = {
  PS: { ar: "فلسطين", en: "Palestine", lat: 31.95, lon: 35.23, flag: "🇵🇸" },
  JO: { ar: "الأردن", en: "Jordan", lat: 31.95, lon: 35.93, flag: "🇯🇴" },
  EG: { ar: "مصر", en: "Egypt", lat: 30.04, lon: 31.24, flag: "🇪🇬" },
  LB: { ar: "لبنان", en: "Lebanon", lat: 33.89, lon: 35.5, flag: "🇱🇧" },
  SY: { ar: "سوريا", en: "Syria", lat: 33.51, lon: 36.28, flag: "🇸🇾" },
  IQ: { ar: "العراق", en: "Iraq", lat: 33.32, lon: 44.36, flag: "🇮🇶" },
  SA: { ar: "السعودية", en: "Saudi Arabia", lat: 24.71, lon: 46.67, flag: "🇸🇦" },
  AE: { ar: "الإمارات", en: "United Arab Emirates", lat: 24.45, lon: 54.39, flag: "🇦🇪" },
  QA: { ar: "قطر", en: "Qatar", lat: 25.28, lon: 51.52, flag: "🇶🇦" },
  KW: { ar: "الكويت", en: "Kuwait", lat: 29.37, lon: 47.97, flag: "🇰🇼" },
  OM: { ar: "عُمان", en: "Oman", lat: 23.58, lon: 58.4, flag: "🇴🇲" },
  BH: { ar: "البحرين", en: "Bahrain", lat: 26.22, lon: 50.58, flag: "🇧🇭" },
  YE: { ar: "اليمن", en: "Yemen", lat: 15.36, lon: 44.19, flag: "🇾🇪" },
  TR: { ar: "تركيا", en: "Türkiye", lat: 39.92, lon: 32.85, flag: "🇹🇷" },
  MA: { ar: "المغرب", en: "Morocco", lat: 34.02, lon: -6.83, flag: "🇲🇦" },
  DZ: { ar: "الجزائر", en: "Algeria", lat: 36.75, lon: 3.04, flag: "🇩🇿" },
  TN: { ar: "تونس", en: "Tunisia", lat: 36.81, lon: 10.18, flag: "🇹🇳" },
  LY: { ar: "ليبيا", en: "Libya", lat: 32.89, lon: 13.18, flag: "🇱🇾" },
  SD: { ar: "السودان", en: "Sudan", lat: 15.5, lon: 32.56, flag: "🇸🇩" },
  MY: { ar: "ماليزيا", en: "Malaysia", lat: 3.14, lon: 101.69, flag: "🇲🇾" },
  ID: { ar: "إندونيسيا", en: "Indonesia", lat: -6.21, lon: 106.85, flag: "🇮🇩" },
  PK: { ar: "باكستان", en: "Pakistan", lat: 33.69, lon: 73.05, flag: "🇵🇰" },
  BD: { ar: "بنغلاديش", en: "Bangladesh", lat: 23.81, lon: 90.41, flag: "🇧🇩" },
  IN: { ar: "الهند", en: "India", lat: 28.61, lon: 77.21, flag: "🇮🇳" },
  ZA: { ar: "جنوب أفريقيا", en: "South Africa", lat: -25.75, lon: 28.19, flag: "🇿🇦" },
  GB: { ar: "المملكة المتحدة", en: "United Kingdom", lat: 51.51, lon: -0.13, flag: "🇬🇧" },
  IE: { ar: "أيرلندا", en: "Ireland", lat: 53.35, lon: -6.26, flag: "🇮🇪" },
  FR: { ar: "فرنسا", en: "France", lat: 48.86, lon: 2.35, flag: "🇫🇷" },
  DE: { ar: "ألمانيا", en: "Germany", lat: 52.52, lon: 13.41, flag: "🇩🇪" },
  NL: { ar: "هولندا", en: "Netherlands", lat: 52.37, lon: 4.9, flag: "🇳🇱" },
  BE: { ar: "بلجيكا", en: "Belgium", lat: 50.85, lon: 4.35, flag: "🇧🇪" },
  ES: { ar: "إسبانيا", en: "Spain", lat: 40.42, lon: -3.7, flag: "🇪🇸" },
  IT: { ar: "إيطاليا", en: "Italy", lat: 41.9, lon: 12.5, flag: "🇮🇹" },
  PT: { ar: "البرتغال", en: "Portugal", lat: 38.72, lon: -9.14, flag: "🇵🇹" },
  NO: { ar: "النرويج", en: "Norway", lat: 59.91, lon: 10.75, flag: "🇳🇴" },
  SE: { ar: "السويد", en: "Sweden", lat: 59.33, lon: 18.07, flag: "🇸🇪" },
  DK: { ar: "الدنمارك", en: "Denmark", lat: 55.68, lon: 12.57, flag: "🇩🇰" },
  FI: { ar: "فنلندا", en: "Finland", lat: 60.17, lon: 24.94, flag: "🇫🇮" },
  CH: { ar: "سويسرا", en: "Switzerland", lat: 46.95, lon: 7.45, flag: "🇨🇭" },
  AT: { ar: "النمسا", en: "Austria", lat: 48.21, lon: 16.37, flag: "🇦🇹" },
  PL: { ar: "بولندا", en: "Poland", lat: 52.23, lon: 21.01, flag: "🇵🇱" },
  GR: { ar: "اليونان", en: "Greece", lat: 37.98, lon: 23.73, flag: "🇬🇷" },
  RU: { ar: "روسيا", en: "Russia", lat: 55.75, lon: 37.62, flag: "🇷🇺" },
  UA: { ar: "أوكرانيا", en: "Ukraine", lat: 50.45, lon: 30.52, flag: "🇺🇦" },
  US: { ar: "الولايات المتحدة", en: "United States", lat: 38.9, lon: -77.04, flag: "🇺🇸" },
  CA: { ar: "كندا", en: "Canada", lat: 45.42, lon: -75.7, flag: "🇨🇦" },
  MX: { ar: "المكسيك", en: "Mexico", lat: 19.43, lon: -99.13, flag: "🇲🇽" },
  BR: { ar: "البرازيل", en: "Brazil", lat: -15.79, lon: -47.88, flag: "🇧🇷" },
  AR: { ar: "الأرجنتين", en: "Argentina", lat: -34.6, lon: -58.38, flag: "🇦🇷" },
  CL: { ar: "تشيلي", en: "Chile", lat: -33.45, lon: -70.66, flag: "🇨🇱" },
  CO: { ar: "كولومبيا", en: "Colombia", lat: 4.71, lon: -74.07, flag: "🇨🇴" },
  AU: { ar: "أستراليا", en: "Australia", lat: -35.28, lon: 149.13, flag: "🇦🇺" },
  NZ: { ar: "نيوزيلندا", en: "New Zealand", lat: -41.29, lon: 174.78, flag: "🇳🇿" },
  JP: { ar: "اليابان", en: "Japan", lat: 35.68, lon: 139.76, flag: "🇯🇵" },
  KR: { ar: "كوريا الجنوبية", en: "South Korea", lat: 37.57, lon: 126.98, flag: "🇰🇷" },
  CN: { ar: "الصين", en: "China", lat: 39.9, lon: 116.41, flag: "🇨🇳" },
  TH: { ar: "تايلاند", en: "Thailand", lat: 13.76, lon: 100.5, flag: "🇹🇭" },
  PH: { ar: "الفلبين", en: "Philippines", lat: 14.6, lon: 120.98, flag: "🇵🇭" },
  VN: { ar: "فيتنام", en: "Vietnam", lat: 21.03, lon: 105.85, flag: "🇻🇳" },
  SG: { ar: "سنغافورة", en: "Singapore", lat: 1.35, lon: 103.82, flag: "🇸🇬" },
  IR: { ar: "إيران", en: "Iran", lat: 35.7, lon: 51.42, flag: "🇮🇷" },
  AF: { ar: "أفغانستان", en: "Afghanistan", lat: 34.53, lon: 69.17, flag: "🇦🇫" },
};

function countryName(code: string, isRtl: boolean): string {
  if (!code || code === "??") return isRtl ? "بلد لم يُذكر" : "Unspecified";
  const m = COUNTRY_GEO[code];
  if (!m) return code;
  return isRtl ? m.ar : m.en;
}

function countryFlag(code: string): string {
  return COUNTRY_GEO[code]?.flag ?? "🌍";
}

function relativeTime(iso: string, isRtl: boolean): string {
  const d = new Date(iso).getTime();
  const diff = Date.now() - d;
  const sec = Math.max(1, Math.floor(diff / 1000));
  if (sec < 60) return isRtl ? `قبل ${sec} ثانية` : `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return isRtl ? `قبل ${min} دقيقة` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return isRtl ? `قبل ${hr} ساعة` : `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return isRtl ? `قبل ${day} يوم` : `${day}d ago`;
  return new Date(iso).toLocaleDateString(isRtl ? "ar-EG" : "en-US");
}

function formatNum(n: number, isRtl: boolean): string {
  return n.toLocaleString(isRtl ? "ar-EG" : "en-US");
}

export default function Carriers() {
  const { isRtl } = useLanguage();
  const [agg, setAgg] = useState<GlobalAgg | null>(null);
  const [byCountry, setByCountry] = useState<CountryAgg[]>([]);
  const [recent, setRecent] = useState<RecentPledge[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [aggRes, byCountryRes, recentRes] = await Promise.all([
          fetch(`${API_BASE}/martyrs/aggregate/pledges`),
          fetch(`${API_BASE}/martyrs/aggregate/pledges/by-country`),
          fetch(`${API_BASE}/martyrs/aggregate/pledges/recent?limit=50`),
        ]);
        if (!cancelled && aggRes.ok) setAgg((await aggRes.json()) as GlobalAgg);
        if (!cancelled && byCountryRes.ok) {
          const j = (await byCountryRes.json()) as { countries: CountryAgg[] };
          setByCountry(j.countries);
        }
        if (!cancelled && recentRes.ok) {
          const j = (await recentRes.json()) as { recent: RecentPledge[] };
          setRecent(j.recent);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    const iv = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
  }, []);

  const mappableCountries = useMemo(
    () => byCountry.filter((c) => COUNTRY_GEO[c.countryCode]),
    [byCountry],
  );

  const maxPledges = useMemo(
    () => Math.max(1, ...mappableCountries.map((c) => c.pledgeCount)),
    [mappableCountries],
  );

  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Hero */}
        <section className="bg-[#0a1f1c] text-[#f5efe1] relative overflow-hidden">
          <div className="absolute inset-0 opacity-[0.06] bg-[radial-gradient(circle_at_30%_30%,_#d4b96a_0,_transparent_60%),radial-gradient(circle_at_70%_70%,_#d4b96a_0,_transparent_55%)]" />
          <div className="container mx-auto px-4 py-16 md:py-24 relative">
            <div className="max-w-3xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#d4b96a]/30 bg-[#d4b96a]/10 px-4 py-1.5 text-xs uppercase tracking-widest text-[#d4b96a]">
                <Globe2 className="h-3.5 w-3.5" />
                {isRtl ? "جدار التضامن العالمي" : "Global Wall of Solidarity"}
              </div>
              <h1
                className="mt-6 font-serif text-4xl md:text-6xl leading-tight"
                style={{ fontFamily: isRtl ? "'Noto Naskh Arabic', serif" : "'Cormorant Garamond', serif" }}
              >
                {isRtl ? "أصواتٌ من حول العالم" : "Voices from around the world"}
              </h1>
              <p className="mt-4 text-base md:text-lg text-[#f5efe1]/80 max-w-2xl mx-auto leading-relaxed">
                {isRtl
                  ? "أناسٌ — لا يعرف بعضُهم بعضًا — يتعاهدون كلَّ يومٍ على ألّا يُنسى اسمُ شهيدٍ من غزّة. هذه أصواتُهم الحيّة."
                  : "People who have never met each other are pledging, every day, that one martyr from Gaza will not be forgotten. These are their living voices."}
              </p>

              <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto">
                <StatCard
                  icon={<Heart className="h-4 w-4" />}
                  value={agg?.totalPledges ?? 0}
                  label={isRtl ? "عهدًا حول العالم" : "Pledges worldwide"}
                  isRtl={isRtl}
                  loading={loading}
                />
                <StatCard
                  icon={<Globe2 className="h-4 w-4" />}
                  value={agg?.distinctCountries ?? 0}
                  label={isRtl ? "دولة" : "Countries"}
                  isRtl={isRtl}
                  loading={loading}
                />
                <StatCard
                  icon={<Users className="h-4 w-4" />}
                  value={agg?.distinctNamesCarried ?? 0}
                  label={isRtl ? "اسمًا محمولًا" : "Names carried"}
                  isRtl={isRtl}
                  loading={loading}
                />
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Button
                  asChild
                  size="lg"
                  className="bg-[#d4b96a] text-[#0a1f1c] hover:bg-[#c4a85a] font-medium"
                >
                  <Link href="/martyrs">
                    {isRtl ? "اختر اسمًا لتحمله" : "Choose a name to carry"}
                    <ArrowIcon className="ms-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="bg-transparent border-[#d4b96a]/40 text-[#f5efe1] hover:bg-[#d4b96a]/10 hover:text-[#f5efe1]"
                  data-testid="link-recital"
                >
                  <Link href="/recital">
                    {isRtl ? "ابدأ تلاوة الأسماء" : "Begin the Reading"}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Map + top countries */}
        <section className="container mx-auto px-4 py-12 md:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <h2 className="text-2xl font-serif mb-2">
                {isRtl ? "خريطة العهود" : "Map of pledges"}
              </h2>
              <p className="text-sm text-muted-foreground mb-4">
                {isRtl
                  ? "كل دائرة تمثّل دولةً تحتضن اسمًا. حجم الدائرة يتناسب مع عدد العهود."
                  : "Each circle marks a country that is holding a name. Circle size scales with pledge count."}
              </p>
              <Card className="overflow-hidden">
                <div className="h-[420px] w-full bg-muted">
                  <MapContainer
                    center={[20, 10]}
                    zoom={2}
                    minZoom={2}
                    maxZoom={6}
                    scrollWheelZoom={false}
                    style={{ height: "100%", width: "100%" }}
                    worldCopyJump
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    {mappableCountries.map((c) => {
                      const geo = COUNTRY_GEO[c.countryCode]!;
                      const radius = 6 + Math.round((c.pledgeCount / maxPledges) * 18);
                      return (
                        <CircleMarker
                          key={c.countryCode}
                          center={[geo.lat, geo.lon]}
                          radius={radius}
                          pathOptions={{
                            color: "#0f5d4f",
                            fillColor: "#1a8c75",
                            fillOpacity: 0.55,
                            weight: 2,
                          }}
                        >
                          <LeafletTooltip direction="top" opacity={0.95}>
                            <div className="text-xs">
                              <div className="font-semibold">
                                {countryFlag(c.countryCode)} {countryName(c.countryCode, isRtl)}
                              </div>
                              <div>
                                {isRtl
                                  ? `${formatNum(c.pledgeCount, true)} عهدًا · ${formatNum(c.distinctNames, true)} اسمًا`
                                  : `${formatNum(c.pledgeCount, false)} pledges · ${formatNum(c.distinctNames, false)} names`}
                              </div>
                            </div>
                          </LeafletTooltip>
                        </CircleMarker>
                      );
                    })}
                  </MapContainer>
                </div>
              </Card>
            </div>

            <div>
              <h2 className="text-2xl font-serif mb-2">
                {isRtl ? "الدول الأكثر حملًا" : "Top countries"}
              </h2>
              <p className="text-sm text-muted-foreground mb-4">
                {isRtl ? "بعدد العهود المُسجَّلة" : "By number of recorded pledges"}
              </p>
              <Card>
                <CardContent className="p-4">
                  {loading && byCountry.length === 0 ? (
                    <div className="space-y-3">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <Skeleton key={i} className="h-10 w-full" />
                      ))}
                    </div>
                  ) : byCountry.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      {isRtl
                        ? "لا توجد عهود بعد. كن أوّل من يحمل اسمًا."
                        : "No pledges yet. Be the first to carry a name."}
                    </p>
                  ) : (
                    <ol className="space-y-2">
                      {byCountry.slice(0, 12).map((c, idx) => (
                        <li
                          key={c.countryCode}
                          className="flex items-center justify-between gap-2 py-1.5 border-b border-border last:border-0"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-xs font-mono text-muted-foreground w-5 text-end">
                              {formatNum(idx + 1, isRtl)}
                            </span>
                            <span className="text-lg" aria-hidden>
                              {countryFlag(c.countryCode)}
                            </span>
                            <span className="text-sm truncate">
                              {countryName(c.countryCode, isRtl)}
                            </span>
                          </div>
                          <Badge variant="secondary" className="font-mono text-xs">
                            {formatNum(c.pledgeCount, isRtl)}
                          </Badge>
                        </li>
                      ))}
                    </ol>
                  )}
                </CardContent>
              </Card>

              {agg && agg.topCarried.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                    {isRtl ? "أكثر الأسماء حُمولًا" : "Most-carried names"}
                  </h3>
                  <ul className="space-y-2">
                    {agg.topCarried.slice(0, 5).map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-2 text-sm"
                      >
                        <Link
                          href={`/martyrs?focus=${encodeURIComponent(m.id)}`}
                          className="truncate hover:underline"
                          style={{ fontFamily: isRtl ? "'Noto Naskh Arabic', serif" : undefined }}
                        >
                          {m.fullName}
                        </Link>
                        <Badge variant="outline" className="font-mono text-xs shrink-0">
                          {formatNum(m.pledgeCount, isRtl)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Live recent feed */}
        <section className="bg-muted/40 border-y border-border py-12 md:py-16">
          <div className="container mx-auto px-4">
            <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
              <div>
                <div className="inline-flex items-center gap-2 mb-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  <span className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                    {isRtl ? "بثٌّ مباشر" : "Live"}
                  </span>
                </div>
                <h2 className="text-2xl font-serif">
                  {isRtl ? "أحدث الأصوات" : "Latest voices"}
                </h2>
              </div>
              <p className="text-xs text-muted-foreground max-w-md">
                {isRtl
                  ? "يُحدَّث تلقائيًا كل ٣٠ ثانية. الأسماء العائلية محذوفة احترامًا للخصوصية."
                  : "Auto-refreshes every 30 seconds. Family names are omitted to respect privacy."}
              </p>
            </div>

            {loading && recent.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-24 w-full" />
                ))}
              </div>
            ) : recent.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Heart className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
                  <p className="text-muted-foreground">
                    {isRtl
                      ? "لم يُسجَّل عهدٌ بعد. ابدأ الموجة الأولى."
                      : "No pledges have been recorded yet. Begin the first wave."}
                  </p>
                  <Button asChild className="mt-4" variant="outline">
                    <Link href="/martyrs">
                      {isRtl ? "احمل أوّل اسم" : "Carry the first name"}
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {recent.map((p, i) => {
                  const carrier =
                    p.carrierFirstName ||
                    (isRtl ? "صديقٌ مجهول" : "An anonymous friend");
                  const place = [p.city, countryName(p.countryCode, isRtl)]
                    .filter(Boolean)
                    .join(isRtl ? "، " : ", ");
                  return (
                    <li key={`${p.martyrId}-${p.createdAt}-${i}`}>
                      <Card className="h-full hover:border-primary/40 transition-colors">
                        <CardContent className="p-4">
                          <div className="flex items-start gap-3">
                            <div
                              className="text-2xl shrink-0 leading-none mt-0.5"
                              aria-hidden
                            >
                              {countryFlag(p.countryCode)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm leading-relaxed">
                                <span className="font-medium">{carrier}</span>
                                {place && (
                                  <span className="text-muted-foreground">
                                    {isRtl ? ` من ${place}` : ` from ${place}`}
                                  </span>
                                )}
                                <span className="text-muted-foreground">
                                  {isRtl ? " يحمل اسم " : " is carrying "}
                                </span>
                                <Link
                                  href={`/martyrs?focus=${encodeURIComponent(p.martyrId)}`}
                                  className="font-semibold hover:underline"
                                  style={{
                                    fontFamily: isRtl
                                      ? "'Noto Naskh Arabic', serif"
                                      : undefined,
                                  }}
                                >
                                  {p.martyrName}
                                </Link>
                              </p>
                              {p.message && (
                                <blockquote className="mt-2 text-sm italic text-muted-foreground border-s-2 border-primary/30 ps-3 leading-relaxed">
                                  «{p.message}»
                                </blockquote>
                              )}
                              <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                                <MapPin className="h-3 w-3" />
                                <span>{relativeTime(p.createdAt, isRtl)}</span>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Closing CTA */}
        <section className="container mx-auto px-4 py-16 text-center">
          <h2
            className="text-3xl md:text-4xl font-serif mb-4"
            style={{ fontFamily: isRtl ? "'Noto Naskh Arabic', serif" : "'Cormorant Garamond', serif" }}
          >
            {isRtl ? "اسمٌ ينتظر قلبًا يحمله" : "A name is waiting for a heart"}
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto mb-6">
            {isRtl
              ? "اختر اسمًا واحدًا اليوم. لن يستغرق سوى دقيقة، وستحصل على بطاقة تذكارية تحفظها كرسالةٍ لنفسك ومن أحببت."
              : "Choose one name today. It takes a minute, and you'll receive a memorial card to keep — a quiet message to yourself and the people you love."}
          </p>
          <Button asChild size="lg">
            <Link href="/martyrs">
              {isRtl ? "اذهب إلى جدار الأسماء" : "Go to the wall of names"}
              <ArrowIcon className="ms-2 h-4 w-4" />
            </Link>
          </Button>
        </section>
      </main>

      <Footer />
    </div>
  );
}

function StatCard({
  icon,
  value,
  label,
  isRtl,
  loading,
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
  isRtl: boolean;
  loading: boolean;
}) {
  return (
    <div className="rounded-xl border border-[#d4b96a]/20 bg-[#0f2a24]/60 backdrop-blur p-4 text-start">
      <div className="flex items-center gap-2 text-[#d4b96a]/80 text-xs uppercase tracking-widest mb-2">
        {icon}
        <span>{label}</span>
      </div>
      {loading ? (
        <Skeleton className="h-8 w-16 bg-white/10" />
      ) : (
        <div
          className="text-3xl font-semibold tabular-nums"
          style={{ fontFamily: isRtl ? "'Noto Naskh Arabic', serif" : "'Cormorant Garamond', serif" }}
        >
          {formatNum(value, isRtl)}
        </div>
      )}
    </div>
  );
}
