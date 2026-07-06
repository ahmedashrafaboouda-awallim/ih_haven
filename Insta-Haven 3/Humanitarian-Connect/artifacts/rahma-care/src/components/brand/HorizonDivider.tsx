import React from "react";

/**
 * HorizonDivider — a quiet cinematic transition between sections.
 * A thin SVG strip evoking a Gaza horizon: archive ticks above, a
 * mediterranean coastline arc, and a long datum line. No photography,
 * no shock, just an editorial pause between movements of the page.
 */
export default function HorizonDivider({
  className = "",
  ariaLabel,
}: {
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      className={`relative w-full overflow-hidden text-primary ${className}`}
      aria-hidden={!ariaLabel}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
    >
      <svg
        viewBox="0 0 1440 140"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="none"
        className="block w-full h-[110px] sm:h-[140px]"
      >
        <defs>
          <linearGradient id="hd-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0" />
            <stop offset="0.55" stopColor="currentColor" stopOpacity="0.16" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hd-stroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="currentColor" stopOpacity="0" />
            <stop offset="0.5" stopColor="currentColor" stopOpacity="0.55" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Archive ticks — a quiet "document" datum at the top */}
        <g stroke="currentColor" strokeOpacity="0.22" strokeWidth="1">
          {Array.from({ length: 24 }).map((_, i) => {
            const x = 60 + i * 56;
            const w = (i % 3 === 0 ? 28 : i % 2 === 0 ? 14 : 22);
            return <path key={i} d={`M ${x} 18 H ${x + w}`} />;
          })}
        </g>

        {/* Long datum line */}
        <path d="M 0 36 H 1440" stroke="currentColor" strokeOpacity="0.10" strokeWidth="1" />

        {/* Coastline arc — abstracted Mediterranean horizon */}
        <path
          d="M -20 96 Q 220 60 460 80 T 940 56 T 1460 36"
          stroke="url(#hd-stroke)"
          strokeWidth="1.6"
          fill="none"
        />
        <path
          d="M -20 110 Q 240 78 480 96 T 960 76 T 1460 56"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="1"
          strokeDasharray="2 6"
          fill="none"
        />

        {/* Soft halo so the strip blends with surrounding sections */}
        <rect width="1440" height="140" fill="url(#hd-fade)" />
      </svg>
    </div>
  );
}
