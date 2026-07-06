import { createHash, randomBytes } from "node:crypto";

// 32 random bytes → ~43 URL-safe characters. Stored only as sha256 hex.
const TOKEN_BYTES = 32;

export function generateFeedbackToken(): { raw: string; hash: string } {
  const raw = randomBytes(TOKEN_BYTES).toString("base64url");
  const hash = hashFeedbackToken(raw);
  return { raw, hash };
}

export function hashFeedbackToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export const FEEDBACK_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
