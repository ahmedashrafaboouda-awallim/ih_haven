import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import { DataState } from "@/components/ui/data-state";
import { Button } from "@/components/ui/button";
import { FeatureCard, type FeatureTone } from "@/components/ui/feature-card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Megaphone,
  Phone,
  Mail,
  MapPin,
  Clock,
  Users,
  ArrowRight,
  Heart,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { PageMeta, ogImageUrl } from "@/components/seo/PageMeta";
import { ShareButtons } from "@/components/share/ShareButtons";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const URGENCIES = ["critical", "high", "medium", "low"] as const;
const CATEGORIES = [
  "food",
  "water",
  "medicine",
  "medical_supplies",
  "shelter",
  "clothing",
  "fuel",
  "evacuation",
  "psychosocial",
  "cash",
  "logistics",
  "other",
] as const;
const GOVS = [
  "North Gaza",
  "Gaza City",
  "Central Gaza",
  "Khan Yunis",
  "Rafah",
] as const;

const URGENCY_LABEL: Record<string, { ar: string; en: string; cls: string }> = {
  critical: {
    ar: "حرجة",
    en: "Critical",
    cls: "bg-destructive/15 text-destructive border-destructive/40 ring-1 ring-destructive/30",
  },
  high: {
    ar: "عالية",
    en: "High",
    cls: "bg-gold/15 text-gold border-gold/40 ring-1 ring-gold/30",
  },
  medium: {
    ar: "متوسّطة",
    en: "Medium",
    cls: "bg-primary/15 text-primary border-primary/40 ring-1 ring-primary/30",
  },
  low: {
    ar: "منخفضة",
    en: "Low",
    cls: "bg-muted text-muted-foreground border-border ring-1 ring-border",
  },
};

// Urgency → FeatureCard chip tone (keeps the page's amber/critical hierarchy).
const URGENCY_FTONE: Record<string, FeatureTone> = {
  critical: "rose",
  high: "gold",
  medium: "primary",
  low: "neutral",
};

const CATEGORY_LABEL: Record<string, { ar: string; en: string }> = {
  food: { ar: "طعام", en: "Food" },
  water: { ar: "ماء", en: "Water" },
  medicine: { ar: "دواء", en: "Medicine" },
  medical_supplies: { ar: "مستلزمات طبيّة", en: "Medical supplies" },
  shelter: { ar: "مأوى", en: "Shelter" },
  clothing: { ar: "ملابس", en: "Clothing" },
  fuel: { ar: "وقود", en: "Fuel" },
  evacuation: { ar: "إخلاء", en: "Evacuation" },
  psychosocial: { ar: "دعم نفسي", en: "Psychosocial" },
  cash: { ar: "تبرّع نقديّ", en: "Cash" },
  logistics: { ar: "لوجستيّات", en: "Logistics" },
  other: { ar: "أخرى", en: "Other" },
};

type PublicAppeal = {
  id: string;
  responderName: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  urgency: string;
  categories: string[];
  targetGovernorate: string;
  targetQuantity: string;
  deadline: string | null;
  contactPhone: string;
  contactEmail: string;
  contactNotes: string;
  publishedAt: string | null;
  responseCount: number;
  viewCount: number;
};

function timeRemaining(iso: string | null, isRtl: boolean): string | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return isRtl ? "انتهى الموعد" : "Deadline passed";
  const days = Math.floor(ms / (24 * 3600_000));
  const hours = Math.floor((ms % (24 * 3600_000)) / 3600_000);
  if (days > 0) {
    return isRtl
      ? `يتبقّى ${days.toLocaleString("ar-EG")} يوم`
      : `${days} day${days === 1 ? "" : "s"} left`;
  }
  return isRtl
    ? `يتبقّى ${hours.toLocaleString("ar-EG")} ساعة`
    : `${hours} hour${hours === 1 ? "" : "s"} left`;
}

export default function Appeals() {
  const { isRtl } = useLanguage();
  const [entries, setEntries] = useState<PublicAppeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [urgency, setUrgency] = useState<string>("");
  const [category, setCategory] = useState<string>("");
  const [governorate, setGovernorate] = useState<string>("");
  const [active, setActive] = useState<PublicAppeal | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    const params = new URLSearchParams();
    if (urgency) params.set("urgency", urgency);
    if (category) params.set("category", category);
    if (governorate) params.set("governorate", governorate);
    fetch(`${API_BASE}/appeals/public?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((j: { entries: PublicAppeal[] }) => {
        if (!cancelled) setEntries(j.entries ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setEntries([]);
          setError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [urgency, category, governorate]);

  useEffect(() => {
    return load();
  }, [load]);

  const counts = useMemo(() => {
    const byUrgency = entries.reduce<Record<string, number>>((acc, a) => {
      acc[a.urgency] = (acc[a.urgency] ?? 0) + 1;
      return acc;
    }, {});
    return { total: entries.length, byUrgency };
  }, [entries]);

  const pageTitle = isRtl
    ? "مَناشِدات حَيّة مِن غَزّة"
    : "Live Appeals from Gaza";
  const pageDesc = isRtl
    ? "كُلّ مُناشَدة هُنا أَطلَقها شَريكٌ مُوَثَّق عَلى الأَرض. اِقرَأها، تَواصَل مَعَه مُباشَرةً، أَو سَجِّل عَرضَ المُساعَدة."
    : "Every appeal here was posted by a verified partner on the ground. Read it, contact them directly, or register your offer of help.";

  return (
    <div
      // `dark` scopes the semantic tokens to their bright dark-mode values so
      // primary/gold/destructive badges stay high-contrast on this always-dark
      // surface regardless of the app's active light/dark theme.
      className="dark min-h-screen bg-gradient-to-b from-[#0a1f1c] via-[#0a1f1c] to-[#06120f] text-[#f5efe1]"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <PageMeta
        title={pageTitle}
        description={pageDesc}
        image={ogImageUrl({
          title: pageTitle,
          subtitle: pageDesc,
          kind: "appeal",
          bg: "/partners/audience-public.webp",
        })}
        type="website"
      />
      <Navbar />
      <div id="main-content" tabIndex={-1} className="outline-none" />

      <section className="relative overflow-hidden border-b border-amber-200/10">
        <div
          aria-hidden
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 30% 30%, rgba(212,185,106,0.18) 0%, transparent 45%), radial-gradient(circle at 70% 70%, rgba(220,38,38,0.10) 0%, transparent 50%)",
          }}
        />
        <div className="relative max-w-6xl mx-auto px-6 py-16 md:py-24">
          <div className="eyebrow-mono rounded-full border border-amber-200/30 bg-amber-200/5 px-3 py-1 text-amber-200">
            <Megaphone className="h-3 w-3" aria-hidden />
            {isRtl ? "مناشدات الميدان" : "Calls from the field"}
          </div>
          <h1
            className="mt-5 font-serif text-4xl md:text-6xl leading-[1.1]"
            style={{
              fontFamily: isRtl
                ? "'Noto Naskh Arabic', serif"
                : "'Cormorant Garamond', serif",
            }}
          >
            {isRtl
              ? "مناشدات حيّة من الجمعيّات والمبادرات في غزّة"
              : "Live appeals from Gaza's organizations and initiatives"}
          </h1>
          <p className="mt-5 max-w-2xl text-base md:text-lg text-[#f5efe1]/75 leading-relaxed">
            {isRtl
              ? "كلّ مناشدة هنا أَطلَقها شريكٌ موثَّق على الأرض. اقرأها، تواصل معه مباشرةً، أو سَجِّل عرض المساعدة وسيصل إليه فورًا."
              : "Every appeal here was posted by a verified partner on the ground. Read it, contact them directly, or register your offer of help and it will reach them instantly."}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <div className="rounded-2xl border border-amber-200/20 bg-black/20 backdrop-blur px-5 py-3">
              <div className="text-[10px] uppercase tracking-[0.28em] text-amber-200/70">
                {isRtl ? "مناشدة فعّالة" : "Active appeals"}
              </div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">
                {loading ? "…" : isRtl ? counts.total.toLocaleString("ar-EG") : counts.total}
              </div>
            </div>
            {(["critical", "high"] as const).map((u) => (
              <div
                key={u}
                className={`rounded-2xl border bg-black/20 backdrop-blur px-5 py-3 ${URGENCY_LABEL[u].cls}`}
              >
                <div className="text-[10px] uppercase tracking-[0.28em] opacity-80">
                  {isRtl ? URGENCY_LABEL[u].ar : URGENCY_LABEL[u].en}
                </div>
                <div className="mt-1 text-2xl font-semibold tabular-nums">
                  {loading
                    ? "…"
                    : isRtl
                      ? (counts.byUrgency[u] ?? 0).toLocaleString("ar-EG")
                      : (counts.byUrgency[u] ?? 0)}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8">
            <ShareButtons
              title={pageTitle}
              text={pageDesc}
              testIdPrefix="appeals-share"
              variant="compact"
              tone="onDark"
            />
          </div>
        </div>
      </section>

      {/* Filters */}
      <section className="border-b border-white/5 bg-[#06120f]/60 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-4 flex flex-wrap items-center gap-3">
          <FilterSelect
            label={isRtl ? "الأولويّة" : "Urgency"}
            value={urgency}
            onChange={setUrgency}
            options={URGENCIES.map((u) => ({
              value: u,
              label: isRtl ? URGENCY_LABEL[u].ar : URGENCY_LABEL[u].en,
            }))}
            isRtl={isRtl}
          />
          <FilterSelect
            label={isRtl ? "الفئة" : "Category"}
            value={category}
            onChange={setCategory}
            options={CATEGORIES.map((c) => ({
              value: c,
              label: isRtl ? CATEGORY_LABEL[c].ar : CATEGORY_LABEL[c].en,
            }))}
            isRtl={isRtl}
          />
          <FilterSelect
            label={isRtl ? "المحافظة" : "Governorate"}
            value={governorate}
            onChange={setGovernorate}
            options={GOVS.map((g) => ({ value: g, label: g }))}
            isRtl={isRtl}
          />
          {(urgency || category || governorate) && (
            <button
              type="button"
              onClick={() => {
                setUrgency("");
                setCategory("");
                setGovernorate("");
              }}
              className="text-xs text-[#f5efe1]/50 hover:text-[#f5efe1] underline underline-offset-4"
            >
              {isRtl ? "مسح الفلاتر" : "Clear filters"}
            </button>
          )}
        </div>
      </section>

      {/* List */}
      <section className="max-w-6xl mx-auto px-6 py-10">
        <DataState
          isLoading={loading}
          isError={error}
          isEmpty={entries.length === 0}
          onRetry={() => load()}
          icon={Megaphone}
          skeletonRows={6}
          emptyTitle={
            isRtl
              ? "لا توجد مناشدات نشطة بهذه المعايير الآن."
              : "No active appeals match these filters right now."
          }
          emptyDescription={
            isRtl
              ? "إذا كنتَ شريكًا موثَّقًا، يمكنك نشر مناشدتك من لوحة التحكّم."
              : "If you are a verified partner, you can post yours from the dashboard."
          }
          emptyAction={
            <Button
              asChild
              variant="outline"
              className="bg-transparent border-amber-200/30 text-[#f5efe1] hover:bg-amber-200/10 hover:text-[#f5efe1]"
            >
              <Link href="/dashboard/my-appeals">
                {isRtl ? "افتح لوحة التحكّم" : "Open partner dashboard"}
                <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" aria-hidden />
              </Link>
            </Button>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {entries.map((a) => (
              <AppealCard
                key={a.id}
                appeal={a}
                isRtl={isRtl}
                onOpen={() => setActive(a)}
              />
            ))}
          </div>
        </DataState>
      </section>

      {active && (
        <AppealDialog
          appeal={active}
          isRtl={isRtl}
          onClose={() => setActive(null)}
          onResponded={() => {
            setEntries((prev) =>
              prev.map((p) =>
                p.id === active.id
                  ? { ...p, responseCount: p.responseCount + 1 }
                  : p,
              ),
            );
            setActive((cur) =>
              cur ? { ...cur, responseCount: cur.responseCount + 1 } : cur,
            );
          }}
        />
      )}

      <Footer />
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  isRtl,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  isRtl: boolean;
}) {
  return (
    <Select value={value || "__all"} onValueChange={(v) => onChange(v === "__all" ? "" : v)}>
      <SelectTrigger aria-label={label} className="h-9 w-auto min-w-[150px] bg-black/30 border-white/10 text-[#f5efe1]">
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__all">{isRtl ? `كلّ ${label}` : `All ${label.toLowerCase()}`}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function AppealCard({
  appeal,
  isRtl,
  onOpen,
}: {
  appeal: PublicAppeal;
  isRtl: boolean;
  onOpen: () => void;
}) {
  const title = isRtl
    ? appeal.titleAr || appeal.titleEn
    : appeal.titleEn || appeal.titleAr;
  const body = isRtl
    ? appeal.bodyAr || appeal.bodyEn
    : appeal.bodyEn || appeal.bodyAr;
  const urgency = URGENCY_LABEL[appeal.urgency];
  const remaining = timeRemaining(appeal.deadline, isRtl);

  return (
    <FeatureCard
      variant="glass"
      onCardClick={onOpen}
      data-testid={`appeal-card-${appeal.id}`}
      className="bg-black/30 border-white/10 hover:border-amber-200/30 hover:bg-black/30"
      motif
      motifTone={URGENCY_FTONE[appeal.urgency] ?? "neutral"}
      badge={<Megaphone className="h-5 w-5" aria-hidden />}
      badgeClassName="bg-amber-200/15 text-amber-200"
      status={{ label: isRtl ? urgency.ar : urgency.en, tone: URGENCY_FTONE[appeal.urgency] ?? "neutral" }}
      title={title || (isRtl ? "مناشدة" : "Appeal")}
    >
      <div className="mt-1 text-xs text-[#f5efe1]/60">
        {appeal.responderName}
      </div>

      {body && (
        <p className="mt-3 text-sm text-[#f5efe1]/75 line-clamp-3 leading-relaxed">
          {body}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-1.5">
        {appeal.categories.slice(0, 4).map((c) => (
          <span
            key={c}
            className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-[#f5efe1]/70"
          >
            {isRtl ? CATEGORY_LABEL[c]?.ar ?? c : CATEGORY_LABEL[c]?.en ?? c}
          </span>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 text-xs text-[#f5efe1]/55">
        <div className="inline-flex items-center gap-3 min-w-0">
          {appeal.targetGovernorate && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3 w-3" aria-hidden />
              <span className="truncate">{appeal.targetGovernorate}</span>
            </span>
          )}
          {remaining && (
            <span className="inline-flex items-center gap-1.5 text-amber-200/80 shrink-0">
              <Clock className="h-3 w-3" aria-hidden />
              {remaining}
            </span>
          )}
        </div>
        <div className="inline-flex items-center gap-1.5 shrink-0">
          <Users className="h-3 w-3" aria-hidden />
          <span>
            {isRtl
              ? appeal.responseCount.toLocaleString("ar-EG")
              : appeal.responseCount}
          </span>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-white/5 flex items-center justify-between text-xs text-amber-200 group-hover:text-amber-100 transition-colors">
        <span>{isRtl ? "اقرأ كلّ التفاصيل" : "Read full appeal"}</span>
        <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
      </div>
    </FeatureCard>
  );
}

function AppealDialog({
  appeal,
  isRtl,
  onClose,
  onResponded,
}: {
  appeal: PublicAppeal;
  isRtl: boolean;
  onClose: () => void;
  onResponded: () => void;
}) {
  const [helperName, setHelperName] = useState("");
  const [helperContact, setHelperContact] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const urgency = URGENCY_LABEL[appeal.urgency];
  const title = isRtl
    ? appeal.titleAr || appeal.titleEn
    : appeal.titleEn || appeal.titleAr;
  const body = isRtl
    ? appeal.bodyAr || appeal.bodyEn
    : appeal.bodyEn || appeal.bodyAr;

  const handleSubmit = async () => {
    setErr(null);
    if (!helperName.trim()) {
      setErr(isRtl ? "اسمك مطلوب." : "Your name is required.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${API_BASE}/appeals/public/${appeal.id}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          helperName: helperName.trim(),
          helperContact: helperContact.trim(),
          message: message.trim(),
        }),
      });
      if (!r.ok) {
        setErr(
          isRtl
            ? "تعذّر إرسال عرض المساعدة. حاول لاحقًا."
            : "Could not send your offer. Please try again.",
        );
      } else {
        const data = (await r.json().catch(() => ({}))) as {
          alreadyRecorded?: boolean;
        };
        setDone(true);
        // Only bump the local counter when this was a fresh response.
        // Repeat clicks from the same IP must not inflate the badge.
        if (!data.alreadyRecorded) onResponded();
      }
    } catch {
      setErr(isRtl ? "خطأ في الشبكة." : "Network error.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="max-w-2xl bg-[#0a1f1c] border-amber-200/20 text-[#f5efe1]"
        dir={isRtl ? "rtl" : "ltr"}
      >
        <DialogHeader>
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="outline" className={`${urgency.cls} text-[10px] uppercase tracking-[0.18em]`}>
              {isRtl ? urgency.ar : urgency.en}
            </Badge>
            {appeal.targetGovernorate && (
              <span className="text-xs text-[#f5efe1]/60 inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" aria-hidden />
                {appeal.targetGovernorate}
              </span>
            )}
            {appeal.targetQuantity && (
              <span className="text-xs text-amber-200/80">· {appeal.targetQuantity}</span>
            )}
          </div>
          <DialogTitle className="text-2xl font-semibold leading-tight">
            {title || (isRtl ? "مناشدة" : "Appeal")}
          </DialogTitle>
          <DialogDescription className="text-[#f5efe1]/70">
            {appeal.responderName}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {body && (
            <p className="text-sm text-[#f5efe1]/85 leading-relaxed whitespace-pre-wrap">
              {body}
            </p>
          )}

          {appeal.categories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {appeal.categories.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center rounded-full border border-amber-200/20 bg-amber-200/5 px-2.5 py-0.5 text-[11px] text-amber-200/90"
                >
                  {isRtl ? CATEGORY_LABEL[c]?.ar ?? c : CATEGORY_LABEL[c]?.en ?? c}
                </span>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-black/30 p-4 space-y-2">
            <div className="eyebrow-mono text-amber-200/70">
              {isRtl ? "كيف تساعد مباشرةً" : "Reach the partner directly"}
            </div>
            {appeal.contactPhone && (
              <div className="flex items-center gap-2 text-sm">
                <Phone className="h-4 w-4 text-amber-200/70" aria-hidden />
                <a href={`tel:${appeal.contactPhone}`} className="text-[#f5efe1] hover:text-amber-200">
                  {appeal.contactPhone}
                </a>
              </div>
            )}
            {appeal.contactEmail && (
              <div className="flex items-center gap-2 text-sm">
                <Mail className="h-4 w-4 text-amber-200/70" aria-hidden />
                <a href={`mailto:${appeal.contactEmail}`} className="text-[#f5efe1] hover:text-amber-200">
                  {appeal.contactEmail}
                </a>
              </div>
            )}
            {appeal.contactNotes && (
              <p className="text-xs text-[#f5efe1]/60 mt-1">{appeal.contactNotes}</p>
            )}
          </div>

          {done ? (
            <div
              className="rounded-xl border border-primary/30 bg-primary/10 p-4 flex items-center gap-3"
              data-testid="appeal-respond-success"
            >
              <CheckCircle2 className="h-5 w-5 text-primary" aria-hidden />
              <p className="text-sm text-primary">
                {isRtl
                  ? "وصل عرضك إلى الشريك. شكرًا — هذا ما يصنع الفرق."
                  : "Your offer has reached the partner. Thank you — this is what makes the difference."}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200/20 bg-amber-200/5 p-4 space-y-3">
              <div className="flex items-center gap-2 text-amber-200">
                <Heart className="h-4 w-4" aria-hidden />
                <h4 className="text-sm font-medium">
                  {isRtl ? "اعرض مساعدتك" : "Offer your help"}
                </h4>
              </div>
              <p className="text-xs text-[#f5efe1]/65">
                {isRtl
                  ? "سيرى الشريك اسمك ووسيلة التواصل (إن أَدخلتها) ورسالتك. لن نُشارك معلوماتك علنًا."
                  : "The partner will see your name, contact (if provided), and message. Your details remain private."}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  aria-label={isRtl ? "اسمك" : "Your name"}
                  placeholder={isRtl ? "اسمك" : "Your name"}
                  value={helperName}
                  onChange={(e) => setHelperName(e.target.value)}
                  className="bg-black/40 border-white/10 text-[#f5efe1] placeholder:text-[#f5efe1]/40"
                  data-testid="appeal-respond-name"
                />
                <Input
                  aria-label={isRtl ? "هاتف أو بريد (اختياري)" : "Phone or email (optional)"}
                  placeholder={isRtl ? "هاتف أو بريد (اختياري)" : "Phone or email (optional)"}
                  value={helperContact}
                  onChange={(e) => setHelperContact(e.target.value)}
                  className="bg-black/40 border-white/10 text-[#f5efe1] placeholder:text-[#f5efe1]/40"
                  data-testid="appeal-respond-contact"
                />
              </div>
              <Textarea
                aria-label={isRtl ? "ماذا تستطيع تقديمه؟ (اختياري)" : "What can you offer? (optional)"}
                placeholder={isRtl ? "ماذا تستطيع تقديمه؟ (اختياري)" : "What can you offer? (optional)"}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
                className="bg-black/40 border-white/10 text-[#f5efe1] placeholder:text-[#f5efe1]/40"
                data-testid="appeal-respond-message"
              />
              {err && <p className="text-xs text-destructive">{err}</p>}
              <Button
                onClick={handleSubmit}
                disabled={submitting}
                className="w-full bg-amber-200 text-[#0a1f1c] hover:bg-amber-100 font-medium"
                data-testid="appeal-respond-submit"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    <span className="sr-only">{isRtl ? "جارٍ الإرسال" : "Sending"}</span>
                  </>
                ) : isRtl ? (
                  "أرسل عرضي"
                ) : (
                  "Send my offer"
                )}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
