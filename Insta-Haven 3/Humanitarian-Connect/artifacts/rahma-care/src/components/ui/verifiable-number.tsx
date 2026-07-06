import type { ReactNode } from "react";
import { Link } from "wouter";
import { ShieldCheck } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

/**
 * "Proof-native" signature primitives — the platform's thesis
 * («رحمةٌ تُقاس، لا تُقال» / "mercy you can audit") made tactile.
 *
 * A figure or claim carries a live gold ledger-seal that (a) marks it as sealed
 * on the public ledger, (b) reveals its provenance on hover, and (c) links to
 * verify in a single gesture. Nothing else in the humanitarian space designs
 * around cryptographic auditability as its visual signature — this is it.
 *
 * Reduced-motion safe (the live ping uses Tailwind's `motion-safe:` variant, so
 * it vanishes under prefers-reduced-motion). RTL-safe (logical spacing + the
 * tooltip flips side by language). No Radix provider dependency.
 */

const GOLD = "text-[hsl(var(--gold-bright))]";

export function ProofSeal({
  href = "/ledger",
  size = "sm",
  className = "",
  label,
}: {
  href?: string;
  size?: "sm" | "md";
  className?: string;
  label?: string;
}) {
  const { isRtl } = useLanguage();
  const dim = size === "md" ? "h-5 w-5" : "h-4 w-4";
  const aria = label ?? (isRtl ? "تحقّق على السجلّ العلني" : "Verify on the public ledger");
  return (
    <Link
      href={href}
      aria-label={aria}
      title={isRtl ? "مختوم على السجلّ العلني — اضغط للتحقّق" : "Sealed on the public ledger — click to verify"}
      className={`group/seal relative inline-flex shrink-0 items-center justify-center align-middle ${GOLD} ${className}`}
    >
      <span
        aria-hidden
        className="absolute inline-flex h-full w-full rounded-full bg-[hsl(var(--gold-bright)/0.4)] opacity-60 motion-safe:animate-ping"
      />
      <ShieldCheck
        className={`${dim} relative drop-shadow-[0_0_6px_hsl(var(--gold-bright)/0.55)] transition-transform duration-200 group-hover/seal:scale-110`}
      />
    </Link>
  );
}

export function VerifiableNumber({
  children,
  source,
  href = "/ledger",
  sealSize = "sm",
  className = "",
}: {
  children: ReactNode;
  /** Provenance note shown on hover. Defaults to "sealed on the public ledger". */
  source?: string;
  href?: string;
  sealSize?: "sm" | "md";
  className?: string;
}) {
  const { isRtl } = useLanguage();
  const note = source ?? (isRtl ? "مصدر: السجلّ العلني — مختوم" : "Source: public ledger — sealed");
  return (
    <span className={`group/vn relative inline-flex items-center gap-1.5 ${className}`}>
      <span dir="ltr" className="tabular-nums">
        {children}
      </span>
      <ProofSeal href={href} size={sealSize} />
      <span
        role="note"
        className={`pointer-events-none absolute bottom-full z-20 mb-2 w-max max-w-[15rem] rounded-lg border border-[hsl(var(--gold-bright)/0.25)] bg-[hsl(196_46%_8%)] px-2.5 py-1.5 text-[11px] font-medium text-[hsl(40_30%_92%)] opacity-0 shadow-lg transition-opacity duration-200 group-hover/vn:opacity-100 ${isRtl ? "right-0" : "left-0"}`}
      >
        {note}
      </span>
    </span>
  );
}
