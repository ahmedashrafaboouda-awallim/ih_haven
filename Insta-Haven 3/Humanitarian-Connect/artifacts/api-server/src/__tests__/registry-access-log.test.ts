import { describe, it, expect } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import * as ed from "@noble/ed25519";
import request from "supertest";
import { db, registryAccessLogTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import app from "../app.js";

// Phase 3 — file-access transparency. In the Howeity sovereign model a citizen's
// full record is only ever opened by a fresh signature from their OWN key, so the
// registry_access_log records exactly that ("your file was opened, with your key,
// at this time") and is readable ONLY by the key-holder via a signed challenge.
// Mirrors the sovereign-auth test harness (priv = SHA-256(mnemonic), did =
// did:rahma:key:z<hex(pub)>, signature = ed25519.sign(SHA-256(payload))).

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

// Unique 9-digit national id per identity so concurrent files sharing the DB
// (the suite runs serially, but be defensive) never collide on the unique index.
function uniqueNid(): string {
  return String(900_000_000 + (randomBytes(4).readUInt32BE(0) % 100_000_000));
}
async function challenge(did: string): Promise<string> {
  const res = await request(app).post(`${BASE}/challenge`).send({ did });
  expect(res.status).toBe(200);
  return res.body.nonce as string;
}
async function register(mnemonic: string) {
  const id = await makeIdentity(mnemonic);
  const signature = await sign(id.priv, `register:${id.did}`);
  const res = await request(app).post(`${BASE}/register`).send({
    nationalId: uniqueNid(),
    fullNameAr: "اختبار",
    fullNameEn: "Access Log Test",
    dateOfBirth: "1990-01-01",
    gender: "male",
    placeOfBirth: "Gaza",
    governorate: "Gaza",
    area: "Rimal",
    did: id.did,
    publicKeyMultibase: id.publicKeyMultibase,
    encryptedBackup: "ENCRYPTED_BACKUP_CIPHERTEXT",
    signature,
  });
  expect(res.status).toBe(201);
  return id;
}

describe("Registry access log (Phase 3 file-access transparency)", () => {
  it("writes a profile_view on a signed profile read and returns the trail only to the signed owner", async () => {
    const id = await register(`access-log-owner-${randomBytes(6).toString("hex")}`);

    // A signed profile read opens the full record → must append a 'profile_view'.
    const n1 = await challenge(id.did);
    const pv = await request(app)
      .post(`${BASE}/profile`)
      .send({ did: id.did, nonce: n1, signature: await sign(id.priv, `profile:${id.did}:${n1}`) });
    expect(pv.status).toBe(200);

    // The route awaits the insert before responding, so it's already durable.
    const rows = await db.select().from(registryAccessLogTable).where(eq(registryAccessLogTable.did, id.did));
    expect(rows.some((r) => r.action === "profile_view")).toBe(true);

    // The owner signs file_access → receives their own trail (PII-free).
    const n2 = await challenge(id.did);
    const log = await request(app)
      .post(`${BASE}/access-log`)
      .send({ did: id.did, nonce: n2, signature: await sign(id.priv, `file_access:${id.did}:${n2}`) });
    expect(log.status).toBe(200);
    expect(Array.isArray(log.body.accesses)).toBe(true);
    expect((log.body.accesses as Array<{ action: string }>).some((a) => a.action === "profile_view")).toBe(true);
    // The trail carries no PII — only action + time + an opaque id.
    const serialized = JSON.stringify(log.body);
    expect(serialized).not.toContain("ENCRYPTED_BACKUP_CIPHERTEXT");
    expect(serialized).not.toContain("Access Log Test");
  });

  it("rejects a foreign key and a replayed nonce on /access-log (401)", async () => {
    const id = await register(`access-log-owner2-${randomBytes(6).toString("hex")}`);
    const attacker = await makeIdentity(`access-log-attacker-${randomBytes(6).toString("hex")}`);

    // Foreign key signs the right payload but does not control the DID → 401.
    const nA = await challenge(id.did);
    const foreign = await request(app)
      .post(`${BASE}/access-log`)
      .send({ did: id.did, nonce: nA, signature: await sign(attacker.priv, `file_access:${id.did}:${nA}`) });
    expect(foreign.status).toBe(401);

    // A consumed nonce cannot be replayed → 401.
    const nB = await challenge(id.did);
    const ok = await request(app)
      .post(`${BASE}/access-log`)
      .send({ did: id.did, nonce: nB, signature: await sign(id.priv, `file_access:${id.did}:${nB}`) });
    expect(ok.status).toBe(200);
    const replay = await request(app)
      .post(`${BASE}/access-log`)
      .send({ did: id.did, nonce: nB, signature: await sign(id.priv, `file_access:${id.did}:${nB}`) });
    expect(replay.status).toBe(401);
  });

  it("is append-only — the trail cannot be deleted or updated", async () => {
    const id = await register(`access-log-immutable-${randomBytes(6).toString("hex")}`);
    const n = await challenge(id.did);
    await request(app)
      .post(`${BASE}/profile`)
      .send({ did: id.did, nonce: n, signature: await sign(id.priv, `profile:${id.did}:${n}`) });

    // drizzle wraps the pg error ("Failed query: …"); the trigger's "append-only"
    // message is on the underlying cause. Assert the whole chain mentions it.
    const errText = (e: unknown): string => {
      const err = e as { message?: string; cause?: { message?: string } };
      return `${err?.message ?? ""} ${err?.cause?.message ?? ""} ${String(e)}`;
    };
    let delErr: unknown;
    try {
      await db.delete(registryAccessLogTable).where(eq(registryAccessLogTable.did, id.did));
    } catch (e) {
      delErr = e;
    }
    expect(delErr, "delete on an append-only table must throw").toBeDefined();
    expect(errText(delErr)).toMatch(/append-only/i);

    let updErr: unknown;
    try {
      await db.update(registryAccessLogTable).set({ action: "recover" }).where(eq(registryAccessLogTable.did, id.did));
    } catch (e) {
      updErr = e;
    }
    expect(updErr, "update on an append-only table must throw").toBeDefined();
    expect(errText(updErr)).toMatch(/append-only/i);
  });
});
