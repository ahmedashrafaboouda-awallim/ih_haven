import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { ShieldCheck, AlertCircle, Loader2 } from "lucide-react";
import { revokeEmailChange } from "@workspace/api-client-react";

type State =
  | { kind: "loading" }
  | { kind: "success"; oldEmail: string; newEmail: string }
  | { kind: "missing" }
  | { kind: "error"; message: string; status?: string };

export default function EmailChangeRevoke() {
  const { isRtl } = useLanguage();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    if (!token) {
      setState({ kind: "missing" });
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const body = await revokeEmailChange({ token });
        if (cancelled) return;
        if (body?.oldEmail && body?.newEmail) {
          setState({ kind: "success", oldEmail: body.oldEmail, newEmail: body.newEmail });
          try {
            localStorage.removeItem("rahma_token");
          } catch {
            // ignore
          }
        } else {
          setState({
            kind: "error",
            message: isRtl
              ? "تعذّر إلغاء طلب تغيير البريد."
              : "Could not revoke the email change request.",
          });
        }
      } catch (err) {
        if (cancelled) return;
        const e = err as { data?: { message?: string; status?: string }; status?: number } | null;
        if (e && typeof e.status === "number") {
          setState({
            kind: "error",
            message:
              e.data?.message ??
              (isRtl
                ? "تعذّر إلغاء طلب تغيير البريد."
                : "Could not revoke the email change request."),
            status: e.data?.status,
          });
        } else {
          setState({
            kind: "error",
            message: isRtl
              ? "تعذّر الاتصال بالخادم. حاول مجدّدًا لاحقًا."
              : "Could not reach the server. Please try again later.",
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isRtl]);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="container mx-auto max-w-xl px-4 py-16">
        <div className="bg-card rounded-2xl border shadow-sm p-8 space-y-5 text-center">
          {state.kind === "loading" && (
            <>
              <Loader2 className="mx-auto h-10 w-10 animate-spin text-muted-foreground" aria-hidden />
              <h1 className="text-xl font-semibold">
                {isRtl ? "جارٍ إلغاء الطلب..." : "Revoking the request..."}
              </h1>
            </>
          )}

          {state.kind === "success" && (
            <>
              <ShieldCheck className="mx-auto h-12 w-12 text-emerald-600" aria-hidden />
              <h1 className="text-2xl font-bold">
                {isRtl ? "تم إلغاء الطلب وتأمين حسابك" : "Request revoked &amp; account secured"}
              </h1>
              <p className="text-muted-foreground">
                {isRtl ? (
                  <>
                    تم إلغاء طلب تغيير البريد إلى{" "}
                    <strong dir="ltr" style={{ unicodeBidi: "isolate" }}>
                      {state.newEmail}
                    </strong>
                    . يبقى بريدك الحالي{" "}
                    <strong dir="ltr" style={{ unicodeBidi: "isolate" }}>
                      {state.oldEmail}
                    </strong>{" "}
                    دون تغيير. كما تم تسجيل خروجك من جميع الأجهزة احتياطًا — ننصح بتغيير كلمة المرور فورًا إن كنت تشكّ بنشاط غير مصرّح به.
                  </>
                ) : (
                  <>
                    The request to change your email to <strong>{state.newEmail}</strong> has been
                    cancelled. Your current address (<strong>{state.oldEmail}</strong>) is unchanged.
                    All sessions have been signed out as a precaution — if you suspect unauthorised
                    activity, change your password right away.
                  </>
                )}
              </p>
              <div className="pt-2 flex justify-center gap-3">
                <Link href="/login">
                  <Button data-testid="email-change-revoke-login">
                    {isRtl ? "تسجيل الدخول" : "Sign in"}
                  </Button>
                </Link>
              </div>
            </>
          )}

          {state.kind === "missing" && (
            <>
              <AlertCircle className="mx-auto h-12 w-12 text-amber-600" aria-hidden />
              <h1 className="text-xl font-semibold">
                {isRtl ? "رابط غير مكتمل" : "Link is incomplete"}
              </h1>
              <p className="text-muted-foreground">
                {isRtl
                  ? "لا يحتوي هذا الرابط على رمز إلغاء. تأكّد من فتح الرابط الكامل من بريدك."
                  : "This link is missing a revoke token. Make sure to open the full link from your email."}
              </p>
            </>
          )}

          {state.kind === "error" && (
            <>
              <AlertCircle className="mx-auto h-12 w-12 text-destructive" aria-hidden />
              <h1 className="text-xl font-semibold" data-testid="email-change-revoke-error">
                {isRtl ? "تعذّر إلغاء الطلب" : "Couldn't revoke the request"}
              </h1>
              <p className="text-muted-foreground">{state.message}</p>
              {state.status && state.status !== "pending" && (
                <p className="text-sm text-muted-foreground">
                  {isRtl
                    ? `حالة الطلب: ${state.status}.`
                    : `Request status: ${state.status}.`}
                </p>
              )}
              <div className="pt-2 flex justify-center gap-3">
                <Link href="/login">
                  <Button variant="outline">{isRtl ? "تسجيل الدخول" : "Sign in"}</Button>
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
