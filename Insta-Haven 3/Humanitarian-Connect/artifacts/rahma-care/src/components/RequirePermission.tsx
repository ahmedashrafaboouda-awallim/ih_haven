import React from "react";
import { useLocation } from "wouter";
import { useGetMe } from "@workspace/api-client-react";
import { useLanguage } from "@/lib/i18n";

export default function RequirePermission({
  permission,
  role,
  children,
}: {
  permission: string;
  role?: string;
  children: React.ReactNode;
}) {
  const { isRtl } = useLanguage();
  const [, setLocation] = useLocation();
  const { data: user, isLoading, error } = useGetMe();

  React.useEffect(() => {
    if (isLoading) return;
    if (error) {
      const err = error as { status?: number; data?: { code?: string } };
      if (err?.data?.code === "must_change_password") {
        setLocation("/change-password");
      } else {
        setLocation("/login");
      }
    }
  }, [isLoading, error, setLocation]);

  if (isLoading) return <div className="p-8 text-center">Loading...</div>;
  if (!user) return null;

  const perms = new Set(user.permissions ?? []);
  const userRole = (user as { role?: string }).role;
  const roleOk = !role || userRole === role;
  if (!perms.has(permission) || !roleOk) {
    return (
      <div
        className="max-w-xl mx-auto my-12 p-6 rounded-xl border border-destructive/30 bg-destructive/5 text-center"
        role="alert"
      >
        <h2 className="text-xl font-bold text-destructive mb-2">
          {isRtl ? "غير مُصرَّح" : "Access denied"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {isRtl
            ? "لا تملك صلاحية الوصول إلى هذه الصفحة. تواصل مع المدير العام إذا كنت تعتقد أنّ هذا خطأ."
            : "You do not have permission to view this page. Contact a super admin if you believe this is an error."}
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
