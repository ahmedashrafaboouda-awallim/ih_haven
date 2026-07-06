import React from "react";

/**
 * GazaMotif — an art-directed, dignified visual motif inspired by Gaza:
 * the long Mediterranean arc, archival grid, identity-card frames, and
 * data flows of mutual recognition. Pure SVG, no photos, no symbols of
 * destruction. Strokes only — meant to read as map, document, and
 * humanitarian infrastructure at once.
 */
export default function GazaMotif({
  className = "",
  variant = "panel",
  ariaLabel,
}: {
  className?: string;
  variant?: "panel" | "background" | "compact";
  ariaLabel?: string;
}) {
  if (variant === "background") {
    return (
      <svg
        className={className}
        viewBox="0 0 1200 600"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden={!ariaLabel}
        role={ariaLabel ? "img" : undefined}
        aria-label={ariaLabel}
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="gm-bg-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0" />
            <stop offset="0.5" stopColor="currentColor" stopOpacity="0.18" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <pattern id="gm-bg-grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M48 0H0V48" fill="none" stroke="currentColor" strokeOpacity="0.06" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="1200" height="600" fill="url(#gm-bg-grid)" />
        {/* Long abstracted coastline arc — Gaza's Mediterranean line */}
        <path
          d="M -40 360 Q 200 300 400 320 T 820 280 T 1240 240"
          stroke="currentColor"
          strokeOpacity="0.32"
          strokeWidth="1.25"
          fill="none"
        />
        <path
          d="M -40 380 Q 220 326 420 344 T 840 308 T 1240 268"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="1"
          fill="none"
          strokeDasharray="2 6"
        />
        <path
          d="M -40 408 Q 240 360 460 376 T 880 340 T 1240 300"
          stroke="currentColor"
          strokeOpacity="0.10"
          strokeWidth="1"
          fill="none"
        />
        <rect width="1200" height="600" fill="url(#gm-bg-fade)" />
      </svg>
    );
  }

  // Panel / compact variant: a single composed visual with map arc,
  // identity-card frame, and recognition nodes.
  const compact = variant === "compact";
  return (
    <svg
      className={className}
      viewBox="0 0 600 420"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-hidden={!ariaLabel}
    >
      <defs>
        <linearGradient id="gm-arc" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.05" />
          <stop offset="0.5" stopColor="currentColor" stopOpacity="0.55" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.05" />
        </linearGradient>
        <pattern id="gm-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="1" />
        </pattern>
      </defs>

      {/* archival grid backdrop */}
      <rect x="0" y="0" width="600" height="420" fill="url(#gm-grid)" />

      {/* identity-card frame: corner brackets only, suggesting an open ID, not a lock */}
      <g stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.25" fill="none">
        <path d="M40 60 H 92" />
        <path d="M40 60 V 112" />
        <path d="M560 60 H 508" />
        <path d="M560 60 V 112" />
        <path d="M40 360 H 92" />
        <path d="M40 360 V 308" />
        <path d="M560 360 H 508" />
        <path d="M560 360 V 308" />
      </g>

      {/* center coastline arc — the Mediterranean curve as the spine of the composition */}
      <path
        d="M 50 240 Q 180 170 300 198 T 550 158"
        stroke="url(#gm-arc)"
        strokeWidth="1.6"
        fill="none"
      />
      <path
        d="M 50 258 Q 190 196 310 220 T 550 184"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="1"
        strokeDasharray="2 5"
        fill="none"
      />
      <path
        d="M 50 278 Q 200 224 322 244 T 550 212"
        stroke="currentColor"
        strokeOpacity="0.12"
        strokeWidth="1"
        fill="none"
      />

      {/* a single dignified center node — "the verified person" — radiating to recognition partners */}
      <g>
        <circle cx="300" cy="216" r="34" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.25" fill="none" />
        <circle cx="300" cy="216" r="20" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.25" fill="none" />
        <circle cx="300" cy="216" r="3.5" fill="currentColor" />
      </g>

      {/* recognition partner nodes (six, intentionally generic — institutional types, not branded logos) */}
      {[
        { x: 110, y: 96 },
        { x: 490, y: 96 },
        { x: 92, y: 200 },
        { x: 508, y: 200 },
        { x: 168, y: 332 },
        { x: 432, y: 332 },
      ].map((p, i) => (
        <g key={i}>
          <line
            x1="300"
            y1="216"
            x2={p.x}
            y2={p.y}
            stroke="currentColor"
            strokeOpacity="0.18"
            strokeWidth="0.9"
            strokeDasharray="2 4"
          />
          <circle cx={p.x} cy={p.y} r="6" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.1" fill="hsl(var(--background))" />
          <circle cx={p.x} cy={p.y} r="2" fill="currentColor" />
        </g>
      ))}

      {!compact && (
        <>
          {/* archive tick marks — the document layer */}
          <g stroke="currentColor" strokeOpacity="0.28" strokeWidth="1">
            <path d="M 40 392 H 70" />
            <path d="M 80 392 H 100" />
            <path d="M 110 392 H 150" />
            <path d="M 160 392 H 175" />
            <path d="M 185 392 H 215" />
            <path d="M 230 392 H 245" />
            <path d="M 260 392 H 295" />
            <path d="M 305 392 H 320" />
            <path d="M 330 392 H 365" />
            <path d="M 380 392 H 395" />
            <path d="M 410 392 H 445" />
            <path d="M 460 392 H 475" />
            <path d="M 490 392 H 525" />
            <path d="M 540 392 H 560" />
          </g>
          {/* a single date-like fragment, kept abstract */}
          <text
            x="40"
            y="36"
            fill="currentColor"
            fillOpacity="0.5"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fontSize="10"
            letterSpacing="2"
          >
            RC · GAZA · IDENTITY ARCHIVE
          </text>
          <text
            x="560"
            y="36"
            textAnchor="end"
            fill="currentColor"
            fillOpacity="0.5"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fontSize="10"
            letterSpacing="2"
          >
            REC · 0001
          </text>
        </>
      )}
    </svg>
  );
}
