import { FlaskConical } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

/**
 * Honest pre-launch indicator. The platform's figures/records are currently
 * demonstration/seed data until real operations begin. Mirrors the note already
 * shown on Transparency and Network so every data surface is consistent — no
 * page presents seed data as live. Remove per-page once that surface is fed by
 * real operational data.
 */
export function DemoDataNote({ className = "" }: { className?: string }) {
  const { isRtl } = useLanguage();
  return (
    <div
      role="note"
      className={`flex items-start gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200 ${className}`}
    >
      <FlaskConical className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div>
        <p className="text-sm font-semibold">
          {isRtl ? "بيانات توضيحية — ما قبل الإطلاق" : "Demonstration data — pre-launch"}
        </p>
        <p className="mt-1 text-xs leading-relaxed">
          {isRtl
            ? "الأرقام والسجلّات المعروضة هنا حاليًّا من بياناتٍ تجريبية للعرض، لا من عملياتٍ حقيقية. عند بدء التشغيل الفعلي تحلّ محلّها البيانات الحيّة المختومة على السجلّ تلقائيًّا."
            : "The figures and records shown here are currently demonstration / seed data, not live operations. Once real operations begin, they are replaced automatically by live, ledger-sealed data."}
        </p>
      </div>
    </div>
  );
}
