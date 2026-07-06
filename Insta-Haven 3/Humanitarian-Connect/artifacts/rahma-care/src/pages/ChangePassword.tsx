import React, { useState } from "react";
import { useLocation } from "wouter";
import { useChangePassword, useGetMe } from "@workspace/api-client-react";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ApiError = { data?: { message?: string } };

export default function ChangePassword() {
  const { isRtl } = useLanguage();
  const [, setLocation] = useLocation();
  const { data: me, isLoading } = useGetMe();
  const mut = useChangePassword();
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirmPassword, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  React.useEffect(() => {
    if (!isLoading && !me) setLocation("/login");
  }, [isLoading, me, setLocation]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError(isRtl ? "كلمتا المرور غير متطابقتين." : "Passwords do not match.");
      return;
    }
    if (newPassword.length < 10 || !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError(
        isRtl
          ? "يجب أن تتكون كلمة المرور من 10 أحرف على الأقل وتحتوي على حرف كبير وحرف صغير ورقم."
          : "Password must be at least 10 characters and include uppercase, lowercase, and a number.",
      );
      return;
    }
    mut.mutate(
      { data: { currentPassword, newPassword } },
      {
        onSuccess: () => {
          setSuccess(true);
          setTimeout(() => setLocation("/dashboard"), 1500);
        },
        onError: (err: unknown) => {
          const apiErr = err as ApiError;
          setError(apiErr?.data?.message ?? (isRtl ? "حدث خطأ. حاول مجدداً." : "An error occurred. Please try again."));
        },
      },
    );
  };

  if (isLoading || !me) return null;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-card p-8 rounded-xl border shadow-sm">
          <h1 className="text-2xl font-bold text-center text-primary mb-2">
            {isRtl ? "تغيير كلمة المرور" : "Change Password"}
          </h1>
          {me.mustChangePassword && (
            <p className="text-center text-sm text-amber-600 dark:text-amber-400 mb-6">
              {isRtl ? "يجب تغيير كلمة المرور قبل المتابعة." : "You must change your password before continuing."}
            </p>
          )}

          {success ? (
            <div className="p-4 bg-primary/10 text-primary text-sm rounded-md border border-primary/20 text-center">
              {isRtl ? "تم تغيير كلمة المرور بنجاح." : "Password changed successfully."}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md border border-destructive/20" role="alert">
                  {error}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="current">{isRtl ? "كلمة المرور الحالية" : "Current password"}</Label>
                <Input id="current" type="password" required value={currentPassword} onChange={(e) => setCurrent(e.target.value)} dir="ltr" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new">{isRtl ? "كلمة المرور الجديدة" : "New password"}</Label>
                <Input id="new" type="password" required value={newPassword} onChange={(e) => setNew(e.target.value)} dir="ltr" />
                <p className="text-xs text-muted-foreground">
                  {isRtl
                    ? "10 أحرف على الأقل، تحتوي على حرف كبير وحرف صغير ورقم."
                    : "At least 10 characters, with uppercase, lowercase, and a number."}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm">{isRtl ? "تأكيد كلمة المرور" : "Confirm new password"}</Label>
                <Input id="confirm" type="password" required value={confirmPassword} onChange={(e) => setConfirm(e.target.value)} dir="ltr" />
              </div>
              <Button type="submit" className="w-full" disabled={mut.isPending}>
                {mut.isPending ? "..." : isRtl ? "تحديث كلمة المرور" : "Update password"}
              </Button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
