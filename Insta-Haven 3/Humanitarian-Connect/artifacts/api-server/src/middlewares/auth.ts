import type { Request, Response, NextFunction } from "express";
import crypto from "node:crypto";
import { getUserFromToken } from "../lib/auth.js";
import { hasPermission, type Permission } from "../lib/rbac.js";
import {
  db,
  orgApiKeysTable,
  usersTable,
  organizationMembersTable,
  organizationsTable,
  type User,
  type UserRole
} from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { logger } from "../lib/logger.js";

export type AuthedRequest = Request & { user: User; sessionToken: string; apiKeyScope?: "admin" | "read_only" };

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const apiKeyHeader = req.headers["x-api-key"];
  
  if (apiKeyHeader && typeof apiKeyHeader === "string") {
    try {
      const hash = crypto.createHash("sha256").update(apiKeyHeader).digest("hex");
      const [keyRecord] = await db
        .select()
        .from(orgApiKeysTable)
        .where(eq(orgApiKeysTable.tokenHash, hash))
        .limit(1);

      if (!keyRecord || !keyRecord.isActive) {
        res.status(401).json({ error: "Unauthorized", message: "Invalid or inactive API key" });
        return;
      }
      if (keyRecord.expiresAt && keyRecord.expiresAt < new Date()) {
        res.status(401).json({ error: "Unauthorized", message: "API key has expired" });
        return;
      }

      const [org] = await db
        .select()
        .from(organizationsTable)
        .where(eq(organizationsTable.id, keyRecord.organizationId))
        .limit(1);

      if (!org) {
        res.status(401).json({ error: "Unauthorized", message: "Associated organization not found" });
        return;
      }

      const sysHash = crypto.createHash("md5").update(org.id).digest("hex");
      const systemUserId = `${sysHash.slice(0, 8)}-${sysHash.slice(8, 12)}-${sysHash.slice(12, 16)}-${sysHash.slice(16, 20)}-${sysHash.slice(20)}`;
      let [user] = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, systemUserId))
        .limit(1);

      if (!user) {
        const systemEmail = `system-org-${org.id.slice(0, 8)}@rahmacare.local`.toLowerCase();
        await db.insert(usersTable).values({
          id: systemUserId,
          email: systemEmail,
          passwordHash: "API_KEY_ONLY_PASSWORD_HASH_PLACEHOLDER",
          name: `${org.nameEn || org.nameAr || org.slug} System User`,
          role: "org_admin",
          isActive: true,
          mustChangePassword: false,
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
          organizationName: org.nameEn || org.nameAr || org.slug,
          partnerType: null,
          verificationStatus: "approved",
          verificationDocuments: "[]",
          verificationNotes: "Automatically created for API key integration.",
          reviewedById: null,
          reviewedAt: null,
          preferredLanguage: "en",
          notificationPreferences: "{}",
        }).onConflictDoNothing();

        const [fetchedUser] = await db
          .select()
          .from(usersTable)
          .where(eq(usersTable.id, systemUserId))
          .limit(1);
        user = fetchedUser;
      }

      const [membership] = await db
        .select()
        .from(organizationMembersTable)
        .where(
          and(
            eq(organizationMembersTable.organizationId, org.id),
            eq(organizationMembersTable.userId, systemUserId),
          )
        )
        .limit(1);

      if (!membership) {
        await db.insert(organizationMembersTable).values({
          id: crypto.randomUUID(),
          organizationId: org.id,
          userId: systemUserId,
          orgRole: "org_admin",
          status: "active",
          invitedById: null,
          joinedAt: new Date(),
          updatedAt: new Date(),
        }).onConflictDoNothing();
      }

      // Update lastUsedAt for the API key in the background
      db.update(orgApiKeysTable)
        .set({ lastUsedAt: new Date() })
        .where(eq(orgApiKeysTable.id, keyRecord.id))
        .catch((err) => logger.error({ err }, "Failed to update API key lastUsedAt"));

      // Apply the key's RBAC scope. The persisted system user + membership rows
      // are SHARED across every key for this org (deterministic systemUserId), so
      // we must NOT mutate them per-key. Instead we mint a per-request copy of the
      // user whose `role` reflects the key's scope:
      //   - scope 'admin' (default, every legacy key): keep role 'org_admin' as-is
      //     so existing behavior is byte-for-byte unchanged.
      //   - scope 'read_only': downgrade the request user's role to 'auditor', a
      //     read-only role whose ROLE_PERMISSIONS grants only *:read (no
      //     *:update/*:write/content:write). This composes with the existing
      //     requirePermission (denies all writes) and requireRole (auditor is not
      //     in any "super_admin"/"org_admin" write gate), so a read_only key
      //     cannot perform any write/update/delete via the permission-gated routes.
      const scopedUser =
        keyRecord.scope === "read_only"
          ? ({ ...user!, role: "auditor" as UserRole } satisfies User)
          : user!;

      (req as AuthedRequest).user = scopedUser;
      (req as AuthedRequest).sessionToken = `api-key-${keyRecord.id}`;
      // Expose the key scope so non-RBAC gates (e.g. org-management's
      // ensureCanManage, which checks the shared system-user's org membership
      // rather than user.role) can also deny writes for a read_only key.
      const apiKeyScope = keyRecord.scope === "read_only" ? "read_only" : "admin";
      (req as AuthedRequest).apiKeyScope = apiKeyScope;

      // Server-wide read_only chokepoint. Every org-scoped router other than
      // org-management authorizes writes off the SHARED system-user's
      // org_admin membership (isOrgAdmin/isOrgMember) rather than user.role,
      // so the role->'auditor' downgrade above is not enough on its own.
      // Reject any non-idempotent (state-changing) method here, BEFORE the
      // request ever reaches a router, so a read_only key cannot write on ANY
      // route. Idempotent reads (GET/HEAD/OPTIONS) still pass; the
      // role->'auditor' downgrade + apiKeyScope above remain as
      // defense-in-depth. Admin-scope keys are unaffected.
      if (apiKeyScope === "read_only") {
        const method = req.method.toUpperCase();
        if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
          res.status(403).json({
            error: "Forbidden",
            message:
              "This API key is read-only and cannot perform write operations. / مفتاح الواجهة هذا للقراءة فقط ولا يمكنه تنفيذ عمليات الكتابة.",
          });
          return;
        }
      }
      return next();
    } catch (err) {
      logger.error({ err }, "API Key auth error");
      res.status(500).json({ error: "Internal Server Error", message: "Failed to authenticate API key" });
      return;
    }
  }

  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized", message: "Authentication required" });
    return;
  }
  const token = authHeader.slice(7);
  const user = await getUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: "Unauthorized", message: "Invalid or expired token" });
    return;
  }
  if (user.mustChangePassword && req.path !== "/change-password") {
    res.status(403).json({
      error: "PasswordChangeRequired",
      message: "You must change your password before continuing.",
      code: "must_change_password",
    });
    return;
  }
  (req as AuthedRequest).user = user;
  (req as AuthedRequest).sessionToken = token;
  next();
}

export function requireRole(...allowed: UserRole[]) {
  return function (req: Request, res: Response, next: NextFunction) {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ error: "Unauthorized", message: "Authentication required" });
      return;
    }
    if (!allowed.includes(user.role as UserRole)) {
      res.status(403).json({ error: "Forbidden", message: "Insufficient role for this action" });
      return;
    }
    next();
  };
}

export function requirePermission(permission: Permission) {
  return function (req: Request, res: Response, next: NextFunction) {
    const user = (req as AuthedRequest).user;
    if (!user) {
      res.status(401).json({ error: "Unauthorized", message: "Authentication required" });
      return;
    }
    if (!hasPermission(user.role, permission)) {
      res.status(403).json({ error: "Forbidden", message: "Insufficient permissions" });
      return;
    }
    next();
  };
}
