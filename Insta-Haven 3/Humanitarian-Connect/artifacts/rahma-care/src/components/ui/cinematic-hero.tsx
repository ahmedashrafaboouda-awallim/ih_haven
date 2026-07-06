import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

/**
 * The house "cinematic hero" — extracted from the copy-pasted pattern on
 * Home / About / Projects / Transparency / Contact / Support so every page
 * (especially the previously under-designed ones) gets the same full-bleed,
 * grain + ken-burns + clip-reveal + dual-scrim staging with one component.
 *
 * Pass an `image` for documentary photography, or omit it for an on-brand
 * deep-teal gradient (for pages with no fitting photo). RTL-safe (scrim + text
 * flip by direction). The clip-reveal + ken-burns are CSS-gated for reduced
 * motion in index.css.
 */
export function CinematicHero({
  image,
  eyebrow,
  eyebrowIcon: EyebrowIcon,
  title,
  subtitle,
  children,
  minH = "min-h-[420px] sm:min-h-[500px]",
  testId,
}: {
  image?: string;
  eyebrow?: ReactNode;
  eyebrowIcon?: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
  /** CTAs, stat bar, proof band, etc. rendered below the subtitle. */
  children?: ReactNode;
  minH?: string;
  testId?: string;
}) {
  const { isRtl, dir } = useLanguage();
  return (
    <section
      className={`hero-grain relative isolate flex overflow-hidden border-b border-white/10 bg-[hsl(196_46%_8%)] ${minH}`}
      data-testid={testId}
    >
      {image ? (
        <div
          aria-hidden
          className="absolute inset-0 -z-20 bg-cover bg-center hero-kenburns"
          style={{ backgroundImage: `url(${image})`, filter: "brightness(0.9)" }}
        />
      ) : (
        <div
          aria-hidden
          className="absolute inset-0 -z-20 bg-gradient-to-br from-[hsl(196_46%_11%)] via-[hsl(196_46%_8%)] to-[hsl(178_46%_11%)]"
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{ background: "linear-gradient(to top, hsl(196 46% 5% / 0.92) 0%, hsl(196 46% 6% / 0.78) 34%, hsl(196 46% 7% / 0.34) 62%, transparent 100%)" }}
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{ background: dir === "rtl" ? "linear-gradient(to left, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" : "linear-gradient(to right, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" }}
      />
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col justify-end px-5 pb-12 pt-28 sm:px-8 sm:pb-16">
        <div className="me-auto flex max-w-[44rem] flex-col items-start text-start">
          {eyebrow && (
            <span className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[hsl(40_30%_92%)]/85 ${isRtl ? "tracking-normal" : "tracking-[0.26em]"}`}>
              {EyebrowIcon && <EyebrowIcon className="h-3.5 w-3.5 text-[hsl(40_30%_92%)]/85" aria-hidden />}
              {eyebrow}
            </span>
          )}
          <h1 className="mt-6 hero-clip-reveal text-balance text-display-1 text-[hsl(40_30%_96%)] drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-5 max-w-[42rem] text-pretty text-[15px] leading-relaxed text-[hsl(40_25%_94%)]/78 sm:text-base">
              {subtitle}
            </p>
          )}
          {children && <div className="mt-7 w-full">{children}</div>}
        </div>
      </div>
    </section>
  );
}
