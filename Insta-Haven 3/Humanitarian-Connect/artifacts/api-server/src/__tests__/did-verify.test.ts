import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import * as ed from "@noble/ed25519";

import { verifySignatureWithPublicKey } from "../lib/did-verify.js";

// Mirror the client's crypto (rahma-care lib/howeity.ts): priv = SHA-256(mnemonic),
// publicKeyMultibase = "z" + hex(pubkey), signature = ed25519.sign(SHA-256(payload)).
function sha256Bytes(s: string): Uint8Array {
  return new Uint8Array(createHash("sha256").update(s, "utf8").digest());
}
async function clientKey(mnemonic: string) {
  const priv = sha256Bytes(mnemonic);
  const pub = await ed.getPublicKeyAsync(priv);
  return { priv, pubMultibase: "z" + Buffer.from(pub).toString("hex") };
}
async function clientSign(priv: Uint8Array, payload: string): Promise<string> {
  const sig = await ed.signAsync(sha256Bytes(payload), priv);
  return Buffer.from(sig).toString("hex");
}

describe("did-verify shared verifier", () => {
  it("verifies a genuine client-style signature (signs the SHA-256 digest)", async () => {
    const { priv, pubMultibase } = await clientKey("alpha mnemonic words here");
    const payload = "POST:/api/civil-registry/biometrics:nonce-123:abcdef";
    const sigHex = await clientSign(priv, payload);
    await expect(
      verifySignatureWithPublicKey(pubMultibase, sigHex, payload),
    ).resolves.toBe(true);
  });

  it("rejects a tampered payload", async () => {
    const { priv, pubMultibase } = await clientKey("beta mnemonic words here");
    const sigHex = await clientSign(priv, "original-payload");
    await expect(
      verifySignatureWithPublicKey(pubMultibase, sigHex, "tampered-payload"),
    ).resolves.toBe(false);
  });

  it("rejects a signature made with a different key", async () => {
    const a = await clientKey("key-a mnemonic");
    const b = await clientKey("key-b mnemonic");
    const payload = "POST:/api/civil-registry/services/request:nonce-9:zzz";
    const sigHex = await clientSign(a.priv, payload);
    await expect(
      verifySignatureWithPublicKey(b.pubMultibase, sigHex, payload),
    ).resolves.toBe(false);
  });

  it("does NOT verify a raw-payload signature (guards the old bug)", async () => {
    // The OLD broken server verified the raw payload. A signature over the raw
    // (unhashed) payload must NOT validate under the corrected (hash-first) path.
    const { priv, pubMultibase } = await clientKey("gamma mnemonic");
    const payload = "raw-vs-hashed";
    const rawSig = Buffer.from(
      await ed.signAsync(new TextEncoder().encode(payload), priv),
    ).toString("hex");
    await expect(
      verifySignatureWithPublicKey(pubMultibase, rawSig, payload),
    ).resolves.toBe(false);
  });
});
