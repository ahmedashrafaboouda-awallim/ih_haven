import { useEffect, useState } from "react";

/**
 * Shared motion / count-up hooks.
 *
 * `usePrefersReducedMotion` and `useCountUpAll` are extracted verbatim from
 * Home.tsx so the new Stat / StatStrip primitives reuse the exact same
 * behaviour. `useCountUpWhen` is the trigger-gated single counter (mirrors the
 * one local to GlobalMetricsSection) that Stat uses to count up only once its
 * strip scrolls into view.
 *
 * NOTE: a separate `hooks/useCountUp.ts` already exists with a different
 * signature (used by dashboard pages) — intentionally left untouched.
 */

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

// Counts every target up together (one rAF loop) so all marquee copies stay in
// sync. Respects reduced-motion by jumping straight to the final values.
export function useCountUpAll(targets: number[], duration = 1600) {
  const key = targets.join(",");
  const reduced = usePrefersReducedMotion();
  const [vals, setVals] = useState<number[]>(() => targets.map(() => 0));
  useEffect(() => {
    if (reduced || targets.length === 0) {
      setVals(targets);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setVals(targets.map((t) => Math.round(eased * t)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reduced]);
  return vals;
}

/** Eases a single number 0 → target once `enabled` flips true (ease-out cubic). */
export function useCountUpWhen(target: number, enabled: boolean, duration = 2000) {
  const reduced = usePrefersReducedMotion();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    if (reduced) {
      setCount(target);
      return;
    }
    let raf = 0;
    const startTime = performance.now();
    const step = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCount(Math.round(eased * target));
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [enabled, target, duration, reduced]);
  return count;
}
