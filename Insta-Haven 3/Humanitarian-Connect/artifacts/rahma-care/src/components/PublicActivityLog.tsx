import React, { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import {
  CheckCircle2,
  Clock,
  Shield,
  FileText,
  XCircle,
  Bell,
  Inbox as InboxIcon,
  Loader2,
} from "lucide-react";

interface CaseEvent {
  id: string;
  kind: string | null;
  titleAr: string | null;
  titleEn: string | null;
  /**
   * Body is now selectively revealed. The /api/case-events/:code endpoint
   * scrubs the body (sets it to null) for any event kind whose write path
   * has not been audited as safe. When the field arrives non-null, it is
   * known to be a static bilingual notice with no PII and we render it.
   */
  bodyAr?: string | null;
  bodyEn?: string | null;
  bodyIsPublic?: boolean;
  createdAt: string;
}

const BODY_SNIPPET_MAX = 220;
function truncate(s: string, n: number): string {
  if (s.length <= n) return s;
  return s.slice(0, n - 1).trimEnd() + "…";
}

interface Props {
  trackingCode: string | null | undefined;
}

const KIND_ICON: Record<string, React.ReactNode> = {
  status_change: <Clock className="h-3.5 w-3.5" />,
  case_created: <FileText className="h-3.5 w-3.5" />,
  case_verified: <Shield className="h-3.5 w-3.5" />,
  case_assigned: <CheckCircle2 className="h-3.5 w-3.5" />,
  case_resolved: <CheckCircle2 className="h-3.5 w-3.5" />,
  case_rejected: <XCircle className="h-3.5 w-3.5" />,
  default: <Bell className="h-3.5 w-3.5" />,
};

const KIND_TONE: Record<string, string> = {
  status_change: "bg-sky-50 text-sky-700 border-sky-200",
  case_created: "bg-blue-50 text-blue-700 border-blue-200",
  case_verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
  case_assigned: "bg-violet-50 text-violet-700 border-violet-200",
  case_resolved: "bg-green-50 text-green-700 border-green-200",
  case_rejected: "bg-red-50 text-red-700 border-red-200",
  default: "bg-muted text-muted-foreground border-border",
};

/**
 * Privacy-safe public activity feed for /track. Fetches the existing
 * /api/case-events/{trackingCode} stream — that endpoint is already
 * unauthenticated and rate-limited. We render ONLY:
 *   - kind icon
 *   - bilingual title  ("Aid request status: Verified")
 *   - relative time
 *
 * Body snippets are revealed ONLY for event kinds whose write path was
 * audited and confirmed to emit static bilingual structural strings
 * (currently: need_posted, reunification_match). For every other kind
 * the server scrubs body to null on the wire. See the allowlist in
 * artifacts/api-server/src/routes/case-events.ts and the audit notes in
 * replit.md → "PublicActivityLog body audit".
 *
 * If no events exist yet, we still render a calm placeholder explaining
 * that movement will appear here as the case progresses — so beneficiaries
 * who are tracking their case feel reassured rather than worried.
 */
export default function PublicActivityLog({ trackingCode }: Props) {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const [events, setEvents] = useState<CaseEvent[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trackingCode) {
      setEvents(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/case-events/${encodeURIComponent(trackingCode)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("network");
        return (await r.json()) as { events: CaseEvent[] };
      })
      .then((j) => {
        if (!cancelled) setEvents(j.events ?? []);
      })
      .catch(() => {
        if (!cancelled)
          setError(
            t("تَعَذَّر تَحميل التَحديثات الآن.", "Could not load updates right now."),
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackingCode]);

  const formatRelative = (iso: string) => {
    const now = Date.now();
    const then = new Date(iso).getTime();
    const diffMs = now - then;
    if (Number.isNaN(diffMs)) return "";
    const min = Math.floor(diffMs / 60_000);
    if (min < 1) return t("الآن", "just now");
    if (min < 60) return t(`مُنذُ ${min} د`, `${min} min ago`);
    const hr = Math.floor(min / 60);
    if (hr < 24) return t(`مُنذُ ${hr} سا`, `${hr} hr ago`);
    const day = Math.floor(hr / 24);
    if (day < 7) return t(`مُنذُ ${day} يوم`, `${day}d ago`);
    return new Date(iso).toLocaleDateString(isRtl ? "ar-EG" : "en-GB", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  if (!trackingCode) return null;

  return (
    <div
      className="bg-card border rounded-xl p-5 mt-6 rc-fade-up"
      data-testid="public-activity-log"
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-sm font-semibold text-foreground inline-flex items-center gap-2">
          <Bell className="h-4 w-4 text-primary" aria-hidden />
          {t("سِجِلّ تَحَرُّك طَلَبِك", "Activity on your request")}
        </h3>
        <span className="text-[11px] text-muted-foreground">
          {t("بِدون أَيّ بَيانات شَخصيّة", "No personal data shown")}
        </span>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {t("جارٍ التَحميل…", "Loading…")}
        </div>
      )}

      {error && !loading && (
        <p className="text-xs text-destructive py-2">{error}</p>
      )}

      {!loading && !error && events && events.length === 0 && (
        <div className="border border-dashed rounded-lg p-4 text-center">
          <InboxIcon className="h-5 w-5 text-muted-foreground mx-auto mb-1.5" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {t(
              "لا تَحديثات بَعد. سَتَظهَر هُنا أَيّ حَرَكة على طَلَبِك حالَ حُدوثِها.",
              "No updates yet. Any movement on your request will appear here as it happens.",
            )}
          </p>
          <p className="text-[11px] text-muted-foreground/80 mt-1">
            {t(
              "هٰذا أَمر طَبيعيّ — المُراجَعة تَستَغرِق وَقتًا.",
              "This is normal — review takes time.",
            )}
          </p>
        </div>
      )}

      {!loading && !error && events && events.length > 0 && (
        <ol className="relative space-y-3 ps-4 border-s border-border/60">
          {events.map((ev) => {
            const tone = KIND_TONE[ev.kind ?? "default"] ?? KIND_TONE.default;
            const icon = KIND_ICON[ev.kind ?? "default"] ?? KIND_ICON.default;
            const title = isRtl
              ? ev.titleAr ?? ev.titleEn ?? ""
              : ev.titleEn ?? ev.titleAr ?? "";
            // Body is only present on the wire when the server's allowlist
            // confirmed the writer emits a static, PII-free, bilingual notice.
            const rawBody = isRtl
              ? ev.bodyAr ?? ev.bodyEn ?? ""
              : ev.bodyEn ?? ev.bodyAr ?? "";
            const body = rawBody.trim();
            const showBody = ev.bodyIsPublic === true && body.length > 0;
            return (
              <li key={ev.id} className="relative">
                <span
                  className={`absolute -start-[22px] top-1.5 inline-flex items-center justify-center h-5 w-5 rounded-full border ${tone}`}
                  aria-hidden
                >
                  {icon}
                </span>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm text-foreground leading-snug">{title}</p>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {formatRelative(ev.createdAt)}
                  </span>
                </div>
                {showBody && (
                  <p
                    className="mt-1 text-[12.5px] text-muted-foreground leading-relaxed"
                    dir={isRtl ? "rtl" : "ltr"}
                    data-testid="public-activity-log-body"
                  >
                    {truncate(body, BODY_SNIPPET_MAX)}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
