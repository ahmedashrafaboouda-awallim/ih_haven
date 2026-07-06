import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Share2,
  Link as LinkIcon,
  Check,
  MessageCircle,
  Send,
  Mail,
  Twitter,
  Facebook,
  Linkedin,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type ShareButtonsTone = "default" | "onDark";

type ShareButtonsProps = {
  title: string;
  text?: string;
  url?: string;
  variant?: "row" | "compact";
  /**
   * Visual tone. Use "onDark" inside hero sections that force a dark background
   * regardless of the global theme — this swaps the muted/foreground tokens
   * for explicit white-on-translucent variants so contrast stays AA.
   */
  tone?: ShareButtonsTone;
  className?: string;
  testIdPrefix?: string;
};

type Network = {
  key: string;
  Icon: typeof MessageCircle;
  labelAr: string;
  labelEn: string;
  buildUrl: (params: { url: string; title: string; text: string }) => string;
  className: string;
  classNameOnDark?: string;
};

const NETWORKS: ReadonlyArray<Network> = [
  {
    key: "whatsapp",
    Icon: MessageCircle,
    labelAr: "واتساب",
    labelEn: "WhatsApp",
    buildUrl: ({ url, title, text }) =>
      `https://wa.me/?text=${encodeURIComponent(`${title}\n${text}\n${url}`.trim())}`,
    className:
      "bg-[#25D366]/10 text-[#128C4A] hover:bg-[#25D366]/20 dark:text-[#5DE38A] dark:bg-[#25D366]/15 dark:hover:bg-[#25D366]/25",
    classNameOnDark:
      "bg-[#25D366]/15 text-[#5DE38A] hover:bg-[#25D366]/25",
  },
  {
    key: "telegram",
    Icon: Send,
    labelAr: "تيليجرام",
    labelEn: "Telegram",
    buildUrl: ({ url, title, text }) =>
      `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`${title}\n${text}`.trim())}`,
    className:
      "bg-[#0088cc]/10 text-[#0088cc] hover:bg-[#0088cc]/20 dark:text-[#5BB6E8] dark:bg-[#0088cc]/15 dark:hover:bg-[#0088cc]/25",
    classNameOnDark:
      "bg-[#0088cc]/15 text-[#5BB6E8] hover:bg-[#0088cc]/25",
  },
  {
    key: "twitter",
    Icon: Twitter,
    labelAr: "إكس",
    labelEn: "X",
    buildUrl: ({ url, title }) =>
      `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
    className:
      "bg-foreground/5 text-foreground hover:bg-foreground/10",
    classNameOnDark:
      "bg-white/10 text-white hover:bg-white/20",
  },
  {
    key: "facebook",
    Icon: Facebook,
    labelAr: "فيسبوك",
    labelEn: "Facebook",
    buildUrl: ({ url }) =>
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    className:
      "bg-[#1877F2]/10 text-[#1877F2] hover:bg-[#1877F2]/20 dark:text-[#5DA3F8] dark:bg-[#1877F2]/15 dark:hover:bg-[#1877F2]/25",
    classNameOnDark:
      "bg-[#1877F2]/15 text-[#5DA3F8] hover:bg-[#1877F2]/25",
  },
  {
    key: "linkedin",
    Icon: Linkedin,
    labelAr: "ﻟﻴﻨﻜﺪﻳﻦ",
    labelEn: "LinkedIn",
    buildUrl: ({ url }) =>
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    className:
      "bg-[#0A66C2]/10 text-[#0A66C2] hover:bg-[#0A66C2]/20 dark:text-[#5594D6] dark:bg-[#0A66C2]/15 dark:hover:bg-[#0A66C2]/25",
    classNameOnDark:
      "bg-[#0A66C2]/15 text-[#5594D6] hover:bg-[#0A66C2]/25",
  },
  {
    key: "email",
    Icon: Mail,
    labelAr: "بَريد",
    labelEn: "Email",
    buildUrl: ({ url, title, text }) =>
      `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${text}\n\n${url}`.trim())}`,
    className: "bg-muted text-foreground hover:bg-muted/80",
    classNameOnDark: "bg-white/10 text-white hover:bg-white/20",
  },
];

/**
 * ShareButtons — accessible share row.
 *
 * - Renders a primary "Share" button that uses navigator.share when available
 *   (mobile native share sheet), otherwise falls back to the explicit
 *   per-network buttons.
 * - Always renders a Copy Link button with success state.
 * - Always renders the explicit per-network buttons after the primary, so
 *   desktop users get one-click share too.
 */
export function ShareButtons({
  title,
  text = "",
  url,
  variant = "row",
  tone = "default",
  className,
  testIdPrefix = "share",
}: ShareButtonsProps) {
  const onDark = tone === "onDark";
  const { isRtl } = useLanguage();
  const [resolvedUrl, setResolvedUrl] = useState(url ?? "");
  const [copied, setCopied] = useState(false);
  const [hasNativeShare, setHasNativeShare] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!url) setResolvedUrl(window.location.href);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      setHasNativeShare(true);
    }
  }, [url]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(t);
  }, [copied]);

  const onCopy = useCallback(async () => {
    if (!resolvedUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(resolvedUrl);
      } else {
        const ta = document.createElement("textarea");
        ta.value = resolvedUrl;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
    } catch {
      // swallow — user can still use explicit network buttons
    }
  }, [resolvedUrl]);

  const onNativeShare = useCallback(async () => {
    if (!resolvedUrl) return;
    try {
      await navigator.share({ title, text, url: resolvedUrl });
    } catch {
      // user cancelled or unsupported
    }
  }, [resolvedUrl, title, text]);

  const compact = variant === "compact";

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2",
        compact ? "gap-1.5" : "gap-2",
        className,
      )}
      data-testid={testIdPrefix}
      dir={isRtl ? "rtl" : "ltr"}
    >
      {hasNativeShare && (
        <Button
          type="button"
          size={compact ? "sm" : "default"}
          onClick={onNativeShare}
          data-testid={`${testIdPrefix}-native`}
          className={cn(
            "gap-2",
            onDark && "bg-white text-slate-900 hover:bg-white/90",
          )}
        >
          <Share2 className="h-4 w-4" aria-hidden />
          {isRtl ? "شارِك" : "Share"}
        </Button>
      )}

      <Button
        type="button"
        size={compact ? "sm" : "default"}
        variant={hasNativeShare ? "outline" : "default"}
        onClick={onCopy}
        data-testid={`${testIdPrefix}-copy`}
        className={cn(
          "gap-2",
          onDark &&
            (hasNativeShare
              ? "border-white/30 bg-white/5 text-white hover:bg-white/15 hover:text-white"
              : "bg-white text-slate-900 hover:bg-white/90"),
        )}
        aria-live="polite"
      >
        {copied ? (
          <>
            <Check className="h-4 w-4 text-emerald-600" aria-hidden />
            {isRtl ? "تَمّ النَّسخ" : "Copied"}
          </>
        ) : (
          <>
            <LinkIcon className="h-4 w-4" aria-hidden />
            {isRtl ? "نَسخ الرّابِط" : "Copy link"}
          </>
        )}
      </Button>

      <div className="flex flex-wrap items-center gap-1.5">
        {NETWORKS.map(({ key, Icon, labelAr, labelEn, buildUrl, className: cls, classNameOnDark }) => {
          const href = resolvedUrl
            ? buildUrl({ url: resolvedUrl, title, text })
            : "#";
          const isMail = key === "email";
          return (
            <a
              key={key}
              href={href}
              target={isMail ? undefined : "_blank"}
              rel={isMail ? undefined : "noopener noreferrer"}
              data-testid={`${testIdPrefix}-${key}`}
              aria-label={isRtl ? labelAr : labelEn}
              title={isRtl ? labelAr : labelEn}
              className={cn(
                "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                onDark ? (classNameOnDark ?? cls) : cls,
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
              <span className="sr-only">{isRtl ? labelAr : labelEn}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

export default ShareButtons;
