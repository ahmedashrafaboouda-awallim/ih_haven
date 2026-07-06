import { useLanguage } from "@/lib/i18n";

interface EcosystemOrg {
  abbr: string;
  name: { en: string; ar: string };
  desc: { en: string; ar: string };
  alignment: { en: string; ar: string };
  url: string;
}

const ORGS: EcosystemOrg[] = [
  {
    abbr: "UNHCR",
    name: {
      en: "United Nations High Commissioner for Refugees",
      ar: "المفوضية السامية للأمم المتحدة لشؤون اللاجئين",
    },
    desc: {
      en: "The UN refugee agency, leading international action to protect people forced to flee.",
      ar: "وكالة الأمم المتحدة للاجئين، تقود العمل الدولي لحماية الفارين قسراً.",
    },
    alignment: {
      en: "BuildersPalestine's identity model is designed to interoperate with refugee-status registration practices used across UNHCR-aligned actors.",
      ar: "صُمّم نموذج الهوية في بنّاؤو فلسطين ليتوافق مع ممارسات تسجيل وضع اللجوء المعتمدة لدى الجهات المتوافقة مع المفوضية.",
    },
    url: "https://www.unhcr.org",
  },
  {
    abbr: "WFP",
    name: { en: "World Food Programme", ar: "برنامج الأغذية العالمي" },
    desc: {
      en: "The world's largest humanitarian organization addressing hunger and promoting food security.",
      ar: "أكبر منظمة إنسانية في العالم تتصدى للجوع وتعزز الأمن الغذائي.",
    },
    alignment: {
      en: "Our service-routing layer is structured to align with food-assistance eligibility models used by WFP and partner field operations.",
      ar: "صُمّمت طبقة توجيه الخدمات لتنسجم مع نماذج الأهلية للمساعدات الغذائية التي يستخدمها البرنامج وشركاؤه الميدانيون.",
    },
    url: "https://www.wfp.org",
  },
  {
    abbr: "ICRC",
    name: {
      en: "International Committee of the Red Cross",
      ar: "اللجنة الدولية للصليب الأحمر",
    },
    desc: {
      en: "Independent humanitarian organization protecting victims of armed conflict and other violence.",
      ar: "منظمة إنسانية مستقلة تحمي ضحايا النزاعات المسلحة وأعمال العنف الأخرى.",
    },
    alignment: {
      en: "Our consent and audit model reflects the data-protection and protection-principles tradition of the Red Cross / Red Crescent Movement.",
      ar: "يعكس نموذجنا للموافقة والتدقيق تقاليد حماية البيانات ومبادئ الحماية لدى الحركة الدولية للصليب والهلال الأحمر.",
    },
    url: "https://www.icrc.org",
  },
  {
    abbr: "IFRC",
    name: {
      en: "International Federation of Red Cross and Red Crescent Societies",
      ar: "الاتحاد الدولي لجمعيات الصليب الأحمر والهلال الأحمر",
    },
    desc: {
      en: "World's largest humanitarian network, coordinating 191 national societies.",
      ar: "أكبر شبكة إنسانية في العالم، تنسق بين 191 جمعية وطنية.",
    },
    alignment: {
      en: "BuildersPalestine's coordination layer is designed for compatibility with national-society referral and case-handover practices.",
      ar: "صُمّمت طبقة التنسيق في بنّاؤو فلسطين لتتوافق مع ممارسات الإحالة وتسليم الحالات لدى الجمعيات الوطنية.",
    },
    url: "https://www.ifrc.org",
  },
  {
    abbr: "IOM",
    name: {
      en: "International Organization for Migration",
      ar: "المنظمة الدولية للهجرة",
    },
    desc: {
      en: "The UN migration agency working with migrants, displaced people, and governments worldwide.",
      ar: "وكالة الأمم المتحدة للهجرة، تعمل مع المهاجرين والنازحين والحكومات حول العالم.",
    },
    alignment: {
      en: "Our portable identity model is structured to remain valid across borders and camps in a manner consistent with IOM's displacement-tracking and assisted-voluntary-return practices.",
      ar: "صُمّم نموذج الهوية المحمولة لدينا للبقاء صالحاً عبر الحدود والمخيّمات بما يتسق مع ممارسات تتبع النزوح والعودة الطوعية المدعومة لدى المنظمة.",
    },
    url: "https://www.iom.int",
  },
  {
    abbr: "IRC",
    name: {
      en: "International Rescue Committee",
      ar: "لجنة الإنقاذ الدولية",
    },
    desc: {
      en: "Humanitarian aid organization responding to the worst crises and helping people to survive and rebuild their lives.",
      ar: "منظمة إغاثة إنسانية تستجيب لأشدّ الأزمات حدّة وتساعد الناس على البقاء وإعادة بناء حياتهم.",
    },
    alignment: {
      en: "Our case-handover protocol is designed to align with the long-arc resettlement and recovery casework that IRC and similar field organizations operate.",
      ar: "صُمّم بروتوكول تسليم الحالات لدينا للتوافق مع أعمال إعادة التوطين والتعافي طويلة المدى التي تديرها لجنة الإنقاذ والمنظمات الميدانية المماثلة.",
    },
    url: "https://www.rescue.org",
  },
  {
    abbr: "OCHA",
    name: {
      en: "UN Office for the Coordination of Humanitarian Affairs",
      ar: "مكتب الأمم المتحدة لتنسيق الشؤون الإنسانية",
    },
    desc: {
      en: "Coordinates the global emergency response to save lives and protect people in humanitarian crises.",
      ar: "ينسّق الاستجابة العالمية لحالات الطوارئ لإنقاذ الأرواح وحماية الناس في الأزمات الإنسانية.",
    },
    alignment: {
      en: "Our humanitarian routing protocol is structured to be readable by inter-agency coordination systems consistent with OCHA's cluster model.",
      ar: "صُمّم بروتوكول التوجيه الإنساني لدينا ليكون مقروءاً من قِبل أنظمة التنسيق بين الوكالات بما يتسق مع نموذج المجموعات لدى المكتب.",
    },
    url: "https://www.unocha.org",
  },
  {
    abbr: "UNICEF",
    name: { en: "United Nations Children's Fund", ar: "منظمة الأمم المتحدة للطفولة" },
    desc: {
      en: "Works in over 190 countries to protect the rights and wellbeing of every child.",
      ar: "تعمل في أكثر من 190 دولة لحماية حقوق ورفاه كل طفل.",
    },
    alignment: {
      en: "Our household model is built to surface child-vulnerability indicators in a manner consistent with international child-protection standards.",
      ar: "صُمّم نموذج الأسرة لدينا ليُبرز مؤشرات هشاشة الطفل بما يتسق مع المعايير الدولية لحماية الطفل.",
    },
    url: "https://www.unicef.org",
  },
  {
    abbr: "WHO",
    name: { en: "World Health Organization", ar: "منظمة الصحة العالمية" },
    desc: {
      en: "Directs international health within the United Nations system.",
      ar: "توجّه الشؤون الصحية الدولية ضمن منظومة الأمم المتحدة.",
    },
    alignment: {
      en: "Medical-need categorization in our triage rules is designed to map cleanly onto WHO health-cluster classifications.",
      ar: "صُمّم تصنيف الاحتياج الطبي في قواعد الفرز لدينا ليُطابق تصنيفات المجموعة الصحية لدى منظمة الصحة العالمية.",
    },
    url: "https://www.who.int",
  },
  {
    abbr: "UNDP",
    name: { en: "United Nations Development Programme", ar: "برنامج الأمم المتحدة الإنمائي" },
    desc: {
      en: "The UN's global development network, working to eradicate poverty and reduce inequalities.",
      ar: "شبكة الأمم المتحدة العالمية للتنمية، تعمل على القضاء على الفقر وتقليل التفاوتات.",
    },
    alignment: {
      en: "Our governance and transparency dashboards are structured for compatibility with the digital-public-infrastructure principles UNDP advances.",
      ar: "صُمّمت لوحات الحوكمة والشفافية لدينا للتوافق مع مبادئ البنية التحتية الرقمية العامة التي يدعمها البرنامج.",
    },
    url: "https://www.undp.org",
  },
];

const COPY = {
  en: {
    eyebrow: "Global humanitarian ecosystem",
    title: "Built to interoperate with the institutions the world already trusts.",
    intro:
      "BuildersPalestine is designed to be readable, routable, and reviewable by the humanitarian organizations that already coordinate global response. We do not claim partnership with any institution below. We reference them as the ecosystem BuildersPalestine is engineered to work alongside — wherever a participating partner extends recognition.",
    statusLabel: "Reference frame",
    visit: "Visit official site",
    externalAria: "Opens the official website in a new tab",
    complianceTitle: "Compliance note",
    complianceBody:
      "The organizations referenced on this page are presented as part of the international humanitarian ecosystem BuildersPalestine is designed to interoperate with. Inclusion does not imply endorsement, formal partnership, affiliation, or any operational relationship. No organization listed has authorized BuildersPalestine to use their official emblem; we present each by name and abbreviation only and link directly to their official site. Any future formal partnership will be announced explicitly and individually.",
    standardsTitle: "Standards we engineer toward",
    standards: [
      "WCAG 2.1 AA accessibility target",
      "Open, consent-bound identity model",
      "Auditable AI with human review in the loop",
      "Bilingual operation (Arabic-default, English-RTL-aware)",
      "Refusal-safe defaults — no silent denials",
      "No data resale, ever",
    ],
  },
  ar: {
    eyebrow: "المنظومة الإنسانية العالمية",
    title: "مصمَّمة للتشغيل البيني مع المؤسسات التي يثق بها العالم بالفعل.",
    intro:
      "صُمّمت بنّاؤو فلسطين لتكون قابلة للقراءة والتوجيه والمراجعة من قِبل المنظمات الإنسانية التي تنسّق الاستجابة العالمية. لا نَدّعي الشراكة مع أيّ من المؤسسات أدناه. نشير إليها باعتبارها المنظومة التي صُمّمت بنّاؤو فلسطين للعمل إلى جانبها — حيثما يمدّ شريك مشارك يد الاعتراف.",
    statusLabel: "إطار مرجعي",
    visit: "زيارة الموقع الرسمي",
    externalAria: "يفتح الموقع الرسمي في علامة تبويب جديدة",
    complianceTitle: "إشعار التزام",
    complianceBody:
      "تُعرض المؤسسات المشار إليها في هذه الصفحة باعتبارها جزءاً من المنظومة الإنسانية الدولية التي صُمّمت بنّاؤو فلسطين للتشغيل البيني معها. لا يعني إدراجها أيّ تأييد أو شراكة رسمية أو انتساب أو علاقة تشغيلية. لم تأذن أيّ من المؤسسات المدرجة لبنّاؤو فلسطين باستخدام شعارها الرسمي؛ نعرض كلاً منها بالاسم والاختصار فقط ونربط مباشرةً بموقعها الرسمي. سيُعلَن عن أيّ شراكة رسمية مستقبلية صراحةً وبشكل فردي.",
    standardsTitle: "المعايير التي نهندس وفقها",
    standards: [
      "هدف وصول WCAG 2.1 AA",
      "نموذج هوية مفتوح ومقيَّد بالموافقة",
      "ذكاء اصطناعي قابل للتدقيق مع مراجعة بشرية ضمن الحلقة",
      "تشغيل ثنائي اللغة (العربية افتراضاً، مع وعي بالاتجاه من اليمين إلى اليسار للإنجليزية)",
      "إعدادات افتراضية آمنة للرفض — لا رفض صامت",
      "لا إعادة بيع للبيانات، أبداً",
    ],
  },
};

export default function EcosystemSection() {
  const { isRtl } = useLanguage();
  const lang: "en" | "ar" = isRtl ? "ar" : "en";
  const c = COPY[lang];

  return (
    <section
      id="ecosystem"
      className="py-24 lg:py-32 px-5 lg:px-8 border-y border-border"
      aria-labelledby="ecosystem-title"
    >
      <div className="container mx-auto max-w-7xl">
        <div className="max-w-3xl">
          <div className="flex items-center gap-3 mb-5">
            <span className="font-mono text-[11px] tracking-widest text-primary uppercase" dir="ltr">
              {c.eyebrow}
            </span>
            <div className="flex-1 h-px bg-border" />
          </div>
          <h2
            id="ecosystem-title"
            className="font-display text-[28px] lg:text-[40px] font-semibold text-foreground leading-tight tracking-tight text-balance"
          >
            {c.title}
          </h2>
          <p className="mt-5 text-[15px] lg:text-[16px] text-muted-foreground leading-relaxed text-pretty">
            {c.intro}
          </p>
        </div>

        <ul
          className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
          role="list"
        >
          {ORGS.map((org, i) => (
            <li
              key={org.abbr}
              className={`group relative flex flex-col rounded-2xl border bg-card p-6 shadow-sm rc-lift hover:border-primary/40 rc-fade-up rc-stagger-${Math.min(8, (i % 8) + 1)}`}
            >
              <div className="flex items-start gap-4 mb-4">
                <div
                  aria-hidden
                  className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/5 font-mono text-[11px] font-bold tracking-tight text-primary"
                  dir="ltr"
                >
                  {org.abbr}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {c.statusLabel}
                    </span>
                    <span className="h-1 w-1 rounded-full bg-muted-foreground/40" aria-hidden />
                    <span className="font-mono text-[10px] tracking-wider text-muted-foreground" dir="ltr">
                      {org.abbr}
                    </span>
                  </div>
                  <h3 className="text-[15px] font-semibold text-foreground leading-snug">
                    {org.name[lang]}
                  </h3>
                </div>
              </div>

              <p className="text-[13.5px] text-muted-foreground leading-relaxed mb-4">
                {org.desc[lang]}
              </p>

              <div className="mt-auto pt-4 border-t border-border/70">
                <p className="text-[12.5px] text-foreground/80 leading-relaxed mb-4 italic">
                  {org.alignment[lang]}
                </p>
                <a
                  href={org.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline underline-offset-4 group-hover:gap-2.5 transition-all"
                  aria-label={`${c.visit} — ${org.name[lang]}. ${c.externalAria}`}
                  data-testid={`link-ecosystem-${org.abbr.toLowerCase()}`}
                >
                  <span>{c.visit}</span>
                  <svg
                    className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <path d="M7 17L17 7" />
                    <path d="M7 7h10v10" />
                  </svg>
                </a>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-16 grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3 rounded-2xl border border-amber-300/60 bg-amber-50/60 p-6">
            <div className="flex items-start gap-3">
              <span
                aria-hidden
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-amber-400/60 bg-amber-100 text-amber-800"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              </span>
              <div>
                <h3 className="text-[14px] font-semibold text-amber-900 mb-2">
                  {c.complianceTitle}
                </h3>
                <p className="text-[13px] text-amber-900/85 leading-relaxed text-pretty">
                  {c.complianceBody}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 rounded-2xl border bg-muted/30 p-6">
            <h3 className="text-[14px] font-semibold text-foreground mb-3">
              {c.standardsTitle}
            </h3>
            <ul className="space-y-2" role="list">
              {c.standards.map((s) => (
                <li key={s} className="flex items-start gap-2 text-[13px] text-foreground/80">
                  <span aria-hidden className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
                  <span className="leading-snug">{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
