import { Router } from "express";
import crypto from "crypto";
import { eq, sql, desc } from "drizzle-orm";
import { z } from "zod/v4";
import { db, civilRegistryTable, rebuildRequestsTable, registryAccessLogTable } from "@workspace/db";
import { logger } from "../lib/logger.js";
import {
  verifyDidSignature,
  verifySignatureWithPublicKey,
} from "../lib/did-verify.js";
import {
  issueNonce,
  consumeNonce,
  canonicalPayload,
  purgeExpiredNonces,
} from "../lib/did-challenge.js";

const router = Router();

function generateUUID(): string {
  return crypto.randomUUID();
}

// A citizen DID is now bound to the Ed25519 public key, not the national ID:
//   did = `did:rahma:key:${publicKeyMultibase}`  (publicKeyMultibase = "z"+hex)
// This makes the DID unguessable from a national ID and self-certifying (the
// key embedded in the DID is provably the controller).
function expectedDidForKey(publicKeyMultibase: string): string {
  return `did:rahma:key:${publicKeyMultibase}`;
}

// Append-only access trail: record that a citizen's full record was opened with
// their own signed key. Best-effort + non-fatal — a logging hiccup must NEVER
// block a citizen from reading or recovering their own identity. Stores the
// minimum (subject DID + action + time); never the PII that was read.
async function recordRegistryAccess(did: string, action: "profile_view" | "recover"): Promise<void> {
  try {
    await db.insert(registryAccessLogTable).values({ did, action });
  } catch (err) {
    logger.warn({ err, action }, "registry access-log write failed (non-fatal)");
  }
}

// Collision-safe rebuild case ID. Mirrors generateRebuildCaseId in rebuild.ts:
// crypto.randomBytes over a large unambiguous alphabet (no I, O, 0, 1) instead
// of a 6-digit Math.random() in the 100000–999999 range (which collided ~1% by
// ~134 rows and threw 23505 → 500, silently dropping a verified application).
const CASE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generateRebuildCaseId(): string {
  const bytes = crypto.randomBytes(8);
  let token = "";
  for (const byte of bytes) {
    token += CASE_ALPHABET[byte % CASE_ALPHABET.length];
  }
  return `CASE-${token}`;
}

// Canonical value sets for civil-registry validation. The civil_registry schema
// binds gender to "male / female" (length 10); blood types are the 8 standard
// ABO/Rh groups (schema length 5). No shared const existed in @workspace/db.
const CIVIL_GENDERS = ["male", "female"] as const;
const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

const nationalIdSchema = z.string().regex(/^\d{9}$/, "must be 9 digits");

// POST /register field validation. Behavior-preserving for valid inputs: the
// presence/required checks below still run first and keep their own error codes;
// this only rejects malformed-but-present values with a 400.
const registerFieldsSchema = z.object({
  nationalId: nationalIdSchema,
  fullNameAr: z.string().trim().min(1).max(255),
  fullNameEn: z.string().trim().min(1).max(255),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD"),
  gender: z.enum(CIVIL_GENDERS),
  placeOfBirth: z.string().trim().min(1).max(255),
  governorate: z.string().trim().min(1).max(100),
  area: z.string().trim().min(1).max(255),
  parentNationalId1: nationalIdSchema.optional(),
  parentNationalId2: nationalIdSchema.optional(),
  bloodType: z.enum(BLOOD_TYPES).optional(),
});

/**
 * 🔐 POST /challenge
 * Issue a single-use, DID-bound nonce. The client signs `${action}:${did}:${nonce}`
 * and submits it with a protected write (recover / biometrics / services).
 */
router.post("/challenge", async (req, res) => {
  try {
    const did = String(req.body?.did ?? "").trim();
    if (!did) {
      res.status(400).json({ error: "BadRequest", message: "DID required" });
      return;
    }
    const [record] = await db
      .select({ did: civilRegistryTable.did })
      .from(civilRegistryTable)
      .where(eq(civilRegistryTable.did, did))
      .limit(1);
    if (!record) {
      // Same response as a successful issue would be unhelpful; but revealing
      // existence here is no worse than GET /did/:did (public resolver).
      res.status(404).json({ error: "NotFound", message: "Unknown DID." });
      return;
    }
    const now = Date.now();
    void purgeExpiredNonces(now).catch(() => {});
    const { nonce, expiresAt } = await issueNonce(did, now);
    res.set("Cache-Control", "no-store");
    res.json({ success: true, nonce, expiresAt: expiresAt.toISOString() });
  } catch (err) {
    logger.error({ err }, "Error issuing civil-registry challenge");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

/**
 * 📝 POST /register
 * Self-sovereign registration. The caller must prove possession of the key the
 * DID is derived from: `signature` over `register:${did}` must verify against
 * the submitted `publicKeyMultibase`, and `did` must equal
 * `did:rahma:key:${publicKeyMultibase}`.
 */
router.post("/register", async (req, res) => {
  try {
    const {
      nationalId,
      fullNameAr,
      fullNameEn,
      dateOfBirth,
      gender,
      placeOfBirth,
      governorate,
      area,
      did,
      publicKeyMultibase,
      encryptedBackup,
      biometricHash,
      parentNationalId1,
      parentNationalId2,
      bloodType,
      signature,
    } = req.body ?? {};

    // gender & placeOfBirth are NOT NULL in the schema — require them too.
    if (
      !nationalId || !fullNameAr || !fullNameEn || !dateOfBirth || !gender ||
      !placeOfBirth || !governorate || !area || !did || !publicKeyMultibase ||
      !encryptedBackup || !signature
    ) {
      res.status(400).json({
        error: "MissingRequiredFields",
        message: "Missing required civil registry fields (incl. signature, gender, placeOfBirth).",
      });
      return;
    }
    if (typeof nationalId !== "string" || !/^\d{9}$/.test(nationalId)) {
      res.status(400).json({ error: "BadRequest", message: "nationalId must be 9 digits." });
      return;
    }

    // Field-shape validation (parent IDs / gender / blood type / DOB / lengths).
    // Optional fields are normalized to undefined so empty strings aren't
    // validated against the enums/regex (they're persisted as null below).
    const fieldCheck = registerFieldsSchema.safeParse({
      nationalId,
      fullNameAr,
      fullNameEn,
      dateOfBirth,
      gender,
      placeOfBirth,
      governorate,
      area,
      parentNationalId1: parentNationalId1 || undefined,
      parentNationalId2: parentNationalId2 || undefined,
      bloodType: bloodType || undefined,
    });
    if (!fieldCheck.success) {
      res.status(400).json({
        error: "BadRequest",
        message: "One or more civil registry fields are invalid.",
        issues: fieldCheck.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      });
      return;
    }

    // Proof of possession: the DID must be derived from the submitted key, and
    // the signature must verify against that same key.
    if (did !== expectedDidForKey(publicKeyMultibase)) {
      res.status(400).json({
        error: "DidKeyMismatch",
        message: "DID must be derived from the submitted public key (did:rahma:key:<publicKeyMultibase>).",
      });
      return;
    }
    const sigOk = await verifySignatureWithPublicKey(
      publicKeyMultibase,
      String(signature),
      `register:${did}`,
    );
    if (!sigOk) {
      res.status(401).json({ error: "SignatureInvalid", message: "Registration signature did not verify." });
      return;
    }

    const [existingNid] = await db
      .select({ id: civilRegistryTable.id })
      .from(civilRegistryTable)
      .where(eq(civilRegistryTable.nationalId, nationalId))
      .limit(1);
    if (existingNid) {
      res.status(409).json({ error: "IdentityConflict", message: "A civil record with this National ID already exists." });
      return;
    }
    const [existingDid] = await db
      .select({ id: civilRegistryTable.id })
      .from(civilRegistryTable)
      .where(eq(civilRegistryTable.did, did))
      .limit(1);
    if (existingDid) {
      res.status(409).json({ error: "DidConflict", message: "This DID has already been registered." });
      return;
    }

    try {
      await db.insert(civilRegistryTable).values({
        id: generateUUID(),
        nationalId,
        fullNameAr,
        fullNameEn,
        dateOfBirth,
        gender,
        placeOfBirth,
        governorate,
        area,
        did,
        publicKeyMultibase,
        encryptedBackup,
        // 1 = legacy SHA-256 (none should be sent post-migration); default 2 =
        // salted PBKDF2-HMAC-SHA512. No private-key-equivalent value is stored.
        keyDerivationVersion: Number(req.body?.keyDerivationVersion) === 1 ? 1 : 2,
        biometricHash: biometricHash || null,
        parentNationalId1: parentNationalId1 || null,
        parentNationalId2: parentNationalId2 || null,
        bloodType: bloodType || null,
        healthStatus: "active",
      });
    } catch (insertErr) {
      // A concurrent registration that lost the race to insert the same
      // national_id / did throws Postgres 23505 (the sequential pre-checks
      // above can't prevent the race). drizzle-orm wraps the pg error, so the
      // code may live on .code, .cause?.code, or only in the message. Map it to
      // the SAME honest 409 the pre-checks return — never a silent 500.
      const e = insertErr as { code?: string; cause?: { code?: string }; constraint?: string; message?: string };
      const isDuplicate =
        e?.code === "23505" ||
        e?.cause?.code === "23505" ||
        (typeof e?.message === "string" && (e.message.includes("23505") || e.message.includes("duplicate key")));
      if (isDuplicate) {
        const blob = `${e?.constraint ?? ""} ${e?.message ?? ""}`;
        if (blob.includes("did")) {
          res.status(409).json({ error: "DidConflict", message: "This DID has already been registered." });
          return;
        }
        // Default to the National ID conflict (the other unique column).
        res.status(409).json({ error: "IdentityConflict", message: "A civil record with this National ID already exists." });
        return;
      }
      throw insertErr;
    }

    res.status(201).json({
      success: true,
      message: "Civil record successfully registered and digital identity anchored.",
      did,
    });
  } catch (err) {
    logger.error({ err }, "Error registering civil record");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

/**
 * 🔑 POST /recover
 * Returns the encrypted backup ONLY to a caller who proves control of the DID's
 * private key: `signature` over `recover:${did}:${nonce}` must verify against
 * the STORED public key, with a fresh single-use nonce from POST /challenge.
 * (The old flow returned the backup to anyone presenting an enumerable
 * mnemonicHash — an exfiltration oracle; that column has since been dropped.)
 */
router.post("/recover", async (req, res) => {
  try {
    const did = String(req.body?.did ?? "").trim();
    const nonce = String(req.body?.nonce ?? "");
    const signature = String(req.body?.signature ?? "");
    if (!did || !nonce || !signature) {
      res.status(400).json({ error: "BadRequest", message: "did, nonce, and signature are required." });
      return;
    }

    const now = Date.now();
    if (!(await consumeNonce(did, nonce, now))) {
      res.status(401).json({ error: "InvalidNonce", message: "Challenge nonce is invalid, expired, or already used." });
      return;
    }
    if (!(await verifyDidSignature(did, signature, canonicalPayload("recover", did, nonce)))) {
      res.status(401).json({ error: "SignatureInvalid", message: "Recovery signature did not verify." });
      return;
    }

    const [record] = await db
      .select()
      .from(civilRegistryTable)
      .where(eq(civilRegistryTable.did, did))
      .limit(1);
    if (!record) {
      res.status(404).json({ error: "IdentityNotFound", message: "No registered identity for this DID." });
      return;
    }

    // Append-only access trail (key-compromise tripwire for the citizen).
    await recordRegistryAccess(record.did, "recover");

    res.set("Cache-Control", "no-store");
    res.json({
      success: true,
      did: record.did,
      nationalId: record.nationalId,
      encryptedBackup: record.encryptedBackup,
      publicKeyMultibase: record.publicKeyMultibase,
      fullNameAr: record.fullNameAr,
      fullNameEn: record.fullNameEn,
    });
  } catch (err) {
    logger.error({ err }, "Error recovering identity");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

/**
 * 🌐 GET /did/:did — public W3C DID document resolver (pubkey only, no PII).
 * Consumed server-side by rebuild.ts / dawri.ts; keep the `z`+hex encoding.
 */
router.get("/did/:did", async (req, res) => {
  try {
    const did = String(req.params.did ?? "").trim();
    if (!did) {
      res.status(400).json({ error: "BadRequest", message: "DID required" });
      return;
    }
    const [record] = await db
      .select({ did: civilRegistryTable.did, publicKeyMultibase: civilRegistryTable.publicKeyMultibase })
      .from(civilRegistryTable)
      .where(eq(civilRegistryTable.did, did))
      .limit(1);
    if (!record) {
      res.status(404).json({ error: "NotFound", message: "DID document not resolved." });
      return;
    }
    const issuerHost = process.env.DID_ISSUER_HOST ?? process.env.APP_URL ?? "rahmacare.org";
    const host = issuerHost.replace(/^https?:\/\//, "");
    const resolvedDoc = {
      "@context": [
        "https://www.w3.org/ns/did/v1",
        "https://w3id.org/security/suites/ed25519-2020/v1",
      ],
      id: record.did,
      verificationMethod: [
        {
          id: `${record.did}#key-1`,
          type: "Ed25519VerificationKey2020",
          controller: record.did,
          publicKeyMultibase: record.publicKeyMultibase,
        },
      ],
      authentication: [`${record.did}#key-1`],
      assertionMethod: [`${record.did}#key-1`],
      service: [
        {
          id: `${record.did}#civil-registry`,
          type: "CivilRegistryService",
          serviceEndpoint: `https://${host}/api/civil-registry`,
        },
      ],
    };
    res.set("Content-Type", "application/json");
    res.json(resolvedDoc);
  } catch (err) {
    logger.error({ err }, "Error resolving DID document");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

/**
 * 👤 GET /profile/:did — PUBLIC sliver only.
 * Returns just the public, self-certifying fields anyone may resolve: the DID,
 * its public key (the Howeity signature verifier needs this), the display names,
 * the governorate, and the creation date. The PII (national ID, date of birth,
 * gender, place of birth, marital status, parents, blood type, health status,
 * biometric hash, land deeds) is NOT returned here — it is gated behind the
 * owner's signature via POST /profile. No recovery secrets (encryptedBackup),
 * the dropped mnemonicHash, or the internal surrogate id are ever exposed.
 */
router.get("/profile/:did", async (req, res) => {
  try {
    const did = String(req.params.did ?? "").trim();
    if (!did) {
      res.status(400).json({ error: "BadRequest", message: "DID required" });
      return;
    }
    const [record] = await db
      .select({
        did: civilRegistryTable.did,
        publicKeyMultibase: civilRegistryTable.publicKeyMultibase,
        fullNameAr: civilRegistryTable.fullNameAr,
        fullNameEn: civilRegistryTable.fullNameEn,
        governorate: civilRegistryTable.governorate,
        createdAt: civilRegistryTable.createdAt,
      })
      .from(civilRegistryTable)
      .where(eq(civilRegistryTable.did, did))
      .limit(1);
    if (!record) {
      res.status(404).json({ error: "NotFound", message: "Profile not found." });
      return;
    }

    // Public sliver — explicit allowlist, never spread the raw row.
    const profile = {
      did: record.did,
      publicKeyMultibase: record.publicKeyMultibase,
      fullNameAr: record.fullNameAr,
      fullNameEn: record.fullNameEn,
      governorate: record.governorate,
      createdAt: record.createdAt,
    };

    res.set("Cache-Control", "no-store");
    res.json({ success: true, profile });
  } catch (err) {
    logger.error({ err }, "Error fetching civil profile");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

/**
 * 🔒 POST /profile
 * Owner-gated FULL profile read. Mirrors POST /recover & PATCH /biometrics:
 * the caller must present a fresh single-use nonce (POST /challenge) and a
 * signature over `profile:${did}:${nonce}` that verifies against the STORED
 * public key. On success returns the full PII projection (national ID, DOB,
 * gender, place of birth, marital status, parents + resolved parent names,
 * blood type, health status, biometric hash, land deeds) plus the public sliver.
 */
router.post("/profile", async (req, res) => {
  try {
    const did = String(req.body?.did ?? "").trim();
    const nonce = String(req.body?.nonce ?? "");
    const signature = String(req.body?.signature ?? "");
    if (!did || !nonce || !signature) {
      res.status(400).json({ error: "BadRequest", message: "did, nonce, and signature are required." });
      return;
    }

    const now = Date.now();
    if (!(await consumeNonce(did, nonce, now))) {
      res.status(401).json({ error: "InvalidNonce", message: "Challenge nonce is invalid, expired, or already used." });
      return;
    }
    if (!(await verifyDidSignature(did, signature, canonicalPayload("profile", did, nonce)))) {
      res.status(401).json({ error: "SignatureInvalid", message: "Profile signature did not verify." });
      return;
    }

    const [record] = await db
      .select()
      .from(civilRegistryTable)
      .where(eq(civilRegistryTable.did, did))
      .limit(1);
    if (!record) {
      res.status(404).json({ error: "NotFound", message: "Profile not found." });
      return;
    }

    let fatherName: string | null = null;
    let motherName: string | null = null;
    if (record.parentNationalId1) {
      const [father] = await db
        .select({ fullNameAr: civilRegistryTable.fullNameAr })
        .from(civilRegistryTable)
        .where(eq(civilRegistryTable.nationalId, record.parentNationalId1))
        .limit(1);
      if (father) fatherName = father.fullNameAr;
    }
    if (record.parentNationalId2) {
      const [mother] = await db
        .select({ fullNameAr: civilRegistryTable.fullNameAr })
        .from(civilRegistryTable)
        .where(eq(civilRegistryTable.nationalId, record.parentNationalId2))
        .limit(1);
      if (mother) motherName = mother.fullNameAr;
    }

    const requests = await db
      .select()
      .from(rebuildRequestsTable)
      .where(eq(rebuildRequestsTable.requesterDid, did));

    // Full projection — explicit allowlist (never the encryptedBackup secret or
    // the internal surrogate id). Includes the public sliver fields.
    const profile = {
      did: record.did,
      publicKeyMultibase: record.publicKeyMultibase,
      fullNameAr: record.fullNameAr,
      fullNameEn: record.fullNameEn,
      governorate: record.governorate,
      createdAt: record.createdAt,
      nationalId: record.nationalId,
      dateOfBirth: record.dateOfBirth,
      gender: record.gender,
      placeOfBirth: record.placeOfBirth,
      area: record.area,
      maritalStatus: record.maritalStatus,
      biometricHash: record.biometricHash,
      parentNationalId1: record.parentNationalId1,
      parentNationalId2: record.parentNationalId2,
      bloodType: record.bloodType,
      healthStatus: record.healthStatus,
      landDeedHashes: record.landDeedHashes,
      updatedAt: record.updatedAt,
    };

    // Append-only access trail (key-compromise tripwire for the citizen).
    await recordRegistryAccess(record.did, "profile_view");

    res.set("Cache-Control", "no-store");
    res.json({
      success: true,
      profile,
      familyNames: {
        father: fatherName || (record.parentNationalId1 ? `هوية ${record.parentNationalId1}` : "غير متوفر"),
        mother: motherName || (record.parentNationalId2 ? `هوية ${record.parentNationalId2}` : "غير متوفر"),
      },
      rebuildRequests: requests,
    });
  } catch (err) {
    logger.error({ err }, "Error fetching gated civil profile");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

/**
 * 🛡️ POST /access-log — the citizen's own access trail (file-access transparency).
 *
 * Owner-gated by the SAME challenge flow as /profile: the caller must sign
 * `file_access:${did}:${nonce}` with the key embedded in their DID, so a record's
 * access history is visible ONLY to the person who controls that identity — never
 * to staff, never cross-tenant. Returns the append-only trail (action + time) with
 * no PII. Redeems the Trust-room promise of self-notification on every access and
 * gives the citizen a key-compromise tripwire (an access they didn't make = leak).
 */
router.post("/access-log", async (req, res) => {
  try {
    const did = String(req.body?.did ?? "").trim();
    const nonce = String(req.body?.nonce ?? "");
    const signature = String(req.body?.signature ?? "");
    if (!did || !nonce || !signature) {
      res.status(400).json({ error: "BadRequest", message: "did, nonce, and signature are required." });
      return;
    }

    const now = Date.now();
    if (!(await consumeNonce(did, nonce, now))) {
      res.status(401).json({ error: "InvalidNonce", message: "Challenge nonce is invalid, expired, or already used." });
      return;
    }
    if (!(await verifyDidSignature(did, signature, canonicalPayload("file_access", did, nonce)))) {
      res.status(401).json({ error: "SignatureInvalid", message: "Access-log signature did not verify." });
      return;
    }

    const rows = await db
      .select({
        id: registryAccessLogTable.id,
        action: registryAccessLogTable.action,
        createdAt: registryAccessLogTable.createdAt,
      })
      .from(registryAccessLogTable)
      .where(eq(registryAccessLogTable.did, did))
      .orderBy(desc(registryAccessLogTable.createdAt))
      .limit(200);

    res.set("Cache-Control", "no-store");
    res.json({ success: true, accesses: rows });
  } catch (err) {
    logger.error({ err }, "Error fetching civil-registry access log");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

/**
 * 🧬 PATCH /biometrics
 * Anchors a biometric hash — only the DID owner can (signature over
 * `biometrics:${did}:${nonce}` against the STORED key). Identified by the
 * verified DID, not a caller-supplied national ID (closes the IDOR).
 */
router.patch("/biometrics", async (req, res) => {
  try {
    const did = String(req.body?.did ?? "").trim();
    const nonce = String(req.body?.nonce ?? "");
    const signature = String(req.body?.signature ?? "");
    const biometricHash = req.body?.biometricHash;
    if (!did || !nonce || !signature || !biometricHash) {
      res.status(400).json({ error: "BadRequest", message: "did, biometricHash, nonce, and signature are required." });
      return;
    }

    const now = Date.now();
    if (!(await consumeNonce(did, nonce, now))) {
      res.status(401).json({ error: "InvalidNonce", message: "Challenge nonce is invalid, expired, or already used." });
      return;
    }
    if (!(await verifyDidSignature(did, signature, canonicalPayload("biometrics", did, nonce)))) {
      res.status(401).json({ error: "SignatureInvalid", message: "Signature did not verify for this DID." });
      return;
    }

    const updated = await db
      .update(civilRegistryTable)
      .set({ biometricHash })
      .where(eq(civilRegistryTable.did, did))
      .returning({ did: civilRegistryTable.did });
    if (updated.length === 0) {
      res.status(404).json({ error: "NotFound", message: "Citizen record not found." });
      return;
    }

    res.set("Cache-Control", "no-store");
    res.json({ success: true, message: "Biometric hash anchored.", did });
  } catch (err) {
    logger.error({ err }, "Error updating biometrics");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

/**
 * 🏛️ POST /services/request
 * Apply for sovereign services (rebuild / property / health) — only the DID
 * owner can (signature over `services:${did}:${nonce}` against the STORED key).
 * The acting citizen is the VERIFIED did, never a caller-supplied national ID.
 */
router.post("/services/request", async (req, res) => {
  try {
    const did = String(req.body?.did ?? "").trim();
    const nonce = String(req.body?.nonce ?? "");
    const signature = String(req.body?.signature ?? "");
    const serviceType = req.body?.serviceType;
    const details = req.body?.details;
    if (!did || !nonce || !signature || !serviceType || !details) {
      res.status(400).json({ error: "BadRequest", message: "did, serviceType, details, nonce, and signature are required." });
      return;
    }

    const now = Date.now();
    if (!(await consumeNonce(did, nonce, now))) {
      res.status(401).json({ error: "InvalidNonce", message: "Challenge nonce is invalid, expired, or already used." });
      return;
    }
    if (!(await verifyDidSignature(did, signature, canonicalPayload("services", did, nonce)))) {
      res.status(401).json({ error: "SignatureInvalid", message: "Signature did not verify for this DID." });
      return;
    }

    const [citizen] = await db
      .select()
      .from(civilRegistryTable)
      .where(eq(civilRegistryTable.did, did))
      .limit(1);
    if (!citizen) {
      res.status(404).json({ error: "NotFound", message: "Citizen not found in civil registry." });
      return;
    }

    let resultMsg = "Service request processed.";
    let updatedData: unknown = null;

    if (serviceType === "rebuild") {
      // Generate a collision-safe caseId and retry on the rare 23505 unique
      // violation. Previously a 6-digit Math.random() id could collide and the
      // 23505 fell into the generic catch → 500, silently dropping a
      // signature-verified citizen's application.
      let caseId = "";
      let inserted = false;
      for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
        caseId = generateRebuildCaseId();
        try {
          await db.insert(rebuildRequestsTable).values({
            id: crypto.randomUUID(),
            caseId,
            requesterName: citizen.fullNameAr,
            // Bound the client-supplied detail strings to their column limits
            // and coerce/clamp familySize — otherwise malformed input throws a
            // DB error AFTER consumeNonce has already spent the one-time nonce,
            // locking the legitimately-signed citizen out without a retry.
            requesterPhone: String(details.phone || "+970 59-0000000").slice(0, 50),
            governorate: citizen.governorate,
            area: citizen.area,
            block: String(details.block || "Block-1").slice(0, 100),
            buildingType: String(details.buildingType || "residential_apartment").slice(0, 50),
            damageType: String(details.damageType || "major_damage").slice(0, 50),
            damageDescription: details.damageDescription || "طلب بناء مرسل عبر بوابة الخدمات الموحدة هويتي.",
            familySize: Math.min(100, Math.max(1, Math.trunc(Number(details.familySize)) || 5)),
            urgencyLevel: String(details.urgencyLevel || "medium").slice(0, 20),
            priorityScore: 75,
            priorityReasons: JSON.stringify(["عائلة متوسطة الحجم", "ضرر هيكلي كبير"]),
            status: "pending" as const,
            requesterDid: citizen.did,
            // The request is signature-verified above, so this is genuinely verified.
            isVerified: true,
          });
          inserted = true;
        } catch (insertErr) {
          const e = insertErr as { code?: string; cause?: { code?: string }; message?: string };
          const isDuplicate =
            e?.code === "23505" ||
            e?.cause?.code === "23505" ||
            (typeof e?.message === "string" && (e.message.includes("23505") || e.message.includes("duplicate key")));
          // Only swallow a caseId collision; rethrow any other failure.
          if (!isDuplicate) throw insertErr;
        }
      }
      if (!inserted) {
        // Exhausted retries — return a retryable 409, never a silent 500.
        res.status(409).json({
          error: "CaseIdConflict",
          message: "Could not allocate a unique case ID. Please retry.",
        });
        return;
      }
      resultMsg = `Rebuild request submitted successfully. Case ID: ${caseId}`;
      updatedData = { caseId, status: "pending" };
    } else if (serviceType === "property") {
      const newHash = crypto.createHash("sha256").update(`${citizen.nationalId}-${Date.now()}`).digest("hex");
      // Atomic SQL-level jsonb append so two concurrent property requests both
      // persist (the previous JS read-modify-write lost one of two concurrent
      // appends). RETURNING gives us the authoritative post-append array.
      const [row] = await db
        .update(civilRegistryTable)
        .set({
          landDeedHashes: sql`COALESCE(land_deed_hashes, '[]'::jsonb) || ${JSON.stringify([newHash])}::jsonb`,
        })
        .where(eq(civilRegistryTable.did, did))
        .returning({ landDeedHashes: civilRegistryTable.landDeedHashes });
      // Honest copy: the only gating proves DID control, NOT ownership — there is
      // no deed document or external registry. Label it as a self-asserted claim
      // pending verification, not an authoritative "title deed registered".
      resultMsg = "تم تسجيل مطالبة أرض — ذاتية، بانتظار التحقّق (Land claim recorded — self-asserted, pending verification.)";
      updatedData = { landDeedHashes: row?.landDeedHashes ?? [newHash] };
    } else if (serviceType === "health") {
      const bloodType = details.bloodType || citizen.bloodType;
      const healthStatus = details.healthStatus || citizen.healthStatus;
      await db
        .update(civilRegistryTable)
        .set({ bloodType, healthStatus })
        .where(eq(civilRegistryTable.did, did));
      resultMsg = "Sovereign Health & Civil details updated successfully.";
      updatedData = { bloodType, healthStatus };
    } else {
      res.status(400).json({ error: "UnsupportedService", message: `Service type '${serviceType}' is not supported.` });
      return;
    }

    res.json({ success: true, message: resultMsg, serviceType, updatedData });
  } catch (err) {
    logger.error({ err }, "Error processing service request");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

export default router;
