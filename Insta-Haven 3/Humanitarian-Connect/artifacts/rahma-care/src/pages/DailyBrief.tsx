import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useLanguage } from "@/lib/i18n";
import EvidenceBadge from "@/components/EvidenceBadge";
import {
  Calendar,
  Newspaper,
  AlertTriangle,
  HeartPulse,
  Home as HomeIcon,
  Truck,
  Quote,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  X,
  MapPin,
  Clock,
  Eye,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Brief = {
  id: string;
  briefDate: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  bodyAr: string;
  bodyEn: string;
  martyrsToday: number;
  injuredToday: number;
  displacedToday: number;
  aidTrucksEntered: number;
  governoratesAffected: string[];
  sourceUrls: string[];
  pullQuoteAr: string;
  pullQuoteEn: string;
  pullQuoteAttribution: string;
  publishedAt: string | null;
  viewCount: number;
};

type Stats = {
  totalBriefs: number;
  last30Days: {
    martyrs: number;
    injured: number;
    displaced: number;
    aidTrucks: number;
  };
  latestBriefDate: string | null;
  latestPublishedAt: string | null;
};

function fmtNum(n: number, isRtl: boolean): string {
  return new Intl.NumberFormat(isRtl ? "ar-EG" : "en-US").format(n);
}

function fmtDate(iso: string, isRtl: boolean): string {
  try {
    const d = new Date(iso + "T00:00:00Z");
    return d.toLocaleDateString(isRtl ? "ar-EG" : "en-GB", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return iso;
  }
}

function fmtTimeAgo(iso: string | null, isRtl: boolean): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const ms = Date.now() - d.getTime();
    const hours = Math.floor(ms / 3_600_000);
    if (hours < 1) return isRtl ? "قبل دقائق" : "just now";
    if (hours < 24) return isRtl ? `قبل ${hours} ساعة` : `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return isRtl ? `قبل ${days} يوم` : `${days}d ago`;
    return d.toLocaleDateString(isRtl ? "ar-EG" : "en-GB");
  } catch {
    return "";
  }
}

function StatTile({
  label,
  labelAr,
  value,
  Icon,
  tone,
  isRtl,
}: {
  label: string;
  labelAr: string;
  value: number;
  Icon: typeof HeartPulse;
  tone: "rose" | "amber" | "sky" | "emerald";
  isRtl: boolean;
}) {
  const toneClasses: Record<typeof tone, string> = {
    rose: "from-rose-500/10 to-rose-500/0 text-rose-700 dark:text-rose-300 ring-rose-500/30",
    amber:
      "from-amber-500/10 to-amber-500/0 text-amber-700 dark:text-amber-300 ring-amber-500/30",
    sky: "from-sky-500/10 to-sky-500/0 text-sky-700 dark:text-sky-300 ring-sky-500/30",
    emerald:
      "from-emerald-500/10 to-emerald-500/0 text-emerald-700 dark:text-emerald-300 ring-emerald-500/30",
  };
  return (
    <div
      className={`relative rounded-2xl bg-gradient-to-br ${toneClasses[tone]} ring-1 p-5 backdrop-blur-sm`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs uppercase tracking-wider opacity-80">
            {isRtl ? labelAr : label}
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{fmtNum(value, isRtl)}</div>
        </div>
        <Icon className="h-7 w-7 opacity-60" aria-hidden />
      </div>
    </div>
  );
}

function BriefCard({
  brief,
  isRtl,
  onOpen,
  featured = false,
}: {
  brief: Brief;
  isRtl: boolean;
  onOpen: (b: Brief) => void;
  featured?: boolean;
}) {
  const title = isRtl ? brief.titleAr : brief.titleEn;
  const summary = isRtl ? brief.summaryAr : brief.summaryEn;
  const ChevIcon = isRtl ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={() => onOpen(brief)}
      className={`group block w-full text-start rounded-2xl border border-border bg-card hover:border-primary/40 hover:shadow-lg transition-all overflow-hidden ${
        featured ? "shadow-xl" : ""
      }`}
      data-testid={`brief-card-${brief.briefDate}`}
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
          <Calendar className="h-3.5 w-3.5" aria-hidden />
          <span className="tabular-nums">{fmtDate(brief.briefDate, isRtl)}</span>
          {brief.publishedAt && (
            <>
              <span className="opacity-50">•</span>
              <Clock className="h-3.5 w-3.5" aria-hidden />
              <span>{fmtTimeAgo(brief.publishedAt, isRtl)}</span>
            </>
          )}
          <span className="opacity-50">•</span>
          <Eye className="h-3.5 w-3.5" aria-hidden />
          <span className="tabular-nums">{fmtNum(brief.viewCount, isRtl)}</span>
        </div>
        <div className="mb-3">
          <EvidenceBadge
            status={brief.publishedAt ? "published" : "draft"}
            sourceCount={brief.sourceUrls.length}
            lastUpdated={brief.publishedAt}
            isRtl={isRtl}
          />
        </div>
        <h3
          className={`font-bold leading-snug mb-2 group-hover:text-primary transition-colors ${
            featured ? "text-2xl sm:text-3xl" : "text-lg sm:text-xl"
          }`}
        >
          {title}
        </h3>
        {summary && (
          <p className="text-sm text-muted-foreground line-clamp-3 mb-4">{summary}</p>
        )}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {brief.martyrsToday > 0 && (
            <Badge variant="outline" className="border-rose-500/40 text-rose-700 dark:text-rose-300 gap-1">
              <HeartPulse className="h-3 w-3" />
              {fmtNum(brief.martyrsToday, isRtl)}{" "}
              {isRtl ? "شهيدًا" : "martyred"}
            </Badge>
          )}
          {brief.injuredToday > 0 && (
            <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-300 gap-1">
              <AlertTriangle className="h-3 w-3" />
              {fmtNum(brief.injuredToday, isRtl)} {isRtl ? "جريحًا" : "injured"}
            </Badge>
          )}
          {brief.displacedToday > 0 && (
            <Badge variant="outline" className="border-sky-500/40 text-sky-700 dark:text-sky-300 gap-1">
              <HomeIcon className="h-3 w-3" />
              {fmtNum(brief.displacedToday, isRtl)}{" "}
              {isRtl ? "نازح" : "displaced"}
            </Badge>
          )}
          {brief.aidTrucksEntered > 0 && (
            <Badge variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300 gap-1">
              <Truck className="h-3 w-3" />
              {fmtNum(brief.aidTrucksEntered, isRtl)}{" "}
              {isRtl ? "شاحنة" : "trucks"}
            </Badge>
          )}
          {brief.governoratesAffected.slice(0, 3).map((g) => (
            <Badge key={g} variant="secondary" className="gap-1">
              <MapPin className="h-3 w-3" />
              {g}
            </Badge>
          ))}
        </div>
        <div className="flex items-center text-sm text-primary font-medium">
          {isRtl ? "اقرأ التقرير" : "Read brief"}
          <ChevIcon className="h-4 w-4 mx-1 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 transition-transform" />
        </div>
      </div>
    </button>
  );
}

function BriefDialog({
  brief,
  open,
  onClose,
  isRtl,
}: {
  brief: Brief | null;
  open: boolean;
  onClose: () => void;
  isRtl: boolean;
}) {
  if (!brief) return null;
  const title = isRtl ? brief.titleAr : brief.titleEn;
  const summary = isRtl ? brief.summaryAr : brief.summaryEn;
  const body = isRtl ? brief.bodyAr : brief.bodyEn;
  const quote = isRtl ? brief.pullQuoteAr : brief.pullQuoteEn;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="max-w-3xl max-h-[90vh] overflow-y-auto p-0"
        dir={isRtl ? "rtl" : "ltr"}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 end-3 rounded-full p-2 hover:bg-muted/80 z-10"
          aria-label={isRtl ? "إغلاق" : "Close"}
        >
          <X className="h-4 w-4" />
        </button>
        <div className="px-6 sm:px-10 pt-10 pb-6 bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 text-white">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider opacity-80 mb-3">
            <Newspaper className="h-3.5 w-3.5" />
            <span>{isRtl ? "يَوْميّات غزّة" : "Gaza Daily Brief"}</span>
            <span className="opacity-50">•</span>
            <span className="tabular-nums">{fmtDate(brief.briefDate, isRtl)}</span>
          </div>
          <DialogTitle className="text-2xl sm:text-4xl font-bold leading-tight mb-3 text-white">{title}</DialogTitle>
          {summary ? (
            <DialogDescription className="text-base sm:text-lg text-white/90">{summary}</DialogDescription>
          ) : (
            <DialogDescription className="sr-only">{isRtl ? "موجز يومي من غزّة" : "Daily brief from Gaza"}</DialogDescription>
          )}
        </div>

        <div className="px-6 sm:px-10 py-6">
          {(brief.martyrsToday > 0 ||
            brief.injuredToday > 0 ||
            brief.displacedToday > 0 ||
            brief.aidTrucksEntered > 0) && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
              <StatTile
                label="Martyred today"
                labelAr="شهداء اليوم"
                value={brief.martyrsToday}
                Icon={HeartPulse}
                tone="rose"
                isRtl={isRtl}
              />
              <StatTile
                label="Injured today"
                labelAr="جرحى اليوم"
                value={brief.injuredToday}
                Icon={AlertTriangle}
                tone="amber"
                isRtl={isRtl}
              />
              <StatTile
                label="Displaced"
                labelAr="نازحون"
                value={brief.displacedToday}
                Icon={HomeIcon}
                tone="sky"
                isRtl={isRtl}
              />
              <StatTile
                label="Aid trucks"
                labelAr="شاحنات إغاثة"
                value={brief.aidTrucksEntered}
                Icon={Truck}
                tone="emerald"
                isRtl={isRtl}
              />
            </div>
          )}

          {body && (
            <div className="prose prose-neutral dark:prose-invert max-w-none whitespace-pre-wrap leading-relaxed mb-8 text-foreground">
              {body}
            </div>
          )}

          {quote && (
            <figure className="my-8 border-s-4 border-primary ps-6 py-2">
              <Quote className="h-6 w-6 text-primary/60 mb-2" />
              <blockquote className="text-lg sm:text-xl font-serif italic leading-relaxed">
                {quote}
              </blockquote>
              {brief.pullQuoteAttribution && (
                <figcaption className="mt-2 text-sm text-muted-foreground">
                  — {brief.pullQuoteAttribution}
                </figcaption>
              )}
            </figure>
          )}

          {brief.governoratesAffected.length > 0 && (
            <div className="mb-6">
              <h4 className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
                {isRtl ? "المحافظات المتأثّرة" : "Governorates affected"}
              </h4>
              <div className="flex flex-wrap gap-2">
                {brief.governoratesAffected.map((g) => (
                  <Badge key={g} variant="secondary" className="gap-1">
                    <MapPin className="h-3 w-3" />
                    {g}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {brief.sourceUrls.length > 0 && (
            <div>
              <h4 className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
                {isRtl ? "المصادر" : "Sources"}
              </h4>
              <ul className="space-y-1.5">
                {brief.sourceUrls.map((url, i) => (
                  <li key={`${url}-${i}`}>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline break-all"
                    >
                      <ExternalLink className="h-3.5 w-3.5 flex-shrink-0" />
                      <span className="truncate max-w-md">{url}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function DailyBrief() {
  const { isRtl } = useLanguage();
  const [, setLocation] = useLocation();
  const [openBrief, setOpenBrief] = useState<Brief | null>(null);

  const briefsQuery = useQuery({
    queryKey: ["daily-briefs", "public"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/daily-briefs/public?limit=60`);
      if (!res.ok) throw new Error("Failed to load briefs");
      return (await res.json()) as { ok: boolean; items: Brief[]; total: number };
    },
  });

  const statsQuery = useQuery({
    queryKey: ["daily-briefs", "stats"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/daily-briefs/public/stats`);
      if (!res.ok) throw new Error("Failed to load stats");
      return (await res.json()) as { ok: boolean; stats: Stats };
    },
  });

  const briefs = briefsQuery.data?.items ?? [];
  const stats = statsQuery.data?.stats;

  // Open by ?id= or ?date= query param on first load
  useEffect(() => {
    if (briefs.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id");
    const date = params.get("date");
    if (id) {
      const found = briefs.find((b) => b.id === id);
      if (found) setOpenBrief(found);
    } else if (date) {
      const found = briefs.find((b) => b.briefDate === date);
      if (found) setOpenBrief(found);
    }
  }, [briefs]);

  const grouped = useMemo(() => {
    const map = new Map<string, Brief[]>();
    for (const b of briefs) {
      const ym = b.briefDate.slice(0, 7); // YYYY-MM
      if (!map.has(ym)) map.set(ym, []);
      map.get(ym)!.push(b);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [briefs]);

  const featured = briefs[0];
  const rest = briefs.slice(1);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="pb-20" data-testid="page-daily-brief">
        {/* Hero */}
        <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-teal-900 to-emerald-900 text-white">
          <div className="absolute inset-0 bg-grid opacity-[0.04]" aria-hidden />
          <div className="container mx-auto px-4 py-12 sm:py-16 relative">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur px-4 py-1.5 text-xs uppercase tracking-wider mb-6 ring-1 ring-white/20">
                <Newspaper className="h-3.5 w-3.5" />
                {isRtl ? "تحريريّ يوميّ" : "Daily editorial briefing"}
              </div>
              <h1 className="text-display-1 text-balance mb-4">
                {isRtl ? "يَوْميّات غزّة" : "Gaza Daily Brief"}
              </h1>
              <p className="text-lg sm:text-xl opacity-90 leading-relaxed mb-8 max-w-2xl">
                {isRtl
                  ? "نَبضةٌ يوميّةٌ بِيَد فريق التنسيق — أرقامُ اليوم، شهاداتٌ من الميدان، مَصادرٌ موثوقة. حتّى لا يَكون النِسيان حُجَّة."
                  : "A daily editorial pulse curated by our coordination team — today's numbers, voices from the ground, verifiable sources. So forgetting is never an excuse."}
              </p>
              {stats && (
                <div className="flex flex-wrap items-center gap-4 text-sm opacity-90">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" />
                    <span>
                      {fmtNum(stats.totalBriefs, isRtl)}{" "}
                      {isRtl ? "تقريرًا منشورًا" : "briefs published"}
                    </span>
                  </div>
                  {stats.latestBriefDate && (
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-4 w-4" />
                      <span>
                        {isRtl ? "آخِر تحديث:" : "Last update:"}{" "}
                        {fmtTimeAgo(stats.latestPublishedAt, isRtl)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 30-day stats strip */}
        {stats && stats.totalBriefs > 0 && (
          <section className="container mx-auto px-4 -mt-10 relative z-10">
            <Card className="shadow-xl border-2">
              <CardContent className="p-6">
                <div className="text-xs uppercase tracking-wider text-muted-foreground mb-4 font-semibold">
                  {isRtl ? "آخِر 30 يومًا — كَما رَصَدَتها التقارير" : "Last 30 days — as recorded across briefs"}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <StatTile
                    label="Martyred"
                    labelAr="استُشهِدوا"
                    value={stats.last30Days.martyrs}
                    Icon={HeartPulse}
                    tone="rose"
                    isRtl={isRtl}
                  />
                  <StatTile
                    label="Injured"
                    labelAr="جُرِحوا"
                    value={stats.last30Days.injured}
                    Icon={AlertTriangle}
                    tone="amber"
                    isRtl={isRtl}
                  />
                  <StatTile
                    label="Displaced"
                    labelAr="نَزَحوا"
                    value={stats.last30Days.displaced}
                    Icon={HomeIcon}
                    tone="sky"
                    isRtl={isRtl}
                  />
                  <StatTile
                    label="Aid trucks"
                    labelAr="شاحنات الإغاثة"
                    value={stats.last30Days.aidTrucks}
                    Icon={Truck}
                    tone="emerald"
                    isRtl={isRtl}
                  />
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        <div className="container mx-auto px-4 mt-12">
          {briefsQuery.isLoading && (
            <div className="text-center py-20 text-muted-foreground">
              {isRtl ? "جارٍ التحميل…" : "Loading…"}
            </div>
          )}

          {!briefsQuery.isLoading && briefs.length === 0 && (
            <Card className="text-center py-16">
              <CardContent>
                <Newspaper className="h-12 w-12 mx-auto text-muted-foreground/40 mb-4" />
                <h3 className="text-xl font-semibold mb-2">
                  {isRtl ? "لم يُنشر أيّ تقرير بعد" : "No briefs published yet"}
                </h3>
                <p className="text-muted-foreground max-w-md mx-auto">
                  {isRtl
                    ? "سَيَظهَر هنا أوّلُ تقريرٍ يوميٍّ بِمُجَرَّد نَشره. عُد قَريبًا."
                    : "The first daily brief will appear here as soon as it is published. Check back soon."}
                </p>
              </CardContent>
            </Card>
          )}

          {featured && (
            <section className="mb-12">
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-4 font-semibold">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                {isRtl ? "أحدث تقرير" : "Latest brief"}
              </div>
              <BriefCard brief={featured} isRtl={isRtl} onOpen={setOpenBrief} featured />
            </section>
          )}

          {grouped.length > 0 && rest.length > 0 && (
            <section>
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-4 font-semibold">
                {isRtl ? "الأرشيف" : "Archive"}
              </div>
              <div className="space-y-10">
                {grouped.map(([ym, items], gi) => {
                  const visible = gi === 0 ? items.slice(1) : items; // skip featured in first month
                  if (visible.length === 0) return null;
                  const monthLabel = (() => {
                    try {
                      const d = new Date(ym + "-01T00:00:00Z");
                      return d.toLocaleDateString(isRtl ? "ar-EG" : "en-GB", {
                        year: "numeric",
                        month: "long",
                        timeZone: "UTC",
                      });
                    } catch {
                      return ym;
                    }
                  })();
                  return (
                    <div key={ym}>
                      <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        {monthLabel}
                        <Badge variant="secondary" className="ms-2 tabular-nums">
                          {fmtNum(visible.length, isRtl)}
                        </Badge>
                      </h2>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {visible.map((b) => (
                          <BriefCard
                            key={b.id}
                            brief={b}
                            isRtl={isRtl}
                            onOpen={setOpenBrief}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </main>

      <BriefDialog
        brief={openBrief}
        open={openBrief !== null}
        onClose={() => {
          setOpenBrief(null);
          // Strip query param from URL so reload doesn't reopen
          if (window.location.search) {
            setLocation("/daily-brief", { replace: true });
          }
        }}
        isRtl={isRtl}
      />

      <Footer />
    </div>
  );
}
