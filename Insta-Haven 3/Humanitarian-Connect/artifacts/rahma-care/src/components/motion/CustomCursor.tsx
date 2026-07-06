import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/hooks/useMotion";

/**
 * Desktop-only signature cursor — a soft ring that trails the pointer and grows
 * over interactive elements. It AUGMENTS the native cursor (never hides it, so
 * usability/accessibility is untouched). Disabled on touch devices and under
 * prefers-reduced-motion. Mounted once in App. `mix-blend-difference` keeps it
 * visible across the site's light and dark sections.
 */
export function CustomCursor() {
  const reduced = usePrefersReducedMotion();
  const ringRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [hovering, setHovering] = useState(false);

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)").matches;
    if (!fine || reduced) return;
    setEnabled(true);

    let raf = 0;
    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;
    let tx = x;
    let ty = y;
    const onMove = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
    };
    const isInteractive = (el: Element | null) =>
      !!el?.closest("a, button, [role='button'], input, select, textarea, label, summary, [tabindex]:not([tabindex='-1'])");
    const onOver = (e: PointerEvent) => setHovering(isInteractive(e.target as Element));
    const loop = () => {
      x += (tx - x) * 0.2;
      y += (ty - y) * 0.2;
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      }
      raf = requestAnimationFrame(loop);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerover", onOver, { passive: true });
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerover", onOver);
    };
  }, [reduced]);

  if (!enabled) return null;
  return (
    <div
      ref={ringRef}
      aria-hidden
      className={`pointer-events-none fixed left-0 top-0 z-[9999] rounded-full border border-white/70 mix-blend-difference transition-[width,height] duration-200 ease-out ${hovering ? "h-9 w-9" : "h-5 w-5"}`}
      style={{ willChange: "transform" }}
    />
  );
}
