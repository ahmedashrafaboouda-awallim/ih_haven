import * as React from "react";
import { cn } from "@/lib/utils";
import { useCountUpWhen } from "@/hooks/useMotion";

/**
 * Stat / StatStrip — the single "big number + accent + label" primitive.
 *
 * One atom used BOTH standalone (StatStrip on light or dark bands) and inside
 * FeatureCard's stat row, so a card stat and a hero stat read identically.
 * Token-driven (no hardcoded brand hex); RTL-safe (numerals wrap dir="ltr").
 */

export type StatAccent = "foreground" | "primary" | "gold";
type StatSize = "sm" | "md" | "lg";

const ACCENT: Record<StatAccent, string> = {
  foreground: "text-foreground",
  primary: "text-primary",
  gold: "text-[hsl(var(--gold))]",
};

const VALUE_SIZE: Record<StatSize, string> = {
  sm: "text-lg sm:text-xl",
  md: "text-2xl sm:text-3xl",
  lg: "font-display text-4xl sm:text-5xl leading-none",
};

const LABEL_SIZE: Record<StatSize, string> = {
  sm: "text-[11px]",
  md: "text-xs",
  lg: "text-sm",
};

export interface StatProps {
  /** A pre-formatted node, or a number (formatted + optionally animated). */
  value: React.ReactNode;
  label: React.ReactNode;
  accent?: StatAccent;
  size?: StatSize;
  /** Animate 0→value (only when value is a number). */
  countUp?: boolean;
  /** Gate for countUp — StatStrip sets this true on scroll-into-view. */
  enabled?: boolean;
  /** Light-on-dark label colour for use on bands. */
  onDark?: boolean;
  align?: "start" | "center";
  className?: string;
}

export function Stat({
  value,
  label,
  accent = "foreground",
  size = "md",
  countUp = false,
  enabled = true,
  onDark = false,
  align = "start",
  className,
}: StatProps) {
  const isNum = typeof value === "number";
  const animated = useCountUpWhen(isNum ? (value as number) : 0, enabled && countUp && isNum);
  const display: React.ReactNode =
    countUp && isNum ? (enabled ? animated : 0).toLocaleString("en-US") : value;

  return (
    <div
      className={cn(
        "flex flex-col gap-1",
        align === "center" ? "items-center text-center" : "items-start",
        className,
      )}
    >
      <span
        dir="ltr"
        className={cn(
          "font-bold tabular-nums tracking-tight",
          VALUE_SIZE[size],
          ACCENT[accent],
          align === "center" && "text-center",
        )}
      >
        {display}
      </span>
      <span
        className={cn(
          "font-medium leading-tight",
          LABEL_SIZE[size],
          onDark ? "text-[hsl(40_36%_88%)]/70" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
    </div>
  );
}

export interface StatStripProps {
  items: Omit<StatProps, "enabled">[];
  /** Default grid columns at md+. */
  columns?: 2 | 3 | 4;
  size?: StatSize;
  onDark?: boolean;
  align?: "start" | "center";
  className?: string;
}

const COLS: Record<2 | 3 | 4, string> = {
  2: "grid-cols-2",
  3: "grid-cols-2 sm:grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
};

export function StatStrip({
  items,
  columns = 3,
  size = "lg",
  onDark = false,
  align = "center",
  className,
}: StatStripProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setEnabled(true);
          obs.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div ref={ref} className={cn("grid gap-6", COLS[columns], className)}>
      {items.map((it, i) => (
        <Stat
          key={i}
          {...it}
          size={it.size ?? size}
          onDark={it.onDark ?? onDark}
          align={it.align ?? align}
          enabled={enabled}
        />
      ))}
    </div>
  );
}
