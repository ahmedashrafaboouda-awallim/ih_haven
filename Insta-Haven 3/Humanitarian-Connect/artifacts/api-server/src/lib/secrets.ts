import crypto from "crypto";
import { logger } from "./logger.js";

// Centralised access to the session signing secret.
//
// SECURITY: never fall back to a hard-coded, guessable constant (the old
// `?? "rahma-dev-secret"` let anyone who read the source forge HS256
// Verifiable Credentials and session-derived hashes). Instead:
//   - production: SESSION_SECRET is mandatory — fail fast if missing.
//   - dev/test:   if unset, mint a per-process random secret. Signatures
//                 won't survive a restart, but they are never forgeable.
let cachedSessionSecret: string | undefined;

export function getSessionSecret(): string {
  if (cachedSessionSecret) return cachedSessionSecret;

  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) {
    cachedSessionSecret = fromEnv;
    return cachedSessionSecret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET environment variable is required but was not set.",
    );
  }

  cachedSessionSecret = crypto.randomBytes(32).toString("hex");
  logger.warn(
    "SESSION_SECRET is not set — using an ephemeral per-process secret (dev/test only). Set SESSION_SECRET for stable signatures.",
  );
  return cachedSessionSecret;
}

// Dedicated key for hashing IP addresses tied to pledges/martyr records.
// Prefer a separate salt so a SESSION_SECRET leak cannot de-anonymise IPs
// (key separation). Falls back to the session secret only if no dedicated
// salt is configured.
export function getIpHashKey(): string {
  const dedicated = process.env.PLEDGE_IP_SALT?.trim();
  if (dedicated) return dedicated;
  return getSessionSecret();
}
