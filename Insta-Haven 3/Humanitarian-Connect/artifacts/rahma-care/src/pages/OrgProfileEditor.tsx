import React from "react";
import { Link, useRoute } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import {
  Building2,
  AlertTriangle,
  Save,
  ExternalLink,
  X,
  Plus,
  ArrowLeft,
} from "lucide-react";

type Organization = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  type: string;
  verificationStatus: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  websiteUrl?: string | null;
  donationUrl?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  socialLinks?: string | null;
  coverageAreas?: string | null;
  servicesOffered?: string | null;
};

type Member = {
  id: string;
  userId: string;
  orgRole: string;
  status: string;
};

type Me = { id: string; role: string; email?: string; name?: string };

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function parseListField(v: string | null | undefined): string[] {
  if (!v) return [];
  const trimmed = v.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x).trim()).filter(Boolean);
    } catch {
      // fallback
    }
  }
  return trimmed.split(",").map((s) => s.trim()).filter(Boolean);
}

function parseSocialLinks(v: string | null | undefined): Record<string, string> {
  if (!v) return {};
  const trimmed = v.trim();
  if (!trimmed) return {};
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") {
        const out: Record<string, string> = {};
        for (const [k, val] of Object.entries(parsed)) {
          if (typeof val === "string") out[k] = val;
        }
        return out;
      }
    } catch {
      // ignore
    }
  }
  return {};
}

const SOCIAL_KEYS = ["twitter", "facebook", "instagram", "telegram"] as const;

type ChipInputProps = {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  testId?: string;
};

function ChipInput({ values, onChange, placeholder, testId }: ChipInputProps) {
  const [draft, setDraft] = React.useState("");
  function add() {
    const v = draft.trim();
    if (!v) return;
    if (values.includes(v)) {
      setDraft("");
      return;
    }
    onChange([...values, v]);
    setDraft("");
  }
  function remove(i: number) {
    onChange(values.filter((_, idx) => idx !== i));
  }
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {values.map((v, i) => (
          <span
            key={`${v}-${i}`}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium"
          >
            {v}
            <button
              type="button"
              onClick={() => remove(i)}
              className="hover:bg-primary/20 rounded-full p-0.5"
              aria-label="Remove"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
          data-testid={testId}
        />
        <Button type="button" variant="outline" size="sm" onClick={add} className="gap-1">
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export default function OrgProfileEditor() {
  const [, params] = useRoute<{ slug: string }>("/org/:slug/admin/profile");
  const slug = params?.slug ?? "";
  const { isRtl } = useLanguage();

  const [org, setOrg] = React.useState<Organization | null>(null);
  const [me, setMe] = React.useState<Me | null>(null);
  const [members, setMembers] = React.useState<Member[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [forbidden, setForbidden] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [savedAt, setSavedAt] = React.useState<number | null>(null);

  // Form state
  const [nameAr, setNameAr] = React.useState("");
  const [nameEn, setNameEn] = React.useState("");
  const [descriptionAr, setDescriptionAr] = React.useState("");
  const [descriptionEn, setDescriptionEn] = React.useState("");
  const [logoUrl, setLogoUrl] = React.useState("");
  const [coverUrl, setCoverUrl] = React.useState("");
  const [websiteUrl, setWebsiteUrl] = React.useState("");
  const [donationUrl, setDonationUrl] = React.useState("");
  const [contactEmail, setContactEmail] = React.useState("");
  const [contactPhone, setContactPhone] = React.useState("");
  const [services, setServices] = React.useState<string[]>([]);
  const [coverage, setCoverage] = React.useState<string[]>([]);
  const [social, setSocial] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setForbidden(false);

    const headers = getAuthHeader();

    Promise.all([
      fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}`),
      fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/members`, { headers }),
      fetch(`${apiBase}/auth/me`, { headers }),
    ])
      .then(async ([orgR, memR, meR]) => {
        if (cancelled) return;
        if (orgR.status === 404) {
          setError(isRtl ? "المنظمة غير موجودة" : "Organization not found");
          return;
        }
        if (memR.status === 401 || meR.status === 401) {
          setForbidden(true);
          setError(isRtl ? "يجب تسجيل الدخول" : "Sign in required");
          return;
        }
        if (memR.status === 403) {
          setForbidden(true);
          setError(isRtl ? "ليس لديك صلاحية الوصول" : "You do not have permission");
          return;
        }
        if (!orgR.ok || !memR.ok) throw new Error("load failed");
        const orgData = await orgR.json();
        const memData = await memR.json();
        const meData = meR.ok ? await meR.json() : null;

        const o: Organization = orgData.organization;
        const meUser: Me | null = meData
          ? { id: meData.id, role: meData.role, email: meData.email, name: meData.name }
          : null;
        setOrg(o);
        setMe(meUser);
        setMembers(memData.members ?? []);

        // Gating: super_admin or org_admin of THIS org
        const isSuper = meUser?.role === "super_admin";
        const isOrgAdmin = (memData.members ?? []).some(
          (m: Member) => m.userId === meUser?.id && m.status === "active" && m.orgRole === "org_admin",
        );
        if (!isSuper && !isOrgAdmin) {
          setForbidden(true);
          setError(isRtl ? "تحتاج لصلاحيّة مدير المنظمة لتحرير الملف" : "You must be an org admin to edit the profile");
          return;
        }

        setNameAr(o.nameAr ?? "");
        setNameEn(o.nameEn ?? "");
        setDescriptionAr(o.descriptionAr ?? "");
        setDescriptionEn(o.descriptionEn ?? "");
        setLogoUrl(o.logoUrl ?? "");
        setCoverUrl(o.coverUrl ?? "");
        setWebsiteUrl(o.websiteUrl ?? "");
        setDonationUrl(o.donationUrl ?? "");
        setContactEmail(o.contactEmail ?? "");
        setContactPhone(o.contactPhone ?? "");
        setServices(parseListField(o.servicesOffered));
        setCoverage(parseListField(o.coverageAreas));
        setSocial(parseSocialLinks(o.socialLinks));
      })
      .catch(() => {
        if (!cancelled) setError(isRtl ? "تعذّر تحميل البيانات" : "Failed to load");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, isRtl]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!org) return;
    setSaving(true);
    setError(null);
    try {
      const cleanSocial: Record<string, string> = {};
      for (const k of SOCIAL_KEYS) {
        const v = (social[k] ?? "").trim();
        if (v) cleanSocial[k] = v;
      }
      const payload: Record<string, unknown> = {
        nameAr: nameAr.trim(),
        nameEn: nameEn.trim(),
        descriptionAr: descriptionAr.trim(),
        descriptionEn: descriptionEn.trim(),
        logoUrl: logoUrl.trim() || null,
        coverUrl: coverUrl.trim() || null,
        websiteUrl: websiteUrl.trim() || null,
        donationUrl: donationUrl.trim() || null,
        contactEmail: contactEmail.trim() || null,
        contactPhone: contactPhone.trim() || null,
        servicesOffered: services,
        coverageAreas: coverage,
        socialLinks: cleanSocial,
      };
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify(payload),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(data.error || (isRtl ? "تعذّر الحفظ" : "Failed to save"));
        return;
      }
      setOrg(data.organization);
      setSavedAt(Date.now());
    } finally {
      setSaving(false);
    }
  }

  function openPreview() {
    if (typeof window === "undefined") return;
    window.open(`/org/${encodeURIComponent(slug)}`, "_blank", "noopener,noreferrer");
  }

  const orgDisplayName = org ? (isRtl ? org.nameAr || org.nameEn : org.nameEn || org.nameAr) : "";

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {loading && (
          <div className="rc-spinner-container">
            <div className="rc-spinner" />
            <p className="rc-spinner-text">{isRtl ? "جارٍ التَحميل…" : "Loading profile…"}</p>
          </div>
        )}

        {!loading && (forbidden || (error && !org)) && (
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

        {org && !loading && !forbidden && (
          <>
            <div className="page-hero bg-gradient-to-br from-primary/8 via-background to-amber-500/5 p-6 border border-border/60 rounded-2xl">
              <div className="page-hero-content">
                <div className="page-hero-icon-container">
                  <Building2 className="page-hero-icon" />
                </div>
                <div>
                  <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground/80 font-semibold mb-1">
                    {isRtl ? "تَحرير ملف المنظمة" : "Edit organization profile"}
                  </div>
                  <h1 className="page-hero-title">
                    {orgDisplayName}
                  </h1>
                  <Link
                    href={`/org/${org.slug}/admin`}
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-2"
                  >
                    <ArrowLeft className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} />
                    {isRtl ? "العودة للوحة المنظمة" : "Back to org overview"}
                  </Link>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={openPreview} className="gap-2" data-testid="button-preview">
                  <ExternalLink className="h-4 w-4" />
                  {isRtl ? "مُعاينة" : "Preview"}
                </Button>
              </div>
            </div>
              {savedAt && (
                <div className="mt-3 text-xs text-emerald-600 dark:text-emerald-400">
                  {isRtl ? "تم الحفظ ✓" : "Saved ✓"}
                </div>
              )}
              {error && (
                <div className="mt-3 text-xs text-rose-600">{error}</div>
              )}

            <form onSubmit={handleSave} className="space-y-6">
              {/* Names */}
              <section className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
                <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                  {isRtl ? "الاسم" : "Names"}
                </h2>
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "الاسم بالعربيّة" : "Name (Arabic)"}
                    </label>
                    <input
                      type="text"
                      value={nameAr}
                      onChange={(e) => setNameAr(e.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      data-testid="input-name-ar"
                      dir="rtl"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "الاسم بالإنجليزيّة" : "Name (English)"}
                    </label>
                    <input
                      type="text"
                      value={nameEn}
                      onChange={(e) => setNameEn(e.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      data-testid="input-name-en"
                      dir="ltr"
                    />
                  </div>
                </div>
              </section>

              {/* Descriptions */}
              <section className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
                <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                  {isRtl ? "الوَصف" : "Description"}
                </h2>
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "الوصف بالعربيّة" : "Description (Arabic)"}
                    </label>
                    <textarea
                      value={descriptionAr}
                      onChange={(e) => setDescriptionAr(e.target.value)}
                      rows={5}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      data-testid="textarea-desc-ar"
                      dir="rtl"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "الوصف بالإنجليزيّة" : "Description (English)"}
                    </label>
                    <textarea
                      value={descriptionEn}
                      onChange={(e) => setDescriptionEn(e.target.value)}
                      rows={5}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      data-testid="textarea-desc-en"
                      dir="ltr"
                    />
                  </div>
                </div>
              </section>

              {/* Branding & Links */}
              <section className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
                <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                  {isRtl ? "الوَسائِط والرَوابِط" : "Branding & links"}
                </h2>
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "رابِط الشِعار" : "Logo URL"}
                    </label>
                    <input
                      type="url"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      placeholder="https://…"
                      data-testid="input-logo"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "رابط الغِلاف" : "Cover URL"}
                    </label>
                    <input
                      type="url"
                      value={coverUrl}
                      onChange={(e) => setCoverUrl(e.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      placeholder="https://…"
                      data-testid="input-cover"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "المَوقع" : "Website URL"}
                    </label>
                    <input
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      placeholder="https://…"
                      data-testid="input-website"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "رابط التَبرُّع" : "Donation URL"}
                    </label>
                    <input
                      type="url"
                      value={donationUrl}
                      onChange={(e) => setDonationUrl(e.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      placeholder="https://…"
                      data-testid="input-donation"
                    />
                  </div>
                </div>
              </section>

              {/* Contact */}
              <section className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
                <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                  {isRtl ? "التَّواصُل" : "Contact"}
                </h2>
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "البَريد الإلكتروني" : "Contact email"}
                    </label>
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      data-testid="input-email"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "الهاتِف" : "Contact phone"}
                    </label>
                    <input
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      dir="ltr"
                      data-testid="input-phone"
                    />
                  </div>
                </div>
              </section>

              {/* Services & Coverage */}
              <section className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
                <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                  {isRtl ? "الخَدَمات والتَغطية" : "Services & coverage"}
                </h2>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                    {isRtl ? "الخَدَمات المُقدَّمة" : "Services offered"}
                  </label>
                  <ChipInput
                    values={services}
                    onChange={setServices}
                    placeholder={isRtl ? "أضِف خِدمة واضغط Enter" : "Type a service and press Enter"}
                    testId="chip-services"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                    {isRtl ? "مَناطِق التَغطية" : "Coverage areas"}
                  </label>
                  <ChipInput
                    values={coverage}
                    onChange={setCoverage}
                    placeholder={isRtl ? "أضِف منطقة واضغط Enter" : "Type an area and press Enter"}
                    testId="chip-coverage"
                  />
                </div>
              </section>

              {/* Social */}
              <section className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
                <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                  {isRtl ? "وَسائِل التَواصُل" : "Social links"}
                </h2>
                <div className="grid md:grid-cols-2 gap-4">
                  {SOCIAL_KEYS.map((k) => (
                    <div key={k}>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block capitalize">
                        {k}
                      </label>
                      <input
                        type="url"
                        value={social[k] ?? ""}
                        onChange={(e) => setSocial({ ...social, [k]: e.target.value })}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                        placeholder={`https://${k}.com/…`}
                        dir="ltr"
                        data-testid={`input-social-${k}`}
                      />
                    </div>
                  ))}
                </div>
              </section>

              {/* Save bar */}
              <div className="sticky bottom-4 rounded-xl border border-border/60 bg-card/95 backdrop-blur p-3 flex justify-end gap-2 shadow-lg">
                <Button type="button" variant="outline" onClick={openPreview} className="gap-2">
                  <ExternalLink className="h-4 w-4" />
                  {isRtl ? "مُعاينة" : "Preview"}
                </Button>
                <Button type="submit" disabled={saving} className="gap-2" data-testid="button-save">
                  <Save className="h-4 w-4" />
                  {saving ? (isRtl ? "جارٍ الحفظ…" : "Saving…") : (isRtl ? "حفظ" : "Save")}
                </Button>
              </div>
            </form>

            {/* keep me reference to avoid unused */}
            <div className="hidden">{me?.id}{members.length}</div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
