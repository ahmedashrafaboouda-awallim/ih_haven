// Offline-first case-submission queue.
// Persists payloads in IndexedDB (with memory fallback) and drains on the
// browser `online` event. Storage abstraction keeps the queue testable in
// jsdom without `fake-indexeddb`. Resilient wrapper guards against runtime
// IDB failures. Drain lock is held on the singleton, not the React hook.

import type { CreateCaseBody } from "@workspace/api-client-react";
import { ApiError } from "@workspace/api-client-react";

export interface OfflineStorage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
  size(): Promise<number>;
}

export class MemoryOfflineStorage implements OfflineStorage {
  private map = new Map<string, unknown>();
  async get<T>(key: string): Promise<T | undefined> {
    return this.map.get(key) as T | undefined;
  }
  async put<T>(key: string, value: T): Promise<void> {
    this.map.set(key, value);
  }
  async delete(key: string): Promise<void> {
    this.map.delete(key);
  }
  async keys(): Promise<string[]> {
    return Array.from(this.map.keys());
  }
  async size(): Promise<number> {
    return this.map.size;
  }
}

export class IndexedDbOfflineStorage implements OfflineStorage {
  private dbName: string;
  private storeName: string;
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(dbName = "rahmacare-offline", storeName = "queue") {
    this.dbName = dbName;
    this.storeName = storeName;
  }

  private getDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("indexedDB open failed"));
      req.onblocked = () =>
        reject(new Error("indexedDB open blocked by another connection"));
    });
    return this.dbPromise;
  }

  private run<T>(
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest<T> | null,
  ): Promise<T | undefined> {
    return this.getDb().then(
      (db) =>
        new Promise<T | undefined>((resolve, reject) => {
          const tx = db.transaction(this.storeName, mode);
          const store = tx.objectStore(this.storeName);
          const req = fn(store);
          if (req === null) {
            tx.oncomplete = () => resolve(undefined);
            tx.onerror = () => reject(tx.error);
            return;
          }
          req.onsuccess = () => resolve(req.result as T);
          req.onerror = () => reject(req.error);
        }),
    );
  }

  async get<T>(key: string): Promise<T | undefined> {
    return this.run<T>("readonly", (s) => s.get(key) as IDBRequest<T>);
  }
  async put<T>(key: string, value: T): Promise<void> {
    await this.run<IDBValidKey>("readwrite", (s) => s.put(value, key) as IDBRequest<IDBValidKey>);
  }
  async delete(key: string): Promise<void> {
    await this.run<undefined>("readwrite", (s) => s.delete(key) as IDBRequest<undefined>);
  }
  async keys(): Promise<string[]> {
    const result = await this.run<IDBValidKey[]>("readonly", (s) =>
      s.getAllKeys() as IDBRequest<IDBValidKey[]>,
    );
    return (result ?? []).map((k) => String(k));
  }
  async size(): Promise<number> {
    const result = await this.run<number>("readonly", (s) =>
      s.count() as IDBRequest<number>,
    );
    return result ?? 0;
  }
}

// On the first error from the primary storage, switch all subsequent
// operations to the fallback. Used to guard IndexedDB against runtime
// failures (open() reject, quota, internal errors).
export class ResilientOfflineStorage implements OfflineStorage {
  private primary: OfflineStorage;
  private fallback: OfflineStorage;
  private failed = false;

  constructor(primary: OfflineStorage, fallback: OfflineStorage) {
    this.primary = primary;
    this.fallback = fallback;
  }

  /** True once the primary has thrown and the wrapper switched to fallback. */
  get hasFailedOver(): boolean {
    return this.failed;
  }

  private async tryWith<R>(op: (s: OfflineStorage) => Promise<R>): Promise<R> {
    if (this.failed) return op(this.fallback);
    try {
      return await op(this.primary);
    } catch (err) {
      this.failed = true;
      if (typeof console !== "undefined") {
        console.warn(
          "[rahmacare offline] primary storage failed, falling back to memory:",
          err,
        );
      }
      return op(this.fallback);
    }
  }

  get<T>(key: string): Promise<T | undefined> {
    return this.tryWith((s) => s.get<T>(key));
  }
  put<T>(key: string, value: T): Promise<void> {
    return this.tryWith((s) => s.put(key, value));
  }
  delete(key: string): Promise<void> {
    return this.tryWith((s) => s.delete(key));
  }
  keys(): Promise<string[]> {
    return this.tryWith((s) => s.keys());
  }
  size(): Promise<number> {
    return this.tryWith((s) => s.size());
  }
}

// ─── Queue ────────────────────────────────────────────────────────────────

export interface QueuedItem<T> {
  id: string;
  payload: T;
  kind: string;
  attempts: number;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
}

type Listener = () => void;

/** Per-item drain handler. Resolve = ack and continue. Throw = mark failed and STOP. */
export type Drainer<T> = (item: QueuedItem<T>) => Promise<void>;

export class OfflineQueue<T> {
  private storage: OfflineStorage;
  private listeners = new Set<Listener>();
  /** In-flight drain promise, shared across callers to enforce a singleton lock. */
  private drainPromise: Promise<void> | null = null;

  constructor(storage: OfflineStorage) {
    this.storage = storage;
  }

  private emit(): void {
    for (const l of this.listeners) {
      try {
        l();
      } catch {
        // Isolate listener errors from queue operations.
      }
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Time-prefixed ID; lexicographic order matches insertion order. */
  static makeId(): string {
    const t = Date.now().toString(36).padStart(9, "0");
    const r = Math.random().toString(36).slice(2, 10);
    return `q_${t}_${r}`;
  }

  async enqueue(payload: T, kind: string): Promise<QueuedItem<T>> {
    const now = Date.now();
    const item: QueuedItem<T> = {
      id: OfflineQueue.makeId(),
      payload,
      kind,
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    };
    await this.storage.put(item.id, item);
    this.emit();
    return item;
  }

  async peekAll(): Promise<QueuedItem<T>[]> {
    const keys = await this.storage.keys();
    const items = await Promise.all(keys.map((k) => this.storage.get<QueuedItem<T>>(k)));
    return items
      .filter((x): x is QueuedItem<T> => !!x)
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  async ack(id: string): Promise<void> {
    await this.storage.delete(id);
    this.emit();
  }

  async markFailed(id: string, error: string): Promise<QueuedItem<T> | undefined> {
    const item = await this.storage.get<QueuedItem<T>>(id);
    if (!item) return undefined;
    const updated: QueuedItem<T> = {
      ...item,
      attempts: item.attempts + 1,
      lastError: error.slice(0, 500), // cap to bound IDB row size
      updatedAt: Date.now(),
    };
    await this.storage.put(id, updated);
    this.emit();
    return updated;
  }

  async size(): Promise<number> {
    return this.storage.size();
  }

  /**
   * Walk the queue FIFO. Resolve → ack, continue. Throw → markFailed, stop.
   * Holds a singleton in-flight promise so concurrent callers share one
   * drain (prevents double-submission on event flapping or double-mount).
   */
  drainWith(drainer: Drainer<T>): Promise<void> {
    if (this.drainPromise) return this.drainPromise;
    this.drainPromise = (async () => {
      try {
        const pending = await this.peekAll();
        for (const item of pending) {
          try {
            await drainer(item);
            await this.ack(item.id);
          } catch (err) {
            await this.markFailed(
              item.id,
              String((err as Error)?.message ?? err),
            );
            break;
          }
        }
      } finally {
        this.drainPromise = null;
      }
    })();
    return this.drainPromise;
  }

  /** Drops every queued item. Test-only; real code uses ack(). */
  async clear(): Promise<void> {
    const keys = await this.storage.keys();
    for (const k of keys) {
      await this.storage.delete(k);
    }
    this.emit();
  }
}

// ─── Case-submission singleton ────────────────────────────────────────────

// Re-export the generated body so OpenAPI schema drift is a compile error.
export type CaseSubmissionPayload = CreateCaseBody;

function pickStorage(): OfflineStorage {
  if (typeof indexedDB === "undefined") return new MemoryOfflineStorage();
  try {
    return new ResilientOfflineStorage(
      new IndexedDbOfflineStorage(),
      new MemoryOfflineStorage(),
    );
  } catch {
    if (typeof console !== "undefined") {
      console.warn(
        "[offline-queue] IndexedDB constructor threw; using in-memory queue.",
      );
    }
    return new MemoryOfflineStorage();
  }
}

export const caseSubmissionQueue = new OfflineQueue<CaseSubmissionPayload>(pickStorage());

/**
 * True if the submit error looks like a transient network failure that
 * should be queued, false if it's a server-side rejection that should
 * surface to the user.
 *
 * Order: ApiError or numeric `status` → false (server answered).
 * `navigator.onLine === false` → true. TypeError or strict
 * fetch-network-error message → true. Otherwise → false.
 */
export function shouldQueueOnError(err: unknown): boolean {
  if (err instanceof ApiError) return false;
  if (typeof err === "object" && err !== null && "status" in err) {
    const s = (err as { status?: unknown }).status;
    if (typeof s === "number" && s > 0) return false;
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const e = err as { name?: string; message?: string } | null | undefined;
  if (!e) return false;
  if (e.name === "TypeError") return true;
  const msg = String(e.message ?? "").toLowerCase();
  // Strict allow-list; avoids matching benign server errors that contain
  // generic words like "failed" or "connection".
  return /failed to fetch|fetch failed|network ?(?:request )?failed|networkerror|err_internet|load failed/i.test(
    msg,
  );
}
