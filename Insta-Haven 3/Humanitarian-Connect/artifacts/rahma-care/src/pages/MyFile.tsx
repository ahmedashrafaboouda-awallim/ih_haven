import { useCallback, useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import TrustStrip from "@/components/TrustStrip";
import TrustFooter from "@/components/TrustFooter";
import HonestyBadge from "@/components/HonestyBadge";
import { DataState } from "@/components/ui/data-state";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n";
import { getSessionMnemonic, signWithMnemonic, HOWEITY_KEYS } from "@/lib/howeity";
import {
  ShieldCheck,
  Eye,
  KeyRound,
  RotateCcw,
  AlertTriangle,
  Fingerprint,
  Lock,
  ScrollText,
  Calendar,
  FolderOpen,
  Share2,
  ShieldOff,
} from "lucide-react";

// ---------------------------------------------------------------------------
// "My File" — the beneficiary's file-access transparency surface. In the Howeity
// sovereign model, a citizen's full civil record can only be opened by a fresh
// signature from their OWN key. This page lets them sign once and SEE that trail:
// every time their file was opened (profile view / recovery), with the time.
//
// It redeems Trust.tsx's promise of "self-notification on every view of your file"
// and is a KEY-COMPROMISE TRIPWIRE: an access the citizen didn't make means their
// recovery phrase has leaked. Fed by the owner-gated POST /api/civil-registry/
// access-log (signature over file_access:${did}:${nonce}). No PII is shown — only
// the action + timestamp.
// ---------------------------------------------------------------------------

interface AccessRow {
  id: string;
  action: string;
  createdAt: string;
}

// PII-safe shape returned by POST /api/cases/mine — no fullName / phone /
// description ever crosses this boundary, only the tracking code + coarse state.
interface MyCaseRow {
  caseId: string;
  status: string;
  priorityLevel: string | null;
  createdAt: string;
  referralConsent: boolean;
}

const ACTION_LABEL: Record<string, { ar: string; en: string }> = {
  profile_view: { ar: "فتح ملفّك الكامل", en: "Your full file was opened" },
  recover: { ar: "استرجاع نسختك الاحتياطية", en: "Your encrypted backup was recovered" },
};

// Keyed by the REAL case lifecycle (CASE_STATUSES in lib/db/src/schema/cases.ts:
// new, under_review, verified, assigned, escalated, resolved, rejected) — these
// are the exact values POST /api/cases/mine returns. Bilingual copy mirrors the
// canonical STATUS_AR/STATUS_EN map in routes/cases.ts so the label a beneficiary
// sees here matches the rest of the app. A status with no entry falls back to the
// raw value (caseStatusLabel below), but every current status is covered.
const CASE_STATUS_LABEL: Record<string, { ar: string; en: string }> = {
  new: { ar: "جديد", en: "New" },
  under_review: { ar: "قيد المراجعة", en: "Under review" },
  verified: { ar: "تم التحقّق", en: "Verified" },
  assigned: { ar: "تم الإسناد", en: "Assigned" },
  escalated: { ar: "تصعيد", en: "Escalated" },
  resolved: { ar: "تم الإنجاز", en: "Resolved" },
  rejected: { ar: "مرفوض", en: "Rejected" },
};

function caseStatusLabel(status: string, isRtl: boolean): string {
  const m = CASE_STATUS_LABEL[status];
  return m ? (isRtl ? m.ar : m.en) : status;
}

function readStoredDid(): string {
  try {
    return localStorage.getItem(HOWEITY_KEYS.did) ?? "";
  } catch {
    return "";
  }
}

function fmtWhen(iso: string, isRtl: boolean): string {
  try {
    return new Date(iso).toLocaleString(isRtl ? "ar" : "en", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function MyFile() {
  const { isRtl } = useLanguage();
  const [did, setDid] = useState("");
  const [phrase, setPhrase] = useState("");
  const [loading, setLoading] = useState(false);
  const [accesses, setAccesses] = useState<AccessRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDid(readStoredDid());
    setPhrase(getSessionMnemonic());
  }, []);

  const view = useCallback(async () => {
    const mnemonic = (phrase || getSessionMnemonic()).trim();
    const subjectDid = did || readStoredDid();
    if (!subjectDid) {
      setError(isRtl ? "لا توجد هوية على هذا الجهاز. أنشئ هويتك أو استعدها أولاً." : "No identity on this device. Create or recover your identity first.");
      return;
    }
    if (!mnemonic) {
      setError(isRtl ? "أدخل عبارة الاسترداد لفتح سجلّ الوصول." : "Enter your recovery phrase to unlock your access log.");
      return;
    }
    setLoading(true);
    setError(null);
    setAccesses(null);
    try {
      const chRes = await fetch("/api/civil-registry/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ did: subjectDid }),
      });
      if (!chRes.ok) throw new Error("challenge");
      const { nonce } = await chRes.json();
      const signature = await signWithMnemonic(mnemonic, `file_access:${subjectDid}:${nonce}`);
      const res = await fetch("/api/civil-registry/access-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ did: subjectDid, nonce, signature }),
      });
      if (res.status === 401) {
        setError(isRtl ? "تعذّر التحقّق من التوقيع. تأكّد من عبارة الاسترداد." : "Signature didn't verify. Check your recovery phrase.");
        return;
      }
      if (!res.ok) throw new Error("access-log");
      const data = await res.json();
      setAccesses((data.accesses as AccessRow[]) ?? []);
    } catch {
      setError(isRtl ? "تعذّر تحميل سجلّ الوصول. حاول مرّة أخرى." : "Couldn't load your access log. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [did, phrase, isRtl]);

  // ── "My cases" — anchored-case consent management ────────────────────────
  // A second, independent signed surface: the citizen signs case_manage to list
  // the cases THEY anchored to this DID, and to grant/withdraw referral consent
  // per case. Same challenge→sign→POST pattern as the access log above, but a
  // different action ("case_manage") and PII-safe responses.
  const [cases, setCases] = useState<MyCaseRow[] | null>(null);
  const [casesLoading, setCasesLoading] = useState(false);
  const [casesError, setCasesError] = useState<string | null>(null);
  // caseId currently being toggled, so we can disable just that row's control.
  const [togglingCaseId, setTogglingCaseId] = useState<string | null>(null);
  const [consentNotice, setConsentNotice] = useState<string | null>(null);

  // Sign a fresh case_manage challenge and return {subjectDid, nonce, signature}.
  // Throws "no-identity" / "no-phrase" / "challenge" / "sign" so callers can map
  // to friendly bilingual copy. Reused by both the list and the consent toggle.
  const signCaseManage = useCallback(async (): Promise<{ subjectDid: string; nonce: string; signature: string }> => {
    const mnemonic = (phrase || getSessionMnemonic()).trim();
    const subjectDid = did || readStoredDid();
    if (!subjectDid) throw new Error("no-identity");
    if (!mnemonic) throw new Error("no-phrase");
    const chRes = await fetch("/api/civil-registry/challenge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ did: subjectDid }),
    });
    if (!chRes.ok) throw new Error("challenge");
    const { nonce } = await chRes.json();
    const signature = await signWithMnemonic(mnemonic, `case_manage:${subjectDid}:${nonce}`);
    return { subjectDid, nonce, signature };
  }, [did, phrase]);

  const loadCases = useCallback(async () => {
    const subjectDid = did || readStoredDid();
    if (!subjectDid) {
      setCasesError(isRtl ? "لا توجد هوية على هذا الجهاز." : "No identity on this device.");
      return;
    }
    if (!(phrase || getSessionMnemonic()).trim()) {
      setCasesError(isRtl ? "أدخل عبارة الاسترداد أولاً." : "Enter your recovery phrase first.");
      return;
    }
    setCasesLoading(true);
    setCasesError(null);
    setCases(null);
    setConsentNotice(null);
    try {
      const { subjectDid: d, nonce, signature } = await signCaseManage();
      const res = await fetch("/api/cases/mine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ did: d, nonce, signature }),
      });
      if (res.status === 401) {
        setCasesError(isRtl ? "تعذّر التحقّق من التوقيع. تأكّد من عبارة الاسترداد." : "Signature didn't verify. Check your recovery phrase.");
        return;
      }
      if (!res.ok) throw new Error("mine");
      const data = await res.json();
      setCases((data.cases as MyCaseRow[]) ?? []);
    } catch (err) {
      const reason = err instanceof Error ? err.message : "";
      setCasesError(
        reason === "no-phrase"
          ? isRtl ? "أدخل عبارة الاسترداد أولاً." : "Enter your recovery phrase first."
          : isRtl ? "تعذّر تحميل حالاتك. حاول مرّة أخرى." : "Couldn't load your cases. Please try again.",
      );
    } finally {
      setCasesLoading(false);
    }
  }, [did, phrase, isRtl, signCaseManage]);

  const setConsent = useCallback(async (caseId: string, grant: boolean) => {
    setTogglingCaseId(caseId);
    setConsentNotice(null);
    try {
      const { subjectDid: d, nonce, signature } = await signCaseManage();
      const res = await fetch("/api/cases/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ did: d, nonce, signature, caseId, grant }),
      });
      if (res.status === 401) {
        setConsentNotice(isRtl ? "تعذّر التحقّق من التوقيع. حاول مرّة أخرى." : "Signature didn't verify. Please try again.");
        return;
      }
      if (!res.ok) throw new Error("consent");
      const data = await res.json();
      const next = data.referralConsent === true;
      // Optimistically reflect the server's authoritative value into the list.
      setCases((prev) =>
        prev ? prev.map((c) => (c.caseId === caseId ? { ...c, referralConsent: next } : c)) : prev,
      );
      setConsentNotice(
        next
          ? isRtl ? "تم تسجيل موافقتك على الإحالة لهذه الحالة." : "Your consent to refer this case was recorded."
          : isRtl ? "تم سحب موافقتك على الإحالة لهذه الحالة." : "Your referral consent for this case was withdrawn.",
      );
    } catch {
      setConsentNotice(isRtl ? "تعذّر تحديث الموافقة. حاول مرّة أخرى." : "Couldn't update consent. Please try again.");
    } finally {
      setTogglingCaseId(null);
    }
  }, [isRtl, signCaseManage]);

  const hasIdentity = !!(did || readStoredDid());

  return (
    <div className="min-h-screen bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <TrustStrip />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
        <header className="rc-fade-up relative text-center">
          {/* Quiet halo behind the seal — calm, not alarming */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-6 mx-auto h-32 w-32 rounded-full bg-primary/10 blur-2xl"
          />
          <span className="relative mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15 elevation-1">
            <ScrollText className="h-8 w-8" />
          </span>
          <span className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            {isRtl ? "شفافية الوصول" : "Access transparency"}
          </span>
          <h1 className="mt-4 text-display-2 text-balance text-foreground">
            {isRtl ? "ملفّي" : "My File"}
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground text-pretty">
            {isRtl
              ? "في بنّاؤو فلسطين، لا يُفتح ملفّك الكامل إلا بتوقيع مفتاحك أنت. هنا ترى كل مرّة فُتح فيها ملفّك — فإن رأيت وصولاً لم تقم به، فقد تكون عبارة الاسترداد قد تسرّبت."
              : "At Rahma Care, your full file can only be opened by a signature from your own key. Here you see every time it was opened — if you spot an access you didn't make, your recovery phrase may have leaked."}
          </p>
        </header>

        {/* Unlock — the focused "vault" moment */}
        <section className="rc-fade-up rc-stagger-1 mx-auto mt-8 max-w-md overflow-hidden rounded-2xl border border-border bg-card elevation-2">
          {/* Vault lip — a quiet header that frames the unlock as a deliberate act */}
          <div className="flex items-center gap-2.5 border-b border-border/70 bg-muted/30 px-6 py-3.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Lock className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {isRtl ? "افتح خزنتك" : "Unlock your vault"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {isRtl ? "بتوقيع مفتاحك وحده" : "With your key's signature alone"}
              </p>
            </div>
          </div>

          <div className="p-6">
          {!hasIdentity ? (
            <div className="text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                <Lock className="h-6 w-6" />
              </span>
              <p className="mt-3 text-sm text-muted-foreground">
                {isRtl ? "لا توجد هوية سيادية على هذا الجهاز." : "No sovereign identity on this device."}
              </p>
              <Button asChild className="mt-4 gap-2">
                <Link href="/howeity">
                  <Fingerprint className="h-4 w-4" />
                  {isRtl ? "إلى هويتي" : "Go to Howeity"}
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <Label htmlFor="phrase" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <KeyRound className="h-3.5 w-3.5 text-primary" />
                {isRtl ? "عبارة الاسترداد (لن تُحفظ)" : "Recovery phrase (not stored)"}
              </Label>
              <textarea
                id="phrase"
                value={phrase}
                onChange={(e) => setPhrase(e.target.value)}
                rows={2}
                dir="ltr"
                spellCheck={false}
                autoComplete="off"
                placeholder={isRtl ? "اكتب كلماتك الاثنتي عشرة…" : "Enter your twelve words…"}
                className="mt-1.5 w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-sm text-foreground outline-none transition-colors focus:border-primary/60 focus:ring-2 focus:ring-primary/15"
              />
              <Button onClick={() => void view()} disabled={loading} className="mt-3 w-full gap-2">
                <Eye className="h-4 w-4" />
                {isRtl ? "اعرض سجلّ الوصول إلى ملفّي" : "Show my file's access log"}
              </Button>
              <p className="mt-3 flex items-start justify-center gap-1.5 text-center text-[11px] leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-primary/70" />
                <span>
                  {isRtl
                    ? "نوقّع التحدّي محليًّا على جهازك — لا تغادر عبارتك متصفّحك أبداً."
                    : "The challenge is signed locally on your device — your phrase never leaves your browser."}
                </span>
              </p>
            </>
          )}
          </div>
        </section>

        {/* Results */}
        <div className="mt-8">
          <DataState
            isLoading={loading}
            isError={!!error}
            isEmpty={accesses !== null && accesses.length === 0}
            onRetry={() => void view()}
            icon={ShieldCheck}
            skeletonRows={3}
            errorTitle={isRtl ? "تعذّر العرض" : "Couldn't show the log"}
            errorDescription={error ?? ""}
            emptyTitle={isRtl ? "لا وصول مُسجَّل بعد" : "No access recorded yet"}
            emptyDescription={
              isRtl
                ? "لم يُفتح ملفّك الكامل منذ تفعيل سجلّ الوصول. هذا أمر جيّد."
                : "Your full file hasn't been opened since the access log was enabled. That's a good sign."
            }
          >
            {accesses && accesses.length > 0 && (
              <div className="space-y-4">
                <div className="rc-fade-up flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold text-foreground">
                      {isRtl ? "كل وصول إلى ملفّك" : "Every access to your file"}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {isRtl
                        ? `${accesses.length} سِجلّ موثّق`
                        : `${accesses.length} verified ${accesses.length === 1 ? "entry" : "entries"}`}
                    </p>
                  </div>
                  <HonestyBadge status="live" label={{ ar: "مُتاح الآن", en: "Live" }} size="sm" />
                </div>

                {/* Tripwire — clear, but framed as a calm safeguard, not an alarm */}
                <div className="rc-fade-up rc-stagger-1 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {isRtl
                      ? "ينبغي أن يطابق كل سطر هنا نشاطك أنت. إن رأيت وصولاً لا تعرفه، أعِد إنشاء هويتك من جديد (مفتاح جديد) فوراً."
                      : "Every entry here should match something you did. If you see an access you don't recognize, re-create your identity with a fresh key right away."}
                  </span>
                </div>

                <ol className="space-y-2">
                  {accesses.map((a, i) => (
                    <li
                      key={a.id}
                      className={`rc-fade-up rc-stagger-${Math.min(i + 2, 8)} group relative flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 elevation-1 transition-all duration-300 hover:elevation-2 hover:border-primary/25`}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/10">
                        {a.action === "recover" ? <RotateCcw className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-foreground">
                          {ACTION_LABEL[a.action]
                            ? isRtl
                              ? ACTION_LABEL[a.action].ar
                              : ACTION_LABEL[a.action].en
                            : a.action}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Calendar className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                          <span className="tabular-nums">{fmtWhen(a.createdAt, isRtl)}</span>
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>

                <p className="rc-fade-up flex items-center justify-center gap-1.5 text-center text-[11px] leading-relaxed text-muted-foreground">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-primary/60" aria-hidden />
                  <span>
                    {isRtl
                      ? "هذا السجلّ غير قابل للتعديل أو الحذف — حتى من يملك مفتاحك لا يستطيع محوه."
                      : "This log is append-only — it cannot be edited or deleted, not even by whoever holds your key."}
                  </span>
                </p>
              </div>
            )}
          </DataState>
        </div>

        {/* ── My cases — anchored-case referral-consent control ───────────── */}
        {/* Only meaningful for citizens who anchored a request to their DID. We
            keep it on the same signed page so they manage transparency (access
            log) AND control (referral consent) in one trusted place. */}
        {hasIdentity && (
          <section className="rc-fade-up mt-12 border-t border-border/70 pt-10">
            <div className="flex flex-col gap-1 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
                <FolderOpen className="h-6 w-6" />
              </span>
              <h2 className="mt-3 text-display-3 text-balance text-foreground">
                {isRtl ? "حالاتي" : "My cases"}
              </h2>
              <p className="mx-auto mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground text-pretty">
                {isRtl
                  ? "الحالات التي ربطتَها بهويّتك السيادية. هنا وحدك تتحكّم بموافقتك على إحالتها إلى الجهات الشريكة — تمنحها أو تسحبها متى شئت."
                  : "The cases you anchored to your sovereign identity. Here, you alone control your consent to refer them to partner organizations — grant or withdraw it at any time."}
              </p>
            </div>

            <div className="mt-6 text-center">
              <Button
                onClick={() => void loadCases()}
                disabled={casesLoading}
                variant="outline"
                className="gap-2"
              >
                <Eye className="h-4 w-4" />
                {isRtl ? "اعرض حالاتي المرتبطة بهويّتي" : "Show my anchored cases"}
              </Button>
              <p className="mx-auto mt-2 max-w-md text-[11px] leading-relaxed text-muted-foreground">
                {isRtl
                  ? "نوقّع الطلب محليًّا على جهازك — يُعرض رمز التتبّع والحالة فقط، دون أي بيانات شخصية."
                  : "Signed locally on your device — only the tracking code and status are shown, never any personal data."}
              </p>
            </div>

            {/* Consent action result — polite live region, not an alarm. */}
            {consentNotice && (
              <p
                className="rc-fade-up mx-auto mt-4 max-w-md rounded-xl border border-primary/20 bg-primary/5 px-4 py-2.5 text-center text-xs leading-relaxed text-foreground"
                role="status"
                aria-live="polite"
              >
                {consentNotice}
              </p>
            )}

            <div className="mt-6">
              <DataState
                isLoading={casesLoading}
                isError={!!casesError}
                isEmpty={cases !== null && cases.length === 0}
                onRetry={() => void loadCases()}
                icon={FolderOpen}
                skeletonRows={2}
                errorTitle={isRtl ? "تعذّر العرض" : "Couldn't show your cases"}
                errorDescription={casesError ?? ""}
                emptyTitle={isRtl ? "لا حالات مرتبطة بهويّتك" : "No anchored cases"}
                emptyDescription={
                  isRtl
                    ? "لم تربط أي طلب مساعدة بهويّتك السيادية بعد. عند إرسال طلب جديد يمكنك اختيار ربطه بهويّتك."
                    : "You haven't anchored any aid request to your sovereign identity yet. When you submit a new request, you can choose to anchor it."
                }
              >
                {cases && cases.length > 0 && (
                  <ol className="space-y-3">
                    {cases.map((c, i) => {
                      const granted = c.referralConsent === true;
                      const busy = togglingCaseId === c.caseId;
                      return (
                        <li
                          key={c.caseId}
                          className={`rc-fade-up rc-stagger-${Math.min(i + 1, 8)} rounded-2xl border border-border bg-card p-4 elevation-1`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                              <span className="block font-mono text-sm font-bold tracking-wider text-foreground">
                                {c.caseId}
                              </span>
                              <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                                <span className="inline-flex items-center gap-1.5">
                                  <ShieldCheck className="h-3 w-3 shrink-0 text-primary/70" aria-hidden />
                                  {caseStatusLabel(c.status, isRtl)}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                  <Calendar className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                                  <span className="tabular-nums">{fmtWhen(c.createdAt, isRtl)}</span>
                                </span>
                              </span>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                granted
                                  ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "border border-border bg-muted/50 text-muted-foreground"
                              }`}
                            >
                              {granted
                                ? <><Share2 className="h-3 w-3" aria-hidden />{isRtl ? "الإحالة مسموحة" : "Referral allowed"}</>
                                : <><ShieldOff className="h-3 w-3" aria-hidden />{isRtl ? "الإحالة موقوفة" : "Referral held"}</>}
                            </span>
                          </div>

                          <div className="mt-3 flex flex-col gap-2.5 rounded-xl border border-border/60 bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {granted
                                ? isRtl
                                  ? "أنت تسمح بإحالة هذه الحالة إلى جهات شريكة. يمكنك سحب الموافقة في أي وقت."
                                  : "You allow this case to be referred to partner organizations. You can withdraw consent at any time."
                                : isRtl
                                  ? "لن تُحال هذه الحالة إلى أي جهة شريكة حتى تمنح موافقتك."
                                  : "This case will not be referred to any partner organization until you grant consent."}
                            </p>
                            <Button
                              size="sm"
                              variant={granted ? "outline" : "default"}
                              disabled={busy}
                              onClick={() => void setConsent(c.caseId, !granted)}
                              className="shrink-0 gap-1.5"
                              aria-label={
                                granted
                                  ? (isRtl ? `اسحب موافقة الإحالة للحالة ${c.caseId}` : `Withdraw referral consent for case ${c.caseId}`)
                                  : (isRtl ? `امنح موافقة الإحالة للحالة ${c.caseId}` : `Grant referral consent for case ${c.caseId}`)
                              }
                            >
                              {busy ? (
                                <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                              ) : granted ? (
                                <><ShieldOff className="h-3.5 w-3.5" aria-hidden />{isRtl ? "اسحب الموافقة" : "Withdraw consent"}</>
                              ) : (
                                <><Share2 className="h-3.5 w-3.5" aria-hidden />{isRtl ? "اسمح بالإحالة" : "Allow referral"}</>
                              )}
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </DataState>
            </div>
          </section>
        )}
      </main>

      <TrustFooter />
    </div>
  );
}
