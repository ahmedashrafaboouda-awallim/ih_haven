import { afterAll, describe, it, expect } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import * as ed from "@noble/ed25519";
import request from "supertest";
import {
  db,
  usersTable,
  casesTable,
  caseEventsTable,
} from "@workspace/db";
import { and, eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Impact-Loop Phase 3b — OPTIONAL sovereign anchoring of an aid request + the
// recorded/enforceable/withdrawable referral-consent gate.
//
// Identity harness mirrors registry-access-log.test.ts EXACTLY (the v1 key
// model the sovereign-auth tests use): priv = SHA-256(mnemonic), public key =
// ed25519.getPublicKey(priv), publicKeyMultibase = "z"+hex(pub), did =
// did:rahma:key:<multibase>, signature = ed25519.sign(SHA-256(payload), priv).
// We REGISTER the identity first because POST /api/civil-registry/challenge 404s
// for an unregistered DID (it issues a nonce only for a known DID), and the
// server verifies signatures against the STORED public key.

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

const CR = "/api/civil-registry";

function uniqueNid(): string {
  return String(900_000_000 + (randomBytes(4).readUInt32BE(0) % 100_000_000));
}
async function challenge(did: string): Promise<string> {
  const res = await request(app).post(`${CR}/challenge`).send({ did });
  expect(res.status).toBe(200);
  return res.body.nonce as string;
}
async function register(mnemonic: string) {
  const id = await makeIdentity(mnemonic);
  const signature = await sign(id.priv, `register:${id.did}`);
  const res = await request(app).post(`${CR}/register`).send({
    nationalId: uniqueNid(),
    fullNameAr: "اختبار",
    fullNameEn: "Anchored Cases Test",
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

// Minimal valid public-submit body (mirrors RequestAid's required fields).
function baseBody() {
  return {
    fullName: "Beneficiary Name",
    phone: "+970590000000",
    governorate: "Gaza",
    area: "Rimal",
    familySize: 4,
    urgencyLevel: "high",
    needTypes: ["food"],
    description: "We need food and water for the family.",
    contactMethod: "phone",
    consentGiven: true,
  };
}

// Authenticated staff user for the gated forwarding endpoint.
const TEST_TAG = `did-anchored-${randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
async function createStaffAndLogin(): Promise<string> {
  const id = randomUUID();
  const email = `${TEST_TAG}-officer-${randomBytes(3).toString("hex")}@test.local`;
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: "Test Officer",
    role: "field_officer",
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: "approved",
    partnerType: null,
  });
  createdUserIds.push(id);
  const res = await request(app).post("/api/auth/login").send({ email, password });
  expect(res.status).toBe(200);
  return res.body.token as string;
}

const createdTrackingCodes: string[] = [];

afterAll(async () => {
  if (createdTrackingCodes.length) {
    await db.delete(caseEventsTable).where(inArray(caseEventsTable.trackingCode, createdTrackingCodes));
    await db.delete(casesTable).where(inArray(casesTable.caseId, createdTrackingCodes));
  }
  if (createdUserIds.length) {
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
  // Sweep any stray rows from this run (defensive).
  await db.delete(usersTable).where(like(usersTable.email, `${TEST_TAG}-%`));
});

describe("DID-anchored cases + referral-consent gate (Impact-Loop Phase 3b)", () => {
  it("stores submitterDid + referralConsent on a signed anchored submit", async () => {
    const id = await register(`anchor-store-${randomBytes(6).toString("hex")}`);
    const nonce = await challenge(id.did);
    const signature = await sign(id.priv, `case_submit:${id.did}:${nonce}`);

    const res = await request(app).post("/api/cases").send({
      ...baseBody(),
      submitterDid: id.did,
      submitterNonce: nonce,
      submitterSignature: signature,
      referralConsent: true,
    });
    expect(res.status).toBe(201);
    const trackingCode = res.body.caseId as string;
    expect(trackingCode).toBeTruthy();
    createdTrackingCodes.push(trackingCode);

    const [row] = await db.select().from(casesTable).where(eq(casesTable.caseId, trackingCode)).limit(1);
    expect(row?.submitterDid).toBe(id.did);
    expect(row?.referralConsent).toBe(true);
    // The 201 response never leaks the DID PII back over the wire.
    expect(JSON.stringify(res.body)).not.toContain(id.did);
  });

  it("non-anchored submit is unchanged (no submitterDid, consent false)", async () => {
    const res = await request(app).post("/api/cases").send(baseBody());
    expect(res.status).toBe(201);
    const trackingCode = res.body.caseId as string;
    createdTrackingCodes.push(trackingCode);

    const [row] = await db.select().from(casesTable).where(eq(casesTable.caseId, trackingCode)).limit(1);
    expect(row?.submitterDid).toBeNull();
    expect(row?.referralConsent).toBe(false);
  });

  it("rejects an anchored submit with a bad signature (401) and stores nothing", async () => {
    const id = await register(`anchor-badsig-${randomBytes(6).toString("hex")}`);
    const attacker = await makeIdentity(`anchor-attacker-${randomBytes(6).toString("hex")}`);
    const nonce = await challenge(id.did);
    // Foreign key signs the right payload but does not control the DID's key.
    const signature = await sign(attacker.priv, `case_submit:${id.did}:${nonce}`);

    const res = await request(app).post("/api/cases").send({
      ...baseBody(),
      submitterDid: id.did,
      submitterNonce: nonce,
      submitterSignature: signature,
      referralConsent: true,
    });
    expect(res.status).toBe(401);

    // No case was created for this DID.
    const rows = await db.select().from(casesTable).where(eq(casesTable.submitterDid, id.did));
    expect(rows.length).toBe(0);
  });

  it("BLOCKS forwarding (403) on an anchored case without consent, then ALLOWS it after a signed grant", async () => {
    const id = await register(`anchor-gate-${randomBytes(6).toString("hex")}`);
    const token = await createStaffAndLogin();

    // Anchor WITHOUT referral consent (default false).
    const n1 = await challenge(id.did);
    const sig1 = await sign(id.priv, `case_submit:${id.did}:${n1}`);
    const submit = await request(app).post("/api/cases").send({
      ...baseBody(),
      submitterDid: id.did,
      submitterNonce: n1,
      submitterSignature: sig1,
      referralConsent: false,
    });
    expect(submit.status).toBe(201);
    const trackingCode = submit.body.caseId as string;
    createdTrackingCodes.push(trackingCode);

    // Forwarding is blocked while consent is withheld — and records NOTHING.
    const blocked = await request(app)
      .post(`/api/cases/track/${trackingCode}/auto-apply`)
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(blocked.status).toBe(403);
    expect(blocked.body.error).toBe("ConsentRequired");
    const noEvents = await db
      .select({ id: caseEventsTable.id })
      .from(caseEventsTable)
      .where(and(eq(caseEventsTable.trackingCode, trackingCode), eq(caseEventsTable.kind, "forwarding_requested")));
    expect(noEvents.length).toBe(0);

    // Owner signs case_manage and GRANTS consent.
    const n2 = await challenge(id.did);
    const sig2 = await sign(id.priv, `case_manage:${id.did}:${n2}`);
    const grant = await request(app).post("/api/cases/consent").send({
      did: id.did,
      nonce: n2,
      signature: sig2,
      caseId: trackingCode,
      grant: true,
    });
    expect(grant.status).toBe(200);
    expect(grant.body.referralConsent).toBe(true);

    // Now forwarding proceeds and records the event.
    const allowed = await request(app)
      .post(`/api/cases/track/${trackingCode}/auto-apply`)
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(allowed.status).toBe(200);
    expect(allowed.body.success).toBe(true);
    const events = await db
      .select({ id: caseEventsTable.id })
      .from(caseEventsTable)
      .where(and(eq(caseEventsTable.trackingCode, trackingCode), eq(caseEventsTable.kind, "forwarding_requested")));
    expect(events.length).toBe(1);
  });

  it("does NOT gate forwarding for a non-anchored case (no regression)", async () => {
    const token = await createStaffAndLogin();
    const submit = await request(app).post("/api/cases").send(baseBody());
    expect(submit.status).toBe(201);
    const trackingCode = submit.body.caseId as string;
    createdTrackingCodes.push(trackingCode);

    const res = await request(app)
      .post(`/api/cases/track/${trackingCode}/auto-apply`)
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("/mine returns ONLY the caller's own cases, PII-safe", async () => {
    const owner = await register(`mine-owner-${randomBytes(6).toString("hex")}`);
    const other = await register(`mine-other-${randomBytes(6).toString("hex")}`);

    // Owner anchors one case.
    const nO = await challenge(owner.did);
    const sO = await sign(owner.priv, `case_submit:${owner.did}:${nO}`);
    const subO = await request(app).post("/api/cases").send({
      ...baseBody(),
      fullName: "Secret Owner Name",
      submitterDid: owner.did,
      submitterNonce: nO,
      submitterSignature: sO,
      referralConsent: true,
    });
    expect(subO.status).toBe(201);
    const ownerCode = subO.body.caseId as string;
    createdTrackingCodes.push(ownerCode);

    // Other identity anchors a different case.
    const nX = await challenge(other.did);
    const sX = await sign(other.priv, `case_submit:${other.did}:${nX}`);
    const subX = await request(app).post("/api/cases").send({
      ...baseBody(),
      submitterDid: other.did,
      submitterNonce: nX,
      submitterSignature: sX,
      referralConsent: false,
    });
    expect(subX.status).toBe(201);
    createdTrackingCodes.push(subX.body.caseId as string);

    // Owner lists their own cases.
    const nL = await challenge(owner.did);
    const sL = await sign(owner.priv, `case_manage:${owner.did}:${nL}`);
    const mine = await request(app).post("/api/cases/mine").send({ did: owner.did, nonce: nL, signature: sL });
    expect(mine.status).toBe(200);
    const codes = (mine.body.cases as Array<{ caseId: string }>).map((c) => c.caseId);
    expect(codes).toContain(ownerCode);
    expect(codes).not.toContain(subX.body.caseId);
    // PII-safe: no identifying fields cross the boundary.
    const serialized = JSON.stringify(mine.body);
    expect(serialized).not.toContain("Secret Owner Name");
    expect(serialized).not.toContain("+970590000000");
    expect(serialized).not.toContain("food and water");
    // Shape carries only the safe fields.
    const first = (mine.body.cases as Array<Record<string, unknown>>).find((c) => c.caseId === ownerCode)!;
    expect(Object.keys(first).sort()).toEqual(["caseId", "createdAt", "priorityLevel", "referralConsent", "status"]);

    // Bad signature on /mine → 401.
    const nBad = await challenge(owner.did);
    const sBad = await sign(other.priv, `case_manage:${owner.did}:${nBad}`);
    const bad = await request(app).post("/api/cases/mine").send({ did: owner.did, nonce: nBad, signature: sBad });
    expect(bad.status).toBe(401);
  });

  it("/consent enforces IDOR (foreign DID → 403) and withdraw flips the gate back", async () => {
    const owner = await register(`consent-owner-${randomBytes(6).toString("hex")}`);
    const attacker = await register(`consent-attacker-${randomBytes(6).toString("hex")}`);
    const token = await createStaffAndLogin();

    // Owner anchors WITH consent.
    const nO = await challenge(owner.did);
    const sO = await sign(owner.priv, `case_submit:${owner.did}:${nO}`);
    const sub = await request(app).post("/api/cases").send({
      ...baseBody(),
      submitterDid: owner.did,
      submitterNonce: nO,
      submitterSignature: sO,
      referralConsent: true,
    });
    expect(sub.status).toBe(201);
    const code = sub.body.caseId as string;
    createdTrackingCodes.push(code);

    // Attacker (a real, registered DID) tries to manage the owner's case → 403.
    const nA = await challenge(attacker.did);
    const sA = await sign(attacker.priv, `case_manage:${attacker.did}:${nA}`);
    const idor = await request(app).post("/api/cases/consent").send({
      did: attacker.did,
      nonce: nA,
      signature: sA,
      caseId: code,
      grant: false,
    });
    expect(idor.status).toBe(403);
    // The owner's consent was untouched.
    const [afterIdor] = await db.select().from(casesTable).where(eq(casesTable.caseId, code)).limit(1);
    expect(afterIdor?.referralConsent).toBe(true);

    // Forwarding currently allowed (consent true).
    const allowed = await request(app)
      .post(`/api/cases/track/${code}/auto-apply`)
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(allowed.status).toBe(200);

    // Owner WITHDRAWS consent → gate flips back to blocked.
    const nW = await challenge(owner.did);
    const sW = await sign(owner.priv, `case_manage:${owner.did}:${nW}`);
    const withdraw = await request(app).post("/api/cases/consent").send({
      did: owner.did,
      nonce: nW,
      signature: sW,
      caseId: code,
      grant: false,
    });
    expect(withdraw.status).toBe(200);
    expect(withdraw.body.referralConsent).toBe(false);

    const [afterWithdraw] = await db.select().from(casesTable).where(eq(casesTable.caseId, code)).limit(1);
    expect(afterWithdraw?.referralConsent).toBe(false);

    // A consent_updated event was appended (PII-free, withdraw title).
    const consentEvents = await db
      .select({ kind: caseEventsTable.kind, titleEn: caseEventsTable.titleEn })
      .from(caseEventsTable)
      .where(and(eq(caseEventsTable.trackingCode, code), eq(caseEventsTable.kind, "consent_updated")));
    expect(consentEvents.length).toBeGreaterThanOrEqual(1);

    // A SECOND forwarding attempt is now blocked again (idempotency event from the
    // earlier allowed call already exists, but the gate is evaluated FIRST, so a
    // withdrawn anchored case can never re-forward).
    const reblocked = await request(app)
      .post(`/api/cases/track/${code}/auto-apply`)
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(reblocked.status).toBe(403);
    expect(reblocked.body.error).toBe("ConsentRequired");
  });
});
