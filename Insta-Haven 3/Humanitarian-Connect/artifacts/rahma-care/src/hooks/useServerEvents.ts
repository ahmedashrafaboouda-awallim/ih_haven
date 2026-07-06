import { useEffect, useRef } from "react";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

type EventHandler = (topic: string, data: unknown) => void;

interface UseServerEventsOptions {
  topics?: string[];
  enabled?: boolean;
}

const KNOWN_TOPICS = [
  "hello",
  "network.feedback_submitted",
  "network.federation_joined",
  "network.federation_created",
  "network.inquiry_fulfilled",
  "network.inquiry_updated",
  "network.proposal_voted",
  "network.proposal_closed",
  "crisis.created",
  "crisis.updated",
];

const POLL_INTERVAL_MS = 5_000;

/**
 * SSE subscriber with two layers of robustness:
 *
 *  1. EventSource stream (preferred). Sends a periodic POST /api/events/ack
 *     so the server can reap dead clients via real liveness signals (not
 *     just half-open TCP sockets).
 *
 *  2. Long-poll fallback (GET /api/events/recent?since=...). Used when:
 *      - EventSource is undefined (SSR, ancient browsers).
 *      - We have failed to (re)connect three times in a row.
 *
 * Topic filtering applied client-side; the server already enforces the
 * `network.*` / `crisis.*` whitelist for anonymous viewers.
 */
export function useServerEvents(onEvent: EventHandler, opts: UseServerEventsOptions = {}): void {
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;
  const { topics, enabled = true } = opts;
  const topicKey = topics ? topics.slice().sort().join("|") : "";

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let es: EventSource | null = null;
    let attempt = 0;
    let connectionId: string | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let ackTimer: ReturnType<typeof setInterval> | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let pollSince = new Date().toISOString();
    let mode: "sse" | "poll" = typeof EventSource === "undefined" ? "poll" : "sse";

    const dispatch = (topic: string, raw: unknown) => {
      if (topics && topics.length > 0 && !topics.includes(topic)) return;
      let parsed: unknown = raw;
      if (typeof raw === "string") {
        try {
          parsed = JSON.parse(raw);
        } catch {
          // non-JSON keepalive
        }
      }
      try {
        handlerRef.current(topic, parsed);
      } catch (err) {
        console.error("useServerEvents handler threw", err);
      }
    };

    const sendAck = async () => {
      if (!connectionId || cancelled) return;
      try {
        const r = await fetch(`${apiBase}/events/ack`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ connectionId }),
        });
        if (r.status === 410) {
          // Server reaped us; force reconnect.
          es?.close();
          es = null;
          scheduleReconnect();
        }
      } catch {
        // network blip — next ack will retry
      }
    };

    const startPolling = () => {
      mode = "poll";
      if (pollTimer) clearInterval(pollTimer);
      const tick = async () => {
        if (cancelled) return;
        try {
          const r = await fetch(
            `${apiBase}/events/recent?since=${encodeURIComponent(pollSince)}`,
          );
          if (!r.ok) return;
          const body = (await r.json()) as {
            events?: Array<{ topic: string; payload: unknown; emittedAt: string }>;
            serverTime?: string;
          };
          if (body.serverTime) pollSince = body.serverTime;
          for (const e of body.events ?? []) dispatch(e.topic, e.payload);
        } catch {
          // keep trying
        }
      };
      pollTimer = setInterval(tick, POLL_INTERVAL_MS);
      void tick();
    };

    const stopPolling = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const connectSse = () => {
      if (cancelled) return;
      try {
        es = new EventSource(`${apiBase}/events/stream`);
      } catch {
        scheduleReconnect();
        return;
      }
      es.onopen = () => {
        attempt = 0;
        stopPolling();
      };
      es.onerror = () => {
        es?.close();
        es = null;
        if (ackTimer) {
          clearInterval(ackTimer);
          ackTimer = null;
        }
        connectionId = null;
        scheduleReconnect();
      };
      es.addEventListener("hello", (ev: MessageEvent) => {
        try {
          const data = JSON.parse(ev.data);
          if (typeof data?.connectionId === "string") {
            connectionId = data.connectionId;
            if (ackTimer) clearInterval(ackTimer);
            const interval =
              typeof data.ackEveryMs === "number" ? data.ackEveryMs : 25_000;
            ackTimer = setInterval(sendAck, interval);
          }
          dispatch("hello", data);
        } catch {
          dispatch("hello", ev.data);
        }
      });
      for (const t of KNOWN_TOPICS) {
        if (t === "hello") continue;
        es.addEventListener(t, (ev: MessageEvent) => dispatch(t, ev.data));
      }
      es.onmessage = (ev) => dispatch("message", ev.data);
    };

    const scheduleReconnect = () => {
      if (cancelled) return;
      attempt += 1;
      // After 3 SSE failures in a row, fall back to polling — works
      // through corporate proxies that strip Content-Type: text/event-stream.
      if (attempt >= 3 && mode === "sse") {
        console.warn("useServerEvents: SSE unavailable, switching to polling");
        startPolling();
        return;
      }
      const delay = Math.min(30_000, 1000 * Math.pow(2, Math.min(attempt, 5)));
      reconnectTimer = setTimeout(connectSse, delay);
    };

    if (mode === "sse") connectSse();
    else startPolling();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ackTimer) clearInterval(ackTimer);
      stopPolling();
      es?.close();
      es = null;
    };
  }, [enabled, topicKey]); // eslint-disable-line react-hooks/exhaustive-deps
}
