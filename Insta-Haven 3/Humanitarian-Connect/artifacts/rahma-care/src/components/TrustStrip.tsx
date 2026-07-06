import { useLanguage } from "@/lib/i18n";

interface TrustStripProps {
  className?: string;
}

const ICONS = {
  encrypted: (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0110 0v4" />
    </svg>
  ),
  audited: (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6l8-4z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  ),
  private: (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 12c0 4-3.5 8-8 9-4.5-1-8-5-8-9V5l8-3 8 3v7z" />
      <circle cx="12" cy="11" r="2.5" />
    </svg>
  ),
};

export default function TrustStrip({ className = "" }: TrustStripProps) {
  const { t } = useLanguage();
  const items: { key: keyof typeof ICONS; label: string }[] = [
    { key: "encrypted", label: t("trust.encrypted") },
    { key: "audited", label: t("trust.audited") },
    { key: "private", label: t("trust.private") },
  ];
  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-xl border border-primary/15 bg-primary/[0.04] px-4 py-2.5 rc-fade-up ${className}`}
      role="note"
      aria-label={t("trust.private")}
    >
      {items.map((it, i) => (
        <div
          key={it.key}
          className={`flex items-center gap-1.5 text-xs font-medium text-foreground/75 rc-fade-up rc-stagger-${i + 1}`}
        >
          <span className="text-primary">{ICONS[it.key]}</span>
          <span>{it.label}</span>
        </div>
      ))}
    </div>
  );
}
