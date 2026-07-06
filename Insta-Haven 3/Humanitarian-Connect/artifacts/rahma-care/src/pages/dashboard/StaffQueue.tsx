import React, { useMemo, useState } from "react";
import { Link } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  useListCases,
  useGetMe,
  useListAssignments,
  useListResponders,
} from "@workspace/api-client-react";
import type {
  CasesListResponse,
  Responder,
  Assignment,
} from "@workspace/api-client-react";

type ResponderWithUser = Responder & { userId?: string | null };
import {
  ClipboardCheck,
  UserPlus,
  Send,
  MessageSquareWarning,
  AlarmClock,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";
import { Info, Search, X, UserCheck } from "lucide-react";

const STATUS_LABEL_AR: Record<string, string> = {
  new: "جَديد",
  under_review: "تَحت المُراجَعة",
  verified: "مُؤَكَّد",
  assigned: "مُسنَد",
  resolved: "مُنجَز",
  rejected: "مَرفوض",
  escalated: "مُصَعَّد",
};
const STATUS_LABEL_EN: Record<string, string> = {
  new: "New",
  under_review: "Under review",
  verified: "Verified",
  assigned: "Assigned",
  resolved: "Resolved",
  rejected: "Rejected",
  escalated: "Escalated",
};

const PRIORITY_TONE: Record<string, string> = {
  critical: "bg-red-50 text-red-700 border-red-200",
  high: "bg-orange-50 text-orange-700 border-orange-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-gray-50 text-gray-600 border-gray-200",
};
function priorityLabel(score: number): string {
  if (score >= 70) return "critical";
  if (score >= 50) return "high";
  if (score >= 30) return "medium";
  return "low";
}

const STALE_DAYS = 7;
const FOLLOWUP_STALE_DAYS = 3;
const ACTIVE_STATES = new Set(["new", "under_review", "verified", "assigned", "escalated"]);

function ageDays(iso?: string | null): number {
  if (!iso) return 0;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms) || ms < 0) return 0;
  return Math.floor(ms / 86_400_000);
}

interface AnyCase {
  id: string;
  caseId: string;
  fullName?: string;
  status: string;
  priorityScore: number;
  priorityLevel?: string;
  governorate?: string;
  createdAt: string;
  updatedAt?: string;
}

type BucketKey =
  | "verification"
  | "assignment"
  | "referral"
  | "followup"
  | "stale";

interface Bucket {
  key: BucketKey;
  cases: AnyCase[];
  titleAr: string;
  titleEn: string;
  helperAr: string;
  helperEn: string;
  Icon: typeof ClipboardCheck;
  tone: string;
  ringTone: string;
}

export default function StaffQueue() {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const { data, isLoading, isError } = useListCases({ limit: 100 });

  const allCases: AnyCase[] = useMemo(() => {
    const raw = Array.isArray(data)
      ? data
      : ((data as CasesListResponse | undefined)?.cases ?? []);
    return (raw as unknown as AnyCase[]).filter((c) =>
      ACTIVE_STATES.has(c.status),
    );
  }, [data]);

  const buckets: Bucket[] = useMemo(() => {
    const verification = allCases.filter((c) => c.status === "under_review");
    const assignment = allCases.filter((c) => c.status === "verified");
    const referral = allCases.filter((c) => c.status === "assigned");
    const followup = allCases.filter(
      (c) =>
        (c.status === "verified" || c.status === "assigned") &&
        ageDays(c.updatedAt ?? c.createdAt) >= FOLLOWUP_STALE_DAYS,
    );
    const stale = allCases.filter((c) => ageDays(c.createdAt) >= STALE_DAYS);

    const byScore = (arr: AnyCase[]) =>
      [...arr].sort((a, b) => (b.priorityScore ?? 0) - (a.priorityScore ?? 0));

    return [
      {
        key: "verification",
        cases: byScore(verification),
        titleAr: "بِانتِظار التَحَقُّق",
        titleEn: "Awaiting verification",
        helperAr: "حالات قَيد المُراجَعة تَنتَظِر مُحَقِّقًا.",
        helperEn: "Cases under review waiting for a verifier.",
        Icon: ClipboardCheck,
        tone: "bg-amber-50 text-amber-700 border-amber-200",
        ringTone: "ring-amber-200",
      },
      {
        key: "assignment",
        cases: byScore(assignment),
        titleAr: "بِانتِظار الإِسناد",
        titleEn: "Awaiting assignment",
        helperAr: "حالات مُؤَكَّدة تَنتَظِر تَوزيعَها على المُستَجيب المُناسِب.",
        helperEn: "Verified cases waiting to be assigned to a responder.",
        Icon: UserPlus,
        tone: "bg-violet-50 text-violet-700 border-violet-200",
        ringTone: "ring-violet-200",
      },
      {
        key: "referral",
        cases: byScore(referral),
        titleAr: "بِانتِظار إِجراء إِحالة",
        titleEn: "Awaiting referral action",
        helperAr: "حالات مُسنَدة قَد تَحتاج إِحالة لِشَريك.",
        helperEn: "Assigned cases that may need a partner referral.",
        Icon: Send,
        tone: "bg-sky-50 text-sky-700 border-sky-200",
        ringTone: "ring-sky-200",
      },
      {
        key: "followup",
        cases: byScore(followup),
        titleAr: "بِانتِظار مُتابَعة",
        titleEn: "Awaiting follow-up",
        helperAr: `لَم يَتَحَرَّك أَيّ شَيء عَلَيها مُنذُ ${FOLLOWUP_STALE_DAYS} أَيّام أَو أَكثَر.`,
        helperEn: `No movement on these for ${FOLLOWUP_STALE_DAYS}+ days.`,
        Icon: MessageSquareWarning,
        tone: "bg-orange-50 text-orange-700 border-orange-200",
        ringTone: "ring-orange-200",
      },
      {
        key: "stale",
        cases: byScore(stale),
        titleAr: "حالات مُتَأَخِّرة",
        titleEn: "Stale / overdue",
        helperAr: `حالات نَشِطة عُمرها ${STALE_DAYS} أَيّام أَو أَكثَر بِدون انغِلاق.`,
        helperEn: `Active cases older than ${STALE_DAYS} days without closure.`,
        Icon: AlarmClock,
        tone: "bg-red-50 text-red-700 border-red-200",
        ringTone: "ring-red-200",
      },
    ];
  }, [allCases]);

  const initialFromUrl = useMemo<{ bucket: BucketKey; my: boolean }>(() => {
    if (typeof window === "undefined") {
      return { bucket: "verification", my: false };
    }
    const sp = new URLSearchParams(window.location.search);
    const raw = (sp.get("bucket") ?? "").toLowerCase();
    const valid: BucketKey[] = [
      "verification",
      "assignment",
      "referral",
      "followup",
      "stale",
    ];
    const bucket = (valid as string[]).includes(raw)
      ? (raw as BucketKey)
      : "verification";
    const my = sp.get("my") === "1" || sp.get("my") === "true";
    return { bucket, my };
  }, []);

  const [activeBucket, setActiveBucketRaw] = useState<BucketKey>(
    initialFromUrl.bucket,
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [myCasesOnly, setMyCasesOnly] = useState<boolean>(initialFromUrl.my);
  const setActiveBucket = (k: BucketKey) => {
    setActiveBucketRaw(k);
    setSearchQuery("");
  };
  const current = buckets.find((b) => b.key === activeBucket) ?? buckets[0];

  const { data: me } = useGetMe();
  const { data: respondersData } = useListResponders();
  const { data: assignmentsData } = useListAssignments({});

  const responders: ResponderWithUser[] = Array.isArray(respondersData)
    ? (respondersData as ResponderWithUser[])
    : [];
  const assignments: Assignment[] = Array.isArray(assignmentsData)
    ? assignmentsData
    : [];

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

  const myCasesAvailable = myCaseIds.size > 0 || (me?.id ? true : false);

  const bucketCases = myCasesOnly
    ? current.cases.filter((c) => myCaseIds.has(c.id))
    : current.cases;

  const normalizedQ = searchQuery.trim().toLowerCase();
  const filteredCases = normalizedQ.length === 0
    ? bucketCases
    : bucketCases.filter((c) => {
        const hay = [
          c.caseId ?? "",
          c.fullName ?? "",
          c.governorate ?? "",
          c.status ?? "",
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(normalizedQ);
      });

  const totalActive = allCases.length;

  return (
    <DashboardLayout>
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-foreground">
          {t("في انتِظار إِجراء", "Waiting for me")}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t(
            "لَوحة عَمَل تُظهِر فَقَط ما يَحتاج إِجراءً مِن طاقَم العَمَل الآن.",
            "An operational view of what your team needs to act on right now.",
          )}
        </p>
      </div>

      <div className="mb-4 flex items-start gap-2 text-[12px] text-muted-foreground bg-muted/40 border rounded-lg p-3">
        <Info className="h-4 w-4 mt-0.5 flex-shrink-0 text-primary/70" />
        <p>
          {t(
            `يَتِمّ تَجميع البَيانات تِلقائيًّا مِن الحالات النَشِطة (إِجمالًا: ${totalActive}). الأَعداد قَد تَتَداخَل بَين الفِئات.`,
            `Auto-grouped from active cases (total: ${totalActive}). Counts can overlap across buckets.`,
          )}
        </p>
      </div>

      {isLoading && (
        <div className="bg-card border rounded-xl p-10 text-center text-muted-foreground">
          {t("جارٍ التَحميل…", "Loading…")}
        </div>
      )}
      {isError && !isLoading && (
        <div className="bg-card border rounded-xl p-6 text-center text-destructive">
          {t(
            "تَعَذَّر تَحميل قائِمة الانتِظار. حاوِل لاحِقًا.",
            "Could not load the queue. Please try again.",
          )}
        </div>
      )}

      {!isLoading && !isError && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 mb-5">
            {buckets.map((b) => {
              const isActive = b.key === activeBucket;
              return (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => setActiveBucket(b.key)}
                  className={`text-start rounded-xl border p-3.5 transition-all ${
                    isActive
                      ? `bg-card border-primary/40 ring-2 ${b.ringTone}`
                      : "bg-card hover:bg-muted/30 border-border"
                  }`}
                  data-testid={`queue-bucket-${b.key}`}
                  aria-pressed={isActive}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className={`inline-flex items-center justify-center h-6 w-6 rounded-md border ${b.tone}`}
                    >
                      <b.Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-2xl font-bold tabular-nums text-foreground">
                      {b.cases.length}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-foreground leading-tight">
                    {t(b.titleAr, b.titleEn)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* "My cases only" toggle — visible whenever the signed-in user has
              any responder profile (so the toggle can ever return rows). For
              users without a responder profile we hide the control entirely
              instead of showing it permanently empty. */}
          {myCasesAvailable && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMyCasesOnly((v) => !v)}
                className={`inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-full border transition-colors ${
                  myCasesOnly
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-foreground border-border hover:bg-muted/50"
                }`}
                aria-pressed={myCasesOnly}
                data-testid="queue-my-cases-toggle"
              >
                <UserCheck className="h-3.5 w-3.5" aria-hidden />
                {t("حالاتي فَقَط", "My cases only")}
                <span
                  className="text-[10px] font-mono opacity-80 px-1.5 py-0.5 rounded-full bg-background/30 border border-current/20"
                  data-testid="queue-my-cases-count"
                >
                  {myCaseIds.size}
                </span>
              </button>
              {myCasesOnly && myCaseIds.size === 0 && (
                <span className="text-[11px] text-muted-foreground">
                  {t(
                    "لا حالات مُسنَدة لِمُلَفَّك الشَخصيّ بَعد.",
                    "No cases are assigned to your personal profile yet.",
                  )}
                </span>
              )}
            </div>
          )}

          <div className="bg-card border rounded-xl">
            <div className="p-4 border-b flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`inline-flex items-center justify-center h-9 w-9 rounded-lg border flex-shrink-0 ${current.tone}`}
                >
                  <current.Icon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-foreground">
                    {t(current.titleAr, current.titleEn)}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t(current.helperAr, current.helperEn)}
                  </p>
                </div>
              </div>
              <span className="text-sm font-mono text-muted-foreground self-center">
                {filteredCases.length !== current.cases.length
                  ? `${filteredCases.length}/${current.cases.length}`
                  : current.cases.length}{" "}
                {t("حالة", current.cases.length === 1 ? "case" : "cases")}
              </span>
            </div>

            {current.cases.length > 0 && (
              <div className="px-4 pt-3 pb-1">
                <div className="relative">
                  <Search
                    className={`h-4 w-4 absolute top-1/2 -translate-y-1/2 text-muted-foreground/70 ${
                      isRtl ? "right-3" : "left-3"
                    }`}
                    aria-hidden
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t(
                      "اِبحَث ضِمن هٰذِه الفِئة (رَقم الحالة، اسم، مُحافَظة)…",
                      "Filter within this bucket (case ID, name, governorate)…",
                    )}
                    className={`w-full bg-muted/40 border border-border rounded-lg py-2 text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 ${
                      isRtl ? "pr-9 pl-9 text-right" : "pl-9 pr-9 text-left"
                    }`}
                    aria-label={t("بَحث", "Search")}
                    data-testid="queue-search-input"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className={`absolute top-1/2 -translate-y-1/2 text-muted-foreground/70 hover:text-foreground transition-colors ${
                        isRtl ? "left-2.5" : "right-2.5"
                      }`}
                      aria-label={t("مَسح البَحث", "Clear search")}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {current.cases.length === 0 ? (
              <div className="p-10 text-center">
                <CheckCircle2 className="h-7 w-7 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-medium text-foreground">
                  {t(
                    "لا شَيء بِانتِظار إِجراء مِنك في هٰذِه الفِئة.",
                    "Nothing waiting for you in this bucket.",
                  )}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t(
                    "تَفَقَّد الفِئات الأُخرى أَو عُد لاحِقًا.",
                    "Check the other buckets or come back later.",
                  )}
                </p>
              </div>
            ) : filteredCases.length === 0 ? (
              <div className="p-8 text-center" data-testid="queue-empty-after-filter">
                <Search className="h-6 w-6 text-muted-foreground/60 mx-auto mb-2" />
                <p className="text-sm font-medium text-foreground">
                  {myCasesOnly && normalizedQ.length === 0
                    ? t(
                        "لا حالات مُسنَدة لَك ضِمن هٰذِه الفِئة.",
                        "No cases assigned to you in this bucket.",
                      )
                    : t(
                        "لا حالات تُطابِق بَحثَك ضِمن هٰذِه الفِئة.",
                        "No cases in this bucket match your search.",
                      )}
                </p>
                <div className="mt-2 flex items-center justify-center gap-3">
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="text-xs text-primary hover:underline"
                    >
                      {t("مَسح البَحث", "Clear search")}
                    </button>
                  )}
                  {myCasesOnly && (
                    <button
                      type="button"
                      onClick={() => setMyCasesOnly(false)}
                      className="text-xs text-primary hover:underline"
                    >
                      {t("إِلغاء «حالاتي فَقَط»", "Show all cases")}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <ul className="divide-y">
                {filteredCases.map((c) => {
                  const pl = c.priorityLevel ?? priorityLabel(c.priorityScore ?? 0);
                  const ageStr = (() => {
                    const d = ageDays(c.updatedAt ?? c.createdAt);
                    if (d <= 0) return t("اليَوم", "today");
                    if (d === 1) return t("مُنذُ يَوم", "1 day ago");
                    return t(`مُنذُ ${d} يَوم`, `${d} days ago`);
                  })();
                  return (
                    <li key={c.id}>
                      <Link
                        href={`/dashboard/cases/${c.id}`}
                        className="flex items-center gap-3 p-3.5 hover:bg-muted/40 transition-colors group"
                        data-testid={`queue-case-${c.id}`}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs text-muted-foreground">
                              {c.caseId}
                            </span>
                            <span
                              className={`text-[10.5px] px-1.5 py-0.5 rounded-full border font-medium ${
                                PRIORITY_TONE[pl] ?? PRIORITY_TONE.low
                              }`}
                            >
                              {t(
                                pl === "critical"
                                  ? "حَرِج"
                                  : pl === "high"
                                    ? "عالٍ"
                                    : pl === "medium"
                                      ? "مُتَوَسِّط"
                                      : "مُنخَفِض",
                                pl[0]!.toUpperCase() + pl.slice(1),
                              )}
                            </span>
                            <span className="text-[10.5px] px-1.5 py-0.5 rounded-full border font-medium bg-muted text-muted-foreground">
                              {isRtl
                                ? STATUS_LABEL_AR[c.status] ?? c.status
                                : STATUS_LABEL_EN[c.status] ?? c.status}
                            </span>
                          </div>
                          <p className="text-sm text-foreground mt-1 truncate">
                            {c.fullName ?? "—"}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {c.governorate ? `${c.governorate} · ` : ""}
                            {ageStr}
                          </p>
                        </div>
                        <ChevronRight
                          className={`h-4 w-4 text-muted-foreground/60 group-hover:text-primary group-hover:translate-x-0.5 transition-all flex-shrink-0 ${
                            isRtl ? "rotate-180 group-hover:-translate-x-0.5" : ""
                          }`}
                          aria-hidden
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </DashboardLayout>
  );
}
