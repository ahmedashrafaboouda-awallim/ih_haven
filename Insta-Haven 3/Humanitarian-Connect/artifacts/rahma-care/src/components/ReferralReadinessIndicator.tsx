import React, { useMemo } from "react";
import { useLanguage } from "@/lib/i18n";
import { ShieldAlert, ShieldCheck, ShieldQuestion, ArrowUp } from "lucide-react";
import {
  parseLatestVerification,
  parseLatestVerificationDetails,
} from "./VerificationProgressBadge";

interface CaseNoteLike {
  id?: string;
  content?: string;
  createdAt?: string | number | Date;
}

interface Props {
  notes: CaseNoteLike[] | undefined | null;
  caseStatus?: string | null;
  /**
   * DOM id of the verification checklist panel — used by the
   * "Open the checklist" jump button to scroll the page up.
   * Defaults to "verification-checklist".
   */
  checklistAnchor?: string;
}

const TYPICAL_CHECKS_AR = [
  "هُويّة مُقَدِّم الطَلَب",
  "قَناة تَواصُل تَعمَل",
  "اتِّساق المَوقِع",
  "تَركيبة الأُسرة",
  "نَوع الحاجة وَوَصفُها",
  "غِياب طَلَب مُكَرَّر",
  "نِطاق الإِحالة مَفهوم",
];

const TYPICAL_CHECKS_EN = [
  "Applicant identity",
  "Working contact channel",
  "Location consistency",
  "Household composition",
  "Need type and description",
  "No duplicate request",
  "Referral scope is understood",
];

/**
 * Bridge banner between VerificationChecklistPanel and ReferralDraftPanel.
 *
 * Reads the most recent verification-checklist note (parser shared with
 * VerificationProgressBadge) and tells the staff member, in plain calm
 * language, whether the case is referral-ready, partially ready, or
 * not yet ready. Renders no claims about the partner's decision —
 * partners always make the final call — only states what we can say
 * about OUR side of the readiness.
 *
 * Now also offers a one-click jump back to the checklist when state is
 * amber/red, plus a soft summary of what verification typically checks
 * (no PII, no body of the note, just the field labels) so the staff
 * understands what "incomplete" actually means.
 */
export default function ReferralReadinessIndicator({
  notes,
  caseStatus,
  checklistAnchor = "verification-checklist",
}: Props) {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const parsed = useMemo(() => parseLatestVerification(notes), [notes]);
  const detailed = useMemo(
    () => parseLatestVerificationDetails(notes),
    [notes],
  );
  // Names of the items that are still unchecked in the most recent note.
  // Empty when verification is fully done OR when the latest note is from
  // the older format that didn't include per-item lines.
  const missingItemLabels = useMemo<string[]>(() => {
    if (!detailed) return [];
    return detailed.items.filter((i) => !i.done).map((i) => i.label);
  }, [detailed]);

  let state: "ready" | "partial" | "not_started";
  let label: string;
  let detail: string;
  let Icon = ShieldQuestion;
  let cls = "";

  if (caseStatus === "verified" || (parsed && parsed.done === parsed.total)) {
    state = "ready";
    Icon = ShieldCheck;
    label = t("جاهِز لِلإِحالة", "Ready for referral");
    detail = t(
      "اكتَمَل التَحَقُّق الداخِليّ. يُمكِنُك صياغة رِسالة إِحالة لِلشَريك. القَرار النِهائيّ يَعود لِلشَريك.",
      "Internal verification is complete. You may draft a referral to the partner. The partner makes the final decision.",
    );
    cls =
      "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-100";
  } else if (parsed && parsed.done > 0 && parsed.done < parsed.total) {
    state = "partial";
    Icon = ShieldQuestion;
    label = t(
      `تَحَقُّق جُزئيّ (${parsed.done}/${parsed.total})`,
      `Partial verification (${parsed.done}/${parsed.total})`,
    );
    detail = t(
      "يُسمَح بِصياغة الإِحالة، لٰكِنّ الشَريك قَد يَرفُض الحالة لِنَقص التَحَقُّق. أَكمِل ما تَبَقّى مِن قائِمة الفَحص قَبل الإِرسال إِن أَمكَن.",
      "Drafting is allowed, but the partner may decline due to incomplete verification. Complete the remaining checklist items before sending if possible.",
    );
    cls =
      "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-100";
  } else {
    state = "not_started";
    Icon = ShieldAlert;
    label = t("التَحَقُّق لَم يَبدَأ بَعد", "Verification not started");
    detail = t(
      "نَنصَح بِبَدء قائِمة التَحَقُّق قَبل صياغة أَيّ إِحالة. الإِحالات بِدون تَحَقُّق تُضعِف الثِقة مَع الشُرَكاء.",
      "We recommend starting the verification checklist before drafting any referral. Unverified referrals weaken trust with partners.",
    );
    cls =
      "bg-red-50 border-red-200 text-red-900 dark:bg-red-950/30 dark:border-red-800 dark:text-red-100";
  }

  const handleJump = () => {
    if (typeof document === "undefined") return;
    const el = document.getElementById(checklistAnchor);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    // Visually highlight the target briefly so the user notices the move.
    el.classList.add("ring-2", "ring-primary/40", "ring-offset-2", "transition-all");
    window.setTimeout(() => {
      el.classList.remove("ring-2", "ring-primary/40", "ring-offset-2", "transition-all");
    }, 1600);
  };

  const showCheckList = state !== "ready";

  return (
    <div
      className={`rounded-lg border p-3.5 ${cls}`}
      data-testid="referral-readiness-indicator"
      data-state={state}
      role="status"
    >
      <div className="flex items-start gap-2.5">
        <Icon className="h-5 w-5 mt-0.5 flex-shrink-0" aria-hidden />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold leading-snug">{label}</p>
          <p className="text-[12.5px] mt-1 leading-relaxed opacity-90">{detail}</p>

          {showCheckList && (
            <div className="mt-3 space-y-2">
              <p className="text-[11.5px] font-medium opacity-90">
                {missingItemLabels.length > 0
                  ? t(
                      `ما تَبَقّى عَلَيكَ (${missingItemLabels.length}):`,
                      `What's still missing (${missingItemLabels.length}):`,
                    )
                  : t(
                      "ما الَّذي يَفحَصُهُ التَحَقُّق عادةً:",
                      "What verification typically checks:",
                    )}
              </p>
              <ul
                className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11.5px] opacity-85"
                data-testid="referral-readiness-missing-list"
              >
                {(missingItemLabels.length > 0
                  ? missingItemLabels
                  : isRtl
                    ? TYPICAL_CHECKS_AR
                    : TYPICAL_CHECKS_EN
                ).map((c, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-1.5"
                    data-testid={
                      missingItemLabels.length > 0
                        ? `referral-readiness-missing-item-${i}`
                        : undefined
                    }
                  >
                    <span className="mt-1.5 inline-block w-1 h-1 rounded-full bg-current opacity-60 flex-shrink-0" />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={handleJump}
                className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-md text-[12px] font-medium bg-white/60 hover:bg-white/90 dark:bg-black/20 dark:hover:bg-black/40 border border-current/20 transition-colors"
              >
                <ArrowUp className="h-3 w-3" aria-hidden />
                {t("اِفتَح قائِمة الفَحص", "Open the checklist")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
