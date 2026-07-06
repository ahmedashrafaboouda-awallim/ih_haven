import React, { useMemo, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import HonestyBadge from "@/components/HonestyBadge";
import { ClipboardCheck, Loader2 } from "lucide-react";

interface ChecklistItem {
  id: string;
  ar: string;
  en: string;
}

const ITEMS: ChecklistItem[] = [
  { id: "identity",  ar: "هُويّة مُقَدِّم الطَلَب مُطابِقة لِلاسم في المَلَفّ",  en: "Applicant identity matches the name on file" },
  { id: "contact",   ar: "قَناة التَواصُل تَعمَل (اِتِّصال أَو رَدّ على رِسالة)", en: "Contact channel works (call or message reply)" },
  { id: "location",  ar: "المَوقِع المُعلَن مُتَّسِق وَيَبدو مَنطِقيًّا",          en: "Declared location is consistent and plausible" },
  { id: "household", ar: "تَركيبة الأُسرة وَأَعداد المُعالين تَبدو مُتَّسِقة",   en: "Household composition and dependents look consistent" },
  { id: "need",      ar: "نَوع الحاجة المُعلَنة يَتَطابَق مَع الوَصف",            en: "Stated need type matches the description" },
  { id: "duplicate", ar: "لا يوجد طَلَب مُكَرَّر صَريح بِنَفس البَيانات",          en: "No clear duplicate request with the same details" },
  { id: "consent",   ar: "مَفهوم نِطاق الإِحالة وَتَمَّ تَأكيدُه (إِن وُجِدَت)",   en: "Referral scope is understood and confirmed (if any)" },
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
}

export default function VerificationChecklistPanel({
  caseRowId,
  caseId,
  canEdit,
  addNote,
  onSaved,
}: Props) {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const completed = useMemo(
    () => ITEMS.filter((i) => checked[i.id]).length,
    [checked],
  );

  function toggle(id: string) {
    setChecked((p) => ({ ...p, [id]: !p[id] }));
  }

  function buildNoteText(): string {
    const header = t(
      `قائِمة التَحَقُّق (${completed}/${ITEMS.length}) — حالة ${caseId}`,
      `Verification checklist (${completed}/${ITEMS.length}) — case ${caseId}`,
    );
    const lines = ITEMS.map((it) => {
      const mark = checked[it.id] ? "✅" : "⬜";
      const label = isRtl ? it.ar : it.en;
      const note = notes[it.id]?.trim();
      return note ? `${mark} ${label} — ${note}` : `${mark} ${label}`;
    });
    const extraLine = extra.trim()
      ? `\n${t("مُلاحَظة إِضافيّة", "Extra note")}: ${extra.trim()}`
      : "";
    return `${header}\n\n${lines.join("\n")}${extraLine}`;
  }

  function handleSave() {
    if (!canEdit || completed === 0 || busy) return;
    setBusy(true);
    setError(null);
    addNote.mutate(
      { id: caseRowId, data: { content: buildNoteText() } },
      {
        onSuccess: () => {
          setBusy(false);
          setSavedAt(new Date().toLocaleTimeString());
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
    <div id="verification-checklist" className="bg-card rounded-xl border shadow-sm p-5">
      <div className="flex items-start justify-between gap-3 mb-4 pb-3 border-b">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
            <ClipboardCheck className="h-4.5 w-4.5 text-primary" />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-foreground leading-tight">
              {t("قائِمة التَحَقُّق", "Verification checklist")}
            </h3>
            <p className="text-[12px] text-muted-foreground mt-0.5">
              {t(
                "خُطوات قِياسيّة قَبل الانتِقال إِلى \"مُؤَكَّد\"",
                "Standard checks before moving to \"verified\"",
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

      <ul className="space-y-2.5">
        {ITEMS.map((it) => {
          const on = !!checked[it.id];
          return (
            <li
              key={it.id}
              className={`rounded-lg border p-3 transition-colors ${
                on ? "bg-emerald-50/50 border-emerald-200" : "bg-background border-border/60"
              }`}
            >
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggle(it.id)}
                  disabled={!canEdit || busy}
                  className="mt-1 h-4 w-4 rounded border-border accent-primary cursor-pointer disabled:cursor-not-allowed"
                  data-testid={`vc-toggle-${it.id}`}
                />
                <span className="flex-1 text-[13.5px] text-foreground leading-relaxed">
                  {isRtl ? it.ar : it.en}
                </span>
              </label>
              {on && canEdit && (
                <input
                  type="text"
                  placeholder={t("مُلاحَظة قَصيرة (اختياريّ)…", "Short note (optional)…")}
                  value={notes[it.id] ?? ""}
                  onChange={(e) =>
                    setNotes((p) => ({ ...p, [it.id]: e.target.value }))
                  }
                  className="mt-2 w-full text-[12.5px] px-2.5 py-1.5 rounded-md border border-border/70 bg-background focus:outline-none focus:ring-1 focus:ring-primary/40"
                  data-testid={`vc-note-${it.id}`}
                />
              )}
            </li>
          );
        })}
      </ul>

      {canEdit && (
        <div className="mt-4 space-y-2">
          <label className="text-[12px] font-medium text-muted-foreground">
            {t("مُلاحَظة إِجماليّة (اختياريّ)", "Overall note (optional)")}
          </label>
          <Textarea
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            placeholder={t(
              "أَيّ سياق إِضافيّ يَنبَغي أَن يَراهُ مُحَقِّق آخَر…",
              "Any extra context another verifier should see…",
            )}
            rows={2}
            disabled={busy}
            data-testid="vc-extra"
          />
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="text-[12px] text-muted-foreground">
          {t(`أُنجِزَت ${completed} مِن ${ITEMS.length}`, `${completed} of ${ITEMS.length} completed`)}
          {savedAt && (
            <span className="ms-2 text-emerald-600 font-medium">
              · {t("حُفِظَت", "Saved")} {savedAt}
            </span>
          )}
        </div>
        {canEdit && (
          <Button
            size="sm"
            onClick={handleSave}
            disabled={busy || completed === 0}
            data-testid="vc-save"
          >
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("جارٍ الحِفظ…", "Saving…")}
              </span>
            ) : (
              t("اِحفَظ كَمُلاحَظة في الحالة", "Save as case note")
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
