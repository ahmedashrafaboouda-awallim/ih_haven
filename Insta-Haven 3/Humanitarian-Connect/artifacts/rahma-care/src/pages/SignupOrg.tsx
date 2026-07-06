import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import TierBadge, { type TierKey } from "@/components/TierBadge";
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Building2,
  Shield,
} from "lucide-react";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function authHeaders(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const ORG_TYPES = [
  { key: "ngo", ar: "مُنَظَّمة غَير حُكوميّة", en: "NGO" },
  { key: "hospital", ar: "مُستَشفى", en: "Hospital" },
  { key: "clinic", ar: "عِيادة", en: "Clinic" },
  { key: "charity", ar: "جَمعيّة خَيريّة", en: "Charity" },
  { key: "government", ar: "جِهة حُكوميّة", en: "Government" },
  { key: "un_body", ar: "هَيئة أُمَميّة", en: "UN body" },
  { key: "community_kitchen", ar: "تَكيّة / مَطبَخ مُجتَمَعيّ", en: "Community kitchen" },
  { key: "shelter", ar: "مَأوى / مَلجَأ", en: "Shelter" },
  { key: "logistics", ar: "خِدمات لوجستيّة", en: "Logistics" },
  { key: "other", ar: "أُخرى", en: "Other" },
];

export default function SignupOrg() {
  const { isRtl } = useLanguage();
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(1);
  const [authChecked, setAuthChecked] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdSlug, setCreatedSlug] = useState<string | null>(null);

  const [form, setForm] = useState({
    tier: "initiator" as TierKey,
    slug: "",
    nameAr: "",
    nameEn: "",
    type: "ngo",
    descriptionAr: "",
    descriptionEn: "",
    contactEmail: "",
    websiteUrl: "",
    acceptTos: false,
  });

  useEffect(() => {
    (async () => {
      const r = await fetch(`${apiBase}/auth/me`, { headers: authHeaders() });
      setAuthed(r.ok);
      if (r.ok) {
        try {
          const j = await r.json();
          if (j.user?.email && !form.contactEmail) {
            setForm((f) => ({ ...f, contactEmail: j.user.email }));
          }
        } catch {
          /* noop */
        }
      }
      setAuthChecked(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const r = await fetch(`${apiBase}/orgs/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          slug: form.slug,
          nameAr: form.nameAr,
          nameEn: form.nameEn,
          type: form.type,
          descriptionAr: form.descriptionAr,
          descriptionEn: form.descriptionEn,
          contactEmail: form.contactEmail,
          websiteUrl: form.websiteUrl || undefined,
          tier: form.tier,
          acceptTos: form.acceptTos,
        }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setError(
          (isRtl ? j.messageAr : j.messageEn) ||
            j.error ||
            (isRtl ? "فَشَل التَّسجيل" : "Signup failed"),
        );
        return;
      }
      const j = await r.json();
      setCreatedSlug(j.organization?.slug || form.slug);
      setStep(4);
    } finally {
      setSubmitting(false);
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
        <Navbar />
        <div className="flex-1 flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        <Footer />
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
        <Navbar />
        <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-16 flex items-center">
          <div className="max-w-md mx-auto rounded-2xl border bg-card p-8 text-center">
            <Building2 className="h-10 w-10 text-primary mx-auto mb-3" aria-hidden />
            <h1 className="text-xl font-semibold text-foreground mb-2">
              {isRtl ? "تَحتاج إِلى حِساب أَوَّلًا" : "You need an account first"}
            </h1>
            <p className="text-sm text-muted-foreground mb-5">
              {isRtl
                ? "تَسجيل المُنَظَّمة يَتَطَلَّب حِسابًا شَخصيًّا. سَجِّل دُخولَك أَو أَنشِئ حِسابًا، ثُمَّ عُد إِلى هُنا."
                : "Registering an organization requires a personal account. Log in or create one, then come back here."}
            </p>
            <div className="flex gap-2 justify-center">
              <Button asChild><Link href="/login?next=/signup/org">{isRtl ? "تَسجيل الدُّخول" : "Log in"}</Link></Button>
              <Button asChild variant="outline"><Link href="/register">{isRtl ? "حِساب جَديد" : "Create account"}</Link></Button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-14">
        <div className="container mx-auto max-w-2xl">
          {/* Steps */}
          <div className="flex items-center justify-between mb-8">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="flex items-center flex-1 last:flex-none">
                <div
                  className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold border ${
                    step >= n
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border"
                  }`}
                  data-testid={`signup-step-${n}`}
                >
                  {n}
                </div>
                {n < 4 && (
                  <div className={`flex-1 h-0.5 mx-2 ${step > n ? "bg-primary" : "bg-border"}`} />
                )}
              </div>
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                {isRtl ? "تَسجيل مُنَظَّمة" : "Register organization"}
              </span>
              <h1 className="text-3xl font-bold text-foreground leading-tight">
                {isRtl ? "اِبدَأ في خَمس دَقائِق." : "Get started in five minutes."}
              </h1>
              <p className="text-base text-muted-foreground leading-relaxed">
                {isRtl
                  ? "اِختَر مُستَوى البِداية. يُمكِنُك التَّرقية لاحِقًا في أَيّ وَقت مِن لَوحة تَحَكُّم المُنَظَّمة."
                  : "Pick a starting tier. You can upgrade later anytime from your organization admin."}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["initiator", "verified_initiator"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setForm({ ...form, tier: t })}
                    className={`text-start rounded-2xl border bg-card p-5 transition hover:border-primary/40 ${
                      form.tier === t ? "border-primary ring-1 ring-primary/30" : ""
                    }`}
                    data-testid={`signup-tier-${t}`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <TierBadge tier={t} isRtl={isRtl} showIcon={false} />
                      {form.tier === t && <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />}
                    </div>
                    <p className="text-sm text-foreground/80">
                      {t === "initiator"
                        ? isRtl
                          ? "مَجّانًا — لِتَجريب المَنَصّة وَنَشر صَفحة عامّة."
                          : "Free — try the platform and publish a public page."
                        : isRtl
                        ? "بِشارة تَحَقُّق يَدَويّة وَأَدَواتٍ أَكثَر."
                        : "Manual verification badge and richer tooling."}
                    </p>
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {isRtl ? "تُريد مُستَوى أَعلى؟" : "Want a higher tier?"}{" "}
                <Link href="/pricing" className="text-primary hover:underline">{isRtl ? "اِفتَح خِطَط الاِشتِراك" : "Open subscription tiers"}</Link>
              </p>
              <div className="flex justify-end pt-2">
                <Button onClick={() => setStep(2)} className="gap-1" data-testid="signup-next-1">
                  {isRtl ? "التّالي" : "Next"}
                  <ArrowRight className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-foreground">{isRtl ? "بَيانات أَساسيّة" : "Basic info"}</h1>
              <Field label={isRtl ? "المُعَرِّف العَلَنيّ (slug)" : "Public slug"} hint={isRtl ? "أَحرُف صَغيرة وَأَرقام وَ-" : "lowercase letters, digits, and -"}>
                <input
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
                  placeholder="rahma-foundation"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2"
                  data-testid="signup-slug"
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={isRtl ? "الاِسم بِالعَرَبيّة" : "Name in Arabic"}>
                  <input value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-2" data-testid="signup-name-ar" />
                </Field>
                <Field label={isRtl ? "الاِسم بِالإِنجليزيّة" : "Name in English"}>
                  <input value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-2" data-testid="signup-name-en" />
                </Field>
              </div>
              <Field label={isRtl ? "نَوع المُنَظَّمة" : "Organization type"}>
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-2">
                  {ORG_TYPES.map((t) => (<option key={t.key} value={t.key}>{isRtl ? t.ar : t.en}</option>))}
                </select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={isRtl ? "وَصف قَصير (عَرَبيّ)" : "Short description (Arabic)"}>
                  <textarea value={form.descriptionAr} onChange={(e) => setForm({ ...form, descriptionAr: e.target.value })} rows={2} className="w-full rounded-lg border border-border bg-background px-3 py-2" />
                </Field>
                <Field label={isRtl ? "وَصف قَصير (إِنجليزيّ)" : "Short description (English)"}>
                  <textarea value={form.descriptionEn} onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })} rows={2} className="w-full rounded-lg border border-border bg-background px-3 py-2" />
                </Field>
              </div>
              <Field label={isRtl ? "البَريد الإِلِكترونيّ لِلتَّواصُل" : "Contact email"}>
                <input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-2" data-testid="signup-email" />
              </Field>
              <Field label={isRtl ? "المَوقع الإِلِكترونيّ (اِختياريّ)" : "Website (optional)"}>
                <input type="url" value={form.websiteUrl} onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })} placeholder="https://" className="w-full rounded-lg border border-border bg-background px-3 py-2" />
              </Field>
              <div className="flex justify-between pt-2">
                <Button variant="outline" onClick={() => setStep(1)} className="gap-1">
                  <ArrowLeft className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                  {isRtl ? "العَودة" : "Back"}
                </Button>
                <Button
                  onClick={() => setStep(3)}
                  className="gap-1"
                  disabled={!form.slug || form.slug.length < 3 || !form.nameAr || !form.nameEn || !form.contactEmail}
                  data-testid="signup-next-2"
                >
                  {isRtl ? "مُراجَعة" : "Review"}
                  <ArrowRight className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-foreground">{isRtl ? "مُراجَعة وَتَأكيد" : "Review & confirm"}</h1>
              <div className="rounded-2xl border bg-card p-5 space-y-2 text-sm">
                <Row label={isRtl ? "المُستَوى" : "Tier"}><TierBadge tier={form.tier} isRtl={isRtl} showIcon={false} /></Row>
                <Row label={isRtl ? "المُعَرِّف" : "Slug"}><code className="text-xs">{form.slug}</code></Row>
                <Row label={isRtl ? "الاِسم" : "Name"}>{isRtl ? form.nameAr : form.nameEn}</Row>
                <Row label={isRtl ? "النَّوع" : "Type"}>{ORG_TYPES.find((t) => t.key === form.type)?.[isRtl ? "ar" : "en"]}</Row>
                <Row label={isRtl ? "البَريد" : "Email"}>{form.contactEmail}</Row>
                {form.websiteUrl && <Row label={isRtl ? "المَوقع" : "Website"}>{form.websiteUrl}</Row>}
              </div>
              <label className="flex items-start gap-2 text-sm text-foreground/80">
                <input type="checkbox" checked={form.acceptTos} onChange={(e) => setForm({ ...form, acceptTos: e.target.checked })} className="mt-1" data-testid="signup-tos" />
                <span>
                  {isRtl
                    ? "أُوافِق عَلى نَشر صَفحة المُنَظَّمة لِلعامَّة، وَأَن تَخضَع لِلتَّحَقُّق وَالسِّجِلّ العامّ."
                    : "I agree my organization page will be public and subject to verification and the public ledger."}
                </span>
              </label>
              {error && <p className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg p-3">{error}</p>}
              <div className="flex justify-between pt-2">
                <Button variant="outline" onClick={() => setStep(2)} className="gap-1">
                  <ArrowLeft className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                  {isRtl ? "العَودة" : "Back"}
                </Button>
                <Button onClick={submit} disabled={!form.acceptTos || submitting} className="gap-1" data-testid="signup-submit">
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : (isRtl ? "تَسجيل المُنَظَّمة" : "Register organization")}
                </Button>
              </div>
            </div>
          )}

          {step === 4 && createdSlug && (
            <div className="text-center space-y-4 py-6">
              <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary mx-auto">
                <CheckCircle2 className="h-8 w-8" aria-hidden />
              </div>
              <h1 className="text-2xl font-bold text-foreground">
                {isRtl ? "أَهلًا بِكُم في رَحمة." : "Welcome to BuildersPalestine."}
              </h1>
              <p className="text-base text-muted-foreground max-w-md mx-auto leading-relaxed">
                {isRtl
                  ? "تَمَّ إِنشاء صَفحة مُنَظَّمَتِكَ. ستَخضَع لِلتَّحَقُّق اليَدَويّ خِلال أَيّام عَمَل قَليلة."
                  : "Your organization page is created. It will go through manual verification within a few business days."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button asChild data-testid="signup-cta-org"><Link href={`/orgs/${createdSlug}`}><Building2 className="h-4 w-4 me-1" aria-hidden />{isRtl ? "اِفتَح صَفحة المُنَظَّمة" : "Open organization page"}</Link></Button>
                <Button asChild variant="outline"><Link href={`/org/${createdSlug}/admin/billing`}><Shield className="h-4 w-4 me-1" aria-hidden />{isRtl ? "إِدارة الاِشتِراك" : "Manage subscription"}</Link></Button>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-foreground/80 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-muted-foreground mt-1">{hint}</span>}
    </label>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-foreground font-medium">{children}</span>
    </div>
  );
}
