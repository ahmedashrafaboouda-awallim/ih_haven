import * as ed from "@noble/ed25519";
import { sha512 } from "@noble/hashes/sha512";

// @noble/ed25519's *synchronous* sign/verify require a sync sha512 wired onto
// `ed.etc`. We set it for completeness, but note: this codebase only ever calls
// the ASYNC APIs (signAsync/verifyAsync), which resolve sha512 via the runtime's
// WebCrypto and therefore work even when `ed.etc` is frozen (newer @noble
// versions freeze it once configured). A failure to set sha512Sync is thus
// benign — it would only affect the unused sync path — so it is intentionally
// not surfaced as an error (the previous code swallowed it silently; this keeps
// that behaviour but documents *why* it is safe).
let configured = false;

export function ensureEd25519Sync(): void {
  if (configured) return;
  configured = true;

  const etc = (ed as unknown as { etc?: { sha512Sync?: unknown } }).etc;
  if (etc && typeof etc.sha512Sync !== "function") {
    try {
      (etc as { sha512Sync: (...m: unknown[]) => Uint8Array }).sha512Sync = (
        ...m: unknown[]
      ) => sha512(Buffer.concat(m.map((x) => Buffer.from(x as Uint8Array))));
    } catch {
      // ed.etc is frozen — fine; only the (unused) sync API would be affected.
    }
  }
}

// Configure eagerly on import so existing import-for-side-effect call sites keep working.
ensureEd25519Sync();
