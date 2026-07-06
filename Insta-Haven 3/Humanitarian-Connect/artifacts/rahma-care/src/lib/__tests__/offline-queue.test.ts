import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { ApiError } from "@workspace/api-client-react";
import {
  MemoryOfflineStorage,
  OfflineQueue,
  ResilientOfflineStorage,
  shouldQueueOnError,
  type CaseSubmissionPayload,
  type OfflineStorage,
} from "../offline-queue";

function makePayload(overrides: Partial<CaseSubmissionPayload> = {}): CaseSubmissionPayload {
  return {
    fullName: "Reporter A",
    phone: "+970-555-0100",
    contactMethod: "phone",
    governorate: "Gaza City",
    area: "Tel al-Hawa",
    familySize: 5,
    childrenCount: 2,
    elderlyCount: 1,
    disabilityCount: 0,
    hasPregnancy: false,
    hasChronicIllness: false,
    urgencyLevel: "high",
    needTypes: ["food", "water"],
    description: "We urgently need clean water and food for the family.",
    consentGiven: true,
    ...overrides,
  };
}

describe("MemoryOfflineStorage", () => {
  it("supports the full get/put/delete/keys/size cycle", async () => {
    const s = new MemoryOfflineStorage();
    expect(await s.size()).toBe(0);
    await s.put("k1", { hello: "world" });
    await s.put("k2", { hello: "again" });
    expect(await s.size()).toBe(2);
    expect((await s.keys()).sort()).toEqual(["k1", "k2"]);
    expect(await s.get<{ hello: string }>("k1")).toEqual({ hello: "world" });
    await s.delete("k1");
    expect(await s.size()).toBe(1);
    expect(await s.get("k1")).toBeUndefined();
  });
});

describe("OfflineQueue.enqueue / peekAll / ack / markFailed", () => {
  let queue: OfflineQueue<CaseSubmissionPayload>;

  beforeEach(() => {
    queue = new OfflineQueue<CaseSubmissionPayload>(new MemoryOfflineStorage());
  });

  it("starts empty", async () => {
    expect(await queue.size()).toBe(0);
    expect(await queue.peekAll()).toEqual([]);
  });

  it("enqueues an item with a unique id, kind, and zero attempts", async () => {
    const a = await queue.enqueue(makePayload({ fullName: "A" }), "form");
    const b = await queue.enqueue(makePayload({ fullName: "B" }), "voice");
    expect(a.id).not.toBe(b.id);
    expect(a.attempts).toBe(0);
    expect(a.kind).toBe("form");
    expect(b.kind).toBe("voice");
    expect(await queue.size()).toBe(2);
  });

  it("returns items sorted by createdAt (FIFO)", async () => {
    const a = await queue.enqueue(makePayload({ fullName: "First" }), "form");
    // Force a tick so the second item gets a later createdAt.
    await new Promise((r) => setTimeout(r, 5));
    const b = await queue.enqueue(makePayload({ fullName: "Second" }), "form");
    const all = await queue.peekAll();
    expect(all.map((i) => i.payload.fullName)).toEqual(["First", "Second"]);
    expect(all[0].createdAt).toBeLessThanOrEqual(all[1].createdAt);
    expect(all[0].id).toBe(a.id);
    expect(all[1].id).toBe(b.id);
  });

  it("ack removes the item from the queue", async () => {
    const item = await queue.enqueue(makePayload(), "form");
    expect(await queue.size()).toBe(1);
    await queue.ack(item.id);
    expect(await queue.size()).toBe(0);
    expect(await queue.peekAll()).toEqual([]);
  });

  it("markFailed bumps attempts and stores the error message", async () => {
    const item = await queue.enqueue(makePayload(), "form");
    const updated = await queue.markFailed(item.id, "TypeError: failed to fetch");
    expect(updated?.attempts).toBe(1);
    expect(updated?.lastError).toContain("failed to fetch");
    expect(updated?.updatedAt).toBeGreaterThanOrEqual(item.updatedAt);
    const second = await queue.markFailed(item.id, "Still failing");
    expect(second?.attempts).toBe(2);
  });

  it("markFailed truncates very long error messages so IDB cannot bloat", async () => {
    const item = await queue.enqueue(makePayload(), "form");
    const huge = "X".repeat(2000);
    const updated = await queue.markFailed(item.id, huge);
    expect(updated?.lastError?.length).toBeLessThanOrEqual(500);
  });

  it("markFailed on an unknown id is a safe no-op", async () => {
    const result = await queue.markFailed("does_not_exist", "boom");
    expect(result).toBeUndefined();
  });

  it("notifies subscribers on enqueue / ack / markFailed and stops after unsubscribe", async () => {
    let calls = 0;
    const unsub = queue.subscribe(() => {
      calls += 1;
    });
    const item = await queue.enqueue(makePayload(), "form");
    await queue.markFailed(item.id, "x");
    await queue.ack(item.id);
    expect(calls).toBe(3);
    unsub();
    await queue.enqueue(makePayload(), "form");
    expect(calls).toBe(3); // no new emission after unsubscribe
  });

  it("a throwing subscriber does not prevent other subscribers from running", async () => {
    let goodCalls = 0;
    queue.subscribe(() => {
      throw new Error("boom");
    });
    queue.subscribe(() => {
      goodCalls += 1;
    });
    await queue.enqueue(makePayload(), "form");
    expect(goodCalls).toBe(1);
  });

  it("clear() drops every item (test-only path)", async () => {
    await queue.enqueue(makePayload({ fullName: "A" }), "form");
    await queue.enqueue(makePayload({ fullName: "B" }), "form");
    expect(await queue.size()).toBe(2);
    await queue.clear();
    expect(await queue.size()).toBe(0);
  });

  it("preserves the full payload byte-for-byte (including Arabic strings)", async () => {
    const p = makePayload({
      fullName: "أَحمَد المُحَمَّد",
      area: "تَلّ السُّلطان",
      description: "نَحتاج إِلى ماء نَظيف وَطَعام لِلعائِلة. شُكرًا.",
    });
    const item = await queue.enqueue(p, "form");
    const stored = (await queue.peekAll())[0];
    expect(stored.id).toBe(item.id);
    expect(stored.payload.fullName).toBe("أَحمَد المُحَمَّد");
    expect(stored.payload.area).toBe("تَلّ السُّلطان");
    expect(stored.payload.description).toBe(
      "نَحتاج إِلى ماء نَظيف وَطَعام لِلعائِلة. شُكرًا.",
    );
  });
});

describe("shouldQueueOnError", () => {
  const ORIGINAL = Object.getOwnPropertyDescriptor(globalThis.navigator, "onLine");
  function setOnLine(value: boolean) {
    Object.defineProperty(globalThis.navigator, "onLine", {
      configurable: true,
      get: () => value,
    });
  }
  afterEach(() => {
    if (ORIGINAL) {
      Object.defineProperty(globalThis.navigator, "onLine", ORIGINAL);
    }
  });

  it("returns true when the browser reports offline for opaque errors (no HTTP status)", () => {
    setOnLine(false);
    expect(shouldQueueOnError(new Error("anything"))).toBe(true);
    // An object that carries an HTTP status is a server response, NOT a
    // network failure — never queue, even when offline (the response was
    // already received before the connection dropped).
    expect(shouldQueueOnError({ status: 400 })).toBe(false);
    setOnLine(true);
  });

  it("returns true for a TypeError (standard fetch network-failure shape)", () => {
    setOnLine(true);
    const err = new TypeError("Failed to fetch");
    expect(shouldQueueOnError(err)).toBe(true);
  });

  it("returns true for fetch-style 'failed to fetch' / 'network' messages", () => {
    setOnLine(true);
    expect(shouldQueueOnError(new Error("Network request failed"))).toBe(true);
    expect(shouldQueueOnError(new Error("Failed to fetch"))).toBe(true);
    expect(shouldQueueOnError(new Error("NetworkError when attempting to fetch resource"))).toBe(true);
    expect(shouldQueueOnError(new Error("Load failed"))).toBe(true);
    // 'connection refused' alone is intentionally NOT enough — that string
    // also occurs in legitimate server-side socket errors that should
    // surface to the user, not be silently retried.
    expect(shouldQueueOnError(new Error("connection refused"))).toBe(false);
  });

  it("returns false for ordinary Errors when online", () => {
    setOnLine(true);
    expect(shouldQueueOnError(new Error("400 Bad Request"))).toBe(false);
    expect(shouldQueueOnError(new Error("Validation failed"))).toBe(false);
  });

  it("returns false for null / undefined", () => {
    setOnLine(true);
    expect(shouldQueueOnError(null)).toBe(false);
    expect(shouldQueueOnError(undefined)).toBe(false);
  });

  it("never queues an ApiError, even when offline (server gave a real answer)", () => {
    // ApiError means the server actually responded with a non-2xx status —
    // the payload itself is the problem and silently retrying would just
    // hide a real validation/auth bug from the reporter forever.
    setOnLine(false);
    const fakeResponse = {
      status: 400,
      statusText: "Bad Request",
      url: "https://example.test/cases",
      headers: new Headers(),
    } as unknown as Response;
    const apiErr = new ApiError(
      fakeResponse,
      { error: "validation_failed" },
      { method: "POST", url: "https://example.test/cases" },
    );
    expect(shouldQueueOnError(apiErr)).toBe(false);
  });

  it("never queues a plain object that carries a numeric HTTP status", () => {
    setOnLine(false);
    expect(shouldQueueOnError({ status: 422, message: "bad payload" })).toBe(false);
    expect(shouldQueueOnError({ status: 503, message: "service down" })).toBe(false);
  });

  it("does NOT queue a benign error message that happens to contain 'failed' or 'connection'", () => {
    // The strict regex rule prevents masking server-side validation errors.
    setOnLine(true);
    expect(shouldQueueOnError(new Error("Validation failed: phone too short"))).toBe(false);
    expect(shouldQueueOnError(new Error("Connection to ID provider failed"))).toBe(false);
  });
});

describe("ResilientOfflineStorage", () => {
  /** Storage that always throws — used to force the resilient wrapper to fall over. */
  class BrokenStorage implements OfflineStorage {
    public calls = 0;
    async get<T>(_k: string): Promise<T | undefined> {
      this.calls += 1;
      throw new Error("idb is sad");
    }
    async put<T>(_k: string, _v: T): Promise<void> {
      this.calls += 1;
      throw new Error("idb is sad");
    }
    async delete(_k: string): Promise<void> {
      this.calls += 1;
      throw new Error("idb is sad");
    }
    async keys(): Promise<string[]> {
      this.calls += 1;
      throw new Error("idb is sad");
    }
    async size(): Promise<number> {
      this.calls += 1;
      throw new Error("idb is sad");
    }
  }

  it("transparently switches to the fallback after the first primary failure", async () => {
    const broken = new BrokenStorage();
    const fallback = new MemoryOfflineStorage();
    const r = new ResilientOfflineStorage(broken, fallback);

    expect(r.hasFailedOver).toBe(false);
    // First put: primary throws → fallback receives the write → no error to caller.
    await r.put("k1", { hello: "world" });
    expect(r.hasFailedOver).toBe(true);
    // Subsequent ops go straight to fallback without retrying primary.
    const callsAfterFirstFailure = broken.calls;
    await r.put("k2", { hello: "again" });
    await r.get("k1");
    expect(broken.calls).toBe(callsAfterFirstFailure);
    expect(await r.size()).toBe(2);
    expect(await r.get<{ hello: string }>("k1")).toEqual({ hello: "world" });
  });

  it("does not fail over when the primary is healthy", async () => {
    const primary = new MemoryOfflineStorage();
    const fallback = new MemoryOfflineStorage();
    const r = new ResilientOfflineStorage(primary, fallback);
    await r.put("k", { v: 1 });
    expect(r.hasFailedOver).toBe(false);
    expect(await primary.size()).toBe(1);
    expect(await fallback.size()).toBe(0);
  });

  it("a queue layered on a failing-then-recovered storage still durably persists payloads", async () => {
    // Simulate the exact production scenario: IDB throws on first write,
    // we transparently fall back, and the queued-success UI must still be
    // honest because the payload truly is durable in memory.
    const broken = new BrokenStorage();
    const fallback = new MemoryOfflineStorage();
    const storage = new ResilientOfflineStorage(broken, fallback);
    const queue = new OfflineQueue<CaseSubmissionPayload>(storage);
    const item = await queue.enqueue(makePayload(), "form");
    expect(storage.hasFailedOver).toBe(true);
    expect(await queue.size()).toBe(1);
    expect((await queue.peekAll())[0].id).toBe(item.id);
  });
});

describe("OfflineQueue.drainWith — singleton lock + per-item handler", () => {
  let queue: OfflineQueue<CaseSubmissionPayload>;
  beforeEach(() => {
    queue = new OfflineQueue<CaseSubmissionPayload>(new MemoryOfflineStorage());
  });

  it("calls the drainer for each pending item in FIFO order and acks on success", async () => {
    await queue.enqueue(makePayload({ fullName: "First" }), "form");
    await new Promise((r) => setTimeout(r, 2));
    await queue.enqueue(makePayload({ fullName: "Second" }), "form");
    const seen: string[] = [];
    await queue.drainWith(async (item) => {
      seen.push(item.payload.fullName);
    });
    expect(seen).toEqual(["First", "Second"]);
    expect(await queue.size()).toBe(0);
  });

  it("stops on the first drainer error, marks that item failed, and leaves later items alone", async () => {
    const a = await queue.enqueue(makePayload({ fullName: "First" }), "form");
    await new Promise((r) => setTimeout(r, 2));
    const b = await queue.enqueue(makePayload({ fullName: "Second" }), "form");
    let calls = 0;
    await queue.drainWith(async () => {
      calls += 1;
      throw new Error("boom");
    });
    expect(calls).toBe(1);
    expect(await queue.size()).toBe(2); // nothing acked
    const all = await queue.peekAll();
    expect(all[0].id).toBe(a.id);
    expect(all[0].attempts).toBe(1);
    expect(all[0].lastError).toContain("boom");
    expect(all[1].id).toBe(b.id);
    expect(all[1].attempts).toBe(0); // never tried
  });

  it("two concurrent callers receive the SAME in-flight promise (singleton lock)", async () => {
    await queue.enqueue(makePayload({ fullName: "First" }), "form");
    await queue.enqueue(makePayload({ fullName: "Second" }), "form");
    let totalCalls = 0;
    const drainer = async (_item: { payload: CaseSubmissionPayload }) => {
      totalCalls += 1;
      // Yield once so the second caller has time to enter drainWith.
      await new Promise((r) => setTimeout(r, 5));
    };
    const p1 = queue.drainWith(drainer);
    const p2 = queue.drainWith(drainer);
    // Same promise reference — proves the lock is held at the singleton level.
    expect(p1).toBe(p2);
    await Promise.all([p1, p2]);
    // Each item drained exactly once, NOT twice.
    expect(totalCalls).toBe(2);
    expect(await queue.size()).toBe(0);
  });

  it("releases the lock after completion so a follow-up drain can run", async () => {
    await queue.enqueue(makePayload(), "form");
    await queue.drainWith(async () => undefined);
    expect(await queue.size()).toBe(0);
    // Now enqueue again and drain again — must work.
    await queue.enqueue(makePayload({ fullName: "Second wave" }), "form");
    let seen: string | null = null;
    await queue.drainWith(async (item) => {
      seen = item.payload.fullName;
    });
    expect(seen).toBe("Second wave");
  });

  it("releases the lock after a failed drain so retry is possible", async () => {
    await queue.enqueue(makePayload(), "form");
    await queue.drainWith(async () => {
      throw new Error("offline again");
    });
    expect(await queue.size()).toBe(1);
    // Second attempt — drainer succeeds this time. Lock must have been released.
    await queue.drainWith(async () => undefined);
    expect(await queue.size()).toBe(0);
  });
});
