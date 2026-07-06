/**
 * CoverageGaps
 *
 * Admin-side companion to the public coverage heatmap on /services. The
 * beneficiary view shades (governorate × support type) cells red when no
 * active provider covers them (those rows are surfaced to beneficiaries as
 * "verified providers" — the underlying signal is the responder's
 * `isActive` flag). This card surfaces the same signal as a prioritized
 * list so admins can recruit partners *before* a beneficiary runs into an
 * empty result.
 *
 * Data source: GET /api/responders/coverage-gaps. The endpoint reuses the
 * same governorate / support axes as the public heatmap, so the two views
 * never disagree about what counts as a gap.
 *
 * Each row is a `<Link>` to the admin Responders page, pre-loading the
 * governorate + support so the create-responder form opens with that combo
 * already selected (super_admin) or, for read-only admin roles, the
 * Responders list opens with a contextual recruitment banner.
 */
import React from "react";
import { Link } from "wouter";
import {
  getGetResponderCoverageGapsQueryKey,
  useGetResponderCoverageGaps,
  type ResponderCoverageGaps,
} from "@workspace/api-client-react";
import { useLanguage } from "@/lib/i18n";
import { GOVERNORATES } from "@/components/ListingCard";
import { AlertTriangle } from "lucide-react";

const GOV_SLUG_BY_VALUE: Record<string, string> = Object.fromEntries(
  GOVERNORATES.map((g) => [g.value, g.slug]),
);

const COVERAGE_GAPS_PARAMS = { limit: 5 } as const;

interface Props {
  /** Optional override for tests so we can render with synthetic data. */
  override?: ResponderCoverageGaps;
}

export default function CoverageGaps({ override }: Props = {}) {
  const { t, isRtl } = useLanguage();
  const { data, isLoading, isError } = useGetResponderCoverageGaps(
    COVERAGE_GAPS_PARAMS,
    {
      query: {
        enabled: !override,
        queryKey: getGetResponderCoverageGapsQueryKey(COVERAGE_GAPS_PARAMS),
      },
    },
  );
  const payload: ResponderCoverageGaps | undefined = override ?? data;

  if (!override && isLoading) {
    return (
      <section
        className="mb-6 rounded-2xl border bg-card p-5 shadow-sm"
        data-testid="coverage-gaps-loading"
        aria-busy="true"
      >
        <div className="h-5 w-56 rounded bg-muted rc-shimmer mb-3" />
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 rounded-lg bg-muted rc-shimmer" />
          ))}
        </div>
      </section>
    );
  }

  if (!override && isError) {
    return (
      <section
        className="mb-6 rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"
        data-testid="coverage-gaps-error"
        role="alert"
      >
        {t("dashboard.coverage_gaps.error")}
      </section>
    );
  }

  if (!payload) return null;
  const { gaps, totalActiveResponders, zeroCoverageCells, totalCells } = payload;
  if (gaps.length === 0) return null;

  return (
    <section
      className="mb-6 rounded-2xl border bg-card p-5 shadow-sm"
      aria-labelledby="coverage-gaps-title"
      data-testid="coverage-gaps"
    >
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <AlertTriangle
              className={`h-4 w-4 ${zeroCoverageCells > 0 ? "text-destructive" : "text-amber-600"}`}
              aria-hidden
            />
            <h2 id="coverage-gaps-title" className="text-base font-semibold text-foreground">
              {t("dashboard.coverage_gaps.title")}
            </h2>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("dashboard.coverage_gaps.subtitle")}
          </p>
        </div>
        <div className="text-[11px] text-muted-foreground tabular-nums" data-testid="coverage-gaps-summary">
          {zeroCoverageCells > 0
            ? t("dashboard.coverage_gaps.summary_with_zero")
                .replace("{zero}", String(zeroCoverageCells))
                .replace("{total}", String(totalCells))
            : t("dashboard.coverage_gaps.summary_no_zero")
                .replace("{total}", String(totalCells))}
          {" · "}
          {t("dashboard.coverage_gaps.active_responders").replace(
            "{n}",
            String(totalActiveResponders),
          )}
        </div>
      </header>

      <ul className="space-y-1.5" data-testid="coverage-gaps-list">
        {gaps.map((gap) => {
          const govSlug = GOV_SLUG_BY_VALUE[gap.governorate] ?? "";
          const govLabel = govSlug ? t(`gov.${govSlug}`) : gap.governorate;
          const supportLabel = t(`services.support.${gap.support}`);
          const href = `/dashboard/responders?recruit=1&gov=${encodeURIComponent(gap.governorate)}&support=${encodeURIComponent(gap.support)}`;
          const ariaLabel = t("dashboard.coverage_gaps.row_aria")
            .replace("{count}", String(gap.count))
            .replace("{support}", supportLabel)
            .replace("{gov}", govLabel);
          return (
            <li
              key={`${gap.governorate}__${gap.support}`}
              data-testid={`coverage-gap-${govSlug || gap.governorate}-${gap.support}`}
              data-zero={gap.isZero ? "1" : "0"}
            >
              <Link
                href={href}
                aria-label={ariaLabel}
                className={`group flex items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors hover:border-primary/50 hover:bg-primary/5 ${
                  gap.isZero
                    ? "border-destructive/40 bg-destructive/5"
                    : "border-border bg-background"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                      gap.isZero
                        ? "bg-destructive text-destructive-foreground"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                    }`}
                    data-testid={`coverage-gap-count-${govSlug || gap.governorate}-${gap.support}`}
                  >
                    {gap.count}
                  </span>
                  <span className="text-sm font-medium text-foreground truncate">
                    {govLabel}
                  </span>
                  <span className="text-xs text-muted-foreground" aria-hidden>
                    ·
                  </span>
                  <span className="text-sm text-muted-foreground truncate">{supportLabel}</span>
                  {gap.isZero && (
                    <span className="ms-1 inline-flex items-center rounded-full border border-destructive/40 bg-destructive/10 text-destructive px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                      {t("dashboard.coverage_gaps.no_coverage_pill")}
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary shrink-0 group-hover:underline underline-offset-4">
                  {t("dashboard.coverage_gaps.recruit_cta")}
                  <span className={isRtl ? "rotate-180 inline-block" : "inline-block"} aria-hidden>
                    →
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
