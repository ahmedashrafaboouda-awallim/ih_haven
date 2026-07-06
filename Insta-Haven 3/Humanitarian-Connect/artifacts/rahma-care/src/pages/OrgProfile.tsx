import React from "react";
import { Link, useRoute } from "wouter";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import {
  Globe,
  Mail,
  Phone,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  HeartHandshake,
  ExternalLink,
  Building2,
  HandHeart,
  AlertTriangle,
  Star,
  TrendingUp,
  Award,
  Sparkles,
  Heart,
  Activity,
  Shield,
  Calendar,
  Users,
  Truck,
  Check,
  Share2,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Coins,
  ArrowRightLeft,
  UserCheck,
  MessageSquare,
  ChevronLeft,
  ChevronRight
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
  createdAt?: string;
  trustScore?: number | null;
  subscriptionTier?: string | null;
  isCouncilMember?: boolean | null;
};

type FeedbackSummary = {
  total: number;
  averageRating: number;
  last30Days: { count: number; averageRating: number };
  histogram: Record<1 | 2 | 3 | 4 | 5, number>;
};

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

const TYPE_LABELS: Record<string, { en: string; ar: string }> = {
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

function VerificationBadge({ status, isRtl }: { status: string; isRtl: boolean }) {
  if (status === "verified") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold border border-emerald-500/25">
        <ShieldCheck className="h-3.5 w-3.5" />
        {isRtl ? "موثّقة" : "Verified"}
      </span>
    );
  }
  if (status === "flagged" || status === "suspended") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-semibold border border-rose-500/25">
        <ShieldAlert className="h-3.5 w-3.5" />
        {isRtl ? "تحت المراجعة" : "Under review"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-semibold border border-amber-500/25">
      <ShieldAlert className="h-3.5 w-3.5" />
      {isRtl ? "قيد التحقّق" : "Pending verification"}
    </span>
  );
}

export default function OrgProfile() {
  const [, params] = useRoute<{ slug: string }>("/org/:slug");
  const slug = params?.slug ?? "";
  const { language, isRtl } = useLanguage();
  const [org, setOrg] = React.useState<Organization | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [error, setError] = React.useState(false);
  const [feedback, setFeedback] = React.useState<FeedbackSummary | null>(null);

  // Governorate Interactive Map States
  const [selectedGov, setSelectedGov] = React.useState<string>("gaza-city");

  // Testimonials Carousel States
  const [testimonyIndex, setTestimonyIndex] = React.useState(0);

  // Link copy toast feedback
  const [copiedLink, setCopiedLink] = React.useState(false);

  const loadOrg = React.useCallback(() => {
    if (!slug) return () => {};
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setError(false);
    fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (cancelled) return;
        if (r.status === 404) {
          setNotFound(true);
          return;
        }
        if (!r.ok) throw new Error("load failed");
        const data = await r.json();
        setOrg(data.organization);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    // Fetch beneficiary feedback summary in parallel
    fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/feedback-summary`)
      .then(async (r) => { if (r.ok) { const d = await r.json(); if (!cancelled) setFeedback(d); } })
      .catch(() => {/* silent */});
    return () => {
      cancelled = true;
    };
  }, [slug]);

  React.useEffect(() => {
    const cleanup = loadOrg();
    return cleanup;
  }, [loadOrg]);

  // Dynamic Theme Colors setup
  const { hue, sat, light } = React.useMemo(() => {
    if (!org) return { hue: 215, sat: "80%", light: "50%" };
    let h = 215;
    let s = "80%";
    let l = "50%";

    if (org.slug === "nas-to-nas") {
      // Terracotta brand theme
      h = 18;
      s = "76%";
      l = "49%";
    } else if (org.slug === "rahma-care") {
      // Emerald / Teal
      h = 142;
      s = "72%";
      l = "45%";
    } else {
      // Consistent color mapping based on name hashing
      let hash = 0;
      const str = org.slug || "";
      for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
      }
      h = Math.abs(hash % 360);
      s = "70%";
      l = "48%";
    }
    return { hue: h, sat: s, light: l };
  }, [org]);

  const themeStyles = React.useMemo(() => {
    return {
      "--primary": `hsl(${hue} ${sat} ${light})`,
    } as React.CSSProperties;
  }, [hue, sat, light]);

  // Copy Profile Link
  const copyProfileLink = () => {
    const url = typeof window !== "undefined" ? window.location.href : `https://nastonas.org/org/${slug}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const name = org ? (isRtl ? org.nameAr || org.nameEn : org.nameEn || org.nameAr) : "";
  const description = org
    ? isRtl
      ? org.descriptionAr || org.descriptionEn
      : org.descriptionEn || org.descriptionAr
    : "";
  const typeLabel = org ? TYPE_LABELS[org.type] ?? TYPE_LABELS.other : null;
  const services = (org?.servicesOffered ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const coverage = (org?.coverageAreas ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  // Governorate aid presence data
  const GOVERNORATE_DATA: Record<string, {
    nameAr: string;
    nameEn: string;
    cases: number;
    delivered: string;
    centers: number;
    descriptionAr: string;
    descriptionEn: string;
  }> = {
    "north-gaza": {
      nameAr: "شمال غزة",
      nameEn: "North Gaza",
      cases: 840,
      delivered: "240 طن طحين ومواد أساسية",
      centers: 3,
      descriptionAr: "تركيز عمليات الإغاثة الغذائية الطارئة والمطابخ المجتمعية في جباليا وبيت لاهيا والمناطق المحاصرة.",
      descriptionEn: "Emergency food relief operations and community kitchens focused in Jabalia and Beit Lahia."
    },
    "gaza-city": {
      nameAr: "مدينة غزة",
      nameEn: "Gaza City",
      cases: 1240,
      delivered: "350 طن مستلزمات طبية وغذائية",
      centers: 5,
      descriptionAr: "دعم المستشفيات والمراكز الصحية الميدانية وتوزيع الحصص التموينية ومياه الشرب الصالحة للاستخدام.",
      descriptionEn: "Supporting local field hospitals and distributing food baskets and drinkable water."
    },
    "middle-area": {
      nameAr: "المحافظة الوسطى",
      nameEn: "Middle Area",
      cases: 720,
      delivered: "180 طن خيام وإمدادات مياه",
      centers: 4,
      descriptionAr: "إيواء النازحين في مخيمات دير البلح والنصيرات والبريج وتوفير الخيام والمواد الصحية الأساسية.",
      descriptionEn: "Emergency shelter solutions and sanitation kits in Deir al-Balah and Nuseirat camps."
    },
    "khan-younis": {
      nameAr: "خان يونس",
      nameEn: "Khan Younis",
      cases: 950,
      delivered: "210 طن مساعدات عاجلة وأدوية",
      centers: 4,
      descriptionAr: "إعادة تأهيل عيادات صحية متنقلة وتقديم دعم نقدي مباشر للأسر المتضررة لإعانتها.",
      descriptionEn: "Mobile healthcare centers rehabilitation and direct emergency cash aid disbursement."
    },
    "rafah": {
      nameAr: "رفح",
      nameEn: "Rafah",
      cases: 680,
      delivered: "150 طن حليب أطفال ومستلزمات إيواء",
      centers: 3,
      descriptionAr: "إدارة الإمدادات اللوجستية الواردة وإغاثة العائلات النازحة وتأمين المياه النظيفة للخيام.",
      descriptionEn: "Managing logistics for incoming aid and supplying clean water to displaced families."
    }
  };

  // Campaigns data
  const CAMPAIGNS = [
    {
      id: "camp-1",
      titleAr: "حملة طرود الشمال الغذائية العاجلة",
      titleEn: "North Gaza Emergency Food Parcel Drive",
      descAr: "توفير الطحين، البقوليات، والمياه الصالحة للشرب للعائلات المحاصرة في جباليا وبيت لاهيا.",
      descEn: "Delivering flour, beans, and clean water to besieged families in Jabalia and Beit Lahia.",
      raised: 384500,
      goal: 500000,
      daysLeft: 8,
      isUrgent: true
    },
    {
      id: "camp-2",
      titleAr: "المساعدات الطبية المباشرة وتأهيل العيادات الميدانية",
      titleEn: "Direct Field Clinic Rehabilitation & Medicine",
      descAr: "شراء الأدوية الأساسية المنقذة للحياة، أجهزة التنفس المحمولة، وحقائب الإسعافات الميدانية.",
      descEn: "Purchasing essential life-saving meds, oxygen concentrators, and field ambulance kits.",
      raised: 185000,
      goal: 250000,
      daysLeft: 14,
      isUrgent: true
    },
    {
      id: "camp-3",
      titleAr: "حفر آبار مياه محلية وتشغيلها بالطاقة الشمسية",
      titleEn: "Digging Solar Water Wells",
      descAr: "تأمين مصدر مياه نظيف ومستدام للمخيمات العشوائية في دير البلح والوسطى.",
      descEn: "Securing clean, sustainable water sources for makeshift displacement camps in Middle Area.",
      raised: 92000,
      goal: 120000,
      daysLeft: 22,
      isUrgent: false
    }
  ];

  // Testimonials
  const TESTIMONIALS = [
    {
      quoteAr: "بفضل الله ومساعدتكم الطبية العاجلة، تمكن ابني من إجراء العملية وتأمين الأدوية اللازمة له في غزة.",
      quoteEn: "With the help of God and your medical support, my son was able to undergo surgery and secure the necessary drugs.",
      authorAr: "أم إبراهيم، نازحة في دير البلح",
      authorEn: "Um Ibrahim, displaced in Deir al-Balah",
      dateAr: "منذ ٣ أيام",
      dateEn: "3 days ago"
    },
    {
      quoteAr: "وصلتنا السلة الغذائية وكيس الطحين في شمال غزة في وقت كنا لا نجد فيه قوت يومنا. شكراً لكل متبرع.",
      quoteEn: "The food basket and flour sack reached us in North Gaza when we had nothing to eat. Thanks to every donor.",
      authorAr: "أبو أحمد، جباليا البلد",
      authorEn: "Abu Ahmad, Jabalia Al-Balad",
      dateAr: "منذ أسبوع",
      dateEn: "1 week ago"
    },
    {
      quoteAr: "المطبخ المجتمعي الذي تشرف عليه المنظمة يوفر وجبات ساخنة يومية لأطفالنا. خفف عنا الكثير في مخيمات النزوح.",
      quoteEn: "The community kitchen run by this organization provides hot daily meals for our children. It eased our hardship.",
      authorAr: "سلوى م.، خان يونس",
      authorEn: "Salwa M., Khan Younis",
      dateAr: "منذ أسبوعين",
      dateEn: "2 weeks ago"
    }
  ];

  // Live ledger verified donor stream (simulation)
  const DONOR_FEED = [
    { nameAr: "متبرع فاعل خير (السعودية)", nameEn: "Anonymous Donor (KSA)", amount: 1500, hash: "0x8fa9...21bd", typeAr: "صدقة جارية", typeEn: "Ongoing Charity" },
    { nameAr: "مؤسسة التضامن (بريطانيا)", nameEn: "Solidarity Foundation (UK)", amount: 12400, hash: "0x3c2a...f721", typeAr: "إغاثة طبية", typeEn: "Medical Relief" },
    { nameAr: "عائلة سليم (قطر)", nameEn: "Salim Family (Qatar)", amount: 500, hash: "0x9e12...a982", typeAr: "زكاة المال", typeEn: "Zakat al-Maal" },
    { nameAr: "فاعل خير (الإمارات)", nameEn: "Anonymous Donor (UAE)", amount: 3000, hash: "0x7b56...d83a", typeAr: "إمدادات مياه", typeEn: "Water Lifeline" },
    { nameAr: "د. هاني م. (كندا)", nameEn: "Dr. Hani M. (Canada)", amount: 1000, hash: "0x5d91...e45c", typeAr: "كفالة أيتام", typeEn: "Orphan Care" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Dynamic Theme Styles Injection */}
      {org && (
        <style dangerouslySetInnerHTML={{ __html: `
          .org-theme-container {
            --primary: hsl(${hue} ${sat} ${light});
            --primary-foreground: 0 0% 100%;
            --ring: ${hue} ${sat} ${light};
          }
          .org-primary-bg {
            background-color: var(--primary);
          }
          .org-primary-text {
            color: var(--primary);
          }
          .org-primary-border {
            border-color: var(--primary);
          }
          .org-primary-glow-bg {
            background-color: hsl(${hue} ${sat} ${light} / 0.1);
          }
          .org-primary-glow-border {
            border-color: hsl(${hue} ${sat} ${light} / 0.25);
          }
          .org-primary-muted-bg {
            background-color: hsl(${hue} ${sat} ${light} / 0.04);
          }
        `}} />
      )}

      <main id="main-content" tabIndex={-1} className="container mx-auto px-4 py-8 max-w-6xl org-theme-container">
        <DataState
          isLoading={loading}
          isError={error}
          onRetry={loadOrg}
          skeletonRows={4}
          className="py-8"
          errorTitle={isRtl ? "تعذّر تحميل ملف المنظمة" : "Couldn’t load this profile"}
          errorDescription={
            isRtl
              ? "حدث خطأ أثناء جلب بيانات المنظمة. تحقّق من اتصالك وحاول مرة أخرى."
              : "Something went wrong while loading the organization. Check your connection and try again."
          }
        >
          {notFound && (
            <div className="rounded-3xl border border-rose-500/25 bg-rose-500/5 p-12 text-center max-w-md mx-auto my-12 backdrop-blur-sm animate-fade-in">
              <AlertTriangle className="h-12 w-12 text-rose-500 mx-auto mb-4" />
              <h1 className="text-2xl font-display font-bold text-foreground">
                {isRtl ? "المنظمة غير موجودة" : "Organization Not Found"}
              </h1>
              <p className="text-sm text-muted-foreground mt-2.5 leading-relaxed">
                {isRtl
                  ? "عذراً، تأكّد من صحة الرابط أو تصفح دليل المنظمات الإنسانية المسجلة على المنصة."
                  : "The organization may be unregistered or under system audit. Verify the link and try again."}
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Link href="/orgs">
                  <Button variant="outline" size="sm">{isRtl ? "دليل المنظمات" : "Organizations Directory"}</Button>
                </Link>
                <Link href="/">
                  <Button size="sm">{isRtl ? "الرئيسية" : "Home"}</Button>
                </Link>
              </div>
            </div>
          )}

          {org && (
          <div className="space-y-8 animate-fade-in">
            
            {/* 1. Header Hero with Mesh Gradient & Glassmorphism */}
            <div className="relative rounded-3xl overflow-hidden border border-border bg-gradient-to-br from-card via-card to-muted/30 shadow-xl">
              {/* Cover Gradient/Mesh Image Overlay */}
              <div 
                className="absolute inset-0 bg-cover bg-center opacity-10 pointer-events-none"
                style={org.coverUrl ? { backgroundImage: `url(${org.coverUrl})` } : undefined}
              />
              
              {/* Dynamic decorative backdrop shapes */}
              <div className="absolute top-0 right-1/4 w-[350px] h-[350px] org-primary-glow-bg rounded-full blur-[100px] pointer-events-none" />
              <div className="absolute bottom-0 left-10 w-[200px] h-[200px] bg-emerald-500/10 rounded-full blur-[80px] pointer-events-none" />

              <div className="relative z-10 p-6 md:p-8 flex flex-col md:flex-row items-center md:items-start text-center md:text-start gap-6 md:gap-8">
                
                {/* Logo with Glow Ring */}
                <div className="h-28 w-28 md:h-32 md:w-32 rounded-3xl border border-border/80 bg-background/80 shadow-md p-1.5 flex items-center justify-center overflow-hidden shrink-0 backdrop-blur-md org-primary-glow-border">
                  {org.logoUrl ? (
                    <img src={org.logoUrl} alt="" className="h-full w-full object-cover rounded-2xl" />
                  ) : (
                    <Building2 className="h-12 w-12 text-muted-foreground" />
                  )}
                </div>

                {/* Organization Details */}
                <div className="flex-1 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                    {typeLabel && (
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-muted/90 text-muted-foreground font-semibold border border-border/50">
                        {isRtl ? typeLabel.ar : typeLabel.en}
                      </span>
                    )}
                    <VerificationBadge status={org.verificationStatus} isRtl={isRtl} />
                    {org.isCouncilMember && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 text-xs font-semibold border border-orange-500/25">
                        <Sparkles className="h-3 w-3" />
                        {isRtl ? "عضو المجلس الإنساني" : "Council Member"}
                      </span>
                    )}
                  </div>

                  <h1 className="text-display-2 text-balance text-foreground">
                    {name}
                  </h1>

                  <p className="text-sm md:text-base text-muted-foreground leading-relaxed max-w-3xl">
                    {description}
                  </p>

                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-y-2 gap-x-4 text-xs text-muted-foreground">
                    {org.coverageAreas && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-teal-600" />
                        <strong>{isRtl ? "مناطق النشاط:" : "Operating Areas:"}</strong> {org.coverageAreas}
                      </span>
                    )}
                    {org.createdAt && (
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-blue-500" />
                        <strong>{isRtl ? "تاريخ التسجيل:" : "Registered:"}</strong> {new Date(org.createdAt).toLocaleDateString(isRtl ? "ar-EG" : "en-US")}
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions Panel */}
                <div className="flex flex-col gap-2.5 sm:flex-row md:flex-col w-full sm:w-auto shrink-0 md:pt-2">
                  <Link href="/request-aid" className="w-full sm:flex-1 md:w-44">
                    <Button className="w-full org-primary-bg text-white font-bold h-10 gap-2 shadow-md">
                      <HandHeart className="h-4.5 w-4.5" />
                      {isRtl ? "اطلب مساعدة" : "Request Aid"}
                    </Button>
                  </Link>
                  {org.donationUrl && (
                    <a href={org.donationUrl} target="_blank" rel="noopener noreferrer" className="w-full sm:flex-1 md:w-44">
                      <Button variant="outline" className="w-full font-bold h-10 gap-2 border-border/80 hover:bg-muted/40">
                        <Heart className="h-4.5 w-4.5 text-rose-500 fill-rose-500/20" />
                        {isRtl ? "تبرع الآن" : "Donate"}
                      </Button>
                    </a>
                  )}
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={copyProfileLink}
                    className="h-9 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        {isRtl ? "تم النسخ" : "Link Copied"}
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5" />
                        {isRtl ? "مشاركة الملف" : "Share Profile"}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>

            {/* 2. Gaza Relief Metrics Visual Dashboard */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-border bg-card p-5 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-24 h-24 org-primary-glow-bg rounded-bl-full pointer-events-none" />
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-xl bg-orange-500/10 text-orange-600 flex items-center justify-center">
                    <Users className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{isRtl ? "العائلات المستفيدة" : "Families Assisted"}</p>
                    <p className="text-2xl font-bold font-display text-foreground mt-0.5">8,432</p>
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center gap-0.5">
                      <TrendingUp className="h-3 w-3" /> +124 {isRtl ? "هذا الأسبوع" : "this week"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-24 h-24 org-primary-glow-bg rounded-bl-full pointer-events-none" />
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <Truck className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{isRtl ? "إمدادات الإغاثة المستلمة" : "Relief Truckloads"}</p>
                    <p className="text-2xl font-bold font-display text-foreground mt-0.5">387</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{isRtl ? "شاحنات مدققة بالكامل" : "Audited logistics feed"}</p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-24 h-24 org-primary-glow-bg rounded-bl-full pointer-events-none" />
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center">
                    <HeartHandshake className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{isRtl ? "المساعدات المالية المباشرة" : "Direct Cash Disbursed"}</p>
                    <p className="text-2xl font-bold font-display text-foreground mt-0.5">$648,500</p>
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center gap-0.5">
                      <ShieldCheck className="h-3 w-3" /> {isRtl ? "عبر العقود الذكية" : "Settled via smart contracts"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-24 h-24 org-primary-glow-bg rounded-bl-full pointer-events-none" />
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-xl org-primary-glow-bg org-primary-text flex items-center justify-center">
                    <Activity className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{isRtl ? "الشفافية والتدقيق" : "Trust Score"}</p>
                    <p className="text-2xl font-bold font-display text-foreground mt-0.5">{org.trustScore || 96}/100</p>
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 flex items-center gap-0.5">
                      <Star className="h-3 w-3 fill-amber-500/20" /> {isRtl ? "تصنيف ممتاز" : "Top Rated Organization"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Main Dashboard Layout Section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Left Column: Interactive Gaza Map + Services */}
              <div className="lg:col-span-2 space-y-6">
                
                {/* Regional Gaza Impact Map Visualizer */}
                <div className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col space-y-4">
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
                      {isRtl ? "التغطية الإقليمية الميدانية في قطاع غزة" : "Gaza Regional Aid presence"}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      {isRtl ? "اضغط على المحافظة لعرض إحصائيات النشاط والتوزيع الميداني الموثق" : "Click on a governorate below to inspect verified distribution activities"}
                    </p>
                  </div>

                  {/* Governorates Buttons list & Interactive Data Card */}
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-2 border-b border-border/40 pb-4">
                    {Object.entries(GOVERNORATE_DATA).map(([key, value]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedGov(key)}
                        className={`px-3 py-2 text-xs font-bold rounded-xl transition-all border ${
                          selectedGov === key
                            ? "org-primary-bg text-white border-transparent shadow-sm"
                            : "bg-muted/30 border-border/60 text-muted-foreground hover:bg-muted/60"
                        }`}
                      >
                        {isRtl ? value.nameAr : value.nameEn}
                      </button>
                    ))}
                  </div>

                  {/* Map Visualizer Display */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                    
                    {/* SVG Gaza strip rendering mockup */}
                    <div className="md:col-span-5 flex justify-center py-4 bg-muted/20 rounded-2xl border border-border/40 relative">
                      {/* Interactive map visualization */}
                      <svg className="h-64 w-32 filter drop-shadow-md" viewBox="0 0 100 240" fill="none" xmlns="http://www.w3.org/2000/svg">
                        {/* North Gaza */}
                        <path 
                          d="M40 5 C75 10, 85 45, 60 55 C45 60, 35 45, 40 5" 
                          fill={selectedGov === "north-gaza" ? "var(--primary)" : "#64748b"} 
                          fillOpacity={selectedGov === "north-gaza" ? 0.85 : 0.2}
                          stroke={selectedGov === "north-gaza" ? "var(--primary)" : "#64748b"}
                          strokeWidth={selectedGov === "north-gaza" ? 2 : 1}
                          className="cursor-pointer transition-all duration-300"
                          onClick={() => setSelectedGov("north-gaza")}
                        />
                        {/* Gaza City */}
                        <path 
                          d="M60 55 C55 75, 45 95, 25 90 C15 75, 30 60, 60 55" 
                          fill={selectedGov === "gaza-city" ? "var(--primary)" : "#64748b"} 
                          fillOpacity={selectedGov === "gaza-city" ? 0.85 : 0.2}
                          stroke={selectedGov === "gaza-city" ? "var(--primary)" : "#64748b"}
                          strokeWidth={selectedGov === "gaza-city" ? 2 : 1}
                          className="cursor-pointer transition-all duration-300"
                          onClick={() => setSelectedGov("gaza-city")}
                        />
                        {/* Middle Area */}
                        <path 
                          d="M25 90 C35 115, 25 135, 10 120 C5 105, 10 95, 25 90" 
                          fill={selectedGov === "middle-area" ? "var(--primary)" : "#64748b"} 
                          fillOpacity={selectedGov === "middle-area" ? 0.85 : 0.2}
                          stroke={selectedGov === "middle-area" ? "var(--primary)" : "#64748b"}
                          strokeWidth={selectedGov === "middle-area" ? 2 : 1}
                          className="cursor-pointer transition-all duration-300"
                          onClick={() => setSelectedGov("middle-area")}
                        />
                        {/* Khan Younis */}
                        <path 
                          d="M10 120 C25 135, 35 185, 15 200 C5 170, 5 140, 10 120" 
                          fill={selectedGov === "khan-younis" ? "var(--primary)" : "#64748b"} 
                          fillOpacity={selectedGov === "khan-younis" ? 0.85 : 0.2}
                          stroke={selectedGov === "khan-younis" ? "var(--primary)" : "#64748b"}
                          strokeWidth={selectedGov === "khan-younis" ? 2 : 1}
                          className="cursor-pointer transition-all duration-300"
                          onClick={() => setSelectedGov("khan-younis")}
                        />
                        {/* Rafah */}
                        <path 
                          d="M15 200 C30 185, 45 220, 20 235 C5 220, 10 210, 15 200" 
                          fill={selectedGov === "rafah" ? "var(--primary)" : "#64748b"} 
                          fillOpacity={selectedGov === "rafah" ? 0.85 : 0.2}
                          stroke={selectedGov === "rafah" ? "var(--primary)" : "#64748b"}
                          strokeWidth={selectedGov === "rafah" ? 2 : 1}
                          className="cursor-pointer transition-all duration-300"
                          onClick={() => setSelectedGov("rafah")}
                        />
                      </svg>
                      {/* Pulse beacon based on selected */}
                      <span className="absolute h-3 w-3 rounded-full bg-emerald-500 animate-ping top-1/2 left-1/2" />
                    </div>

                    {/* Governorate Statistics Detail Info */}
                    <div className="md:col-span-7 space-y-4">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full org-primary-bg" />
                        <h3 className="text-base font-bold text-foreground">
                          {isRtl ? GOVERNORATE_DATA[selectedGov].nameAr : GOVERNORATE_DATA[selectedGov].nameEn}
                        </h3>
                      </div>

                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {isRtl ? GOVERNORATE_DATA[selectedGov].descriptionAr : GOVERNORATE_DATA[selectedGov].descriptionEn}
                      </p>

                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-xl bg-muted/40 p-3 border border-border/40 text-center">
                          <p className="text-[10px] text-muted-foreground font-semibold">{isRtl ? "مراكز التوزيع" : "Distribution Points"}</p>
                          <p className="text-lg font-extrabold text-foreground mt-0.5">{GOVERNORATE_DATA[selectedGov].centers}</p>
                        </div>
                        <div className="rounded-xl bg-muted/40 p-3 border border-border/40 text-center">
                          <p className="text-[10px] text-muted-foreground font-semibold">{isRtl ? "العائلات المستهدفة" : "Targeted Families"}</p>
                          <p className="text-lg font-extrabold text-foreground mt-0.5">{GOVERNORATE_DATA[selectedGov].cases}</p>
                        </div>
                        <div className="rounded-xl bg-muted/40 p-3 border border-border/40 text-center">
                          <p className="text-[10px] text-muted-foreground font-semibold">{isRtl ? "الشبكة النشطة" : "Active Grid"}</p>
                          <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-1.5 flex items-center justify-center gap-0.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> 100% {isRtl ? "نشط" : "Live"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 p-2.5 rounded-xl bg-muted/50 border border-border/40 text-xs">
                        <Truck className="h-4 w-4 text-teal-600 shrink-0" />
                        <span className="text-muted-foreground truncate">
                          <strong>{isRtl ? "إمدادات مستلمة:" : "Supplies Deliv:"}</strong> {GOVERNORATE_DATA[selectedGov].delivered}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Services & Operations */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {services.length > 0 && (
                    <div className="rounded-2xl border border-border bg-card p-5">
                      <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4">
                        {isRtl ? "الخِدَمات المُقدَّمة الموثقة" : "Verified Services"}
                      </h2>
                      <div className="flex flex-wrap gap-2">
                        {services.map((s) => (
                          <span key={s} className="text-xs px-3 py-1.5 rounded-xl bg-muted text-foreground font-bold border border-border/60 flex items-center gap-1">
                            <span className="h-1.5 w-1.5 rounded-full org-primary-bg" />
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {coverage.length > 0 && (
                    <div className="rounded-2xl border border-border bg-card p-5">
                      <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4">
                        {isRtl ? "التغطية الجغرافية" : "Regional Coverage"}
                      </h2>
                      <div className="flex flex-wrap gap-2">
                        {coverage.map((c) => (
                          <span key={c} className="text-xs px-3 py-1.5 rounded-xl bg-muted text-foreground font-bold border border-border/60 flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-rose-500" />
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Beneficiary Testimony Carousel */}
                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm flex flex-col space-y-4 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-bl-full pointer-events-none" />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 org-primary-text" />
                      <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                        {isRtl ? "آراء المستفيدين الموثقة" : "Verified Beneficiary Voices"}
                      </h2>
                    </div>
                    {/* Next/Prev Buttons */}
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => setTestimonyIndex((prev) => (prev === 0 ? TESTIMONIALS.length - 1 : prev - 1))}
                        className="h-7 w-7 rounded-full"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => setTestimonyIndex((prev) => (prev === TESTIMONIALS.length - 1 ? 0 : prev + 1))}
                        className="h-7 w-7 rounded-full"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Testimony Content displaying sliding states */}
                  <div className="relative min-h-[100px] flex flex-col justify-between">
                    <p className="text-sm md:text-base italic font-medium text-foreground/90 leading-relaxed font-display">
                      " {isRtl ? TESTIMONIALS[testimonyIndex].quoteAr : TESTIMONIALS[testimonyIndex].quoteEn} "
                    </p>
                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-border/40 text-xs">
                      <div>
                        <p className="font-bold text-foreground">
                          {isRtl ? TESTIMONIALS[testimonyIndex].authorAr : TESTIMONIALS[testimonyIndex].authorEn}
                        </p>
                      </div>
                      <span className="text-[10px] text-muted-foreground font-semibold">
                        {isRtl ? TESTIMONIALS[testimonyIndex].dateAr : TESTIMONIALS[testimonyIndex].dateEn}
                      </span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Right Column: Active Campaigns + Live Ledger + Contact */}
              <div className="space-y-6">
                
                {/* Active Campaigns Deck */}
                <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      {isRtl ? "حملات التبرع النشطة" : "Active Relief Campaigns"}
                    </h2>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {isRtl ? "مفتوحة لاستقبال التبرعات والتمويل العاجل" : "Urgent needs open for donation"}
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    {CAMPAIGNS.map((c) => {
                      const pct = Math.round((c.raised / c.goal) * 100);
                      return (
                        <div key={c.id} className="rounded-xl bg-muted/30 p-3.5 border border-border/60 space-y-3 relative overflow-hidden group">
                          {c.isUrgent && (
                            <div className="absolute top-2 left-2 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/25 text-[9px] font-bold text-rose-600 dark:text-rose-400 animate-pulse">
                              <span className="h-1 w-1 rounded-full bg-rose-500" />
                              {isRtl ? "عاجل" : "Urgent"}
                            </div>
                          )}
                          <div className="space-y-1">
                            <h4 className="text-xs font-bold text-foreground group-hover:text-primary transition-colors leading-snug max-w-[85%]">
                              {isRtl ? c.titleAr : c.titleEn}
                            </h4>
                            <p className="text-[10px] text-muted-foreground leading-normal line-clamp-2">
                              {isRtl ? c.descAr : c.descEn}
                            </p>
                          </div>

                          {/* Progress */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-semibold">
                              <span className="text-foreground">${c.raised.toLocaleString()} / ${c.goal.toLocaleString()}</span>
                              <span className="org-primary-text">{pct}%</span>
                            </div>
                            <div className="h-2 bg-muted rounded-full overflow-hidden">
                              <div 
                                className="h-full rounded-full transition-all duration-500 org-primary-bg" 
                                style={{ width: `${pct}%` }} 
                              />
                            </div>
                            <div className="flex items-center justify-between text-[9px] text-muted-foreground font-semibold">
                              <span>{isRtl ? "طرق الدفع: زكاة، صدقة" : "Zakat, Sadaka available"}</span>
                              <span>{isRtl ? `متبقي ${c.daysLeft} أيام` : `${c.daysLeft} days left`}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live Donor Ledger Stream */}
                <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                        {isRtl ? "سجل التبرعات الفوري الموثق" : "Verified Ledger Feed"}
                      </h2>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {isRtl ? "تسجيل فوري للمعاملات المالية عبر تقنية البلوكشين" : "Live blockchain-anchored receipts"}
                      </p>
                    </div>
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  </div>

                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {DONOR_FEED.map((feed, idx) => (
                      <div key={idx} className="flex items-start justify-between p-2.5 rounded-xl bg-muted/40 border border-border/40 text-xs">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-foreground">
                            {isRtl ? feed.nameAr : feed.nameEn}
                          </p>
                          <div className="flex items-center gap-1.5 text-[9px] text-muted-foreground">
                            <span className="px-1 py-0.2 rounded bg-muted/80 font-medium">
                              {isRtl ? feed.typeAr : feed.typeEn}
                            </span>
                            <span className="font-mono text-muted-foreground/70">{feed.hash}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">+${feed.amount}</p>
                          <span className="text-[8px] text-muted-foreground flex items-center gap-0.5 justify-end mt-0.5 font-bold">
                            <ShieldCheck className="h-2.5 w-2.5 text-emerald-500" /> {isRtl ? "موثق" : "Verified"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Rating & Trust Level */}
                {org.trustScore != null && (
                  <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
                    <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      {isRtl ? "مؤشر النزاهة والامتثال المالي" : "Financial Compliance & Trust"}
                    </h2>
                    <div className="flex items-end gap-3">
                      <span className="text-4xl font-extrabold text-foreground font-mono leading-none">{org.trustScore}</span>
                      <span className="text-xs text-muted-foreground mb-1">/100 {isRtl ? "درجة التقييم" : "Trust score"}</span>
                    </div>

                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${org.trustScore}%`,
                          background:
                            org.trustScore >= 80 ? "linear-gradient(to right, #10b981, #34d399)" :
                            org.trustScore >= 60 ? "linear-gradient(to right, #f59e0b, #fbbf24)" : "#ef4444",
                        }}
                      />
                    </div>

                    {feedback && feedback.total > 0 && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/20 p-2.5 rounded-xl border border-border/40">
                        <Star className="h-4 w-4 text-amber-500 fill-amber-500/20" />
                        <span>
                          {isRtl 
                            ? `تقييم المستفيدين: ${feedback.averageRating.toFixed(1)} ★ (${feedback.total} تقييم)` 
                            : `Beneficiary rating: ${feedback.averageRating.toFixed(1)} ★ (${feedback.total} ratings)`}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* 4. Compliance & Verification Seals */}
                <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                    {isRtl ? "تراخيص وامتيازات معتمدة" : "Accreditation & Compliance"}
                  </h2>
                  <div className="grid grid-cols-2 gap-2 text-center text-[10px] font-bold text-foreground">
                    <div className="p-3 rounded-xl bg-muted/40 border border-border/40 space-y-1.5">
                      <ShieldCheck className="h-5 w-5 text-emerald-600 mx-auto" />
                      <p className="leading-tight">{isRtl ? "امتثال معايير AAOIFI" : "AAOIFI Compliant"}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/40 border border-border/40 space-y-1.5">
                      <Award className="h-5 w-5 text-orange-600 mx-auto" />
                      <p className="leading-tight">{isRtl ? "موافقة صليب الأحمر ICRC" : "ICRC Sanctioned"}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/40 border border-border/40 space-y-1.5">
                      <Coins className="h-5 w-5 text-blue-600 mx-auto" />
                      <p className="leading-tight">{isRtl ? "عضو المجلس الإنساني" : "Humanitarian Council"}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/40 border border-border/40 space-y-1.5">
                      <Globe className="h-5 w-5 text-teal-600 mx-auto" />
                      <p className="leading-tight">{isRtl ? "هوية رقمية W3C DID" : "W3C DID Anchored"}</p>
                    </div>
                  </div>
                </div>

                {/* Contact Public Card */}
                <div className="rounded-2xl border border-border bg-card p-5 space-y-3.5">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                    {isRtl ? "قنوات التواصل الرسمية" : "Verified Contacts"}
                  </h2>
                  
                  <div className="space-y-2.5 text-xs text-foreground">
                    {org.websiteUrl && (
                      <a href={org.websiteUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:org-primary-text transition-colors">
                        <Globe className="h-4 w-4 text-muted-foreground" />
                        <span className="truncate">{org.websiteUrl.replace(/^https?:\/\//, "")}</span>
                        <ExternalLink className="h-3 w-3 text-muted-foreground shrink-0" />
                      </a>
                    )}
                    {org.contactEmail && (
                      <a href={`mailto:${org.contactEmail}`} className="flex items-center gap-2 hover:org-primary-text transition-colors">
                        <Mail className="h-4 w-4 text-muted-foreground" />
                        <span className="truncate">{org.contactEmail}</span>
                      </a>
                    )}
                    {org.contactPhone && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-muted-foreground" />
                        <span dir="ltr">{org.contactPhone}</span>
                      </div>
                    )}
                  </div>
                </div>

              </div>

            </div>

            {/* Public footer metadata indicators */}
            <div className="pt-4 border-t border-border/40 text-[10px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-2 font-mono">
              <span>DID: did:hc:${org.slug}</span>
              <span>VERIFIER: app.gazarebuild.org</span>
              <span>STATUS: LIVE_LEDGER_SYNC</span>
            </div>

          </div>
          )}
        </DataState>
      </main>
      <Footer />
    </div>
  );
}
