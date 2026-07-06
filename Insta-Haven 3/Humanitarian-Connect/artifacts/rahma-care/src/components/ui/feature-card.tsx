import * as React from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import { Stat } from "@/components/ui/stat";

/**
 * FeatureCard — the ONE image-led card, generalized from Home's Pillars card.
 *
 * Anatomy: [optional image header + scrim + floating badge] · category chip ·
 * status badge · serif title · description · optional stat row · optional
 * progress bar · CTA. All media is optional, so the card degrades to a clean
 * text-only card (covers live-data empty states). Token-driven (reuses the same
 * surface language as SurfaceCard); RTL-safe (logical props, dir="ltr" numerals).
 *
 * `variant="elevated"` = light token surface (default). `variant="glass"` =
 * card sitting on a dark section; pass `className` to adopt a page's bespoke
 * dark palette (Appeals/Sponsor) rather than imposing teal/gold.
 */

export type FeatureTone =
  | "primary"
  | "gold"
  | "emerald"
  | "rose"
  | "amber"
  | "neutral";

const CHIP_TONE: Record<FeatureTone, string> = {
  primary: "bg-primary/10 text-primary border-primary/20",
  gold: "bg-[hsl(var(--gold))]/15 text-[hsl(var(--gold))] border-[hsl(var(--gold))]/25",
  emerald:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50",
  rose: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50",
  amber:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50",
  neutral: "bg-muted text-muted-foreground border-border",
};

const BAR_TONE: Record<FeatureTone | "funding", string> = {
  primary: "bg-primary",
  gold: "bg-[hsl(var(--gold))]",
  emerald: "bg-emerald-500",
  rose: "bg-rose-500",
  amber: "bg-amber-500",
  neutral: "bg-muted-foreground",
  funding: "bg-gradient-to-r from-emerald-500 to-rose-500",
};

const ASPECT: Record<string, string> = {
  "16/9": "aspect-[16/9]",
  "4/3": "aspect-[4/3]",
  "3/2": "aspect-[3/2]",
  "21/9": "aspect-[21/9]",
};

// Tone gradients for the non-photo "motif" header — the visual weight of a photo
// header without a photo (dignified, restrained; never loud). Diagonal tint that
// melts into the card surface below.
const HEADER_GRAD: Record<FeatureTone, string> = {
  primary: "from-primary/20 via-primary/[0.07] to-transparent",
  gold: "from-[hsl(var(--gold))]/22 via-[hsl(var(--gold))]/[0.07] to-transparent",
  emerald: "from-emerald-500/20 via-emerald-500/[0.07] to-transparent",
  rose: "from-rose-500/20 via-rose-500/[0.07] to-transparent",
  amber: "from-amber-500/20 via-amber-500/[0.07] to-transparent",
  neutral: "from-muted via-muted/40 to-transparent",
};

export interface FeatureStat {
  value: React.ReactNode;
  label: React.ReactNode;
}

export interface FeatureCardProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  // Media
  image?: string;
  imageAlt?: string;
  aspect?: "16/9" | "4/3" | "3/2" | "21/9";
  /** A tone gradient laid over the image (matches Pillars' `it.tone`). */
  imageTone?: string;
  // Meta
  category?: React.ReactNode;
  status?: { label: React.ReactNode; tone?: FeatureTone };
  /** Floating medallion (icon/logo) — over the image, or atop a text-only card. */
  badge?: React.ReactNode;
  badgeClassName?: string;
  /** Opt-in non-photo header (tone gradient + faded icon watermark + floating
   *  badge), used when no `image` is given — gives text-only cards visual weight
   *  like a photo header, with full dignity. */
  motif?: boolean;
  motifTone?: FeatureTone;
  /** Opt-in: a category hex that richens the motif header (taller, tinted gradient,
   *  larger watermark, soft glow). Default undefined → header is unchanged. */
  accentColor?: string;
  // Body
  title: React.ReactNode;
  titleAs?: "h2" | "h3";
  description?: React.ReactNode;
  descriptionClamp?: 2 | 3;
  children?: React.ReactNode;
  stats?: FeatureStat[];
  progress?: { value: number; tone?: FeatureTone | "funding"; caption?: React.ReactNode };
  cta?: { label: React.ReactNode; href?: string; onClick?: () => void };
  // Behaviour
  variant?: "elevated" | "glass";
  interactive?: boolean;
  /** Whole-card click (cards that open a dialog). Renders root as a button. */
  onCardClick?: () => void;
  /** Whole-card link (Pillars-style). */
  href?: string;
}

export function FeatureCard({
  image,
  imageAlt = "",
  aspect = "16/9",
  imageTone,
  category,
  status,
  badge,
  badgeClassName,
  motif,
  motifTone,
  accentColor,
  title,
  titleAs = "h3",
  description,
  descriptionClamp = 3,
  children,
  stats,
  progress,
  cta,
  variant = "elevated",
  interactive,
  onCardClick,
  href,
  className,
  ...rest
}: FeatureCardProps) {
  const { dir } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const Title = titleAs;
  const onDark = variant === "glass";
  const isInteractive = interactive ?? Boolean(href || onCardClick);
  const showMotif = !image && Boolean(motif);
  const mTone: FeatureTone = motifTone ?? status?.tone ?? "primary";

  const surface =
    variant === "glass"
      ? "border border-white/12 bg-white/[0.05] backdrop-blur-sm text-[hsl(40_36%_94%)]"
      : "border border-border/60 bg-card text-card-foreground";

  const hover = isInteractive
    ? variant === "glass"
      ? "transition-all duration-300 hover:-translate-y-1 hover:border-white/25 hover:bg-white/[0.07]"
      : "transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30"
    : "";

  const rootClass = cn(
    "group relative flex flex-col rounded-2xl overflow-hidden",
    surface,
    hover,
    (href || onCardClick) && "cursor-pointer text-start",
    className,
  );

  const ChipRow = (over: boolean) =>
    (category || status) && (
      <div
        className={cn(
          "flex items-center gap-2 flex-wrap",
          over
            ? "absolute top-3 inset-x-3 z-10 justify-between pointer-events-none"
            : "mb-3",
        )}
      >
        {category && (
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur",
              over ? CHIP_TONE.neutral + " bg-background/80" : CHIP_TONE.primary,
            )}
          >
            {category}
          </span>
        )}
        {status && (
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur",
              CHIP_TONE[status.tone ?? "neutral"],
            )}
          >
            {status.label}
          </span>
        )}
      </div>
    );

  const body = (
    <>
      {image && (
        <div className={cn("relative w-full overflow-hidden", ASPECT[aspect])}>
          <div
            aria-hidden
            role={imageAlt ? "img" : undefined}
            aria-label={imageAlt || undefined}
            className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-105"
            style={{ backgroundImage: `url(${image})` }}
          />
          {imageTone && (
            <div aria-hidden className={cn("absolute inset-0 bg-gradient-to-t via-transparent", imageTone)} />
          )}
          <div
            aria-hidden
            className={cn(
              "absolute inset-0 bg-gradient-to-t to-transparent",
              variant === "glass" ? "from-black/55 via-black/0" : "from-card via-card/0",
            )}
          />
          {ChipRow(true)}
          {badge && (
            <div
              className={cn(
                "absolute bottom-3 ltr:left-4 rtl:right-4 inline-flex h-12 w-12 items-center justify-center rounded-xl shadow-lg ring-1 ring-white/40 backdrop-blur",
                badgeClassName ?? "bg-primary/15 text-primary",
              )}
            >
              {badge}
            </div>
          )}
        </div>
      )}

      {showMotif && (
        <div className={cn("relative overflow-hidden", accentColor ? "h-28" : "h-20")}>
          <div aria-hidden className={cn("absolute inset-0 bg-gradient-to-br", HEADER_GRAD[mTone])} />
          {accentColor && (
            <div
              aria-hidden
              className="absolute inset-0"
              style={{ background: `linear-gradient(135deg, ${accentColor}2e 0%, ${accentColor}12 42%, transparent 76%)` }}
            />
          )}
          {/* faint structural grid, masked toward the corner */}
          <div
            aria-hidden
            className="absolute inset-0 bg-grid opacity-50 [mask-image:radial-gradient(ellipse_130%_120%_at_88%_-10%,black,transparent_72%)] [-webkit-mask-image:radial-gradient(ellipse_130%_120%_at_88%_-10%,black,transparent_72%)]"
          />
          {/* oversized faded icon watermark */}
          {badge && (
            <div
              aria-hidden
              className={cn(
                "pointer-events-none absolute top-1 ltr:right-2 rtl:left-2 ltr:origin-top-right rtl:origin-top-left [&_svg]:h-6 [&_svg]:w-6",
                accentColor ? "scale-[3.4] opacity-[0.16]" : "scale-[2.7] opacity-[0.12]",
              )}
            >
              {badge}
            </div>
          )}
          {accentColor && (
            <div
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-14"
              style={{ background: `linear-gradient(to top, ${accentColor}24, transparent)` }}
            />
          )}
          {/* melt the header into the card surface */}
          <div
            aria-hidden
            className={cn(
              "absolute inset-0 bg-gradient-to-t to-transparent",
              variant === "glass" ? "from-black/20 via-transparent" : "from-card via-card/10",
            )}
          />
          {ChipRow(true)}
          {badge && (
            <div
              className={cn(
                "absolute bottom-2 ltr:left-5 rtl:right-5 inline-flex h-11 w-11 items-center justify-center rounded-xl shadow-md ring-1 ring-white/30 backdrop-blur",
                badgeClassName ?? "bg-primary/15 text-primary",
              )}
            >
              {badge}
            </div>
          )}
        </div>
      )}

      <div className="relative p-6 sm:p-7 flex flex-col flex-1">
        {!image && !showMotif && badge && (
          <div
            className={cn(
              "mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl",
              badgeClassName ?? "bg-primary/10 text-primary ring-1 ring-primary/15",
            )}
          >
            {badge}
          </div>
        )}
        {!image && !showMotif && ChipRow(false)}

        <Title className="font-display text-xl sm:text-2xl font-semibold tracking-tight">
          {title}
        </Title>

        {description && (
          <p
            className={cn(
              "mt-3 text-[15px] leading-relaxed text-pretty",
              descriptionClamp === 2 ? "line-clamp-2" : "line-clamp-3",
              onDark ? "text-[hsl(40_36%_88%)]/75" : "text-muted-foreground",
            )}
          >
            {description}
          </p>
        )}

        {children}

        {stats && stats.length > 0 && (
          <div className="mt-5 grid grid-cols-3 gap-3">
            {stats.map((s, i) => (
              <Stat key={i} value={s.value} label={s.label} size="sm" onDark={onDark} />
            ))}
          </div>
        )}

        {progress && (
          <div className="mt-5">
            {progress.caption && (
              <div
                className={cn(
                  "mb-1.5 flex items-center justify-between text-xs",
                  onDark ? "text-[hsl(40_36%_88%)]/70" : "text-muted-foreground",
                )}
              >
                {progress.caption}
              </div>
            )}
            <div
              role="progressbar"
              aria-valuenow={Math.round(progress.value)}
              aria-valuemin={0}
              aria-valuemax={100}
              className={cn(
                "h-2 rounded-full overflow-hidden",
                onDark ? "bg-white/15" : "bg-muted",
              )}
            >
              <div
                className={cn("h-full rounded-full", BAR_TONE[progress.tone ?? "primary"])}
                style={{ width: `${Math.max(0, Math.min(100, progress.value))}%` }}
              />
            </div>
          </div>
        )}

        {cta && (
          <span
            className={cn(
              "mt-6 inline-flex items-center gap-1.5 text-sm font-semibold group-hover:gap-2.5 transition-all",
              onDark ? "text-[hsl(var(--gold))]" : "text-primary",
            )}
          >
            {cta.label}
            <Arrow className="h-4 w-4" aria-hidden />
          </span>
        )}
      </div>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={rootClass} {...(rest as Record<string, unknown>)}>
        {body}
      </Link>
    );
  }
  if (onCardClick) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onCardClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onCardClick();
          }
        }}
        className={rootClass}
        {...rest}
      >
        {body}
      </div>
    );
  }
  return (
    <div className={rootClass} {...rest}>
      {body}
    </div>
  );
}
