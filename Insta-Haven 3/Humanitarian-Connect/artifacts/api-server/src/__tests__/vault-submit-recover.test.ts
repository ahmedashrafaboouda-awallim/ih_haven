import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { db, vaultDocumentsTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";

// ---------------------------------------------------------------------------
// Regression coverage for the public document vault (there was none before, so
// two real bugs shipped undetected):
//
//   1. recovery_answer_hash was varchar(120) but hashAnswer() emits a ~174-char
//      scrypt string ⇒ EVERY submit threw "value too long" (500). Migration
//      0074 widened the column; this test proves a submit now succeeds and the
//      document round-trips through /recover.
//
//   2. POST /documents honored a CALLER-SUPPLIED trackingCode. Because the
//      endpoint is public, an attacker could submit a doc under a victim's code;
//      their newer row then satisfied /recover's answer check, exposing the
//      victim's documents (IDOR). The code is now ALWAYS server-generated; this
//      test proves a caller-supplied code is ignored and cannot reach another
//      owner's documents.
// ---------------------------------------------------------------------------

const codes: string[] = [];

async function submit(body: Record<string, unknown>) {
  return request(app)
    .post("/api/vault/documents")
    .send({
      ownerName: "Test Owner",
      ownerDob: "1990-01-01",
      kindKey: "other",
      fileName: "doc.pdf",
      storageKey: "/objects/test-" + Math.random().toString(36).slice(2),
      sizeBytes: 1024,
      mimeType: "application/pdf",
      recoveryQuestion: "Your favorite color?",
      ...body,
    });
}

afterAll(async () => {
  if (codes.length) {
    await db.delete(vaultDocumentsTable).where(inArray(vaultDocumentsTable.trackingCode, codes));
  }
});

describe("Vault submit + recover", () => {
  it("stores a document (scrypt hash no longer overflows the column) and recovers it", async () => {
    const res = await submit({ recoveryAnswer: "alpha-secret" });
    expect(res.status).toBe(201);
    expect(typeof res.body.trackingCode).toBe("string");
    const code = res.body.trackingCode as string;
    codes.push(code);

    // Correct answer → the document round-trips.
    const ok = await request(app)
      .post("/api/vault/recover")
      .send({ trackingCode: code, recoveryAnswer: "alpha-secret" });
    expect(ok.status).toBe(200);
    expect(Array.isArray(ok.body.documents)).toBe(true);
    expect(ok.body.documents.length).toBe(1);

    // Wrong answer → identical 404 (no oracle).
    const bad = await request(app)
      .post("/api/vault/recover")
      .send({ trackingCode: code, recoveryAnswer: "not-the-answer" });
    expect(bad.status).toBe(404);
  });

  it("ignores a caller-supplied trackingCode so an attacker cannot attach to a victim's code (IDOR closed)", async () => {
    const victim = await submit({ recoveryAnswer: "victim-secret" });
    expect(victim.status).toBe(201);
    const victimCode = victim.body.trackingCode as string;
    codes.push(victimCode);

    // Attacker submits while trying to claim the victim's code + their own answer.
    const attacker = await submit({
      trackingCode: victimCode,
      recoveryAnswer: "attacker-secret",
    });
    expect(attacker.status).toBe(201);
    const attackerCode = attacker.body.trackingCode as string;
    codes.push(attackerCode);

    // The caller-supplied code was ignored — a fresh server code was issued.
    expect(attackerCode).not.toBe(victimCode);

    // The attacker's answer must NOT unlock the victim's code…
    const exploit = await request(app)
      .post("/api/vault/recover")
      .send({ trackingCode: victimCode, recoveryAnswer: "attacker-secret" });
    expect(exploit.status).toBe(404);

    // …and the victim's own recover still returns exactly their one document,
    // with no attacker row leaked into it.
    const victimRecover = await request(app)
      .post("/api/vault/recover")
      .send({ trackingCode: victimCode, recoveryAnswer: "victim-secret" });
    expect(victimRecover.status).toBe(200);
    expect(victimRecover.body.documents.length).toBe(1);
  });
});
