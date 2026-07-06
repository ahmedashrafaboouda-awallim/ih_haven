import React from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import {
  Building2,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  Crown,
  Plus,
} from "lucide-react";

type Organization = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  type: string;
  verificationStatus: string;
};

type Membership = {
  organization: Organization;
  membership: {
    id: string;
    orgRole: string;
    joinedAt: string;
    title: string | null;
  };
};

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const ORG_TYPE_LABELS: Record<string, { en: string; ar: string }> = {
  ngo: { en: "NGO", ar: "منظمة غير حكومية" },
  hospital: { en: "Hospital", ar: "مستشفى" },
  clinic: { en: "Clinic", ar: "عيادة" },
  charity: { en: "Charity", ar: "جمعية خيرية" },
  government: { en: "Government", ar: "جهة حكومية" },
  un_body: { en: "UN Body", ar: "هيئة أممية" },
  community_kitchen: { en: "Community Kitchen", ar: "تكية مجتمعية" },
  shelter: { en: "Shelter", ar: "مأوى" },
  logistics: { en: "Logistics", ar: "خدمات لوجستية" },
  other: { en: "Other", ar: "أخرى" },
};

const ORG_ROLE_LABELS: Record<string, { en: string; ar: string }> = {
  org_admin: { en: "Org Admin", ar: "مدير المنظمة" },
  coordinator: { en: "Coordinator", ar: "منسّق" },
  accountant: { en: "Accountant", ar: "محاسب" },
  auditor: { en: "Auditor", ar: "مدقّق" },
  field_responder: { en: "Field Responder", ar: "مستجيب ميداني" },
  media_officer: { en: "Media Officer", ar: "مسؤول إعلامي" },
  viewer: { en: "Viewer", ar: "مُشاهد" },
};

export default function MyOrgs() {
  const { isRtl } = useLanguage();
  const [memberships, setMemberships] = React.useState<Membership[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`${apiBase}/orgs/mine`, { headers: getAuthHeader() })
      .then(async (r) => {
        if (cancelled) return;
        if (!r.ok) throw new Error("load failed");
        const data = await r.json();
        setMemberships(data.memberships ?? []);
      })
      .catch(() => {
        if (!cancelled) setError(isRtl ? "تعذّر التحميل" : "Failed to load");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isRtl]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="page-hero bg-gradient-to-br from-primary/8 via-background to-amber-500/5 p-6 border border-border/60 rounded-2xl">
          <div className="page-hero-content">
            <div className="page-hero-icon-container">
              <Building2 className="page-hero-icon" />
            </div>
            <div>
              <h1 className="page-hero-title">
                {isRtl ? "مُنظَّماتي" : "My Organizations"}
              </h1>
              <p className="page-hero-subtitle">
                {isRtl
                  ? "كل المنظمات التي أنت عضو فيها. ادخل إلى لوحة كل منظمة لإدارة الفريق والحالات."
                  : "Every organization you belong to. Enter each org's dashboard to manage team and cases."}
              </p>
            </div>
          </div>
        </div>

        {loading && (
          <div className="rc-spinner-container">
            <div className="rc-spinner" />
            <p className="rc-spinner-text">{isRtl ? "جارٍ التحميل…" : "Loading…"}</p>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {!loading && !error && memberships.length === 0 && (
          <div className="rc-empty-container border border-dashed rounded-2xl bg-muted/10 p-12">
            <div className="rc-empty-icon-container">
              <Building2 className="rc-empty-icon" />
            </div>
            <h3 className="rc-empty-title">
              {isRtl ? "لست عضواً في أي منظمة بعد" : "Not a member of any organization yet"}
            </h3>
            <p className="rc-empty-description mx-auto mt-2">
              {isRtl
                ? "اطلب من المدير العام إضافتك لمنظمة موجودة، أو سجّل منظمتك من صفحة التسجيل."
                : "Ask a super admin to add you to an existing organization, or register a new one via the sign-up flow."}
            </p>
            <Link href="/register" className="inline-block mt-4">
              <Button size="sm" className="gap-1 h-8">
                <Plus className="h-3.5 w-3.5" />
                {isRtl ? "سجّل منظمة" : "Register an org"}
              </Button>
            </Link>
          </div>
        )}

        {!loading && memberships.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {memberships.map(({ organization: org, membership: m }) => {
              const name = isRtl ? org.nameAr || org.nameEn : org.nameEn || org.nameAr;
              const typeLabel = ORG_TYPE_LABELS[org.type] ?? ORG_TYPE_LABELS.other;
              const roleLabel = ORG_ROLE_LABELS[m.orgRole] ?? ORG_ROLE_LABELS.viewer;
              const verified = org.verificationStatus === "verified";
              return (
                <Link
                  key={org.id}
                  href={`/org/${org.slug}/admin`}
                  data-testid={`my-org-${org.slug}`}
                  className="group rounded-xl border border-border/60 bg-card hover:border-primary/40 hover:shadow-md transition-all p-5"
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Building2 className="h-6 w-6" />
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      {verified ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-medium">
                          <ShieldCheck className="h-3 w-3" />
                          {isRtl ? "موثّقة" : "Verified"}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10.5px] font-medium">
                          <ShieldAlert className="h-3 w-3" />
                          {isRtl ? "قيد المراجعة" : "Pending"}
                        </span>
                      )}
                      <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
                        {isRtl ? typeLabel.ar : typeLabel.en}
                      </span>
                    </div>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-foreground group-hover:text-primary transition-colors">
                    {name}
                  </h3>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      {m.orgRole === "org_admin" && <Crown className="h-3 w-3 text-amber-500" />}
                      {isRtl ? "دورك: " : "Your role: "}
                      <span className="font-medium text-foreground">
                        {isRtl ? roleLabel.ar : roleLabel.en}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-primary group-hover:gap-2 transition-all">
                      {isRtl ? "افتح" : "Open"}
                      <ArrowRight className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
