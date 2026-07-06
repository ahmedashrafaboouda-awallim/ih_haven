import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { DataState } from "@/components/ui/data-state";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  AlertTriangle,
  Bomb,
  Flame,
  Home as HomeIcon,
  HeartCrack,
  Truck,
  HelpCircle,
  Loader2,
  Map as MapIcon,
  List,
  ShieldCheck,
  Plus,
  Users,
  MapPin,
  Clock,
} from "lucide-react";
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

if (typeof window !== "undefined") {
  delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: () => string })._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  });
}

const KINDS = [
  "airstrike",
  "shelling",
  "explosion",
  "displacement",
  "casualty",
  "aid_obstruction",
  "other",
] as const;
type Kind = (typeof KINDS)[number];

const SEVERITIES = ["minor", "moderate", "severe", "catastrophic"] as const;
type Severity = (typeof SEVERITIES)[number];

const SOURCES = ["witness", "aggregated_news", "partner", "other"] as const;
type Source = (typeof SOURCES)[number];

type Incident = {
  id: string;
  kindKey: string;
  titleAr: string;
  descriptionAr: string;
  descriptionEn: string | null;
  lat: number | null;
  lng: number | null;
  locationName: string;
  governorate: string;
  area: string | null;
  occurredAt: string;
  severity: string;
  evidenceUrls: string | null;
  witnessCount: number;
  sourceKey: string;
  status: string;
  verifiedAt: string | null;
  createdAt: string;
};

const KIND_META: Record<string, { ar: string; en: string; Icon: React.ComponentType<{ className?: string }> }> = {
  airstrike: { ar: "غارة جوية", en: "Airstrike", Icon: Bomb },
  shelling: { ar: "قصف", en: "Shelling", Icon: Bomb },
  explosion: { ar: "انفجار", en: "Explosion", Icon: Flame },
  displacement: { ar: "نزوح", en: "Displacement", Icon: HomeIcon },
  casualty: { ar: "إصابات", en: "Casualty", Icon: HeartCrack },
  aid_obstruction: { ar: "إعاقة إغاثة", en: "Aid obstruction", Icon: Truck },
  other: { ar: "أخرى", en: "Other", Icon: HelpCircle },
};

const SEVERITY_META: Record<string, { ar: string; en: string; tone: string; color: string }> = {
  minor: {
    ar: "طفيف",
    en: "Minor",
    tone: "bg-blue-500 text-white border-blue-600",
    color: "#2563eb",
  },
  moderate: {
    ar: "متوسط",
    en: "Moderate",
    tone: "bg-amber-400 text-amber-950 border-amber-500",
    color: "#facc15",
  },
  severe: {
    ar: "شديد",
    en: "Severe",
    tone: "bg-orange-500 text-white border-orange-600",
    color: "#f97316",
  },
  catastrophic: {
    ar: "كارثي",
    en: "Catastrophic",
    tone: "bg-rose-600 text-white border-rose-700",
    color: "#dc2626",
  },
};

const SOURCE_LABEL: Record<string, { ar: string; en: string }> = {
  witness: { ar: "شاهد عيان", en: "Eyewitness" },
  aggregated_news: { ar: "أخبار مجمّعة", en: "Aggregated news" },
  partner: { ar: "شريك ميداني", en: "Field partner" },
  other: { ar: "أخرى", en: "Other" },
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

function relativeTime(iso: string, isRtl: boolean): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 0) return new Date(iso).toLocaleString();
  const min = Math.floor(ms / 60000);
  if (min < 1) return isRtl ? "قبل لحظات" : "moments ago";
  if (min < 60) return isRtl ? `قبل ${min} دقيقة` : `${min}m ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return isRtl ? `قبل ${h} ساعة` : `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return isRtl ? `قبل ${d} يوم` : `${d}d ago`;
  const mo = Math.floor(d / 30);
  return isRtl ? `قبل ${mo} شهر` : `${mo}mo ago`;
}

type Window = "24h" | "7d" | "30d" | "all";

export default function Incidents() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [items, setItems] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [view, setView] = useState<"list" | "map">("list");
  const [gov, setGov] = useState<string>("");
  const [kind, setKind] = useState<string>("");
  const [severity, setSeverity] = useState<string>("");
  const [windowChip, setWindowChip] = useState<Window>("7d");
  const [reportOpen, setReportOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      if (gov) params.set("governorate", gov);
      if (kind) params.set("kind", kind);
      if (severity) params.set("severity", severity);
      if (windowChip !== "all") {
        const ms =
          windowChip === "24h" ? 86400000 : windowChip === "7d" ? 7 * 86400000 : 30 * 86400000;
        params.set("dateFrom", new Date(Date.now() - ms).toISOString());
      }
      params.set("pageSize", "200");
      const r = await fetch(`${API_BASE}/incidents?${params.toString()}`);
      if (!r.ok) throw new Error("load");
      const j = (await r.json()) as { entries: Incident[] };
      setItems(j.entries);
    } catch {
      setError(true);
      toast({ title: isRtl ? "تعذّر التحميل" : "Failed to load", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [gov, kind, severity, windowChip, isRtl, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const mapped = useMemo(
    () => items.filter((i) => typeof i.lat === "number" && typeof i.lng === "number"),
    [items],
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <section className="border-b border-border/60 bg-gradient-to-br from-rose-50/40 via-background to-amber-50/30 dark:from-rose-950/10 dark:to-amber-950/10">
          <div className="container mx-auto max-w-6xl px-5 lg:px-8 py-12 md:py-16">
            <Badge variant="outline" className="mb-4 text-[11px] uppercase tracking-wider">
              <AlertTriangle className="h-3 w-3 me-1" />
              {isRtl ? "بلاغات ميدانية موثَّقة" : "Verified field reports"}
            </Badge>
            <h1 className="text-display-2 text-balance">
              {isRtl ? "خريطة البلاغات الميدانية" : "Field Incident Map"}
            </h1>
            <p className="mt-4 max-w-2xl text-muted-foreground leading-relaxed">
              {isRtl
                ? "خريطة حيّة بالغارات والقصف والنزوح وعرقلة الإغاثة في غزة. كلّ بلاغ يخضع للتحقّق قبل النشر، وهويّة المُبلِّغ محفوظة دائمًا."
                : "A live map of airstrikes, shelling, displacement and aid obstruction across Gaza. Every report is verified before publication; reporter identity is always protected."}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Dialog open={reportOpen} onOpenChange={setReportOpen}>
                <DialogTrigger asChild>
                  <Button size="lg" className="gap-2" data-testid="incidents-report-cta">
                    <Plus className="h-4 w-4" />
                    {isRtl ? "أبلغ عن حادثة" : "Report an incident"}
                  </Button>
                </DialogTrigger>
                <ReportIncidentDialog
                  onClose={() => setReportOpen(false)}
                  onSubmitted={() => { setReportOpen(false); void load(); }}
                />
              </Dialog>
            </div>
          </div>
        </section>

        <section className="border-b border-border/60 bg-muted/20">
          <div className="container mx-auto max-w-6xl px-5 lg:px-8 py-5">
            <div className="rounded-lg border border-border/60 bg-card/60 p-4 flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                {isRtl
                  ? "هذه الخريطة لا تُستخدم لاستهداف أحد. هويّة المُبلِّغين مخفيّة دائمًا. الإبلاغ الكاذب جريمة. يتمّ التحقّق قبل النشر."
                  : "This map is never used to target anyone. Reporter identities are always hidden. False reporting is a crime. All entries are verified before publication."}
              </p>
            </div>
          </div>
        </section>

        <section className="container mx-auto max-w-6xl px-5 lg:px-8 py-8">
          <div className="mb-6 flex flex-wrap gap-2">
            {(["24h", "7d", "30d", "all"] as Window[]).map((w) => {
              const active = windowChip === w;
              const labels: Record<Window, { ar: string; en: string }> = {
                "24h": { ar: "آخر ٢٤ ساعة", en: "Last 24h" },
                "7d": { ar: "آخر ٧ أيام", en: "Last 7 days" },
                "30d": { ar: "آخر ٣٠ يوم", en: "Last 30 days" },
                all: { ar: "الكل", en: "All time" },
              };
              return (
                <button
                  key={w}
                  onClick={() => setWindowChip(w)}
                  className={`text-[12px] px-3 py-1.5 rounded-full border ${active ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground border-border hover:border-primary/40"}`}
                  data-testid={`incidents-window-${w}`}
                >
                  {isRtl ? labels[w].ar : labels[w].en}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
            <Select value={gov || "all"} onValueChange={(v) => setGov(v === "all" ? "" : v)}>
              <SelectTrigger data-testid="incidents-gov-filter" aria-label={isRtl ? "تصفية حسب المحافظة" : "Filter by governorate"}>
                <SelectValue placeholder={isRtl ? "كل المحافظات" : "All governorates"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل المحافظات" : "All governorates"}</SelectItem>
                {GOVERNORATES.map((g) => (
                  <SelectItem key={g.slug} value={g.value}>{govLabel(g.value, isRtl)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={kind || "all"} onValueChange={(v) => setKind(v === "all" ? "" : v)}>
              <SelectTrigger data-testid="incidents-kind-filter" aria-label={isRtl ? "تصفية حسب النوع" : "Filter by kind"}>
                <SelectValue placeholder={isRtl ? "كل الأنواع" : "All kinds"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل الأنواع" : "All kinds"}</SelectItem>
                {KINDS.map((k) => (
                  <SelectItem key={k} value={k}>{isRtl ? KIND_META[k].ar : KIND_META[k].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={severity || "all"} onValueChange={(v) => setSeverity(v === "all" ? "" : v)}>
              <SelectTrigger data-testid="incidents-severity-filter" aria-label={isRtl ? "تصفية حسب الشدّة" : "Filter by severity"}>
                <SelectValue placeholder={isRtl ? "كل الشدّات" : "All severities"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل الشدّات" : "All severities"}</SelectItem>
                {SEVERITIES.map((s) => (
                  <SelectItem key={s} value={s}>{isRtl ? SEVERITY_META[s].ar : SEVERITY_META[s].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-muted-foreground">
              {isRtl
                ? `${items.length} بلاغ${mapped.length < items.length ? ` · ${mapped.length} على الخريطة` : ""}`
                : `${items.length} report${items.length === 1 ? "" : "s"}${mapped.length < items.length ? ` · ${mapped.length} on the map` : ""}`}
            </div>
            <div className="inline-flex rounded-lg border border-border p-0.5 bg-card">
              <Button size="sm" variant={view === "list" ? "default" : "ghost"} onClick={() => setView("list")} className="h-8" data-testid="incidents-view-list">
                <List className="h-4 w-4 me-1" />
                {isRtl ? "قائمة" : "List"}
              </Button>
              <Button size="sm" variant={view === "map" ? "default" : "ghost"} onClick={() => setView("map")} className="h-8" data-testid="incidents-view-map">
                <MapIcon className="h-4 w-4 me-1" />
                {isRtl ? "خريطة" : "Map"}
              </Button>
            </div>
          </div>

          <DataState
            isLoading={loading}
            isError={error}
            onRetry={() => void load()}
          >
          {items.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                {isRtl ? "لا توجد بلاغات تطابق هذه الفلاتر." : "No reports match these filters."}
              </CardContent>
            </Card>
          ) : view === "map" ? (
            <div className="rounded-2xl overflow-hidden border border-border" data-testid="incidents-map">
              <MapContainer
                center={[31.5, 34.45]}
                zoom={11}
                scrollWheelZoom
                style={{ height: "560px", width: "100%" }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {mapped.map((i) => (
                  <CircleMarker
                    key={i.id}
                    center={[i.lat as number, i.lng as number]}
                    radius={10}
                    pathOptions={{
                      color: SEVERITY_META[i.severity]?.color ?? "#737373",
                      fillColor: SEVERITY_META[i.severity]?.color ?? "#737373",
                      fillOpacity: 0.8,
                      weight: 2,
                    }}
                  >
                    <Popup>
                      <div className="text-sm space-y-1" dir={isRtl ? "rtl" : "ltr"}>
                        <div className="font-semibold text-base">{i.titleAr}</div>
                        <div className="text-xs text-muted-foreground">
                          {(isRtl ? KIND_META[i.kindKey]?.ar : KIND_META[i.kindKey]?.en) ?? i.kindKey}
                          {" · "}{govLabel(i.governorate, isRtl)}
                          {i.area ? ` · ${i.area}` : ""}
                        </div>
                        <div>
                          <span
                            className="inline-block px-2 py-0.5 rounded text-xs"
                            style={{ backgroundColor: SEVERITY_META[i.severity]?.color, color: "white" }}
                          >
                            {(isRtl ? SEVERITY_META[i.severity]?.ar : SEVERITY_META[i.severity]?.en) ?? i.severity}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">{relativeTime(i.occurredAt, isRtl)}</div>
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}
                {mapped.length === 0 && (
                  <Marker position={[31.5, 34.45]}>
                    <Popup>
                      {isRtl
                        ? "لا توجد بلاغات بإحداثيات لهذه التصفية."
                        : "No reports with coordinates match this filter."}
                    </Popup>
                  </Marker>
                )}
              </MapContainer>
              <div className="flex flex-wrap items-center gap-3 px-3 py-2 text-xs text-muted-foreground bg-card/50 border-t">
                <span className="font-semibold">{isRtl ? "مفتاح الشدّة:" : "Severity legend:"}</span>
                {SEVERITIES.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: SEVERITY_META[s].color }} />
                    {isRtl ? SEVERITY_META[s].ar : SEVERITY_META[s].en}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {items.map((i) => <IncidentCard key={i.id} incident={i} />)}
            </div>
          )}
          </DataState>
        </section>
      </main>
      <Footer />
    </div>
  );
}

function IncidentCard({ incident }: { incident: Incident }) {
  const { isRtl } = useLanguage();
  const meta = KIND_META[incident.kindKey] ?? KIND_META.other;
  const sev = SEVERITY_META[incident.severity] ?? SEVERITY_META.moderate;
  const Icon = meta.Icon;
  const desc = isRtl
    ? incident.descriptionAr
    : (incident.descriptionEn || incident.descriptionAr);

  return (
    <article
      className={`rounded-xl border bg-card p-5 flex flex-col gap-3 transition-colors ${incident.severity === "catastrophic" ? "border-rose-300 ring-1 ring-rose-200/50" : "border-border/60 hover:border-primary/40"}`}
      data-testid={`incident-card-${incident.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex items-start gap-3">
          <div className="h-10 w-10 rounded-lg bg-muted/60 flex items-center justify-center text-muted-foreground shrink-0">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-medium text-base leading-snug">{incident.titleAr || (isRtl ? "بلاغ" : "Incident")}</h3>
            <p className="text-xs text-muted-foreground mt-0.5 inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {relativeTime(incident.occurredAt, isRtl)}
            </p>
          </div>
        </div>
        <Badge className={sev.tone}>{isRtl ? sev.ar : sev.en}</Badge>
      </div>

      {desc && <p className="text-sm text-muted-foreground line-clamp-3">{desc}</p>}

      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        <Badge variant="outline" className="text-[10.5px]">
          <MapPin className="h-3 w-3 me-1" />
          {govLabel(incident.governorate, isRtl)}
          {incident.area ? ` · ${incident.area}` : ""}
        </Badge>
        <Badge variant="outline" className="text-[10.5px]">
          {isRtl ? meta.ar : meta.en}
        </Badge>
        {incident.witnessCount > 1 && (
          <Badge variant="outline" className="text-[10.5px]">
            <Users className="h-3 w-3 me-1" />
            {isRtl
              ? `بلَّغ به ${incident.witnessCount} شاهد`
              : `Shared by ${incident.witnessCount} witnesses`}
          </Badge>
        )}
        <Badge variant="secondary" className="text-[10.5px]">
          {(isRtl ? SOURCE_LABEL[incident.sourceKey]?.ar : SOURCE_LABEL[incident.sourceKey]?.en) ?? incident.sourceKey}
        </Badge>
      </div>

      {incident.locationName && (
        <div className="text-xs text-muted-foreground border-t pt-2">
          {isRtl ? "الموقع: " : "Location: "}{incident.locationName}
        </div>
      )}
    </article>
  );
}

function ReportIncidentDialog({ onClose, onSubmitted }: { onClose: () => void; onSubmitted: () => void }) {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    kindKey: "airstrike" as Kind,
    titleAr: "",
    descriptionAr: "",
    descriptionEn: "",
    locationName: "",
    governorate: "",
    area: "",
    occurredAt: new Date().toISOString().slice(0, 16),
    severity: "moderate" as Severity,
    reporterName: "",
    reporterContact: "",
    evidenceUrls: "",
    witnessCount: "1",
    sourceKey: "witness" as Source,
    lat: "",
    lng: "",
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.governorate) {
      toast({ title: isRtl ? "المحافظة مطلوبة" : "Governorate required", variant: "destructive" });
      return;
    }
    if (!form.titleAr.trim()) {
      toast({ title: isRtl ? "العنوان مطلوب" : "Title required", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        kindKey: form.kindKey,
        titleAr: form.titleAr,
        descriptionAr: form.descriptionAr,
        descriptionEn: form.descriptionEn || null,
        locationName: form.locationName,
        governorate: form.governorate,
        area: form.area || null,
        occurredAt: form.occurredAt ? new Date(form.occurredAt).toISOString() : new Date().toISOString(),
        severity: form.severity,
        reporterName: form.reporterName || null,
        reporterContact: form.reporterContact || null,
        evidenceUrls: form.evidenceUrls || null,
        witnessCount: Number(form.witnessCount) || 1,
        sourceKey: form.sourceKey,
      };
      if (form.lat) payload.lat = Number(form.lat);
      if (form.lng) payload.lng = Number(form.lng);
      const r = await fetch(`${API_BASE}/incidents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{isRtl ? "أبلغ عن حادثة" : "Report an incident"}</DialogTitle>
        <DialogDescription>
          {isRtl
            ? "هويّتك مخفيّة. الإبلاغ الكاذب جريمة. يتم التحقّق قبل النشر."
            : "Your identity is hidden. False reporting is a crime. All reports are verified before publication."}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label>{isRtl ? "نوع الحادثة" : "Kind"}</Label>
            <Select value={form.kindKey} onValueChange={(v) => setForm({ ...form, kindKey: v as Kind })}>
              <SelectTrigger aria-label={isRtl ? "نوع الحادثة" : "Kind"}><SelectValue /></SelectTrigger>
              <SelectContent>
                {KINDS.map((k) => (
                  <SelectItem key={k} value={k}>{isRtl ? KIND_META[k].ar : KIND_META[k].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{isRtl ? "الشدّة" : "Severity"}</Label>
            <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v as Severity })}>
              <SelectTrigger aria-label={isRtl ? "الشدّة" : "Severity"}><SelectValue /></SelectTrigger>
              <SelectContent>
                {SEVERITIES.map((s) => (
                  <SelectItem key={s} value={s}>{isRtl ? SEVERITY_META[s].ar : SEVERITY_META[s].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "العنوان (بالعربية)" : "Title (Arabic)"} *</Label>
            <Input value={form.titleAr} onChange={(e) => setForm({ ...form, titleAr: e.target.value })} aria-label={isRtl ? "العنوان (بالعربية)" : "Title (Arabic)"} />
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
            <Input value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} aria-label={isRtl ? "المنطقة" : "Area"} />
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "اسم المكان (مدرسة، مستشفى، شارع…)" : "Location name (school, hospital, street…)"}</Label>
            <Input value={form.locationName} onChange={(e) => setForm({ ...form, locationName: e.target.value })} aria-label={isRtl ? "اسم المكان (مدرسة، مستشفى، شارع…)" : "Location name (school, hospital, street…)"} />
          </div>
          <div>
            <Label>{isRtl ? "خط العرض (lat)" : "Latitude"}</Label>
            <Input value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} placeholder="31.5" inputMode="decimal" aria-label={isRtl ? "خط العرض (lat)" : "Latitude"} />
          </div>
          <div>
            <Label>{isRtl ? "خط الطول (lng)" : "Longitude"}</Label>
            <Input value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} placeholder="34.45" inputMode="decimal" aria-label={isRtl ? "خط الطول (lng)" : "Longitude"} />
          </div>
          <div>
            <Label>{isRtl ? "وقت وقوع الحادثة" : "When it happened"}</Label>
            <Input type="datetime-local" value={form.occurredAt} onChange={(e) => setForm({ ...form, occurredAt: e.target.value })} aria-label={isRtl ? "وقت وقوع الحادثة" : "When it happened"} />
          </div>
          <div>
            <Label>{isRtl ? "عدد الشهود" : "Witness count"}</Label>
            <Input type="number" min="1" value={form.witnessCount} onChange={(e) => setForm({ ...form, witnessCount: e.target.value })} aria-label={isRtl ? "عدد الشهود" : "Witness count"} />
          </div>
          <div>
            <Label>{isRtl ? "المصدر" : "Source"}</Label>
            <Select value={form.sourceKey} onValueChange={(v) => setForm({ ...form, sourceKey: v as Source })}>
              <SelectTrigger aria-label={isRtl ? "المصدر" : "Source"}><SelectValue /></SelectTrigger>
              <SelectContent>
                {SOURCES.map((s) => (
                  <SelectItem key={s} value={s}>{isRtl ? SOURCE_LABEL[s].ar : SOURCE_LABEL[s].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "وصف بالعربية" : "Description (Arabic)"}</Label>
            <Textarea rows={3} value={form.descriptionAr} onChange={(e) => setForm({ ...form, descriptionAr: e.target.value })} aria-label={isRtl ? "وصف بالعربية" : "Description (Arabic)"} />
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "وصف بالإنجليزية (اختياري)" : "Description (English, optional)"}</Label>
            <Textarea rows={3} value={form.descriptionEn} onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })} aria-label={isRtl ? "وصف بالإنجليزية (اختياري)" : "Description (English, optional)"} />
          </div>
          <div className="md:col-span-2">
            <Label>{isRtl ? "روابط أدلّة (صور/فيديو، مفصولة بفواصل)" : "Evidence links (photos/video, comma-separated)"}</Label>
            <Input value={form.evidenceUrls} onChange={(e) => setForm({ ...form, evidenceUrls: e.target.value })} dir="ltr" aria-label={isRtl ? "روابط أدلّة (صور/فيديو، مفصولة بفواصل)" : "Evidence links (photos/video, comma-separated)"} />
          </div>
          <div>
            <Label>{isRtl ? "اسمك (سرّي)" : "Your name (private)"}</Label>
            <Input value={form.reporterName} onChange={(e) => setForm({ ...form, reporterName: e.target.value })} aria-label={isRtl ? "اسمك (سرّي)" : "Your name (private)"} />
          </div>
          <div>
            <Label>{isRtl ? "وسيلة تواصل (سرّية)" : "Contact (private)"}</Label>
            <Input value={form.reporterContact} onChange={(e) => setForm({ ...form, reporterContact: e.target.value })} aria-label={isRtl ? "وسيلة تواصل (سرّية)" : "Contact (private)"} />
          </div>
        </div>
        <div className="rounded-md border border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-900 p-3 text-xs text-amber-900 dark:text-amber-100">
          {isRtl
            ? "بياناتك الشخصية تُحفظ سرّيًا للمراجعة فقط ولن تظهر علنًا أبدًا."
            : "Your personal info is stored privately for review only and will never be shown publicly."}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            {isRtl ? "إلغاء" : "Cancel"}
          </Button>
          <Button type="submit" disabled={submitting} data-testid="incident-submit">
            {submitting ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <AlertTriangle className="h-4 w-4 me-2" />}
            {isRtl ? "إرسال البلاغ" : "Send report"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
