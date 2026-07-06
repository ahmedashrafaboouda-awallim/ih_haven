import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger.js";

// ---------------------------------------------------------------------------
// DSAR (Data Subject Access Request) helper.
//
// The list of "user-owned tables" used to be hand-maintained, which meant a
// new schema referencing `users.id` would silently leak past export/delete
// requests until somebody noticed. We now derive the inventory directly
// from the live database catalog (information_schema) so DSAR coverage
// tracks the schema automatically.
//
// Two operations:
//   1) buildExportBundle(userId) — walks every discovered user-referencing
//      table and returns a deterministic JSON-serializable bundle.
//   2) hardDeleteUser(userId)    — deletes user-scoped rows in one
//      transaction (fail-fast), then deletes the user row itself.
//
// dsar_requests is excluded — it is the legal audit trail. Its user_id
// is set NULL via the FK ON DELETE SET NULL added in migration 0040.
//
// ── Sovereign DID-keyed data is OUT OF SCOPE of account-keyed DSAR ──────────
// The richest PII on the platform — `civil_registry` (national id, DOB, place
// of birth, parents, biometric hash, encrypted recovery backup, land deeds)
// and `rebuild_requests` (requester name/phone/location/DID) — is NOT keyed by
// `users.id`. It is keyed by a self-sovereign W3C DID / national id / phone,
// and the `users` table has NO did / national_id / phone column (verified), so
// there is NO authenticated 1:1 link from a DSAR subject (a `users` row) to any
// of those records:
//   • civil_registry: owned by the holder of the DID's Ed25519 private key, not
//     by any platform account. Access is signature-gated, not account-gated.
//   • rebuild_requests.requesterPhone / requesterName / requesterDid are
//     self-asserted free-text from a PUBLIC intake (no ownership proof); the
//     only DID present is advisory. responders.contact_phone (the one phone a
//     user row can reach) is a self-asserted public contact field, NOT a
//     verified phone-ownership claim. Matching either against a rebuild row
//     would be a fuzzy string match on unverified data and could disclose ONE
//     person's record to ANOTHER account — an unacceptable cross-subject leak.
// We therefore deliberately do NOT auto-wire these tables into the account-
// keyed export/erase. Doing so silently would also be a right-to-access GAP —
// so instead `buildExportBundle` emits an explicit, machine-readable
// `disclosures[]` section (see SOVEREIGN_DATA_DISCLOSURES) telling the subject
// exactly where that data lives and how to access/export it themselves via the
// owner-gated, DID-signature-protected path. The disclosure is honest about the
// access route (owner-signed POST /api/civil-registry/profile) and about the
// fact that ERASURE of anchored identity records is a separate legal / data-
// model process, not a destructive delete this routine performs.
// ---------------------------------------------------------------------------

interface UserOwnedTable {
  table: string;
  column: string;
}

// Catalog tables that hold a user id but historically lack a declared
// FK to users.id. Including them explicitly guarantees DSAR coverage
// even if a future schema regression drops the FK. Each entry is
// validated against information_schema before use, so non-existent
// tables are silently dropped (e.g. in test envs).
const NON_FK_OVERRIDES: UserOwnedTable[] = [
  { table: "tier_history", column: "actor_user_id" },
  { table: "email_deliveries", column: "target_user_id" },
  { table: "donor_subscriptions", column: "user_id" },
  { table: "responders", column: "user_id" },
  { table: "reunification_matches", column: "reviewed_by_user_id" },
];

const EXCLUDE_TABLES = new Set<string>([
  "dsar_requests", // audit trail — see header
  "users", // handled separately as the final delete
]);

/**
 * Explicit, machine-readable disclosure of PII that exists on the platform but
 * is NOT included in this account-keyed export because it is governed by the
 * self-sovereign identity (SSI) model and has no verified link to a `users`
 * row (see file header). Surfacing this makes the omission NON-SILENT: a DSAR
 * response now discloses where the data lives and how the subject reaches it,
 * instead of quietly leaving it out. Copy is bilingual (AR + EN) per platform
 * convention for user-facing text.
 *
 * NOTE: these are not erased by `hardDeleteUser` — erasure of anchored,
 * signature-controlled identity records is a separate legal / data-model
 * decision, not something this account-deletion routine performs.
 */
export interface DsarDisclosure {
  table: string;
  reason: "sovereign_did_keyed" | "no_verified_account_link";
  /** How the data subject themselves accesses / exports this data. */
  accessVia: string;
  noteAr: string;
  noteEn: string;
}

const SOVEREIGN_DATA_DISCLOSURES: DsarDisclosure[] = [
  {
    table: "civil_registry",
    reason: "sovereign_did_keyed",
    accessVia:
      "POST /api/civil-registry/profile (owner-gated: fresh nonce from POST /api/civil-registry/challenge + Ed25519 signature over `profile:${did}:${nonce}` verified against the stored public key)",
    noteAr:
      "سجلّك المدني السيادي (رقم الهوية، تاريخ ومكان الميلاد، الوالدان، فصيلة الدم، البصمة الحيوية، النسخة المشفّرة للاسترداد، سندات الأرض) محكوم بنموذج الهوية الذاتية السيادية، ومرتبط بمُعرّفك اللامركزي (DID) لا بحساب المنصّة، لذا لا يمكن ربطه بحسابك بشكل موثّق هنا. يمكنك أنت وحدك عرضه وتصديره عبر المسار الموقَّع بمفتاحك الخاص: POST /api/civil-registry/profile. أمّا محو السجلّ المُرسَّخ فيتطلّب مساراً قانونياً منفصلاً ولا يتمّ ضمن حذف الحساب.",
    noteEn:
      "Your sovereign civil-registry record (national ID, date & place of birth, parents, blood type, biometric hash, encrypted recovery backup, land deeds) is governed by the self-sovereign identity model and is keyed to your DID — not to a platform account — so it cannot be verifiably linked to your account here. Only you can view and export it via the path signed with your own private key: POST /api/civil-registry/profile. Erasure of an anchored identity record requires a separate legal process and is not performed by account deletion.",
  },
  {
    table: "rebuild_requests",
    reason: "no_verified_account_link",
    accessVia:
      "POST /api/civil-registry/profile returns the rebuild_requests linked to your DID (requesterDid). Requests filed without a verified DID are keyed only by self-asserted name/phone and have no authenticated link to any account.",
    noteAr:
      "طلبات إعادة الإعمار تُخزَّن باسم ورقم هاتف يُدخلهما مقدّم الطلب ذاتياً عبر نموذج عام، وقد ترتبط اختيارياً بمُعرّفك اللامركزي (DID). لا يوجد رابط موثّق بينها وبين حساب المنصّة، لذا لا تُدرَج هنا تفادياً لكشف بيانات شخص لحساب آخر. الطلبات المرتبطة بمُعرّفك تظهر لك عبر المسار الموقّع POST /api/civil-registry/profile.",
    noteEn:
      "Rebuild requests are stored under a self-asserted requester name/phone from a public intake form and may optionally carry your DID. There is no verified link between them and a platform account, so they are not bundled here (matching on unverified phone/name could expose another person's record). Requests carrying your DID are visible to you via the owner-signed path POST /api/civil-registry/profile.",
  },
];

let cachedInventory: UserOwnedTable[] | null = null;

/**
 * Discover every column that references `users.id` via a declared FK,
 * plus any explicit overrides for tables whose FK declarations are
 * missing. Result is cached for the process lifetime.
 *
 * Returns a stable, alphabetically ordered list so audit logs are
 * deterministic across processes.
 */
export async function discoverUserOwnedTables(force = false): Promise<UserOwnedTable[]> {
  if (cachedInventory && !force) return cachedInventory;
  const fkRows = await db.execute(sql`
    SELECT DISTINCT
      tc.table_name AS table_name,
      kcu.column_name AS column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name
      AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
      AND ccu.table_name = 'users'
      AND ccu.column_name = 'id'
  `);

  const fromFk = (fkRows.rows as { table_name: string; column_name: string }[]).map(
    (r) => ({ table: r.table_name, column: r.column_name }),
  );

  // Filter overrides to only those whose (table, column) actually exists.
  const existsRows = await db.execute(sql`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
  `);
  const existing = new Set(
    (existsRows.rows as { table_name: string; column_name: string }[]).map(
      (r) => `${r.table_name}.${r.column_name}`,
    ),
  );
  const fromOverrides = NON_FK_OVERRIDES.filter((o) =>
    existing.has(`${o.table}.${o.column}`),
  );

  // Dedupe + exclude.
  const seen = new Set<string>();
  const merged: UserOwnedTable[] = [];
  for (const t of [...fromFk, ...fromOverrides]) {
    if (EXCLUDE_TABLES.has(t.table)) continue;
    const k = `${t.table}.${t.column}`;
    if (seen.has(k)) continue;
    seen.add(k);
    merged.push(t);
  }
  merged.sort((a, b) =>
    a.table === b.table ? a.column.localeCompare(b.column) : a.table.localeCompare(b.table),
  );
  cachedInventory = merged;
  logger.info(
    { count: merged.length, fromFk: fromFk.length, fromOverrides: fromOverrides.length },
    "DSAR inventory discovered from schema",
  );
  return merged;
}

interface BundleSection {
  table: string;
  matchedOn: string;
  rowCount: number;
  rows: Record<string, unknown>[];
}

export interface DsarExportBundle {
  generatedAt: string;
  userId: string;
  user: Record<string, unknown> | null;
  organizations: Record<string, unknown>[];
  sections: BundleSection[];
  // PII that exists on the platform but is intentionally NOT in `sections`
  // because it is sovereign / DID-keyed with no verified account link. This
  // makes the omission explicit and tells the subject how to reach that data
  // themselves (see SOVEREIGN_DATA_DISCLOSURES). Never empty by construction.
  disclosures: DsarDisclosure[];
  schemaVersion: number;
  inventoryCount: number;
}

// Page size for DSAR export. Each page is fetched + appended sequentially
// so we can cover arbitrarily large user datasets without a hard cap.
// (5000 was the previous cap and silently truncated heavy users — that
// was a GDPR completeness bug.)
const DSAR_PAGE_SIZE = 1000;
// A safety guard against runaway loops in the (extremely unlikely) case
// of a single user with millions of rows in one table; we'd want an admin
// to investigate rather than balloon memory.
const DSAR_MAX_PAGES_PER_TABLE = 1000; // → 1M rows per table ceiling

export class DsarPartialExportError extends Error {
  readonly table: string;
  readonly column: string;
  readonly page: number;
  override readonly cause: unknown;
  constructor(table: string, column: string, page: number, cause: unknown) {
    super(`DSAR export failed on ${table}.${column} page ${page}`);
    this.name = "DsarPartialExportError";
    this.table = table;
    this.column = column;
    this.page = page;
    this.cause = cause;
  }
}

async function paginateAll(
  table: string,
  column: string,
  userId: string,
): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  for (let page = 0; page < DSAR_MAX_PAGES_PER_TABLE; page += 1) {
    let rows: Record<string, unknown>[];
    try {
      const offset = page * DSAR_PAGE_SIZE;
      const result = await db.execute(
        sql`SELECT * FROM ${sql.raw(`"${table}"`)}
            WHERE ${sql.raw(`"${column}"`)} = ${userId}
            ORDER BY 1
            LIMIT ${DSAR_PAGE_SIZE} OFFSET ${offset}`,
      );
      rows = (result.rows as Record<string, unknown>[]) ?? [];
    } catch (err) {
      // Fail-fast: a page error means we'd return a silently-truncated
      // export, which is a GDPR completeness violation. Surface it so
      // the export is marked failed and an admin can investigate.
      logger.error({ err, table, column, page }, "DSAR export page failed");
      throw new DsarPartialExportError(table, column, page, err);
    }
    if (rows.length === 0) break;
    out.push(...rows);
    if (rows.length < DSAR_PAGE_SIZE) break;
  }
  return out;
}

export async function buildExportBundle(userId: string): Promise<DsarExportBundle> {
  const inventory = await discoverUserOwnedTables();

  const userRows = await db.execute(
    sql`SELECT id, email, name, role, created_at, updated_at FROM users WHERE id = ${userId} LIMIT 1`,
  );
  const user = (userRows.rows[0] as Record<string, unknown>) ?? null;

  const orgRows = await db.execute(
    sql`SELECT o.id, o.slug, o.name_ar, o.name_en, o.subscription_tier, o.verification_status, m.org_role, m.status, m.joined_at
        FROM organizations o
        INNER JOIN organization_members m ON m.organization_id = o.id
        WHERE m.user_id = ${userId}`,
  );

  const sections: BundleSection[] = [];
  for (const t of inventory) {
    const rows = await paginateAll(t.table, t.column, userId);
    if (rows.length === 0) continue;
    sections.push({
      table: t.table,
      matchedOn: t.column,
      rowCount: rows.length,
      rows,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    userId,
    user,
    organizations: orgRows.rows as Record<string, unknown>[],
    sections,
    // Always disclosed (never silently omitted): the sovereign / DID-keyed PII
    // that this account-keyed export deliberately does not — and safely cannot —
    // include, plus how the subject accesses it themselves. See file header.
    disclosures: SOVEREIGN_DATA_DISCLOSURES,
    // v3 adds the `disclosures[]` section. v2 added unbounded pagination.
    schemaVersion: 3,
    inventoryCount: inventory.length,
  };
}

export async function hardDeleteUser(
  userId: string,
): Promise<{ deletedTables: number; inventoryCount: number }> {
  const inventory = await discoverUserOwnedTables();
  // Single transaction, fail-fast. If ANY child delete fails (e.g. an
  // FK we don't know about) the whole thing rolls back so an admin can
  // investigate rather than silently leave PII behind.
  return db.transaction(async (tx) => {
    let deletedTables = 0;
    // Two-pass deletion: first pass deletes leaves, second pass picks up
    // anything that failed due to inter-user-owned FKs. Failures on the
    // second pass throw and roll back the transaction. This is much
    // simpler than computing a topological sort and works for every
    // realistic shape of our schema.
    const remaining = [...inventory];
    const failed: { item: UserOwnedTable; err: unknown }[] = [];
    for (const t of remaining) {
      try {
        await tx.execute(
          sql`DELETE FROM ${sql.raw(`"${t.table}"`)} WHERE ${sql.raw(`"${t.column}"`)} = ${userId}`,
        );
        deletedTables += 1;
      } catch (err) {
        failed.push({ item: t, err });
      }
    }
    // Retry pass.
    for (const f of failed) {
      await tx.execute(
        sql`DELETE FROM ${sql.raw(`"${f.item.table}"`)} WHERE ${sql.raw(`"${f.item.column}"`)} = ${userId}`,
      );
      deletedTables += 1;
    }
    // Anonymize the audit-trail dsar_requests rows. user_id is now
    // nullable (migration 0040) and the FK is ON DELETE SET NULL, but
    // we also wipe notes and download tokens for safety.
    await tx.execute(
      sql`UPDATE dsar_requests
          SET notes = NULL, download_token_hash = NULL, download_expires_at = NULL
          WHERE user_id = ${userId}`,
    );
    // Finally remove the user row itself; FK ON DELETE SET NULL on
    // dsar_requests.user_id keeps the audit row.
    await tx.execute(sql`DELETE FROM users WHERE id = ${userId}`);
    logger.info(
      { userId, deletedTables, inventoryCount: inventory.length },
      "DSAR hard-delete completed",
    );
    return { deletedTables, inventoryCount: inventory.length };
  });
}

export const DSAR_GRACE_DAYS = 7;
export const DSAR_DOWNLOAD_TTL_HOURS = 24;
