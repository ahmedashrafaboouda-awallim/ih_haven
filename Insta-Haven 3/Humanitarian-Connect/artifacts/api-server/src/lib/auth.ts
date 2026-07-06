import crypto from "crypto";
import { db, usersTable, sessionsTable } from "@workspace/db";
import { eq, lt } from "drizzle-orm";

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 1000 * 60 * 15; // 15 minutes

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hash] = storedHash.split(":");
  if (!salt || !hash) return false;
  const inputHash = crypto.scryptSync(password, salt, 64).toString("hex");
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(inputHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export async function createSession(
  userId: string,
  meta: { ip?: string; userAgent?: string } = {},
): Promise<string> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessionsTable).values({
    token,
    userId,
    expiresAt,
    ipAddress: meta.ip?.slice(0, 64) ?? null,
    userAgent: meta.userAgent?.slice(0, 512) ?? null,
  });
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(sessionsTable).where(eq(sessionsTable.token, token));
}

export async function deleteAllSessionsForUser(userId: string): Promise<void> {
  await db.delete(sessionsTable).where(eq(sessionsTable.userId, userId));
}

export async function getUserFromToken(token: string) {
  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.token, token)).limit(1);
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await deleteSession(token);
    return null;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, session.userId)).limit(1);
  if (!user || !user.isActive) return null;
  return user;
}

export async function purgeExpiredSessions(): Promise<void> {
  await db.delete(sessionsTable).where(lt(sessionsTable.expiresAt, new Date()));
}

export function isLockedOut(user: { lockedUntil: Date | null }): boolean {
  return !!(user.lockedUntil && user.lockedUntil.getTime() > Date.now());
}

export async function recordFailedLogin(
  userId: string,
  currentAttempts: number,
): Promise<{ locked: boolean; lockedUntil: Date | null }> {
  const next = currentAttempts + 1;
  const updates: Record<string, unknown> = {
    failedLoginAttempts: next,
    updatedAt: new Date(),
  };
  let locked = false;
  let lockedUntil: Date | null = null;
  if (next >= MAX_FAILED_ATTEMPTS) {
    lockedUntil = new Date(Date.now() + LOCKOUT_MS);
    updates.lockedUntil = lockedUntil;
    updates.failedLoginAttempts = 0;
    locked = true;
  }
  await db.update(usersTable).set(updates).where(eq(usersTable.id, userId));
  return { locked, lockedUntil };
}

export async function clearFailedLoginAndStampLogin(userId: string): Promise<void> {
  await db
    .update(usersTable)
    .set({
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(usersTable.id, userId));
}

export async function changeUserPassword(userId: string, newPassword: string): Promise<void> {
  await db
    .update(usersTable)
    .set({
      passwordHash: hashPassword(newPassword),
      mustChangePassword: false,
      updatedAt: new Date(),
    })
    .where(eq(usersTable.id, userId));
}

export const PASSWORD_POLICY = {
  minLength: 10,
  requireUpper: true,
  requireLower: true,
  requireNumber: true,
} as const;

export function validatePassword(pw: string): { ok: boolean; reason?: string } {
  if (pw.length < PASSWORD_POLICY.minLength) return { ok: false, reason: `Password must be at least ${PASSWORD_POLICY.minLength} characters.` };
  if (!/[A-Z]/.test(pw)) return { ok: false, reason: "Password must contain an uppercase letter." };
  if (!/[a-z]/.test(pw)) return { ok: false, reason: "Password must contain a lowercase letter." };
  if (!/[0-9]/.test(pw)) return { ok: false, reason: "Password must contain a number." };
  return { ok: true };
}
