import React from "react";
import { Link, useRoute } from "wouter";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Building2,
  CheckCircle2,
  AlertTriangle,
  Heart,
  ArrowRight,
} from "lucide-react";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

type OrgPublic = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  logoUrl?: string | null;
  donationUrl?: string | null;
  websiteUrl?: string | null;
  isActive: boolean;
};

const GOVERNORATES = [
  "North Gaza",
  "Gaza City",
  "Central Gaza",
  "Khan Yunis",
  "Rafah",
];

const NEED_TYPES = [
  { v: "food", ar: "طعام", en: "Food" },
  { v: "water", ar: "ماء", en: "Water" },
  { v: "shelter", ar: "مأوى", en: "Shelter" },
  { v: "medical", ar: "رعاية طبيّة", en: "Medical" },
  { v: "cash", ar: "نقد", en: "Cash" },
  { v: "hygiene", ar: "نظافة", en: "Hygiene" },
  { v: "baby_supplies", ar: "احتياجات أطفال", en: "Baby supplies" },
  { v: "psychosocial", ar: "دعم نفسي", en: "Psychosocial" },
];

const URGENCY_LEVELS = [
  { v: "critical", ar: "حرجة جدّاً", en: "Critical" },
  { v: "high", ar: "عالية", en: "High" },
  { v: "medium", ar: "متوسطة", en: "Medium" },
  { v: "low", ar: "منخفضة", en: "Low" },
];

export default function OrgIntake({ customSlug, params: routeParams }: { customSlug?: string; params?: { slug?: string } }) {
  const [, params] = useRoute<{ slug: string }>("/r/:slug");
  const slug = customSlug || routeParams?.slug || params?.slug || "";
  const { isRtl } = useLanguage();

  const [org, setOrg] = React.useState<OrgPublic | null>(null);
  const [loadingOrg, setLoadingOrg] = React.useState(true);
  const [orgError, setOrgError] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
    fullName: "",
    phone: "",
    governorate: "",
    area: "",
    familySize: 1,
    childrenCount: 0,
    elderlyCount: 0,
    disabilityCount: 0,
    urgencyLevel: "medium",
    needTypes: [] as string[],
    description: "",
    hasPregnancy: false,
    hasChronicIllness: false,
    consentGiven: false,
  });
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<{
    trackingCode: string;
    orgName: string;
  } | null>(null);

  React.useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoadingOrg(true);
    fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (cancelled) return;
        if (r.status === 404) {
          setOrgError(
            isRtl ? "هذه المنظمة غير موجودة." : "Organization not found.",
          );
          return;
        }
        if (!r.ok) throw new Error("load failed");
        const data = await r.json();
        setOrg(data.organization);
      })
      .catch(() => {
        if (!cancelled)
          setOrgError(
            isRtl ? "تعذّر تحميل بيانات المنظمة." : "Failed to load organization.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoadingOrg(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, isRtl]);

  const orgName = org ? (isRtl ? org.nameAr || org.nameEn : org.nameEn || org.nameAr) : "";
  const orgDesc = org
    ? isRtl
      ? org.descriptionAr || org.descriptionEn
      : org.descriptionEn || org.descriptionAr
    : "";

  const toggleNeed = (v: string) => {
    setForm((p) => ({
      ...p,
      needTypes: p.needTypes.includes(v)
        ? p.needTypes.filter((x) => x !== v)
        : [...p.needTypes, v],
    }));
  };

  const canSubmit =
    form.fullName.trim().length >= 2 &&
    form.phone.trim().length >= 4 &&
    form.governorate &&
    form.area.trim().length >= 1 &&
    form.needTypes.length > 0 &&
    form.description.trim().length >= 5 &&
    form.consentGiven &&
    !submitting;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !org) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const r = await fetch(
        `${apiBase}/orgs/${encodeURIComponent(slug)}/intake`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: form.fullName.trim(),
            phone: form.phone.trim(),
            governorate: form.governorate,
            area: form.area.trim(),
            familySize: Number(form.familySize) || 1,
            childrenCount: Number(form.childrenCount) || 0,
            elderlyCount: Number(form.elderlyCount) || 0,
            disabilityCount: Number(form.disabilityCount) || 0,
            urgencyLevel: form.urgencyLevel,
            needTypes: form.needTypes,
            description: form.description.trim(),
            contactMethod: "phone",
            hasPregnancy: form.hasPregnancy,
            hasChronicIllness: form.hasChronicIllness,
            consentGiven: true,
          }),
        },
      );
      if (r.status === 429) {
        setSubmitError(
          isRtl
            ? "محاولات كثيرة من هذا الجهاز. يُرجى المحاولة بعد ساعة."
            : "Too many submissions from this device. Please try again in an hour.",
        );
        return;
      }
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        setSubmitError(
          (data && (data.error || data.message)) ||
            (isRtl ? "تعذّر الإرسال." : "Submission failed."),
        );
        return;
      }
      const data = await r.json();
      setSuccess({
        trackingCode: data.trackingCode,
        orgName,
      });
    } catch {
      setSubmitError(isRtl ? "تعذّر الإرسال." : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <main id="main-content" className="min-h-screen bg-background">
        <div className="max-w-2xl mx-auto px-4 py-10">
          {loadingOrg && (
            <div className="rounded-xl border border-border/60 bg-card p-12 text-center text-sm text-muted-foreground">
              {isRtl ? "جارٍ التحميل…" : "Loading…"}
            </div>
          )}

          {!loadingOrg && orgError && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-10 text-center">
              <AlertTriangle className="h-10 w-10 text-rose-500 mx-auto mb-3" />
              <h1 className="text-xl font-display font-semibold text-foreground">
                {orgError}
              </h1>
              <Link href="/" className="inline-block mt-4">
                <Button variant="outline" size="sm">
                  {isRtl ? "العودة للصفحة الرئيسية" : "Back to home"}
                </Button>
              </Link>
            </div>
          )}

          {org && success && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-8 text-center">
              <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto mb-3" />
              <h1 className="text-xl font-display font-semibold text-foreground mb-2">
                {isRtl ? "تمّ استلام الطلب." : "Your request was received."}
              </h1>
              <p className="text-sm text-muted-foreground mb-4">
                {isRtl
                  ? `تمّ تحويل طلبك إلى ${success.orgName}. سيتواصل معك فريقها متى ما أمكن.`
                  : `Your request has been routed to ${success.orgName}. Their team will be in touch when possible.`}
              </p>
              <div
                className="rounded-lg bg-background border border-border/60 p-4 inline-block mb-4"
                data-testid="tracking-code"
              >
                <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
                  {isRtl ? "رقم تَتبُّع طَلبك" : "Your tracking code"}
                </div>
                <div className="font-mono text-lg font-semibold text-foreground">
                  {success.trackingCode}
                </div>
              </div>
              <p className="text-xs text-muted-foreground mb-4">
                {isRtl
                  ? "احفظ هذا الرقم. تستطيع متابعة حالتك في صفحة التتبّع."
                  : "Save this code. You can follow your case status on the tracking page."}
              </p>
              <Link href={`/track/${success.trackingCode}`}>
                <Button size="sm" className="gap-2">
                  {isRtl ? "تابع حالتك" : "Track your case"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          )}

          {org && !success && (
            <>
              {/* Org header */}
              <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-primary/8 via-background to-amber-500/5 p-6 mb-6">
                <div className="flex items-start gap-4">
                  {org.logoUrl ? (
                    <img
                      src={org.logoUrl}
                      alt=""
                      className="h-14 w-14 rounded-xl object-cover bg-muted shrink-0"
                    />
                  ) : (
                    <div className="h-14 w-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Building2 className="h-7 w-7" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground/80 font-semibold mb-1">
                      {isRtl ? "تَسجيل لدى" : "Registering with"}
                    </div>
                    <h1 className="text-display-2 text-balance text-foreground">
                      {orgName}
                    </h1>
                    {orgDesc && (
                      <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                        {orgDesc}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-3 mt-3">
                      {org.websiteUrl && (
                        <a
                          href={org.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-primary hover:underline"
                        >
                          {isRtl ? "موقع المنظمة" : "Organization site"}
                        </a>
                      )}
                      {org.donationUrl && (
                        <a
                          href={org.donationUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          <Heart className="h-3 w-3" />
                          {isRtl ? "تَبرَّع لهذه المنظمة" : "Donate to this organization"}
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Honest disclosure */}
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 mb-6 text-xs text-foreground/80 leading-relaxed">
                {isRtl
                  ? "هذا نَموذج تَسجيل عام. بياناتكِ تُحفَظ على خوادمنا وتُرسَل مباشرةً إلى فَريق هذه المنظمة. لن نَنشر اسمكِ أو رقمكِ علناً، لكنّ موظَّفي المنظمة المُخوَّلين سَيرونها."
                  : "This is a public intake form. Your data is stored on our servers and routed directly to this organization's team. Your name and phone will not be shown publicly, but authorized members of this organization will see them."}
              </div>

              <form onSubmit={submit} className="space-y-5" data-testid="org-intake-form">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="fullName">
                      {isRtl ? "الاسم الكامل" : "Full name"} *
                    </Label>
                    <Input
                      id="fullName"
                      data-testid="input-fullName"
                      value={form.fullName}
                      onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                      required
                      maxLength={255}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">
                      {isRtl ? "رقم الهاتف" : "Phone"} *
                    </Label>
                    <Input
                      id="phone"
                      data-testid="input-phone"
                      value={form.phone}
                      onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                      required
                      maxLength={50}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="governorate">
                      {isRtl ? "المحافظة" : "Governorate"} *
                    </Label>
                    <select
                      id="governorate"
                      data-testid="select-governorate"
                      value={form.governorate}
                      onChange={(e) => setForm((p) => ({ ...p, governorate: e.target.value }))}
                      required
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="">{isRtl ? "اختر…" : "Select…"}</option>
                      {GOVERNORATES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="area">
                      {isRtl ? "الحيّ / المنطقة" : "Area / neighborhood"} *
                    </Label>
                    <Input
                      id="area"
                      data-testid="input-area"
                      value={form.area}
                      onChange={(e) => setForm((p) => ({ ...p, area: e.target.value }))}
                      required
                      maxLength={255}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { k: "familySize", ar: "حجم الأسرة", en: "Family size", min: 1 },
                    { k: "childrenCount", ar: "عدد الأطفال", en: "Children", min: 0 },
                    { k: "elderlyCount", ar: "عدد كبار السنّ", en: "Elderly", min: 0 },
                    { k: "disabilityCount", ar: "ذوو إعاقة", en: "Disability", min: 0 },
                  ].map((f) => (
                    <div key={f.k} className="space-y-1.5">
                      <Label htmlFor={f.k} className="text-xs">
                        {isRtl ? f.ar : f.en}
                      </Label>
                      <Input
                        id={f.k}
                        data-testid={`input-${f.k}`}
                        type="number"
                        min={f.min}
                        max={50}
                        value={(form as Record<string, unknown>)[f.k] as number}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            [f.k]: Math.max(f.min, Math.min(50, Number(e.target.value) || f.min)),
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <Label>
                    {isRtl ? "نوع الاحتياج" : "Needs"} *
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {NEED_TYPES.map((n) => {
                      const on = form.needTypes.includes(n.v);
                      return (
                        <button
                          type="button"
                          key={n.v}
                          data-testid={`need-${n.v}`}
                          onClick={() => toggleNeed(n.v)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                            on
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-foreground border-border hover:bg-muted"
                          }`}
                        >
                          {isRtl ? n.ar : n.en}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="urgencyLevel">
                    {isRtl ? "درجة الإلحاح" : "Urgency"} *
                  </Label>
                  <select
                    id="urgencyLevel"
                    data-testid="select-urgency"
                    value={form.urgencyLevel}
                    onChange={(e) => setForm((p) => ({ ...p, urgencyLevel: e.target.value }))}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {URGENCY_LEVELS.map((u) => (
                      <option key={u.v} value={u.v}>
                        {isRtl ? u.ar : u.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="description">
                    {isRtl ? "وَصف موجز للوضع" : "Brief description"} *
                  </Label>
                  <Textarea
                    id="description"
                    data-testid="input-description"
                    value={form.description}
                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                    rows={4}
                    minLength={5}
                    maxLength={5000}
                    required
                  />
                </div>

                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      data-testid="check-pregnancy"
                      checked={form.hasPregnancy}
                      onCheckedChange={(v) =>
                        setForm((p) => ({ ...p, hasPregnancy: v === true }))
                      }
                    />
                    {isRtl ? "يوجد حَمل في الأسرة" : "Pregnancy in household"}
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      data-testid="check-chronic"
                      checked={form.hasChronicIllness}
                      onCheckedChange={(v) =>
                        setForm((p) => ({ ...p, hasChronicIllness: v === true }))
                      }
                    />
                    {isRtl ? "يوجد مرض مُزمن" : "Chronic illness in household"}
                  </label>
                </div>

                <label className="flex items-start gap-2 text-sm rounded-lg border border-border/60 p-3 bg-muted/20">
                  <Checkbox
                    data-testid="check-consent"
                    checked={form.consentGiven}
                    onCheckedChange={(v) =>
                      setForm((p) => ({ ...p, consentGiven: v === true }))
                    }
                    className="mt-0.5"
                  />
                  <span className="leading-relaxed">
                    {isRtl
                      ? `أُوافق على مُشاركة هذه البيانات مع ${orgName} لمعالجة طَلبي.`
                      : `I consent to sharing this data with ${orgName} for the purpose of processing my request.`}
                  </span>
                </label>

                {submitError && (
                  <div
                    className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 text-sm text-rose-700 dark:text-rose-400"
                    data-testid="submit-error"
                  >
                    {submitError}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={!canSubmit}
                  className="w-full gap-2"
                  data-testid="submit-intake"
                >
                  {submitting
                    ? isRtl ? "جارٍ الإرسال…" : "Submitting…"
                    : isRtl ? "أَرسِل الطَلب" : "Submit request"}
                  {!submitting && <ArrowRight className="h-4 w-4" />}
                </Button>
              </form>
            </>
          )}
        </div>
      </main>
    </>
  );
}
