import type { ReactNode } from "react";
import { Link } from "wouter";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

// Canonical page header + breadcrumb. Gives deep/detail routes a consistent,
// reliable escape hatch and title treatment instead of ad-hoc hand-rolled
// back-links (study #10). Bilingual + RTL-safe (the separator mirrors with
// direction); the LAST crumb is the current page (no href, aria-current).
//
// Usage:
//   <PageHeader
//     crumbs={[{ label: isRtl ? "الرئيسية" : "Home", href: "/" },
//              { label: isRtl ? "المؤسسات" : "Organizations", href: "/orgs" },
//              { label: org.name }]}
//     eyebrow={…} title={org.name} subtitle={…} actions={…}
//   />

export interface Crumb {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  crumbs?: Crumb[];
  // Optional: pages that already render their own title hero can use this
  // breadcrumb-only (omit title) purely as an escape hatch above their header.
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}

export default function PageHeader({ crumbs, title, subtitle, eyebrow, actions, className = "" }: PageHeaderProps) {
  const { isRtl } = useLanguage();
  const Sep = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div className={className || "mb-8"}>
      {crumbs && crumbs.length > 0 && (
        <nav aria-label={isRtl ? "مسار التنقّل" : "Breadcrumb"} className="mb-4">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            {crumbs.map((c, i) => {
              const isLast = i === crumbs.length - 1;
              return (
                <li key={`${c.label}-${i}`} className="inline-flex items-center gap-1.5">
                  {i > 0 && <Sep className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" aria-hidden />}
                  {isLast || !c.href ? (
                    <span className="font-medium text-foreground/90 truncate max-w-[60vw] sm:max-w-xs" aria-current={isLast ? "page" : undefined}>
                      {c.label}
                    </span>
                  ) : (
                    <Link
                      href={c.href}
                      className="rounded-sm hover:text-foreground hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {c.label}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      {(title || eyebrow || subtitle || actions) && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {eyebrow && <div className="eyebrow-wide mb-2 text-primary/80">{eyebrow}</div>}
            {title && <h1 className="text-display-3 text-foreground text-balance">{title}</h1>}
            {subtitle && (
              <p className="mt-2 max-w-2xl text-sm sm:text-base text-muted-foreground leading-relaxed text-pretty">
                {subtitle}
              </p>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
    </div>
  );
}
