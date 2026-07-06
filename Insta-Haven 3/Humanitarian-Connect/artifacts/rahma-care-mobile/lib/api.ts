import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const DOMAIN = process.env.EXPO_PUBLIC_DOMAIN;

export const apiBase = DOMAIN ? `https://${DOMAIN}/api` : "/api";

const TOKEN_KEY = "rahmacare.auth.token";

let cachedToken: string | null = null;
let tokenLoaded = false;

const tokenSubscribers = new Set<(token: string | null) => void>();

// On native (iOS/Android) the session bearer is held in the OS Keychain/Keystore
// via expo-secure-store, so it is encrypted at rest and not captured in device
// backups — important for at-risk staff whose devices may be seized. SecureStore
// is unavailable on web, where we fall back to AsyncStorage (browser storage).
const useSecureStore = Platform.OS !== "web";

const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  // Bound to this device and only readable while the device is unlocked; never
  // synced to iCloud/backup.
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

async function readStoredToken(): Promise<string | null> {
  if (useSecureStore) {
    let secure: string | null = null;
    try {
      secure = await SecureStore.getItemAsync(TOKEN_KEY, SECURE_STORE_OPTIONS);
    } catch {
      secure = null;
    }
    if (secure) return secure;
    // Migrate a legacy token left in unencrypted AsyncStorage into SecureStore,
    // then remove the plaintext copy so it no longer lingers at rest.
    let legacy: string | null = null;
    try {
      legacy = await AsyncStorage.getItem(TOKEN_KEY);
    } catch {
      legacy = null;
    }
    if (legacy) {
      try {
        await SecureStore.setItemAsync(TOKEN_KEY, legacy, SECURE_STORE_OPTIONS);
        await AsyncStorage.removeItem(TOKEN_KEY);
      } catch {
        // If migration write fails, keep the legacy token usable for this session.
      }
    }
    return legacy;
  }
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

async function writeStoredToken(token: string): Promise<void> {
  if (useSecureStore) {
    await SecureStore.setItemAsync(TOKEN_KEY, token, SECURE_STORE_OPTIONS);
    return;
  }
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

async function clearStoredToken(): Promise<void> {
  // Clear both backends: SecureStore (native) and the legacy AsyncStorage key,
  // so a previously-migrated or web-stored token can never be left behind.
  if (useSecureStore) {
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY, SECURE_STORE_OPTIONS);
    } catch {
      /* non-fatal */
    }
  }
  try {
    await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    /* non-fatal */
  }
}

export async function loadToken(): Promise<string | null> {
  if (tokenLoaded) return cachedToken;
  try {
    cachedToken = await readStoredToken();
  } catch {
    cachedToken = null;
  }
  tokenLoaded = true;
  return cachedToken;
}

export function getToken(): string | null {
  return cachedToken;
}

export async function setToken(token: string | null): Promise<void> {
  cachedToken = token;
  tokenLoaded = true;
  try {
    if (token) {
      await writeStoredToken(token);
    } else {
      await clearStoredToken();
    }
  } catch {
    // Storage failures are non-fatal — the in-memory token still works for the session.
  }
  for (const fn of tokenSubscribers) fn(token);
}

export function subscribeToken(fn: (token: string | null) => void): () => void {
  tokenSubscribers.add(fn);
  return () => {
    tokenSubscribers.delete(fn);
  };
}

export type ApiError = Error & { status?: number; body?: unknown };

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (!tokenLoaded) await loadToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (init.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (cachedToken) {
    headers["Authorization"] = `Bearer ${cachedToken}`;
  }
  const res = await fetch(`${apiBase}${path}`, { ...init, headers });
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) {
    const err: ApiError = Object.assign(
      new Error(
        (body && typeof body === "object" && "message" in body
          ? String((body as { message: unknown }).message)
          : null) || `HTTP ${res.status}`,
      ),
      { status: res.status, body },
    );
    throw err;
  }
  return body as T;
}

// ─── Public ledger (existing) ────────────────────────────────────────────────

export type LedgerEvent = {
  id: string;
  seq: number;
  ts: string;
  actor: string | null;
  action: string;
  subject: string | null;
  prevHash: string;
  hash: string;
  signature: string;
  payload?: unknown;
};

export type LedgerListResponse = {
  events: LedgerEvent[];
  nextCursor?: string | null;
};

export type LedgerVerifyResponse = {
  id: string;
  signatureValid: boolean;
  hashChainValid: boolean;
  merkleProofValid: boolean | null;
  anchoredAt?: string | null;
  merkleRoot?: string | null;
};

export async function listLedgerEvents(limit = 25): Promise<LedgerListResponse> {
  return apiFetch<LedgerListResponse>(`/ledger?limit=${limit}`);
}

export async function verifyLedgerEvent(id: string): Promise<LedgerVerifyResponse> {
  return apiFetch<LedgerVerifyResponse>(`/ledger/${encodeURIComponent(id)}/verify`);
}

// ─── Auth ────────────────────────────────────────────────────────────────────

export type AuthUser = {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  organizationId: string | null;
  isActive: boolean;
};

export async function login(email: string, password: string): Promise<AuthUser> {
  const data = await apiFetch<{ token: string; user: AuthUser }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  await setToken(data.token);
  return data.user;
}

export async function logout(): Promise<void> {
  try {
    await apiFetch("/auth/logout", { method: "POST" });
  } catch {
    /* even if server logout fails, drop the local token */
  }
  await setToken(null);
}

export async function fetchMe(): Promise<AuthUser | null> {
  if (!cachedToken) return null;
  try {
    const data = await apiFetch<{ user: AuthUser }>("/auth/me");
    return data.user;
  } catch (err) {
    if ((err as ApiError).status === 401) {
      await setToken(null);
      return null;
    }
    throw err;
  }
}

// ─── Cases ───────────────────────────────────────────────────────────────────

export type CaseRow = {
  id: string;
  trackingCode: string;
  fullName?: string | null;
  governorate?: string | null;
  area?: string | null;
  urgencyLevel: string;
  priorityLevel: string;
  status: string;
  needTypes?: string[];
  createdAt: string;
  updatedAt?: string;
};

export async function listCases(opts?: {
  limit?: number;
  status?: string;
  mineOnly?: boolean;
}): Promise<{ cases: CaseRow[]; total?: number }> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set("limit", String(opts.limit));
  if (opts?.status) params.set("status", opts.status);
  if (opts?.mineOnly) params.set("assignedToMe", "true");
  const q = params.toString();
  return apiFetch<{ cases: CaseRow[]; total?: number }>(`/cases${q ? `?${q}` : ""}`);
}

export async function getCase(id: string): Promise<{ case: CaseRow & Record<string, unknown> }> {
  return apiFetch(`/cases/${encodeURIComponent(id)}`);
}

export async function updateCase(
  id: string,
  patch: Partial<{ status: string; priorityLevel: string; assignedTo: string | null }>,
): Promise<{ case: CaseRow }> {
  return apiFetch(`/cases/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function addCaseNote(id: string, content: string): Promise<unknown> {
  return apiFetch(`/cases/${encodeURIComponent(id)}/notes`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
}

export async function trackCase(trackingCode: string): Promise<{ case: CaseRow }> {
  return apiFetch(`/cases/track/${encodeURIComponent(trackingCode)}`);
}

// ─── Organizations (member-side admin) ───────────────────────────────────────

export type MyOrg = {
  id: string;
  slug: string;
  nameAr?: string | null;
  nameEn?: string | null;
  role: string;
  isActive: boolean;
};

export async function listMyOrgs(): Promise<{ organizations: MyOrg[] }> {
  return apiFetch<{ organizations: MyOrg[] }>("/orgs/mine");
}

export type IntakeSubmission = {
  id: string;
  submittedAt: string;
  caseId: string;
  priorityLevel: string;
  urgencyLevel: string;
  governorate: string;
  status: string;
};

export async function listOrgIntake(slug: string): Promise<{ submissions: IntakeSubmission[] }> {
  return apiFetch<{ submissions: IntakeSubmission[] }>(
    `/orgs/${encodeURIComponent(slug)}/intake/recent`,
  );
}

export function orgCsvUrl(slug: string): string {
  return `${apiBase}/orgs/${encodeURIComponent(slug)}/export.csv`;
}

// ─── Public intake (no auth) ─────────────────────────────────────────────────

export type IntakePayload = {
  fullName: string;
  phone: string;
  governorate: string;
  area: string;
  familySize?: number;
  childrenCount?: number;
  urgencyLevel?: "critical" | "high" | "medium" | "low";
  needTypes: string[];
  description: string;
  consentGiven: true;
};

export async function submitOrgIntake(
  slug: string,
  payload: IntakePayload,
): Promise<{ ok: true; trackingCode: string; organizationName: { ar: string; en: string } }> {
  return apiFetch(`/orgs/${encodeURIComponent(slug)}/intake`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
