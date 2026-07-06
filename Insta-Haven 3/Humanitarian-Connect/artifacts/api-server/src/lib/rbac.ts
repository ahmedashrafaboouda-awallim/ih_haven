import type { UserRole } from "@workspace/db";

export const ROLE_LABELS: Record<UserRole, { en: string; ar: string }> = {
  super_admin: { en: "Super Admin", ar: "مدير عام" },
  org_admin: { en: "Organization Admin", ar: "مدير المنظمة" },
  field_officer: { en: "Field Officer", ar: "مسؤول ميداني" },
  verifier: { en: "Verifier", ar: "محقّق" },
  donor_viewer: { en: "Donor / Funder Viewer", ar: "مُشاهد المانحين" },
  volunteer_coordinator: { en: "Volunteer Coordinator", ar: "منسّق المتطوّعين" },
  applicant: { en: "Applicant", ar: "مُتقدّم" },
  auditor: { en: "Auditor", ar: "مدقّق" },
  content_writer: { en: "Content Writer", ar: "كاتب المحتوى" },
};

export type Permission =
  | "cases:read"
  | "cases:update"
  | "responders:read"
  | "responders:write"
  | "assignments:read"
  | "assignments:write"
  | "users:read"
  | "users:write"
  | "partnerships:read"
  | "partnerships:write"
  | "audit:read"
  | "dashboard:read"
  | "diagnostics:read"
  | "diagnostics:write"
  | "content:write"
  | "tasks:read"
  | "tasks:write";

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  super_admin: [
    "cases:read", "cases:update",
    "responders:read", "responders:write",
    "assignments:read", "assignments:write",
    "users:read", "users:write",
    "partnerships:read", "partnerships:write",
    "audit:read", "dashboard:read",
    "diagnostics:read", "diagnostics:write",
    "content:write",
    "tasks:read", "tasks:write",
  ],
  org_admin: [
    "cases:read", "cases:update",
    "responders:read", "responders:write",
    "assignments:read", "assignments:write",
    "partnerships:read", "partnerships:write",
    "dashboard:read",
    "content:write",
    "tasks:read", "tasks:write",
  ],
  field_officer: [
    "cases:read", "cases:update",
    "responders:read",
    "assignments:read", "assignments:write",
    "dashboard:read",
    "tasks:read", "tasks:write",
  ],
  verifier: [
    "cases:read", "cases:update",
    "dashboard:read",
    "tasks:read",
  ],
  donor_viewer: [
    "cases:read",
    "dashboard:read",
  ],
  volunteer_coordinator: [
    "responders:read", "responders:write",
    "assignments:read", "assignments:write",
    "dashboard:read",
    "tasks:read", "tasks:write",
  ],
  applicant: [],
  auditor: [
    "cases:read",
    "responders:read",
    "assignments:read",
    "users:read",
    "partnerships:read",
    "audit:read",
    "dashboard:read",
    "tasks:read",
  ],
  content_writer: [
    "dashboard:read",
    "partnerships:read",
    "content:write",
    "tasks:read",
  ],
};

export function hasPermission(role: string, permission: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role as UserRole];
  if (!perms) return false;
  return perms.includes(permission);
}

export function permissionsFor(role: string): Permission[] {
  return ROLE_PERMISSIONS[role as UserRole] ?? [];
}
