import { describe, it, expect } from "vitest";
import crypto from "crypto";
import { getJSON, setJSON, del, withCache, isRedisEnabled } from "../lib/cache.js";

// Wave 2 shared cache. With no REDIS_URL (the dev + CI default) every helper
// runs against the bounded in-process fallback with identical semantics to the
// Redis path. These tests pin that fallback + the single-flight guarantee.

const k = (label: string) => `test:${label}:${crypto.randomUUID()}`;

describe("cache module (in-memory fallback when REDIS_URL unset)", () => {
  it("reports Redis disabled in the test environment", () => {
    expect(isRedisEnabled()).toBe(false);
  });

  it("round-trips a JSON value and returns null on miss", async () => {
    const key = k("rt");
    expect(await getJSON(key)).toBeNull();
    await setJSON(key, { a: 1, b: ["x"] }, 60);
    expect(await getJSON(key)).toEqual({ a: 1, b: ["x"] });
  });

  it("del busts a cached key", async () => {
    const key = k("del");
    await setJSON(key, { v: 1 }, 60);
    expect(await getJSON(key)).toEqual({ v: 1 });
    await del(key);
    expect(await getJSON(key)).toBeNull();
  });

  it("withCache builds once then serves from cache on subsequent calls", async () => {
    const key = k("readthrough");
    let calls = 0;
    const build = async () => {
      calls++;
      return { n: calls };
    };
    const first = await withCache(key, 60, build);
    const second = await withCache(key, 60, build);
    expect(calls).toBe(1);
    expect(first).toEqual({ n: 1 });
    expect(second).toEqual(first);
  });

  it("withCache dedups concurrent builds (single-flight)", async () => {
    const key = k("singleflight");
    let calls = 0;
    const build = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 25));
      return { n: calls };
    };
    const [a, b, c] = await Promise.all([
      withCache(key, 60, build),
      withCache(key, 60, build),
      withCache(key, 60, build),
    ]);
    expect(calls).toBe(1);
    expect(a).toEqual(b);
    expect(b).toEqual(c);
  });

  it("expired entries are treated as a miss (ttl elapsed)", async () => {
    const key = k("ttl");
    await setJSON(key, { v: 1 }, 1);
    expect(await getJSON(key)).toEqual({ v: 1 });
    await new Promise((r) => setTimeout(r, 1100));
    expect(await getJSON(key)).toBeNull();
  });
});
