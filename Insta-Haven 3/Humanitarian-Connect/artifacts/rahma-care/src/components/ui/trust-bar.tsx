import { ShieldCheck, WifiOff, ScrollText, Mic } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

/**
 * TrustBar — a slim row of HONEST, verifiable capability claims (not fabricated
 * magnitude counts). Each is something a visitor can confirm by using the product.
 */
const SIGNALS = [
  { Icon: ShieldCheck, ar: "مراجعة بشرية لكل حالة", en: "Every case human-reviewed" },
  { Icon: WifiOff, ar: "يعمل دون إنترنت", en: "Works offline" },
  { Icon: ScrollText, ar: "سجلٌّ علني لا يُمحى", en: "Immutable public ledger" },
  { Icon: Mic, ar: "طلبٌ صوتي في ٣٠ ثانية", en: "Voice request in 30s" },
] as const;

export function TrustBar() {
  const { isRtl } = useLanguage();
  return (
    <div className="w-full border-b border-border/40 bg-muted/10 py-4" data-testid="trust-bar">
      <div className="container mx-auto max-w-5xl px-5 lg:px-8">
        <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3 text-sm">
          {SIGNALS.map(({ Icon, ar, en }) => (
            <div key={en} className="flex items-center gap-2 text-muted-foreground">
              <Icon className="h-4 w-4 shrink-0 text-primary/70" aria-hidden />
              <span className="font-medium text-foreground">{isRtl ? ar : en}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
