import { useEffect } from "react";
import { useLocation } from "wouter";
import { useLanguage } from "@/lib/i18n";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { CheckCircle, Loader2 } from "lucide-react";

export default function SsoSuccess() {
  const { isRtl } = useLanguage();
  const [, setLocation] = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    // Scrub the bearer token from the URL immediately so it never lingers in
    // browser history, the address bar, or the Referer header on the next
    // navigation. Done before any redirect or token storage.
    window.history.replaceState({}, "", window.location.pathname);
    if (token) {
      localStorage.setItem("rahma_token", token);
      setAuthTokenGetter(() => token);
      
      const timer = setTimeout(() => {
        setLocation("/dashboard");
      }, 1500);
      return () => clearTimeout(timer);
    } else {
      setLocation("/login");
    }
    return undefined;
  }, [setLocation]);

  return (
    <div className="min-h-screen bg-background bg-grid flex items-center justify-center p-4">
      <div className="surface-card p-8 max-w-sm w-full text-center space-y-6 rc-fade-up">
        <div className="h-16 w-16 bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mx-auto rc-pulse-dot">
          <CheckCircle className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-display font-bold text-foreground">
            {isRtl ? "تم تسجيل الدخول بنجاح" : "Logged In Successfully"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isRtl ? "جاري تحويلك إلى لوحة التحكم الإدارية..." : "Redirecting you to the admin panel..."}
          </p>
        </div>
        <div className="flex justify-center text-primary">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      </div>
    </div>
  );
}
