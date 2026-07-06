import React from "react";
import { Link } from "wouter";
import { Lock, ShieldCheck, ScrollText } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

export default function TrustFooter() {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  return (
    <footer
      className="mt-8 rounded-xl border bg-muted/20 p-4 text-[12.5px]"
      data-testid="track-trust-footer"
      aria-label={t("ضَمانات الخُصوصيّة وَالثِقة", "Privacy and trust guarantees")}
    >
      <div className="flex items-start gap-2.5 mb-3">
        <Lock className="h-4 w-4 mt-0.5 text-primary/80 flex-shrink-0" aria-hidden />
        <p className="text-foreground/80 leading-relaxed">
          {t(
            "هٰذِهِ الصَفحة لا تَعرِض أَيّ بَيانات شَخصيّة حَسّاسة. بَيانات حالَتِكَ مَحفوظة بِسِرّيّة، وَلا تَظهَر هُنا إِلّا الأَحداث العامّة وَوَقت آخِر تَحديث.",
            "This page never shows sensitive personal data. Your case data is held in confidence — only public events and the time of the last update appear here.",
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          href="/privacy"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border bg-card hover:bg-muted/50 transition-colors text-foreground/80 hover:text-foreground"
          data-testid="track-trust-footer-privacy"
        >
          <ShieldCheck className="h-3 w-3" aria-hidden />
          {t("سِياسة الخُصوصيّة", "Privacy policy")}
        </Link>
        <Link
          href="/trust"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border bg-card hover:bg-muted/50 transition-colors text-foreground/80 hover:text-foreground"
          data-testid="track-trust-footer-trust"
        >
          <ScrollText className="h-3 w-3" aria-hidden />
          {t("صَفحة الثِقة", "Trust page")}
        </Link>
      </div>
    </footer>
  );
}
