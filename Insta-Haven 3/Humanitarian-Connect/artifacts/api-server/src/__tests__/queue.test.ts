import { describe, it, expect } from "vitest";
import { enqueue, registerJobHandler, isQueueEnabled } from "../lib/queue.js";

// Wave 3 background-job queue. With no REDIS_URL (dev + CI default) enqueue runs
// the registered handler INLINE in-process — identical to the previous
// fire-and-forget behaviour. These tests pin that fallback + its safety.

describe("queue (inline fallback when REDIS_URL unset)", () => {
  it("reports the queue disabled in the test environment", () => {
    expect(isQueueEnabled()).toBe(false);
  });

  it("runs the registered handler inline and passes the JSON payload through", async () => {
    let received: unknown = null;
    registerJobHandler("test:echo", async (data) => {
      received = data;
    });
    await enqueue("test:echo", { a: 1, s: "x", nested: { ok: true } });
    expect(received).toEqual({ a: 1, s: "x", nested: { ok: true } });
  });

  it("resolves (does not throw) when no handler is registered", async () => {
    await expect(enqueue("test:unregistered", { x: 1 })).resolves.toBeUndefined();
  });

  it("swallows handler errors so producers can safely fire-and-forget", async () => {
    registerJobHandler("test:throws", async () => {
      throw new Error("boom");
    });
    await expect(enqueue("test:throws", {})).resolves.toBeUndefined();
  });
});
