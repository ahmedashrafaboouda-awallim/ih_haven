import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";

/**
 * A subtle live indicator that the public ledger is actively being written —
 * part of the "proof-native" signature. Gold pulsing dot (reduced-motion safe
 * via Tailwind's `motion-safe:` variant) + a mono label, linking to /ledger.
 * For dark surfaces (hero footing / footer). RTL-safe (logical spacing).
 */
export function LedgerPulse({
  className = "",
  tone = "onDark",
}: {
  className?: string;
  tone?: "onDark" | "onLight";
}) {
  const { isRtl } = useLanguage();
  const text = tone === "onDark" ? "text-[hsl(40_25%_94%)]/70 hover:text-[hsl(40_30%_96%)]" : "text-muted-foreground hover:text-foreground";
  return (
    <Link
      href="/ledger"
      className={`group inline-flex items-center gap-2 text-[11px] font-medium transition-colors ${text} ${className}`}
      aria-label={isRtl ? "السجلّ العلني حيّ — افتحه" : "Public ledger is live — open it"}
    >
      <span aria-hidden className="relative inline-flex h-2 w-2 shrink-0">
        <span className="absolute inline-flex h-full w-full rounded-full bg-[hsl(var(--gold-bright)/0.5)] opacity-70 motion-safe:animate-ping" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-[hsl(var(--gold-bright))]" />
      </span>
      <span className="font-mono uppercase tracking-wide">
        {isRtl ? "السجلّ العلني حيّ" : "Public ledger · live"}
      </span>
    </Link>
  );
}
