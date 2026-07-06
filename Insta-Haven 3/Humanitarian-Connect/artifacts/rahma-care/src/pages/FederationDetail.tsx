import { useEffect, useRef, useState } from "react";
import { Link, useRoute } from "wouter";
import Navbar from "@/components/layout/Navbar";
import PageHeader from "@/components/layout/PageHeader";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import TierBadge, { type TierKey } from "@/components/TierBadge";
import { Network, Users2, Shield, Loader2, Plus, X } from "lucide-react";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function authHeaders(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

interface Member {
  memberId: string;
  role: string;
  joinedAt: string;
  organizationId: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  trustScore: number;
  subscriptionTier: TierKey;
  verificationStatus: string;
}

interface Federation {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  missionAr: string;
  missionEn: string;
  status: string;
}

interface MyOrg {
  slug: string;
  nameAr: string;
  nameEn: string;
  subscriptionTier: TierKey;
}

export default function FederationDetail() {
  const { isRtl } = useLanguage();
  const [, params] = useRoute<{ slug: string }>("/federations/:slug");
  const slug = params?.slug ?? "";
  const [fed, setFed] = useState<Federation | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [showJoin, setShowJoin] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${apiBase}/federations/${slug}`);
      if (!r.ok) {
        setFed(null);
        return;
      }
      const j = await r.json();
      setFed(j.federation);
      setMembers(j.members ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (slug) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
        <Navbar />
        <div
          className="flex-1 flex items-center justify-center text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
          <span className="sr-only">{isRtl ? "جارٍ التحميل…" : "Loading…"}</span>
        </div>
        <Footer />
      </div>
    );
  }
  if (!fed) {
    return (
      <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center px-4 text-center">
          <h1 className="text-xl font-semibold text-foreground mb-2">
            {isRtl ? "الاِتِّحاد غَير مَوجود" : "Federation not found"}
          </h1>
          <Button asChild variant="outline"><Link href="/federations">{isRtl ? "كُلّ الاِتِّحادات" : "All federations"}</Link></Button>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-5xl px-4 sm:px-6 py-12 sm:py-16">
          <PageHeader
            className="mb-4"
            crumbs={[
              { label: isRtl ? "الرئيسية" : "Home", href: "/" },
              { label: isRtl ? "الاتحادات" : "Federations", href: "/federations" },
              { label: isRtl ? fed.nameAr || fed.nameEn : fed.nameEn || fed.nameAr },
            ]}
          />
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Network className="h-5 w-5 text-primary" aria-hidden />
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">{isRtl ? "اِتِّحاد" : "Federation"}</span>
              </div>
              <h1 className="text-display-2 text-balance text-foreground max-w-3xl">
                {isRtl ? fed.nameAr || fed.nameEn : fed.nameEn || fed.nameAr}
              </h1>
              <p className="mt-3 text-base text-muted-foreground max-w-2xl leading-relaxed">
                {isRtl ? fed.missionAr || fed.missionEn : fed.missionEn || fed.missionAr}
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 text-xs">
              <span className="inline-flex items-center gap-1 text-foreground/80">
                <Users2 className="h-3.5 w-3.5" aria-hidden />
                {members.length} {isRtl ? "عُضو" : "members"}
              </span>
              {members.length > 0 && (
                <span className="inline-flex items-center gap-1 text-foreground/80">
                  <Shield className="h-3.5 w-3.5" aria-hidden />
                  {isRtl ? "ثِقة جَماعيّة:" : "Joint trust:"} {Math.round(members.reduce((a, m) => a + m.trustScore, 0) / members.length)}
                </span>
              )}
              <Button onClick={() => setShowJoin(true)} className="gap-1 mt-2" data-testid="federation-join">
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {isRtl ? "اِنضِمام" : "Join"}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-12">
        <div className="container mx-auto max-w-5xl">
          <h2 className="text-lg font-semibold text-foreground mb-4">
            {isRtl ? "المُنَظَّمات الأَعضاء" : "Member organizations"}
          </h2>
          {members.length === 0 ? (
            <div className="rounded-2xl border bg-card p-8 text-center text-muted-foreground text-sm">
              {isRtl ? "لا أَعضاء حاليًّا — كُن أَوَّل مَن يَنضَمّ." : "No members yet — be the first to join."}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {members.map((m) => (
                <Link
                  key={m.memberId}
                  href={`/orgs/${m.slug}`}
                  className="flex items-center justify-between gap-3 rounded-xl border bg-card p-4 hover:border-primary/30 transition"
                  data-testid={`federation-member-${m.slug}`}
                >
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-foreground truncate">
                      {isRtl ? m.nameAr || m.nameEn : m.nameEn || m.nameAr}
                    </h3>
                    <p className="text-xs text-muted-foreground">{m.role === "lead" ? (isRtl ? "قائِد" : "Lead") : (isRtl ? "عُضو" : "Member")}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <TierBadge tier={m.subscriptionTier} isRtl={isRtl} showIcon={false} />
                    <span className="text-xs font-semibold text-foreground">{m.trustScore}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>

      {showJoin && <JoinModal slug={fed.slug} onClose={() => setShowJoin(false)} onJoined={load} />}
      <Footer />
    </div>
  );
}

function JoinModal({ slug, onClose, onJoined }: { slug: string; onClose: () => void; onJoined: () => void }) {
  const { isRtl } = useLanguage();
  const [myOrgs, setMyOrgs] = useState<MyOrg[]>([]);
  const [orgSlug, setOrgSlug] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch(`${apiBase}/orgs/mine`, { headers: authHeaders() });
        if (r.status === 401) {
          setError(isRtl ? "تَحتاج إِلى تَسجيل الدُّخول أَوَّلًا." : "You must log in first.");
          return;
        }
        const j = await r.json();
        const orgs = (j.organizations ?? []) as MyOrg[];
        setMyOrgs(orgs);
        if (orgs.length > 0) setOrgSlug(orgs[0].slug);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Modal a11y: close on Escape and move focus into the dialog on open.
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    dialogRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const r = await fetch(`${apiBase}/federations/${slug}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ organizationSlug: orgSlug }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setError((isRtl ? j.messageAr : j.messageEn) || j.error || (isRtl ? "فَشَل" : "Failed"));
        return;
      }
      onJoined();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose} dir={isRtl ? "rtl" : "ltr"}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-fed-title"
        tabIndex={-1}
        className="bg-card border border-border rounded-2xl p-6 max-w-md w-full focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="join-fed-title" className="text-lg font-semibold text-foreground">{isRtl ? "اِنضَمّ إِلى الاِتِّحاد" : "Join federation"}</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="h-5 w-5" aria-hidden /></button>
        </div>
        {loading ? (
          <div className="py-6 text-center"><Loader2 className="h-5 w-5 animate-spin inline" /></div>
        ) : error && myOrgs.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-destructive">{error}</p>
            <Button asChild className="w-full"><Link href="/login">{isRtl ? "تَسجيل الدُّخول" : "Log in"}</Link></Button>
          </div>
        ) : myOrgs.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{isRtl ? "تَحتاج إِلى مُنَظَّمة بِمُستَوى «مَحَلِّيّ» أَو أَعلى." : "You need an organization at Local tier or higher."}</p>
            <Button asChild className="w-full"><Link href="/signup/org">{isRtl ? "تَسجيل مُنَظَّمة" : "Register an organization"}</Link></Button>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <label className="block">
              <span className="block text-xs font-medium text-foreground/80 mb-1">{isRtl ? "اِختَر المُنَظَّمة" : "Choose organization"}</span>
              <select value={orgSlug} onChange={(e) => setOrgSlug(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2">
                {myOrgs.map((o) => (<option key={o.slug} value={o.slug}>{isRtl ? o.nameAr || o.nameEn : o.nameEn || o.nameAr}</option>))}
              </select>
            </label>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button onClick={submit} disabled={submitting || !orgSlug} className="w-full" data-testid="join-submit">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : isRtl ? "تَأكيد الاِنضِمام" : "Confirm join"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
