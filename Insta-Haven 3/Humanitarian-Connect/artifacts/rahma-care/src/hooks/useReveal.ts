import { useEffect, useRef } from "react";

/**
 * Attaches an IntersectionObserver to a container; any descendant element
 * with the `reveal` class will receive the `in-view` class once visible.
 * Honors `prefers-reduced-motion` (CSS handles the no-op case).
 */
export function useReveal<T extends HTMLElement = HTMLElement>() {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const elements = Array.from(root.querySelectorAll<HTMLElement>(".reveal"));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            observer.unobserve(entry.target);
          }
        }
      },
      // Pre-trigger 10% BELOW the fold + a 1% threshold so tall sections reveal
      // eagerly and never leave an empty gap.
      { rootMargin: "0px 0px 10% 0px", threshold: 0.01 },
    );

    // Robustness: anything already in (or near) the viewport at mount — e.g. on a
    // hash-link entry or a fast scroll before the observer attaches — reveals
    // immediately rather than waiting for an intersection event that may not fire.
    const vh = window.innerHeight || document.documentElement.clientHeight;
    for (const el of elements) {
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 1.1 && rect.bottom > 0) {
        el.classList.add("in-view");
      } else {
        observer.observe(el);
      }
    }
    return () => observer.disconnect();
  }, []);

  return ref;
}
