import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  Sparkles,
  Scale,
  CheckCircle2,
  XCircle,
  CircleDashed,
  ArrowRight,
  Loader2,
  Vote,
  Clock,
  X,
} from "lucide-react";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function authHeaders(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

interface Proposal {
  id: string;
  slug: string;
  kind: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  status: string;
  openedAt: string;
  closesAt: string;
  decidedAt?: string | null;
  decisionReasonAr?: string;
  decisionReasonEn?: string;
  tally: { yes: number; no: number; abstain: number };
}

interface MyOrg {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  subscriptionTier: string;
}

const STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  open: { ar: "مَفتوح", en: "Open" },
  passed: { ar: "مَرَّ", en: "Passed" },
  rejected: { ar: "مَرفوض", en: "Rejected" },
  withdrawn: { ar: "مَسحوب", en: "Withdrawn" },
};

const KIND_LABELS: Record<string, { ar: string; en: string }> = {
  verification: { ar: "تَحَقُّق", en: "Verification" },
  suspension: { ar: "تَعليق", en: "Suspension" },
  crisis: { ar: "أَزَمة", en: "Crisis" },
  policy: { ar: "سِياسة", en: "Policy" },
  other: { ar: "أُخرى", en: "Other" },
  council_seat_application: { ar: "طَلَب مَقْعَد مَجْلِس", en: "Council Seat Application" },
};

export default function CouncilProposals() {
  const { isRtl } = useLanguage();
  const [items, setItems] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [voteOn, setVoteOn] = useState<Proposal | null>(null);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [adminOrgs, setAdminOrgs] = useState<MyOrg[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch(`${apiBase}/orgs/mine`, { headers: authHeaders() });
        if (r.ok) {
          const j = await r.json();
          const list = (j.memberships ?? [])
            .filter((m: any) => m.membership.orgRole === "org_admin")
            .map((m: any) => m.organization);
          setAdminOrgs(list);
        }
      } catch (e) {
        console.error(e);
      }
    })();
  }, []);

  const qualifiedOrgs = useMemo(() => {
    const allowed = ["local_org", "national_ngo", "international", "sovereign"];
    return adminOrgs.filter((org) => allowed.includes(org.subscriptionTier));
  }, [adminOrgs]);

  const load = async () => {
    setLoading(true);
    try {
      const url = statusFilter
        ? `${apiBase}/council/proposals?status=${statusFilter}`
        : `${apiBase}/council/proposals`;
      const r = await fetch(url);
      const j = await r.json();
      setItems(j.proposals ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-5xl px-4 sm:px-6 py-12 sm:py-16">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "مُقتَرَحات المَجلِس" : "Council proposals"}
          </span>
          <h1 className="mt-4 text-display-2 text-balance text-foreground max-w-3xl">
            {isRtl
              ? "كُلّ قَرار يَأتي مَفتوحًا، يُصَوَّت عَلَيه، يُسَجَّل."
              : "Every decision comes open, gets voted on, gets logged."}
          </h1>
          <p className="mt-3 text-base text-muted-foreground max-w-3xl leading-relaxed">
            {isRtl
              ? "المُقتَرَحات تُفتَح لِمُدّة مُحَدَّدة، تُصَوِّت عَلَيها المُنَظَّمات بِمُستَوى مَحَلِّيّ أَو أَعلى، وَيُسَجَّل القَرار النِّهائيّ مَع الأَسباب في السِّجِلّ العامّ."
              : "Proposals stay open for a fixed window, get voted on by Local-tier and above orgs, and the final decision goes to the public ledger with reasons."}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-12">
        <div className="container mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
            <div className="flex items-center gap-2 flex-wrap">
              {["", "open", "passed", "rejected", "withdrawn"].map((s) => (
                <button
                  key={s || "all"}
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                    statusFilter === s
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-foreground/70 border-border hover:border-primary/40"
                  }`}
                  data-testid={`council-filter-${s || "all"}`}
                >
                  {s ? (isRtl ? STATUS_LABELS[s].ar : STATUS_LABELS[s].en) : isRtl ? "الكُلّ" : "All"}
                </button>
              ))}
            </div>

            {qualifiedOrgs.length > 0 && (
              <Button
                onClick={() => setShowApplyModal(true)}
                data-testid="apply-council-seat-btn"
                className="bg-primary text-primary-foreground"
              >
                <Sparkles className="h-4 w-4 me-1.5" />
                {isRtl ? "الترشح لعضوية المجلس" : "Apply for Council Seat"}
              </Button>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border bg-card p-12 text-center">
              <Scale className="h-10 w-10 text-muted-foreground/50 mx-auto mb-3" aria-hidden />
              <h3 className="text-lg font-semibold text-foreground mb-1">
                {isRtl ? "لا توجد مُقتَرَحات بَعد" : "No proposals yet"}
              </h3>
              <p className="text-sm text-muted-foreground max-w-md mx-auto mb-4">
                {isRtl
                  ? "المُقتَرَحات تُفتَح حين يَتَّخِذ المَجلِس قَرارًا قابِلًا لِلطَّعن. تابِع السِّجِلّ العامّ."
                  : "Proposals open when the council issues an appealable decision. Watch the public ledger."}
              </p>
              <div className="flex justify-center gap-2">
                <Button asChild variant="outline">
                  <Link href="/ledger">{isRtl ? "اِفتَح السِّجِلّ" : "Open ledger"}</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/council">{isRtl ? "عَن المَجلِس" : "About council"}</Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4" data-testid="council-proposals-list">
              {items.map((p) => (
                <ProposalCard key={p.id} proposal={p} isRtl={isRtl} onVote={() => setVoteOn(p)} />
              ))}
            </div>
          )}
        </div>
      </main>

      {voteOn && <VoteModal proposal={voteOn} onClose={() => setVoteOn(null)} onVoted={load} />}

      {showApplyModal && (
        <SeatApplicationModal
          qualifiedOrgs={qualifiedOrgs}
          onClose={() => setShowApplyModal(false)}
          onSubmitted={load}
        />
      )}

      <Footer />
    </div>
  );
}

function ProposalCard({
  proposal,
  isRtl,
  onVote,
}: {
  proposal: Proposal;
  isRtl: boolean;
  onVote: () => void;
}) {
  const totalVotes = proposal.tally.yes + proposal.tally.no + proposal.tally.abstain;
  const yesPct = totalVotes ? (proposal.tally.yes / totalVotes) * 100 : 0;
  const closesAt = new Date(proposal.closesAt);
  const isOpen = proposal.status === "open" && closesAt.getTime() > Date.now();
  const StatusIcon =
    proposal.status === "passed"
      ? CheckCircle2
      : proposal.status === "rejected"
      ? XCircle
      : proposal.status === "open"
      ? CircleDashed
      : XCircle;
  const statusColor =
    proposal.status === "passed"
      ? "text-emerald-600"
      : proposal.status === "rejected"
      ? "text-rose-600"
      : proposal.status === "open"
      ? "text-amber-600"
      : "text-muted-foreground";

  return (
    <article
      className="rounded-2xl border bg-card p-5 sm:p-6 hover:shadow-md hover:border-primary/30 transition"
      data-testid={`proposal-${proposal.slug}`}
    >
      <div className="flex items-start justify-between gap-3 mb-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
            {isRtl
              ? KIND_LABELS[proposal.kind]?.ar ?? proposal.kind
              : KIND_LABELS[proposal.kind]?.en ?? proposal.kind}
          </span>
          <span className={`inline-flex items-center gap-1 text-xs font-semibold ${statusColor}`}>
            <StatusIcon className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? STATUS_LABELS[proposal.status]?.ar : STATUS_LABELS[proposal.status]?.en}
          </span>
        </div>
        {isOpen && (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "يُغلَق في" : "Closes"} {closesAt.toLocaleDateString()}
          </span>
        )}
      </div>
      <h3 className="text-base sm:text-lg font-semibold text-foreground leading-snug mb-2">
        {isRtl ? proposal.titleAr || proposal.titleEn : proposal.titleEn || proposal.titleAr}
      </h3>
      <p className="text-sm text-muted-foreground leading-relaxed mb-4">
        {isRtl ? proposal.summaryAr || proposal.summaryEn : proposal.summaryEn || proposal.summaryAr}
      </p>

      <div className="flex items-center gap-3 text-xs text-foreground/80">
        <span className="font-semibold tabular-nums">
          <span className="text-emerald-600">{proposal.tally.yes}</span>
          {" · "}
          <span className="text-rose-600">{proposal.tally.no}</span>
          {" · "}
          <span className="text-muted-foreground">{proposal.tally.abstain}</span>
        </span>
        <div className="flex-1 h-1.5 bg-muted/50 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{ width: `${yesPct}%` }}
            aria-hidden
          />
        </div>
        {isOpen && (
          <Button size="sm" variant="outline" onClick={onVote} data-testid={`vote-${proposal.slug}`}>
            <Vote className="h-3.5 w-3.5 me-1" aria-hidden />
            {isRtl ? "صَوِّت" : "Vote"}
          </Button>
        )}
      </div>

      {proposal.status !== "open" && proposal.decidedAt && (
        <div className="mt-4 pt-3 border-t border-border/60 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground/80 mb-1">
            {isRtl ? "سَبَب القَرار:" : "Decision reason:"}
          </p>
          <p className="leading-relaxed">
            {isRtl
              ? proposal.decisionReasonAr || proposal.decisionReasonEn
              : proposal.decisionReasonEn || proposal.decisionReasonAr}
          </p>
          <p className="mt-1 text-[11px]">
            {new Date(proposal.decidedAt).toLocaleString()}
          </p>
        </div>
      )}
    </article>
  );
}

function VoteModal({
  proposal,
  onClose,
  onVoted,
}: {
  proposal: Proposal;
  onClose: () => void;
  onVoted: () => void;
}) {
  const { isRtl } = useLanguage();
  const [myOrgs, setMyOrgs] = useState<MyOrg[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orgSlug, setOrgSlug] = useState("");
  const [vote, setVote] = useState<"yes" | "no" | "abstain">("yes");
  const [reason, setReason] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch(`${apiBase}/orgs/mine`, { headers: authHeaders() });
        if (r.status === 401) {
          setError(isRtl ? "تَحتاج إِلى تَسجيل الدُّخول أَوَّلًا." : "You must log in first.");
          return;
        }
        const j = await r.json();
        const orgs = (j.organizations ?? []) as MyOrg[];
        setMyOrgs(orgs);
        if (orgs.length > 0) setOrgSlug(orgs[0].slug);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const r = await fetch(`${apiBase}/council/proposals/${proposal.slug}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ vote, reason, organizationSlug: orgSlug }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setError(
          (isRtl ? j.messageAr : j.messageEn) ||
            j.error ||
            (isRtl ? "فَشَل التَّصويت" : "Vote failed"),
        );
        return;
      }
      onVoted();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const tally = useMemo(() => {
    const total = proposal.tally.yes + proposal.tally.no + proposal.tally.abstain;
    return { total };
  }, [proposal]);

  return (
    <div
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vote-modal-title"
        tabIndex={-1}
        className="bg-card border border-border rounded-2xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="vote-modal-title" className="text-lg font-semibold text-foreground line-clamp-2">
            {isRtl ? "صَوِّت" : "Cast a vote"}
          </h2>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
            aria-label={isRtl ? "إِغلاق" : "Close"}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <p className="text-sm font-medium text-foreground/90 mb-1">
          {isRtl ? proposal.titleAr || proposal.titleEn : proposal.titleEn || proposal.titleAr}
        </p>
        <p className="text-xs text-muted-foreground mb-4">
          {isRtl ? `حاليًّا: ${tally.total} صَوت` : `Currently: ${tally.total} votes`}
        </p>

        {loading ? (
          <div className="py-8 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin inline" />
          </div>
        ) : error && myOrgs.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-destructive">{error}</p>
            <Button asChild className="w-full">
              <Link href="/login">{isRtl ? "تَسجيل الدُّخول" : "Log in"}</Link>
            </Button>
          </div>
        ) : myOrgs.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {isRtl
                ? "تَحتاج مُنَظَّمة بِمُستَوى «مَحَلِّيّ» لِلتَّصويت."
                : "You need a Local-tier organization to vote."}
            </p>
            <Button asChild className="w-full">
              <Link href="/signup/org">{isRtl ? "سَجِّل مُنَظَّمة" : "Register one"}</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <label className="block">
              <span className="block text-xs font-medium text-foreground/80 mb-1">
                {isRtl ? "بِاسم المُنَظَّمة" : "On behalf of"}
              </span>
              <select
                value={orgSlug}
                onChange={(e) => setOrgSlug(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
                data-testid="vote-org-select"
              >
                {myOrgs.map((o) => (
                  <option key={o.slug} value={o.slug}>
                    {isRtl ? o.nameAr || o.nameEn : o.nameEn || o.nameAr}
                  </option>
                ))}
              </select>
            </label>

            <fieldset>
              <legend className="text-xs font-medium text-foreground/80 mb-2">
                {isRtl ? "صَوتُك" : "Your vote"}
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {(["yes", "no", "abstain"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVote(v)}
                    data-testid={`vote-option-${v}`}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                      vote === v
                        ? v === "yes"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : v === "no"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-foreground text-background border-foreground"
                        : "bg-card border-border hover:border-primary/40"
                    }`}
                  >
                    {v === "yes"
                      ? isRtl
                        ? "نَعَم"
                        : "Yes"
                      : v === "no"
                      ? isRtl
                        ? "لا"
                        : "No"
                      : isRtl
                      ? "اِمتِناع"
                      : "Abstain"}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="block">
              <span className="block text-xs font-medium text-foreground/80 mb-1">
                {isRtl ? "السَّبَب (اِختِيارِيّ)" : "Reason (optional)"}
              </span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
                placeholder={
                  isRtl ? "اِشرَح اِختِيارَك (يُنشَر عَلَنًا)…" : "Explain your choice (public)…"
                }
                data-testid="vote-reason"
              />
            </label>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button
              onClick={submit}
              disabled={submitting || !orgSlug}
              className="w-full"
              data-testid="vote-submit"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  {isRtl ? "إِرسال الصَّوت" : "Submit vote"}
                  <ArrowRight className={`h-3.5 w-3.5 ms-1 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                </>
              )}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function SeatApplicationModal({
  qualifiedOrgs,
  onClose,
  onSubmitted,
}: {
  qualifiedOrgs: MyOrg[];
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const { isRtl } = useLanguage();
  const [selectedOrg, setSelectedOrg] = useState(qualifiedOrgs[0]);
  const [slug, setSlug] = useState(`seat-app-${qualifiedOrgs[0].slug}`);
  const [titleAr, setTitleAr] = useState(`طلب عضوية مجلس: ${qualifiedOrgs[0].nameAr || qualifiedOrgs[0].nameEn}`);
  const [titleEn, setTitleEn] = useState(`Council Seat Application: ${qualifiedOrgs[0].nameEn || qualifiedOrgs[0].nameAr}`);
  const [summaryAr, setSummaryAr] = useState("");
  const [summaryEn, setSummaryEn] = useState("");
  const [bodyAr, setBodyAr] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [closesInDays, setClosesInDays] = useState(14);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleOrgChange = (orgSlug: string) => {
    const org = qualifiedOrgs.find((o) => o.slug === orgSlug);
    if (!org) return;
    setSelectedOrg(org);
    setSlug(`seat-app-${org.slug}`);
    setTitleAr(`طلب عضوية مجلس: ${org.nameAr || org.nameEn}`);
    setTitleEn(`Council Seat Application: ${org.nameEn || org.nameAr}`);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/council/proposals`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          slug,
          kind: "council_seat_application",
          titleAr,
          titleEn,
          summaryAr,
          summaryEn,
          bodyAr,
          bodyEn,
          targetOrgSlug: selectedOrg.slug,
          closesInDays,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(
          (isRtl ? j.messageAr : j.messageEn) ||
            j.message ||
            j.error ||
            (isRtl ? "فشل تقديم الطلب" : "Failed to submit application")
        );
        return;
      }
      onSubmitted();
      onClose();
    } catch (err) {
      console.error(err);
      setError(isRtl ? "حدث خطأ غير متوقع" : "An unexpected error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="seat-app-modal-title"
        tabIndex={-1}
        className="bg-card border border-border rounded-2xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-xl focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4 border-b pb-3">
          <h2 id="seat-app-modal-title" className="text-xl font-bold text-foreground flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary animate-pulse" aria-hidden />
            {isRtl ? "الترشح لعضوية المجلس" : "Apply for Council Seat"}
          </h2>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label={isRtl ? "إغلاق" : "Close"}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4 text-sm">
          {qualifiedOrgs.length > 1 && (
            <label className="block">
              <span className="block text-xs font-semibold text-foreground/80 mb-1">
                {isRtl ? "المؤسسة المتقدمة" : "Applying Organization"}
              </span>
              <select
                value={selectedOrg.slug}
                onChange={(e) => handleOrgChange(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:ring-2 focus:ring-primary/20"
              >
                {qualifiedOrgs.map((o) => (
                  <option key={o.slug} value={o.slug}>
                    {isRtl ? o.nameAr || o.nameEn : o.nameEn || o.nameAr}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block">
            <span className="block text-xs font-semibold text-foreground/80 mb-1">
              {isRtl ? "المعرف الفريد (Slug)" : "Unique Identifier (Slug)"}
            </span>
            <input
              type="text"
              required
              pattern="^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$"
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:ring-2 focus:ring-primary/20"
              placeholder="e.g. seat-app-my-org"
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-semibold text-foreground/80 mb-1">
                {isRtl ? "العنوان بالإنجليزية" : "Title (English)"}
              </span>
              <input
                type="text"
                required
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:ring-2 focus:ring-primary/20"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-foreground/80 mb-1">
                {isRtl ? "العنوان بالعربية" : "Title (Arabic)"}
              </span>
              <input
                type="text"
                required
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:ring-2 focus:ring-primary/20"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-semibold text-foreground/80 mb-1">
                {isRtl ? "الملخص بالإنجليزية" : "Summary (English)"}
              </span>
              <textarea
                required
                value={summaryEn}
                onChange={(e) => setSummaryEn(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:ring-2 focus:ring-primary/20"
                placeholder="Brief summary..."
              />
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-foreground/80 mb-1">
                {isRtl ? "الملخص بالعربية" : "Summary (Arabic)"}
              </span>
              <textarea
                required
                value={summaryAr}
                onChange={(e) => setSummaryAr(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:ring-2 focus:ring-primary/20"
                placeholder="ملخص وجيز..."
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-semibold text-foreground/80 mb-1">
                {isRtl ? "التفاصيل بالإنجليزية" : "Details (English)"}
              </span>
              <textarea
                required
                value={bodyEn}
                onChange={(e) => setBodyEn(e.target.value)}
                rows={4}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:ring-2 focus:ring-primary/20"
                placeholder="Full details..."
              />
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-foreground/80 mb-1">
                {isRtl ? "التفاصيل بالعربية" : "Details (Arabic)"}
              </span>
              <textarea
                required
                value={bodyAr}
                onChange={(e) => setBodyAr(e.target.value)}
                rows={4}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:ring-2 focus:ring-primary/20"
                placeholder="التفاصيل الكاملة..."
              />
            </label>
          </div>

          {error && (
            <p className="text-sm text-destructive font-medium bg-destructive/10 p-2.5 rounded-lg border border-destructive/20">
              {error}
            </p>
          )}

          <div className="flex gap-2 justify-end pt-3 border-t">
            <Button type="button" variant="outline" onClick={onClose}>
              {isRtl ? "إلغاء" : "Cancel"}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <span className="rc-dots" aria-hidden><span /><span /><span /></span>
              ) : isRtl ? (
                "تقديم الترشح"
              ) : (
                "Submit Application"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
