import { describe, it, expect, beforeEach } from "vitest";
import {
  HOWEITY_KEYS,
  generateMnemonic,
  getEd25519PublicKey,
  getSessionMnemonic,
  persistSovereignSession,
  signWithMnemonic,
  validateMnemonicWords,
  verifySignature,
  wipeSovereignIdentity,
} from "@/lib/howeity";

// ---------------------------------------------------------------------------
// R2-26 — howeity client crypto + sovereign-session storage policy.
//
// The 12-word mnemonic IS the Ed25519 signing key and the decrypted profile is
// full civil PII for a vulnerable Gaza citizen. These tests pin the two
// security-critical invariants that protect a borrowed / shared device:
//   (1) sign/verify is sound (and a tampered message is rejected);
//   (2) sensitive material lives ONLY in sessionStorage, never localStorage;
//   (3) sign-out wipes EVERY howeity_* key from BOTH stores;
//   (4) mnemonic validation accepts a real 12-word phrase and rejects junk.
//
// The jsdom env provides window.crypto.subtle (PBKDF2/SHA-512/SHA-256) and both
// Web Storage areas; see vitest.config.ts (environment: "jsdom").
// ---------------------------------------------------------------------------

// A 12-word phrase whose every word is in howeity's BIP39_WORDS list.
const VALID_MNEMONIC =
  "abandon ability able about above absent absorb abstract absurd abuse access accident";

// Helper: list every howeity_* key currently present in a Storage area.
function howeityKeysIn(store: Storage): string[] {
  const found: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && k.startsWith("howeity_")) found.push(k);
  }
  return found.sort();
}

beforeEach(() => {
  // Each test starts from a clean slate in both Web Storage areas so that
  // residue from a prior test can never mask a missing-write / missing-wipe bug.
  localStorage.clear();
  sessionStorage.clear();
});

describe("signWithMnemonic / verifySignature round-trip", () => {
  it("a signature from the mnemonic verifies against its derived public key", async () => {
    const message = "services:did:rahma:key:zabc:nonce-123";
    const pubKeyHex = await getEd25519PublicKey(VALID_MNEMONIC);
    const publicKeyMultibase = "z" + pubKeyHex;

    const signature = await signWithMnemonic(VALID_MNEMONIC, message);
    expect(signature).toMatch(/^[0-9a-f]+$/); // hex-encoded

    const ok = await verifySignature(publicKeyMultibase, message, signature);
    expect(ok).toBe(true);
  }, 20000);

  it("a tampered message fails verification (signature is over the exact bytes)", async () => {
    const message = "transfer:100:to-bob";
    const pubKeyHex = await getEd25519PublicKey(VALID_MNEMONIC);
    const publicKeyMultibase = "z" + pubKeyHex;

    const signature = await signWithMnemonic(VALID_MNEMONIC, message);

    // Same signature, mutated payload -> MUST NOT verify (no malleability).
    expect(await verifySignature(publicKeyMultibase, "transfer:1000:to-bob", signature)).toBe(false);
    expect(await verifySignature(publicKeyMultibase, message + " ", signature)).toBe(false);
    expect(await verifySignature(publicKeyMultibase, message.toUpperCase(), signature)).toBe(false);
  }, 20000);

  it("a signature from a different mnemonic does not verify against this key", async () => {
    const message = "recover:did:nonce";
    const pubKeyHex = await getEd25519PublicKey(VALID_MNEMONIC);
    const publicKeyMultibase = "z" + pubKeyHex;

    const otherMnemonic =
      "zoo zone zero zebra youth young you yellow year yard wrong write";
    const foreignSig = await signWithMnemonic(otherMnemonic, message);

    expect(await verifySignature(publicKeyMultibase, message, foreignSig)).toBe(false);
  }, 20000);
});

describe("persistSovereignSession — storage sensitivity policy", () => {
  const args = {
    mnemonic: VALID_MNEMONIC,
    profile: { name: "أحمد", nationalId: "900000002", phone: "+970 59 000 0000" },
    did: "did:rahma:key:zabc123",
    publicKeyMultibase: "zabc123",
  };

  it("writes the mnemonic + profile to sessionStorage", () => {
    persistSovereignSession(args);
    expect(sessionStorage.getItem(HOWEITY_KEYS.mnemonic)).toBe(VALID_MNEMONIC);
    expect(sessionStorage.getItem(HOWEITY_KEYS.profile)).toBe(JSON.stringify(args.profile));
    // getSessionMnemonic reads from the sensitive, session-scoped store.
    expect(getSessionMnemonic()).toBe(VALID_MNEMONIC);
  });

  it("writes only did + publicKey to localStorage", () => {
    persistSovereignSession(args);
    expect(localStorage.getItem(HOWEITY_KEYS.did)).toBe(args.did);
    expect(localStorage.getItem(HOWEITY_KEYS.publicKey)).toBe(args.publicKeyMultibase);
    // Exactly the two non-sensitive locators — nothing else.
    expect(howeityKeysIn(localStorage)).toEqual([HOWEITY_KEYS.did, HOWEITY_KEYS.publicKey].sort());
  });

  it("never writes sensitive material (mnemonic / profile) to localStorage", () => {
    persistSovereignSession(args);

    // The sensitive keys must be absent from localStorage entirely.
    expect(localStorage.getItem(HOWEITY_KEYS.mnemonic)).toBeNull();
    expect(localStorage.getItem(HOWEITY_KEYS.profile)).toBeNull();

    // Defense in depth: no localStorage VALUE should contain the secret phrase
    // or any PII field, even under a differently-named key. A same-origin read
    // on a shared device must not be able to recover the master key.
    for (let i = 0; i < localStorage.length; i++) {
      const value = localStorage.getItem(localStorage.key(i)!) ?? "";
      expect(value).not.toContain(VALID_MNEMONIC);
      expect(value).not.toContain(args.profile.nationalId);
      expect(value).not.toContain(args.profile.name);
    }
  });

  it("conversely, the non-sensitive locators are NOT placed in sessionStorage", () => {
    persistSovereignSession(args);
    // Only the two sensitive keys belong in sessionStorage.
    expect(howeityKeysIn(sessionStorage)).toEqual(
      [HOWEITY_KEYS.mnemonic, HOWEITY_KEYS.profile].sort(),
    );
  });
});

describe("wipeSovereignIdentity — shared-device sign-out", () => {
  it("clears ALL howeity_* keys from BOTH stores", () => {
    persistSovereignSession({
      mnemonic: VALID_MNEMONIC,
      profile: { name: "Test", nationalId: "900000099" },
      did: "did:rahma:key:zdef",
      publicKeyMultibase: "zdef",
    });
    // Sanity: both stores hold howeity material before the wipe.
    expect(howeityKeysIn(sessionStorage).length).toBeGreaterThan(0);
    expect(howeityKeysIn(localStorage).length).toBeGreaterThan(0);

    wipeSovereignIdentity();

    // Every howeity_* key in HOWEITY_KEYS is gone from both areas.
    for (const key of Object.values(HOWEITY_KEYS)) {
      expect(sessionStorage.getItem(key)).toBeNull();
      expect(localStorage.getItem(key)).toBeNull();
    }
    expect(howeityKeysIn(sessionStorage)).toEqual([]);
    expect(howeityKeysIn(localStorage)).toEqual([]);
    expect(getSessionMnemonic()).toBe("");
  });

  it("leaves unrelated keys (e.g. rahma_token) untouched", () => {
    // The wipe is scoped to sovereign-identity material only — it must not log
    // the staff user out of the rest of the app.
    localStorage.setItem("rahma_token", "jwt-abc");
    sessionStorage.setItem("some_other_pref", "x");
    persistSovereignSession({
      mnemonic: VALID_MNEMONIC,
      profile: {},
      did: "did:rahma:key:zghi",
      publicKeyMultibase: "zghi",
    });

    wipeSovereignIdentity();

    expect(localStorage.getItem("rahma_token")).toBe("jwt-abc");
    expect(sessionStorage.getItem("some_other_pref")).toBe("x");
  });
});

describe("validateMnemonicWords", () => {
  it("accepts a valid 12-word phrase from the wordlist", () => {
    expect(validateMnemonicWords(VALID_MNEMONIC)).toEqual({ ok: true });
  });

  it("accepts an app-generated phrase (and tolerates surrounding whitespace + case)", () => {
    const generated = generateMnemonic();
    expect(validateMnemonicWords(generated).ok).toBe(true);
    // Normalization: leading/trailing whitespace + uppercase still validate.
    expect(validateMnemonicWords(`  ${generated.toUpperCase()}  `).ok).toBe(true);
    // Collapses arbitrary internal whitespace runs to a single separator.
    expect(validateMnemonicWords(generated.split(" ").join("   ")).ok).toBe(true);
  });

  it("rejects the wrong number of words", () => {
    // 11 words.
    expect(validateMnemonicWords("abandon ability able about above absent absorb abstract absurd abuse access")).toEqual({
      ok: false,
      reason: "must_be_12_words",
    });
    // 13 words.
    expect(validateMnemonicWords(VALID_MNEMONIC + " achieve")).toEqual({
      ok: false,
      reason: "must_be_12_words",
    });
    // Empty / whitespace-only input is 0 words.
    expect(validateMnemonicWords("")).toEqual({ ok: false, reason: "must_be_12_words" });
    expect(validateMnemonicWords("   ")).toEqual({ ok: false, reason: "must_be_12_words" });
  });

  it("rejects a 12-word phrase containing a non-wordlist word", () => {
    // Replace the last valid word with one that is not in BIP39_WORDS.
    const withBadWord =
      "abandon ability able about above absent absorb abstract absurd abuse access notarealbip39word";
    expect(validateMnemonicWords(withBadWord)).toEqual({ ok: false, reason: "unknown_word" });
  });

  it("treats null / undefined input as an invalid (zero-word) phrase without throwing", () => {
    // The validator coalesces nullish input, so callers can pass an unfilled
    // field directly.
    expect(validateMnemonicWords(undefined as unknown as string)).toEqual({
      ok: false,
      reason: "must_be_12_words",
    });
    expect(validateMnemonicWords(null as unknown as string)).toEqual({
      ok: false,
      reason: "must_be_12_words",
    });
  });
});
