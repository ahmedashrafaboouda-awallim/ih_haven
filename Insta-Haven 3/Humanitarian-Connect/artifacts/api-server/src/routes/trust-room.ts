import { Router } from "express";
import { db, activityLogsTable, martyrsTable, incidentsTable } from "@workspace/db";
import { desc, sql, gte } from "drizzle-orm";
import rateLimit from "express-rate-limit";

/**
 * Trust Room — public, read-only "credibility surface".
 *
 * The whole point of this endpoint is that anyone — a family, a donor, a
 * journalist, a UN reviewer — can hit a single URL and see exactly what
 * has been verified, what is pending, and what review actions have
 * happened recently, without an account and without leaking PII.
 *
 * What we expose:
 *  - verification.byStatus  — counts of martyrs & incidents per status
 *  - verification.actionsLast30d — categorized totals from activity_logs
 *  - verification.recentEvents — last N moderation events, PII-stripped:
 *      we keep `action` (a stable verb), `category`, and minute-rounded
 *      timestamp. We deliberately drop description, actorId, actorName,
 *      caseId, and metadata so a public viewer cannot pivot to a person.
 *  - boundaries — known operational limits, hand-curated and shipped in
 *    code so changes go through review (no "trust theater").
 *
 * What we never expose here: any free-form text from descriptions, any
 * actor identity, any subject identity, any IP, any geolocation.
 */

const router = Router();

const limiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

// Map raw activity_log.action verbs into a small set of public-facing
// categories. Anything not on this map is bucketed as "other" and its
// raw verb is still returned (so we are not silently censoring).
const ACTION_CATEGORY: Record<string, "verification" | "intake" | "moderation" | "system" | "ai_assist"> = {
  martyr_verified: "verification",
  martyr_rejected: "verification",
  incident_status_changed: "verification",
  case_submitted: "intake",
  incident_submitted: "intake",
  status_changed: "moderation",
  registration_submitted: "intake",
  note_added: "moderation",
  account_locked: "moderation",
  partner_doc_review_ack_cleanup: "moderation",
  abandoned_upload_cleanup: "moderation",
  ai_auditor_summary_generated: "ai_assist",
  ai_responder_match_generated: "ai_assist",
  ai_triage_generated: "ai_assist",
  ai_triage_applied: "ai_assist",
  ai_duplicate_check_generated: "ai_assist",
  migration_failure_resolved: "system",
  migration_failure_unresolved: "system",
  system_initialized: "system",
};

// Auth-noise actions are excluded entirely from the public surface.
const PUBLIC_EXCLUDED_ACTIONS = new Set<string>([
  "user_login",
  "user_logout",
  "password_changed",
  "email_change_requested",
  "email_change_confirmed",
  "email_change_revoked",
]);

// Hand-curated operational limits. Edits go through code review — that's
// the point: trust statements live in source, not in a CMS field anyone
// can quietly change.
const BOUNDARIES = [
  {
    id: "family-bridge-psi",
    surface: "Family Bridge",
    summary: {
      ar:
        "جِسر العائِلات يُطابِق العائِلات بِواسِطة بَصمة SHA-256 حَتميّة لِلأَسماء. هذا يُتيح المُطابَقة بِدون مُشارَكة الأَسماء معنا، لَكِنَّه لا يَحمي مِن مُهاجِم يُجَرِّب قائِمة أَسماء شائِعة. نَعمَل على تَحويلِه إلى تَقاطُع مَجموعات خاصّ كامِل.",
      en:
        "Family Bridge matches families using a deterministic SHA-256 fingerprint of names. This lets families match without us seeing names, but it does not stop an attacker from trying a list of common names. A real Private Set Intersection upgrade is on the roadmap.",
    },
  },
  {
    id: "voice-memorial-storage",
    surface: "Voice Memorial",
    summary: {
      ar:
        "التَّسجيل الصَّوتيّ نَفسُه مُخَزَّن بِشَكل دائم في تَخزين الكائِنات. الرابِط بَين الشَّهيد والتَّسجيل لا يَزال في ذاكِرة الخادِم وَيَنتَهي بَعد ٣٠ يَومًا أَو عِند إِعادة التَّشغيل. نَقل هذا الرابِط إِلى عَمود في قاعِدة البَيانات مَهَمَّة مُتابَعة.",
      en:
        "The audio file itself is in durable object storage. The link from a martyr to that audio currently lives in server memory and expires after 30 days or on restart. Moving the link into a database column is a tracked follow-up.",
    },
  },
  {
    id: "eyewitness-provenance",
    surface: "Verified Eyewitness",
    summary: {
      ar:
        "شارة الإِثبات تُؤَكِّد أَنّ المَلَفّ لَم يَتَغَيَّر بَعد التَّوقيع، وأَنّ مُحتَواه طُوبِق بِبَصمة SHA-256. لا تُؤَكِّد أَنّ المَشهَد حَدَث في المَكان أَو الزَّمَن المُدَّعى. مُراجِع بَشَريّ يَتَأَكَّد مِن ذَلِك يَدَوِيًّا قَبل تَغيير الحالة إِلى «مُوَثَّق».",
      en:
        "The provenance badge proves the file has not changed since signing and matches its SHA-256 fingerprint. It does not prove the event happened in the claimed place or time. A human reviewer confirms that before the status moves to 'verified'.",
    },
  },
  {
    id: "medical-bridge-relay",
    surface: "Medical Bridge",
    summary: {
      ar:
        "المُكالَمات نَظير-إِلى-نَظير عَبر WebRTC. الخادِم يُمَرِّر جَلسات الإِشارة فَقَط (SDP وICE). لا يَرى الفيديو، لا الصَّوت، ولا التَفريغ المُباشِر — التَفريغ يَنتَقِل في قَناة بَيانات بَين المُتَحَدِّثَين.",
      en:
        "Calls are peer-to-peer over WebRTC. Our server only relays SDP and ICE handshake messages. It never sees video, audio, or live captions — captions travel over a peer-to-peer data channel between the two participants.",
    },
  },
  {
    id: "incidents-pii",
    surface: "Public claims",
    summary: {
      ar:
        "حَزمة الإِثبات العامّة تَحتَوي على بَصمة المَلَفّ، تَوقيع التَّحَقُّق، وَوَقت اِلتِقاط مُقَرَّب لِلأَيّام. نَحذِف بَصمة الجِهاز (المُتَصَفِّح، اللُّغة، المِنطَقة الزَّمَنيّة) وَالإِحداثِيّات الدَّقيقة قَبل النَّشر.",
      en:
        "The public evidence bundle keeps the file fingerprint, signature, and a day-precision capture time. We strip device fingerprint (browser, languages, timezone) and precise GPS coordinates before publication.",
    },
  },
  {
    id: "data-handling",
    surface: "Data handling",
    summary: {
      ar:
        "نُخَزِّن: حالة التَّوثيق، طابِع زَمَنيّ لِلإِجراء، نَوع الإِجراء. لا نُخَزِّن في هذا السَّطح العامّ: أَسماء المُراجِعين، عَناوين IP، بَصَمات الأَجهِزة، أَو إِحداثِيّات دَقيقة.",
      en:
        "We store: verification status, action timestamp, and action type. We do NOT expose on this public surface: reviewer names, IP addresses, device fingerprints, or precise coordinates.",
    },
  },
] as const;

router.get("/snapshot", limiter, async (_req, res) => {
  try {
    // 1) Status counts (martyrs + incidents)
    const martyrStatusRows = await db
      .select({
        status: martyrsTable.verificationStatus,
        count: sql<number>`count(*)::int`,
      })
      .from(martyrsTable)
      .groupBy(martyrsTable.verificationStatus);
    const incidentStatusRows = await db
      .select({
        status: incidentsTable.status,
        count: sql<number>`count(*)::int`,
      })
      .from(incidentsTable)
      .groupBy(incidentsTable.status);

    // 2) Last 30-day action rollup (categorized)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const actionRows = await db
      .select({
        action: activityLogsTable.action,
        count: sql<number>`count(*)::int`,
      })
      .from(activityLogsTable)
      .where(gte(activityLogsTable.createdAt, thirtyDaysAgo))
      .groupBy(activityLogsTable.action);

    const byCategory: Record<string, number> = {
      verification: 0,
      intake: 0,
      moderation: 0,
      ai_assist: 0,
      system: 0,
      other: 0,
    };
    const byAction: Array<{ action: string; category: string; count: number }> = [];
    for (const r of actionRows) {
      if (PUBLIC_EXCLUDED_ACTIONS.has(r.action)) continue;
      const cat = ACTION_CATEGORY[r.action] ?? "other";
      byCategory[cat] = (byCategory[cat] ?? 0) + r.count;
      byAction.push({ action: r.action, category: cat, count: r.count });
    }
    byAction.sort((a, b) => b.count - a.count);

    // 3) Recent moderation events — last 30, PII-stripped, minute-rounded
    const recentRows = await db
      .select({
        action: activityLogsTable.action,
        createdAt: activityLogsTable.createdAt,
      })
      .from(activityLogsTable)
      .orderBy(desc(activityLogsTable.createdAt))
      .limit(80);
    const recentEvents = recentRows
      .filter((r) => !PUBLIC_EXCLUDED_ACTIONS.has(r.action))
      .slice(0, 30)
      .map((r) => {
        const t = new Date(r.createdAt);
        // Round to the minute for the public surface.
        t.setSeconds(0, 0);
        return {
          action: r.action,
          category: ACTION_CATEGORY[r.action] ?? "other",
          at: t.toISOString(),
        };
      });

    const lastReviewAt = recentEvents
      .filter((e) => e.category === "verification")
      .map((e) => e.at)[0] ?? null;

    res.json({
      generatedAt: new Date().toISOString(),
      verification: {
        martyrsByStatus: martyrStatusRows,
        incidentsByStatus: incidentStatusRows,
        actionsLast30d: {
          byCategory,
          topActions: byAction.slice(0, 12),
        },
        recentEvents,
        lastReviewAt,
      },
      boundaries: BOUNDARIES,
    });
  } catch (e) {
    res.status(500).json({
      error: "InternalError",
      message: e instanceof Error ? e.message : "Failed to build trust snapshot",
    });
  }
});

export default router;
