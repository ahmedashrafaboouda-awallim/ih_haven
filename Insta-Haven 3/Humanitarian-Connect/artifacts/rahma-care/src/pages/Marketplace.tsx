import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import TierBadge, { type TierKey } from "@/components/TierBadge";
import { Sparkles, ShoppingBag, Tag, ArrowRight, Plus, Loader2, X, Send } from "lucide-react";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function authHeaders(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const KINDS = [
  { key: "transport", ar: "نَقل", en: "Transport" },
  { key: "food", ar: "طَعام", en: "Food" },
  { key: "medical", ar: "طِبّيّ", en: "Medical" },
  { key: "logistics", ar: "لوجستيّات", en: "Logistics" },
  { key: "shelter", ar: "إِيواء", en: "Shelter" },
  { key: "translation", ar: "تَرجَمة", en: "Translation" },
  { key: "training", ar: "تَدريب", en: "Training" },
  { key: "other", ar: "أُخرى", en: "Other" },
] as const;

// TEMP_SEED - replace with real API call once marketplace has live data
const SEED_OFFERS: Offer[] = [
  {
    id: 'seed-001',
    kind: 'medical',
    titleAr: 'نقل طبي طارئ لمرضى الغسيل الكلوي',
    titleEn: 'Emergency Medical Transport for Dialysis Patients',
    descriptionAr: 'نوفر خدمة نقل مجانية لمرضى الغسيل الكلوي من مخيمات النزوح إلى مراكز العلاج المتاحة في جنوب غزة. ثلاث رحلات أسبوعياً.',
    descriptionEn: 'Free transport service for dialysis patients from displacement camps to available treatment centers in southern Gaza. Three trips per week.',
    priceCents: null,
    currency: 'USD',
    isAtCost: false,
    status: 'active',
    orgSlug: 'medical-aid-society',
    orgNameAr: 'جمعية الإسعاف الطبي الميداني',
    orgNameEn: 'Field Medical Aid Society',
    orgTier: 'local_org',
  },
  {
    id: 'seed-002',
    kind: 'food',
    titleAr: 'وجبات ساخنة يومية لمخيم جباليا',
    titleEn: 'Daily Hot Meals — Jabalia Camp',
    descriptionAr: 'توفير ٥٠٠ وجبة ساخنة يومياً للأسر النازحة في مخيم جباليا. نحتاج شركاء للتوزيع والمتطوعين الميدانيين.',
    descriptionEn: 'Providing 500 hot meals daily to displaced families in Jabalia camp. We need distribution partners and field volunteers.',
    priceCents: null,
    currency: 'USD',
    isAtCost: true,
    status: 'active',
    orgSlug: 'ihsan-kitchens',
    orgNameAr: 'مطابخ إحسان',
    orgNameEn: 'Ihsan Kitchens',
    orgTier: 'local_org',
  },
  {
    id: 'seed-003',
    kind: 'shelter',
    titleAr: 'خيام طوارئ — ظرف مزدوج، ٣٠ وحدة متاحة',
    titleEn: 'Emergency Tents — Double Layer, 30 Units Available',
    descriptionAr: 'خيام طوارئ بطبقتين مقاومة للمطر، مناسبة للعائلات. متوفرة للمنظمات الشريكة بسعر الكلفة. الحد الأدنى ١٠ وحدات.',
    descriptionEn: 'Double-layer rain-resistant emergency tents for families. Available to partner organizations at cost. Minimum 10 units.',
    priceCents: 4500,
    currency: 'USD',
    isAtCost: true,
    status: 'active',
    orgSlug: 'relief-logistics-unit',
    orgNameAr: 'وحدة لوجستيات الإغاثة',
    orgNameEn: 'Relief Logistics Unit',
    orgTier: 'national_ngo',
  },
  {
    id: 'seed-004',
    kind: 'translation',
    titleAr: 'ترجمة فورية عربي–إنجليزي لفرق الطوارئ',
    titleEn: 'Live AR–EN Translation for Emergency Teams',
    descriptionAr: 'متطوعون من مزدوجي اللغة لترجمة التواصل بين الفرق الدولية وأهالي غزة. متاح عبر الهاتف أو في الموقع.',
    descriptionEn: 'Bilingual volunteers for translation between international teams and Gaza residents. Available by phone or on-site.',
    priceCents: null,
    currency: 'USD',
    isAtCost: false,
    status: 'active',
    orgSlug: 'lang-bridge-volunteers',
    orgNameAr: 'متطوعو جسر اللغة',
    orgNameEn: 'Language Bridge Volunteers',
    orgTier: 'verified_initiator',
  },
  {
    id: 'seed-005',
    kind: 'logistics',
    titleAr: 'تخزين وتبريد للأدوية والمستلزمات الطبية',
    titleEn: 'Cold-Chain Storage for Medications & Medical Supplies',
    descriptionAr: 'مستودع مبرد بطاقة ٤ أطنان في منطقة المواصي. مفتوح للمنظمات المعتمدة. يشمل سجل استلام وتسليم موثق.',
    descriptionEn: 'Refrigerated warehouse with 4-ton capacity in Al-Mawasi area. Open to accredited organizations. Includes documented receipt/delivery log.',
    priceCents: null,
    currency: 'USD',
    isAtCost: true,
    status: 'active',
    orgSlug: 'cold-chain-gaza',
    orgNameAr: 'سلسلة التبريد — غزة',
    orgNameEn: 'Cold Chain Gaza',
    orgTier: 'local_org',
  },
];

interface Offer {
  id: string;
  kind: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  priceCents: number | null;
  currency: string;
  isAtCost: boolean;
  status: string;
  orgSlug: string;
  orgNameAr: string;
  orgNameEn: string;
  orgTier: string;
}

interface MyOrg {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  subscriptionTier: TierKey;
  orgRole?: string;
}

export default function Marketplace() {
  const { isRtl } = useLanguage();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [kindFilter, setKindFilter] = useState<string>("");
  const [query, setQuery] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [inquireOn, setInquireOn] = useState<Offer | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      if (kindFilter) params.set("kind", kindFilter);
      if (query.trim()) params.set("q", query.trim());
      const r = await fetch(`${apiBase}/marketplace/offers?${params}`);
      if (!r.ok) throw new Error(`Request failed: ${r.status}`);
      const j = await r.json();
      const liveOffers: Offer[] = j.offers ?? [];
      // TEMP_SEED — use demo offers when API returns empty
      if (liveOffers.length === 0) {
        const filtered = kindFilter
          ? SEED_OFFERS.filter((o) => o.kind === kindFilter)
          : SEED_OFFERS;
        const searched = query.trim()
          ? filtered.filter((o) =>
              o.titleAr.includes(query) ||
              o.titleEn.toLowerCase().includes(query.toLowerCase()) ||
              o.descriptionAr.includes(query) ||
              o.descriptionEn.toLowerCase().includes(query.toLowerCase())
            )
          : filtered;
        setOffers(searched);
      } else {
        setOffers(liveOffers);
      }
    } catch {
      setError(true);
      setOffers([]);
    } finally {
      setLoading(false);
    }
  }, [kindFilter, query]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kindFilter]);

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                {isRtl ? "سوق التَّعاوُن" : "Cooperation marketplace"}
              </span>
              <h1 className="mt-4 text-display-2 text-balance text-foreground max-w-3xl">
                {isRtl
                  ? "خِدَمات إِنسانيّة، بِسِعرِ الكُلفة، مِن مُنَظَّمات مُوَثَّقة."
                  : "Humanitarian services, at-cost, from verified organizations."}
              </h1>
              <p className="mt-3 text-base text-muted-foreground max-w-2xl leading-relaxed">
                {isRtl
                  ? "كُلّ عَرض هُنا مَنشور مِن مُنَظَّمة بِمُستَوى «مَحَلِّيّ» أَو أَعلى، وَيَخضَع لِلتَّحَقُّق وَالسِّجِلّ العامّ."
                  : "Every offer comes from a Local-tier or higher organization, subject to verification and the public ledger."}
              </p>
            </div>
            <Button
              onClick={() => setShowModal(true)}
              className="gap-2"
              data-testid="marketplace-new-offer"
            >
              <Plus className="h-4 w-4" aria-hidden />
              {isRtl ? "اِنشُر عَرضًا" : "Post an offer"}
            </Button>
          </div>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-12">
        <div className="container mx-auto max-w-6xl">
          {/* Filters */}
          <div className="flex items-center gap-2 flex-wrap mb-6">
            <button
              onClick={() => setKindFilter("")}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                kindFilter === ""
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground/70 border-border hover:border-primary/40"
              }`}
              data-testid="marketplace-filter-all"
            >
              {isRtl ? "الكُلّ" : "All"}
            </button>
            {KINDS.map((k) => (
              <button
                key={k.key}
                onClick={() => setKindFilter(k.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  kindFilter === k.key
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-foreground/70 border-border hover:border-primary/40"
                }`}
                data-testid={`marketplace-filter-${k.key}`}
              >
                {isRtl ? k.ar : k.en}
              </button>
            ))}
            <div className="grow" />
            <input
              type="search"
              aria-label={isRtl ? "اِبحَث" : "Search"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
              placeholder={isRtl ? "اِبحَث…" : "Search…"}
              className="rounded-full border border-border bg-card px-4 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              data-testid="marketplace-search"
            />
          </div>

          <DataState
            isLoading={loading}
            isError={error}
            isEmpty={offers.length === 0}
            onRetry={() => load()}
            icon={ShoppingBag}
            emptyTitle={isRtl ? "لا توجد عُروض حاليًّا" : "No listings available right now"}
            emptyDescription={
              isRtl
                ? "السّوق جَديد. كُن أَوَّل مَن يَنشُر عَرضًا — أَو اِنتَظِر أَوَّل المُنَظَّمات الشَّريكة."
                : "The marketplace is new. Be the first to post an offer — or wait for partner organizations to come online."
            }
          >
            <>
            {/* TEMP_SEED - remove banner when real data is live */}
            {offers.some(o => o.id.startsWith('seed-')) && (
              <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/60 dark:border-amber-800/50 dark:bg-amber-950/20 px-4 py-3">
                <span className="text-amber-500 text-sm mt-0.5" aria-hidden>⚠</span>
                <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  {isRtl
                    ? 'هذه عُروض تجريبية توضيحية. سيتم استبدالها بعروض حقيقية من المنظمات الشريكة فور انطلاق السوق.'
                    : 'These are demo offers for illustration. They will be replaced by real listings from partner organizations once the marketplace goes live.'}
                </p>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="marketplace-grid">
              {offers.map((o) => (
                <article
                  key={o.id}
                  className="flex flex-col rounded-2xl border bg-card p-5 hover:shadow-md hover:border-primary/30 transition"
                  data-testid={`offer-${o.id}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
                      <Tag className="h-3 w-3" aria-hidden />
                      {KINDS.find((k) => k.key === o.kind)?.[isRtl ? "ar" : "en"] ?? o.kind}
                    </span>
                    <TierBadge tier={o.orgTier as TierKey} isRtl={isRtl} showIcon={false} />
                  </div>
                  <h3 className="text-base font-semibold text-foreground leading-snug mb-1">
                    {isRtl ? o.titleAr || o.titleEn : o.titleEn || o.titleAr}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-3 flex-1 line-clamp-3">
                    {isRtl ? o.descriptionAr || o.descriptionEn : o.descriptionEn || o.descriptionAr}
                  </p>
                  <div className="flex items-center justify-between border-t border-border/60 pt-3 mt-2">
                    <Link
                      href={`/orgs/${o.orgSlug}`}
                      className="text-xs text-foreground/80 hover:text-primary truncate"
                    >
                      {isRtl ? o.orgNameAr || o.orgNameEn : o.orgNameEn || o.orgNameAr}
                    </Link>
                    <span className="text-xs font-semibold text-foreground">
                      {o.isAtCost
                        ? isRtl
                          ? "بِسِعر الكُلفة"
                          : "At cost"
                        : o.priceCents != null
                        ? `${(o.priceCents / 100).toFixed(2)} ${o.currency}`
                        : isRtl
                        ? "مَجّانًا"
                        : "Free"}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3 w-full"
                    onClick={() => setInquireOn(o)}
                    data-testid={`inquire-${o.id}`}
                  >
                    <Send className="h-3.5 w-3.5 me-1" aria-hidden />
                    {isRtl ? "اِطلُب هذا العَرض" : "Request this offer"}
                  </Button>
                </article>
              ))}
            </div>
            </>
          </DataState>

          <div className="mt-12 rounded-2xl border bg-gradient-to-br from-primary/5 to-transparent p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-foreground mb-1">
              {isRtl ? "كَيف يَعمَل السّوق؟" : "How does the marketplace work?"}
            </h2>
            <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed">
              {isRtl
                ? "السّوق هُنا لَيس لِلرِّبح. كُلّ عَرض يَأتي مِن مُنَظَّمة لَها مُستَوى «مَحَلِّيّ» أَو أَعلى، وَكُلّ عَمَليّة تُسَجَّل في السِّجِلّ العامّ. الهَدَف: تَخفيض كُلفة الاِستِجابة، وَزِيادة الشَّفافيّة بَينَ المُنَظَّمات."
                : "This marketplace is not-for-profit. Every offer comes from a Local-tier or higher organization, and every transaction is logged in the public ledger. Goal: reduce response cost and increase inter-org transparency."}
            </p>
            <Link
              href="/pricing"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              {isRtl ? "اِكتَشِف خِطَط الاِشتِراك" : "Explore subscription tiers"}
              <ArrowRight className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
            </Link>
          </div>
        </div>
      </main>

      {showModal && <NewOfferModal onClose={() => setShowModal(false)} onCreated={load} />}
      {inquireOn && (
        <InquiryModal
          offer={inquireOn}
          onClose={() => setInquireOn(null)}
          onSent={() => setInquireOn(null)}
        />
      )}

      <Footer />
    </div>
  );
}

function InquiryModal({
  offer,
  onClose,
  onSent,
}: {
  offer: Offer;
  onClose: () => void;
  onSent: () => void;
}) {
  const { isRtl } = useLanguage();
  const [myOrgs, setMyOrgs] = useState<MyOrg[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [orgSlug, setOrgSlug] = useState("");
  const [message, setMessage] = useState("");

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
        const eligible = orgs.filter((o) => o.slug !== offer.orgSlug);
        setMyOrgs(eligible);
        if (eligible.length > 0) setOrgSlug(eligible[0].slug);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      const r = await fetch(`${apiBase}/marketplace/offers/${offer.id}/inquiries`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ organizationSlug: orgSlug, message }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setError(
          (isRtl ? j.messageAr : j.messageEn) ||
            j.error ||
            (isRtl ? "فَشَل الإِرسال" : "Failed to send"),
        );
        return;
      }
      setSuccess(true);
      setTimeout(onSent, 1500);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inquiry-modal-title"
        tabIndex={-1}
        className="bg-card border border-border rounded-2xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="inquiry-modal-title" className="text-lg font-semibold text-foreground">
            {isRtl ? "اِطلُب هذا العَرض" : "Request this offer"}
          </h2>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
            aria-label={isRtl ? "إِغلاق" : "Close"}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="rounded-lg border border-border/60 bg-muted/30 p-3 mb-4 text-xs">
          <p className="font-semibold text-foreground line-clamp-2">
            {isRtl ? offer.titleAr || offer.titleEn : offer.titleEn || offer.titleAr}
          </p>
          <p className="text-muted-foreground mt-1">
            {isRtl ? "مِن" : "From"}{" "}
            {isRtl ? offer.orgNameAr || offer.orgNameEn : offer.orgNameEn || offer.orgNameAr}
          </p>
        </div>

        {success ? (
          <div className="py-6 text-center">
            <Send className="h-8 w-8 text-emerald-600 mx-auto mb-2" aria-hidden />
            <p className="text-sm font-semibold text-foreground">
              {isRtl ? "تَمّ الإِرسال." : "Request sent."}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {isRtl
                ? "سَيَرى صاحِب العَرض طَلَبَك في لَوحَتِه."
                : "The offer owner will see your request in their dashboard."}
            </p>
          </div>
        ) : loading ? (
          <div className="py-8 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin inline" />
          </div>
        ) : error && myOrgs.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-destructive">{error}</p>
            <Button asChild className="w-full">
              <Link href="/login">{isRtl ? "تَسجيل الدُّخول" : "Log in"}</Link>
            </Button>
          </div>
        ) : myOrgs.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {isRtl
                ? "تَحتاج مُنَظَّمة أُخرى مَوَثَّقة لِطَلَب العَرض."
                : "You need a different verified organization to request this offer."}
            </p>
            <Button asChild className="w-full">
              <Link href="/signup/org">{isRtl ? "سَجِّل مُنَظَّمة" : "Register one"}</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <label className="block">
              <span className="block text-xs font-medium text-foreground/80 mb-1">
                {isRtl ? "بِاسم المُنَظَّمة" : "On behalf of"}
              </span>
              <select
                value={orgSlug}
                onChange={(e) => setOrgSlug(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
                data-testid="inquiry-org-select"
              >
                {myOrgs.map((o) => (
                  <option key={o.slug} value={o.slug}>
                    {isRtl ? o.nameAr || o.nameEn : o.nameEn || o.nameAr}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-foreground/80 mb-1">
                {isRtl ? "رِسالَتُك" : "Your message"}
              </span>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                placeholder={
                  isRtl
                    ? "اِشرَح ما تَحتاج، الكَمّيّة، الموقع، التَّوقيت…"
                    : "Describe what you need, quantity, location, timing…"
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
                data-testid="inquiry-message"
              />
            </label>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button
              onClick={submit}
              disabled={submitting || !orgSlug || message.trim().length < 2}
              className="w-full"
              data-testid="inquiry-submit"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Send className="h-4 w-4 me-2" aria-hidden />
                  {isRtl ? "إِرسال الطَّلَب" : "Send request"}
                </>
              )}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function NewOfferModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { isRtl } = useLanguage();
  const [myOrgs, setMyOrgs] = useState<MyOrg[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    organizationSlug: "",
    kind: "transport",
    titleAr: "",
    titleEn: "",
    descriptionAr: "",
    descriptionEn: "",
    isAtCost: true,
    priceCents: "",
    currency: "USD",
  });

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
        if (orgs.length > 0) setForm((f) => ({ ...f, organizationSlug: orgs[0].slug }));
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      const body: Record<string, unknown> = {
        organizationSlug: form.organizationSlug,
        kind: form.kind,
        titleAr: form.titleAr,
        titleEn: form.titleEn,
        descriptionAr: form.descriptionAr,
        descriptionEn: form.descriptionEn,
        currency: form.currency,
        isAtCost: form.isAtCost,
      };
      if (!form.isAtCost && form.priceCents !== "") {
        body.priceCents = Math.round(Number(form.priceCents) * 100);
      }
      const r = await fetch(`${apiBase}/marketplace/offers`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setError(
          (isRtl ? j.messageAr : j.messageEn) ||
            j.error ||
            (isRtl ? "فَشَل النَّشر" : "Failed to post"),
        );
        return;
      }
      onCreated();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-offer-modal-title"
        tabIndex={-1}
        className="bg-card border border-border rounded-2xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="new-offer-modal-title" className="text-lg font-semibold text-foreground">
            {isRtl ? "نَشر عَرض جَديد" : "Post a new offer"}
          </h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label={isRtl ? "إِغلاق" : "Close"}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {loading ? (
          <div className="py-8 text-center text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin inline" /></div>
        ) : error && myOrgs.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-destructive">{error}</p>
            <Button asChild className="w-full"><Link href="/login">{isRtl ? "تَسجيل الدُّخول" : "Log in"}</Link></Button>
          </div>
        ) : myOrgs.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {isRtl ? "لَيس لَدَيك مُنَظَّمة بَعد. اِبدَأ بِتَسجيل واحِدة." : "You don't have an organization yet. Start by registering one."}
            </p>
            <Button asChild className="w-full"><Link href="/signup/org">{isRtl ? "تَسجيل مُنَظَّمة" : "Register an organization"}</Link></Button>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <Field label={isRtl ? "المُنَظَّمة" : "Organization"}>
              <select
                value={form.organizationSlug}
                onChange={(e) => setForm({ ...form, organizationSlug: e.target.value })}
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
                data-testid="offer-org-select"
              >
                {myOrgs.map((o) => (
                  <option key={o.slug} value={o.slug}>
                    {isRtl ? o.nameAr || o.nameEn : o.nameEn || o.nameAr}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={isRtl ? "نَوع العَرض" : "Kind"}>
              <select
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value })}
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
              >
                {KINDS.map((k) => (
                  <option key={k.key} value={k.key}>{isRtl ? k.ar : k.en}</option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={isRtl ? "العُنوان (عَرَبيّ)" : "Title (Arabic)"}>
                <input value={form.titleAr} onChange={(e) => setForm({ ...form, titleAr: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-2" />
              </Field>
              <Field label={isRtl ? "العُنوان (إِنجليزيّ)" : "Title (English)"}>
                <input value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-2" />
              </Field>
            </div>
            <Field label={isRtl ? "الوَصف (عَرَبيّ)" : "Description (Arabic)"}>
              <textarea value={form.descriptionAr} onChange={(e) => setForm({ ...form, descriptionAr: e.target.value })} rows={2} className="w-full rounded-lg border border-border bg-background px-3 py-2" />
            </Field>
            <Field label={isRtl ? "الوَصف (إِنجليزيّ)" : "Description (English)"}>
              <textarea value={form.descriptionEn} onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })} rows={2} className="w-full rounded-lg border border-border bg-background px-3 py-2" />
            </Field>
            <div className="flex items-center gap-2">
              <input id="atcost" type="checkbox" checked={form.isAtCost} onChange={(e) => setForm({ ...form, isAtCost: e.target.checked })} />
              <label htmlFor="atcost" className="text-foreground">{isRtl ? "بِسِعر الكُلفة (لا رِبح)" : "At cost (no profit)"}</label>
            </div>
            {!form.isAtCost && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={isRtl ? "السِّعر" : "Price"}>
                  <input type="number" min={0} step="0.01" value={form.priceCents} onChange={(e) => setForm({ ...form, priceCents: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-2" />
                </Field>
                <Field label={isRtl ? "العُملة" : "Currency"}>
                  <input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="w-full rounded-lg border border-border bg-background px-3 py-2" />
                </Field>
              </div>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button
              onClick={submit}
              disabled={submitting || !form.titleAr || !form.titleEn}
              className="w-full"
              data-testid="offer-submit"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : isRtl ? "نَشر" : "Post"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-foreground/80 mb-1">{label}</span>
      {children}
    </label>
  );
}
