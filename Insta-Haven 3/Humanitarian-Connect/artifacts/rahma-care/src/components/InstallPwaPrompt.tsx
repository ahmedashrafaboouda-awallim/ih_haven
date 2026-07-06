import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { Download, X, Smartphone } from "lucide-react";

const DISMISS_KEY = "rahmacare:install-prompt-dismissed:v1";
const DISMISS_DAYS = 14;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia?.("(display-mode: standalone)").matches) return true;
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  return false;
}

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/i.test(ua) && !/MSStream/i.test(ua);
}

function readDismiss(): number {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return 0;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

function writeDismiss(): void {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

function isRecentlyDismissed(): boolean {
  const last = readDismiss();
  if (!last) return false;
  const ageDays = (Date.now() - last) / (1000 * 60 * 60 * 24);
  return ageDays < DISMISS_DAYS;
}

export default function InstallPwaPrompt() {
  const { isRtl } = useLanguage();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState<boolean>(false);
  const [hidden, setHidden] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isStandalone()) return;
    if (isRecentlyDismissed()) return;

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      setShowIosHint(false);
      setHidden(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    if (isIos()) {
      const t = window.setTimeout(() => setShowIosHint(true), 6000);
      return () => {
        window.removeEventListener("beforeinstallprompt", onBeforeInstall);
        window.removeEventListener("appinstalled", onInstalled);
        window.clearTimeout(t);
      };
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (hidden) return null;
  if (!deferred && !showIosHint) return null;

  const handleDismiss = () => {
    writeDismiss();
    setDeferred(null);
    setShowIosHint(false);
    setHidden(true);
  };

  const handleInstall = async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "dismissed") {
        writeDismiss();
      }
    } catch {
      /* ignore */
    } finally {
      setDeferred(null);
      setHidden(true);
    }
  };

  return (
    <div
      role="dialog"
      aria-labelledby="install-pwa-title"
      data-testid="install-pwa-prompt"
      className="rc-floating fixed inset-x-3 bottom-24 sm:inset-x-auto sm:end-4 sm:bottom-24 sm:max-w-sm z-50 rc-fade-up"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div className="rounded-2xl border bg-card shadow-xl p-4 sm:p-5 flex items-start gap-3 ring-1 ring-primary/10">
        <div className="rounded-xl bg-primary/10 p-2.5 text-primary flex-shrink-0">
          <Smartphone className="h-5 w-5" aria-hidden />
        </div>
        <div className="flex-1 min-w-0">
          <h3
            id="install-pwa-title"
            className="text-sm font-bold text-foreground mb-1 leading-tight"
          >
            {isRtl ? "ثَبِّت رَحمة كير عَلى هاتِفك" : "Install BuildersPalestine on your phone"}
          </h3>
          <p className="text-xs text-muted-foreground leading-relaxed mb-3">
            {showIosHint && !deferred
              ? isRtl
                ? "اِضغط زِرّ المُشارَكة ثُمَّ \u201Cأَضِف إِلى الشاشة الرَئيسيّة\u201D لِلوُصول السَريع حَتّى دون اِنتِرنت."
                : "Tap the Share button, then \u201CAdd to Home Screen\u201D for fast access — even offline."
              : isRtl
                ? "وُصول فَوريّ لِحالاتك المَحفوظة، يَعمَل دون اِنتِرنت، ويُرسِل إِشعارًا عِندَ تَحَدُّث طَلَبك."
                : "Instant access to your saved cases, works offline, and notifies you when your request status changes."}
          </p>
          <div className="flex items-center gap-2">
            {deferred && (
              <button
                type="button"
                onClick={handleInstall}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold px-3 py-2 hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                data-testid="install-pwa-accept"
              >
                <Download className="h-3.5 w-3.5" aria-hidden />
                {isRtl ? "ثَبِّت الآن" : "Install now"}
              </button>
            )}
            <button
              type="button"
              onClick={handleDismiss}
              className="text-xs text-muted-foreground hover:text-foreground px-2 py-2"
              data-testid="install-pwa-dismiss"
            >
              {isRtl ? "لاحِقًا" : "Not now"}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="rounded p-1 text-muted-foreground/70 hover:text-foreground hover:bg-muted/50 flex-shrink-0"
          aria-label={isRtl ? "إِغلاق" : "Close"}
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
