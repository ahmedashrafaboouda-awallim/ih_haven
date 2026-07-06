import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * SurfaceCard — the single, on-brand card surface for the app.
 *
 * Replaces the 4+ ad-hoc card treatments that drifted across pages (raw
 * `bg-white/5`, hardcoded `border-amber-200/20`, inconsistent radii/padding…).
 * Always uses semantic tokens + the shared radius/spacing scale so every
 * surface looks like it belongs to the same product.
 *
 *  - elevated : default premium surface on light backgrounds
 *  - glass    : frosted surface for dark/hero backgrounds
 *  - flat     : subtle, low-emphasis grouping
 *  - outlined : outline-first, transparent fill
 */
type SurfaceVariant = "elevated" | "glass" | "flat" | "outlined";

const VARIANTS: Record<SurfaceVariant, string> = {
  elevated: "border border-card-border bg-card text-card-foreground shadow-sm",
  glass: "border border-white/12 bg-white/[0.05] backdrop-blur-sm",
  flat: "border border-border/60 bg-muted/30 text-foreground",
  outlined: "border border-border bg-transparent text-foreground",
};

export interface SurfaceCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: SurfaceVariant;
  /** Adds the standard lift-on-hover affordance (rc-lift). */
  interactive?: boolean;
}

export const SurfaceCard = React.forwardRef<HTMLDivElement, SurfaceCardProps>(
  ({ className, variant = "elevated", interactive = false, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "rounded-2xl p-6 transition-all",
        VARIANTS[variant],
        interactive && "rc-lift cursor-pointer",
        className,
      )}
      {...props}
    />
  ),
);
SurfaceCard.displayName = "SurfaceCard";
