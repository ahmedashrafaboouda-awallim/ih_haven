import React from "react";

interface Props {
  className?: string;
}

/**
 * BuildersPalestine brandmark — "The Guardian Arc".
 *
 * A bold, asymmetric arc opens toward the right, echoing the Arabic
 * letter ر (raa, the first letter of رحمة / rahma, "mercy"). The arc
 * forms a protective shelter around a verified identity core, and the
 * accent dot to the upper right represents the recognition handoff
 * across the partner network. One mark, three meanings: mercy,
 * shelter, recognition.
 */
export default function RahmaMark({ className = "h-8 w-8 text-primary" }: Props) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M22 6.2 A 11 11 0 1 0 22 25.8"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="16" cy="16" r="3.4" fill="currentColor" />
      <circle cx="25" cy="9" r="1.6" fill="currentColor" opacity="0.55" />
    </svg>
  );
}
