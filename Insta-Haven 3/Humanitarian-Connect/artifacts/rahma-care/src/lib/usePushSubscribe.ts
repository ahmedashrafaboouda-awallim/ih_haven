import { useCallback, useEffect, useState } from "react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

export type PushTopic =
  | "case_status"
  | "convoy_in_area"
  | "shelter_open"
  | "sitrep_critical";

export type PushPermission = "default" | "granted" | "denied" | "unsupported";

export type PushSubscribeOptions = {
  trackingCode?: string | null;
  savedGovernorate?: string | null;
  topics?: PushTopic[];
};

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) out[i] = rawData.charCodeAt(i);
  return out;
}

function arrayBufferToBase64(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return reg ?? null;
  } catch {
    return null;
  }
}

async function fetchVapidPublicKey(): Promise<string> {
  const fromEnv = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  if (fromEnv && fromEnv.length > 10) return fromEnv;
  try {
    const r = await fetch(`${API_BASE}/push/vapid-public-key`);
    if (!r.ok) return "";
    const j = (await r.json()) as { key?: string };
    return j.key ?? "";
  } catch {
    return "";
  }
}

export function usePushSubscribe() {
  const [permission, setPermission] = useState<PushPermission>(() => {
    if (!isPushSupported()) return "unsupported";
    return (Notification.permission as PushPermission) ?? "default";
  });
  const [subscribed, setSubscribed] = useState<boolean>(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!isPushSupported()) return () => {};
    void (async () => {
      try {
        const reg = await getServiceWorkerRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (!cancelled) {
          setSubscribed(!!sub);
          setEndpoint(sub?.endpoint ?? null);
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const subscribe = useCallback(
    async (opts: PushSubscribeOptions = {}): Promise<boolean> => {
      setError(null);
      if (!isPushSupported()) {
        setPermission("unsupported");
        setError("unsupported");
        return false;
      }
      setLoading(true);
      try {
        let perm = Notification.permission as PushPermission;
        if (perm === "default") {
          perm = (await Notification.requestPermission()) as PushPermission;
        }
        setPermission(perm);
        if (perm !== "granted") {
          setError("denied");
          return false;
        }
        const reg = await getServiceWorkerRegistration();
        if (!reg) {
          setError("no_sw");
          return false;
        }
        const vapidKey = await fetchVapidPublicKey();
        if (!vapidKey) {
          setError("no_vapid_key");
          return false;
        }

        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidKey),
          });
        }

        const p256dhBuf = sub.getKey ? sub.getKey("p256dh") : null;
        const authBuf = sub.getKey ? sub.getKey("auth") : null;

        const body = {
          subscription: {
            endpoint: sub.endpoint,
            keys: {
              p256dh: arrayBufferToBase64(p256dhBuf),
              auth: arrayBufferToBase64(authBuf),
            },
          },
          trackingCode: opts.trackingCode ?? null,
          savedGovernorate: opts.savedGovernorate ?? null,
          topics: opts.topics ?? [],
        };

        const res = await fetch(`${API_BASE}/push/subscribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          setError("server");
          return false;
        }
        setSubscribed(true);
        setEndpoint(sub.endpoint);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "unknown";
        setError(msg);
        return false;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const unsubscribe = useCallback(async (): Promise<boolean> => {
    setError(null);
    if (!isPushSupported()) return false;
    setLoading(true);
    try {
      const reg = await getServiceWorkerRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const ep = sub?.endpoint ?? endpoint;
      if (sub) {
        try {
          await sub.unsubscribe();
        } catch {
          /* ignore */
        }
      }
      if (ep) {
        try {
          await fetch(`${API_BASE}/push/subscribe`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: ep }),
          });
        } catch {
          /* ignore */
        }
      }
      setSubscribed(false);
      setEndpoint(null);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "unknown";
      setError(msg);
      return false;
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  return {
    permission,
    subscribed,
    endpoint,
    loading,
    error,
    supported: isPushSupported(),
    subscribe,
    unsubscribe,
  };
}
