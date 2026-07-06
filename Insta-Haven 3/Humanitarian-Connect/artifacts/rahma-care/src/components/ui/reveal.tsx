import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";

/**
 * Reveal — a restrained scroll-into-view entrance (fade + small rise).
 *
 * Deliberately subtle (Refined/Editorial direction): a short fade + ~12px rise,
 * gentle ease, fires once. Honors prefers-reduced-motion by rendering a plain
 * div with no animation. Use `delay` (seconds) to stagger siblings.
 */
export interface RevealProps {
  children: React.ReactNode;
  className?: string;
  /** Stagger delay in seconds. */
  delay?: number;
  /** Initial vertical offset in px. */
  y?: number;
  id?: string;
  "aria-label"?: string;
}

export function Reveal({ children, className, delay = 0, y = 12, id, ...rest }: RevealProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return (
      <div className={className} id={id} {...rest}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      className={className}
      id={id}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      // Fire EAGERLY — as soon as any part of the element enters the viewport
      // (with a generous bottom pre-trigger margin) so tall sections never leave
      // a large empty/black gap before they reveal. Caps the delay so staggers
      // can't stall content. once:true keeps it one-shot.
      viewport={{ once: true, amount: 0.01, margin: "0px 0px 15% 0px" }}
      transition={{ duration: 0.5, delay: Math.min(delay, 0.18), ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
