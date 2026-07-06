import { useMemo, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  ExternalLink,
  Heart,
  ShieldCheck,
  Globe2,
  Building2,
} from "lucide-react";
import {
  HUMANITARIAN_ORGS,
  ORG_CATEGORIES,
  ORG_SCOPES,
  faviconUrlFor,
  type HumanitarianOrg,
  type OrgCategory,
  type OrgScope,
} from "@/lib/humanitarian-orgs";
import { PageMeta, ogImageUrl } from "@/components/seo/PageMeta";
import { ShareButtons } from "@/components/share/ShareButtons";

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const ATLAS_HERO = `${BASE}orgs/atlas-hero.webp`;
const ATLAS_OG_BG = "/orgs/atlas-hero.png";

function OrgCard({ org, isRtl }: { org: HumanitarianOrg; isRtl: boolean }) {
  const [imgFailed, setImgFailed] = useState(false);
  const name = isRtl ? org.nameAr : org.nameEn;
  const mission = isRtl ? org.missionAr : org.missionEn;
  const cat = ORG_CATEGORIES.find((c) => c.value === org.category);
  const scope = ORG_SCOPES.find((s) => s.value === org.scope);
  const verifiedLabel = isRtl
    ? `تَمّ التَّحَقُّق ${org.asOf}`
    : `Verified ${org.asOf}`;

  return (
    <article
      className="group relative flex flex-col rounded-2xl border bg-card p-5 transition-all hover:shadow-lg hover:-translate-y-0.5 hover:border-primary/40 focus-within:ring-2 focus-within:ring-ring"
      data-testid={`org-card-${org.id}`}
    >
      <header className="flex items-start gap-3 mb-3">
        <div className="shrink-0 h-12 w-12 rounded-xl border bg-background flex items-center justify-center overflow-hidden">
          {!imgFailed ? (
            <img
              src={faviconUrlFor(org, 64)}
              alt=""
              loading="lazy"
              width={32}
              height={32}
              className="h-8 w-8 object-contain"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <Building2 className="h-5 w-5 text-muted-foreground" aria-hidden />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <Link
              href={`/orgs/${org.id}`}
              className="font-display text-lg font-semibold tracking-tight text-foreground leading-tight hover:text-primary hover:underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
              data-testid={`org-name-${org.id}`}
            >
              <h3 className="inline">{name}</h3>
            </Link>
            <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wide">
              {org.acronym}
            </span>
          </div>
          {org.hq && (
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {isRtl ? "المَقَرّ" : "HQ"}: {org.hq}
              {org.founded ? ` · ${org.founded}` : ""}
            </p>
          )}
        </div>
      </header>

      <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3 mb-4">
        {mission}
      </p>

      <div className="flex flex-wrap gap-1.5 mb-4">
        {cat && (
          <Badge variant="secondary" className="text-[10px]">
            {isRtl ? cat.ar : cat.en}
          </Badge>
        )}
        {scope && (
          <Badge variant="outline" className="text-[10px]">
            <Globe2 className="h-3 w-3 me-1" aria-hidden />
            {isRtl ? scope.ar : scope.en}
          </Badge>
        )}
      </div>

      <div className="mt-auto pt-3 border-t flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <a
          href={org.website}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1"
          data-testid={`org-website-${org.id}`}
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          {isRtl ? "المَوقِع الرَّسميّ" : "Official site"}
        </a>
        {org.donateUrl && (
          <a
            href={org.donateUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground hover:text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1"
            data-testid={`org-donate-${org.id}`}
          >
            <Heart className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "تَبَرَّع مُباشَرة" : "Donate directly"}
          </a>
        )}
        <a
          href={org.sourceUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          aria-label={
            isRtl
              ? `مَصدَر التَّحَقُّق لِـ ${name}، تَمَّ التَّحَقُّق ${org.asOf}`
              : `Verification source for ${name}, verified ${org.asOf}`
          }
          className="ms-auto inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1"
          data-testid={`org-source-${org.id}`}
        >
          <ShieldCheck className="h-3 w-3" aria-hidden />
          <span>{isRtl ? "المَصدَر" : "Source"}</span>
          <span className="text-muted-foreground/70" aria-hidden>
            · {org.asOf}
          </span>
        </a>
      </div>
    </article>
  );
}

export default function HumanitarianAtlas() {
  const { isRtl } = useLanguage();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<OrgCategory | "all">("all");
  const [scope, setScope] = useState<OrgScope | "all">("all");

  const counts = useMemo(() => {
    const m: Record<string, number> = { all: HUMANITARIAN_ORGS.length };
    for (const o of HUMANITARIAN_ORGS) m[o.category] = (m[o.category] ?? 0) + 1;
    return m;
  }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return HUMANITARIAN_ORGS.filter((o) => {
      if (cat !== "all" && o.category !== cat) return false;
      if (scope !== "all" && o.scope !== scope) return false;
      if (term) {
        const hay = `${o.nameAr} ${o.nameEn} ${o.acronym}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [q, cat, scope]);

  const atlasTitle = isRtl
    ? "أَطلَس المُؤَسَّسات الإِنسانيّة في غَزّة"
    : "Humanitarian Organizations Atlas — Gaza";
  const atlasDesc = isRtl
    ? "دَليل مُختار لِأَبرَز المُؤَسَّسات الإِنسانيّة العامِلة في غَزّة، مَع رَوابِط رَسميّة وَتَبَرُّعات مُباشَرة."
    : "A curated directory of leading humanitarian organizations operating in Gaza, with official links and direct donations.";

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <PageMeta
        title={atlasTitle}
        description={atlasDesc}
        image={ogImageUrl({
          title: atlasTitle,
          subtitle: atlasDesc,
          kind: "page",
          bg: ATLAS_OG_BG,
        })}
        type="website"
      />
      <Navbar />

      <section
        className="hero-grain relative isolate border-b border-white/10 overflow-hidden bg-[hsl(196_46%_8%)]"
        data-testid="atlas-hero"
      >
        {/* Documentary frame + two-layer cool scrim (no black scrim, no glow) */}
        <div
          aria-hidden
          className="absolute inset-0 -z-20 bg-cover bg-center hero-kenburns"
          style={{ backgroundImage: `url(${ATLAS_HERO})`, filter: "brightness(0.9)" }}
        />
        <div
          aria-hidden
          className="absolute inset-0 -z-10"
          style={{
            background:
              "linear-gradient(to top, hsl(196 46% 5% / 0.92) 0%, hsl(196 46% 6% / 0.78) 36%, hsl(196 46% 7% / 0.38) 64%, transparent 100%)",
          }}
        />
        <div
          aria-hidden
          className="absolute inset-0 -z-10"
          style={{
            background:
              isRtl
                ? "linear-gradient(to left, hsl(196 46% 5% / 0.5) 0%, transparent 62%)"
                : "linear-gradient(to right, hsl(196 46% 5% / 0.5) 0%, transparent 62%)",
          }}
        />

        <div className="container mx-auto max-w-6xl px-4 sm:px-6 pt-28 pb-12 sm:pb-16">
          <span className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[hsl(40_30%_92%)]/85 ${isRtl ? "tracking-normal" : "tracking-[0.22em]"}`}>
            <ShieldCheck className="h-3.5 w-3.5 text-[hsl(40_30%_92%)]/85" aria-hidden />
            {isRtl ? "أَطلَس المُؤَسَّسات الإِنسانيّة" : "Humanitarian Organizations Atlas"}
          </span>
          <h1 className="mt-5 hero-clip-reveal text-display-1 text-balance text-[hsl(40_30%_96%)] max-w-3xl drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
            {isRtl
              ? "مُؤَسَّسات حَقيقيّة. رَوابِط رَسميّة. تَبَرُّعات مُباشَرة."
              : "Real organizations. Official links. Donate directly."}
          </h1>
          <p className="mt-5 text-base sm:text-lg text-[hsl(40_25%_94%)]/80 max-w-2xl leading-relaxed">
            {isRtl
              ? "دَليل مُختار لِأَبرَز المُؤَسَّسات الإِنسانيّة العامِلة في غَزّة — مَع رابِط مَوقِعها الرَّسميّ وَصَفحة التَّبَرُّع، لِيَصِل دَعمُك إِلى المَصدَر مُباشَرةً بِلا وَسيط."
              : "A curated directory of leading humanitarian organizations operating in Gaza — with their official website and donation page, so your support reaches the source directly with no intermediary."}
          </p>

          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl bg-white/95 dark:bg-card/85 backdrop-blur-md rounded-2xl shadow-2xl p-3">
            <div className="rounded-xl bg-secondary/40 p-3">
              <div className="text-2xl font-bold text-foreground" data-testid="atlas-count-total">
                {HUMANITARIAN_ORGS.length}
              </div>
              <div className="text-[11px] text-muted-foreground uppercase tracking-wide mt-0.5">
                {isRtl ? "مُؤَسَّسة" : "Organizations"}
              </div>
            </div>
            <div className="rounded-xl bg-secondary/40 p-3">
              <div className="text-2xl font-bold text-foreground">{counts.un ?? 0}</div>
              <div className="text-[11px] text-muted-foreground uppercase tracking-wide mt-0.5">
                {isRtl ? "أُمَم مُتَّحِدة" : "UN agencies"}
              </div>
            </div>
            <div className="rounded-xl bg-secondary/40 p-3">
              <div className="text-2xl font-bold text-foreground">
                {(counts.medical ?? 0) + (counts.redcross ?? 0)}
              </div>
              <div className="text-[11px] text-muted-foreground uppercase tracking-wide mt-0.5">
                {isRtl ? "طِبّيّ وَإِغاثيّ" : "Medical & relief"}
              </div>
            </div>
            <div className="rounded-xl bg-secondary/40 p-3">
              <div className="text-2xl font-bold text-foreground">
                {(counts.ingo ?? 0) + (counts.diaspora ?? 0) + (counts.local_ngo ?? 0)}
              </div>
              <div className="text-[11px] text-muted-foreground uppercase tracking-wide mt-0.5">
                {isRtl ? "مُنَظَّمات وَمَحَلّيّ" : "NGOs & local"}
              </div>
            </div>
          </div>

          <div className="mt-7">
            <ShareButtons
              title={atlasTitle}
              text={atlasDesc}
              testIdPrefix="atlas-share"
              className="text-white"
            />
          </div>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 py-10 px-4">
        <div className="container mx-auto max-w-6xl">
          <div className="rounded-xl border bg-amber-500/5 border-amber-500/30 px-4 py-3 mb-6 text-sm text-foreground/90">
            <p className="leading-relaxed">
              <span className="font-semibold">
                {isRtl ? "تَنويه أَمانة: " : "Honesty note: "}
              </span>
              {isRtl
                ? "هٰذا الدَّليل مُحَرَّر يَدَويًّا مِن مَصادِر عامّة رَسميّة، وَلا يَستَقبِل تَبَرُّعاتك. اِضغَط «تَبَرَّع مُباشَرة» لِتَنتَقِل إِلى صَفحة المُؤَسَّسة الرَّسميّة. تَأَكَّد دائِمًا مِن المَوقِع قَبل التَّبَرُّع."
                : "This directory is hand-curated from official public sources and does not receive your donations. Click 'Donate directly' to go to the organization's own page. Always verify the site before donating."}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 mb-6">
            <div className="relative">
              <Search
                className={`absolute top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground ${isRtl ? "right-3" : "left-3"}`}
                aria-hidden
              />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={isRtl ? "اِبحَث بِالاِسم أَو الاِختِصار…" : "Search by name or acronym…"}
                aria-label={isRtl ? "بَحث" : "Search"}
                className={isRtl ? "pr-9" : "pl-9"}
                data-testid="atlas-search"
              />
            </div>
            <Select value={cat} onValueChange={(v) => setCat(v as OrgCategory | "all")}>
              <SelectTrigger aria-label={isRtl ? "الفِئة" : "Category"} data-testid="atlas-filter-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {isRtl ? "كُلّ الفِئات" : "All categories"} ({counts.all ?? 0})
                </SelectItem>
                {ORG_CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {isRtl ? c.ar : c.en} ({counts[c.value] ?? 0})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={scope} onValueChange={(v) => setScope(v as OrgScope | "all")}>
              <SelectTrigger aria-label={isRtl ? "النِّطاق" : "Scope"} data-testid="atlas-filter-scope">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كُلّ النِّطاقات" : "All scopes"}</SelectItem>
                {ORG_SCOPES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {isRtl ? s.ar : s.en}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <p className="text-sm text-muted-foreground mb-4" aria-live="polite">
            {isRtl
              ? `${filtered.length} مُؤَسَّسة مُطابِقة`
              : `${filtered.length} matching organization${filtered.length === 1 ? "" : "s"}`}
          </p>

          {filtered.length === 0 ? (
            <div className="text-center py-16 border border-dashed rounded-xl px-4">
              <p className="text-muted-foreground mb-4">
                {isRtl ? "لا تُطابِق المُرَشِّحات أَيّ مُؤَسَّسة." : "No organization matches these filters."}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQ("");
                  setCat("all");
                  setScope("all");
                }}
                data-testid="atlas-clear-filters"
              >
                {isRtl ? "مَسح المُرَشِّحات" : "Clear filters"}
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((org) => (
                <OrgCard key={org.id} org={org} isRtl={isRtl} />
              ))}
            </div>
          )}

          <div className="mt-12 rounded-2xl border bg-muted/40 p-6 text-sm text-muted-foreground leading-relaxed">
            <p>
              {isRtl
                ? "هٰذِه القائِمة لَيسَت شامِلة وَلا تُمَثِّل تَفضيلًا لِمُؤَسَّسة عَلى أُخرى. تَمَّ اِختِيارها بِناءً عَلى وُجود حُضور مُعلَن وَمُوَثَّق لَها في غَزّة. إِذا كُنتَ تُمَثِّل مُؤَسَّسة وَتَرغَب بِالإِدراج، تَواصَل عَبر "
                : "This list is not exhaustive and does not represent a preference for any organization over another. Inclusion is based on a publicly stated and documented Gaza presence. If you represent an organization and would like to be listed, please contact us via "}
              <a href="/partner" className="text-primary underline-offset-2 hover:underline">
                {isRtl ? "صَفحة الشَّراكة" : "the partner page"}
              </a>
              .
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
