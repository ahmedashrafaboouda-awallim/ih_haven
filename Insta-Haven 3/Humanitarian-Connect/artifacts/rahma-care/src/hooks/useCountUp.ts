import { useEffect, useRef, useState } from "react";

/**
 * Animates a number from 0 → target over `duration` ms, ease-out.
 * Honors prefers-reduced-motion: returns target immediately.
 * Re-runs when target changes.
 */
export function useCountUp(target: number, duration = 800): number {
  const [value, setValue] = useState(0);
  const startedRef = useRef(false);

  useEffect(() => {
    if (typeof target !== "number" || Number.isNaN(target)) {
      setValue(0);
      return;
    }
    const reduce =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
        document.documentElement.classList.contains("a11y-reduced-motion"));

    if (reduce || target === 0) {
      setValue(target);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const from = startedRef.current ? value : 0;
    startedRef.current = true;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (target - from) * eased);
      setValue(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, duration]);

  return value;
}
