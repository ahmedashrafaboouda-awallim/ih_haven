import { Router } from "express";
import crypto from "crypto";
import rateLimit from "express-rate-limit";
import { eq } from "drizzle-orm";
import { db, organizationsTable } from "@workspace/db";
import { getOrComputeTrustScore } from "../lib/trust-score.js";
import { getTierLimits } from "../lib/tiers.js";
import { getSessionSecret } from "../lib/secrets.js";

const router = Router();

const publicLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

// ---------------------------------------------------------------------------
// W3C-style Verifiable Credential, signed with HS256 using SESSION_SECRET.
// This is intentionally a pragmatic MVP: the JWS proof is symmetric (not
// Ed25519), and the DID method is `did:web` rooted at the deployment host.
// Full Ed25519 + decentralised verifier registry is a V2 deferral.
// ---------------------------------------------------------------------------

const ISSUER_DID_ENV = "RAHMA_DID_ISSUER";

function getIssuerDid(req: import("express").Request): string {
  if (process.env[ISSUER_DID_ENV]) return process.env[ISSUER_DID_ENV] as string;
  // Do NOT derive the issuer DID from the client-supplied Host header in
  // production — it is spoofable and would let a caller mint credentials under
  // an arbitrary DID. Require RAHMA_DID_ISSUER instead; fall back to a fixed
  // host. The Host-based convenience path is dev-only.
  if (process.env.NODE_ENV === "production") return "did:web:rahmacare.org";
  const host = req.get("host") ?? "rahmacare.org";
  return `did:web:${host}`;
}

function base64url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input) : input;
  return buf
    .toString("base64")
    .replace(/=+$/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function signHs256(payload: object): string {
  const secret = getSessionSecret();
  const header = { alg: "HS256", typ: "JWT" };
  const headerB64 = base64url(JSON.stringify(header));
  const payloadB64 = base64url(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(signingInput)
    .digest();
  return `${signingInput}.${base64url(sig)}`;
}

function ensureDidForOrg(slug: string, issuerDid: string): string {
  // did:web:<host>:org:<slug>  — deterministic per org so external verifiers
  // can resolve back to /api/did/:slug.
  return `${issuerDid}:org:${slug}`;
}

router.get("/:slug", publicLimiter, async (req, res) => {
  const slug = String(req.params.slug ?? "").trim();
  if (!slug) {
    res.status(400).json({ error: "BadRequest", message: "Slug required" });
    return;
  }
  const [org] = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.slug, slug))
    .limit(1);
  if (!org) {
    res.status(404).json({ error: "NotFound", message: "Organization not found" });
    return;
  }

  // Tier gate — DID export is part of the verified-initiator+ tiers.
  const limits = getTierLimits(org.subscriptionTier);
  if (!limits.didExport) {
    res.status(402).json({
      error: "TierUpgradeRequired",
      message: "DID export requires verified_initiator tier or higher.",
      currentTier: org.subscriptionTier,
      requiredTier: "verified_initiator",
    });
    return;
  }

  const issuer = getIssuerDid(req);
  const subjectDid = org.did ?? ensureDidForOrg(org.slug, issuer);

  // Persist the DID once so subsequent calls return a stable identifier.
  if (!org.did) {
    try {
      await db
        .update(organizationsTable)
        .set({ did: subjectDid, updatedAt: new Date() })
        .where(eq(organizationsTable.id, org.id));
    } catch {
      /* non-fatal — surface the credential anyway */
    }
  }

  let trustScore = org.trustScore ?? 0;
  let breakdown: unknown = org.trustScoreBreakdown;
  try {
    const fresh = await getOrComputeTrustScore(org);
    trustScore = fresh.breakdown.total;
    breakdown = fresh.breakdown;
  } catch {
    /* fall back to cached values */
  }

  const issuanceDate = new Date().toISOString();
  const expirationDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const credential = {
    "@context": [
      "https://www.w3.org/2018/credentials/v1",
      "https://rahmacare.org/credentials/v1",
    ],
    id: `${issuer}/credentials/${org.id}/${Date.now()}`,
    type: ["VerifiableCredential", "RahmaOrganizationCredential"],
    issuer,
    issuanceDate,
    expirationDate,
    credentialSubject: {
      id: subjectDid,
      slug: org.slug,
      nameAr: org.nameAr,
      nameEn: org.nameEn,
      type: org.type,
      verificationStatus: org.verificationStatus,
      subscriptionTier: org.subscriptionTier,
      trustScore,
      trustScoreBreakdown: breakdown,
    },
  };

  const jws = signHs256({
    iss: issuer,
    sub: subjectDid,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
    vc: credential,
  });

  const signed = {
    ...credential,
    proof: {
      type: "JsonWebSignature2020",
      created: issuanceDate,
      proofPurpose: "assertionMethod",
      verificationMethod: `${issuer}#hs256-1`,
      jws,
    },
  };

  // Cache the latest signed VC on the org row for offline/audit retrieval.
  try {
    await db
      .update(organizationsTable)
      .set({ didDoc: signed as unknown as Record<string, unknown>, updatedAt: new Date() })
      .where(eq(organizationsTable.id, org.id));
  } catch {
    /* non-fatal */
  }

  res.set("Content-Type", "application/json");
  res.set("Cache-Control", "public, max-age=300");
  res.json(signed);
});

export default router;
