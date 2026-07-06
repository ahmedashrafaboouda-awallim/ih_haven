import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useRoute } from "wouter";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { SurfaceCard } from "@/components/ui/surface-card";
import { Input } from "@/components/ui/input";
import { DataState } from "@/components/ui/data-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HeartHandshake,
  Search,
} from "lucide-react";
import ListingCard, { GOVERNORATES } from "@/components/ListingCard";
import { useGetMyResponder, getGetMyResponderQueryKey } from "@workspace/api-client-react";
import { extractIdSuffixFromSlug } from "@/lib/responderSlug";

interface PublicResponder {
  id: string;
  slug: string;
  name: string;
  type: string;
  coverageAreas: string[];
  supportTypes: string[];
  contactEmail: string | null;
  contactPhone: string | null;
}

interface CoverageResponse {
  matrix: Record<string, Record<string, number>>;
  max: number;
  totalsByType: Record<string, number>;
}

const TYPE_KEYS = ["ngo", "clinic", "shelter_provider", "food_provider", "volunteer", "donor", "other"] as const;

const SUPPORT_KEYS = ["medical", "food", "water", "shelter", "clothing", "psychosocial", "financial", "transport"] as const;

const EMPTY_COVERAGE: CoverageResponse = { matrix: {}, max: 0, totalsByType: { all: 0 } };

export default function Services() {
  const { t, isRtl } = useLanguage();
  const [matchedSlugRoute, slugParams] = useRoute<{ slug: string }>("/services/:slug");
  const slug = matchedSlugRoute ? slugParams?.slug ?? null : null;
  const [data, setData] = useState<PublicResponder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [coverage, setCoverage] = useState<CoverageResponse>(EMPTY_COVERAGE);
  const [coverageLoading, setCoverageLoading] = useState(true);
  const [type, setType] = useState<string>("all");
  const [gov, setGov] = useState<string>("all");
  const [support, setSupport] = useState<string>("all");
  const [q, setQ] = useState("");
  const { data: myResponder } = useGetMyResponder({
    query: {
      queryKey: getGetMyResponderQueryKey(),
      retry: false,
      staleTime: 60_000,
    },
  });
  const ownResponderId = myResponder?.id ?? null;

  // Directory fetch is extracted so the DataState retry block can re-invoke it.
  // It returns a cleanup function that flips a cancelled flag for the in-flight
  // request, mirroring the original effect's behavior.
  const loadDirectory = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/responders/public`)
      .then((r) => {
        if (!r.ok) throw new Error("network");
        return r.json();
      })
      .then((rows: PublicResponder[]) => {
        if (!cancelled) setData(rows);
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

  useEffect(() => loadDirectory(), [loadDirectory]);

  // Heatmap counts come from a small aggregate endpoint instead of being
  // computed in the browser from the full directory payload. This keeps the
  // heatmap fast even as the verified-partner list grows. Refetched when the
  // type filter changes so the type-narrowed heatmap behavior is preserved.
  useEffect(() => {
    let cancelled = false;
    setCoverageLoading(true);
    const url = type !== "all"
      ? `/api/responders/public/coverage?type=${encodeURIComponent(type)}`
      : `/api/responders/public/coverage`;
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error("network");
        return r.json();
      })
      .then((body: CoverageResponse) => {
        if (!cancelled) setCoverage(body);
      })
      .catch(() => {
        // Silent fallback: heatmap simply renders zeros if the aggregate
        // endpoint is unreachable. The directory error banner already
        // surfaces network problems if /public also fails.
        if (!cancelled) setCoverage(EMPTY_COVERAGE);
      })
      .finally(() => {
        if (!cancelled) setCoverageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [type]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return data.filter((r) => {
      if (type !== "all" && r.type !== type) return false;
      if (gov !== "all" && !r.coverageAreas.includes(gov)) return false;
      if (support !== "all" && !r.supportTypes.includes(support)) return false;
      if (term && !r.name.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [data, type, gov, support, q]);

  useEffect(() => {
    if (loading || data.length === 0) return;
    // Resolve the target listing from either a /services/:slug deep link or
    // the legacy #responder-<id> hash. We prefer an exact slug match, but
    // fall back to the trailing 8-char id suffix so a partner who has been
    // renamed since a link was shared still lands on the right card.
    let targetId: string | null = null;
    if (slug) {
      const slugMatch = data.find((r) => r.slug === slug);
      if (slugMatch) {
        targetId = slugMatch.id;
      } else {
        const wanted = extractIdSuffixFromSlug(slug);
        if (wanted) {
          const byId = data.find((r) =>
            r.id.replace(/-/g, "").toLowerCase().startsWith(wanted),
          );
          if (byId) targetId = byId.id;
        }
      }
    } else {
      const hash = window.location.hash;
      if (hash.startsWith("#responder-")) {
        targetId = hash.slice("#responder-".length);
      } else if (hash) {
        targetId = hash.slice(1).replace(/^responder-/, "");
      }
    }
    if (!targetId) return;
    const anchorId = `responder-${targetId}`;
    requestAnimationFrame(() => {
      const el = document.getElementById(anchorId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        el.classList.add("ring-2", "ring-primary", "ring-offset-2");
        setTimeout(() => el.classList.remove("ring-2", "ring-primary", "ring-offset-2"), 2000);
      }
    });
  }, [loading, data, slug]);

  // Type counts in the dropdown come from the aggregate endpoint (which knows
  // the totals for the *full* active directory) when it has loaded, with a
  // fallback to local counts during the initial fetch so the dropdown is
  // never blank. We always intersect with TYPE_KEYS so we don't display a
  // count for some unknown legacy type.
  const counts = useMemo(() => {
    const totals = coverage.totalsByType;
    if (totals && (totals.all ?? 0) > 0) {
      const m: Record<string, number> = { all: totals.all ?? 0 };
      for (const k of TYPE_KEYS) m[k] = totals[k] ?? 0;
      return m;
    }
    const m: Record<string, number> = { all: data.length };
    for (const r of data) m[r.type] = (m[r.type] ?? 0) + 1;
    return m;
  }, [coverage, data]);

  const cellTone = (n: number, max: number) => {
    if (n === 0) return "bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/20";
    if (max <= 0) return "bg-muted text-muted-foreground border-border";
    const ratio = n / max;
    if (ratio <= 0.34) return "bg-gold/15 text-gold border-gold/30 hover:bg-gold/25";
    if (ratio <= 0.67) return "bg-primary/15 text-primary border-primary/30 hover:bg-primary/25";
    return "bg-primary/30 text-primary-foreground bg-primary border-primary hover:bg-primary/90";
  };

  const suggestions = useMemo(() => {
    if (loading || error || filtered.length > 0) return [] as Array<{ key: string; label: string; onClick: () => void }>;
    const term = q.trim().toLowerCase();
    const matches = (r: PublicResponder, opts: { type?: boolean; gov?: boolean; support?: boolean }) => {
      if (opts.type !== false && type !== "all" && r.type !== type) return false;
      if (opts.gov !== false && gov !== "all" && !r.coverageAreas.includes(gov)) return false;
      if (opts.support !== false && support !== "all" && !r.supportTypes.includes(support)) return false;
      if (term && !r.name.toLowerCase().includes(term)) return false;
      return true;
    };
    const out: Array<{ key: string; label: string; onClick: () => void }> = [];
    if (gov !== "all") {
      const n = data.filter((r) => matches(r, { gov: false })).length;
      if (n > 0) out.push({
        key: "gov",
        label: t("services.empty_suggestion_remove_gov").replace("{n}", String(n)),
        onClick: () => setGov("all"),
      });
    }
    if (support !== "all") {
      const n = data.filter((r) => matches(r, { support: false })).length;
      if (n > 0) out.push({
        key: "support",
        label: t("services.empty_suggestion_remove_support").replace("{n}", String(n)),
        onClick: () => setSupport("all"),
      });
    }
    if (type !== "all" && out.length === 0) {
      const n = data.filter((r) => matches(r, { type: false })).length;
      if (n > 0) out.push({
        key: "type",
        label: t("services.empty_suggestion_remove_type"),
        onClick: () => setType("all"),
      });
    }
    if (out.length === 0 && (type !== "all" || gov !== "all" || support !== "all" || term)) {
      out.push({
        key: "all",
        label: t("services.empty_suggestion_clear_all"),
        onClick: () => { setType("all"); setGov("all"); setSupport("all"); setQ(""); },
      });
    }
    return out;
  }, [loading, error, filtered.length, data, type, gov, support, q, t]);

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <section className="py-16 px-4 border-b bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-5xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 mb-4">
            <span className="eyebrow text-primary">
              {isRtl ? "دليل الخدمات الإنسانية" : "Humanitarian Service Directory"}
            </span>
          </div>
          <h1 className="text-display-2 text-foreground mb-3 text-balance">{t("services.title")}</h1>
          <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
            {t("services.subtitle")}
          </p>
          <p className="mt-4 text-sm text-muted-foreground/80 max-w-2xl">
            {t("services.disclaimer")}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 py-10 px-4">
        <div className="container mx-auto max-w-6xl">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-6">
            <div className="relative sm:col-span-1">
              <Search className="absolute top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground start-3" aria-hidden />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("services.search_placeholder")}
                aria-label={t("services.search_placeholder")}
                className="ps-9"
                data-testid="services-search"
              />
            </div>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger aria-label={t("services.filter_type")} data-testid="services-filter-type">
                <SelectValue placeholder={t("services.filter_type")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("services.all_types")} ({counts.all ?? 0})</SelectItem>
                {TYPE_KEYS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {t(`services.type.${k}`)} ({counts[k] ?? 0})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={gov} onValueChange={setGov}>
              <SelectTrigger aria-label={t("services.filter_governorate")} data-testid="services-filter-gov">
                <SelectValue placeholder={t("services.filter_governorate")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("services.all_governorates")}</SelectItem>
                {GOVERNORATES.map((g) => (
                  <SelectItem key={g.slug} value={g.value}>
                    {t(`gov.${g.slug}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={support} onValueChange={setSupport}>
              <SelectTrigger aria-label={t("services.filter_support")} data-testid="services-filter-support">
                <SelectValue placeholder={t("services.filter_support")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("services.all_support")}</SelectItem>
                {SUPPORT_KEYS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`services.support.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Loading and error for the MAIN directory list are routed through
              DataState so they share the branded skeleton + bilingual retry
              block. The page-specific empty state below stays as-is because it
              offers richer filter-adjustment suggestions than a generic Empty. */}
          <DataState
            isLoading={loading}
            isError={!!error}
            onRetry={loadDirectory}
            errorDescription={error}
            skeleton={
              <>
                <span className="sr-only" aria-live="polite">{isRtl ? "جارٍ التحميل..." : "Loading..."}</span>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
                  {[0,1,2,3,4,5].map((i) => (
                    <div
                      key={i}
                      className={`rounded-xl border border-border bg-card p-5 flex flex-col gap-4 rc-fade-up rc-stagger-${Math.min(6, i+1)}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="h-4 w-3/4 rounded bg-muted rc-shimmer" />
                          <div className="h-5 w-24 rounded-full bg-muted rc-shimmer" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="h-3 w-20 rounded bg-muted rc-shimmer" />
                        <div className="flex gap-1.5">
                          <div className="h-5 w-16 rounded-full bg-muted rc-shimmer" />
                          <div className="h-5 w-12 rounded-full bg-muted rc-shimmer" />
                          <div className="h-5 w-14 rounded-full bg-muted rc-shimmer" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="h-3 w-16 rounded bg-muted rc-shimmer" />
                        <div className="flex gap-1.5">
                          <div className="h-5 w-14 rounded-full bg-muted rc-shimmer" />
                          <div className="h-5 w-20 rounded-full bg-muted rc-shimmer" />
                        </div>
                      </div>
                      <div className="mt-auto pt-3 border-t border-border space-y-2">
                        <div className="h-4 w-32 rounded bg-muted rc-shimmer" />
                        <div className="h-4 w-40 rounded bg-muted rc-shimmer" />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            }
          >

          {!coverageLoading && !error && (counts.all ?? 0) > 0 && (
            <section
              className="mb-6 rounded-2xl border border-card-border bg-card p-6"
              aria-labelledby="coverage-heatmap-title"
              data-testid="coverage-heatmap"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <div>
                  <h2 id="coverage-heatmap-title" className="text-sm font-semibold text-foreground">
                    {t("services.coverage_heatmap_title")}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("services.coverage_heatmap_sub")}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-3 w-3 rounded-sm border border-destructive/20 bg-destructive/10" aria-hidden />
                    {t("services.coverage_none")}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-3 w-3 rounded-sm border border-gold/30 bg-gold/15" aria-hidden />
                    {t("services.coverage_low")}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-3 w-3 rounded-sm border border-primary/30 bg-primary/15" aria-hidden />
                    {t("services.coverage_med")}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-3 w-3 rounded-sm border border-primary bg-primary" aria-hidden />
                    {t("services.coverage_high")}
                  </span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-separate border-spacing-1">
                  <thead>
                    <tr>
                      <th scope="col" className="text-start font-medium text-muted-foreground p-1"></th>
                      {SUPPORT_KEYS.map((s) => (
                        <th key={s} scope="col" className="text-center font-medium text-muted-foreground px-1 py-1 whitespace-nowrap">
                          {t(`services.support.${s}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {GOVERNORATES.map((g) => (
                      <tr key={g.slug}>
                        <th scope="row" className="text-start font-medium text-muted-foreground pe-2 py-1 whitespace-nowrap">
                          {t(`gov.${g.slug}`)}
                        </th>
                        {SUPPORT_KEYS.map((s) => {
                          const n = coverage.matrix[g.value]?.[s] ?? 0;
                          const isActive = gov === g.value && support === s;
                          return (
                            <td key={s} className="p-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setGov(g.value);
                                  setSupport(s);
                                }}
                                aria-pressed={isActive}
                                aria-label={t("services.coverage_cell_aria")
                                  .replace("{count}", String(n))
                                  .replace("{support}", t(`services.support.${s}`))
                                  .replace("{gov}", t(`gov.${g.slug}`))}
                                data-testid={`coverage-cell-${g.slug}-${s}`}
                                className={`w-full min-w-[2.5rem] h-9 rounded-md border text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${cellTone(n, coverage.max)} ${isActive ? "ring-2 ring-ring" : ""}`}
                              >
                                {n}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {!loading && !error && filtered.length === 0 && (
            <div className="text-center py-12 border border-dashed border-border rounded-2xl px-6" data-testid="services-empty">
              <p className="text-muted-foreground mb-4">{t("services.empty")}</p>
              {gov !== "all" && support !== "all" && (coverage.matrix[gov]?.[support] ?? 0) === 0 && (
                <p className="text-xs text-muted-foreground/80 max-w-md mx-auto mb-4">
                  {t("services.empty_no_coverage")}
                </p>
              )}
              {suggestions.length > 0 && (
                <div className="flex flex-col items-center gap-2">
                  <p className="text-sm text-foreground">{t("services.empty_suggestion_intro")}</p>
                  <div className="flex flex-wrap gap-2 justify-center">
                    {suggestions.map((s) => (
                      <Button
                        key={s.key}
                        variant="outline"
                        size="sm"
                        onClick={s.onClick}
                        data-testid={`empty-suggestion-${s.key}`}
                      >
                        {s.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {!loading && !error && filtered.length > 0 && (
            <>
              <p className="text-sm text-muted-foreground mb-4" aria-live="polite">
                {t("services.results_count").replace("{n}", String(filtered.length))}
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((r, i) => (
                  <div
                    key={r.id}
                    className={`rc-fade-up rc-stagger-${Math.min(8, (i % 8) + 1)}`}
                  >
                    <ListingCard
                      responder={r}
                      testId={`service-card-${r.id}`}
                      anchorId={`responder-${r.id}`}
                      isOwn={ownResponderId === r.id}
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          </DataState>

          <SurfaceCard variant="flat" className="mt-12 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
            <div className="space-y-1">
              <p className="font-semibold text-foreground">{t("services.cta_title")}</p>
              <p className="text-sm text-muted-foreground">{t("services.cta_sub")}</p>
            </div>
            <div className="flex gap-2">
              <Link href="/request-aid">
                <Button data-testid="services-cta-request">
                  <HeartHandshake className="h-4 w-4 me-2" aria-hidden />
                  {t("nav.request_aid")}
                </Button>
              </Link>
              <Link href="/partner">
                <Button variant="outline" data-testid="services-cta-partner">{t("nav.partner")}</Button>
              </Link>
            </div>
          </SurfaceCard>
        </div>
      </main>
    </div>
  );
}
