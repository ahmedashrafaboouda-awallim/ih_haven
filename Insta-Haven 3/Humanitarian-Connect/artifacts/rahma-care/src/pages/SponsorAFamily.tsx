import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { DataState } from "@/components/ui/data-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FeatureCard } from "@/components/ui/feature-card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Heart,
  Users,
  Globe2,
  HandHeart,
  Loader2,
  CheckCircle2,
  MapPin,
  Sparkles,
  Copy,
  Star,
} from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { PageMeta, ogImageUrl } from "@/components/seo/PageMeta";
import { ShareButtons } from "@/components/share/ShareButtons";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const NEEDS = [
  "food",
  "water",
  "medicine",
  "shelter",
  "clothing",
  "fuel",
  "school",
  "hygiene",
  "infant_care",
  "elder_care",
  "disability_care",
  "rent",
] as const;

const NEED_LABEL: Record<string, { ar: string; en: string }> = {
  food: { ar: "طعام", en: "Food" },
  water: { ar: "ماء", en: "Water" },
  medicine: { ar: "دواء", en: "Medicine" },
  shelter: { ar: "مأوى", en: "Shelter" },
  clothing: { ar: "ملابس", en: "Clothing" },
  fuel: { ar: "وقود", en: "Fuel" },
  school: { ar: "مدرسة", en: "School" },
  hygiene: { ar: "نظافة", en: "Hygiene" },
  infant_care: { ar: "رعاية رُضَّع", en: "Infant care" },
  elder_care: { ar: "رعاية مسنّين", en: "Elder care" },
  disability_care: { ar: "ذوو إعاقة", en: "Disability care" },
  rent: { ar: "إيجار", en: "Rent" },
};

const GOVS = [
  "North Gaza",
  "Gaza City",
  "Central Gaza",
  "Khan Yunis",
  "Rafah",
] as const;

const GOV_LABEL: Record<string, { ar: string; en: string }> = {
  "North Gaza": { ar: "شمال غزّة", en: "North Gaza" },
  "Gaza City": { ar: "مدينة غزّة", en: "Gaza City" },
  "Central Gaza": { ar: "الوسطى", en: "Central Gaza" },
  "Khan Yunis": { ar: "خان يونس", en: "Khan Yunis" },
  Rafah: { ar: "رفح", en: "Rafah" },
};

interface FamilyEntry {
  id: string;
  responderName: string;
  familyCodeAr: string;
  familyCodeEn: string;
  householdSize: number;
  childrenCount: number;
  elderCount: number;
  disabilityCount: number;
  governorate: string;
  originAreaAr: string;
  originAreaEn: string;
  storyAr: string;
  storyEn: string;
  urgentNeeds: string[];
  monthlyNeedUsd: number;
  targetSponsors: number;
  activeSponsorCount: number;
  pledgedAmountUsd: number;
  publishedAt: string | null;
  lastVerifiedAt: string | null;
}

interface Stats {
  total: number;
  seeking: number;
  fulfilled: number;
  sponsors: number;
  countries: number;
  monthlyUsd: number;
}

interface WallEntry {
  id: string;
  sponsorName: string;
  sponsorCountry: string;
  monthlyAmountUsd: number;
  commitmentMonths: number;
  createdAt: string;
  familyCodeAr: string | null;
  familyCodeEn: string | null;
}

export default function SponsorAFamily() {
  const { language } = useLanguage();
  const isAr = language === "ar";
  const dir = isAr ? "rtl" : "ltr";

  const [entries, setEntries] = useState<FamilyEntry[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [wall, setWall] = useState<WallEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [governorate, setGovernorate] = useState<string>("all");
  const [need, setNeed] = useState<string>("all");
  const [active, setActive] = useState<FamilyEntry | null>(null);

  async function reload() {
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams();
      if (governorate !== "all") params.set("governorate", governorate);
      if (need !== "all") params.set("need", need);
      const [a, b, c] = await Promise.all([
        fetch(`${API_BASE}/family-sponsorships/public?${params.toString()}`).then((r) =>
          r.json(),
        ),
        fetch(`${API_BASE}/family-sponsorships/public/stats`).then((r) => r.json()),
        fetch(`${API_BASE}/family-sponsorships/public/wall`).then((r) => r.json()),
      ]);
      setEntries(a.entries ?? []);
      setStats(b);
      setWall(c.entries ?? []);
    } catch {
      setEntries([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reload();
  }, [governorate, need]);

  const sortedEntries = useMemo(() => {
    return [...entries].sort((a, b) => {
      const aLeft = a.targetSponsors - a.activeSponsorCount;
      const bLeft = b.targetSponsors - b.activeSponsorCount;
      return bLeft - aLeft;
    });
  }, [entries]);

  const pageTitle = isAr
    ? "كَفالة عائِلة في غَزّة"
    : "Sponsor a Gaza Family";
  const pageDesc = isAr
    ? "اِختَر عائِلة مُتَحَقَّقًا مِنها مِن قِبَل شَريك إِنسانيّ مُعتَمَد، وَتَعَهَّد بِدَعم شَهريّ يُنَسَّق عَبر الشَّريك. لا وَسَطاء وَلا أَسماء حَقيقيّة."
    : "Choose a family verified by a trusted humanitarian partner and commit to a monthly amount coordinated through that partner. No middlemen, no real names.";

  return (
    <div dir={dir} className="min-h-screen bg-slate-950 text-slate-100">
      <PageMeta
        title={pageTitle}
        description={pageDesc}
        image={ogImageUrl({
          title: pageTitle,
          subtitle: pageDesc,
          kind: "family",
          bg: "/home/closing.webp",
        })}
        type="website"
      />
      <Navbar />
      <div id="main-content" tabIndex={-1} className="outline-none" />

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-rose-950 via-slate-950 to-emerald-950 border-b border-white/5">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_30%_20%,rgba(244,63,94,0.4),transparent_60%),radial-gradient(circle_at_70%_70%,rgba(16,185,129,0.4),transparent_55%)]" />
        <div className="relative mx-auto max-w-6xl px-6 py-12 sm:py-16">
          <Badge className="mb-5 bg-rose-500/15 text-rose-200 border border-rose-500/40 ring-1 ring-rose-500/30">
            <Heart className="me-2 h-3.5 w-3.5" />
            {isAr ? "كَفَالة عائلة" : "Sponsor a Family"}
          </Badge>
          <h1 className="text-display-1 text-balance">
            {isAr
              ? "كُن سندًا لعائلة في غزّة"
              : "Be a Lifeline for a Gaza Family"}
          </h1>
          <p className="mt-5 max-w-3xl text-lg text-slate-300 leading-relaxed">
            {isAr
              ? "اختر عائلة متحقَّقة من قِبَل شريك إنسانيّ معتمد، وتعَهَّد بدعم شهريّ يصلها مباشرة. لا وَسَطاء، لا أَسماء حقيقيّة على المنصّة — فقط رمز عائلة، قصّة قصيرة، واحتياج مُوَثَّق."
              : "Choose a family verified by a trusted humanitarian partner and commit to a monthly amount that reaches them directly. No middlemen, no real names exposed — just a family code, a short story, and a documented need."}
          </p>

          {stats && (
            <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-4xl">
              <StatCard
                value={stats.seeking}
                label={isAr ? "عائلة تنتظر" : "Families seeking"}
                accent="text-rose-300"
                icon={<Users className="h-4 w-4" />}
              />
              <StatCard
                value={stats.sponsors}
                label={isAr ? "كافل نَشِط" : "Active sponsors"}
                accent="text-emerald-300"
                icon={<HandHeart className="h-4 w-4" />}
              />
              <StatCard
                value={stats.countries}
                label={isAr ? "دولة شاركت" : "Countries pledged"}
                accent="text-sky-300"
                icon={<Globe2 className="h-4 w-4" />}
              />
              <StatCard
                value={`$${stats.monthlyUsd.toLocaleString()}`}
                label={isAr ? "شهريًّا مُتعَهَّد به" : "Pledged monthly"}
                accent="text-amber-300"
                icon={<Sparkles className="h-4 w-4" />}
              />
            </div>
          )}

          <div className="mt-8">
            <ShareButtons
              title={pageTitle}
              text={pageDesc}
              testIdPrefix="sponsor-share"
              variant="compact"
              tone="onDark"
            />
          </div>
        </div>
      </section>

      {/* Filters */}
      <section className="sticky top-16 z-20 border-b border-white/5 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto max-w-6xl px-6 py-4 flex flex-wrap items-center gap-3">
          <Select value={governorate} onValueChange={setGovernorate}>
            <SelectTrigger
              className="w-44 bg-slate-900/60 border-white/10"
              data-testid="filter-gov"
              aria-label={isAr ? "تصفية حسب المحافظة" : "Filter by governorate"}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{isAr ? "كلّ المحافظات" : "All governorates"}</SelectItem>
              {GOVS.map((g) => (
                <SelectItem key={g} value={g}>
                  {GOV_LABEL[g]?.[isAr ? "ar" : "en"] ?? g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={need} onValueChange={setNeed}>
            <SelectTrigger
              className="w-44 bg-slate-900/60 border-white/10"
              data-testid="filter-need"
              aria-label={isAr ? "تصفية حسب الحاجة" : "Filter by need"}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{isAr ? "كلّ الاحتياجات" : "All needs"}</SelectItem>
              {NEEDS.map((n) => (
                <SelectItem key={n} value={n}>
                  {NEED_LABEL[n]?.[isAr ? "ar" : "en"] ?? n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="ms-auto text-sm text-slate-400">
            {isAr
              ? `${sortedEntries.length} عائلة معروضة`
              : `${sortedEntries.length} families`}
          </span>
        </div>
      </section>

      {/* Grid */}
      <section className="mx-auto max-w-6xl px-6 py-10">
        <DataState
          isLoading={loading}
          isError={error}
          isEmpty={sortedEntries.length === 0}
          onRetry={() => reload()}
          icon={HandHeart}
          skeletonRows={6}
          emptyTitle={
            isAr
              ? "لا توجد عائلات تنتظر الكفالة الآن."
              : "No families are awaiting sponsorship right now."
          }
          emptyDescription={
            isAr
              ? "جرّب تغيير المرشِّحات أو عُد لاحقًا — تُضاف عائلات متحقَّق منها باستمرار."
              : "Try adjusting the filters or check back soon — verified families are added regularly."
          }
        >
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {sortedEntries.map((f) => (
              <FamilyCard
                key={f.id}
                family={f}
                isAr={isAr}
                onOpen={() => setActive(f)}
              />
            ))}
          </div>
        </DataState>
      </section>

      {/* Sponsor wall */}
      {wall.length > 0 && (
        <section className="border-t border-white/5 bg-slate-900/30">
          <div className="mx-auto max-w-6xl px-6 py-12">
            <div className="flex items-center gap-2 mb-5">
              <Star className="h-5 w-5 text-amber-300" />
              <h2 className="text-xl font-semibold">
                {isAr ? "جدار الكافلين" : "Sponsor wall"}
              </h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {wall.map((w) => (
                <Card
                  key={w.id}
                  className="bg-slate-900/60 border-white/10 p-4"
                >
                  <p className="text-sm text-slate-200">
                    {isAr ? (
                      <>
                        <span className="font-semibold">{w.sponsorName}</span>
                        {w.sponsorCountry && <> من {w.sponsorCountry}</>}
                        {" تَعَهَّد بـ "}
                        <span className="text-emerald-300 font-semibold">
                          ${w.monthlyAmountUsd}/شهر
                        </span>
                        {" لمدة "}
                        {w.commitmentMonths} شهر
                        {w.familyCodeAr && (
                          <>
                            {" لـ "}
                            <span className="text-rose-300">{w.familyCodeAr}</span>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="font-semibold">{w.sponsorName}</span>
                        {w.sponsorCountry && <> from {w.sponsorCountry}</>}
                        {" pledged "}
                        <span className="text-emerald-300 font-semibold">
                          ${w.monthlyAmountUsd}/mo
                        </span>
                        {" for "}
                        {w.commitmentMonths} months
                        {w.familyCodeEn && (
                          <>
                            {" to "}
                            <span className="text-rose-300">{w.familyCodeEn}</span>
                          </>
                        )}
                      </>
                    )}
                  </p>
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}

      <Footer />

      {active && (
        <SponsorDialog
          family={active}
          isAr={isAr}
          onClose={() => setActive(null)}
          onPledged={() => {
            reload();
          }}
        />
      )}
    </div>
  );
}

function StatCard({
  value,
  label,
  accent,
  icon,
}: {
  value: number | string;
  label: string;
  accent: string;
  icon: React.ReactNode;
}) {
  return (
    <Card className="bg-slate-900/60 border-white/10 p-4">
      <div className={`flex items-center gap-2 text-xs ${accent}`}>
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-2 text-3xl font-bold tabular-nums">{value}</div>
    </Card>
  );
}

function FamilyCard({
  family,
  isAr,
  onOpen,
}: {
  family: FamilyEntry;
  isAr: boolean;
  onOpen: () => void;
}) {
  const left = Math.max(0, family.targetSponsors - family.activeSponsorCount);
  const pct = Math.min(
    100,
    Math.round((family.activeSponsorCount / Math.max(1, family.targetSponsors)) * 100),
  );
  const code = isAr ? family.familyCodeAr : family.familyCodeEn;
  const story = isAr ? family.storyAr : family.storyEn;
  const origin = isAr ? family.originAreaAr : family.originAreaEn;
  const govLabel = GOV_LABEL[family.governorate]?.[isAr ? "ar" : "en"] ?? family.governorate;
  return (
    <FeatureCard
      variant="glass"
      onCardClick={onOpen}
      data-testid={`family-card-${family.id}`}
      className="bg-slate-900/60 border-white/10 hover:border-rose-500/30 hover:bg-slate-900/60"
      motif
      motifTone="rose"
      badge={<Heart className="h-5 w-5" aria-hidden />}
      badgeClassName="bg-rose-500/15 text-rose-300"
      title={<span className="text-rose-300">{code}</span>}
    >
      <p className="mt-1 text-xs text-slate-400 flex items-center gap-2">
        <MapPin className="h-3 w-3" />
        {origin || "—"}
        {govLabel && <span>· {govLabel}</span>}
      </p>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
        <Stat n={family.householdSize} l={isAr ? "أفراد" : "members"} />
        <Stat n={family.childrenCount} l={isAr ? "أطفال" : "children"} />
        <Stat
          n={family.disabilityCount + family.elderCount}
          l={isAr ? "هَشِّون" : "vulnerable"}
        />
      </div>
      <p className="mt-4 text-sm text-slate-300 line-clamp-3 leading-relaxed">{story}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {family.urgentNeeds.slice(0, 4).map((n) => (
          <Badge
            key={n}
            className="bg-amber-500/10 text-amber-200 border border-amber-500/30"
          >
            {NEED_LABEL[n]?.[isAr ? "ar" : "en"] ?? n}
          </Badge>
        ))}
      </div>
      <div className="mt-auto pt-4 space-y-2">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-slate-400">
            {isAr ? "الحاجة الشهريّة" : "Monthly need"}
          </span>
          <span className="text-emerald-300 font-bold tabular-nums">
            ${family.monthlyNeedUsd}
          </span>
        </div>
        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-rose-500"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            {family.activeSponsorCount}/{family.targetSponsors}{" "}
            {isAr ? "كافل" : "sponsors"}
          </span>
          <span>
            {left > 0
              ? isAr
                ? `يحتاج ${left} كافل بعد`
                : `${left} sponsors needed`
              : isAr
                ? "اكتمل!"
                : "Fulfilled!"}
          </span>
        </div>
      </div>
      <Button
        type="button"
        className="mt-4 w-full bg-rose-500 hover:bg-rose-400 text-white"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        data-testid={`btn-sponsor-${family.id}`}
      >
        <HandHeart className="me-2 h-4 w-4" />
        {isAr ? "أُريد كَفالتها" : "Sponsor this family"}
      </Button>
    </FeatureCard>
  );
}

function Stat({ n, l }: { n: number; l: string }) {
  return (
    <div className="rounded-lg bg-slate-800/50 px-2 py-2">
      <div className="text-base font-bold text-slate-100 tabular-nums">{n}</div>
      <div className="text-[10px] text-slate-400">{l}</div>
    </div>
  );
}

function SponsorDialog({
  family,
  isAr,
  onClose,
  onPledged,
}: {
  family: FamilyEntry;
  isAr: boolean;
  onClose: () => void;
  onPledged: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("");
  const [amount, setAmount] = useState(50);
  const [months, setMonths] = useState(6);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    pledgeReference?: string;
  } | null>(null);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `${API_BASE}/family-sponsorships/public/${family.id}/pledge`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sponsorName: name,
            sponsorEmail: email,
            sponsorCountry: country.toUpperCase().slice(0, 2),
            monthlyAmountUsd: amount,
            commitmentMonths: months,
            [isAr ? "noteAr" : "noteEn"]: note,
          }),
        },
      );
      const j = await res.json();
      if (!res.ok) {
        setError(j.error ?? "Failed");
        return;
      }
      setSuccess(j);
      // Refresh the family list either way — counters bump only when
      // a new pledge inserts, but a duplicate may have happened across
      // tabs and the cached counts could be stale.
      onPledged();
    } catch (e) {
      setError(String(e));
    } finally {
      setSubmitting(false);
    }
  }

  const code = isAr ? family.familyCodeAr : family.familyCodeEn;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-slate-900 border-white/10 text-slate-100 max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-rose-300 flex items-center gap-2">
            <Heart className="h-5 w-5" />
            {isAr ? `كَفالة ${code}` : `Sponsor ${code}`}
          </DialogTitle>
          <DialogDescription className="text-slate-400">
            {isAr
              ? "تعَهُّدك تنسيقيّ على المنصّة، والشريك المعتمد يتابع الإيصال للعائلة."
              : "Your pledge is a coordination commitment; the verified partner follows up on delivery to the family."}
          </DialogDescription>
        </DialogHeader>
        {success ? (
          <div className="space-y-4 text-center py-4">
            <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
            <p className="text-emerald-200 font-semibold">
              {isAr ? "جزاك الله خيرًا" : "Thank you for your pledge"}
            </p>
            <div className="rounded-lg bg-slate-800 border border-white/10 p-4">
              <p className="text-xs text-slate-400 mb-1">
                {isAr ? "رمز التعَهُّد" : "Pledge reference"}
              </p>
              <div className="flex items-center justify-center gap-2 text-2xl font-mono text-rose-300">
                {success.pledgeReference}
                <button
                  onClick={() =>
                    navigator.clipboard?.writeText(success.pledgeReference ?? "")
                  }
                  className="text-slate-400 hover:text-slate-200"
                  aria-label={isAr ? "نسخ رمز التعَهُّد" : "Copy pledge reference"}
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {isAr
                  ? "احتفظ بالرمز كإثبات لتعَهُّدك."
                  : "Keep this reference as proof of your pledge."}
              </p>
            </div>
            <Button onClick={onClose} className="w-full">
              {isAr ? "إغلاق" : "Close"}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <Input
              placeholder={isAr ? "اسمك" : "Your name"}
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="input-sponsor-name"
              aria-label={isAr ? "اسمك" : "Your name"}
            />
            <Input
              type="email"
              placeholder={isAr ? "بريدك الإلكترونيّ" : "Your email"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              data-testid="input-sponsor-email"
              aria-label={isAr ? "بريدك الإلكترونيّ" : "Your email"}
            />
            <Input
              placeholder={isAr ? "رمز الدولة (مثل JO)" : "Country code (e.g. US)"}
              maxLength={2}
              value={country}
              onChange={(e) => setCountry(e.target.value.toUpperCase())}
              data-testid="input-sponsor-country"
              aria-label={isAr ? "رمز الدولة (مثل JO)" : "Country code (e.g. US)"}
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">
                  {isAr ? "المبلغ الشهريّ ($)" : "Monthly amount ($)"}
                </label>
                <Input
                  type="number"
                  min={5}
                  max={5000}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  data-testid="input-sponsor-amount"
                  aria-label={isAr ? "المبلغ الشهريّ ($)" : "Monthly amount ($)"}
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">
                  {isAr ? "عدد الأشهر" : "Commitment (months)"}
                </label>
                <Input
                  type="number"
                  min={1}
                  max={60}
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value))}
                  data-testid="input-sponsor-months"
                  aria-label={isAr ? "عدد الأشهر" : "Commitment (months)"}
                />
              </div>
            </div>
            <Textarea
              placeholder={
                isAr
                  ? "كلمة من قلبك للعائلة (اختياريّ)"
                  : "A note from your heart to the family (optional)"
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              data-testid="input-sponsor-note"
              aria-label={
                isAr
                  ? "كلمة من قلبك للعائلة (اختياريّ)"
                  : "A note from your heart to the family (optional)"
              }
            />
            <p className="text-xs text-slate-500 text-center">
              {isAr
                ? `إجماليّ التزامك: $${amount * months} على ${months} أشهر`
                : `Total commitment: $${amount * months} over ${months} months`}
            </p>
            {error && <p className="text-sm text-rose-400">{error}</p>}
            <Button
              onClick={submit}
              disabled={submitting || !name || !email || amount < 5}
              className="w-full bg-rose-500 hover:bg-rose-400"
              data-testid="btn-submit-pledge"
            >
              {submitting && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {isAr ? "أتعَهَّد الآن" : "Pledge now"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
