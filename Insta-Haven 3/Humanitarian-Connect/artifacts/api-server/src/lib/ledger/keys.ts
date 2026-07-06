import { db, platformKeysTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { generateId } from "../id.js";
import { logger } from "../logger.js";
import { generatePrivateKeyHex, publicKeyHexFromPrivate } from "./crypto.js";

interface ActiveKey {
  id: string;
  privateKeyHex: string;
  publicKeyHex: string;
}

let cached: ActiveKey | null = null;

// Returns the platform's currently-active signing key. The PRIVATE half
// lives only in env + process memory; we never persist it.
//
// Boot semantics:
//   - If `LEDGER_PRIVATE_KEY_HEX` is set, derive the public key from it,
//     find or insert the matching platform_keys row, and return it.
//   - If unset:
//       development → generate an ephemeral key, persist its public half,
//                     and warn loudly. Restarting the server will rotate
//                     the key, which means historical signatures from the
//                     old key won't verify. That's acceptable for dev.
//       production  → throw. We refuse to silently sign with a key that
//                     no operator has audited.
export async function getActivePlatformKey(): Promise<ActiveKey> {
  if (cached) return cached;

  const envPriv = (process.env.LEDGER_PRIVATE_KEY_HEX ?? "").trim().toLowerCase();
  let privateKeyHex: string;
  let isEphemeral = false;

  if (envPriv) {
    if (!/^[0-9a-f]{64}$/.test(envPriv)) {
      throw new Error(
        "LEDGER_PRIVATE_KEY_HEX must be exactly 64 lowercase hex characters (32 bytes)",
      );
    }
    privateKeyHex = envPriv;
  } else if (process.env.NODE_ENV === "production") {
    throw new Error(
      "LEDGER_PRIVATE_KEY_HEX is required in production. " +
        "Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
    );
  } else {
    privateKeyHex = generatePrivateKeyHex();
    isEphemeral = true;
    logger.warn(
      "LEDGER_PRIVATE_KEY_HEX not set — minting an EPHEMERAL signing key for this dev process. " +
        "Signatures will not verify after restart.",
    );
  }

  const publicKeyHex = await publicKeyHexFromPrivate(privateKeyHex);

  // Find an existing platform_keys row with this public half. If the operator
  // has rotated keys before, we don't want to create a duplicate row.
  const existing = await db
    .select()
    .from(platformKeysTable)
    .where(eq(platformKeysTable.publicKeyHex, publicKeyHex))
    .limit(1);

  let id: string;
  if (existing.length > 0 && existing[0]) {
    id = existing[0].id;
  } else {
    id = generateId();
    await db.insert(platformKeysTable).values({
      id,
      algorithm: "ed25519",
      publicKeyHex,
      status: "active",
    });
    logger.info(
      { keyId: id, publicKeyHex, ephemeral: isEphemeral },
      "Registered platform signing key",
    );
  }

  cached = { id, privateKeyHex, publicKeyHex };
  return cached;
}

// For tests / key rotation work. Drops the in-memory cache so the next
// getActivePlatformKey() call re-reads the env var.
export function _resetKeyCache(): void {
  cached = null;
}
