import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { WifiOff } from "lucide-react";

export default function OfflineBanner() {
  const { isRtl } = useLanguage();
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-banner"
      className="w-full bg-amber-500/95 text-amber-950 text-[12.5px] font-medium border-b border-amber-700/30"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div className="container mx-auto max-w-7xl px-4 py-1.5 flex items-center justify-center gap-2">
        <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          {isRtl
            ? "أنت غير متصل بالإنترنت — تعرض البيانات المحفوظة"
            : "You are offline — showing saved data"}
        </span>
      </div>
    </div>
  );
}
