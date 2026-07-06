import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GOVERNORATES } from "@/components/ListingCard";
import { FeatureCard, type FeatureTone } from "@/components/ui/feature-card";
import {
  Truck,
  ShieldCheck,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  CalendarDays,
  MapPin,
  Users,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { PageMeta, ogImageUrl } from "@/components/seo/PageMeta";
import { ShareButtons } from "@/components/share/ShareButtons";
import { DataState } from "@/components/ui/data-state";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type ConfirmationCounts = { received: number; partial: number; not_received: number };
type Distribution = {
  id: string;
  orgName: string;
  convoyTitleAr: string;
  convoyTitleEn: string;
  cargoSummaryAr: string;
  cargoSummaryEn: string;
  cargoCategories: string[];
  plannedDate: string | null;
  targetGovernorate: string;
  targetArea: string;
  estimatedBeneficiaries: number | null;
  status: string;
  verifiedAt: string | null;
  createdAt: string;
  confirmationCounts: ConfirmationCounts;
};
type ListResp = { total: number; page: number; pageSize: number; entries: Distribution[] };
type Stats = {
  totalVerified: number;
  totalDelivered: number;
  totalBeneficiariesServed: number;
  topGovernorates: Array<{ governorate: string; count: number }>;
};

const STATUSES = ["all", "planned", "in_transit", "delivered"] as const;

const STATUS_LABEL: Record<string, { ar: string; en: string }> = {
  all: { ar: "الكل", en: "All" },
  planned: { ar: "مُخطّطة", en: "Planned" },
  in_transit: { ar: "في الطريق", en: "In transit" },
  delivered: { ar: "تم التسليم", en: "Delivered" },
  cancelled: { ar: "ملغاة", en: "Cancelled" },
};

const STATUS_TONE: Record<string, string> = {
  planned: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300",
  in_transit: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300",
  delivered: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300",
  cancelled: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900/40 dark:text-slate-300",
};

// Status → FeatureCard tone (in_transit's blue maps to the on-brand teal).
const STATUS_FTONE: Record<string, FeatureTone> = {
  planned: "amber",
  in_transit: "primary",
  delivered: "emerald",
  cancelled: "neutral",
};

export const CARGO_LABEL: Record<string, { ar: string; en: string; tone: string }> = {
  food: { ar: "غذاء", en: "Food", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" },
  water: { ar: "ماء", en: "Water", tone: "bg-sky-100 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300" },
  medicine: { ar: "دواء", en: "Medicine", tone: "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300" },
  blankets: { ar: "بطّانيات", en: "Blankets", tone: "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300" },
  hygiene: { ar: "نظافة", en: "Hygiene", tone: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300" },
  other: { ar: "أخرى", en: "Other", tone: "bg-slate-100 text-slate-800 dark:bg-slate-900/40 dark:text-slate-300" },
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

function formatDate(iso: string | null, lang: "ar" | "en"): string {
  if (!iso) return lang === "ar" ? "غير محدد" : "Unscheduled";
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

export default function AidDistributions() {
  const { language, isRtl } = useLanguage();
  const lang: "ar" | "en" = language === "ar" ? "ar" : "en";

  const [status, setStatus] = useState<string>("all");
  const [gov, setGov] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [q, setQ] = useState("");

  const [data, setData] = useState<ListResp | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Extracted into useCallback so the DataState retry block can re-invoke it.
  const fetchList = useCallback(() => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (gov !== "all") params.set("governorate", gov);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (q.trim()) params.set("q", q.trim());
    params.set("pageSize", "60");
    fetch(`${API_BASE}/aid-distributions?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error("network");
        return r.json() as Promise<ListResp>;
      })
      .then(setData)
      .catch(() => setError(isRtl ? "تعذّر تحميل القوافل." : "Could not load convoys."))
      .finally(() => setLoading(false));
  }, [status, gov, dateFrom, dateTo, q, isRtl]);

  useEffect(() => {
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, gov, dateFrom, dateTo]);

  useEffect(() => {
    const id = setTimeout(fetchList, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  useEffect(() => {
    fetch(`${API_BASE}/aid-distributions/stats/summary`)
      .then((r) => r.json() as Promise<Stats>)
      .then(setStats)
      .catch(() => {});
  }, []);

  const thisMonth = useMemo(() => {
    if (!data) return 0;
    const now = new Date();
    return data.entries.filter((e) => {
      if (!e.plannedDate) return false;
      const d = new Date(e.plannedDate);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }).length;
  }, [data]);

  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  const pageTitle = isRtl
    ? "قَوافِل الإِغاثة المُوَثَّقة في غَزّة"
    : "Verified Aid Convoys in Gaza";
  const pageDesc = isRtl
    ? "شُرَكاؤُنا يَنشُرون تَفاصيل قَوافِل الإِغاثة المُخَطَّطة، وَيَستَطيع المُستَفيدون وَالمُتَطَوِّعون تَأكيد الاِستِلام أَو الإِبلاغ عَن أَيّ خَلَل."
    : "Our partners publish details of planned aid convoys; beneficiaries, volunteers, and observers can confirm receipt or report disputes.";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <PageMeta
        title={pageTitle}
        description={pageDesc}
        image={ogImageUrl({
          title: pageTitle,
          subtitle: pageDesc,
          kind: "distribution",
          bg: "/partners/audience-responders.webp",
        })}
        type="website"
      />
      <Navbar />
      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="border-b bg-gradient-to-b from-primary/[0.07] via-primary/[0.03] to-transparent">
          <div className="container mx-auto px-4 py-12 md:py-16 max-w-6xl">
            <Badge variant="outline" className="mb-4 inline-flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5" />
              {isRtl ? "شفافية الإغاثة" : "Aid transparency"}
            </Badge>
            <h1 className="text-display-2 text-balance mb-4">
              {isRtl ? "قوافل الإغاثة الموثّقة" : "Verified Aid Convoys"}
            </h1>
            <p className="text-lg text-muted-foreground max-w-3xl leading-relaxed">
              {isRtl
                ? "ينشر شركاؤنا تفاصيل قوافل الإغاثة المُخطّطة، ويستطيع المستفيدون والمتطوّعون والمراقبون تأكيد الاستلام أو الإبلاغ عن أيّ خلل. شفافيةٌ كاملة، خدمةً للأمانة الإنسانية."
                : "Our partners publish their planned aid convoys, and beneficiaries, volunteers, and observers can confirm receipt or report disputes. Full transparency in service of humanitarian trust."}
            </p>

            {/* Stats */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card><CardContent className="p-5">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {isRtl ? "تم التسليم" : "Delivered convoys"}
                </div>
                <div className="mt-1 text-3xl font-display font-semibold">
                  {stats ? stats.totalDelivered.toLocaleString(isRtl ? "ar-EG" : "en") : "—"}
                </div>
              </CardContent></Card>
              <Card><CardContent className="p-5">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {isRtl ? "مستفيدون مُخدَمون" : "Beneficiaries served"}
                </div>
                <div className="mt-1 text-3xl font-display font-semibold">
                  {stats ? stats.totalBeneficiariesServed.toLocaleString(isRtl ? "ar-EG" : "en") : "—"}
                </div>
              </CardContent></Card>
              <Card><CardContent className="p-5">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {isRtl ? "خلال هذا الشهر" : "This month (visible)"}
                </div>
                <div className="mt-1 text-3xl font-display font-semibold">
                  {thisMonth.toLocaleString(isRtl ? "ar-EG" : "en")}
                </div>
              </CardContent></Card>
            </div>

            <div className="mt-8 rounded-xl border border-primary/20 bg-primary/[0.04] p-5 flex gap-3">
              <ShieldCheck className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-foreground mb-1">
                  {isRtl ? "بياناتنا مفتوحة، خصوصية المُبلِّغين محفوظة" : "Open data, private reporters"}
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  {isRtl
                    ? "ننشر تفاصيل القافلة علنًا، ولكن لا نُظهر معلومات الاتصال للمُبلِّغين أبدًا. كل تأكيد يُسجَّل ويُعرَض دون كشف هويّة من أبلغ."
                    : "We publish convoy details openly, but never expose contact details for individual reporters. Every confirmation is recorded and shown without disclosing the reporter's identity."}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <ShareButtons
                title={pageTitle}
                text={pageDesc}
                testIdPrefix="aid-share"
                variant="compact"
              />
            </div>
          </div>
        </section>

        {/* Filters */}
        <section className="container mx-auto px-4 py-8 max-w-6xl">
          <div className="flex flex-wrap gap-2 mb-4">
            {STATUSES.map((s) => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={`px-3 py-1.5 text-sm rounded-full border transition-colors ${
                  status === s
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground hover:text-foreground border-border"
                }`}
                data-testid={`aid-status-chip-${s}`}
              >
                {STATUS_LABEL[s][lang]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search className="absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-muted-foreground" aria-hidden />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={isRtl ? "ابحث باسم المنظمة أو القافلة…" : "Search by org or convoy…"}
                aria-label={isRtl ? "ابحث باسم المنظمة أو القافلة" : "Search by org or convoy"}
                className="ps-9"
                data-testid="aid-search"
              />
            </div>
            <Select value={gov} onValueChange={setGov}>
              <SelectTrigger data-testid="aid-gov-filter" aria-label={isRtl ? "المحافظة" : "Governorate"}>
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
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label={isRtl ? "من تاريخ" : "From"}
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label={isRtl ? "إلى تاريخ" : "To"}
              />
            </div>
          </div>

          {/* Results — loading + error route through DataState for the branded
              skeleton and bilingual retry block. The filter-aware empty state
              below stays as children since it offers richer guidance than a
              generic Empty (see Services.tsx). */}
          <div className="mt-6">
            <DataState
              isLoading={loading}
              isError={!!error}
              onRetry={fetchList}
              errorDescription={error}
              skeleton={
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-hidden="true">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-48 w-full rounded-xl border border-border bg-muted/40 rc-shimmer" />
                  ))}
                  <span className="sr-only" aria-live="polite">{isRtl ? "جارٍ التحميل…" : "Loading…"}</span>
                </div>
              }
            >
            {data && data.entries.length === 0 && (
              <div className="text-center py-16 text-muted-foreground">
                <Truck className="h-10 w-10 mx-auto mb-3 opacity-40" />
                <p className="max-w-md mx-auto">
                  {isRtl
                    ? "لا توجد قوافل تطابق هذه المرشحات حتى الآن."
                    : "No convoys match these filters yet."}
                </p>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data?.entries.map((e) => {
                const title = lang === "ar" ? e.convoyTitleAr || e.convoyTitleEn : e.convoyTitleEn || e.convoyTitleAr;
                const cargo = lang === "ar" ? e.cargoSummaryAr || e.cargoSummaryEn : e.cargoSummaryEn || e.cargoSummaryAr;
                return (
                  <FeatureCard
                    key={e.id}
                    motif
                    motifTone={STATUS_FTONE[e.status] ?? "neutral"}
                    badge={<Truck className="h-5 w-5" aria-hidden />}
                    title={title || "—"}
                    status={{
                      label: STATUS_LABEL[e.status]?.[lang] ?? e.status,
                      tone: STATUS_FTONE[e.status] ?? "neutral",
                    }}
                  >
                    {e.orgName && (
                      <div className="mt-2 text-xs text-muted-foreground truncate">{e.orgName}</div>
                    )}

                    {cargo && (
                      <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{cargo}</p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(e.cargoCategories ?? []).map((c) => (
                        <span key={c} className={`text-[11px] px-2 py-0.5 rounded-full border-0 ${CARGO_LABEL[c]?.tone ?? ""}`}>
                          {CARGO_LABEL[c]?.[lang] ?? c}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 text-xs text-muted-foreground space-y-1">
                      <div className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" />
                        {govLabel(e.targetGovernorate, isRtl)}{e.targetArea ? ` · ${e.targetArea}` : ""}
                      </div>
                      <div className="inline-flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {formatDate(e.plannedDate, lang)}
                      </div>
                      {e.estimatedBeneficiaries != null && (
                        <div className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5" />
                          {e.estimatedBeneficiaries.toLocaleString(isRtl ? "ar-EG" : "en")}{" "}
                          {isRtl ? "مستفيد تقريبًا" : "beneficiaries est."}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        {isRtl ? `استُلم (${e.confirmationCounts.received})` : `Received (${e.confirmationCounts.received})`}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-300">
                        <AlertTriangle className="h-3 w-3" />
                        {isRtl ? `جزئي (${e.confirmationCounts.partial})` : `Partial (${e.confirmationCounts.partial})`}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/30 dark:text-rose-300">
                        <XCircle className="h-3 w-3" />
                        {isRtl ? `لم يُستلم (${e.confirmationCounts.not_received})` : `Not received (${e.confirmationCounts.not_received})`}
                      </span>
                    </div>

                    <Link
                      href={`/distributions/${e.id}`}
                      className="mt-4 inline-flex items-center gap-1 text-sm text-primary font-medium"
                      data-testid={`aid-detail-link-${e.id}`}
                    >
                      {isRtl ? "عرض التفاصيل" : "View details"}
                      <Arrow className="h-3.5 w-3.5" />
                    </Link>
                  </FeatureCard>
                );
              })}
            </div>
            </DataState>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
