import crypto from "crypto";

export function generateId(): string {
  return crypto.randomUUID();
}

export function generateCaseId(): string {
  const year = new Date().getFullYear();
  const bytes = crypto.randomBytes(5);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let token = "";
  for (const byte of bytes) {
    token += chars[byte % chars.length];
  }
  return `RC-${year}-${token}`;
}
