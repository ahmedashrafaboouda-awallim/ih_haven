import React from "react";
import { Link, useRoute, useLocation } from "wouter";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import {
  Building2,
  Crown,
  AlertTriangle,
  CheckCircle2,
  LogIn,
  Mail,
  ShieldAlert,
  Clock,
} from "lucide-react";

type Invitation = {
  id: string;
  email: string;
  orgRole: string;
  status: string;
  invitedAt: string;
  expiresAt: string;
  invitedByName: string | null;
  note: string | null;
};

type Org = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  logoUrl: string | null;
};

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const ORG_ROLE_LABELS: Record<string, { en: string; ar: string }> = {
  org_admin: { en: "Org Admin", ar: "مدير المنظمة" },
  coordinator: { en: "Coordinator", ar: "منسّق" },
  accountant: { en: "Accountant", ar: "محاسب" },
  auditor: { en: "Auditor", ar: "مدقّق" },
  field_responder: { en: "Field Responder", ar: "مستجيب ميداني" },
  media_officer: { en: "Media Officer", ar: "مسؤول إعلامي" },
  viewer: { en: "Viewer", ar: "مُشاهد" },
};

export default function InviteAccept() {
  const [, params] = useRoute<{ token: string }>("/invite/:token");
  const token = params?.token ?? "";
  const { isRtl } = useLanguage();
  const [, setLocation] = useLocation();

  const [hasToken, setHasToken] = React.useState<boolean>(false);
  const [loading, setLoading] = React.useState(true);
  const [invitation, setInvitation] = React.useState<Invitation | null>(null);
  const [org, setOrg] = React.useState<Org | null>(null);
  const [emailMatches, setEmailMatches] = React.useState(true);
  const [currentUserEmail, setCurrentUserEmail] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);
  const [accepting, setAccepting] = React.useState(false);
  const [accepted, setAccepted] = React.useState<{ slug: string } | null>(null);

  React.useEffect(() => {
    const tok = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
    setHasToken(!!tok);
  }, []);

  React.useEffect(() => {
    if (!token) return;
    if (!hasToken) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setErrorCode(null);

    fetch(`${apiBase}/invitations/by-token/${encodeURIComponent(token)}`, {
      headers: getAuthHeader(),
    })
      .then(async (r) => {
        if (cancelled) return;
        const data = await r.json().catch(() => ({}));
        if (r.status === 401) {
          setHasToken(false);
          return;
        }
        if (!r.ok) {
          setErrorCode(data.code || null);
          setError(data.error || (isRtl ? "تعذّر تحميل الدعوة" : "Failed to load invitation"));
          return;
        }
        setInvitation(data.invitation);
        setOrg(data.organization);
        setEmailMatches(!!data.emailMatches);
        setCurrentUserEmail(data.currentUserEmail || "");
      })
      .catch(() => {
        if (!cancelled) setError(isRtl ? "تعذّر الاتصال بالخادم" : "Failed to reach server");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, hasToken, isRtl]);

  async function handleAccept() {
    if (!token) return;
    setAccepting(true);
    setError(null);
    setErrorCode(null);
    try {
      const r = await fetch(`${apiBase}/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({ token }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErrorCode(data.code || null);
        setError(data.error || (isRtl ? "تعذّر قبول الدعوة" : "Failed to accept invitation"));
        return;
      }
      setAccepted({ slug: data.slug });
      setTimeout(() => setLocation(`/org/${data.slug}/admin`), 1200);
    } finally {
      setAccepting(false);
    }
  }

  const orgName = org ? (isRtl ? org.nameAr || org.nameEn : org.nameEn || org.nameAr) : "";
  const roleLabel = invitation
    ? isRtl
      ? ORG_ROLE_LABELS[invitation.orgRole]?.ar ?? invitation.orgRole
      : ORG_ROLE_LABELS[invitation.orgRole]?.en ?? invitation.orgRole
    : "";

  const status = invitation?.status ?? null;
  const isExpired = status === "expired" || errorCode === "expired";
  const isRevoked = status === "revoked" || errorCode === "revoked";
  const isAlreadyAccepted = status === "accepted" || errorCode === "already_accepted";
  const isWrongAccount = errorCode === "wrong_account" || (invitation && !emailMatches);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="container mx-auto px-4 py-12 max-w-xl">
        <div className="rounded-2xl border border-border/60 bg-card p-8 shadow-sm">
          <div className="text-center mb-6">
            <div className="h-14 w-14 mx-auto rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
              <Mail className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-display font-semibold text-foreground">
              {isRtl ? "دَعوة إلى منظمة" : "Organization invitation"}
            </h1>
          </div>

          {!hasToken && (
            <div className="space-y-4 text-center">
              <p className="text-sm text-muted-foreground">
                {isRtl
                  ? "يُرجى تسجيل الدخول لقبول هذه الدعوة."
                  : "Please log in to accept this invitation."}
              </p>
              <Link href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}>
                <Button className="gap-2" data-testid="button-login-to-accept">
                  <LogIn className="h-4 w-4" />
                  {isRtl ? "تسجيل الدخول" : "Sign in"}
                </Button>
              </Link>
            </div>
          )}

          {hasToken && loading && (
            <p className="text-center text-sm text-muted-foreground py-4">
              {isRtl ? "جارٍ تحميل الدعوة…" : "Loading invitation…"}
            </p>
          )}

          {hasToken && !loading && accepted && (
            <div className="text-center space-y-3">
              <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
              <p className="text-sm text-foreground">
                {isRtl ? "تم القبول! جارٍ التَحويل…" : "Accepted! Redirecting…"}
              </p>
              <Link href={`/org/${accepted.slug}/admin`}>
                <Button variant="outline" size="sm">
                  {isRtl ? "اذهب إلى المنظمة" : "Go to organization"}
                </Button>
              </Link>
            </div>
          )}

          {hasToken && !loading && !accepted && error && !invitation && (
            <div className="text-center space-y-3">
              <AlertTriangle className="h-12 w-12 text-rose-500 mx-auto" />
              <p className="text-sm text-foreground">{error}</p>
              <Link href="/dashboard/my-orgs">
                <Button variant="outline" size="sm">
                  {isRtl ? "إلى منظماتي" : "My organizations"}
                </Button>
              </Link>
            </div>
          )}

          {hasToken && !loading && !accepted && invitation && (
            <div className="space-y-5">
              <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-xl bg-card border border-border flex items-center justify-center overflow-hidden shrink-0">
                    {org?.logoUrl ? (
                      <img src={org.logoUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Building2 className="h-6 w-6 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">
                      {isRtl ? "تَمَّت دعوتك إلى" : "You've been invited to"}
                    </div>
                    <div className="text-base font-semibold text-foreground truncate">{orgName}</div>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                  <Crown className="h-3.5 w-3.5" />
                  {isRtl ? "الدور: " : "Role: "}
                  <span className="text-foreground font-medium">{roleLabel}</span>
                </div>
                {invitation.note && (
                  <div className="mt-3 text-xs text-muted-foreground italic border-s-2 border-border ps-3">
                    “{invitation.note}”
                  </div>
                )}
                {invitation.invitedByName && (
                  <div className="mt-3 text-xs text-muted-foreground">
                    {isRtl ? "بدعوة من: " : "Invited by: "}
                    <span className="text-foreground">{invitation.invitedByName}</span>
                  </div>
                )}
                <div className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  {isRtl ? "ينتهي في: " : "Expires: "}
                  {new Date(invitation.expiresAt).toLocaleString(isRtl ? "ar" : "en", { dateStyle: "medium", timeStyle: "short" })}
                </div>
              </div>

              {isAlreadyAccepted && (
                <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-emerald-700 dark:text-emerald-300 inline-flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 mt-0.5" />
                  <div>
                    {isRtl ? "تم قبول هذه الدعوة مسبقاً." : "This invitation has already been accepted."}
                    {org && (
                      <Link href={`/org/${org.slug}/admin`} className="block mt-2 underline">
                        {isRtl ? "اذهب إلى لوحة المنظمة" : "Go to org dashboard"}
                      </Link>
                    )}
                  </div>
                </div>
              )}

              {isRevoked && (
                <div className="rounded-md border border-rose-500/30 bg-rose-500/5 p-3 text-xs text-rose-700 inline-flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 mt-0.5" />
                  {isRtl ? "تم إلغاء هذه الدعوة." : "This invitation has been revoked."}
                </div>
              )}

              {isExpired && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-800 dark:text-amber-200 inline-flex items-start gap-2">
                  <Clock className="h-4 w-4 mt-0.5" />
                  {isRtl ? "انتهت صلاحية هذه الدعوة. اطلب من المنظمة دعوة جديدة." : "This invitation has expired. Ask the organization for a new one."}
                </div>
              )}

              {isWrongAccount && !isExpired && !isRevoked && !isAlreadyAccepted && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-800 dark:text-amber-200 inline-flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 mt-0.5" />
                  <div>
                    {isRtl
                      ? `هذه الدعوة لـ ${invitation.email} ولكنّك مسجَّل بـ ${currentUserEmail}.`
                      : `This invitation is for ${invitation.email}, but you are signed in as ${currentUserEmail}.`}
                  </div>
                </div>
              )}

              {error && !isAlreadyAccepted && !isRevoked && !isExpired && (
                <div className="rounded-md border border-rose-500/30 bg-rose-500/5 p-3 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <Link href="/dashboard/my-orgs">
                  <Button variant="outline">{isRtl ? "ليس الآن" : "Not now"}</Button>
                </Link>
                <Button
                  onClick={handleAccept}
                  disabled={
                    accepting ||
                    isExpired ||
                    isRevoked ||
                    isAlreadyAccepted ||
                    !!isWrongAccount
                  }
                  className="gap-2"
                  data-testid="button-accept-invite"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {accepting ? (isRtl ? "جارٍ القبول…" : "Accepting…") : (isRtl ? "قبول الدعوة" : "Accept invitation")}
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
