import { useEffect } from "react";
import { useLocation } from "wouter";
import { useLanguage } from "@/lib/i18n";

/**
 * Lightweight, dependency-free per-route document head manager.
 *
 * The app previously served ONE static OG tag for every route, so every social
 * share + search result looked identical. RouteMeta sets a bilingual
 * title/description + Open Graph + Twitter + canonical per route, imperatively
 * (no react-helmet dependency). Mount once inside the router + LanguageProvider.
 */
type Meta = { titleEn: string; titleAr: string; descEn: string; descAr: string };

const SITE_EN = "BuildersPalestine";
const SITE_AR = "بنّاؤو فلسطين";

// Fallback for any route without an explicit entry below. Crucially this is a
// NEUTRAL brand-line — NOT the homepage meta — so deep pages stop impersonating
// the home page in titles, social cards, and search results. Titles here omit
// the brand; the `· {site}` suffix is appended for every non-home route.
const GENERIC: Meta = {
  titleEn: "Verified Humanitarian Aid for Gaza",
  titleAr: "مساعدات إنسانية موثّقة لغزّة",
  descEn: "Coordinating verified aid, sovereign identity, and a transparent ledger for Gaza — with dignity.",
  descAr: "تنسيق مساعدات موثّقة وهوية سيادية وسجلّ شفّاف لغزّة — بكرامة.",
};

const ROUTE_META: Record<string, Meta> = {
  "/": {
    titleEn: "BuildersPalestine — The Humanitarian Operating System for Gaza",
    titleAr: "بنّاؤو فلسطين — منظومة الاستجابة الإنسانية لغزّة",
    descEn: "Verified aid, sovereign identity, and a transparent ledger — coordinating help that reaches Gaza with dignity.",
    descAr: "مساعدات موثّقة، وهوية سيادية، وسجلّ شفّاف — تنسيق مساعدة تصل غزّة بكرامة.",
  },
  "/support": {
    titleEn: "Support Gaza — Donate, Sponsor, Give",
    titleAr: "ادعم غزّة — تبرّع، اكفل، أعطِ",
    descEn: "Donate, sponsor a family or a student, fund a food parcel or a rebuilt home — every gift tracked on an auditable ledger.",
    descAr: "تبرّع، اكفل عائلة أو طالبًا، موّل طردًا غذائيًا أو إعمار بيت — كل عطاء موثّق على سجلّ قابل للتدقيق.",
  },
  "/sponsor-a-family": {
    titleEn: "Sponsor a Family in Gaza",
    titleAr: "اكفل عائلة في غزّة",
    descEn: "Choose a verified family and provide steady monthly support — food, shelter, and dignity.",
    descAr: "اختر عائلة موثّقة وقدّم دعمًا شهريًا ثابتًا — طعامًا ومأوى وكرامة.",
  },
  "/about": {
    titleEn: "About BuildersPalestine",
    titleAr: "عن بنّاؤو فلسطين",
    descEn: "One coordination platform with a single goal: delivering dignity, verified end to end.",
    descAr: "منصّة تنسيق واحدة هدفها واحد: إيصال الكرامة، موثّقة من الطرف إلى الطرف.",
  },
  "/services": {
    titleEn: "Find Help Open Now — Services across Gaza",
    titleAr: "اعثر على مساعدة مفتوحة الآن — خدمات في غزّة",
    descEn: "Clinics, shelters, bakeries, water points, NGOs and volunteers verified across Gaza — filter by area and need.",
    descAr: "عيادات، ومآوٍ، ومخابز، ونقاط مياه، ومنظمات ومتطوّعون موثّقون في غزّة — رشّح حسب المنطقة والحاجة.",
  },
  "/rebuild": {
    titleEn: "Rebuild OS — Reconstruction Operations for Gaza",
    titleAr: "نظام إعمار غزّة — عمليات إعادة الإعمار",
    descEn: "A coordination dashboard matching verified damage reports to the partners that can act on them.",
    descAr: "لوحة تنسيق تربط تقارير الأضرار الموثّقة بالشركاء القادرين على تنفيذها.",
  },
  "/howeity": {
    titleEn: "Howeity — Sovereign Decentralized Identity",
    titleAr: "هويتي — الهوية السيادية اللامركزية",
    descEn: "A self-sovereign, offline-capable identity wallet that keeps Gazans' records theirs — verifiable anywhere.",
    descAr: "محفظة هوية سيادية تعمل دون اتصال وتُبقي سجلّات الغزّيين مِلكهم — قابلة للتحقّق في أي مكان.",
  },
  "/gaza-reality": {
    titleEn: "The Reality in Gaza — Live, Verified",
    titleAr: "الواقع في غزّة — حيّ وموثّق",
    descEn: "Aggregated, privacy-preserving figures from the ground — the situation as it is, right now.",
    descAr: "أرقام مُجمّعة تحفظ الخصوصية من الميدان — الوضع كما هو، الآن.",
  },
  "/trust-room": {
    titleEn: "Trust Room — See Every Decision",
    titleAr: "غرفة الثقة — اطّلع على كل قرار",
    descEn: "Full transparency: trace how aid is verified, routed, and delivered on the sovereign ledger.",
    descAr: "شفافية كاملة: تتبّع كيف تُوثَّق المساعدة وتُوجَّه وتُسلَّم على السجلّ السيادي.",
  },
  "/letters-to-gaza": {
    titleEn: "Letters to Gaza",
    titleAr: "رسائل إلى غزّة",
    descEn: "Words of solidarity from around the world, delivered to the people of Gaza.",
    descAr: "كلمات تضامن من حول العالم، تصل إلى أهل غزّة.",
  },
  "/voices-from-gaza": {
    titleEn: "Voices from Gaza",
    titleAr: "أصوات من غزّة",
    descEn: "Verified testimonies from inside Gaza — heard, not summarized.",
    descAr: "شهادات موثّقة من داخل غزّة — تُسمَع كما هي.",
  },
  "/appeals": {
    titleEn: "Urgent Appeals from Gaza",
    titleAr: "مناشدات عاجلة من غزّة",
    descEn: "Live appeals from verified organizations and initiatives on the ground.",
    descAr: "مناشدات حيّة من جمعيات ومبادرات موثّقة على الأرض.",
  },
  "/for-partners": {
    titleEn: "For Partners — Integrate with BuildersPalestine",
    titleAr: "للشركاء — التكامل مع بنّاؤو فلسطين",
    descEn: "Tools for NGOs, UN agencies, and governments to coordinate aid with verification and a full audit trail.",
    descAr: "أدوات للمنظمات والوكالات الأممية والحكومات لتنسيق المساعدة بتحقّق ومسار تدقيق كامل.",
  },
  "/request-aid": {
    titleEn: "Request Aid — Open a Verified Case",
    titleAr: "اطلب المساعدة — افتح حالة موثّقة",
    descEn: "Describe your situation and needs by voice or text. No registration required — open a verified case and track it.",
    descAr: "صف وضعك واحتياجك بالصوت أو النص. دون تسجيل — افتح حالة موثّقة وتتبّعها.",
  },
  "/track": {
    titleEn: "Track Your Case",
    titleAr: "تتبّع حالتك",
    descEn: "Enter your case code to see its status — submitted, triaged, assigned, en route, or on site.",
    descAr: "أدخل رمز حالتك لمتابعة وضعها — مقدّمة، قيد الفرز، مُسنَدة، في الطريق، أو في الموقع.",
  },
  "/martyrs": {
    titleEn: "Martyrs Memorial — Verified Names",
    titleAr: "نصب الشهداء — أسماء موثّقة",
    descEn: "A dignified, verified record of the names lost in Gaza — remembered, not reduced to a number.",
    descAr: "سجلٌّ موثّق ومُهيب لأسماء فقدناها في غزّة — تُذكَر، لا تُختزل إلى رقم.",
  },
  "/transparency": {
    titleEn: "Where Your Money Goes — Financial Transparency",
    titleAr: "إلى أين يذهب تبرّعك — الشفافية المالية",
    descEn: "Honest, PII-free aggregates of how aid funds are allocated and spent.",
    descAr: "أرقام مُجمّعة صادقة وخالية من البيانات الشخصية حول كيفية تخصيص أموال المساعدة وإنفاقها.",
  },
  "/your-impact": {
    titleEn: "Your Impact — Trace Your Gift",
    titleAr: "أثر تبرّعك — تتبّع عطاءك",
    descEn: "Follow your gift from pledge to delivery on an auditable sovereign ledger.",
    descAr: "تابع تبرّعك من الوعد إلى التسليم على سجلّ سيادي قابل للتدقيق.",
  },
  "/my-file": {
    titleEn: "My File & Access Log",
    titleAr: "ملفّي وسجلّ الوصول",
    descEn: "See your own record and an append-only log of everyone who has accessed it.",
    descAr: "اطّلع على سجلّك الخاص وعلى سجلّ غير قابل للتعديل لكل من وصل إليه.",
  },
  "/help": {
    titleEn: "Help & FAQ",
    titleAr: "المساعدة والأسئلة الشائعة",
    descEn: "Answers to common questions about requesting aid, giving, identity, and privacy.",
    descAr: "إجابات عن الأسئلة الشائعة حول طلب المساعدة والعطاء والهوية والخصوصية.",
  },
  "/start": {
    titleEn: "Start Here — How BuildersPalestine Works",
    titleAr: "من أين تبدأ — كيف تعمل بنّاؤو فلسطين",
    descEn: "A short guided path through the platform — for families, donors, and partners.",
    descAr: "مسار موجز عبر المنصّة — للعائلات والمانحين والشركاء.",
  },
  "/system-map": {
    titleEn: "System Map",
    titleAr: "خريطة النظام",
    descEn: "Every section of the platform in one navigable directory.",
    descAr: "كل أقسام المنصّة في دليل واحد قابل للتنقّل.",
  },
  "/trust": {
    titleEn: "Honesty & Privacy Contract",
    titleAr: "عهد الصدق والخصوصية",
    descEn: "The transparency dashboard and the promises behind it — what we do with your data, and what we never do.",
    descAr: "لوحة الشفافية والوعود من ورائها — ما نفعله ببياناتك، وما لا نفعله أبدًا.",
  },
  "/trust-hub": {
    titleEn: "Our Promises",
    titleAr: "وعودنا",
    descEn: "The commitments BuildersPalestine makes on verification, privacy, and transparency.",
    descAr: "التزامات بنّاؤو فلسطين في التوثيق والخصوصية والشفافية.",
  },
  "/trust-leaderboard": {
    titleEn: "Trust Leaderboard",
    titleAr: "لوحة المنظمات الأكثر ثقة",
    descEn: "Organizations ranked by verified, audited trust on the ledger.",
    descAr: "المنظمات مُرتَّبة حسب الثقة الموثّقة والمُدقَّقة على السجلّ.",
  },
  "/trust-score-explained": {
    titleEn: "How Trust Scores Work",
    titleAr: "كيف تُحتسب درجات الثقة",
    descEn: "The transparent method behind every organization's trust score.",
    descAr: "الطريقة الشفّافة وراء درجة الثقة لكل منظمة.",
  },
  "/mental-health": {
    titleEn: "Wellbeing & Mental Health",
    titleAr: "العافية والدعم النفسي",
    descEn: "Confidential psychosocial support and resources for people in Gaza.",
    descAr: "دعم نفسي اجتماعي سرّي وموارد لأهل غزّة.",
  },
  "/shelters": {
    titleEn: "Shelters in Gaza",
    titleAr: "المآوي في غزّة",
    descEn: "Verified shelters with live capacity — find a safe place or register one.",
    descAr: "مآوٍ موثّقة بسعة محدّثة — اعثر على مكان آمن أو سجّل مأوى.",
  },
  "/distributions": {
    titleEn: "Aid Convoys & Distributions",
    titleAr: "قوافل الإغاثة والتوزيعات",
    descEn: "Track verified aid convoys and distribution points across Gaza.",
    descAr: "تتبّع قوافل الإغاثة الموثّقة ونقاط التوزيع في غزّة.",
  },
  "/network": {
    titleEn: "Live Network",
    titleAr: "الشبكة الحيّة",
    descEn: "The live web of organizations, responders, and federations coordinating aid.",
    descAr: "الشبكة الحيّة للمنظمات والمستجيبين والاتحادات التي تنسّق المساعدة.",
  },
  "/orgs": {
    titleEn: "Organizations Directory",
    titleAr: "دليل المؤسسات",
    descEn: "Verified NGOs and institutions operating on BuildersPalestine.",
    descAr: "منظمات ومؤسسات موثّقة تعمل على بنّاؤو فلسطين.",
  },
  "/federations": {
    titleEn: "Federations",
    titleAr: "الاتحادات",
    descEn: "Coalitions of organizations governing shared standards and routing.",
    descAr: "تحالفات من المنظمات تحكم معايير مشتركة وتوجيهًا مشتركًا.",
  },
  "/sitrep": {
    titleEn: "Situation Report",
    titleAr: "تقرير الوضع",
    descEn: "The current situation in Gaza — aggregated and verified.",
    descAr: "الوضع الحالي في غزّة — مُجمّع وموثّق.",
  },
  "/daily-brief": {
    titleEn: "Daily Brief from Gaza",
    titleAr: "الموجز اليومي من غزّة",
    descEn: "A concise, verified daily summary of conditions on the ground.",
    descAr: "موجز يومي مختصر وموثّق لأحوال الميدان.",
  },
  "/ledger": {
    titleEn: "Public Ledger",
    titleAr: "السجلّ العام",
    descEn: "The append-only, publicly verifiable record of aid decisions and actions.",
    descAr: "السجلّ العام غير القابل للتعديل والقابل للتحقّق لقرارات المساعدة وإجراءاتها.",
  },
  "/me": {
    titleEn: "My Things — Cases, Gifts, Identity",
    titleAr: "أشيائي — حالاتي وتبرّعاتي وهويّتي",
    descEn: "Your personal hub: tracked cases, gifts, and sovereign identity.",
    descAr: "مساحتك الشخصية: حالاتك المتتبَّعة وتبرّعاتك وهويّتك السيادية.",
  },
  "/inbox": {
    titleEn: "Inbox & Updates",
    titleAr: "الوارد والتحديثات",
    descEn: "Your messages, notifications, and case updates in one place.",
    descAr: "رسائلك وإشعاراتك وتحديثات حالاتك في مكان واحد.",
  },
};

function pickMeta(path: string): Meta {
  if (ROUTE_META[path]) return ROUTE_META[path];
  // Match on a path-segment boundary so "/me" can't claim "/medical-bridge"
  // (plain startsWith would). Exact matches are handled above; this covers
  // nested routes like "/track/ABC123" → "/track".
  const prefix = Object.keys(ROUTE_META)
    .filter((k) => k !== "/" && path.startsWith(k + "/"))
    .sort((a, b) => b.length - a.length)[0];
  return prefix ? ROUTE_META[prefix]! : GENERIC;
}

function upsert(selector: string, create: () => HTMLElement, apply: (el: HTMLElement) => void) {
  let el = document.head.querySelector<HTMLElement>(selector);
  if (!el) {
    el = create();
    document.head.appendChild(el);
  }
  apply(el);
}

function setMetaName(name: string, content: string) {
  upsert(
    `meta[name="${name}"]`,
    () => Object.assign(document.createElement("meta"), { name }),
    (el) => el.setAttribute("content", content),
  );
}
function setMetaProp(property: string, content: string) {
  upsert(
    `meta[property="${property}"]`,
    () => {
      const m = document.createElement("meta");
      m.setAttribute("property", property);
      return m;
    },
    (el) => el.setAttribute("content", content),
  );
}
function setCanonical(href: string) {
  upsert(
    'link[rel="canonical"]',
    () => Object.assign(document.createElement("link"), { rel: "canonical" }),
    (el) => el.setAttribute("href", href),
  );
}

export function RouteMeta() {
  const [location] = useLocation();
  const { isRtl } = useLanguage();

  useEffect(() => {
    const m = pickMeta(location);
    const title = isRtl ? m.titleAr : m.titleEn;
    const desc = isRtl ? m.descAr : m.descEn;
    const site = isRtl ? SITE_AR : SITE_EN;
    const fullTitle = location === "/" ? title : `${title} · ${site}`;

    document.title = fullTitle;
    setMetaName("description", desc);
    setMetaProp("og:site_name", site);
    setMetaProp("og:title", fullTitle);
    setMetaProp("og:description", desc);
    setMetaProp("og:type", "website");
    setMetaProp("og:locale", isRtl ? "ar_AR" : "en_US");
    try {
      setMetaProp("og:url", window.location.href);
      setCanonical(window.location.origin + (import.meta.env.BASE_URL || "/").replace(/\/$/, "") + location);
    } catch {
      /* SSR/edge guards — window may be unavailable */
    }
    setMetaName("twitter:card", "summary_large_image");
    setMetaName("twitter:title", fullTitle);
    setMetaName("twitter:description", desc);
  }, [location, isRtl]);

  return null;
}
