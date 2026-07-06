import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import {
  Map as MapIcon,
  Search,
  X,
  ArrowRight,
  ArrowLeft,
  HeartHandshake,
  Mic,
  Stethoscope,
  HeartPulse,
  Home as HomeIcon,
  Truck,
  Users,
  HandHeart,
  Lock,
  Activity,
  Heart,
  Bell,
  ShoppingBag,
  Hammer,
  ShieldCheck,
  Building2,
  Network,
  Vote,
  AlertTriangle,
  MapPin,
  BookOpen,
  ScrollText,
  Eye,
  FileText,
  Sparkles,
  Inbox,
  Compass,
  HelpCircle,
  Info,
  Scale,
  CreditCard,
  LayoutDashboard,
  Globe2,
  KeyRound,
} from "lucide-react";

// ---------------------------------------------------------------------------
// System Map — the honest, complete DIRECTORY of the platform.
//
// This is the page the NotFound fallback and the footer point to: when a person
// is lost, this index should show them, in plain bilingual language, every
// public section of BuildersPalestine grouped by who it is for. Every entry below is a
// real <Link> to a route that EXISTS in App.tsx (verified), with a one-line
// description authored in BOTH Arabic and English.
//
// The grouping mirrors the canonical audience taxonomy used by the global ⌘K
// palette (GlobalSearch.tsx GROUPS) and the navbar (Navbar.tsx navGroups), so a
// person learns ONE mental model of the platform wherever they meet it.
//
// A keyboard-accessible bilingual filter narrows the directory in place; it
// matches against the title, description, route and keywords in either script.
// ---------------------------------------------------------------------------

type Entry = {
  href: string;
  en: string;
  ar: string;
  enDesc: string;
  arDesc: string;
  kw?: string;
  Icon: React.ComponentType<{ className?: string }>;
};

type Group = {
  id: string;
  en: string;
  ar: string;
  enLede: string;
  arLede: string;
  Icon: React.ComponentType<{ className?: string }>;
  entries: Entry[];
};

const GROUPS: Group[] = [
  {
    id: "get-help",
    en: "Get help",
    ar: "أحتاج مُساعَدة",
    enLede: "Ask for aid, track your case, and find services — no account needed.",
    arLede: "اِطلُب المُساعَدة، تابِع حالَتَك، وَجِد الخِدمات — دون حِساب.",
    Icon: HeartHandshake,
    entries: [
      {
        href: "/request-aid",
        en: "Request aid",
        ar: "اطلُب المُساعَدة",
        enDesc: "Submit a need and receive a private case number in seconds.",
        arDesc: "أَرسِل احتِياجَك واحصُل على رَقَم حالة سِرّيّ في ثَوانٍ.",
        kw: "help need food medicine ايد طلب",
        Icon: HeartHandshake,
      },
      {
        href: "/request-aid/voice",
        en: "Request aid by voice",
        ar: "اطلُب المُساعَدة بِالصَوت",
        enDesc: "Speak your request aloud when typing is hard.",
        arDesc: "تَكَلَّم بِطَلَبِك حين يَصعُب الكِتابة.",
        kw: "voice speak صوت",
        Icon: Mic,
      },
      {
        href: "/track",
        en: "Track my case",
        ar: "تابِع حالَتي",
        enDesc: "Check the status of a request with your private tracking code.",
        arDesc: "اِفحَص حالة طَلَبِك بِرَمز التَتَبُّع الخاصّ بِك.",
        kw: "status tracking code تتبع",
        Icon: Search,
      },
      {
        href: "/services",
        en: "Services directory",
        ar: "دَليل الخِدمات",
        enDesc: "Browse verified clinics, shelters and aid points near you.",
        arDesc: "تَصَفَّح العِيادات والمَآوي ونِقاط الإِغاثة المُتَحَقَّق مِنها قُربَك.",
        kw: "clinic services خدمات",
        Icon: Stethoscope,
      },
      {
        href: "/live-services",
        en: "Live services near me",
        ar: "خِدمات حَيّة بِالقُرب مِنّي",
        enDesc: "See what is open and reachable right now.",
        arDesc: "اُنظُر ما هو مَفتوح وَمُتاح الآن.",
        kw: "open now خريطة live",
        Icon: Activity,
      },
      {
        href: "/dawaee",
        en: "Dawa'ee — medicine assistant",
        ar: "دَوائي — مُساعِد الدَواء",
        enDesc: "Find a medicine, a substitute, or where it is in stock.",
        arDesc: "اِعثُر على دَواء أَو بَديل أَو مَكان تَوَفُّرِه.",
        kw: "medicine pharmacy دواء صيدلية",
        Icon: HeartPulse,
      },
      {
        href: "/dawri",
        en: "Dawri — clinic queues",
        ar: "دَوري — طَوابير العِيادات",
        enDesc: "Take a turn in line without standing in the heat.",
        arDesc: "خُذ دَورَك في الطابور دون الوُقوف في الحَرّ.",
        kw: "queue turn طابور دور",
        Icon: Users,
      },
      {
        href: "/medical-evacuation",
        en: "Medical evacuation",
        ar: "إِخلاء طِبّيّ",
        enDesc: "Request urgent evacuation for a critical medical case.",
        arDesc: "اِطلُب إِخلاءً عاجِلًا لِحالة طِبّيّة حَرِجة.",
        kw: "evac urgent critical اخلاء",
        Icon: HeartPulse,
      },
      {
        href: "/medical-bridge",
        en: "Medical bridge",
        ar: "الجِسر الطِبّيّ",
        enDesc: "Connect a medical need to a clinician who can answer it.",
        arDesc: "اِربِط احتِياجًا طِبّيًّا بِمُختَصّ يُمكِنُه الاِستِجابة.",
        kw: "doctor specialist جسر طبي",
        Icon: HeartHandshake,
      },
      {
        href: "/reunification",
        en: "Family reunification",
        ar: "لَمّ شَمل العائِلة",
        enDesc: "Search for and reconnect with separated loved ones.",
        arDesc: "اِبحَث عَن أَحِبَّتِك المُنفَصِلين وأَعِد التَواصُل مَعَهُم.",
        kw: "missing reunite شمل مفقود",
        Icon: Users,
      },
      {
        href: "/family-bridge",
        en: "Family bridge",
        ar: "جِسر العائِلات",
        enDesc: "Match a family in need with people ready to help.",
        arDesc: "اِربِط عائِلة مُحتاجة بِمَن هُم على اِستِعداد لِلمُساعَدة.",
        kw: "family match جسر عائلات",
        Icon: HeartHandshake,
      },
      {
        href: "/shelters",
        en: "Shelter",
        ar: "المَأوى",
        enDesc: "Find safe places to stay and available capacity.",
        arDesc: "اِعثُر على أَماكِن آمِنة لِلإِقامة والسَعة المُتاحة.",
        kw: "housing tent مأوى سكن",
        Icon: HomeIcon,
      },
      {
        href: "/needs",
        en: "Personal needs",
        ar: "احتِياجات شَخصِيّة",
        enDesc: "List the specific items you and your family need.",
        arDesc: "اُذكُر الأَغراض المُحَدَّدة الَّتي تَحتاجُها أَنت وعائِلَتُك.",
        kw: "items request احتياجات",
        Icon: HandHeart,
      },
      {
        href: "/distributions",
        en: "Aid convoys",
        ar: "قَوافِل الإِغاثة",
        enDesc: "Track distribution rounds and where to collect aid.",
        arDesc: "تابِع جَولات التَوزيع وَأَين تَستَلِم الإِغاثة.",
        kw: "distribution convoy قافلة توزيع",
        Icon: Truck,
      },
      {
        href: "/mental-health",
        en: "Wellbeing & mental health",
        ar: "الدَعم النَفسيّ",
        enDesc: "Quiet support and resources for the weight you carry.",
        arDesc: "دَعم هادِئ ومَوارِد لِلثِقل الَّذي تَحمِلُه.",
        kw: "support trauma نفسي صدمة",
        Icon: HeartPulse,
      },
      {
        href: "/vault",
        en: "Document vault",
        ar: "خَزنة الوَثائِق",
        enDesc: "Keep your papers safe and reachable on any device.",
        arDesc: "اِحفَظ أَوراقَك بِأَمان واجعَلها في مُتَناوَلِك من أَيّ جِهاز.",
        kw: "documents id خزنة وثائق",
        Icon: Lock,
      },
    ],
  },
  {
    id: "give",
    en: "Give & support",
    ar: "ادعَم وتَبَرَّع",
    enLede: "Direct your help where it lands, and follow its impact honestly.",
    arLede: "وَجِّه عَونَك حَيث يَصِل، وتابِع أَثَرَه بِصِدق.",
    Icon: Heart,
    entries: [
      {
        href: "/support",
        en: "Donate & support",
        ar: "تَبَرَّع وادعَم",
        enDesc: "Give to the work and choose where it goes.",
        arDesc: "تَبَرَّع لِلعَمَل واختَر وِجهَة عَطائِك.",
        kw: "give donation تبرع دعم",
        Icon: Heart,
      },
      {
        href: "/your-impact",
        en: "Your impact",
        ar: "أَثَر تَبَرُّعِك",
        enDesc: "Track a gift and see, transparently, what it changed.",
        arDesc: "تابِع تَبَرُّعَك واُنظُر بِشَفافيّة ما الَّذي غَيَّرَه.",
        kw: "gift receipt impact أثر إيصال",
        Icon: HandHeart,
      },
      {
        href: "/sponsor-a-family",
        en: "Sponsor a family",
        ar: "كَفالة عائِلة",
        enDesc: "Support one named family with steady, traceable help.",
        arDesc: "اِكفُل عائِلة بِعَينِها بِعَون ثابِت قابِل لِلتَتَبُّع.",
        kw: "sponsor monthly كفالة عائلة",
        Icon: HandHeart,
      },
      {
        href: "/appeals",
        en: "Appeals",
        ar: "المُناشَدات",
        enDesc: "Answer urgent, specific calls for help as they open.",
        arDesc: "اِستَجِب لِنِداءات عاجِلة مُحَدَّدة فَور صُدورِها.",
        kw: "campaign urgent نداء مناشدة",
        Icon: Bell,
      },
      {
        href: "/signup/donor",
        en: "Donor subscription",
        ar: "اشتِراك المانِح",
        enDesc: "Set up steady monthly giving with a clear account.",
        arDesc: "أَنشِئ عَطاءً شَهرِيًّا ثابِتًا بِحِساب واضِح.",
        kw: "monthly recurring اشتراك مانح",
        Icon: HandHeart,
      },
      {
        href: "/marketplace",
        en: "Cooperation marketplace",
        ar: "سوق التَعاوُن",
        enDesc: "Match surplus and skills with concrete needs.",
        arDesc: "اِربِط الفائِض والمَهارات بِاحتِياجات مَلموسة.",
        kw: "exchange goods سوق تبادل",
        Icon: ShoppingBag,
      },
    ],
  },
  {
    id: "my-identity",
    en: "My space & identity",
    ar: "مَساحَتي وهُوِيّتي",
    enLede: "Everything that is yours — your cases, gifts, file and updates.",
    arLede: "كُلّ ما هو لَك — حالاتُك، تَبَرُّعاتُك، مِلَفُّك وتَحديثاتُك.",
    Icon: Sparkles,
    entries: [
      {
        href: "/me",
        en: "My things",
        ar: "أَشيائي",
        enDesc: "One hub for your tracked cases, gifts and identity.",
        arDesc: "مَركَز واحِد لِحالاتِك المُتَتَبَّعة وتَبَرُّعاتِك وهُوِيَّتِك.",
        kw: "hub my space tracked أشيائي مساحتي",
        Icon: Sparkles,
      },
      {
        href: "/my-file",
        en: "My file & access log",
        ar: "مِلَفّي وسِجِلّ الوُصول",
        enDesc: "See your record and every time it was accessed.",
        arDesc: "اِطَّلِع على سِجِلِّك وكُلّ مَرّة جَرى فيها الوُصول إِلَيه.",
        kw: "privacy consent access ملف وصول",
        Icon: FileText,
      },
      {
        href: "/howeity",
        en: "Howeity — sovereign identity",
        ar: "هُوِيَّتي السِيادِيّة",
        enDesc: "An identity you own and can recover — not the institution.",
        arDesc: "هُوِيّة تَملِكُها وَيُمكِنُك اِستِعادَتُها — لا المُؤَسَّسة.",
        kw: "did key recover هوية مفتاح",
        Icon: KeyRound,
      },
      {
        href: "/inbox",
        en: "Inbox & updates",
        ar: "الوارِد والتَحديثات",
        enDesc: "Read messages and updates about your requests.",
        arDesc: "اِقرأ الرَسائِل والتَحديثات حَول طَلَباتِك.",
        kw: "messages notifications إشعارات وارد",
        Icon: Inbox,
      },
      {
        href: "/notifications",
        en: "Notification settings",
        ar: "إِعدادات الإِشعارات",
        enDesc: "Choose how and when we reach you.",
        arDesc: "اختَر كَيف ومَتى نَصِل إِلَيك.",
        kw: "alerts prefs إشعارات تنبيهات",
        Icon: Bell,
      },
      {
        href: "/privacy/my-data",
        en: "My privacy data",
        ar: "بَياناتي وخُصوصِيَّتي",
        enDesc: "View, export or request removal of your data.",
        arDesc: "اِعرِض بَياناتَك أَو صَدِّرها أَو اِطلُب حَذفَها.",
        kw: "dsar export delete خصوصية بيانات",
        Icon: Lock,
      },
    ],
  },
  {
    id: "build-govern",
    en: "Build & govern",
    ar: "ابنِ وحوكِم",
    enLede: "For organisations, partners and the shared governance of the network.",
    arLede: "لِلمُؤَسَّسات والشُرَكاء والحوكَمة المُشتَرَكة لِلشَبَكة.",
    Icon: Building2,
    entries: [
      {
        href: "/rebuild",
        en: "Rebuild OS",
        ar: "نِظام الإِعمار",
        enDesc: "Coordinate reconstruction, permits and material flow.",
        arDesc: "نَسِّق الإِعمار والتَصاريح وتَدَفُّق المَوادّ.",
        kw: "permit reconstruction إعمار بناء",
        Icon: Hammer,
      },
      {
        href: "/rebuild/permit",
        en: "Rebuild permit",
        ar: "تَصريح الإِعمار",
        enDesc: "Apply for and follow a reconstruction permit.",
        arDesc: "قَدِّم طَلَب تَصريح إِعمار وتابِعه.",
        kw: "permit apply تصريح",
        Icon: FileText,
      },
      {
        href: "/rebuild/tracker",
        en: "Aid-block tracker",
        ar: "مُتَتَبِّع عَوائِق الإِغاثة",
        enDesc: "Document where aid is blocked or delayed.",
        arDesc: "وَثِّق أَين تُعاق الإِغاثة أَو تَتَأَخَّر.",
        kw: "blockade delay عائق إغاثة",
        Icon: AlertTriangle,
      },
      {
        href: "/for-partners",
        en: "For partners",
        ar: "لِلشُرَكاء",
        enDesc: "How the platform serves NGOs, UN bodies and states.",
        arDesc: "كَيف تَخدِم المِنَصّة المُنَظَّمات والهَيئات الأُمَمِيّة والدُوَل.",
        kw: "ngo un partner شركاء",
        Icon: HeartHandshake,
      },
      {
        href: "/signup/org",
        en: "Register an organisation",
        ar: "سَجِّل مُنَظَّمَتَك",
        enDesc: "Bring your organisation onto the network.",
        arDesc: "أَدخِل مُنَظَّمَتَك إِلى الشَبَكة.",
        kw: "signup register تسجيل منظمة",
        Icon: Building2,
      },
      {
        href: "/orgs",
        en: "Organisations atlas",
        ar: "أَطلَس المُؤَسَّسات",
        enDesc: "Browse the organisations active on the platform.",
        arDesc: "تَصَفَّح المُؤَسَّسات النَشِطة على المِنَصّة.",
        kw: "ngo directory مؤسسات أطلس",
        Icon: ShieldCheck,
      },
      {
        href: "/federations",
        en: "Federations",
        ar: "الاِتِّحادات",
        enDesc: "Coalitions of organisations coordinating at scale.",
        arDesc: "تَحالُفات مِن المُؤَسَّسات تُنَسِّق على نِطاق واسِع.",
        kw: "coalition اتحاد تحالف",
        Icon: Network,
      },
      {
        href: "/network",
        en: "Live network",
        ar: "الشَبَكة الحَيّة",
        enDesc: "See the live web of responders and connections.",
        arDesc: "اُنظُر النَسيج الحَيّ لِلمُستَجيبين والصِلات.",
        kw: "graph responders شبكة",
        Icon: Network,
      },
      {
        href: "/council",
        en: "Council",
        ar: "المَجلِس",
        enDesc: "The governance body that steers the platform together.",
        arDesc: "هَيئة الحوكَمة الَّتي تُوَجِّه المِنَصّة مَعًا.",
        kw: "governance مجلس حوكمة",
        Icon: ShieldCheck,
      },
      {
        href: "/council/proposals",
        en: "Proposals",
        ar: "المُقتَرَحات",
        enDesc: "Read and weigh proposals up for shared decision.",
        arDesc: "اِقرأ وَزِن المُقتَرَحات المَطروحة لِلقَرار المُشتَرَك.",
        kw: "vote proposal مقترح تصويت",
        Icon: Vote,
      },
      {
        href: "/crisis-mode",
        en: "Crisis mode",
        ar: "وَضع الأَزَمة",
        enDesc: "The coordinated posture when a crisis escalates.",
        arDesc: "الوَضعِيّة المُنَسَّقة عِندَ تَصاعُد الأَزَمة.",
        kw: "emergency escalation أزمة طوارئ",
        Icon: AlertTriangle,
      },
      {
        href: "/gov/dashboard",
        en: "Sovereign government hub",
        ar: "البَوّابة الحُكومِيّة",
        enDesc: "The oversight workspace for governmental bodies.",
        arDesc: "مَساحة الإِشراف لِلجِهات الحُكومِيّة.",
        kw: "government oversight حكومة بوابة",
        Icon: Building2,
      },
      {
        href: "/volunteer",
        en: "Volunteer shifts",
        ar: "نَوبات التَطَوُّع",
        enDesc: "Offer your time and pick up a shift where it helps.",
        arDesc: "قَدِّم وَقتَك واحجِز نَوبة حَيث تَنفَع.",
        kw: "volunteer shift تطوع نوبة",
        Icon: Users,
      },
    ],
  },
  {
    id: "understand-gaza",
    en: "Understand Gaza",
    ar: "افهَم غَزّة",
    enLede: "The reality, in numbers and in human voices — verified, not spun.",
    arLede: "الواقِع بِالأَرقام وبِأَصوات البَشَر — مُوَثَّق، لا مُجَمَّل.",
    Icon: Globe2,
    entries: [
      {
        href: "/gaza-reality",
        en: "Reality in Gaza",
        ar: "الواقِع في غَزّة",
        enDesc: "The situation on the ground, told plainly.",
        arDesc: "الوَضع على الأَرض، مَحكِيًّا بِوُضوح.",
        kw: "stats reality واقع",
        Icon: MapPin,
      },
      {
        href: "/gaza",
        en: "Gaza atlas",
        ar: "أَطلَس غَزّة",
        enDesc: "A map of places, services and conditions.",
        arDesc: "خَريطة لِلأَماكِن والخِدمات والأَحوال.",
        kw: "map geography أطلس خريطة",
        Icon: MapPin,
      },
      {
        href: "/sitrep",
        en: "Situation report",
        ar: "تَقرير الوَضع",
        enDesc: "Today's situation report, updated continuously.",
        arDesc: "تَقرير الوَضع لِليَوم، يُحَدَّث باستِمرار.",
        kw: "sitrep daily وضع تقرير",
        Icon: Activity,
      },
      {
        href: "/daily-brief",
        en: "Daily brief",
        ar: "يَومِيّات غَزّة",
        enDesc: "A short, honest daily account of events.",
        arDesc: "سَرد يَوميّ قَصير صادِق لِلأَحداث.",
        kw: "news daily يوميات موجز",
        Icon: BookOpen,
      },
      {
        href: "/letters-to-gaza",
        en: "Letters to Gaza",
        ar: "رَسائِل إِلى غَزّة",
        enDesc: "Messages of solidarity sent to people in Gaza.",
        arDesc: "رَسائِل تَضامُن تُرسَل إِلى أَهل غَزّة.",
        kw: "solidarity letters رسائل",
        Icon: BookOpen,
      },
      {
        href: "/voices-from-gaza",
        en: "Voices from Gaza",
        ar: "أَصوات مِن غَزّة",
        enDesc: "First-hand voices, in their own words.",
        arDesc: "أَصوات مُباشِرة، بِكَلِماتِهِم.",
        kw: "testimony voices أصوات",
        Icon: Mic,
      },
      {
        href: "/bridge-of-solidarity",
        en: "Bridge of solidarity",
        ar: "جِسر التَضامُن",
        enDesc: "Connect people outside with people inside.",
        arDesc: "اِربِط مَن في الخارِج بِمَن في الداخِل.",
        kw: "solidarity bridge تضامن جسر",
        Icon: HeartHandshake,
      },
      {
        href: "/martyrs",
        en: "Martyrs memorial",
        ar: "نُصُب الشُهَداء",
        enDesc: "A named, dignified record of those killed.",
        arDesc: "سِجِلّ مَوسوم كَريم لِمَن قُتِلوا.",
        kw: "memorial names شهداء نصب",
        Icon: ScrollText,
      },
      {
        href: "/eyewitness",
        en: "Verified eyewitness",
        ar: "شاهِد عَيان مُوَثَّق",
        enDesc: "Documented, verified eyewitness accounts.",
        arDesc: "رِوايات شُهود عَيان مُوَثَّقة ومُتَحَقَّق مِنها.",
        kw: "witness evidence شاهد عيان",
        Icon: Eye,
      },
      {
        href: "/recital",
        en: "Recital",
        ar: "التِلاوة",
        enDesc: "A space for remembrance and recitation.",
        arDesc: "مَساحة لِلذِكر والتِلاوة.",
        kw: "quran remembrance تلاوة ذكر",
        Icon: BookOpen,
      },
      {
        href: "/carriers",
        en: "Carriers",
        ar: "الحامِلون",
        enDesc: "Those who carry stories and aid across the divide.",
        arDesc: "مَن يَحمِلون الحِكايات والعَون عَبر الفاصِل.",
        kw: "carriers حاملون",
        Icon: HandHeart,
      },
      {
        href: "/incidents",
        en: "Incident reports",
        ar: "البَلاغات",
        enDesc: "Report and review documented incidents.",
        arDesc: "أَبلِغ عَن الحَوادِث المُوَثَّقة وراجِعها.",
        kw: "report incident بلاغ حادث",
        Icon: AlertTriangle,
      },
    ],
  },
  {
    id: "trust-platform",
    en: "Trust & platform",
    ar: "الثِقة والمِنَصّة",
    enLede: "How the platform works, what it promises, and how to verify it.",
    arLede: "كَيف تَعمَل المِنَصّة، وبِماذا تَعِد، وكَيف تَتَحَقَّق مِنها.",
    Icon: ShieldCheck,
    entries: [
      {
        href: "/start",
        en: "Start here",
        ar: "اِبدأ مِن هُنا",
        enDesc: "A guided path through how everything works.",
        arDesc: "مَسار مُوَجَّه يَشرَح كَيف يَعمَل كُلّ شَيء.",
        kw: "guide onboarding ابدأ دليل",
        Icon: Compass,
      },
      {
        href: "/help",
        en: "Help & FAQ",
        ar: "المُساعَدة والأَسئِلة",
        enDesc: "Answers to the questions people ask most.",
        arDesc: "إِجابات عَن الأَسئِلة الأَكثَر شُيوعًا.",
        kw: "support faq مساعدة أسئلة",
        Icon: HelpCircle,
      },
      {
        href: "/trust-hub",
        en: "Our promises (Trust)",
        ar: "وُعودُنا (الثِقة)",
        enDesc: "The promises we make — live, partial, and roadmap — and how we keep them.",
        arDesc: "الوُعود الَّتي نَقطَعُها — منجزة وجزئية وقيد التنفيذ — وكَيف نَفي بِها.",
        kw: "promises trust وعود ثقة",
        Icon: ShieldCheck,
      },
      {
        href: "/trust-room",
        en: "Trust room",
        ar: "غُرفة الثِقة",
        enDesc: "Open evidence of how decisions are made.",
        arDesc: "أَدِلّة مَفتوحة على كَيفِيّة اِتِّخاذ القَرارات.",
        kw: "audit evidence ثقة غرفة",
        Icon: ShieldCheck,
      },
      {
        href: "/ledger",
        en: "Public ledger",
        ar: "السِجِلّ العامّ",
        enDesc: "A verifiable record anyone can check.",
        arDesc: "سِجِلّ قابِل لِلتَحَقُّق يَستَطيع الجَميع فَحصُه.",
        kw: "ledger verify proof سجل تحقق",
        Icon: Scale,
      },
      {
        href: "/security",
        en: "Security & compliance",
        ar: "الأَمان والامتِثال",
        enDesc: "How your data is protected and handled.",
        arDesc: "كَيف تُحمى بَياناتُك وتُعالَج.",
        kw: "security compliance أمان امتثال",
        Icon: Lock,
      },
      {
        href: "/privacy",
        en: "Privacy",
        ar: "الخُصوصِيّة",
        enDesc: "What we collect, why, and what we never do.",
        arDesc: "ما نَجمَعُه ولِماذا، وما لا نَفعَلُه أَبَدًا.",
        kw: "privacy policy خصوصية سياسة",
        Icon: Lock,
      },
      {
        href: "/decision-map",
        en: "Decision map",
        ar: "خَريطة القَرار",
        enDesc: "See how a request becomes a decision, step by step.",
        arDesc: "اُنظُر كَيف يُصبِح الطَلَب قَرارًا، خُطوة بِخُطوة.",
        kw: "flow process قرار خريطة",
        Icon: MapPin,
      },
      {
        href: "/case-studies",
        en: "Case studies",
        ar: "دِراسات حالة",
        enDesc: "Real examples of the platform at work.",
        arDesc: "أَمثِلة واقِعِيّة لِلمِنَصّة وهي تَعمَل.",
        kw: "examples stories دراسات حالة",
        Icon: Sparkles,
      },
      {
        href: "/about",
        en: "About",
        ar: "نَبذة عَنّا",
        enDesc: "Who we are and why this exists.",
        arDesc: "مَن نَحنُ ولِماذا وُجِدَ هذا.",
        kw: "about mission نبذة",
        Icon: Info,
      },
      {
        href: "/protocol",
        en: "Protocol",
        ar: "البُروتوكول",
        enDesc: "The operating model the platform runs on.",
        arDesc: "نَموذَج التَشغيل الَّذي تَعمَل عَلَيه المِنَصّة.",
        kw: "protocol model بروتوكول",
        Icon: Network,
      },
      {
        href: "/pricing",
        en: "Pricing",
        ar: "الاِشتِراكات",
        enDesc: "What the platform costs partners, transparently.",
        arDesc: "ماذا تُكَلِّف المِنَصّة الشُرَكاء، بِشَفافيّة.",
        kw: "pricing plans اشتراكات تسعير",
        Icon: CreditCard,
      },
      {
        href: "/login",
        en: "Sign in",
        ar: "تَسجيل الدُخول",
        enDesc: "Access your staff or organisation dashboard.",
        arDesc: "اُدخُل إِلى لَوحة فَريقِك أَو مُنَظَّمَتِك.",
        kw: "login dashboard دخول لوحة",
        Icon: LayoutDashboard,
      },
      {
        href: "/partner",
        en: "Request partnership",
        ar: "اُطلُب شَراكة",
        enDesc: "Begin a partnership with the platform.",
        arDesc: "اِبدأ شَراكة مَع المِنَصّة.",
        kw: "partner contact شراكة",
        Icon: HeartHandshake,
      },
    ],
  },
];

const TOTAL_ENTRIES = GROUPS.reduce((n, g) => n + g.entries.length, 0);

function matches(entry: Entry, q: string): boolean {
  if (!q) return true;
  const hay = `${entry.en} ${entry.ar} ${entry.enDesc} ${entry.arDesc} ${entry.kw ?? ""} ${entry.href}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((tok) => hay.includes(tok));
}

export default function SystemMap() {
  const { isRtl } = useLanguage();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  // Title / description / OG are set centrally by RouteMeta (lib/seo.tsx).
  const filteredGroups = useMemo(
    () =>
      GROUPS.map((g) => ({
        group: g,
        entries: g.entries.filter((e) => matches(e, query)),
      })).filter((g) => g.entries.length > 0),
    [query],
  );

  const resultCount = useMemo(
    () => filteredGroups.reduce((n, g) => n + g.entries.length, 0),
    [filteredGroups],
  );

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Hero */}
        <section className="relative isolate border-b border-border/40 overflow-hidden">
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-gradient-to-b from-secondary/60 via-background to-background"
          />
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 -z-10 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent"
          />
          <div className="mx-auto max-w-4xl px-5 sm:px-8 py-12 sm:py-16 text-center">
            <p className="eyebrow-wide inline-flex items-center gap-2 text-primary">
              <MapIcon className="h-3.5 w-3.5" aria-hidden />
              {isRtl ? "خَريطة النِظام" : "System Map"}
            </p>
            <h1 className="mt-4 text-display-2 text-balance rc-fade-up">
              {isRtl
                ? "كُلّ ركن في المِنَصّة — في صَفحة واحِدة."
                : "Every corner of the platform — on one page."}
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-muted-foreground leading-relaxed text-pretty max-w-2xl mx-auto rc-fade-up rc-stagger-1">
              {isRtl
                ? "إِن ضَلَلت الطَريق، اِبدأ هُنا. هذا دَليل كامِل لِكُلّ قِسم عَلَنيّ، مُرَتَّب حَسَب مَن هو لَه — كُلّ رابِط يَفتَح صَفحة حَقيقِيّة."
                : "If you got lost, start here. This is a complete index of every public section, grouped by who it's for — every link opens a real page."}
            </p>

            {/* Filter */}
            <div className="mt-9 max-w-xl mx-auto rc-fade-up rc-stagger-2">
              <label htmlFor="system-map-filter" className="sr-only">
                {isRtl ? "اُرشُح أَقسام المِنَصّة" : "Filter platform sections"}
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-4 h-4 w-4 text-muted-foreground"
                  aria-hidden
                />
                <input
                  id="system-map-filter"
                  ref={inputRef}
                  type="text"
                  inputMode="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && query) {
                      e.preventDefault();
                      setQuery("");
                    }
                  }}
                  placeholder={
                    isRtl
                      ? "اُرشُح… (مَثَلًا: دَواء، كَفالة، إِعمار)"
                      : "Filter… (e.g. medicine, sponsor, rebuild)"
                  }
                  dir={isRtl ? "rtl" : "ltr"}
                  className="w-full h-12 rounded-xl border border-border bg-card ps-11 pe-11 text-[15px] text-foreground placeholder:text-muted-foreground shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:border-primary/60"
                  data-testid="system-map-filter"
                  aria-describedby="system-map-result-count"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      inputRef.current?.focus();
                    }}
                    className="absolute top-1/2 -translate-y-1/2 end-2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    aria-label={isRtl ? "مَسح البَحث" : "Clear filter"}
                    data-testid="system-map-filter-clear"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </div>
              <p
                id="system-map-result-count"
                className="mt-3 text-xs text-muted-foreground"
                aria-live="polite"
                data-testid="system-map-result-count"
              >
                {query
                  ? isRtl
                    ? `${resultCount.toLocaleString("ar-EG")} من ${TOTAL_ENTRIES.toLocaleString("ar-EG")} قِسم`
                    : `${resultCount} of ${TOTAL_ENTRIES} sections`
                  : isRtl
                    ? `${TOTAL_ENTRIES.toLocaleString("ar-EG")} قِسم عَبر ${GROUPS.length.toLocaleString("ar-EG")} مَجموعات`
                    : `${TOTAL_ENTRIES} sections across ${GROUPS.length} groups`}
              </p>
            </div>
          </div>
        </section>

        {/* Directory */}
        <section className="py-14 sm:py-20" data-testid="system-map-directory">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            {filteredGroups.length === 0 ? (
              <div
                className="rounded-3xl border border-border/60 bg-card p-10 text-center"
                data-testid="system-map-empty"
              >
                <Search className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
                <p className="mt-4 text-base font-medium text-foreground">
                  {isRtl ? "لا قِسم يُطابِق بَحثَك." : "No section matches your search."}
                </p>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {isRtl
                    ? "جَرِّب كَلِمة أَبسَط، أَو اِمسَح المُرَشِّح لِرُؤية كُلّ شَيء."
                    : "Try a simpler word, or clear the filter to see everything."}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl border border-border bg-background px-4 h-10 text-sm font-medium hover:bg-secondary transition-colors"
                >
                  {isRtl ? "اِمسَح المُرَشِّح" : "Clear filter"}
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
            ) : (
              <div className="space-y-12 sm:space-y-16">
                {filteredGroups.map(({ group, entries }) => {
                  const GIcon = group.Icon;
                  return (
                    <section
                      key={group.id}
                      aria-labelledby={`group-${group.id}`}
                      data-testid={`system-map-group-${group.id}`}
                      className="scroll-mt-24"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                          <GIcon className="h-5 w-5" aria-hidden />
                        </div>
                        <div className="min-w-0">
                          <h2
                            id={`group-${group.id}`}
                            className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
                          >
                            {isRtl ? group.ar : group.en}
                          </h2>
                          <p className="mt-1 text-sm sm:text-[15px] text-muted-foreground leading-relaxed text-pretty">
                            {isRtl ? group.arLede : group.enLede}
                          </p>
                        </div>
                      </div>

                      <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {entries.map((entry) => {
                          const EIcon = entry.Icon;
                          return (
                            <li key={entry.href}>
                              <Link
                                href={entry.href}
                                data-testid={`system-map-entry-${entry.href}`}
                                className="group/entry flex h-full items-start gap-3 rounded-2xl border border-border/60 bg-card p-4 sm:p-5 transition-all hover:border-primary/40 hover:bg-secondary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 elevation-1 hover:elevation-2"
                              >
                                <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted/60 text-muted-foreground transition-colors group-hover/entry:bg-primary/10 group-hover/entry:text-primary">
                                  <EIcon className="h-[18px] w-[18px]" aria-hidden />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center gap-1.5">
                                    <span className="font-semibold text-[15px] text-foreground leading-snug">
                                      {isRtl ? entry.ar : entry.en}
                                    </span>
                                    <Arrow
                                      className="h-3.5 w-3.5 shrink-0 text-muted-foreground/0 transition-colors group-hover/entry:text-primary"
                                      aria-hidden
                                    />
                                  </span>
                                  <span className="mt-1 block text-[13px] text-muted-foreground leading-relaxed text-pretty">
                                    {isRtl ? entry.arDesc : entry.enDesc}
                                  </span>
                                  <span className="mt-1.5 block font-mono text-[11px] text-muted-foreground/60 truncate">
                                    {entry.href}
                                  </span>
                                </span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Honest fallback CTA */}
        <section className="py-14 sm:py-20 border-t border-border/40 bg-gradient-to-b from-secondary/30 via-background to-background">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <div className="rounded-3xl border border-border/60 bg-card p-8 sm:p-10 text-center elevation-2">
              <Heart className="h-9 w-9 mx-auto text-primary" aria-hidden />
              <h2 className="mt-5 text-display-3 text-balance">
                {isRtl
                  ? "إِن لَم تَجِد ما تَبحَث عَنه، اِبدأ مِن هُنا."
                  : "If you didn't find what you need, start here."}
              </h2>
              <p className="mt-3 text-muted-foreground leading-relaxed text-pretty max-w-xl mx-auto">
                {isRtl
                  ? "كُلّ خِدمة عَلَنِيّة تَفتَح بِنَقرة واحِدة — لا حِسابات، لا عَوائِق. وإِن كُنت تَبحَث، اِضغَط ⌘K في أَيّ وَقت."
                  : "Every public service opens with a single click — no accounts, no gates. To search anytime, press ⌘K."}
              </p>
              <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
                <Link
                  href="/request-aid"
                  data-testid="system-map-cta-request"
                  className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors"
                >
                  {isRtl ? "اِطلُب مُساعَدة" : "Request aid"}
                  <Arrow className="h-4 w-4" aria-hidden />
                </Link>
                <Link
                  href="/start"
                  data-testid="system-map-cta-start"
                  className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-xl border border-border bg-background font-semibold hover:bg-secondary transition-colors"
                >
                  {isRtl ? "اِبدأ مِن هُنا" : "Start here"}
                  <Arrow className="h-4 w-4" aria-hidden />
                </Link>
                <Link
                  href="/help"
                  data-testid="system-map-cta-help"
                  className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-xl border border-border bg-background font-semibold hover:bg-secondary transition-colors"
                >
                  {isRtl ? "المُساعَدة والأَسئِلة" : "Help & FAQ"}
                  <Arrow className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
