import React, { useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import HonestyBadge from "@/components/HonestyBadge";
import { Send, Loader2, AlertTriangle, ShieldQuestion } from "lucide-react";

interface PartnerType {
  id: string;
  ar: string;
  en: string;
}

const PARTNER_TYPES: PartnerType[] = [
  { id: "medical_clinic",   ar: "عِيادة / فَريق طِبّيّ",      en: "Medical clinic / team" },
  { id: "ngo",              ar: "مُنَظَّمة غَير حُكوميّة",     en: "NGO" },
  { id: "shelter_provider", ar: "مَأوى / مَواد إِنشائيّة",    en: "Shelter / shelter materials" },
  { id: "food_provider",    ar: "مَطبَخ / مُورِّد طَعام",      en: "Kitchen / food provider" },
  { id: "evacuation",       ar: "تَنسيق إِخلاء طِبّيّ",        en: "Medical evacuation coordination" },
  { id: "mental_health",    ar: "دَعم نَفسيّ / صَدَمات",       en: "Mental-health / trauma support" },
  { id: "other",            ar: "أُخرى",                       en: "Other" },
];

interface AddNoteFn {
  mutate: (
    args: { id: string; data: { content: string } },
    opts?: { onSuccess?: () => void; onError?: (err: unknown) => void },
  ) => void;
  isPending?: boolean;
}

interface Props {
  caseRowId: string;
  caseId: string;
  canEdit: boolean;
  addNote: AddNoteFn;
  onSaved?: () => void;
  /**
   * Optional readiness signal coming from ReferralReadinessIndicator's parse:
   *   - "ready": green, hide advisory
   *   - "partial" | "not_started": show advisory ribbon at top of panel
   * Never blocks submission — this is calm guidance, not a gate.
   */
  readinessHint?: "ready" | "partial" | "not_started";
}

export default function ReferralDraftPanel({
  caseRowId,
  caseId,
  canEdit,
  addNote,
  onSaved,
  readinessHint,
}: Props) {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const [partnerType, setPartnerType] = useState("");
  const [shared, setShared] = useState("");
  const [why, setWhy] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const partnerLabel = PARTNER_TYPES.find((p) => p.id === partnerType);

  const canSave =
    canEdit && partnerType.length > 0 && shared.trim().length > 0 && why.trim().length > 0;

  function buildNoteText(): string {
    const head = t(
      `إِحالة (مُسَوَّدة) — حالة ${caseId}`,
      `Referral (draft) — case ${caseId}`,
    );
    const partner = partnerLabel
      ? `${t("الجِهة المُستَهدَفة", "Target partner")}: ${isRtl ? partnerLabel.ar : partnerLabel.en}`
      : "";
    const sharedLine = `${t("ما الّذي يُشارَك", "What is shared")}: ${shared.trim()}`;
    const whyLine = `${t("لِماذا", "Why")}: ${why.trim()}`;
    const contactLine = contact.trim()
      ? `${t("مَلحوظة تَواصُل", "Contact note")}: ${contact.trim()}`
      : "";
    const footer = t(
      "تُصبِح الإِحالة فَعّالة فَقَط بَعد مُوافَقة بَشَريّة على الجانِبَين.",
      "This referral becomes active only after human approval on both sides.",
    );
    return [head, "", partner, sharedLine, whyLine, contactLine, "", footer]
      .filter(Boolean)
      .join("\n");
  }

  function handleSave() {
    if (!canSave || busy) return;
    setBusy(true);
    setError(null);
    addNote.mutate(
      { id: caseRowId, data: { content: buildNoteText() } },
      {
        onSuccess: () => {
          setBusy(false);
          setSavedAt(new Date().toLocaleTimeString());
          setShared("");
          setWhy("");
          setContact("");
          onSaved?.();
        },
        onError: (err: unknown) => {
          setBusy(false);
          setError(err instanceof Error ? err.message : String(err));
        },
      },
    );
  }

  return (
    <div className="bg-card rounded-xl border shadow-sm p-5">
      <div className="flex items-start justify-between gap-3 mb-4 pb-3 border-b">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Send className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-foreground leading-tight">
              {t("مُسَوَّدة إِحالة", "Referral draft")}
            </h3>
            <p className="text-[12px] text-muted-foreground mt-0.5">
              {t(
                "حَضِّر نَصّ الإِحالة دون وَعد بِنَتيجة — ثُمَّ يُحفَظ كَمُلاحَظة",
                "Compose a referral with no outcome promise — saved as a note",
              )}
            </p>
          </div>
        </div>
        <HonestyBadge
          status="partial"
          label={{ ar: "يُحفَظ كَمُلاحَظة", en: "Saved as note" }}
          size="sm"
        />
      </div>

      {readinessHint && readinessHint !== "ready" && (
        <div
          className={`mb-4 rounded-lg border p-3 flex items-start gap-2.5 text-[12.5px] leading-relaxed ${
            readinessHint === "not_started"
              ? "bg-red-50 border-red-200 text-red-900 dark:bg-red-950/30 dark:border-red-800 dark:text-red-100"
              : "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-100"
          }`}
          data-testid="referral-readiness-ribbon"
        >
          {readinessHint === "not_started" ? (
            <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" aria-hidden />
          ) : (
            <ShieldQuestion className="h-4 w-4 mt-0.5 flex-shrink-0" aria-hidden />
          )}
          <span>
            {readinessHint === "not_started"
              ? t(
                  "لَم يَبدَأ التَحَقُّق بَعد. يُمكِنُك صياغة الإِحالة، لٰكِنّ كَثيرًا مِن الشُرَكاء يَرفُضون قَبل قِراءَة المُحتَوى إِذا لَم يَرَوا تَحَقُّقًا داخِليًّا.",
                  "Verification has not started yet. You may draft the referral, but many partners decline before reading the content if they do not see internal verification.",
                )
              : t(
                  "التَحَقُّق جُزئيّ. اِحرِص أَن يُغَطّي نَصُّ الإِحالة الفَجَوات حَتّى لا يَفقُد الشَريك السِياق.",
                  "Verification is partial. Make sure your referral text covers the gaps so the partner does not lose context.",
                )}
          </span>
        </div>
      )}

      <div className="space-y-3">
        <div>
          <label className="text-[12px] font-medium text-muted-foreground block mb-1">
            {t("الجِهة المُستَهدَفة", "Target partner")}
          </label>
          <Select value={partnerType} onValueChange={setPartnerType} disabled={!canEdit || busy}>
            <SelectTrigger data-testid="ref-partner-type">
              <SelectValue placeholder={t("اِختَر…", "Select…")} />
            </SelectTrigger>
            <SelectContent>
              {PARTNER_TYPES.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {isRtl ? p.ar : p.en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="text-[12px] font-medium text-muted-foreground block mb-1">
            {t("ما الّذي سَيُشارَك (نِطاق المُوافَقة)", "What will be shared (consent scope)")}
          </label>
          <Textarea
            value={shared}
            onChange={(e) => setShared(e.target.value)}
            placeholder={t(
              "مَثَلًا: الاسم الأَوَّل، نَوع الحاجة، المَنطِقة العامّة فَقَط…",
              "e.g. first name, need type, general area only…",
            )}
            rows={2}
            disabled={!canEdit || busy}
            data-testid="ref-shared"
          />
        </div>

        <div>
          <label className="text-[12px] font-medium text-muted-foreground block mb-1">
            {t("لِماذا هٰذِهِ الجِهة بِالذات", "Why this partner specifically")}
          </label>
          <Textarea
            value={why}
            onChange={(e) => setWhy(e.target.value)}
            placeholder={t(
              "مَثَلًا: تَخَصُّص في حالات الأَطفال، أَو قُرب جُغرافيّ…",
              "e.g. specialty in pediatric cases, or geographic proximity…",
            )}
            rows={2}
            disabled={!canEdit || busy}
            data-testid="ref-why"
          />
        </div>

        <div>
          <label className="text-[12px] font-medium text-muted-foreground block mb-1">
            {t("مَلحوظة تَواصُل (اختياريّ)", "Contact note (optional)")}
          </label>
          <Textarea
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder={t(
              "مَن سَيَتَواصَل، عَبر أَيّ قَناة، وَمَتى…",
              "Who will reach out, on what channel, and when…",
            )}
            rows={2}
            disabled={!canEdit || busy}
            data-testid="ref-contact"
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="text-[12px] text-muted-foreground">
          {savedAt
            ? <span className="text-emerald-600 font-medium">{t("حُفِظَت", "Saved")} {savedAt}</span>
            : t("لَن تُرسَل تِلقائيًّا — ستُحفَظ كَمُلاحَظة لِلمُراجَعة", "Not auto-sent — saved as a note for review")
          }
        </div>
        {canEdit && (
          <Button size="sm" onClick={handleSave} disabled={!canSave || busy} data-testid="ref-save">
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("جارٍ الحِفظ…", "Saving…")}
              </span>
            ) : (
              t("اِحفَظ المُسَوَّدة", "Save draft")
            )}
          </Button>
        )}
      </div>

      {error && (
        <div className="mt-3 p-2.5 rounded-md bg-destructive/10 text-destructive text-[12.5px]">
          {error}
        </div>
      )}
    </div>
  );
}
