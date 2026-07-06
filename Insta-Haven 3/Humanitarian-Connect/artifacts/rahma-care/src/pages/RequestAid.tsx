import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import TrustStrip from "@/components/TrustStrip";
import { useLanguage } from "@/lib/i18n";
import { useCreateCase } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAnnounce } from "@/components/A11yAnnouncer";
import AreaAutocomplete from "@/components/AreaAutocomplete";
import GovernorateFacilityHints from "@/components/GovernorateFacilityHints";
import { caseSubmissionQueue, shouldQueueOnError, type CaseSubmissionPayload } from "@/lib/offline-queue";
import { getSessionMnemonic, signWithMnemonic, HOWEITY_KEYS } from "@/lib/howeity";
import { Clock, ShieldCheck, ChevronRight, Fingerprint, Share2 } from "lucide-react";

// Optional sovereign-anchor fields layered onto the public case-submit body.
// Kept as a standalone shape (not a hard dependency on the generated
// CreateCaseBody) so this remains type-safe whether or not the regenerated
// API client has surfaced these new OPTIONAL fields yet. Merged into the
// payload only on the anchored path; the non-anchored path never sees them.
interface SovereignAnchorFields {
  submitterDid: string;
  submitterNonce: string;
  submitterSignature: string;
  referralConsent: boolean;
}

const GOVERNORATES = [
  { value: "North Gaza", labelKey: "gov.north_gaza" },
  { value: "Gaza City", labelKey: "gov.gaza_city" },
  { value: "Central Gaza", labelKey: "gov.central_gaza" },
  { value: "Khan Yunis", labelKey: "gov.khan_yunis" },
  { value: "Rafah", labelKey: "gov.rafah" },
];

const NEED_TYPES = [
  { value: "food", key: "need.food" },
  { value: "water", key: "need.water" },
  { value: "shelter", key: "need.shelter" },
  { value: "medical", key: "need.medical" },
  { value: "cash", key: "need.cash" },
  { value: "hygiene", key: "need.hygiene" },
  { value: "baby_supplies", key: "need.baby_supplies" },
  { value: "disability_support", key: "need.disability_support" },
  { value: "other", key: "need.other" },
];

const TOTAL_STEPS = 5;

interface FormData {
  fullName: string;
  phone: string;
  contactMethod: string;
  governorate: string;
  area: string;
  familySize: number;
  childrenCount: number;
  elderlyCount: number;
  disabilityCount: number;
  hasPregnancy: boolean;
  hasChronicIllness: boolean;
  urgencyLevel: string;
  needTypes: string[];
  shelterCondition: string;
  description: string;
  consentGiven: boolean;
}

const initial: FormData = {
  fullName: "", phone: "", contactMethod: "whatsapp",
  governorate: "", area: "",
  familySize: 1, childrenCount: 0, elderlyCount: 0, disabilityCount: 0,
  hasPregnancy: false, hasChronicIllness: false,
  urgencyLevel: "", needTypes: [], shelterCondition: "", description: "",
  consentGiven: false,
};

export default function RequestAid() {
  const { t, isRtl } = useLanguage();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormData>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  // Submission outcome — at most ONE of (submitted | queued) at any time.
  // A tagged union prevents the bug where both `successCaseId` and
  // `queuedFingerprint` could be set, with the queued branch silently
  // masking a successful submission on the next render.
  type SubmissionResult =
    | { kind: "submitted"; caseId: string }
    | { kind: "queued"; fingerprint: string };
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const createCase = useCreateCase();
  const { announce, announceAssertive } = useAnnounce();

  // ── Optional sovereign anchor ────────────────────────────────────────────
  // We read the active Howeity session ONCE at mount. The anchor controls are
  // shown ONLY when the submitter has an unlocked identity on this device; for
  // everyone else (the overwhelming majority) the form behaves exactly as today
  // and `anchorToDid` stays false → the non-anchored submit path is unchanged.
  const [identityDid, setIdentityDid] = useState("");
  const [hasUnlockedIdentity, setHasUnlockedIdentity] = useState(false);
  const [anchorToDid, setAnchorToDid] = useState(false);
  const [referralConsent, setReferralConsent] = useState(false);
  const [anchorError, setAnchorError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const did = localStorage.getItem(HOWEITY_KEYS.did) ?? "";
      // Both a DID locator AND an unlocked (session) mnemonic are required: we
      // can only SIGN the case_submit challenge if the key is present this tab.
      if (did && getSessionMnemonic().trim()) {
        setIdentityDid(did);
        setHasUnlockedIdentity(true);
      }
    } catch {
      /* storage blocked → simply no anchor option, public path unaffected */
    }
  }, []);

  const update = <K extends keyof FormData>(key: K, val: FormData[K]) => {
    setForm(prev => ({ ...prev, [key]: val }));
    if (errors[key]) setErrors(prev => ({ ...prev, [key]: undefined }));
  };

  const validateStep = (): boolean => {
    const e: Partial<Record<keyof FormData, string>> = {};
    if (step === 1) {
      if (!form.fullName.trim()) e.fullName = t("form.required");
      if (!form.phone.trim()) e.phone = t("form.required");
    } else if (step === 2) {
      if (!form.governorate) e.governorate = t("form.required");
      if (!form.area.trim()) e.area = t("form.required");
    } else if (step === 4) {
      if (!form.urgencyLevel) e.urgencyLevel = t("form.required");
      if (form.needTypes.length === 0) e.needTypes = t("form.required");
      if (!form.description.trim()) e.description = t("form.required");
    } else if (step === 5) {
      if (!form.consentGiven) e.consentGiven = t("form.required");
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = () => { if (validateStep()) setStep(s => Math.min(s + 1, TOTAL_STEPS)); };
  const handleBack = () => { setStep(s => Math.max(s - 1, 1)); setErrors({}); };

  const handleSubmit = async () => {
    if (!validateStep()) {
      announceAssertive(isRtl ? "يرجى تصحيح الأخطاء في النموذج." : "Please correct the errors in the form.");
      return;
    }
    setAnchorError(null);
    let payload: CaseSubmissionPayload = {
      fullName: form.fullName, phone: form.phone, contactMethod: form.contactMethod,
      governorate: form.governorate, area: form.area,
      familySize: form.familySize, childrenCount: form.childrenCount,
      elderlyCount: form.elderlyCount, disabilityCount: form.disabilityCount,
      hasPregnancy: form.hasPregnancy, hasChronicIllness: form.hasChronicIllness,
      urgencyLevel: form.urgencyLevel as "low" | "medium" | "high" | "critical",
      needTypes: form.needTypes,
      shelterCondition: form.shelterCondition || undefined,
      description: form.description, consentGiven: form.consentGiven,
    };

    // Snapshot of the un-anchored, public-only body. A signed challenge nonce
    // is single-use and time-bound, so it cannot survive a later offline-queue
    // drain — queuing an anchored payload would make the server reject it (401)
    // and the DLQ would then DROP the whole life-critical aid request. So the
    // durable queue always stores this anchor-free snapshot; the anchor is an
    // optional online-only enhancement and is never the reason a request is lost.
    const queuePayload = payload;

    // ── Optional sovereign anchor ──────────────────────────────────────────
    // Only when the submitter explicitly opted in AND has an unlocked identity.
    // Anchoring REQUIRES a server-issued nonce to sign, so it cannot be done
    // offline; if we can't reach the challenge endpoint we surface a clear
    // message rather than silently dropping the anchor. The non-anchored path
    // below is never touched by any of this.
    if (anchorToDid && hasUnlockedIdentity && identityDid) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setAnchorError(isRtl
          ? "ربط الطلب بهويّتك يحتاج اتصالاً بالإنترنت للتوقيع. أعد المحاولة عند عودة الاتصال، أو ألغِ الربط لإرسال الطلب الآن."
          : "Anchoring to your identity needs an internet connection to sign. Try again when you reconnect, or uncheck anchoring to submit now.");
        announceAssertive(isRtl ? "تعذّر ربط الطلب بهويّتك بدون اتصال." : "Couldn't anchor to your identity while offline.");
        return;
      }
      try {
        const mnemonic = getSessionMnemonic().trim();
        if (!mnemonic) throw new Error("no-key");
        const chRes = await fetch("/api/civil-registry/challenge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ did: identityDid }),
        });
        if (!chRes.ok) throw new Error("challenge");
        const { nonce } = await chRes.json();
        const submitterSignature = await signWithMnemonic(mnemonic, `case_submit:${identityDid}:${nonce}`);
        const anchor: SovereignAnchorFields = {
          submitterDid: identityDid,
          submitterNonce: nonce,
          submitterSignature,
          referralConsent,
        };
        // Merge the OPTIONAL anchor fields. The cast keeps this type-safe and
        // forward-compatible regardless of whether the regenerated client type
        // has surfaced these new optional fields yet — the server validates them.
        payload = { ...payload, ...anchor } as CaseSubmissionPayload & SovereignAnchorFields;
      } catch {
        setAnchorError(isRtl
          ? "تعذّر توقيع الربط بهويّتك. تأكّد من فتح هويّتك على هذا الجهاز، أو ألغِ الربط لإرسال الطلب الآن."
          : "Couldn't sign the identity anchor. Make sure your identity is unlocked on this device, or uncheck anchoring to submit now.");
        announceAssertive(isRtl ? "تعذّر توقيع الربط بهويّتك." : "Couldn't sign the identity anchor.");
        return;
      }
    }

    // Fast path: if the browser already knows it's offline, do not even try
    // the network round-trip — go straight to the durable on-device queue.
    // The reporter sees the "saved on this device" success state instantly
    // and the global sync banner takes over from there.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      try {
        const queued = await caseSubmissionQueue.enqueue(queuePayload, "form");
        setResult({ kind: "queued", fingerprint: queued.id });
        announce(isRtl
          ? "تَمَّ حِفظ طَلَبِك على هذا الجِهاز. سَنُرسِلُه تِلقائيًّا عِندَ عَودة الاِتِّصال."
          : "Your request was saved on this device. We will send it automatically when you reconnect.");
      } catch {
        announceAssertive(isRtl ? "تعذّر حِفظ الطَلَب." : "Could not save the request.");
      }
      return;
    }

    createCase.mutate({ data: payload }, {
      onSuccess: (data) => {
        setResult({ kind: "submitted", caseId: data.caseId });
        announce(isRtl ? `تم إرسال الطلب. رمز الحالة ${data.caseId}.` : `Request submitted. Case code ${data.caseId}.`);
      },
      onError: async (err) => {
        // Network-class failure → silently queue so the reporter doesn't
        // have to refill the form. Real server-side errors (4xx/5xx) still
        // surface the existing error UI so we never hide a real problem.
        if (shouldQueueOnError(err)) {
          try {
            const queued = await caseSubmissionQueue.enqueue(queuePayload, "form");
            setResult({ kind: "queued", fingerprint: queued.id });
            announce(isRtl
              ? "تَعَذَّرَ الإِرسال — تَمَّ حِفظ طَلَبِك على هذا الجِهاز وَسَنُرسِلُه تِلقائيًّا عِندَ عَودة الاِتِّصال."
              : "Network unavailable — your request was saved on this device and will be sent automatically when you reconnect.");
            return;
          } catch {
            // Fall through to the normal error UX if even the queue write fails.
          }
        }
        announceAssertive(isRtl ? "تعذّر إرسال الطلب. حاول مجددًا." : "Could not submit the request. Please try again.");
      },
    });
  };

  // ── Queued (offline) success state ─────────────────────────────────────
  // Shown when the form was saved to the on-device queue instead of being
  // submitted. The user keeps their data and a short fingerprint; the real
  // RC-XXXX tracking code is delivered via toast once the queue drains.
  if (result?.kind === "queued") {
    const shortFp = result.fingerprint.slice(-6).toUpperCase();
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Navbar />
        <main id="main-content" tabIndex={-1} className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="w-full max-w-lg text-center" role="status" aria-live="polite" data-testid="request-aid-queued-success">
            <div className="relative w-16 h-16 mx-auto mb-6">
              <div className="relative w-16 h-16 rounded-full bg-amber-500/15 flex items-center justify-center border-2 border-amber-500/30">
                <svg className="w-8 h-8 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 15a4 4 0 014-4h10a4 4 0 010 8H7a4 4 0 01-4-4z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 11V3m0 0l-3 3m3-3l3 3" />
                </svg>
              </div>
            </div>
            <h1 className="text-display-2 text-balance text-foreground mb-3">
              {isRtl ? "تَمَّ حِفظ طَلَبِك على هذا الجِهاز" : "Your request was saved on this device"}
            </h1>
            <p className="text-muted-foreground mb-6 leading-relaxed">
              {isRtl
                ? "لا حاجة لإِعادة التَعبِئة. سَنُرسِل طَلَبَك تِلقائيًّا حالَما يَعود الاِتِّصال، وَسَتَظهَر رِسالة بِرَمز التَتَبُّع (RC-XXXX) فَور القَبول."
                : "You don't need to refill the form. We will send your request automatically the moment your connection returns, and a message with the tracking code (RC-XXXX) will appear as soon as it's accepted."}
            </p>
            <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl p-5 mb-6">
              <div className="text-xs uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-1">
                {isRtl ? "مُعَرِّف مَحَلِّيّ مُؤَقَّت" : "Local reference"}
              </div>
              <div className="text-2xl font-mono font-bold text-amber-900 dark:text-amber-200 tracking-wider">
                Q-{shortFp}
              </div>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-2">
                {isRtl
                  ? "هٰذا مُعَرِّف مَحَلِّيّ لِجِهازِك فَقَط، وَيَختَفي بَعد الإِرسال. الرَّمز الرَّسميّ (RC-XXXX) سَيَصِل بَعد المُزامَنة."
                  : "This is a local reference on your device only — it disappears after sync. The official tracking code (RC-XXXX) arrives after sync."}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                variant="outline"
                onClick={() => { setForm(initial); setStep(1); setResult(null); setAnchorToDid(false); setReferralConsent(false); setAnchorError(null); }}
                data-testid="request-aid-queued-new"
              >
                {t("request.success.new_request")}
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (result?.kind === "submitted") {
    const successCaseId = result.caseId;
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Navbar />
        <main id="main-content" tabIndex={-1} className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="w-full max-w-lg text-center" role="status" aria-live="polite">
            <div className="relative w-16 h-16 mx-auto mb-6 rc-fade-up">
              <span className="absolute inset-0 rounded-full bg-primary/15 rc-pulse-dot" aria-hidden />
              <div className="relative w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center border-2 border-primary/30">
                <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
            </div>
            <h1 className="text-display-2 text-balance text-foreground mb-3 rc-fade-up rc-stagger-1">{t("request.success.title")}</h1>
            <p className="text-muted-foreground mb-8 rc-fade-up rc-stagger-2">{t("request.success.subtitle")}</p>
            <div className="bg-primary/5 border border-primary/20 rounded-xl p-6 mb-8 rc-fade-up rc-stagger-3 rc-lift">
              <div className="text-sm text-muted-foreground mb-2">{t("request.success.case_id")}</div>
              <div className="text-3xl font-bold text-primary tracking-wider font-mono">{successCaseId}</div>
              <p className="text-sm text-muted-foreground mt-3">{t("request.success.keep_id")}</p>
            </div>

            {/* Forwarding to partner organizations — honest, recorded/pending state.
                No automatic submission happens; our human team reviews and forwards
                cases manually. We never claim a request was filed with any partner. */}
            <div className="rounded-2xl p-6 mb-8 text-start relative overflow-hidden rc-fade-up rc-stagger-4 border border-border bg-card shadow-sm">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-xl bg-primary/10 border border-primary/20 text-primary mt-1 flex-shrink-0">
                  <Clock className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 mb-2 border border-amber-500/30">
                    {isRtl ? "قيد المراجعة" : "Pending review"}
                  </span>

                  <h3 className="text-lg font-bold text-foreground mb-1 leading-snug">
                    {isRtl ? "الإحالة إلى الجهات الشريكة" : "Forwarding to partner organizations"}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                    {isRtl
                      ? "تَمَّ تَسجيل طَلَبِك لَدَينا. يُراجِع فَريقٌ بَشَريّ كُلَّ حالة، وَعِندَ توَفُّر تَطابُق مُناسِب يُحيلُ طَلَبَك يَدَوِيًّا إِلى جِهاتٍ شَريكة مِثل الأونروا أو الهِلال الأحمَر أو بَرنامَج الأغذِية العالَميّ. لا يَتِمّ أيّ تَقديمٍ آليّ، وَلَن نَدَّعي أنَّ طَلَبَك قُدِّمَ لِأيِّ جِهة قَبلَ أن يَحدُثَ ذٰلِك فِعلًا."
                      : "Your request has been recorded with us. A human team reviews every case and, when a suitable match is available, forwards it manually to partner organizations such as UNRWA, the Red Crescent, or the World Food Programme. Nothing is submitted automatically, and we will never claim your request was filed with a partner before that actually happens."}
                  </p>

                  <div className="flex items-center gap-2 text-sm text-foreground/80 bg-muted/40 rounded-xl border border-border/60 px-4 py-3">
                    <ShieldCheck className="w-4 h-4 flex-shrink-0 text-primary" />
                    <span>
                      {isRtl
                        ? "أيّ خُطوة فِعليّة فِي الإِحالة سَتَظهَر فِي السِّجِلّ الزَّمَنيّ لِحالَتِك."
                        : "Any real step in forwarding will appear on your case timeline."}
                    </span>
                  </div>

                  <Link
                    href={`/track?id=${successCaseId}`}
                    className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:text-primary/80 underline underline-offset-2"
                  >
                    {isRtl ? "عرض السجل الزمني لحالتي" : "View my case timeline"}
                    <ChevronRight className="w-4 h-4 rtl-flip-auto" />
                  </Link>
                </div>
              </div>
            </div>

            <div className="bg-card rounded-xl border p-5 mb-8 text-start rc-fade-up rc-stagger-5">
              <h3 className="font-semibold text-foreground mb-2">{t("request.success.next")}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{t("request.success.next_desc")}</p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3 justify-center">
              <Button asChild>
                <Link href={`/track?id=${successCaseId}`}>
                  {isRtl ? "تتبّع حالتي" : "Track my case"}
                </Link>
              </Button>
              {anchorToDid && hasUnlockedIdentity ? (
                <Button asChild variant="outline">
                  <Link href="/my-file">
                    {isRtl ? "افتح ملفّي وتحكّم بالموافقة" : "Open my file & consent"}
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link href="/howeity">
                    {isRtl ? "أنشئ هويّة سيادية لتتبّع خاص" : "Create a sovereign identity"}
                  </Link>
                </Button>
              )}
              <Button variant="ghost" onClick={() => { setForm(initial); setStep(1); setResult(null); setAnchorToDid(false); setReferralConsent(false); setAnchorError(null); }}>
                {t("request.success.new_request")}
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10">
        <div className="container mx-auto max-w-2xl">
          <div className="mb-6">
            <h1 className="text-display-2 text-balance text-foreground">{t("request.title")}</h1>
            <p className="text-muted-foreground text-sm mt-1">{t("request.subtitle")}</p>
            <Link
              href="/request-aid/voice"
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/15"
              data-testid="link-voice-mode"
            >
              <span aria-hidden>🎤</span>
              {t("request.voice_link")}
            </Link>
          </div>

          <TrustStrip className="mb-8" />

          {/* What happens after you submit — only on step 1 */}
          {step === 1 && (
            <div
              className="mb-8 rounded-xl border border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/20 p-5"
              data-testid="request-aid-intro-panel"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-300 mb-3">
                {isRtl ? "ما الَّذي يَحدُث بَعد إِرسال طَلَبِك" : "What happens after you submit"}
              </p>
              <ol className="space-y-2.5">
                <li className="flex items-start gap-3 text-sm text-foreground leading-relaxed" data-testid="intro-promise-1">
                  <span className="flex-shrink-0 inline-flex items-center justify-center h-5 w-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold mt-0.5">1</span>
                  <span>
                    {isRtl
                      ? "تَستَغرِق التَعبِئة ٢ إِلى ٣ دَقائِق. لا حاجة لِرَقم هُويّة وَطَنيّة."
                      : "The form takes 2–3 minutes. No national ID number is required."}
                  </span>
                </li>
                <li className="flex items-start gap-3 text-sm text-foreground leading-relaxed" data-testid="intro-promise-2">
                  <span className="flex-shrink-0 inline-flex items-center justify-center h-5 w-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold mt-0.5">2</span>
                  <span>
                    {isRtl
                      ? "تَحصُل فَورًا عَلى رَمز تَتَبُّع (RC-XXXX) — اِحفَظهُ لِمُتابَعة طَلَبِك."
                      : "You get a tracking code immediately (RC-XXXX) — keep it to follow your request."}
                  </span>
                </li>
                <li className="flex items-start gap-3 text-sm text-foreground leading-relaxed" data-testid="intro-promise-3">
                  <span className="flex-shrink-0 inline-flex items-center justify-center h-5 w-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold mt-0.5">3</span>
                  <span>
                    {isRtl
                      ? "فَريق بَشَريّ يُراجِع كُلّ طَلَب. لا رَفض آليّ. كُلّ قَرار يُكتَب لَهُ سَبَب."
                      : "A human team reviews every request. No automatic rejections. Every decision has a written reason."}
                  </span>
                </li>
                <li className="flex items-start gap-3 text-sm text-foreground leading-relaxed" data-testid="intro-promise-4">
                  <span className="flex-shrink-0 inline-flex items-center justify-center h-5 w-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold mt-0.5">4</span>
                  <span>
                    {isRtl ? (
                      <>
                        بَياناتُك لا تُباع وَلا تُشارَك دون مُوافَقَتِك.{" "}
                        <Link href="/trust" className="font-semibold text-emerald-700 dark:text-emerald-300 underline underline-offset-2" data-testid="intro-trust-link">
                          اِقرأ عَهد الصِدق وَالخُصوصيّة
                        </Link>
                        .
                      </>
                    ) : (
                      <>
                        Your data is never sold or shared without your consent.{" "}
                        <Link href="/trust" className="font-semibold text-emerald-700 dark:text-emerald-300 underline underline-offset-2" data-testid="intro-trust-link">
                          Read the honesty &amp; privacy contract
                        </Link>
                        .
                      </>
                    )}
                  </span>
                </li>
              </ol>
            </div>
          )}

          {/* Step progress */}
          <p
            className="text-sm font-medium text-muted-foreground mb-3"
            aria-live="polite"
          >
            {isRtl ? `الخطوة ${step} من ${TOTAL_STEPS}` : `Step ${step} of ${TOTAL_STEPS}`}
          </p>
          <div
            className="flex items-center gap-2 mb-8"
            role="progressbar"
            aria-valuenow={step}
            aria-valuemin={1}
            aria-valuemax={TOTAL_STEPS}
            aria-label={isRtl ? "تقدّم النموذج" : "Form progress"}
          >
            {Array.from({ length: TOTAL_STEPS }, (_, i) => i + 1).map(s => (
              <React.Fragment key={s}>
                <div className={`relative w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300 flex-shrink-0 ${
                  s < step ? "bg-primary text-primary-foreground scale-100" :
                  s === step ? "bg-primary text-primary-foreground ring-4 ring-primary/20 scale-110 shadow-md" :
                  "bg-muted text-muted-foreground scale-100"
                }`}>
                  {s === step && (
                    <span className="absolute inset-0 rounded-full bg-primary/20 rc-pulse-dot" aria-hidden />
                  )}
                  <span className="relative">{s < step ? "✓" : s}</span>
                </div>
                {s < TOTAL_STEPS && (
                  <div className="relative flex-1 h-0.5 bg-border overflow-hidden">
                    <div
                      className={`absolute inset-y-0 start-0 bg-primary transition-all duration-500 ease-out ${s < step ? "w-full" : "w-0"}`}
                    />
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>

          <div key={step} className="bg-card rounded-xl border shadow-sm p-6 rc-fade-up">
            <h2 className="text-lg font-semibold text-foreground mb-6">{t(`request.step${step}.title`)}</h2>

            {step === 1 && (
              <div className="space-y-5">
                <Field label={t("request.fullName")} error={errors.fullName} required>
                  <Input value={form.fullName} onChange={e => update("fullName", e.target.value)} />
                </Field>
                <Field label={t("request.phone")} error={errors.phone} required>
                  <Input value={form.phone} onChange={e => update("phone", e.target.value)} placeholder="+970 59 123 4567" dir="ltr" style={{ unicodeBidi: "isolate" }} />
                </Field>
                <Field label={t("request.contactMethod")}>
                  <Select value={form.contactMethod} onValueChange={v => update("contactMethod", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="whatsapp">{t("request.contactMethod.whatsapp")}</SelectItem>
                      <SelectItem value="phone">{t("request.contactMethod.phone")}</SelectItem>
                      <SelectItem value="email">{t("request.contactMethod.email")}</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <Field label={t("request.governorate")} error={errors.governorate} required>
                  <Select value={form.governorate} onValueChange={v => update("governorate", v)}>
                    <SelectTrigger><SelectValue placeholder={t("request.governorate")} /></SelectTrigger>
                    <SelectContent>
                      {GOVERNORATES.map(g => (
                        <SelectItem key={g.value} value={g.value}>{t(g.labelKey)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={t("request.area")} error={errors.area} required>
                  <AreaAutocomplete
                    governorate={form.governorate}
                    value={form.area}
                    onChange={(v) => update("area", v)}
                    data-testid="input-request-area"
                  />
                </Field>
                <GovernorateFacilityHints governorate={form.governorate} />
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <Field label={t("request.familySize")} required>
                    <Input type="number" min={1} value={form.familySize} onChange={e => update("familySize", parseInt(e.target.value) || 1)} dir="ltr" />
                  </Field>
                  <Field label={t("request.childrenCount")}>
                    <Input type="number" min={0} value={form.childrenCount} onChange={e => update("childrenCount", parseInt(e.target.value) || 0)} dir="ltr" />
                  </Field>
                  <Field label={t("request.elderlyCount")}>
                    <Input type="number" min={0} value={form.elderlyCount} onChange={e => update("elderlyCount", parseInt(e.target.value) || 0)} dir="ltr" />
                  </Field>
                  <Field label={t("request.disabilityCount")}>
                    <Input type="number" min={0} value={form.disabilityCount} onChange={e => update("disabilityCount", parseInt(e.target.value) || 0)} dir="ltr" />
                  </Field>
                </div>
                <div className="space-y-3 pt-2">
                  <label className="flex items-start gap-3 cursor-pointer p-3 rounded-lg hover:bg-muted transition-colors border border-transparent hover:border-border">
                    <Checkbox checked={form.hasPregnancy} onCheckedChange={v => update("hasPregnancy", !!v)} className="mt-0.5" />
                    <span className="text-sm leading-snug">{t("request.hasPregnancy")}</span>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer p-3 rounded-lg hover:bg-muted transition-colors border border-transparent hover:border-border">
                    <Checkbox checked={form.hasChronicIllness} onCheckedChange={v => update("hasChronicIllness", !!v)} className="mt-0.5" />
                    <span className="text-sm leading-snug">{t("request.hasChronicIllness")}</span>
                  </label>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-5">
                <Field label={t("request.urgencyLevel")} error={errors.urgencyLevel} required>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1" role="radiogroup" aria-label={t("request.urgencyLevel")}>
                    {["low", "medium", "high", "critical"].map(u => {
                      const selected = form.urgencyLevel === u;
                      return (
                        <label
                          key={u}
                          className={`flex items-start gap-3 cursor-pointer min-h-[44px] p-3 rounded-lg transition-colors border ${
                            selected
                              ? "bg-primary/10 border-primary"
                              : "border-transparent hover:bg-muted hover:border-border"
                          }`}
                        >
                          <input
                            type="radio"
                            name="urgencyLevel"
                            value={u}
                            checked={selected}
                            onChange={() => update("urgencyLevel", u)}
                            className="mt-0.5 h-4 w-4 accent-primary"
                          />
                          <span className="text-sm leading-snug">{t(`urgency.${u}`)}</span>
                        </label>
                      );
                    })}
                  </div>
                </Field>
                <Field label={t("request.needTypes")} error={errors.needTypes} required>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1">
                    {NEED_TYPES.map(({ value, key }) => (
                      <label key={value} className="flex items-start gap-3 text-sm cursor-pointer min-h-[44px] p-3 rounded-lg hover:bg-muted transition-colors border border-transparent hover:border-border">
                        <Checkbox
                          checked={form.needTypes.includes(value)}
                          onCheckedChange={checked => {
                            update("needTypes", checked
                              ? [...form.needTypes, value]
                              : form.needTypes.filter(n => n !== value));
                          }}
                          className="mt-0.5"
                        />
                        <span className="leading-snug">{t(key)}</span>
                      </label>
                    ))}
                  </div>
                </Field>
                <Field label={t("request.shelterCondition")}>
                  <Input value={form.shelterCondition} onChange={e => update("shelterCondition", e.target.value)} />
                </Field>
                <Field label={t("request.description")} error={errors.description} required>
                  <Textarea value={form.description} onChange={e => update("description", e.target.value)} rows={4} />
                </Field>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-6">
                <div className="bg-muted/50 rounded-lg p-4 space-y-3 text-sm">
                  <ReviewRow label={t("request.fullName")} val={form.fullName} />
                  <ReviewRow label={t("request.phone")} val={form.phone} />
                  <ReviewRow label={t("request.governorate")} val={form.governorate} />
                  <ReviewRow label={t("request.area")} val={form.area} />
                  <ReviewRow label={t("request.familySize")} val={String(form.familySize)} />
                  <ReviewRow label={t("request.urgencyLevel")} val={t(`urgency.${form.urgencyLevel}`)} />
                  <ReviewRow label={t("request.needTypes")} val={form.needTypes.map(n => t(`need.${n}`)).join(" · ")} />
                  <ReviewRow label={t("request.description")} val={form.description} />
                </div>
                <p className="text-xs text-muted-foreground">{t("request.review.submit_note")}</p>
                <div className="flex items-start gap-3 p-4 bg-card border rounded-lg">
                  <Checkbox id="consent" checked={form.consentGiven} onCheckedChange={v => update("consentGiven", !!v)} className="mt-0.5" />
                  <label htmlFor="consent" className="text-sm text-foreground cursor-pointer leading-relaxed">{t("request.consent")}</label>
                </div>
                {errors.consentGiven && <p className="text-sm text-destructive">{errors.consentGiven}</p>}

                {/* ── Optional sovereign anchor ─────────────────────────────
                    Shown ONLY to submitters with an unlocked Howeity identity.
                    Everyone else never sees this and submits exactly as before. */}
                {hasUnlockedIdentity && (
                  <div
                    className="rc-fade-up rounded-xl border border-primary/20 bg-primary/5 p-4"
                    data-testid="request-aid-anchor-panel"
                  >
                    <p className="mb-3 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                      <Fingerprint className="h-3.5 w-3.5" aria-hidden />
                      {isRtl ? "اختياري — هويّتك السيادية" : "Optional — your sovereign identity"}
                    </p>

                    <label className="flex items-start gap-3 cursor-pointer">
                      <Checkbox
                        id="anchor-did"
                        checked={anchorToDid}
                        onCheckedChange={(v) => {
                          const on = !!v;
                          setAnchorToDid(on);
                          if (!on) setReferralConsent(false);
                          setAnchorError(null);
                        }}
                        className="mt-0.5"
                        data-testid="request-aid-anchor-checkbox"
                      />
                      <label htmlFor="anchor-did" className="text-sm text-foreground cursor-pointer leading-relaxed">
                        {isRtl
                          ? "اربط هذا الطلب بهويّتي السيادية (لأتمكّن من تتبّعه والتحكّم بموافقة الإحالة)"
                          : "Anchor this request to my sovereign identity (so I can track it and control referral consent)"}
                      </label>
                    </label>

                    {anchorToDid && (
                      <div className="mt-3 ms-7 space-y-3">
                        <label className="flex items-start gap-3 cursor-pointer rounded-lg border border-border/60 bg-card/60 p-3">
                          <Checkbox
                            id="referral-consent"
                            checked={referralConsent}
                            onCheckedChange={(v) => setReferralConsent(!!v)}
                            className="mt-0.5"
                            data-testid="request-aid-referral-consent-checkbox"
                          />
                          <label htmlFor="referral-consent" className="text-sm text-foreground cursor-pointer leading-relaxed">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <Share2 className="h-3.5 w-3.5 text-primary" aria-hidden />
                              {isRtl
                                ? "أوافق على إحالة حالتي إلى الجهات الشريكة"
                                : "I consent to my case being referred to partner organizations"}
                            </span>
                            <span className="mt-1 block text-xs text-muted-foreground">
                              {isRtl
                                ? "يمكنك سحب هذه الموافقة في أي وقت من صفحة «ملفّي»."
                                : "You can withdraw this consent at any time from the “My File” page."}
                            </span>
                          </label>
                        </label>
                        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                          <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-primary/70" aria-hidden />
                          <span>
                            {isRtl
                              ? "نوقّع الربط محليًّا على جهازك. بدون موافقتك لن تُحال حالتك إلى أي جهة شريكة."
                              : "The anchor is signed locally on your device. Without your consent, your case will not be referred to any partner."}
                          </span>
                        </p>
                      </div>
                    )}

                    {anchorError && (
                      <p className="mt-3 text-sm text-destructive" role="alert">
                        {anchorError}
                      </p>
                    )}
                  </div>
                )}

                {createCase.isError && (
                  <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-sm border border-destructive/20">{t("common.error")}</div>
                )}
              </div>
            )}

            <div className={`flex items-center mt-8 ${step > 1 ? "justify-between" : "justify-end"}`}>
              {step > 1 && <Button variant="outline" onClick={handleBack}>{t("form.back")}</Button>}
              {step < TOTAL_STEPS ? (
                <Button onClick={handleNext}>{t("form.next")}</Button>
              ) : (
                <Button onClick={handleSubmit} disabled={createCase.isPending} className="h-11 min-w-32">
                  {createCase.isPending ? (
                    <span className="inline-flex items-center gap-2.5">
                      <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                      <span>{t("form.submitting")}</span>
                    </span>
                  ) : t("form.submit")}
                </Button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function Field({ label, children, error, required }: { label: string; children: React.ReactNode; error?: string; required?: boolean }) {
  const fieldId = React.useId();
  const errorId = `${fieldId}-error`;
  // Try to attach a11y props onto the first child (Input/Textarea/Select).
  const child = React.Children.only(children) as React.ReactElement;
  type A11yProps = {
    id?: string;
    "aria-required"?: boolean;
    "aria-invalid"?: boolean;
    "aria-describedby"?: string;
  };
  const enhanced = React.cloneElement(child, {
    id: (child.props as A11yProps).id ?? fieldId,
    "aria-required": required || undefined,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? errorId : undefined,
  } as A11yProps);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={(child.props as A11yProps).id ?? fieldId} className="text-sm font-medium">
        {label}{required && <span className="text-destructive ms-1" aria-hidden="true">*</span>}
        {required && <span className="sr-only"> (required)</span>}
      </Label>
      {enhanced}
      {error && (
        <p id={errorId} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function ReviewRow({ label, val }: { label: string; val: string }) {
  return (
    <div className="flex gap-2">
      <span className="text-muted-foreground min-w-32 shrink-0">{label}:</span>
      <span className="text-foreground font-medium">{val || "—"}</span>
    </div>
  );
}
