import { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import TierBadge, { type TierKey } from "@/components/TierBadge";
import { CinematicHero } from "@/components/ui/cinematic-hero";
import { LedgerPulse } from "@/components/ui/ledger-pulse";
import { Trophy, Sparkles, ArrowRight, AlertCircle } from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

interface LeaderboardEntry {
  orgId: string;
  slug: string;
  nameAr?: string | null;
  nameEn?: string | null;
  name?: string | null;
  tier?: string | null;
  trustScore: number;
  governorateAr?: string | null;
  governorateEn?: string | null;
  updatedAt?: string | null;
}

function rankBadge(idx: number): string {
  if (idx === 0) return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40";
  if (idx === 1) return "bg-slate-400/15 text-slate-700 dark:text-slate-300 border-slate-400/40";
  if (idx === 2) return "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40";
  return "bg-muted text-muted-foreground border-border";
}

export default function TrustLeaderboard() {
  const { isRtl, dir } = useLanguage();
  const [items, setItems] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Title / description / OG are set centrally by RouteMeta (lib/seo.tsx).
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`${API_BASE}/trust/leaderboard`, { credentials: "include" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        const list: LeaderboardEntry[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : [];
        setItems(list);
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(String(e?.message ?? e));
        setItems([]);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={dir}>
      <Navbar />

      <CinematicHero
        testId="leaderboard-hero"
        eyebrow={isRtl ? "لَوحة الثِّقة" : "Trust leaderboard"}
        eyebrowIcon={Trophy}
        title={isRtl ? "أَفضَل ٥٠ مُنَظَّمة بِحَسَب درَجة الثِّقة الحَيّة." : "Top 50 organizations by live trust score."}
        subtitle={isRtl
          ? "تُحسَب الدَرَجة بِشَفافيّة كامِلة عَبر سَبعة مَحاوِر، وَتُحَدَّث ساعةً بِساعة. لا تَرتيب مَدفوع، وَلا تَصويت شَعبيّ — فَقَط البَيانات."
          : "Scores are computed transparently across seven axes and refreshed hourly. No paid placement, no popularity vote — only data."}
      >
        <div className="flex flex-wrap gap-3">
          <Link
            href="/trust/score-explained"
            className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-sm font-medium text-[hsl(40_30%_96%)] backdrop-blur-sm transition-colors hover:border-[hsl(var(--gold-bright))]/50 hover:bg-white/10"
            data-testid="leaderboard-link-explained"
          >
            <Sparkles className="h-4 w-4" aria-hidden />
            {isRtl ? "كَيف يُحسَب؟" : "How is it calculated?"}
          </Link>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-sm font-medium text-[hsl(40_30%_96%)] backdrop-blur-sm transition-colors hover:border-[hsl(var(--gold-bright))]/50 hover:bg-white/10"
            data-testid="leaderboard-link-pricing"
          >
            {isRtl ? "خِطَط الاِشتِراك" : "Subscription tiers"}
            <ArrowRight className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
          </Link>
        </div>
      </CinematicHero>
      <div className="container mx-auto max-w-4xl px-4 pt-8 sm:px-6">
        <LedgerPulse tone="onLight" />
      </div>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-14">
        <div className="container mx-auto max-w-4xl">
          {error && (
            <div
              className="mb-6 flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200"
              data-testid="leaderboard-error"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden />
              <span>
                {isRtl
                  ? "تَعَذَّر تَحميل البَيانات الآن. حاوِل لاحِقًا."
                  : "Could not load leaderboard data right now. Please try again later."}
              </span>
            </div>
          )}

          {loading ? (
            <ul className="space-y-2" data-testid="leaderboard-loading">
              {Array.from({ length: 8 }).map((_, i) => (
                <li
                  key={i}
                  className="h-16 rounded-xl border border-border bg-card animate-pulse"
                />
              ))}
            </ul>
          ) : items && items.length > 0 ? (
            <ol className="space-y-2" data-testid="leaderboard-list">
              {items.map((entry, idx) => {
                const name =
                  (isRtl ? entry.nameAr : entry.nameEn) ||
                  entry.name ||
                  entry.slug;
                const gov = isRtl ? entry.governorateAr : entry.governorateEn;
                return (
                  <li key={entry.orgId ?? entry.slug} data-testid={`leaderboard-row-${idx}`}>
                    <Link
                      href={`/orgs/${entry.slug}`}
                      className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 hover:border-primary/40 hover:shadow-sm transition-all"
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border font-mono font-bold text-sm ${rankBadge(idx)}`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-semibold text-foreground truncate">
                            {name}
                          </h3>
                          {entry.tier && (
                            <TierBadge
                              tier={entry.tier as TierKey}
                              isRtl={isRtl}
                              short
                            />
                          )}
                        </div>
                        {gov && (
                          <p className="mt-0.5 text-xs text-muted-foreground truncate">
                            {gov}
                          </p>
                        )}
                      </div>
                      <div className="text-end">
                        <div className="text-lg sm:text-xl font-bold text-primary tabular-nums">
                          {Math.round(entry.trustScore)}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          {isRtl ? "درَجة" : "score"}
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div
              className="rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center"
              data-testid="leaderboard-empty"
            >
              <Trophy className="h-8 w-8 mx-auto text-muted-foreground/60 mb-3" aria-hidden />
              <p className="text-sm text-muted-foreground">
                {isRtl
                  ? "لَم يُحسَب أَيّ مُنَظَّمة بَعد. سَتَظهَر هُنا فَور تَفعيل النِظام."
                  : "No organizations scored yet. They'll appear here once scoring is active."}
              </p>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
