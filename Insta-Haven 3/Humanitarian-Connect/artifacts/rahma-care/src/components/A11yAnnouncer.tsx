import { useCallback, useEffect, useState } from "react";

type Politeness = "polite" | "assertive";

type Listener = (msg: string, politeness: Politeness) => void;

const listeners = new Set<Listener>();

export function announce(message: string, politeness: Politeness = "polite") {
  if (!message) return;
  listeners.forEach((l) => l(message, politeness));
}

export function announcePolite(message: string) {
  announce(message, "polite");
}

export function announceAssertive(message: string) {
  announce(message, "assertive");
}

export function useAnnounce() {
  const polite = useCallback((m: string) => announce(m, "polite"), []);
  const assertive = useCallback((m: string) => announce(m, "assertive"), []);
  return { announce: polite, announcePolite: polite, announceAssertive: assertive };
}

export default function A11yAnnouncer() {
  const [polite, setPolite] = useState("");
  const [assertive, setAssertive] = useState("");

  useEffect(() => {
    const handler: Listener = (msg, p) => {
      if (p === "assertive") {
        setAssertive("");
        requestAnimationFrame(() => setAssertive(msg));
      } else {
        setPolite("");
        requestAnimationFrame(() => setPolite(msg));
      }
    };
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  return (
    <>
      <div
        aria-live="polite"
        aria-atomic="true"
        role="status"
        className="sr-only"
        data-testid="a11y-live-polite"
      >
        {polite}
      </div>
      <div
        aria-live="assertive"
        aria-atomic="true"
        role="alert"
        className="sr-only"
        data-testid="a11y-live-assertive"
      >
        {assertive}
      </div>
    </>
  );
}
