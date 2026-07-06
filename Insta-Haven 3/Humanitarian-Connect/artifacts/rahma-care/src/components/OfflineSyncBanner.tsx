import React from "react";
import { CloudOff, Cloud, Loader2, RefreshCw } from "lucide-react";
import { useOfflineCaseQueue } from "@/hooks/useOfflineCaseQueue";
import { useLanguage } from "@/lib/i18n";

/**
 * Sticky banner that surfaces the state of the offline case-submission
 * queue. Renders nothing when the queue is empty (the most common path).
 *
 * Visual states:
 *   - draining   → blue,  spinner    "Sending N saved request(s)…"
 *   - offline    → amber, cloud-off  "N saved on this device — will send when online"
 *   - online idle → amber, cloud      "N saved request(s) waiting — Retry"
 */
export default function OfflineSyncBanner() {
  const { isRtl } = useLanguage();
  const { items, isDraining, isOnline, drain } = useOfflineCaseQueue();

  if (items.length === 0) return null;
  const count = items.length;

  // Pick the headline copy. Arabic gets full تَشكيل to match the rest of
  // the platform; English mirrors the same operational meaning verbatim.
  let title: string;
  let Icon: typeof Cloud;
  let tone: string;
  if (isDraining) {
    title = isRtl
      ? `جارٍ إِرسال ${count} طَلَب مَحفوظ…`
      : `Sending ${count} saved request${count === 1 ? "" : "s"}…`;
    Icon = Loader2;
    tone = "bg-sky-500/95 text-sky-950 border-sky-700/30";
  } else if (!isOnline) {
    title = isRtl
      ? `${count} طَلَب مَحفوظ على هذا الجِهاز — سَنُرسِلها تِلقائيًّا عِندَ عَودة الاِتِّصال`
      : `${count} request${count === 1 ? "" : "s"} saved on this device — we'll send ${
          count === 1 ? "it" : "them"
        } automatically when you reconnect`;
    Icon = CloudOff;
    tone = "bg-amber-500/95 text-amber-950 border-amber-700/30";
  } else {
    title = isRtl
      ? `${count} طَلَب مَحفوظ بِاِنتِظار الإِرسال`
      : `${count} saved request${count === 1 ? "" : "s"} waiting to send`;
    Icon = Cloud;
    tone = "bg-amber-500/95 text-amber-950 border-amber-700/30";
  }

  // Surface the last-error of the most recently failed item, if any. Helps
  // staff (and the curious user) see why the retry button is needed.
  const lastError = items.find((i) => i.lastError)?.lastError;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-sync-banner"
      className={`w-full text-[12.5px] font-medium border-b ${tone}`}
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div className="container mx-auto max-w-7xl px-4 py-1.5 flex items-center justify-center gap-3 flex-wrap">
        <span className="inline-flex items-center gap-2">
          <Icon
            className={`h-3.5 w-3.5 ${isDraining ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span data-testid="offline-sync-banner-title">{title}</span>
        </span>
        {lastError && !isDraining && (
          <span
            className="text-[11px] opacity-80 truncate max-w-[40ch]"
            data-testid="offline-sync-banner-last-error"
            title={lastError}
          >
            {isRtl ? "آخِر خَطأ: " : "Last error: "}
            {lastError}
          </span>
        )}
        {!isDraining && isOnline && (
          <button
            type="button"
            onClick={() => {
              void drain();
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-900/15 hover:bg-amber-900/25 text-[11.5px] font-semibold focus:outline-none focus:ring-2 focus:ring-amber-900/40"
            data-testid="offline-sync-banner-retry"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            {isRtl ? "إِعادة المُحاوَلة الآن" : "Retry now"}
          </button>
        )}
      </div>
    </div>
  );
}
