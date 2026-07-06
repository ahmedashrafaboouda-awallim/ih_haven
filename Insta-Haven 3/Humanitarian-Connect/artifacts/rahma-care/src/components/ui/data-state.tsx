import * as React from "react";
import { AlertTriangle, Inbox, RefreshCw, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * One consistent surface for the three states every data-driven section needs:
 * loading, error, and empty. The app previously scattered bare `animate-spin`
 * loaders with no empty- or error-handling across ~50 pages. DataState renders
 * a branded skeleton while loading, a friendly bilingual retry block on error,
 * and a branded Empty when a successful query returns nothing — otherwise it
 * renders `children`. All copy is RTL-aware via useLanguage(); the skeleton and
 * shimmer respect prefers-reduced-motion (see `.rc-shimmer` in index.css).
 *
 * Drive it with plain booleans so it works with both react-query
 * (`isLoading`/`isError`) and manual `useEffect` + useState fetches:
 *
 *   <DataState
 *     isLoading={loading}
 *     isError={!!error}
 *     isEmpty={items.length === 0}
 *     onRetry={refetch}
 *     icon={MessageSquare}
 *     emptyTitle="لا توجد رسائل بعد"
 *     emptyDescription="كن أول من يكتب رسالة تضامن."
 *   >
 *     {items.map(...)}
 *   </DataState>
 */
export type DataStateProps = {
  isLoading?: boolean;
  isError?: boolean;
  isEmpty?: boolean;
  onRetry?: () => void;
  /** Custom loading layout. Defaults to `skeletonRows` stacked skeleton rows. */
  skeleton?: React.ReactNode;
  skeletonRows?: number;
  skeletonClassName?: string;
  /** Empty-state icon (lucide). Defaults to Inbox. */
  icon?: LucideIcon;
  emptyTitle?: React.ReactNode;
  emptyDescription?: React.ReactNode;
  /** Optional CTA rendered inside the empty state (e.g. a button or link). */
  emptyAction?: React.ReactNode;
  errorTitle?: React.ReactNode;
  errorDescription?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
};

function DefaultSkeleton({
  rows,
  className,
}: {
  rows: number;
  className?: string;
}) {
  return (
    <div
      className={cn("space-y-3", className)}
      role="status"
      aria-live="polite"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
      <span className="sr-only">جارٍ التحميل…</span>
    </div>
  );
}

export function DataState({
  isLoading,
  isError,
  isEmpty,
  onRetry,
  skeleton,
  skeletonRows = 3,
  skeletonClassName,
  icon: Icon = Inbox,
  emptyTitle,
  emptyDescription,
  emptyAction,
  errorTitle,
  errorDescription,
  className,
  children,
}: DataStateProps) {
  const { isRtl } = useLanguage();

  if (isLoading) {
    return (
      <div className={className}>
        {skeleton ?? (
          <DefaultSkeleton rows={skeletonRows} className={skeletonClassName} />
        )}
      </div>
    );
  }

  if (isError) {
    return (
      <div className={className}>
        <Empty className="border border-destructive/30 bg-destructive/5">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="bg-destructive/10 text-destructive">
              <AlertTriangle aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              {errorTitle ?? (isRtl ? "تعذّر تحميل البيانات" : "Couldn’t load this")}
            </EmptyTitle>
            <EmptyDescription>
              {errorDescription ??
                (isRtl
                  ? "حدث خطأ أثناء الاتصال. تحقّق من الإنترنت وحاول مرة أخرى."
                  : "Something went wrong while connecting. Check your connection and try again.")}
            </EmptyDescription>
          </EmptyHeader>
          {onRetry && (
            <EmptyContent>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                {isRtl ? "إعادة المحاولة" : "Try again"}
              </button>
            </EmptyContent>
          )}
        </Empty>
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className={className}>
        <Empty className="border border-border/60 bg-muted/30">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Icon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              {emptyTitle ?? (isRtl ? "لا يوجد شيء هنا بعد" : "Nothing here yet")}
            </EmptyTitle>
            {emptyDescription && (
              <EmptyDescription>{emptyDescription}</EmptyDescription>
            )}
          </EmptyHeader>
          {emptyAction && <EmptyContent>{emptyAction}</EmptyContent>}
        </Empty>
      </div>
    );
  }

  return <>{children}</>;
}

export default DataState;
