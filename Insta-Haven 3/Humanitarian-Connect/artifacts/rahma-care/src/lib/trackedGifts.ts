// Donor-side "remember my gift" — the giving mirror of MyTrackedCases. A donor
// who gives (anonymously, no account) gets a GIVE-* reference; we remember it in
// localStorage so they can return to /your-impact and watch their gift travel
// give → case → verified outcome → ledger proof without ever signing in. PII-free:
// we store only the reference + the donor-supplied amount/designation they already
// know, never anything the server wouldn't already return for that reference.

const STORAGE_KEY = "rahmacare:tracked-gifts:v1";
const MAX_TRACKED = 30;

export interface TrackedGift {
  ref: string;
  amountUsd?: number;
  designation?: string;
  savedAt: string; // ISO
}

export function getTrackedGifts(): TrackedGift[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((g): g is TrackedGift => !!g && typeof (g as TrackedGift).ref === "string")
      .slice(0, MAX_TRACKED);
  } catch {
    return [];
  }
}

export function rememberTrackedGift(gift: {
  ref: string;
  amountUsd?: number;
  designation?: string;
}): void {
  const ref = gift.ref.trim().toUpperCase();
  if (!ref) return;
  try {
    const existing = getTrackedGifts().filter((g) => g.ref !== ref);
    const next: TrackedGift[] = [
      {
        ref,
        amountUsd: gift.amountUsd,
        designation: gift.designation,
        // savedAt is set by the caller-visible clock; kept ISO for stable sort.
        savedAt: new Date().toISOString(),
      },
      ...existing,
    ].slice(0, MAX_TRACKED);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // localStorage unavailable (private mode / quota) — remembering is a
    // best-effort convenience, never required for the trace itself.
  }
}

export function forgetTrackedGift(ref: string): void {
  try {
    const next = getTrackedGifts().filter((g) => g.ref !== ref.trim().toUpperCase());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* no-op */
  }
}
