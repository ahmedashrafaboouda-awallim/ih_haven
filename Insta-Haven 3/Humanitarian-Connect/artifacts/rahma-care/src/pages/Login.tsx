import React, { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useLogin } from "@workspace/api-client-react";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, Shield, ArrowLeft, ArrowRight, Building2 } from "lucide-react";

type ApiError = { status?: number; data?: { error?: string; message?: string } };

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

export default function Login() {
  const { t, isRtl } = useLanguage();
  const [, setLocation] = useLocation();
  const loginMut = useLogin();
  
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // SSO states
  const [useSso, setUseSso] = useState(false);
  const [ssoEmail, setSsoEmail] = useState("");
  const [checkingSso, setCheckingSso] = useState(false);

  // White-labeled custom domain states
  const [customOrg, setCustomOrg] = useState<{ nameAr: string; nameEn: string; logoUrl?: string | null } | null>(null);

  useEffect(() => {
    const hostname = window.location.hostname;
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "builderspalestine.com" ||
      hostname === "www.builderspalestine.com" ||
      hostname.endsWith(".local")
    ) {
      return;
    }
    fetch(`${apiBase}/orgs/by-domain?domain=${encodeURIComponent(hostname)}`)
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (data.organization && data.organization.isActive) {
          setCustomOrg(data.organization);
          setUseSso(true);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    loginMut.mutate(
      { data: { email, password } },
      {
        onSuccess: (data) => {
          localStorage.setItem("rahma_token", data.token);
          if (data.user.mustChangePassword) {
            setLocation("/change-password");
          } else {
            setLocation("/dashboard");
          }
        },
        onError: (err: unknown) => {
          const apiErr = err as ApiError;
          const status = apiErr?.status;
          const serverMsg = apiErr?.data?.message;
          if (status === 423) {
            setError(serverMsg ?? (isRtl ? "تم قفل الحساب مؤقتاً بسبب محاولات فاشلة." : "Account temporarily locked due to failed attempts."));
          } else if (status === 403) {
            setError(serverMsg ?? (isRtl ? "تم تعطيل هذا الحساب." : "This account has been disabled."));
          } else if (status === 429) {
            setError(isRtl ? "محاولات كثيرة جداً. حاول لاحقاً." : "Too many attempts. Please try again later.");
          } else {
            setError(serverMsg ?? t("auth.login.error"));
          }
        },
      },
    );
  };

  const handleSsoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!ssoEmail.trim() || !ssoEmail.includes("@")) {
      setError(isRtl ? "برجاء إدخال بريد إلكتروني صحيح." : "Please enter a valid email address.");
      return;
    }
    setCheckingSso(true);
    try {
      const res = await fetch(`${apiBase}/auth/sso/lookup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: ssoEmail.trim() }),
      });
      if (!res.ok) throw new Error("SSO lookup request failed");
      const data = await res.json();
      if (data.ssoAvailable && data.initiateUrl) {
        window.location.href = data.initiateUrl;
      } else {
        setError(isRtl ? "حساب الدخول الموحد غير متاح لهذا النطاق. استخدم البريد وكلمة المرور." : "Single Sign-On is not configured for this domain. Use standard login.");
      }
    } catch (err) {
      setError(isRtl ? "فشل فحص الدخول الموحد. حاول لاحقاً." : "SSO lookup failed. Please try again.");
    } finally {
      setCheckingSso(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-card p-8 rounded-xl border shadow-sm rc-fade-up">
          {customOrg && (
            <div className="flex flex-col items-center mb-6">
              {customOrg.logoUrl ? (
                <img src={customOrg.logoUrl} alt="" className="h-16 w-16 rounded-xl object-cover bg-muted mb-3 border border-primary/20" />
              ) : (
                <div className="h-16 w-16 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-3 border border-primary/10 shadow-inner">
                  <Building2 className="h-8 w-8" />
                </div>
              )}
              <span className="text-[11px] uppercase tracking-[0.2em] font-semibold text-primary/80">
                {isRtl ? "بوابة شريك الخدمة" : "Service Partner Portal"}
              </span>
            </div>
          )}
          
          <h1 className="text-2xl font-bold text-center text-primary mb-2">
            {customOrg 
              ? (isRtl ? `تسجيل دخول ${customOrg.nameAr}` : `${customOrg.nameEn} Staff Login`)
              : (useSso ? (isRtl ? "تسجيل الدخول الموحد للمؤسسة" : "Organization SSO Login") : t("auth.login.title"))
            }
          </h1>
          <p className="text-center text-sm text-muted-foreground mb-8">
            {customOrg
              ? (isRtl ? `بوابة الموظفين والمتطوعين المعتمدين لـ ${customOrg.nameAr}` : `Authorized staff and volunteers of ${customOrg.nameEn}`)
              : (isRtl ? "للموظفين والمتطوّعين المعتمَدين فقط" : "Authorized staff and volunteers only")
            }
          </p>

          {error && (
            <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md border border-destructive/20 mb-6 rc-fade-up" role="alert">
              {error}
            </div>
          )}

          {!useSso ? (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="email">{t("auth.login.email")}</Label>
                <Input
                  id="email"
                  type="text"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  dir="ltr"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{t("auth.login.password")}</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    dir="ltr"
                    className="pe-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 end-0 flex items-center px-3 text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={showPassword ? (isRtl ? 'إخفاء كلمة المرور' : 'Hide password') : (isRtl ? 'إظهار كلمة المرور' : 'Show password')}
                    tabIndex={-1}
                  >
                    {showPassword
                      ? <EyeOff className="h-4 w-4" aria-hidden />
                      : <Eye className="h-4 w-4" aria-hidden />}
                  </button>
                </div>
              </div>
              <Button type="submit" className="w-full h-11 text-[15px]" disabled={loginMut.isPending}>
                {loginMut.isPending ? (
                  <span className="inline-flex items-center gap-2.5">
                    <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                    <span>{isRtl ? "جارٍ الدخول" : "Signing in"}</span>
                  </span>
                ) : t("auth.login.submit")}
              </Button>

              <div className="relative flex py-2 items-center">
                <div className="flex-grow border-t border-border"></div>
                <span className="flex-shrink mx-4 text-muted-foreground text-xs">{isRtl ? "أو" : "or"}</span>
                <div className="flex-grow border-t border-border"></div>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full h-11 text-[14px]"
                onClick={() => { setError(""); setUseSso(true); }}
              >
                <Shield className="h-4 w-4 me-2" />
                {isRtl ? "تسجيل الدخول الموحد للمؤسسات (SSO)" : "Sign In with SSO"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSsoSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="ssoEmail">{isRtl ? "البريد الإلكتروني الخاص بالمؤسسة" : "Organization Email Address"}</Label>
                <Input
                  id="ssoEmail"
                  type="email"
                  required
                  placeholder="name@hopecharity.org"
                  value={ssoEmail}
                  onChange={(e) => setSsoEmail(e.target.value)}
                  dir="ltr"
                />
                <p className="text-[11px] text-muted-foreground leading-normal">
                  {isRtl ? "أدخل بريدك الإلكتروني وسيتم توجيهك تلقائياً إلى نظام تفويض مؤسستك." : "Enter your email; we will check and route you to your Identity Provider."}
                </p>
              </div>

              <Button type="submit" className="w-full h-11 text-[15px]" disabled={checkingSso}>
                {checkingSso ? (
                  <span className="inline-flex items-center gap-2.5">
                    <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                    <span>{isRtl ? "جاري التحقق..." : "Verifying..."}</span>
                  </span>
                ) : (
                  <>
                    <span>{isRtl ? "متابعة تسجيل الدخول" : "Continue to SSO"}</span>
                    {isRtl ? <ArrowLeft className="h-4 w-4 ms-2" /> : <ArrowRight className="h-4 w-4 ms-2" />}
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="ghost"
                className="w-full text-xs text-muted-foreground hover:text-foreground"
                onClick={() => { setError(""); setUseSso(false); }}
              >
                {isRtl ? "العودة لتسجيل الدخول بكلمة المرور" : "Back to Standard Password Login"}
              </Button>
            </form>
          )}

          <p className="text-xs text-muted-foreground text-center mt-6">
            {isRtl ? (
              <>منظّمة أو متطوّع جديد؟ <Link href="/register" className="underline" data-testid="link-register">سجّل هنا</Link></>
            ) : (
              <>Are you an organization or volunteer? <Link href="/register" className="underline" data-testid="link-register">Register here</Link></>
            )}
          </p>
        </div>
      </main>
    </div>
  );
}
