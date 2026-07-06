import React from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import { LifeBuoy, Search, Handshake, LogIn, ArrowRight } from "lucide-react";

const COPY = {
  en: {
    eyebrow: "Ecosystem & Access",
    title: "A humanitarian gateway, not a portal.",
    intro:
      "BuildersPalestine connects people in need with the institutions, verifiers, and service providers who can reach them — through one identity, with explicit consent, across many actors. The map below names every party honestly: what is live today, and what is on the roadmap.",
    legend: {
      live: "Live today",
      roadmap: "On the roadmap",
    },
    nodes: {
      core: { name: "BuildersPalestine", role: "Identity & consent layer" },
      benef: { name: "People in need", role: "One profile, with consent", live: true },
      ngo: { name: "NGOs & local orgs", role: "Field response & coordination", live: true },
      verifier: { name: "Verifiers", role: "Triage & validation", live: true },
      partner: { name: "Partner organizations", role: "Onboarding pathway", live: true },
      funder: { name: "Funders & donors", role: "Outcome reporting", live: false },
      service: { name: "Service providers", role: "Health · shelter · cash", live: false },
      multilateral: { name: "Multilateral actors", role: "Standards & interoperability", live: false },
    },
    flows: {
      identity: "Identity",
      consent: "Consent",
      verification: "Verification",
      access: "Access",
    },
    pathwaysTitle: "Service pathways",
    pathwaysHint:
      "Every important action is one click away — for beneficiaries, partners, and staff.",
    paths: {
      aid: { label: "Request aid", desc: "Five clear steps. Receive a tracking ID instantly." },
      track: { label: "Track a case", desc: "Check status with your case ID, anytime." },
      partner: { label: "Partner with us", desc: "Onboarding for NGOs, clinics, and field teams." },
      login: { label: "Staff sign in", desc: "Verifiers, officers, and admins." },
    },
    disclosure:
      "Honest framing: roadmap items describe a credible direction for the platform, not active integrations. We will not display logos of organizations we have not formally partnered with.",
  },
  ar: {
    eyebrow: "المنظومة والوصول",
    title: "بوّابة إنسانيّة، لا مجرّد بوّابة إلكترونيّة.",
    intro:
      "تربط بنّاؤو فلسطين من يحتاج بالجهات والمحقّقين ومقدّمي الخدمات القادرين على الوصول إليه — عبر هويّة واحدة، بموافقة صريحة، بين أطراف متعدّدة. تُسمّي الخريطة أدناه كلّ طرفٍ بصراحة: ما هو متاح اليوم، وما هو ضمن الخارطة المستقبليّة.",
    legend: {
      live: "متاح اليوم",
      roadmap: "ضمن الخارطة",
    },
    nodes: {
      core: { name: "بنّاؤو فلسطين", role: "طبقة الهويّة والموافقة" },
      benef: { name: "من يحتاج", role: "ملفّ واحد بموافقة", live: true },
      ngo: { name: "منظّمات محلّيّة", role: "استجابة وتنسيق ميداني", live: true },
      verifier: { name: "محقّقون", role: "فرز وتحقّق", live: true },
      partner: { name: "منظّمات شريكة", role: "مسار انضمام", live: true },
      funder: { name: "مموّلون", role: "تقارير الأثر", live: false },
      service: { name: "مقدّمو خدمات", role: "صحّة · مأوى · نقد", live: false },
      multilateral: { name: "جهات متعدّدة الأطراف", role: "معايير وقابليّة تشغيل", live: false },
    },
    flows: {
      identity: "هويّة",
      consent: "موافقة",
      verification: "تحقّق",
      access: "وصول",
    },
    pathwaysTitle: "مسارات الخدمة",
    pathwaysHint: "كلّ إجراء مهمّ على بُعد نقرة — للمستفيدين والشركاء والطاقم.",
    paths: {
      aid: { label: "طلب مساعدة", desc: "خمس خطوات واضحة، رقم تتبّع فوريّ." },
      track: { label: "تتبّع حالة", desc: "تابع حالتك برقم القضيّة في أيّ وقت." },
      partner: { label: "شراكة", desc: "انضمام للمنظّمات والعيادات والفرق الميدانيّة." },
      login: { label: "دخول الطاقم", desc: "للمحقّقين والمسؤولين والمدراء." },
    },
    disclosure:
      "صراحة: عناصر الخارطة المستقبليّة تصف توجّهاً موثوقاً للمنصّة، لا تكاملات قائمة. لن نعرض شعارات لمنظّمات لم نُبرم معها شراكة رسميّة.",
  },
} as const;

// Node positions on a 1000x520 SVG canvas (centered around BuildersPalestine core).
type NodeKey = keyof typeof COPY.en.nodes;
const NODE_LAYOUT: Record<NodeKey, { x: number; y: number }> = {
  core: { x: 500, y: 260 },
  benef: { x: 180, y: 130 },
  ngo: { x: 180, y: 260 },
  verifier: { x: 180, y: 390 },
  partner: { x: 820, y: 130 },
  service: { x: 820, y: 260 },
  funder: { x: 820, y: 390 },
  multilateral: { x: 500, y: 80 },
};

const FLOWS: { from: NodeKey; to: NodeKey; labelKey: keyof (typeof COPY)["en"]["flows"] }[] = [
  { from: "benef", to: "core", labelKey: "identity" },
  { from: "core", to: "verifier", labelKey: "verification" },
  { from: "core", to: "ngo", labelKey: "consent" },
  { from: "core", to: "partner", labelKey: "consent" },
  { from: "core", to: "service", labelKey: "access" },
  { from: "core", to: "funder", labelKey: "access" },
  { from: "multilateral", to: "core", labelKey: "identity" },
];

export default function EcosystemGateway() {
  const { language } = useLanguage();
  const lang = language === "ar" ? "ar" : "en";
  const t = COPY[lang];

  return (
    <section
      id="ecosystem"
      aria-labelledby="ecosystem-title"
      className="relative border-y border-border bg-gradient-to-b from-background via-muted/30 to-background"
    >
      <div className="container mx-auto max-w-7xl px-5 lg:px-8 py-24 lg:py-32">
        {/* Header */}
        <div className="max-w-3xl">
          <span className="eyebrow">
            <span className="h-px w-6 bg-border" aria-hidden="true" />
            {t.eyebrow}
          </span>
          <h2
            id="ecosystem-title"
            className="font-display text-[clamp(2rem,4.5vw,3.5rem)] font-semibold leading-[1.05] tracking-tightest text-foreground mt-4 text-balance"
          >
            {t.title}
          </h2>
          <p className="mt-5 text-lg text-muted-foreground leading-relaxed text-pretty">
            {t.intro}
          </p>
        </div>

        {/* Legend */}
        <div className="mt-8 flex flex-wrap items-center gap-5 text-xs">
          <span className="inline-flex items-center gap-2 text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
            {t.legend.live}
          </span>
          <span className="inline-flex items-center gap-2 text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full border border-dashed border-border bg-transparent" aria-hidden="true" />
            {t.legend.roadmap}
          </span>
        </div>

        {/* Ecosystem map */}
        <div className="mt-10 surface-card p-4 sm:p-6 lg:p-8 overflow-hidden">
          <div className="overflow-x-auto scrollbar-thin">
            <svg
              role="img"
              aria-label={t.title}
              viewBox="0 0 1000 520"
              className="w-full min-w-[720px] h-auto"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <linearGradient id="eco-flow" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.15" />
                  <stop offset="0.5" stopColor="hsl(var(--primary))" stopOpacity="0.7" />
                  <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0.15" />
                </linearGradient>
                <radialGradient id="eco-core-glow" cx="0.5" cy="0.5" r="0.5">
                  <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.18" />
                  <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Core glow */}
              <circle cx={NODE_LAYOUT.core.x} cy={NODE_LAYOUT.core.y} r="120" fill="url(#eco-core-glow)" />

              {/* Flows */}
              {FLOWS.map((f, i) => {
                const a = NODE_LAYOUT[f.from];
                const b = NODE_LAYOUT[f.to];
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2 - 18;
                const flowLabel = t.flows[f.labelKey];
                return (
                  <g key={i}>
                    <path
                      d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
                      stroke="url(#eco-flow)"
                      strokeWidth="1.5"
                      fill="none"
                      strokeLinecap="round"
                    />
                    <g transform={`translate(${mx}, ${my})`}>
                      <rect
                        x="-32"
                        y="-9"
                        width="64"
                        height="18"
                        rx="9"
                        fill="hsl(var(--background))"
                        stroke="hsl(var(--border))"
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        className="fill-muted-foreground"
                        fontSize="10"
                        fontFamily="var(--app-font-mono)"
                        letterSpacing="0.06em"
                      >
                        {flowLabel}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* Nodes */}
              {(Object.keys(NODE_LAYOUT) as NodeKey[]).map((key) => {
                const pos = NODE_LAYOUT[key];
                const node = t.nodes[key];
                const isCore = key === "core";
                const isLive = isCore ? true : (node as { live?: boolean }).live === true;
                const r = isCore ? 56 : 44;
                return (
                  <g key={key} transform={`translate(${pos.x}, ${pos.y})`}>
                    <circle
                      r={r}
                      fill={isCore ? "hsl(var(--primary))" : "hsl(var(--card))"}
                      stroke={isLive ? "hsl(var(--primary))" : "hsl(var(--border))"}
                      strokeWidth={isCore ? 2 : 1.25}
                      strokeDasharray={isLive ? undefined : "4 4"}
                    />
                    <text
                      y={isCore ? -4 : -3}
                      textAnchor="middle"
                      fontSize={isCore ? 13 : 11.5}
                      fontWeight={isCore ? 600 : 500}
                      className={isCore ? "fill-primary-foreground" : "fill-foreground"}
                      fontFamily="var(--app-font-display)"
                    >
                      {node.name}
                    </text>
                    <text
                      y={isCore ? 14 : 12}
                      textAnchor="middle"
                      fontSize={isCore ? 9.5 : 9}
                      className={isCore ? "fill-primary-foreground/80" : "fill-muted-foreground"}
                      fontFamily="var(--app-font-sans)"
                    >
                      {node.role}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Service pathways */}
        <div className="mt-16">
          <div className="flex items-end justify-between flex-wrap gap-3 mb-6">
            <h3 className="font-display text-2xl font-semibold text-foreground">
              {t.pathwaysTitle}
            </h3>
            <p className="text-sm text-muted-foreground max-w-md">{t.pathwaysHint}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <PathwayCard
              to="/request-aid"
              icon={<LifeBuoy className="h-5 w-5" aria-hidden="true" />}
              label={t.paths.aid.label}
              desc={t.paths.aid.desc}
              testid="pathway-request-aid"
            />
            <PathwayCard
              to="/track"
              icon={<Search className="h-5 w-5" aria-hidden="true" />}
              label={t.paths.track.label}
              desc={t.paths.track.desc}
              testid="pathway-track"
            />
            <PathwayCard
              to="/partner"
              icon={<Handshake className="h-5 w-5" aria-hidden="true" />}
              label={t.paths.partner.label}
              desc={t.paths.partner.desc}
              testid="pathway-partner"
            />
            <PathwayCard
              to="/login"
              icon={<LogIn className="h-5 w-5" aria-hidden="true" />}
              label={t.paths.login.label}
              desc={t.paths.login.desc}
              testid="pathway-login"
            />
          </div>
        </div>

        {/* Honest framing */}
        <p className="mt-12 max-w-3xl text-xs text-muted-foreground leading-relaxed border-t border-border pt-6">
          {t.disclosure}
        </p>
      </div>
    </section>
  );
}

function PathwayCard({
  to,
  icon,
  label,
  desc,
  testid,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  desc: string;
  testid: string;
}) {
  return (
    <Link
      href={to}
      data-testid={testid}
      className="group surface-card p-5 transition-all hover:border-primary/40 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <div className="flex items-start justify-between">
        <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
          {icon}
        </div>
        <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
      </div>
      <p className="mt-4 font-display text-base font-semibold text-foreground">{label}</p>
      <p className="mt-1 text-sm text-muted-foreground leading-relaxed text-pretty">{desc}</p>
    </Link>
  );
}
