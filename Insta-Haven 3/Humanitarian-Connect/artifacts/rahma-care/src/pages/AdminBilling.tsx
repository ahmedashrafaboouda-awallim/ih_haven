import React from "react";
import { Link, useRoute } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import TierBadge, { TIER_KEYS, TIER_META, type TierKey } from "@/components/TierBadge";
import {
  CreditCard,
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  CheckCircle2,
  Banknote,
  Loader2,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

type BillingStatus = {
  enabled: boolean;
  tier: string;
  status: string;
  stripeCustomerId: string | null;
  stripeAccountId: string | null;
  stripeSubscriptionId: string | null;
  availableTiers: string[];
  paidTiers: string[];
};

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const STATUS_LABELS: Record<string, { en: string; ar: string }> = {
  active: { en: "Active", ar: "نشِط" },
  trialing: { en: "Trial", ar: "تجريبي" },
  past_due: { en: "Past due", ar: "متأخّر" },
  canceled: { en: "Canceled", ar: "مُلغى" },
  suspended: { en: "Suspended", ar: "مُعلَّق" },
};

export default function AdminBilling() {
  const [, params] = useRoute<{ slug: string }>("/org/:slug/admin/billing");
  const slug = params?.slug ?? "";
  const { isRtl } = useLanguage();

  const [status, setStatus] = React.useState<BillingStatus | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [forbidden, setForbidden] = React.useState(false);
  const [busyTier, setBusyTier] = React.useState<string | null>(null);
  const [connectBusy, setConnectBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const r = await fetch(`${apiBase}/billing/status?slug=${encodeURIComponent(slug)}`, {
        headers: getAuthHeader(),
      });
      if (r.status === 401) {
        setForbidden(true);
        setError(isRtl ? "يجب تسجيل الدخول" : "Sign in required");
        return;
      }
      if (r.status === 403) {
        setForbidden(true);
        setError(isRtl ? "ليس لديك صلاحية الوصول" : "You do not have permission");
        return;
      }
      if (r.status === 404) {
        setError(isRtl ? "المنظمة غير موجودة" : "Organization not found");
        return;
      }
      if (!r.ok) throw new Error("status load failed");
      const data = (await r.json()) as BillingStatus;
      setStatus(data);
    } catch {
      setError(isRtl ? "تعذّر تحميل بيانات الفوترة" : "Failed to load billing data");
    } finally {
      setLoading(false);
    }
  }, [slug, isRtl]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const checkout = url.searchParams.get("checkout");
    const connect = url.searchParams.get("connect");
    if (checkout === "success") {
      setNotice(
        isRtl
          ? "تم إكمال الدفع. سيتم تفعيل الخطة خلال لحظات بعد استلام إشعار Stripe."
          : "Checkout complete. Tier will activate shortly once Stripe webhook arrives.",
      );
    } else if (checkout === "cancelled") {
      setNotice(isRtl ? "تم إلغاء الدفع." : "Checkout cancelled.");
    } else if (connect === "return") {
      setNotice(isRtl ? "تم إعداد حساب Stripe Connect." : "Stripe Connect onboarding returned.");
    }
  }, [isRtl]);

  async function startCheckout(tier: string) {
    setBusyTier(tier);
    setNotice(null);
    try {
      const r = await fetch(`${apiBase}/billing/checkout/${encodeURIComponent(tier)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({ slug }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.status === 503) {
        setNotice(isRtl ? data.messageAr || "الفوترة غير مُفعَّلة" : data.messageEn || "Billing disabled");
        return;
      }
      if (!r.ok) {
        setNotice(data.error || (isRtl ? "تعذّر بدء الدفع" : "Failed to start checkout"));
        return;
      }
      if (data.url) {
        window.location.assign(data.url);
      }
    } finally {
      setBusyTier(null);
    }
  }

  async function startConnectOnboarding() {
    setConnectBusy(true);
    setNotice(null);
    try {
      const r = await fetch(`${apiBase}/billing/connect/onboarding-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({ slug }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.status === 503) {
        setNotice(isRtl ? data.messageAr || "الفوترة غير مُفعَّلة" : data.messageEn || "Billing disabled");
        return;
      }
      if (!r.ok) {
        setNotice(data.error || (isRtl ? "تعذّر إنشاء رابط الإعداد" : "Failed to create onboarding link"));
        return;
      }
      if (data.url) {
        window.location.assign(data.url);
      }
    } finally {
      setConnectBusy(false);
    }
  }

  const currentTier = (status?.tier ?? "initiator") as TierKey;
  const subscriptionStatus = status?.status ?? "active";
  const statusLabel = STATUS_LABELS[subscriptionStatus] ?? { en: subscriptionStatus, ar: subscriptionStatus };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Loading and a generic, retryable load failure are routed through
            DataState for the branded skeleton + bilingual retry block. The
            forbidden / not-found case keeps its own context-aware block below
            (auth & permission errors aren't fixed by retrying, and it offers a
            "back to my orgs" CTA), so it's rendered as a child instead. */}
        <DataState
          isLoading={loading}
          isError={!!error && !forbidden && !status}
          onRetry={reload}
          errorDescription={error}
        >
        {!loading && (forbidden || (error && !status)) && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-10 text-center">
            <AlertTriangle className="h-10 w-10 text-rose-500 mx-auto mb-3" />
            <h1 className="text-xl font-display font-semibold text-foreground">{error}</h1>
            <Link href="/dashboard/my-orgs" className="inline-block mt-4">
              <Button variant="outline" size="sm">
                {isRtl ? "العودة لمنظماتي" : "Back to my orgs"}
              </Button>
            </Link>
          </div>
        )}

        {status && !loading && !forbidden && (
          <>
            <div className="page-hero bg-gradient-to-br from-primary/8 via-background to-amber-500/5 p-6 border border-border/60 rounded-2xl">
              <div className="page-hero-content">
                <div className="page-hero-icon-container">
                  <CreditCard className="page-hero-icon" />
                </div>
                <div>
                  <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground/80 font-semibold mb-1">
                    {isRtl ? "الفوترة والاشتراك" : "Billing & Subscription"}
                  </div>
                  <h1 className="page-hero-title">
                    {isRtl ? "الخطة الحالية" : "Current Plan"}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <TierBadge tier={currentTier} isRtl={isRtl} size="md" />
                    <span className="text-xs px-2 py-1 rounded-full bg-muted text-foreground" data-testid="billing-status">
                      {isRtl ? statusLabel.ar : statusLabel.en}
                    </span>
                  </div>
                  <Link
                    href={`/org/${slug}/admin`}
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-3"
                  >
                    <ArrowLeft className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} />
                    {isRtl ? "العودة للوحة المنظمة" : "Back to org overview"}
                  </Link>
                </div>
              </div>
            </div>

            {!status.enabled && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm text-amber-800 dark:text-amber-200 flex items-start gap-3">
                <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold mb-1">
                    {isRtl ? "الفوترة غير مُفعَّلة في هذا النشر" : "Billing not configured"}
                  </div>
                  <p>
                    {isRtl
                      ? "اضبط STRIPE_SECRET_KEY و STRIPE_WEBHOOK_SECRET ومُعرّفات الأسعار لتفعيل الاشتراكات و Stripe Connect."
                      : "Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, and tier price IDs to enable subscriptions and Stripe Connect."}
                  </p>
                </div>
              </div>
            )}

            {notice && (
              <div className="rounded-xl border border-border/60 bg-card p-4 text-sm text-foreground flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            <section>
              <div className="flex items-end justify-between mb-3">
                <div>
                  <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                    {isRtl ? "الخُطَط المُتاحة" : "Available Tiers"}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    {isRtl
                      ? "ارفع خُطّة منظمتك للحصول على ميزات إضافية وحدود استخدام أعلى."
                      : "Upgrade your organization to unlock additional features and higher usage limits."}
                  </p>
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {TIER_KEYS.map((tier) => {
                  const meta = TIER_META[tier];
                  const isCurrent = tier === currentTier;
                  const purchasable = status.paidTiers.includes(tier);
                  return (
                    <div
                      key={tier}
                      className={`rounded-xl border p-4 bg-card ${isCurrent ? "border-primary/60 ring-1 ring-primary/30" : "border-border/60"}`}
                      data-testid={`billing-tier-card-${tier}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <TierBadge tier={tier} isRtl={isRtl} size="sm" />
                        {isCurrent && (
                          <span className="text-[10px] uppercase tracking-wider text-primary font-semibold">
                            {isRtl ? "الحالي" : "Current"}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-display font-semibold text-foreground">
                        {isRtl ? meta.ar : meta.en}
                      </h3>
                      <div className="mt-4">
                        {purchasable ? (
                          <Button
                            size="sm"
                            disabled={isCurrent || busyTier === tier || !status.enabled}
                            onClick={() => startCheckout(tier)}
                            className="w-full gap-2"
                            data-testid={`billing-checkout-${tier}`}
                          >
                            {busyTier === tier ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            {isCurrent
                              ? isRtl
                                ? "خطّتك الحالية"
                                : "Your current plan"
                              : isRtl
                                ? "ترقية"
                                : "Upgrade"}
                          </Button>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            {tier === "initiator" || tier === "verified_initiator"
                              ? isRtl
                                ? "خطّة مجانية"
                                : "Free tier"
                              : isRtl
                                ? "تواصل مع الفريق للترقية"
                                : "Contact team to upgrade"}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section>
              <div className="flex items-end justify-between mb-3">
                <div>
                  <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                    {isRtl ? "Stripe Connect (استلام التبرعات)" : "Stripe Connect (donation payouts)"}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    {isRtl
                      ? "اربط حساب البنك لاستلام التبرعات مباشرةً عبر Stripe Connect."
                      : "Link a bank account to receive donations directly via Stripe Connect."}
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-border/60 bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Banknote className="h-5 w-5 text-emerald-600" />
                    <div>
                      <div className="text-sm font-semibold text-foreground">
                        {status.stripeAccountId
                          ? isRtl
                            ? "حساب Connect متّصل"
                            : "Connect account linked"
                          : isRtl
                            ? "لم يتم ربط حساب بعد"
                            : "No account linked yet"}
                      </div>
                      {status.stripeAccountId && (
                        <div className="text-xs text-muted-foreground font-mono mt-0.5">{status.stripeAccountId}</div>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={connectBusy || !status.enabled}
                    onClick={startConnectOnboarding}
                    className="gap-2"
                    data-testid="billing-connect-onboard"
                  >
                    {connectBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5" />}
                    {status.stripeAccountId
                      ? isRtl
                        ? "متابعة الإعداد"
                        : "Continue onboarding"
                      : isRtl
                        ? "ابدأ إعداد Connect"
                        : "Start Connect onboarding"}
                  </Button>
                </div>
              </div>
            </section>
          </>
        )}
        </DataState>
      </div>
    </DashboardLayout>
  );
}
