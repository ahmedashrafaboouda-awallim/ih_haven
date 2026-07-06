import { Router } from "express";
import { db, casesTable, respondersTable, activityLogsTable } from "@workspace/db";
import { eq, sql, desc } from "drizzle-orm";
import { requireAuth, requirePermission } from "../middlewares/auth.js";

const router = Router();

router.get("/summary", requireAuth, requirePermission("dashboard:read"), async (req, res) => {
  const [
    totalCases,
    newCases,
    criticalCases,
    underReview,
    assigned,
    resolved,
    totalResponders,
    activeResponders,
    todaySubmissions,
    selfDeactivated30d,
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(casesTable),
    db.select({ count: sql<number>`count(*)` }).from(casesTable).where(eq(casesTable.status, "new")),
    db.select({ count: sql<number>`count(*)` }).from(casesTable).where(eq(casesTable.priorityLevel, "critical")),
    db.select({ count: sql<number>`count(*)` }).from(casesTable).where(eq(casesTable.status, "under_review")),
    db.select({ count: sql<number>`count(*)` }).from(casesTable).where(eq(casesTable.status, "assigned")),
    db.select({ count: sql<number>`count(*)` }).from(casesTable).where(eq(casesTable.status, "resolved")),
    db.select({ count: sql<number>`count(*)` }).from(respondersTable),
    db.select({ count: sql<number>`count(*)` }).from(respondersTable).where(eq(respondersTable.isActive, true)),
    db.select({ count: sql<number>`count(*)` }).from(casesTable).where(
      // Sargable equivalent of `date_trunc('day', created_at) = date_trunc('day', now())`:
      // a half-open range over the raw column lets the planner use
      // cases_created_at_idx instead of wrapping the indexed column in date_trunc.
      // Identical result set — every row whose created_at falls on today.
      sql`created_at >= date_trunc('day', now()) AND created_at < date_trunc('day', now()) + interval '1 day'`
    ),
    db.execute(sql`
      WITH latest_self_toggle AS (
        SELECT DISTINCT ON ((metadata::jsonb)->>'responderId')
          (metadata::jsonb)->>'responderId' AS responder_id,
          action,
          created_at
        FROM activity_logs
        WHERE action IN ('responder_self_deactivated', 'responder_self_reactivated')
        ORDER BY (metadata::jsonb)->>'responderId', created_at DESC
      )
      SELECT COUNT(*) AS count
      FROM responders r
      JOIN latest_self_toggle l ON l.responder_id = r.id
      WHERE r.is_active = false
        AND l.action = 'responder_self_deactivated'
        AND l.created_at >= now() - interval '30 days'
    `),
  ]);

  res.json({
    totalCases: Number(totalCases[0]?.count ?? 0),
    newCases: Number(newCases[0]?.count ?? 0),
    criticalCases: Number(criticalCases[0]?.count ?? 0),
    underReview: Number(underReview[0]?.count ?? 0),
    assigned: Number(assigned[0]?.count ?? 0),
    resolved: Number(resolved[0]?.count ?? 0),
    totalResponders: Number(totalResponders[0]?.count ?? 0),
    activeResponders: Number(activeResponders[0]?.count ?? 0),
    selfDeactivated30d: Number((selfDeactivated30d.rows[0] as { count?: number | string } | undefined)?.count ?? 0),
    todaySubmissions: Number(todaySubmissions[0]?.count ?? 0),
  });
});

router.get("/recent-activity", requireAuth, requirePermission("audit:read"), async (req, res) => {
  const limitNum = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || "10") || 10));
  const logs = await db.select().from(activityLogsTable).orderBy(desc(activityLogsTable.createdAt)).limit(limitNum);
  res.json(logs);
});

router.get("/priority-breakdown", requireAuth, requirePermission("dashboard:read"), async (req, res) => {
  const rows = await db
    .select({ level: casesTable.priorityLevel, count: sql<number>`count(*)` })
    .from(casesTable)
    .groupBy(casesTable.priorityLevel);

  const breakdown = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const row of rows) {
    const level = row.level as keyof typeof breakdown;
    if (level in breakdown) {
      breakdown[level] = Number(row.count);
    }
  }
  res.json(breakdown);
});

router.get("/need-type-breakdown", requireAuth, requirePermission("dashboard:read"), async (req, res) => {
  // JS→SQL mapping (audit rank 29 perf fix): the previous JS loaded every case's
  // need_types column, JSON.parsed each into a string[], and incremented a counter
  // per element across ALL cases (no status filter), then emitted
  // [{ needType, count }] sorted by count DESC. Mirror that exactly in SQL using
  // the same jsonb_array_elements_text unnest pattern as routes/public-stats.ts:
  //   - one output row per (needType) bucket, count = number of elements matching
  //   - elements that repeat within a single case's array ARE double-counted (the
  //     JS `for (const t of types)` loop did too — jsonb_array_elements_text yields
  //     one row per array element including duplicates, so this matches).
  //   - NO status filter (the JS counted every case unconditionally).
  //   - count DESC ordering preserved; secondary `need_type ASC` makes ties
  //     deterministic (the JS left equal-count ties in Object.entries insertion
  //     order, which is not semantically meaningful for this breakdown).
  // Empty table -> zero rows -> [] (same zero-shape as the JS empty-counts map).
  const rows = await db.execute(sql`
    SELECT nt AS need_type, COUNT(*)::bigint AS c
    FROM cases
    CROSS JOIN LATERAL jsonb_array_elements_text(need_types::jsonb) AS nt
    GROUP BY nt
    ORDER BY c DESC, nt ASC
  `);
  const result = rows.rows.map((r) => {
    const x = r as { need_type: string; c: string };
    return { needType: x.need_type, count: Number(x.c) };
  });
  res.json(result);
});

export default router;
