import * as React from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/ui/reveal";

/**
 * SectionHeader — the eyebrow + serif heading + subtitle triad, standardized.
 *
 * Replaces the hand-rolled header markup repeated across sections (Pillars,
 * GlobalMetrics, HowItWorks…). Reuses the existing `.eyebrow-wide` utility and
 * the `.text-display-3` display tier, so it stays in the serif identity.
 * Wrapped in Reveal by default for the restrained entrance.
 */
export interface SectionHeaderProps {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  align?: "start" | "center";
  /** Light-on-dark text for use on band-primary / canvas-deep sections. */
  onDark?: boolean;
  as?: "h2" | "h3";
  id?: string;
  /** Heading display tier. Home climaxes can step up to display-2. */
  size?: "display-2" | "display-3";
  /** Opt out of the Reveal entrance. */
  noReveal?: boolean;
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  align = "start",
  onDark = false,
  as = "h2",
  id,
  size = "display-3",
  noReveal = false,
  className,
}: SectionHeaderProps) {
  const Heading = as;
  const content = (
    <div
      className={cn(
        "max-w-2xl",
        align === "center" && "mx-auto text-center",
        className,
      )}
    >
      {eyebrow && (
        <span
          className={cn(
            "eyebrow-wide",
            onDark ? "text-[hsl(var(--gold))]" : "text-primary",
          )}
        >
          {eyebrow}
        </span>
      )}
      <Heading
        id={id}
        className={cn(
          // The .text-display-* utility already owns font-family/weight/leading/
          // tracking — don't re-declare them (avoids overriding the optical cut).
          "text-balance",
          size === "display-2" ? "text-display-2" : "text-display-3",
          eyebrow && "mt-3",
          onDark ? "text-white" : "text-foreground",
        )}
      >
        {title}
      </Heading>
      {subtitle && (
        <p
          className={cn(
            "mt-4 text-base lg:text-lg leading-relaxed text-pretty",
            onDark ? "text-[hsl(40_36%_88%)]/85" : "text-muted-foreground",
          )}
        >
          {subtitle}
        </p>
      )}
    </div>
  );

  if (noReveal) return content;
  return <Reveal>{content}</Reveal>;
}
