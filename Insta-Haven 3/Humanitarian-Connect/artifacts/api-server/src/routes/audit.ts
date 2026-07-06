import { Router } from "express";
import { db, activityLogsTable, casesTable, usersTable } from "@workspace/db";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { requireAuth, requirePermission } from "../middlewares/auth.js";
import {
  pairReplacements,
  type ReplacementCandidate,
} from "../lib/documentReplacementPairing.js";

const router = Router();

router.get("/", requireAuth, requirePermission("audit:read"), async (req, res) => {
  const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? "100"), 10) || 100, 1), 500);
  // Fetch one extra row so we can cheaply detect whether the result was
  // truncated without issuing a separate COUNT query. We return exactly
  // `limit` rows to the caller and set `truncated: true` when we got more.
  const fetchLimit = limit + 1;
  // Optional ?action= filter narrows the result to a single action type so
  // admins can focus on (e.g.) only contact-visibility toggles. We trim and
  // cap the input so a malformed query string can't bypass our 100-char limit.
  // The value can also be a comma-separated list of action codes, in which
  // case rows matching ANY of the listed actions are returned. This powers
  // the "Migration failures" preset on the audit page, which needs to combine
  // both `migration_failure_resolved` and `migration_failure_unresolved` into
  // a single filter without forcing the admin to make two round trips.
  const rawAction = req.query.action;
  const actionFilter =
    typeof rawAction === "string" ? rawAction.trim().slice(0, 200) : "";
  const actionValues = actionFilter
    .split(",")
    .map((a) => a.trim())
    .filter((a) => a.length > 0);
  // Optional ?actorId= (preferred) / ?userId= (legacy alias) filter narrows
  // the result to entries whose `actorId` equals the supplied value. This is
  // used in two places:
  //   - the audit log dashboard, where admins want to scope the log to a
  //     single actor (e.g. "show me everything user X did") while
  //     investigating an incident, alongside the existing `action` filter;
  //   - the partner profile modal, where we want a per-user activity timeline
  //     (verification document additions/removals, reviewer note edits, etc).
  // For the events both callers care about, the user of interest is recorded
  // as `actorId`, so a single equality check is sufficient and we avoid
  // parsing the free-form `metadata` JSON blob in SQL. 64 chars covers UUIDs
  // comfortably. `actorId` wins when both are supplied so the new dashboard
  // filter is unambiguous.
  const rawActorId = req.query.actorId;
  const rawUserId = req.query.userId;
  const actorIdRaw =
    typeof rawActorId === "string" && rawActorId.trim().length > 0
      ? rawActorId
      : typeof rawUserId === "string"
        ? rawUserId
        : "";
  const actorIdFilter = actorIdRaw.trim().slice(0, 64);
  const conditions: SQL[] = [];
  if (actionValues.length === 1) {
    conditions.push(eq(activityLogsTable.action, actionValues[0]!));
  } else if (actionValues.length > 1) {
    conditions.push(inArray(activityLogsTable.action, actionValues));
  }
  if (actorIdFilter.length > 0) {
    conditions.push(eq(activityLogsTable.actorId, actorIdFilter));
  }
  const rawRows = await db
    .select({
      id: activityLogsTable.id,
      caseId: activityLogsTable.caseId,
      action: activityLogsTable.action,
      description: activityLogsTable.description,
      actorId: activityLogsTable.actorId,
      actorName: activityLogsTable.actorName,
      metadata: activityLogsTable.metadata,
      createdAt: activityLogsTable.createdAt,
      actorIsActive: usersTable.isActive,
    })
    .from(activityLogsTable)
    .leftJoin(usersTable, eq(usersTable.id, activityLogsTable.actorId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(fetchLimit);
  const truncated = rawRows.length > limit;
  const rows = truncated ? rawRows.slice(0, limit) : rawRows;

  // Walk the metadata of every row and collect the partner ids that the
  // action was about (targetUserId for admin-initiated events,
  // partnerId for self-service partner doc events). We then look those
  // partners up in a single batched query so the audit log can show the
  // partner's organization/name as a clickable handle next to each row,
  // rather than forcing admins to copy a UUID out of stringified metadata.
  const targetIds = new Set<string>();
  const targetIdByRow = new Map<string, string>();
  // Same JSON metadata walk also captures the file URL/filename/timestamp
  // for verification_document_added / verification_document_removed entries
  // so we can run the same renewal-pairing heuristic the dashboard widget
  // uses (see `lib/documentReplacementPairing.ts`). Rows that get matched
  // up by the heuristic get cross-link metadata in the response so the UI
  // can render a "Replaced by ..." / "Replaces ..." badge between them.
  type DocCandidate = ReplacementCandidate & {
    rowId: string;
    partnerId: string;
  };
  const addedByPartner = new Map<string, DocCandidate[]>();
  const removedByPartner = new Map<string, DocCandidate[]>();
  for (const r of rows) {
    if (!r.metadata) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(r.metadata);
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== "object") continue;
    const m = parsed as {
      targetUserId?: unknown;
      partnerId?: unknown;
      url?: unknown;
      removed?: unknown;
      filename?: unknown;
      removedFilename?: unknown;
    };
    const candidate =
      typeof m.targetUserId === "string" && m.targetUserId
        ? m.targetUserId
        : typeof m.partnerId === "string" && m.partnerId
          ? m.partnerId
          : null;
    if (candidate) {
      targetIds.add(candidate);
      targetIdByRow.set(r.id, candidate);
    }
    // Only collect doc-pairing candidates when we know which partner the
    // event belongs to — otherwise we'd risk pairing files belonging to
    // different partners just because their timestamps happen to overlap.
    if (!candidate) continue;
    if (r.action === "verification_document_added") {
      const url = typeof m.url === "string" ? m.url : null;
      const filename = typeof m.filename === "string" ? m.filename : null;
      const list = addedByPartner.get(candidate) ?? [];
      list.push({
        rowId: r.id,
        partnerId: candidate,
        url,
        filename,
        at: new Date(r.createdAt).toISOString(),
      });
      addedByPartner.set(candidate, list);
    } else if (r.action === "verification_document_removed") {
      const removedUrl = typeof m.removed === "string" ? m.removed : null;
      const removedFilename =
        typeof m.removedFilename === "string"
          ? m.removedFilename
          : removedUrl
            ? removedUrl.split("/").filter(Boolean).pop() ?? null
            : null;
      const list = removedByPartner.get(candidate) ?? [];
      list.push({
        rowId: r.id,
        partnerId: candidate,
        url: removedUrl,
        filename: removedFilename,
        at: new Date(r.createdAt).toISOString(),
      });
      removedByPartner.set(candidate, list);
    }
  }

  const targets = targetIds.size
    ? await db
        .select({
          id: usersTable.id,
          name: usersTable.name,
          email: usersTable.email,
          organizationName: usersTable.organizationName,
          partnerType: usersTable.partnerType,
        })
        .from(usersTable)
        .where(inArray(usersTable.id, [...targetIds]))
    : [];
  const targetById = new Map(targets.map((t) => [t.id, t] as const));

  // Same idea for the case-targeted entries: rows like notes, status changes,
  // assignments, AI auditor summaries carry a `caseId` (= the case PK uuid)
  // on the audit row itself. Look those cases up in a single batched query so
  // the UI can render a clickable case handle (short id + beneficiary name)
  // next to each row, mirroring the partner-handle UX, instead of forcing
  // admins to leave the page to figure out which case the entry is about.
  const caseIds = new Set<string>();
  for (const r of rows) {
    if (r.caseId) caseIds.add(r.caseId);
  }
  const cases = caseIds.size
    ? await db
        .select({
          id: casesTable.id,
          caseId: casesTable.caseId,
          fullName: casesTable.fullName,
        })
        .from(casesTable)
        .where(inArray(casesTable.id, [...caseIds]))
    : [];
  const caseById = new Map(cases.map((c) => [c.id, c] as const));

  // Run the pairing heuristic per partner, then translate the (addedIndex,
  // removedIndex) result back into row-id pointers so the frontend can use
  // them as deep-link anchors (`#audit-row-<id>`).
  type PairLink = {
    pairId: string;
    reason: "filename" | "extension";
    counterpartRowId: string;
    counterpartFilename: string | null;
    counterpartCreatedAt: string;
  };
  // Keyed by row id. `replacesByRowId` is populated for "added" rows — the
  // newly added file _replaces_ the removed file the link points to.
  // `replacedByByRowId` is populated for "removed" rows — the removed file
  // was _replaced by_ the added file the link points to.
  const replacesByRowId = new Map<string, PairLink>();
  const replacedByByRowId = new Map<string, PairLink>();
  for (const partnerId of new Set([
    ...addedByPartner.keys(),
    ...removedByPartner.keys(),
  ])) {
    const added = addedByPartner.get(partnerId) ?? [];
    const removed = removedByPartner.get(partnerId) ?? [];
    if (added.length === 0 || removed.length === 0) continue;
    const pairs = pairReplacements(added, removed);
    for (const p of pairs) {
      const a = added[p.addedIndex]!;
      const r = removed[p.removedIndex]!;
      replacesByRowId.set(a.rowId, {
        pairId: p.pairId,
        reason: p.reason,
        counterpartRowId: r.rowId,
        counterpartFilename: r.filename,
        counterpartCreatedAt: r.at,
      });
      replacedByByRowId.set(r.rowId, {
        pairId: p.pairId,
        reason: p.reason,
        counterpartRowId: a.rowId,
        counterpartFilename: a.filename,
        counterpartCreatedAt: a.at,
      });
    }
  }

  const enriched = rows.map((r) => {
    const targetId = targetIdByRow.get(r.id) ?? null;
    const t = targetId ? targetById.get(targetId) ?? null : null;
    const c = r.caseId ? caseById.get(r.caseId) ?? null : null;
    const replacement =
      replacesByRowId.get(r.id) ?? replacedByByRowId.get(r.id) ?? null;
    const direction: "replaces" | "replacedBy" | null = replacement
      ? replacesByRowId.has(r.id)
        ? "replaces"
        : "replacedBy"
      : null;
    return {
      ...r,
      targetUserId: targetId,
      targetName: t?.name ?? null,
      targetEmail: t?.email ?? null,
      targetOrganizationName: t?.organizationName ?? null,
      targetPartnerType: t?.partnerType ?? null,
      caseShortId: c?.caseId ?? null,
      caseLabel: c?.fullName ?? null,
      replacementPairId: replacement?.pairId ?? null,
      replacementReason: replacement?.reason ?? null,
      replacementDirection: direction,
      replacementCounterpartRowId: replacement?.counterpartRowId ?? null,
      replacementCounterpartFilename: replacement?.counterpartFilename ?? null,
      replacementCounterpartCreatedAt:
        replacement?.counterpartCreatedAt ?? null,
    };
  });

  res.json({ rows: enriched, truncated });
});

export default router;
