import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  useGetMe,
  useUpdateMe,
  useGetPendingEmailChange,
  useRequestEmailChange,
  useResendEmailChange,
  useCancelEmailChange,
  getGetMeQueryKey,
  getGetPendingEmailChangeQueryKey,
  type UpdateMeBody,
  type PendingEmailChange,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ApiError = { status?: number; data?: { message?: string } };

export default function AccountSettings() {
  const { t, isRtl, language, setLanguage } = useLanguage();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { data: me, isLoading } = useGetMe();
  const updateMe = useUpdateMe();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState<"en" | "ar">(language);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showEmailConfirm, setShowEmailConfirm] = useState(false);

  const [pendingMsg, setPendingMsg] = useState<string | null>(null);
  const [pendingErr, setPendingErr] = useState<string | null>(null);

  const pendingQuery = useGetPendingEmailChange({
    query: {
      queryKey: getGetPendingEmailChangeQueryKey(),
      enabled: Boolean(me),
    },
  });
  const pending: PendingEmailChange | null = pendingQuery.data?.pending ?? null;
  const pendingLoaded = pendingQuery.isFetched;

  const invalidatePending = () =>
    queryClient.invalidateQueries({ queryKey: getGetPendingEmailChangeQueryKey() });

  const requestMutation = useRequestEmailChange({
    mutation: {
      onSuccess: (res) => {
        queryClient.setQueryData(getGetPendingEmailChangeQueryKey(), res);
      },
    },
  });
  const resendMutation = useResendEmailChange({
    mutation: {
      onSuccess: (res) => {
        queryClient.setQueryData(getGetPendingEmailChangeQueryKey(), res);
      },
    },
  });
  const cancelMutation = useCancelEmailChange({
    mutation: {
      onSuccess: () => {
        queryClient.setQueryData(getGetPendingEmailChangeQueryKey(), { pending: null });
        void invalidatePending();
      },
    },
  });

  const pendingBusy: "none" | "request" | "resend" | "cancel" = requestMutation.isPending
    ? "request"
    : resendMutation.isPending
      ? "resend"
      : cancelMutation.isPending
        ? "cancel"
        : "none";

  useEffect(() => {
    if (me) {
      setName(me.name);
      setEmail(me.email);
    }
  }, [me]);

  if (isLoading || !me) {
    return (
      <DashboardLayout>
        <div className="text-center p-12 text-muted-foreground">{t("common.loading")}</div>
      </DashboardLayout>
    );
  }

  const trimmedEmail = email.trim().toLowerCase();
  const emailWillChange = trimmedEmail !== me.email.toLowerCase();
  const nameWillChange = name.trim() !== me.name;
  const langWillChange = preferredLanguage !== language;
  const profileDirty = nameWillChange || langWillChange;

  const submitProfile = () => {
    setError(null);
    const body: UpdateMeBody = {};
    if (nameWillChange) body.name = name.trim();
    if (langWillChange) body.preferredLanguage = preferredLanguage;
    if (Object.keys(body).length === 0) return;
    updateMe.mutate(
      { data: body },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
          setSavedAt(Date.now());
          if (langWillChange) setLanguage(preferredLanguage);
        },
        onError: (err: unknown) => {
          const e = err as ApiError;
          setError(e?.data?.message ?? (isRtl ? "تعذّر حفظ التغييرات." : "Could not save changes."));
        },
      },
    );
  };

  const requestEmailChange = () => {
    setPendingErr(null);
    setPendingMsg(null);
    if (!trimmedEmail || trimmedEmail === me.email.toLowerCase()) {
      setPendingErr(isRtl ? "أدخل عنوانًا مختلفًا عن بريدك الحالي." : "Enter a different email address.");
      return;
    }
    requestMutation.mutate(
      { data: { newEmail: trimmedEmail } },
      {
        onSuccess: () => {
          setShowEmailConfirm(false);
          setPendingMsg(
            isRtl
              ? `تم إرسال رابط التأكيد إلى ${trimmedEmail}. اضغط الرابط خلال 24 ساعة لإتمام التغيير. أُرسل تنبيه إلى بريدك الحالي أيضًا.`
              : `A confirmation link was sent to ${trimmedEmail}. Click it within 24 hours to complete the change. A heads-up was also sent to your current email.`,
          );
        },
        onError: (err: unknown) => {
          const e = err as ApiError;
          setPendingErr(
            e?.data?.message ?? (isRtl ? "تعذّر بدء تغيير البريد." : "Could not start email change."),
          );
        },
      },
    );
  };

  const resendEmailChange = () => {
    setPendingErr(null);
    setPendingMsg(null);
    resendMutation.mutate(undefined, {
      onSuccess: () => {
        setPendingMsg(isRtl ? "تم إعادة إرسال الرابط." : "Confirmation link resent.");
      },
      onError: (err: unknown) => {
        const e = err as ApiError;
        setPendingErr(
          e?.data?.message ?? (isRtl ? "تعذّر إعادة الإرسال." : "Could not resend the link."),
        );
      },
    });
  };

  const cancelEmailChange = () => {
    setPendingErr(null);
    setPendingMsg(null);
    cancelMutation.mutate(undefined, {
      onSuccess: () => {
        setEmail(me.email);
        setPendingMsg(isRtl ? "تم إلغاء طلب تغيير البريد." : "Pending email change cancelled.");
      },
      onError: (err: unknown) => {
        const e = err as ApiError;
        setPendingErr(e?.data?.message ?? (isRtl ? "تعذّر الإلغاء." : "Could not cancel the request."));
      },
    });
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(isRtl ? "ar" : "en", {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      return iso;
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {isRtl ? "إعدادات الحساب" : "Account Settings"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isRtl
              ? "حدّث اسم العرض وبريد تسجيل الدخول واللغة المفضّلة لإشعاراتك."
              : "Update your display name, login email, and preferred language for your notifications."}
          </p>
        </div>

        {/* Profile section */}
        <div className="bg-card rounded-xl border shadow-sm p-6 space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="acct-name">{isRtl ? "اسم العرض" : "Display name"}</Label>
            <Input
              id="acct-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="account-name-input"
            />
            <p className="text-xs text-muted-foreground">
              {isRtl
                ? "يظهر هذا الاسم في لوحة التحكم وفي الإشعارات المرسلة من حسابك."
                : "Shown in dashboards and on notifications sent from your account."}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="acct-lang">
              {isRtl ? "لغة الإشعارات المفضّلة" : "Preferred notification language"}
            </Label>
            <Select
              value={preferredLanguage}
              onValueChange={(v) => setPreferredLanguage(v as "en" | "ar")}
            >
              <SelectTrigger id="acct-lang" data-testid="account-lang-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="ar">العربية</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {error && (
            <div
              className="p-3 bg-destructive/10 text-destructive text-sm rounded-md border border-destructive/20"
              role="alert"
            >
              {error}
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <Button
              onClick={submitProfile}
              disabled={!profileDirty || updateMe.isPending || !name.trim()}
              data-testid="account-save"
            >
              {updateMe.isPending
                ? isRtl ? "جارٍ الحفظ..." : "Saving..."
                : isRtl ? "حفظ التغييرات" : "Save changes"}
            </Button>
            {savedAt && !updateMe.isPending && (
              <span className="text-sm text-emerald-600" data-testid="account-saved">
                {isRtl ? "تم الحفظ." : "Saved."}
              </span>
            )}
          </div>
        </div>

        {/* Email change section */}
        <div className="bg-card rounded-xl border shadow-sm p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              {isRtl ? "بريد تسجيل الدخول" : "Login email"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {isRtl
                ? "تغيير البريد يتطلّب التأكيد عبر رابط يُرسل إلى البريد الجديد. يبقى بريدك الحالي ساري المفعول حتى الضغط على الرابط."
                : "Changing your login email requires verification. A confirmation link is sent to the new address; your current email keeps working until the link is clicked."}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="acct-current-email">
              {isRtl ? "البريد الحالي" : "Current email"}
            </Label>
            <Input
              id="acct-current-email"
              type="email"
              dir="ltr"
              value={me.email}
              readOnly
              disabled
              data-testid="account-current-email"
            />
          </div>

          {pending ? (
            <div
              className="p-4 rounded-md border bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-sm space-y-3"
              data-testid="account-email-pending"
            >
              <p className="text-amber-900 dark:text-amber-200">
                {isRtl ? (
                  <>
                    طلب تغيير بريد قيد التأكيد إلى{" "}
                    <strong dir="ltr" style={{ unicodeBidi: "isolate" }}>
                      {pending.newEmail}
                    </strong>
                    . تنتهي صلاحية الرابط في {formatDate(pending.expiresAt)}.
                  </>
                ) : (
                  <>
                    Pending email change to{" "}
                    <strong>{pending.newEmail}</strong>. Confirmation link expires on{" "}
                    {formatDate(pending.expiresAt)}.
                  </>
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={resendEmailChange}
                  disabled={pendingBusy !== "none"}
                  data-testid="account-email-resend"
                >
                  {pendingBusy === "resend"
                    ? isRtl ? "جارٍ الإرسال..." : "Sending..."
                    : isRtl ? "إعادة إرسال الرابط" : "Resend confirmation link"}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={cancelEmailChange}
                  disabled={pendingBusy !== "none"}
                  data-testid="account-email-cancel"
                >
                  {pendingBusy === "cancel"
                    ? isRtl ? "جارٍ الإلغاء..." : "Cancelling..."
                    : isRtl ? "إلغاء طلب التغيير" : "Cancel pending change"}
                </Button>
              </div>
              {pending.resendCount > 0 && (
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  {isRtl
                    ? `أُعيد الإرسال ${pending.resendCount} مرة.`
                    : `Resent ${pending.resendCount} time${pending.resendCount === 1 ? "" : "s"}.`}
                </p>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="acct-email">{isRtl ? "بريد جديد" : "New email"}</Label>
                <Input
                  id="acct-email"
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  data-testid="account-email-input"
                />
              </div>

              {showEmailConfirm && (
                <div className="p-4 rounded-md border bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-sm space-y-3">
                  <p className="text-amber-900 dark:text-amber-200">
                    {isRtl
                      ? `سيتم إرسال رابط تأكيد إلى ${trimmedEmail}. لن يتغيّر بريدك حتى تضغط الرابط. كما سيتم إعلام بريدك الحالي ${me.email} برابط لإلغاء الطلب لو لم يكن منك. هل نتابع؟`
                      : `A confirmation link will be sent to ${trimmedEmail}. Your email will not change until that link is clicked. Your current address (${me.email}) will also receive a heads-up with a one-click revoke link. Continue?`}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowEmailConfirm(false)}
                      data-testid="account-email-confirm-cancel"
                    >
                      {isRtl ? "إلغاء" : "Cancel"}
                    </Button>
                    <Button
                      size="sm"
                      onClick={requestEmailChange}
                      disabled={pendingBusy !== "none"}
                      data-testid="account-email-confirm"
                    >
                      {pendingBusy === "request"
                        ? isRtl ? "جارٍ الإرسال..." : "Sending..."
                        : isRtl ? "نعم، أرسل رابط التأكيد" : "Yes, send confirmation"}
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3">
                <Button
                  onClick={() => {
                    setPendingErr(null);
                    setPendingMsg(null);
                    if (!emailWillChange) return;
                    setShowEmailConfirm(true);
                  }}
                  disabled={!emailWillChange || pendingBusy !== "none" || !pendingLoaded}
                  data-testid="account-email-start"
                >
                  {isRtl ? "إرسال رابط التأكيد" : "Send confirmation link"}
                </Button>
              </div>
            </>
          )}

          {pendingMsg && (
            <div
              className="p-3 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 text-sm rounded-md border border-emerald-200 dark:border-emerald-900"
              role="status"
              data-testid="account-email-msg"
            >
              {pendingMsg}
            </div>
          )}
          {pendingErr && (
            <div
              className="p-3 bg-destructive/10 text-destructive text-sm rounded-md border border-destructive/20"
              role="alert"
              data-testid="account-email-err"
            >
              {pendingErr}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
