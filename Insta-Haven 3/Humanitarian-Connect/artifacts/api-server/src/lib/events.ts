import { EventEmitter } from "node:events";
import { logger } from "./logger.js";

// ---------------------------------------------------------------------------
// In-process event bus. Used to push state changes to SSE subscribers without
// the polling loop the public landing page used in slices 2-3.
//
// Topics follow `<area>.<verb>` convention. Only `network.*` and `crisis.*`
// are forwarded to anonymous SSE clients (whitelist enforced in routes/events.ts).
// Internal topics (e.g. `dsar.*`) stay in-process for audit logging.
// ---------------------------------------------------------------------------

export interface BusEvent {
  topic: string;
  payload: Record<string, unknown>;
  emittedAt: string;
}

class TrustBus extends EventEmitter {
  constructor() {
    super();
    // Pino's default behaviour throws on >10 listeners. SSE can hit hundreds
    // of subscribers. We cap explicitly in the SSE route (per-IP) and rely on
    // OS limits for the rest.
    this.setMaxListeners(0);
  }

  publish(topic: string, payload: Record<string, unknown>): void {
    const evt: BusEvent = {
      topic,
      payload,
      emittedAt: new Date().toISOString(),
    };
    this.emit("event", evt);
    // Also fire the topic-specific channel so `bus.on("network.*")` style
    // wildcards (handled in subscribers) can match without scanning every event.
    this.emit(topic, evt);
  }
}

export const bus = new TrustBus();

bus.on("event", (evt: BusEvent) => {
  logger.debug({ topic: evt.topic }, "trust bus event");
});

export function publishEvent(topic: string, payload: Record<string, unknown> = {}): void {
  bus.publish(topic, payload);
}
