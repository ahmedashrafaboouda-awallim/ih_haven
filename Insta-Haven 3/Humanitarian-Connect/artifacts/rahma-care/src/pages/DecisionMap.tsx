import React, { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Polygon,
  Marker,
  Popup,
  LayersControl,
  LayerGroup,
  Tooltip as LeafletTooltip,
} from "react-leaflet";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/lib/i18n";
import {
  GAZA_BOUNDS,
  GAZA_GOVERNORATES,
  gapScoreColor,
  type GazaGovernorate,
} from "@/lib/gaza-geo";
import {
  X,
  Filter,
  Printer,
  MapPin,
  Activity,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const NEED_TYPES = [
  "food",
  "water",
  "shelter",
  "medical",
  "cash",
  "hygiene",
  "baby_supplies",
  "disability_support",
  "other",
] as const;

const URGENCY_LEVELS = ["low", "medium", "high", "critical"] as const;
type Urgency = (typeof URGENCY_LEVELS)[number];

const URGENCY_COLOR: Record<string, string> = {
  critical: "#dc2626",
  high: "#ea580c",
  medium: "#d97706",
  low: "#0891b2",
};

const SERVICE_COLOR: Record<string, string> = {
  hospital: "#dc2626",
  clinic: "#f97316",
  bakery: "#a16207",
  water_point: "#0284c7",
  shelter: "#7c3aed",
  fuel: "#334155",
  telecom: "#0d9488",
  other: "#6b7280",
};

interface SummaryRow {
  governorate: string;
  openCases: number;
  services: number;
  responders: number;
  gapScore: number;
}
interface Summary {
  totals: { openCases: number; services: number; responders: number };
  byGovernorate: SummaryRow[];
}
interface CasePoint {
  neighborhood: string | null;
  governorate: string;
  lat: number;
  lng: number;
  count: number;
  topNeed: string | null;
  latestAt: string | null;
}
interface ServicePoint {
  id: string;
  type: string;
  name: string;
  nameAr?: string;
  nameEn?: string;
  lat: number;
  lng: number;
  governorate: string;
  lastVerifiedAt: string | null;
}
interface GapsRow {
  governorate: string;
  gapScore: number;
  missingNeedTypes: string[];
}
interface Org {
  id: string;
  slug?: string;
  nameEn?: string;
  nameAr?: string;
}

type ViewMode = "donor" | "coordinator" | "journalist";
type TimeWindow = "24h" | "7d" | "all";

const PRINT_CSS = `
@media print {
  .rc-no-print { display: none !important; }
  .rc-print-only { display: block !important; }
  body { background: #fff !important; }
  .leaflet-container { height: 60vh !important; }
}
.rc-print-only { display: none; }
`;

function urgencyForCount(c: number): Urgency {
  if (c >= 25) return "critical";
  if (c >= 10) return "high";
  if (c >= 4) return "medium";
  return "low";
}

function radiusForCount(c: number): number {
  return Math.min(38, 6 + Math.sqrt(c) * 4);
}

function fmtTime(iso: string | null, isRtl: boolean): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(isRtl ? "ar-EG" : "en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function makeServiceIcon(type: string): L.DivIcon {
  const color = SERVICE_COLOR[type] ?? SERVICE_COLOR.other;
  return L.divIcon({
    className: "rc-service-icon",
    html: `<div style="background:${color};width:14px;height:14px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,0.4)"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

export default function DecisionMap() {
  const { isRtl } = useLanguage();
  const ChevIcon = isRtl ? ChevronLeft : ChevronRight;

  const [summary, setSummary] = useState<Summary | null>(null);
  const [cases, setCases] = useState<CasePoint[]>([]);
  const [services, setServices] = useState<ServicePoint[]>([]);
  const [gaps, setGaps] = useState<GapsRow[]>([]);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [needFilter, setNeedFilter] = useState<string[]>([]);
  const [urgencyFilter, setUrgencyFilter] = useState<string[]>([]);
  const [timeWindow, setTimeWindow] = useState<TimeWindow>("7d");
  const [orgFilter, setOrgFilter] = useState<string>("");
  const [viewMode, setViewMode] = useState<ViewMode>("donor");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedGov, setSelectedGov] = useState<string | null>(null);

  // Build query string
  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    p.set("since", timeWindow);
    if (needFilter.length) p.set("types", needFilter.join(","));
    if (urgencyFilter.length) p.set("urgency", urgencyFilter.join(","));
    return p.toString();
  }, [timeWindow, needFilter, urgencyFilter]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [sRes, cRes, svcRes, gRes] = await Promise.all([
          fetch(`${API_BASE}/decision-map/summary?${queryString}`),
          fetch(`${API_BASE}/decision-map/cases?${queryString}`),
          fetch(`${API_BASE}/decision-map/services`),
          fetch(`${API_BASE}/decision-map/gaps`),
        ]);
        if (!sRes.ok || !cRes.ok || !svcRes.ok || !gRes.ok) {
          throw new Error("Failed to load map data.");
        }
        const [s, c, svc, g] = await Promise.all([
          sRes.json(),
          cRes.json(),
          svcRes.json(),
          gRes.json(),
        ]);
        if (cancelled) return;
        setSummary(s);
        setCases(c);
        setServices(svc);
        setGaps(g.byGovernorate ?? []);
        setError(null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Load failed");
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [queryString]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/orgs`)
      .then((r) => (r.ok ? r.json() : []))
      .then((j) => {
        if (cancelled) return;
        const list: Org[] = Array.isArray(j) ? j : Array.isArray(j?.items) ? j.items : [];
        setOrgs(list);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const center: [number, number] = [
    (GAZA_BOUNDS[0][0] + GAZA_BOUNDS[1][0]) / 2,
    (GAZA_BOUNDS[0][1] + GAZA_BOUNDS[1][1]) / 2,
  ];

  const summaryByGov = useMemo(() => {
    const m = new Map<string, SummaryRow>();
    summary?.byGovernorate.forEach((r) => m.set(r.governorate, r));
    return m;
  }, [summary]);

  const gapsByGov = useMemo(() => {
    const m = new Map<string, GapsRow>();
    gaps.forEach((r) => m.set(r.governorate, r));
    return m;
  }, [gaps]);

  const selectedSummary = selectedGov ? summaryByGov.get(selectedGov) : null;
  const selectedGap = selectedGov ? gapsByGov.get(selectedGov) : null;
  const selectedServices = useMemo(
    () => (selectedGov ? services.filter((s) => s.governorate === selectedGov) : []),
    [services, selectedGov],
  );
  const selectedCases = useMemo(
    () => (selectedGov ? cases.filter((c) => c.governorate === selectedGov) : []),
    [cases, selectedGov],
  );

  const toggleNeed = (n: string) =>
    setNeedFilter((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]));
  const toggleUrg = (u: string) =>
    setUrgencyFilter((cur) => (cur.includes(u) ? cur.filter((x) => x !== u) : [...cur, u]));

  // View mode tweaks default visible layers
  const layerDefaults = useMemo(() => {
    switch (viewMode) {
      case "donor":
        return { cases: false, services: false, coverage: true, gaps: true };
      case "coordinator":
        return { cases: true, services: true, coverage: true, gaps: false };
      case "journalist":
        return { cases: true, services: true, coverage: false, gaps: false };
    }
  }, [viewMode]);

  return (
    <div
      className="min-h-screen flex flex-col bg-background text-foreground"
      data-testid="page-decision-map"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <style>{PRINT_CSS}</style>
      <div className="rc-no-print">
        <Navbar />
      </div>

      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Print-only header */}
        <div className="rc-print-only px-6 py-4 border-b">
          <h1 className="text-2xl font-bold">
            {isRtl ? "تَقرير المَوقِف — خَريطة القَرار" : "Situation Report — Decision Map"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {new Date().toLocaleString(isRtl ? "ar-EG" : "en-GB")}
          </p>
          {summary && (
            <p className="text-sm mt-2">
              {isRtl
                ? `حالات فَعّالة: ${summary.totals.openCases} · خِدمات: ${summary.totals.services} · مُستَجيبون: ${summary.totals.responders}`
                : `Open cases: ${summary.totals.openCases} · Services: ${summary.totals.services} · Responders: ${summary.totals.responders}`}
            </p>
          )}
        </div>

        {/* Top toolbar */}
        <div className="rc-no-print border-b border-border bg-card/40">
          <div className="container mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" />
              <h1 className="font-display text-lg font-semibold">
                {isRtl ? "خَريطة القَرار" : "Decision Map"}
              </h1>
              {summary && (
                <Badge variant="outline" className="ms-2 text-[11px]">
                  {isRtl
                    ? `${summary.totals.openCases} حالة · ${summary.totals.services} خِدمة`
                    : `${summary.totals.openCases} cases · ${summary.totals.services} services`}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs">
                {(["donor", "coordinator", "journalist"] as ViewMode[]).map((m) => {
                  const labels: Record<ViewMode, { ar: string; en: string }> = {
                    donor: { ar: "مُتَبَرِّع", en: "Donor" },
                    coordinator: { ar: "تَنسيق", en: "Coordinator" },
                    journalist: { ar: "صَحفيّ", en: "Journalist" },
                  };
                  const active = viewMode === m;
                  return (
                    <button
                      key={m}
                      onClick={() => setViewMode(m)}
                      data-testid={`view-mode-${m}`}
                      className={`px-3 py-1.5 rounded-md font-medium transition ${
                        active
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {isRtl ? labels[m].ar : labels[m].en}
                    </button>
                  );
                })}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="gap-1.5"
                data-testid="button-print"
              >
                <Printer className="h-3.5 w-3.5" />
                {isRtl ? "تَقرير المَوقِف" : "Situation report"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="lg:hidden gap-1.5"
                onClick={() => setSidebarOpen((s) => !s)}
                data-testid="button-toggle-sidebar"
              >
                <Filter className="h-3.5 w-3.5" />
                {isRtl ? "مُرَشِّحات" : "Filters"}
              </Button>
            </div>
          </div>
        </div>

        {error && (
          <div className="rc-no-print container mx-auto max-w-7xl px-4 py-2 text-sm text-rose-600">
            <AlertTriangle className="inline h-3.5 w-3.5 me-1" />
            {error}
          </div>
        )}

        {/* Map + Sidebar */}
        <div className="relative" style={{ height: "calc(100vh - 180px)", minHeight: "560px" }}>
          <div className="absolute inset-0 flex">
            {/* Map */}
            <div className="flex-1 relative">
              <MapContainer
                key={viewMode /* re-mount to apply default layer visibility */}
                center={center}
                zoom={11}
                scrollWheelZoom={true}
                style={{ width: "100%", height: "100%" }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <LayersControl position="topright">
                  <LayersControl.Overlay
                    checked={layerDefaults.cases}
                    name={isRtl ? "حالات (تَجميعيّة)" : "Cases (aggregated)"}
                  >
                    <LayerGroup>
                      {cases.map((p, i) => {
                        const urg = urgencyForCount(p.count);
                        return (
                          <CircleMarker
                            key={`case-${i}`}
                            center={[p.lat, p.lng]}
                            radius={radiusForCount(p.count)}
                            pathOptions={{
                              color: URGENCY_COLOR[urg],
                              fillColor: URGENCY_COLOR[urg],
                              fillOpacity: 0.45,
                              weight: 1,
                            }}
                            eventHandlers={{ click: () => setSelectedGov(p.governorate) }}
                          >
                            <Popup>
                              <div className="text-xs">
                                <div className="font-semibold">
                                  {p.neighborhood ?? p.governorate}
                                </div>
                                <div>{p.governorate}</div>
                                <div className="mt-1">
                                  {isRtl ? "حالات: " : "Cases: "}
                                  <strong>{p.count}</strong>
                                </div>
                                {p.topNeed && (
                                  <div>
                                    {isRtl ? "أَكثَر اِحتِياج: " : "Top need: "}
                                    {p.topNeed}
                                  </div>
                                )}
                                <div className="opacity-70">{fmtTime(p.latestAt, isRtl)}</div>
                              </div>
                            </Popup>
                          </CircleMarker>
                        );
                      })}
                    </LayerGroup>
                  </LayersControl.Overlay>

                  <LayersControl.Overlay
                    checked={layerDefaults.services}
                    name={isRtl ? "الخِدمات" : "Services"}
                  >
                    <LayerGroup>
                      {services.map((s) => (
                        <Marker
                          key={s.id}
                          position={[s.lat, s.lng]}
                          icon={makeServiceIcon(s.type)}
                        >
                          <Popup>
                            <div className="text-xs">
                              <div className="font-semibold">{s.name}</div>
                              <div className="opacity-80">{s.type}</div>
                              <div>{s.governorate}</div>
                              <div className="opacity-70">
                                {isRtl ? "آخِر تَحَقُّق: " : "Verified: "}
                                {fmtTime(s.lastVerifiedAt, isRtl)}
                              </div>
                            </div>
                          </Popup>
                        </Marker>
                      ))}
                    </LayerGroup>
                  </LayersControl.Overlay>

                  <LayersControl.Overlay
                    checked={layerDefaults.coverage}
                    name={isRtl ? "تَغطِية المُحافَظات" : "Coverage choropleth"}
                  >
                    <LayerGroup>
                      {GAZA_GOVERNORATES.map((g) => {
                        const row = summaryByGov.get(g.nameEn);
                        const score = row?.gapScore ?? 0;
                        return (
                          <Polygon
                            key={`cov-${g.id}`}
                            positions={polygonForGov(g)}
                            pathOptions={{
                              color: gapScoreColor(score),
                              fillColor: gapScoreColor(score),
                              fillOpacity: 0.18,
                              weight: 1.5,
                            }}
                            eventHandlers={{ click: () => setSelectedGov(g.nameEn) }}
                          >
                            <LeafletTooltip>
                              {isRtl ? g.nameAr : g.nameEn} · {Math.round(score * 100)}%
                            </LeafletTooltip>
                          </Polygon>
                        );
                      })}
                    </LayerGroup>
                  </LayersControl.Overlay>

                  <LayersControl.Overlay
                    checked={layerDefaults.gaps}
                    name={isRtl ? "الفَجَوات" : "Gaps overlay"}
                  >
                    <LayerGroup>
                      {GAZA_GOVERNORATES.map((g) => {
                        const gap = gapsByGov.get(g.nameEn);
                        if (!gap || gap.gapScore < 0.4) return null;
                        return (
                          <Polygon
                            key={`gap-${g.id}`}
                            positions={polygonForGov(g)}
                            pathOptions={{
                              color: "#dc2626",
                              fillColor: "#dc2626",
                              fillOpacity: 0.25 + gap.gapScore * 0.25,
                              weight: 1,
                            }}
                            eventHandlers={{ click: () => setSelectedGov(g.nameEn) }}
                          >
                            <LeafletTooltip>
                              {isRtl ? "فَجوة: " : "Gap: "}
                              {Math.round(gap.gapScore * 100)}%
                            </LeafletTooltip>
                          </Polygon>
                        );
                      })}
                    </LayerGroup>
                  </LayersControl.Overlay>
                </LayersControl>
              </MapContainer>

              {/* Selected-area side panel */}
              {selectedGov && (
                <div
                  className="rc-no-print absolute top-3 left-3 z-[400] w-[320px] max-w-[88vw] rounded-xl border border-border bg-background/95 backdrop-blur shadow-xl p-4"
                  data-testid="area-panel"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm">
                      {selectedGov}
                    </h3>
                    <button
                      onClick={() => setSelectedGov(null)}
                      className="text-muted-foreground hover:text-foreground"
                      aria-label="close"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {selectedSummary ? (
                    <div className="mt-2 space-y-1 text-xs">
                      <div>
                        {isRtl ? "حالات فَعّالة: " : "Active cases: "}
                        <strong>{selectedSummary.openCases}</strong>
                      </div>
                      <div>
                        {isRtl ? "خِدمات: " : "Services: "}
                        <strong>{selectedSummary.services}</strong>
                      </div>
                      <div>
                        {isRtl ? "مُستَجيبون: " : "Responders: "}
                        <strong>{selectedSummary.responders}</strong>
                      </div>
                      <div className="mt-2">
                        {isRtl ? "نَتيجة الفَجوة: " : "Gap score: "}
                        <strong style={{ color: gapScoreColor(selectedSummary.gapScore) }}>
                          {Math.round(selectedSummary.gapScore * 100)}%
                        </strong>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {isRtl
                          ? "نَتيجة الفَجوة = نِسبة الحالات الفَعّالة بَعد طَرح ضِعف عَدَد المُستَجيبين."
                          : "Gap score = open cases minus 2× responders, normalized to open caseload."}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground mt-2">
                      {isRtl ? "لا بَيانات لِهذِه المُحافَظة." : "No data for this area."}
                    </p>
                  )}
                  {selectedGap?.missingNeedTypes?.length ? (
                    <div className="mt-3">
                      <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                        {isRtl ? "اِحتِياجات بِلا تَغطِية" : "Uncovered needs"}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {selectedGap.missingNeedTypes.map((n) => (
                          <Badge key={n} variant="destructive" className="text-[10px]">
                            {n}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {selectedCases.length > 0 && (
                    <div className="mt-3">
                      <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                        {isRtl ? "أَعلى الاِحتِياجات" : "Top needs"}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {Array.from(
                          new Set(selectedCases.map((c) => c.topNeed).filter(Boolean) as string[]),
                        )
                          .slice(0, 6)
                          .map((n) => (
                            <Badge key={n} variant="secondary" className="text-[10px]">
                              {n}
                            </Badge>
                          ))}
                      </div>
                    </div>
                  )}
                  {selectedServices.length > 0 && (
                    <div className="mt-3">
                      <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                        {isRtl ? `خِدمات (${selectedServices.length})` : `Services (${selectedServices.length})`}
                      </div>
                      <ul className="text-xs space-y-0.5 max-h-32 overflow-y-auto">
                        {selectedServices.slice(0, 8).map((s) => (
                          <li key={s.id} className="truncate">
                            • {s.name} <span className="opacity-60">({s.type})</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <Link
                    href="/request-aid"
                    className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    data-testid="link-report-gap"
                  >
                    {isRtl ? "أَبلِغ عَن فَجوة" : "Report a gap"}
                    <ChevIcon className="h-3 w-3" />
                  </Link>
                </div>
              )}
            </div>

            {/* Sidebar */}
            {sidebarOpen && (
              <aside
                className="rc-no-print w-[300px] max-w-[88vw] border-s border-border bg-card overflow-y-auto p-4 hidden lg:block"
                data-testid="filters-sidebar"
              >
                <FiltersPanel
                  isRtl={isRtl}
                  needFilter={needFilter}
                  toggleNeed={toggleNeed}
                  urgencyFilter={urgencyFilter}
                  toggleUrg={toggleUrg}
                  timeWindow={timeWindow}
                  setTimeWindow={setTimeWindow}
                  orgs={orgs}
                  orgFilter={orgFilter}
                  setOrgFilter={setOrgFilter}
                />
              </aside>
            )}

            {/* Mobile drawer */}
            {sidebarOpen && (
              <aside
                className="rc-no-print fixed inset-y-0 end-0 z-[500] w-[88vw] max-w-[320px] bg-card border-s border-border shadow-2xl overflow-y-auto p-4 lg:hidden"
                data-testid="filters-sidebar-mobile"
              >
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold">{isRtl ? "مُرَشِّحات" : "Filters"}</h3>
                  <button
                    onClick={() => setSidebarOpen(false)}
                    aria-label="close"
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <FiltersPanel
                  isRtl={isRtl}
                  needFilter={needFilter}
                  toggleNeed={toggleNeed}
                  urgencyFilter={urgencyFilter}
                  toggleUrg={toggleUrg}
                  timeWindow={timeWindow}
                  setTimeWindow={setTimeWindow}
                  orgs={orgs}
                  orgFilter={orgFilter}
                  setOrgFilter={setOrgFilter}
                />
              </aside>
            )}
          </div>
        </div>

        {/* Print summary table */}
        <div className="rc-print-only px-6 py-4">
          <h2 className="font-semibold text-lg mb-2">
            {isRtl ? "ملخَّص بالمُحافَظة" : "Summary by governorate"}
          </h2>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b">
                <th className="text-start py-1">{isRtl ? "المُحافَظة" : "Governorate"}</th>
                <th className="text-end py-1">{isRtl ? "حالات" : "Cases"}</th>
                <th className="text-end py-1">{isRtl ? "خِدمات" : "Services"}</th>
                <th className="text-end py-1">{isRtl ? "مُستَجيبون" : "Responders"}</th>
                <th className="text-end py-1">{isRtl ? "فَجوة %" : "Gap %"}</th>
              </tr>
            </thead>
            <tbody>
              {summary?.byGovernorate.map((r) => (
                <tr key={r.governorate} className="border-b">
                  <td className="py-1">{r.governorate}</td>
                  <td className="text-end py-1">{r.openCases}</td>
                  <td className="text-end py-1">{r.services}</td>
                  <td className="text-end py-1">{r.responders}</td>
                  <td className="text-end py-1">{Math.round(r.gapScore * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>

      <div className="rc-no-print">
        <Footer />
      </div>
    </div>
  );
}

function polygonForGov(g: GazaGovernorate): [number, number][] {
  const [[s, w], [n, e]] = g.bounds;
  return [
    [s, w],
    [s, e],
    [n, e],
    [n, w],
  ];
}

interface FiltersPanelProps {
  isRtl: boolean;
  needFilter: string[];
  toggleNeed: (n: string) => void;
  urgencyFilter: string[];
  toggleUrg: (u: string) => void;
  timeWindow: TimeWindow;
  setTimeWindow: (t: TimeWindow) => void;
  orgs: Org[];
  orgFilter: string;
  setOrgFilter: (s: string) => void;
}

function FiltersPanel({
  isRtl,
  needFilter,
  toggleNeed,
  urgencyFilter,
  toggleUrg,
  timeWindow,
  setTimeWindow,
  orgs,
  orgFilter,
  setOrgFilter,
}: FiltersPanelProps) {
  return (
    <div className="space-y-5">
      <section>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">
          {isRtl ? "نَوع الاِحتِياج" : "Need types"}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {NEED_TYPES.map((n) => {
            const on = needFilter.includes(n);
            return (
              <button
                key={n}
                onClick={() => toggleNeed(n)}
                data-testid={`chip-need-${n}`}
                className={`text-[11px] px-2 py-1 rounded-full border transition ${
                  on
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-foreground border-border hover:bg-muted"
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">
          {isRtl ? "دَرَجة الإِلحاح" : "Urgency"}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {URGENCY_LEVELS.map((u) => {
            const on = urgencyFilter.includes(u);
            return (
              <button
                key={u}
                onClick={() => toggleUrg(u)}
                data-testid={`chip-urgency-${u}`}
                className={`text-[11px] px-2 py-1 rounded-full border transition ${
                  on
                    ? "text-white border-transparent"
                    : "bg-background text-foreground border-border hover:bg-muted"
                }`}
                style={on ? { background: URGENCY_COLOR[u] } : undefined}
              >
                {u}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">
          {isRtl ? "النّافِذة الزَّمَنِيّة" : "Time window"}
        </div>
        <div role="radiogroup" className="flex gap-2 text-xs">
          {(["24h", "7d", "all"] as TimeWindow[]).map((t) => (
            <label key={t} className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="radio"
                name="time-window"
                checked={timeWindow === t}
                onChange={() => setTimeWindow(t)}
                data-testid={`radio-time-${t}`}
              />
              {t}
            </label>
          ))}
        </div>
      </section>

      <section>
        <label className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1 block">
          {isRtl ? "المُؤَسَّسة" : "Organization"}
        </label>
        <select
          value={orgFilter}
          onChange={(e) => setOrgFilter(e.target.value)}
          className="w-full text-xs px-2 py-1.5 rounded border border-border bg-background"
          data-testid="select-org"
        >
          <option value="">{isRtl ? "كُلّ المُؤَسَّسات" : "All organizations"}</option>
          {orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {(isRtl ? o.nameAr : o.nameEn) || o.slug || o.id}
            </option>
          ))}
        </select>
      </section>

      <section className="pt-3 border-t border-border text-[11px] text-muted-foreground leading-relaxed">
        <Activity className="inline h-3 w-3 me-1" />
        {isRtl
          ? "البَيانات تَجميعيّة فَقَط — لا تَحتَوي مَعلومات شَخصيّة."
          : "Data shown is aggregated only — no personal information is exposed."}
      </section>
    </div>
  );
}
