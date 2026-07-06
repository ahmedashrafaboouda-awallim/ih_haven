import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { confirmEmailChange } from "@workspace/api-client-react";

type State =
  | { kind: "loading" }
  | { kind: "success"; oldEmail: string; newEmail: string }
  | { kind: "missing" }
  | { kind: "error"; message: string; status?: string };

export default function EmailChangeConfirm() {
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
        const body = await confirmEmailChange({ token });
        if (cancelled) return;
        if (body?.oldEmail && body?.newEmail) {
          setState({ kind: "success", oldEmail: body.oldEmail, newEmail: body.newEmail });
          // The server invalidates all sessions on confirm — make sure the
          // local token is dropped so the user is forced to re-authenticate.
          try {
            localStorage.removeItem("rahma_token");
          } catch {
            // ignore
          }
        } else {
          setState({
            kind: "error",
            message: isRtl ? "تعذّر تأكيد تغيير البريد." : "Could not confirm the email change.",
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
              (isRtl ? "تعذّر تأكيد تغيير البريد." : "Could not confirm the email change."),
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
                {isRtl ? "جارٍ تأكيد البريد..." : "Confirming your email..."}
              </h1>
            </>
          )}

          {state.kind === "success" && (
            <>
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" aria-hidden />
              <h1 className="text-2xl font-bold">
                {isRtl ? "تم تحديث بريدك بنجاح" : "Your email has been updated"}
              </h1>
              <p className="text-muted-foreground">
                {isRtl ? (
                  <>
                    أصبح بريد تسجيل الدخول الآن{" "}
                    <strong dir="ltr" style={{ unicodeBidi: "isolate" }}>
                      {state.newEmail}
                    </strong>
                    . تم تسجيل خروجك من جميع الأجهزة لأسباب أمنية، الرجاء تسجيل الدخول مجدّدًا بالبريد الجديد.
                  </>
                ) : (
                  <>
                    Your login email is now <strong>{state.newEmail}</strong>. For security, all
                    sessions have been signed out — please log in again with the new address.
                  </>
                )}
              </p>
              <div className="pt-2">
                <Link href="/login">
                  <Button data-testid="email-change-confirm-login">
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
                  ? "لا يحتوي هذا الرابط على رمز تأكيد. تأكّد من فتح الرابط الكامل من بريدك."
                  : "This link is missing a confirmation token. Make sure to open the full link from your email."}
              </p>
            </>
          )}

          {state.kind === "error" && (
            <>
              <AlertCircle className="mx-auto h-12 w-12 text-destructive" aria-hidden />
              <h1 className="text-xl font-semibold" data-testid="email-change-confirm-error">
                {isRtl ? "تعذّر تأكيد تغيير البريد" : "Couldn't confirm the change"}
              </h1>
              <p className="text-muted-foreground">{state.message}</p>
              {state.status === "expired" && (
                <p className="text-sm text-muted-foreground">
                  {isRtl
                    ? "ابدأ طلبًا جديدًا من إعدادات الحساب."
                    : "Start a new request from your account settings."}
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
