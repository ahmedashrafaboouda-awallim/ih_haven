import { useCallback, useEffect, useMemo, useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GOVERNORATES } from "@/components/ListingCard";
import { MapPin, Phone, Clock, List, Map as MapIcon } from "lucide-react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  CircleMarker,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

// Fix default marker icon resolution under Vite bundling — guard for non-browser contexts
if (typeof window !== "undefined") {
  delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: () => string })._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  });
}

type Location = {
  id: string;
  nameAr: string;
  nameEn: string;
  type: string;
  governorate: string;
  area: string;
  lat: number | null;
  lng: number | null;
  status: "open" | "partial" | "closed" | "unknown";
  notesAr: string;
  notesEn: string;
  contactPhone: string;
  openingHoursAr: string;
  lastVerifiedAt: string | null;
};

const TYPES = ["hospital", "clinic", "bakery", "water_point", "shelter", "fuel", "telecom", "other"] as const;
const STATUSES = ["open", "partial", "closed", "unknown"] as const;

const TYPE_LABELS_EN: Record<string, string> = {
  hospital: "Hospital",
  clinic: "Clinic",
  bakery: "Bakery",
  water_point: "Water point",
  shelter: "Shelter",
  fuel: "Fuel station",
  telecom: "Telecom",
  other: "Other",
};
const TYPE_LABELS_AR: Record<string, string> = {
  hospital: "مستشفى",
  clinic: "عيادة",
  bakery: "مخبز",
  water_point: "نقطة مياه",
  shelter: "مأوى",
  fuel: "محطة وقود",
  telecom: "اتصالات",
  other: "أخرى",
};

const STATUS_LABELS_EN: Record<string, string> = {
  open: "Open",
  partial: "Partially open",
  closed: "Closed",
  unknown: "Unknown",
};
const STATUS_LABELS_AR: Record<string, string> = {
  open: "مفتوح",
  partial: "جزئي",
  closed: "مغلق",
  unknown: "غير معروف",
};

const STATUS_TONE: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  open: "default",
  partial: "secondary",
  closed: "destructive",
  unknown: "outline",
};

const STATUS_COLOR: Record<string, string> = {
  open: "#16a34a",
  partial: "#d97706",
  closed: "#dc2626",
  unknown: "#737373",
};

function freshnessLabel(iso: string | null, isRtl: boolean): string {
  if (!iso) return isRtl ? "لم تُتحقَّق بعد" : "Not yet verified";
  const ms = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(ms / 3600000);
  if (hours < 1) return isRtl ? "تحقَّقت الآن" : "Verified just now";
  if (hours < 24) return isRtl ? `تحقَّقت قبل ${hours} ساعة` : `Verified ${hours}h ago`;
  const days = Math.floor(hours / 24);
  return isRtl ? `تحقَّقت قبل ${days} يوم` : `Verified ${days}d ago`;
}

function govLabel(value: string, isRtl: boolean): string {
  if (!isRtl) return value;
  switch (value.toLowerCase()) {
    case "north gaza":
      return "شمال غزة";
    case "gaza city":
      return "مدينة غزة";
    case "central gaza":
      return "المنطقة الوسطى";
    case "khan younis":
      return "خان يونس";
    case "rafah":
      return "رفح";
    default:
      return value;
  }
}

export default function LiveServices() {
  const { isRtl } = useLanguage();
  const [data, setData] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [type, setType] = useState<string>("all");
  const [gov, setGov] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  // Default to "list". Only allow "map" if neither reduced-motion is set nor
  // the user has been observed using the keyboard (first Tab key press).
  const [view, setView] = useState<"list" | "map">("list");
  const [keyboardUser, setKeyboardUser] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") setKeyboardUser(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const a11yReducedMotion =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("a11y-reduced-motion");
  const forceList = a11yReducedMotion || keyboardUser;
  useEffect(() => {
    if (forceList && view === "map") setView("list");
  }, [forceList, view]);

  // Locations fetch is extracted so the DataState retry block can re-invoke it.
  // It returns a cleanup function that flips a cancelled flag for the in-flight
  // request, mirroring the original effect's behavior.
  const loadLocations = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`${API_BASE}/locations`)
      .then((r) => {
        if (!r.ok) throw new Error("network");
        return r.json() as Promise<{ locations: Location[] }>;
      })
      .then((res) => {
        if (!cancelled) setData(res.locations);
      })
      .catch(() => {
        if (!cancelled) setError(isRtl ? "تعذّر تحميل الدليل." : "Could not load directory.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isRtl]);

  useEffect(() => loadLocations(), [loadLocations]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return data.filter((l) => {
      if (type !== "all" && l.type !== type) return false;
      if (gov !== "all" && l.governorate !== gov) return false;
      if (status !== "all" && l.status !== status) return false;
      if (!term) return true;
      return (
        l.nameAr.toLowerCase().includes(term) ||
        l.nameEn.toLowerCase().includes(term) ||
        l.area.toLowerCase().includes(term)
      );
    });
  }, [data, q, type, gov, status]);

  const mapped = useMemo(
    () => filtered.filter((l) => typeof l.lat === "number" && typeof l.lng === "number"),
    [filtered],
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" className="flex-1">
        <section className="border-b bg-gradient-to-b from-primary/5 to-transparent">
          <div className="container mx-auto px-4 py-10 max-w-6xl">
            <Badge variant="outline" className="mb-3">
              {isRtl ? "دليل الخدمات الحيّة" : "Live services directory"}
            </Badge>
            <h1 className="text-display-2 text-balance mb-2">
              {isRtl ? "أين تذهب الآن؟" : "Where to go right now"}
            </h1>
            <p className="text-muted-foreground max-w-3xl">
              {isRtl
                ? "مستشفيات، مخابز، نقاط مياه، مآوي ومحطّات تعمل في غزة، مع حالة التشغيل وتاريخ آخر تحقق. تتم تحديث القائمة يدويًا من قِبَل المشرفين، وكل مدخَل يحمل شارة \"تحقَّقت قبل…\" حتى تعرف مدى حداثتها."
                : "Hospitals, bakeries, water points, shelters and fuel stations operating in Gaza, with operating status and last-verified time. The list is curated by admins; every entry shows a \"verified Nh ago\" badge so you can judge how fresh it is."}
            </p>
          </div>
        </section>

        <section className="container mx-auto px-4 py-6 max-w-6xl">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={isRtl ? "ابحث بالاسم أو المنطقة…" : "Search by name or area…"}
              aria-label={isRtl ? "بحث" : "Search"}
              data-testid="ls-search"
            />
            <Select value={type} onValueChange={setType}>
              <SelectTrigger aria-label={isRtl ? "النوع" : "Type"} data-testid="ls-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل الأنواع" : "All types"}</SelectItem>
                {TYPES.map((tp) => (
                  <SelectItem key={tp} value={tp}>
                    {(isRtl ? TYPE_LABELS_AR : TYPE_LABELS_EN)[tp]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={gov} onValueChange={setGov}>
              <SelectTrigger aria-label={isRtl ? "المحافظة" : "Governorate"} data-testid="ls-gov">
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
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger aria-label={isRtl ? "الحالة" : "Status"} data-testid="ls-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل الحالات" : "All statuses"}</SelectItem>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {(isRtl ? STATUS_LABELS_AR : STATUS_LABELS_EN)[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-muted-foreground" data-testid="ls-count">
              {isRtl
                ? `${filtered.length} موقع${mapped.length < filtered.length ? ` · ${mapped.length} على الخريطة` : ""}`
                : `${filtered.length} place${filtered.length === 1 ? "" : "s"}${mapped.length < filtered.length ? ` · ${mapped.length} on the map` : ""}`}
            </div>
            <div className="inline-flex rounded-lg border border-border p-0.5 bg-card">
              <Button
                size="sm"
                variant={view === "list" ? "default" : "ghost"}
                onClick={() => setView("list")}
                className="h-8"
                data-testid="ls-view-list"
              >
                <List className="h-4 w-4 me-1" />
                {isRtl ? "قائمة" : "List"}
              </Button>
              <Button
                size="sm"
                variant={view === "map" ? "default" : "ghost"}
                onClick={() => setView("map")}
                className="h-8"
                data-testid="ls-view-map"
              >
                <MapIcon className="h-4 w-4 me-1" />
                {isRtl ? "خريطة" : "Map"}
              </Button>
            </div>
          </div>

          {/* Loading and error for the MAIN locations list are routed through
              DataState for a branded skeleton + bilingual retry block. The two
              page-specific empty states below (pilot onboarding vs. no filter
              match) stay as-is — they carry richer, context-aware copy than a
              generic Empty. */}
          <DataState
            isLoading={loading}
            isError={!!error}
            onRetry={loadLocations}
            errorDescription={error}
            skeletonClassName="md:grid md:grid-cols-2 md:gap-4 md:space-y-0"
          >

          {!loading && !error && filtered.length === 0 && (
            data.length === 0 ? (
              <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-8 text-center space-y-3">
                <MapPin className="h-8 w-8 mx-auto text-amber-600 dark:text-amber-400" />
                <h3 className="text-lg font-semibold text-foreground">
                  {isRtl ? "تَجريبيّ — قَيد التَشغيل مَع المُستَجيبين المَحَلّيّين" : "Pilot — coming online with local responders"}
                </h3>
                <p className="text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">
                  {isRtl
                    ? "البُنية التَقنيّة لِدَليل الخَدَمات جاهِزة بِالكامِل. نَعمَل حاليًّا مَع مُنَظَّمات مَيدانيّة في غَزّة لِإِدخال مَواقِع المياه والمَأوى والرِعاية الصِحّيّة الفِعليّة. سَتَظهَر هُنا فَور تَأكيدها."
                    : "The service directory infrastructure is fully built. We are currently working with field organizations in Gaza to onboard real water, shelter, and health care locations. They will appear here as soon as they are confirmed."}
                </p>
              </div>
            ) : (
              <div className="text-sm text-muted-foreground py-8 text-center">
                {isRtl ? "لا توجد مواقع تطابق هذه التصفية." : "No locations match this filter."}
              </div>
            )
          )}

          {!loading && !error && view === "map" && (
            <div
              className="rounded-2xl overflow-hidden border border-border"
              data-testid="ls-map"
              role="region"
              aria-label={isRtl
                ? "خريطة تفاعلية للمواقع الحيّة في غزة. استخدم زرّ القائمة للوصول الكامل بلوحة المفاتيح."
                : "Interactive map of live service locations in Gaza. Use the List button for full keyboard access."}
            >
              <MapContainer
                center={[31.5, 34.45]}
                zoom={11}
                scrollWheelZoom
                style={{ height: "560px", width: "100%" }}
                aria-label={isRtl
                  ? "خريطة المواقع الحيّة"
                  : "Live services map"}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {mapped.map((l) => (
                  <CircleMarker
                    key={l.id}
                    center={[l.lat as number, l.lng as number]}
                    radius={10}
                    pathOptions={{
                      color: STATUS_COLOR[l.status],
                      fillColor: STATUS_COLOR[l.status],
                      fillOpacity: 0.8,
                      weight: 2,
                    }}
                  >
                    <Popup>
                      <div className="text-sm space-y-1" dir={isRtl ? "rtl" : "ltr"}>
                        <div className="font-semibold text-base">
                          {isRtl ? l.nameAr : l.nameEn}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {(isRtl ? TYPE_LABELS_AR : TYPE_LABELS_EN)[l.type]} ·{" "}
                          {govLabel(l.governorate, isRtl)}
                          {l.area ? ` · ${l.area}` : ""}
                        </div>
                        <div>
                          <span
                            className="inline-block px-2 py-0.5 rounded text-xs text-white"
                            style={{ backgroundColor: STATUS_COLOR[l.status] }}
                          >
                            {(isRtl ? STATUS_LABELS_AR : STATUS_LABELS_EN)[l.status]}
                          </span>
                        </div>
                        {l.contactPhone && (
                          <div>
                            <a href={`tel:${l.contactPhone}`} dir="ltr" className="underline">
                              {l.contactPhone}
                            </a>
                          </div>
                        )}
                        <div className="text-xs text-muted-foreground">
                          {freshnessLabel(l.lastVerifiedAt, isRtl)}
                        </div>
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}
                {mapped.length === 0 && (
                  // Fallback default marker so empty map still says something
                  <Marker position={[31.5, 34.45]}>
                    <Popup>
                      {isRtl
                        ? "لا توجد مواقع بإحداثيات مطابقة لهذه التصفية بعد."
                        : "No locations with coordinates match this filter yet."}
                    </Popup>
                  </Marker>
                )}
              </MapContainer>
              <div className="flex flex-wrap items-center gap-3 px-3 py-2 text-xs text-muted-foreground bg-card/50 border-t">
                <span className="font-semibold">
                  {isRtl ? "مفتاح الألوان:" : "Legend:"}
                </span>
                {STATUSES.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: STATUS_COLOR[s] }}
                    />
                    {(isRtl ? STATUS_LABELS_AR : STATUS_LABELS_EN)[s]}
                  </span>
                ))}
              </div>
            </div>
          )}

          {!loading && !error && view === "list" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filtered.map((l) => (
                <Card key={l.id}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-display text-lg font-semibold tracking-tight">
                          {isRtl ? l.nameAr : l.nameEn}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {isRtl ? l.nameEn : l.nameAr}
                        </div>
                      </div>
                      <Badge variant={STATUS_TONE[l.status]}>
                        {(isRtl ? STATUS_LABELS_AR : STATUS_LABELS_EN)[l.status]}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <Badge variant="outline">
                        {(isRtl ? TYPE_LABELS_AR : TYPE_LABELS_EN)[l.type]}
                      </Badge>
                      <Badge variant="outline">
                        <MapPin className="inline h-3 w-3 me-1" />
                        {govLabel(l.governorate, isRtl)}
                        {l.area ? ` · ${l.area}` : ""}
                      </Badge>
                    </div>
                    {(l.contactPhone || l.openingHoursAr) && (
                      <div className="text-sm space-y-1 pt-1">
                        {l.contactPhone && (
                          <div className="flex items-center gap-2">
                            <Phone className="h-4 w-4 text-muted-foreground" />
                            <a href={`tel:${l.contactPhone}`} className="underline" dir="ltr">
                              {l.contactPhone}
                            </a>
                          </div>
                        )}
                        {l.openingHoursAr && (
                          <div className="flex items-center gap-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <span>{l.openingHoursAr}</span>
                          </div>
                        )}
                      </div>
                    )}
                    {(isRtl ? l.notesAr : l.notesEn) && (
                      <p className="text-sm text-muted-foreground">{isRtl ? l.notesAr : l.notesEn}</p>
                    )}
                    <div className="text-xs text-muted-foreground pt-1 border-t">
                      {freshnessLabel(l.lastVerifiedAt, isRtl)}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          </DataState>
        </section>
      </main>
      <Footer />
    </div>
  );
}
