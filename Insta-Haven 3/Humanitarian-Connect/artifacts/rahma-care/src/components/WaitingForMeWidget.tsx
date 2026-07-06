import React, { useMemo } from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import {
  useGetMe,
  useListResponders,
  useListAssignments,
  useListCases,
} from "@workspace/api-client-react";
import type {
  Case,
  Responder,
  Assignment,
  CasesListResponse,
} from "@workspace/api-client-react";

type ResponderWithUser = Responder & { userId?: string | null };
import {
  ClipboardCheck,
  UserPlus,
  Send,
  MessageSquareWarning,
  Inbox,
  ArrowRight,
} from "lucide-react";

const ACTIVE_STATES = new Set<string>([
  "new",
  "under_review",
  "verified",
  "assigned",
]);
const FOLLOWUP_STALE_DAYS = 3;

function ageDays(iso: string | null | undefined): number {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return 0;
  return Math.floor((Date.now() - t) / 86_400_000);
}

interface BucketRow {
  key: string;
  count: number;
  titleAr: string;
  titleEn: string;
  Icon: typeof ClipboardCheck;
  tone: string;
  href: string;
}

export default function WaitingForMeWidget() {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const { data: me } = useGetMe();
  const { data: respondersData } = useListResponders();
  const { data: assignmentsData } = useListAssignments({});
  const { data: casesData } = useListCases({ limit: 100 });

  const responders: ResponderWithUser[] = Array.isArray(respondersData)
    ? (respondersData as ResponderWithUser[])
    : [];
  const assignments: Assignment[] = Array.isArray(assignmentsData)
    ? assignmentsData
    : [];
  const cases: Case[] = (casesData as CasesListResponse | undefined)?.cases ?? [];

  const myCaseIds = useMemo<Set<string>>(() => {
    const userId = me?.id;
    if (!userId) return new Set();
    const myResponderIds = new Set(
      responders
        .filter((r) => r.userId === userId)
        .map((r) => String(r.id ?? "")),
    );
    if (myResponderIds.size === 0) return new Set();
    const ids = new Set<string>();
    for (const a of assignments) {
      if (!a.caseId) continue;
      if (a.status && a.status !== "active") continue;
      if (a.responderId && myResponderIds.has(a.responderId)) {
        ids.add(a.caseId);
      }
    }
    return ids;
  }, [me, responders, assignments]);

  const myCases: Case[] = useMemo(() => {
    return cases.filter(
      (c) => ACTIVE_STATES.has(c.status) && myCaseIds.has(c.id),
    );
  }, [cases, myCaseIds]);

  const buckets: BucketRow[] = useMemo(() => {
    const verify = myCases.filter((c) => c.status === "under_review").length;
    const assign = myCases.filter((c) => c.status === "verified").length;
    const refer = myCases.filter((c) => c.status === "assigned").length;
    const followup = myCases.filter(
      (c) =>
        (c.status === "verified" || c.status === "assigned") &&
        ageDays(c.updatedAt ?? c.createdAt) >= FOLLOWUP_STALE_DAYS,
    ).length;
    return [
      {
        key: "verification",
        count: verify,
        titleAr: "تَحَقُّق",
        titleEn: "Verify",
        Icon: ClipboardCheck,
        tone: "bg-amber-50 text-amber-700 border-amber-200",
        href: "/dashboard/queue?bucket=verification&my=1",
      },
      {
        key: "assignment",
        count: assign,
        titleAr: "إِسناد",
        titleEn: "Assign",
        Icon: UserPlus,
        tone: "bg-violet-50 text-violet-700 border-violet-200",
        href: "/dashboard/queue?bucket=assignment&my=1",
      },
      {
        key: "referral",
        count: refer,
        titleAr: "إِحالة",
        titleEn: "Refer",
        Icon: Send,
        tone: "bg-sky-50 text-sky-700 border-sky-200",
        href: "/dashboard/queue?bucket=referral&my=1",
      },
      {
        key: "followup",
        count: followup,
        titleAr: "مُتابَعة",
        titleEn: "Follow-up",
        Icon: MessageSquareWarning,
        tone: "bg-orange-50 text-orange-700 border-orange-200",
        href: "/dashboard/queue?bucket=followup&my=1",
      },
    ];
  }, [myCases]);

  const total = myCases.length;
  const hasResponderProfile = useMemo(() => {
    const userId = me?.id;
    if (!userId) return false;
    return responders.some((r) => r.userId === userId);
  }, [me, responders]);

  if (!hasResponderProfile) return null;

  return (
    <section
      className="mb-6 rounded-xl border bg-card p-4"
      data-testid="waiting-for-me-widget"
      aria-label={t("في انتِظاري", "Waiting for me")}
    >
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary border border-primary/20 flex-shrink-0">
            <Inbox className="h-3.5 w-3.5" aria-hidden />
          </span>
          <h2 className="text-sm font-semibold text-foreground">
            {t("في انتِظاري", "Waiting for me")}
          </h2>
          <span
            className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground"
            data-testid="waiting-for-me-total"
          >
            {total}
          </span>
        </div>
        <Link
          href="/dashboard/queue?my=1"
          className="inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline"
          data-testid="waiting-for-me-open-queue"
        >
          {t("افتَح قائِمة الانتِظار", "Open queue")}
          <ArrowRight
            className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`}
            aria-hidden
          />
        </Link>
      </div>

      {total === 0 ? (
        <p
          className="text-[12.5px] text-muted-foreground"
          data-testid="waiting-for-me-empty"
        >
          {t(
            "لا شَيء يَحتاج إِجراءً مِنكَ الآن. أَحسَنتَ — تابِع المُراجَعة الدَوريّة فَقَط.",
            "Nothing needs action from you right now. Just keep up the regular review.",
          )}
        </p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {buckets.map((b) => (
            <Link
              key={b.key}
              href={b.href}
              data-testid={`waiting-for-me-bucket-${b.key}`}
              className="group flex items-center gap-2.5 rounded-lg border border-border bg-background hover:border-primary/40 hover:bg-primary/5 transition-colors p-2.5 cursor-pointer"
            >
              <span
                className={`inline-flex h-7 w-7 items-center justify-center rounded-md border ${b.tone} flex-shrink-0`}
              >
                <b.Icon className="h-3.5 w-3.5" aria-hidden />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[11.5px] text-muted-foreground">
                  {t(b.titleAr, b.titleEn)}
                </span>
                <span
                  className="block text-base font-bold tabular-nums text-foreground leading-tight"
                  data-testid={`waiting-for-me-count-${b.key}`}
                >
                  {b.count}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
