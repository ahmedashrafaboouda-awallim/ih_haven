import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import * as ed from "@noble/ed25519";
import request from "supertest";

import app from "../app.js";

// Mirror the rahma-care client crypto: priv = SHA-256(mnemonic),
// pubMultibase = "z"+hex(pub), did = did:rahma:key:<pubMultibase>,
// signature = ed25519.sign(SHA-256(payload)).
function sha256(s: string): Uint8Array {
  return new Uint8Array(createHash("sha256").update(s, "utf8").digest());
}
async function makeIdentity(mnemonic: string) {
  const priv = sha256(mnemonic);
  const pub = await ed.getPublicKeyAsync(priv);
  const publicKeyMultibase = "z" + Buffer.from(pub).toString("hex");
  const did = `did:rahma:key:${publicKeyMultibase}`;
  return { priv, publicKeyMultibase, did };
}
async function sign(priv: Uint8Array, payload: string): Promise<string> {
  return Buffer.from(await ed.signAsync(sha256(payload), priv)).toString("hex");
}
const BASE = "/api/civil-registry";

async function registerBody(mnemonic: string, nationalId: string) {
  const id = await makeIdentity(mnemonic);
  const signature = await sign(id.priv, `register:${id.did}`);
  return {
    body: {
      nationalId,
      fullNameAr: "اختبار",
      fullNameEn: "Test Citizen",
      dateOfBirth: "1990-01-01",
      gender: "male",
      placeOfBirth: "Gaza",
      governorate: "Gaza",
      area: "Rimal",
      did: id.did,
      publicKeyMultibase: id.publicKeyMultibase,
      encryptedBackup: "ENCRYPTED_BACKUP_CIPHERTEXT",
      signature,
    },
    id,
  };
}
async function challenge(did: string): Promise<string> {
  const res = await request(app).post(`${BASE}/challenge`).send({ did });
  expect(res.status).toBe(200);
  return res.body.nonce as string;
}

describe("civil-registry sovereign auth", () => {
  it("registers with a valid self-signature, rejects replay + key mismatch + bad signature", async () => {
    const { body, id } = await registerBody("sovereign test alpha", "900100001");
    const ok = await request(app).post(`${BASE}/register`).send(body);
    expect(ok.status).toBe(201);
    expect(ok.body.did).toBe(id.did);

    // replay (same NID/DID) -> 409
    const dup = await request(app).post(`${BASE}/register`).send(body);
    expect(dup.status).toBe(409);

    // DID not derived from the submitted key -> 400 DidKeyMismatch
    const mismatch = await request(app)
      .post(`${BASE}/register`)
      .send({ ...body, nationalId: "900100002", did: "did:rahma:key:zdeadbeef" });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error).toBe("DidKeyMismatch");

    // bad signature -> 401
    const badSig = await registerBody("sovereign test beta", "900100003");
    const bad = await request(app)
      .post(`${BASE}/register`)
      .send({ ...badSig.body, signature: "00".repeat(64) });
    expect(bad.status).toBe(401);
  });

  it("GET /profile returns only the public sliver (no secrets, no gated PII)", async () => {
    const { body, id } = await registerBody("sovereign test gamma", "900100010");
    expect((await request(app).post(`${BASE}/register`).send(body)).status).toBe(201);

    const res = await request(app).get(`${BASE}/profile/${encodeURIComponent(id.did)}`);
    expect(res.status).toBe(200);
    // Public sliver INCLUDES did + key + names + governorate.
    expect(res.body.profile.did).toBe(id.did);
    expect(res.body.profile.publicKeyMultibase).toBe(id.publicKeyMultibase);
    expect(res.body.profile.fullNameAr).toBe("اختبار");
    expect(res.body.profile.fullNameEn).toBe("Test Citizen");
    expect(res.body.profile.governorate).toBe("Gaza");
    // Recovery secrets / surrogate id are NEVER exposed.
    expect(res.body.profile.encryptedBackup).toBeUndefined();
    expect(res.body.profile.mnemonicHash).toBeUndefined();
    expect(res.body.profile.id).toBeUndefined();
    // Gated PII is EXCLUDED from the anonymous GET — only POST /profile returns it.
    expect(res.body.profile.nationalId).toBeUndefined();
    expect(res.body.profile.dateOfBirth).toBeUndefined();
    expect(res.body.profile.gender).toBeUndefined();
    expect(res.body.profile.placeOfBirth).toBeUndefined();
    expect(res.body.profile.maritalStatus).toBeUndefined();
    expect(res.body.profile.parentNationalId1).toBeUndefined();
    expect(res.body.profile.parentNationalId2).toBeUndefined();
    expect(res.body.profile.bloodType).toBeUndefined();
    expect(res.body.profile.healthStatus).toBeUndefined();
    expect(res.body.profile.biometricHash).toBeUndefined();
    expect(res.body.profile.landDeedHashes).toBeUndefined();
    // The rebuildRequests array is also no longer part of the anonymous read.
    expect(res.body.rebuildRequests).toBeUndefined();
  });

  it("POST /profile returns full PII only to a valid signed challenge", async () => {
    const { body, id } = await registerBody("sovereign test zeta", "900100040");
    expect((await request(app).post(`${BASE}/register`).send(body)).status).toBe(201);

    const nonce = await challenge(id.did);
    const sig = await sign(id.priv, `profile:${id.did}:${nonce}`);
    const ok = await request(app)
      .post(`${BASE}/profile`)
      .send({ did: id.did, nonce, signature: sig });
    expect(ok.status).toBe(200);
    // Full projection: public sliver + gated PII.
    expect(ok.body.profile.did).toBe(id.did);
    expect(ok.body.profile.publicKeyMultibase).toBe(id.publicKeyMultibase);
    expect(ok.body.profile.nationalId).toBe("900100040");
    expect(ok.body.profile.dateOfBirth).toBe("1990-01-01");
    expect(ok.body.profile.gender).toBe("male");
    expect(ok.body.profile.placeOfBirth).toBe("Gaza");
    expect(ok.body.profile.healthStatus).toBe("active");
    expect(ok.body.familyNames).toBeDefined();

    // replay the consumed nonce -> 401
    const replay = await request(app)
      .post(`${BASE}/profile`)
      .send({ did: id.did, nonce, signature: sig });
    expect(replay.status).toBe(401);

    // foreign key signs the right payload but is not the DID owner -> 401
    const nonce2 = await challenge(id.did);
    const attacker = await makeIdentity("attacker profile key");
    const foreignSig = await sign(attacker.priv, `profile:${id.did}:${nonce2}`);
    const foreign = await request(app)
      .post(`${BASE}/profile`)
      .send({ did: id.did, nonce: nonce2, signature: foreignSig });
    expect(foreign.status).toBe(401);
  });

  it("biometrics: owner can update with a fresh signed nonce; replay + foreign key rejected", async () => {
    const { body, id } = await registerBody("sovereign test delta", "900100020");
    expect((await request(app).post(`${BASE}/register`).send(body)).status).toBe(201);

    const nonce = await challenge(id.did);
    const sig = await sign(id.priv, `biometrics:${id.did}:${nonce}`);
    const ok = await request(app)
      .patch(`${BASE}/biometrics`)
      .send({ did: id.did, biometricHash: "abc123", nonce, signature: sig });
    expect(ok.status).toBe(200);

    // replay the consumed nonce -> 401
    const replay = await request(app)
      .patch(`${BASE}/biometrics`)
      .send({ did: id.did, biometricHash: "xyz", nonce, signature: sig });
    expect(replay.status).toBe(401);

    // foreign key signs the right payload but is not the DID owner -> 401
    const nonce2 = await challenge(id.did);
    const attacker = await makeIdentity("attacker key");
    const foreignSig = await sign(attacker.priv, `biometrics:${id.did}:${nonce2}`);
    const foreign = await request(app)
      .patch(`${BASE}/biometrics`)
      .send({ did: id.did, biometricHash: "evil", nonce: nonce2, signature: foreignSig });
    expect(foreign.status).toBe(401);
  });

  it("recover returns encryptedBackup only to a valid signed challenge", async () => {
    const { body, id } = await registerBody("sovereign test epsilon", "900100030");
    expect((await request(app).post(`${BASE}/register`).send(body)).status).toBe(201);

    const nonce = await challenge(id.did);
    const sig = await sign(id.priv, `recover:${id.did}:${nonce}`);
    const ok = await request(app)
      .post(`${BASE}/recover`)
      .send({ did: id.did, nonce, signature: sig });
    expect(ok.status).toBe(200);
    expect(ok.body.encryptedBackup).toBe("ENCRYPTED_BACKUP_CIPHERTEXT");

    // wrong signature -> 401
    const nonce2 = await challenge(id.did);
    const bad = await request(app)
      .post(`${BASE}/recover`)
      .send({ did: id.did, nonce: nonce2, signature: "11".repeat(64) });
    expect(bad.status).toBe(401);
  });
});
