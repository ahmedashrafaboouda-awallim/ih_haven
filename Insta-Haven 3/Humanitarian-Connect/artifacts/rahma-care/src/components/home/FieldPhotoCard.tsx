import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";

/**
 * FieldPhotoCard — a full-bleed documentary card: a real field photograph with a
 * small category tag, a bold title and a short description over a bottom-only
 * dark scrim (so the image reads while the text stays AA-legible). Built to
 * receive a real image URL — drop a new photo into `image` and it slots in with
 * zero restructuring. If `image` is omitted it renders an honest, clearly-marked
 * placeholder (never a generic stock photo).
 */
export interface FieldPhotoCardProps {
  image?: string;
  category: string;
  title: string;
  description?: string;
  href?: string;
  isRtl?: boolean;
  /** Tailwind aspect utility, e.g. "aspect-[4/3]" (default) or "aspect-[16/10]". */
  aspect?: string;
  className?: string;
}

export default function FieldPhotoCard({
  image,
  category,
  title,
  description,
  href,
  isRtl = false,
  aspect = "aspect-[4/3]",
  className = "",
}: FieldPhotoCardProps) {
  const base = `group relative block overflow-hidden rounded-2xl ring-1 ring-white/10 ${aspect} ${className}`;

  const media = image ? (
    <img
      src={image}
      alt={title}
      loading="lazy"
      className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
    />
  ) : (
    // Honest placeholder — clearly a pending verified photo, not stock.
    <div
      aria-hidden
      className="absolute inset-0 grid place-items-center bg-[hsl(196_46%_10%)]"
      style={{
        backgroundImage:
          "repeating-linear-gradient(135deg, hsl(196 46% 12% / 0.6) 0 12px, transparent 12px 24px)",
      }}
    >
      <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/35">
        {isRtl ? "صورة ميدانية موثّقة — قريبًا" : "Verified field photo — soon"}
      </span>
    </div>
  );

  const inner = (
    <>
      {media}
      {/* Bottom-only scrim — keeps the photo open at the top, text legible below. */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to top, hsl(196 46% 5% / 0.94) 0%, hsl(196 46% 6% / 0.60) 40%, transparent 74%)",
        }}
      />
      <div className="absolute inset-x-0 bottom-0 p-6 sm:p-7 text-start">
        <span className="inline-flex items-center rounded-full border border-white/20 bg-black/25 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[hsl(44_96%_78%)] backdrop-blur-sm">
          {category}
        </span>
        <h3
          className="mt-3 font-display font-bold leading-tight text-white"
          style={{ fontSize: "clamp(1.25rem, 2.4vw, 1.7rem)", letterSpacing: "-0.01em" }}
        >
          {title}
        </h3>
        {description && (
          <p className="mt-1.5 max-w-[44ch] text-[13.5px] leading-relaxed text-white/75">{description}</p>
        )}
        {href && (
          <span className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[hsl(44_96%_72%)]">
            {isRtl ? "استكشف" : "Explore"}
            <ArrowUpRight className={`h-3.5 w-3.5 ${isRtl ? "rotate-[-90deg]" : ""}`} aria-hidden />
          </span>
        )}
      </div>
    </>
  );

  return href ? (
    <Link href={href} className={base} data-testid="field-photo-card">
      {inner}
    </Link>
  ) : (
    <div className={base} data-testid="field-photo-card">
      {inner}
    </div>
  );
}
