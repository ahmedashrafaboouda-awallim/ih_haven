export type Audience =
  | "field_responders"
  | "local_ngos"
  | "international_orgs"
  | "donors_diaspora"
  | "general_public";

export type OfferingStatus = "live" | "beta" | "planned";

export type IconName =
  | "HeartHandshake"
  | "Stethoscope"
  | "Users"
  | "Truck"
  | "Home"
  | "HandHeart"
  | "Bell"
  | "Activity"
  | "MapPin"
  | "ShieldCheck"
  | "AlertTriangle"
  | "HeartPulse"
  | "Lock"
  | "Building2"
  | "Megaphone"
  | "BookOpen"
  | "Sparkles"
  | "FileText"
  | "Globe2"
  | "Search"
  | "Heart"
  | "Mail"
  | "MessageSquare"
  | "Network"
  | "ScrollText"
  | "Eye"
  | "Brain"
  | "ClipboardList"
  | "LifeBuoy"
  | "Radio";

export interface OfferingRoute {
  path: string;
  labelAr: string;
  labelEn: string;
  authRequired?: boolean;
}

export interface OfferingFeature {
  ar: string;
  en: string;
}

export interface PartnerOffering {
  id: string;
  iconName: IconName;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  audiences: ReadonlyArray<Audience>;
  features: ReadonlyArray<OfferingFeature>;
  routes: ReadonlyArray<OfferingRoute>;
  status: OfferingStatus;
}

export const AUDIENCES: ReadonlyArray<{
  value: Audience;
  ar: string;
  en: string;
  shortAr: string;
  shortEn: string;
  descAr: string;
  descEn: string;
}> = [
  {
    value: "field_responders",
    ar: "المُسعِفون وَفِرَق الاِستِجابة",
    en: "Frontline responders",
    shortAr: "مُسعِفون",
    shortEn: "Responders",
    descAr:
      "فِرَق الإِنقاذ وَالإِسعاف وَالمُتَطَوِّعون المَيدانيّون الَّذين يَستَلِمون الحالات وَيُديرون الاِستِجابة عَلى الأَرض.",
    descEn:
      "Rescue, ambulance and field volunteer teams who receive cases and run on-the-ground response.",
  },
  {
    value: "local_ngos",
    ar: "الجَمعيّات وَالمُؤَسَّسات المَحَلّيّة",
    en: "Local NGOs",
    shortAr: "جَمعيّات",
    shortEn: "Local NGOs",
    descAr:
      "الجَمعيّات الفِلَسطينيّة وَالعَرَبيّة العامِلة في غَزّة وَالضِّفّة الَّتي تَحتاج تَنسيقًا وَأَدَوات وَشَفافيّة.",
    descEn:
      "Palestinian and Arab civil-society organizations operating in Gaza and the West Bank that need coordination, tooling, and transparency.",
  },
  {
    value: "international_orgs",
    ar: "المُؤَسَّسات الدَّوليّة وَالأُمَميّة",
    en: "International organizations",
    shortAr: "دَوليّة",
    shortEn: "International",
    descAr:
      "وَكالات الأُمَم المُتَّحِدة وَالصَّليب الأَحمَر وَالمُنَظَّمات الدَّوليّة غَير الحُكوميّة الَّتي تَطلُب بَيانات حالة وَتَنسيق.",
    descEn:
      "UN agencies, the Red Cross/Crescent movement, and INGOs that need situational data and coordination touchpoints.",
  },
  {
    value: "donors_diaspora",
    ar: "المُتَبَرِّعون وَالمُغتَرِبون",
    en: "Donors & diaspora",
    shortAr: "داعِمون",
    shortEn: "Donors",
    descAr:
      "الأَفراد وَالعائِلات وَالمَجالِس وَدور العِبادة الَّتي تَبحَث عَن طَريقة كَريمة وَمُباشِرة لِلدَّعم.",
    descEn:
      "Individuals, families, councils and houses of worship looking for a dignified, direct way to support.",
  },
  {
    value: "general_public",
    ar: "الجُمهور وَالإِعلام",
    en: "General public & media",
    shortAr: "جُمهور",
    shortEn: "Public",
    descAr:
      "الزّائِرون وَالصَّحَفيّون وَكُلّ مَن يُريد فَهمًا صادِقًا لِلوَضع وَطُرُق المُساعَدة.",
    descEn:
      "Visitors, journalists and everyone seeking an honest read on the situation and how to help.",
  },
];

export const STATUS_LABELS: Record<
  OfferingStatus,
  { ar: string; en: string }
> = {
  live: { ar: "مُتاح الآن", en: "Live" },
  beta: { ar: "تَجريبيّ", en: "Beta" },
  planned: { ar: "قَريبًا", en: "Planned" },
};

export const PARTNER_OFFERINGS: ReadonlyArray<PartnerOffering> = [
  {
    id: "case-intake",
    iconName: "HeartHandshake",
    titleAr: "اِستِقبال طَلَبات الإِغاثة وَتَتَبُّعها",
    titleEn: "Aid intake & case tracking",
    descriptionAr:
      "نَموذَج طَلَب إِغاثة بِسيط بِالعَرَبيّة وَالإِنجليزيّة، مَع خِيار التَّسجيل الصَّوتيّ، وَرَقم تَتَبُّع لِكُلّ حالة.",
    descriptionEn:
      "A simple bilingual aid-request form, voice-note intake, and a tracking code per case so families and field teams can follow status.",
    audiences: ["field_responders", "local_ngos", "donors_diaspora", "general_public"],
    features: [
      { ar: "نَموذَج كِتابيّ وَنَموذَج صَوتيّ.", en: "Written and voice intake forms." },
      { ar: "رَقم تَتَبُّع آمِن لِكُلّ حالة.", en: "Secure tracking code per case." },
      { ar: "تَحديثات مُباشَرة في صُندوق الوارِد.", en: "Live updates surfaced in the inbox." },
    ],
    routes: [
      { path: "/request-aid", labelAr: "طَلَب الإِغاثة", labelEn: "Request aid" },
      { path: "/request-aid/voice", labelAr: "طَلَب صَوتيّ", labelEn: "Voice request" },
      { path: "/track", labelAr: "تَتَبُّع حالة", labelEn: "Track a case" },
      { path: "/inbox", labelAr: "صُندوق الوارِد", labelEn: "Updates inbox" },
    ],
    status: "live",
  },
  {
    id: "medical-evac",
    iconName: "Stethoscope",
    titleAr: "تَنسيق الإِخلاء الطِّبّيّ",
    titleEn: "Medical evacuation coordination",
    descriptionAr:
      "تَسجيل طَلَبات الإِخلاء الطِّبّيّ، مَع رَقم تَتَبُّع لِلعائِلة وَلِلجِهة المُنَفِّذة.",
    descriptionEn:
      "Register medical evacuation requests with a tracking code shared with the family and the executing agency.",
    audiences: ["field_responders", "local_ngos", "international_orgs"],
    features: [
      { ar: "تَسجيل الحالة الطِّبّيّة مَع المُستَنَدات.", en: "Capture clinical state plus documents." },
      { ar: "صَفحة تَتَبُّع لَوحَة الحالة لِلعائِلة.", en: "Family-facing status tracking page." },
      { ar: "تَكامُل مَع لَوحة الإِدارة لِلتَّخصيص.", en: "Admin queue for triage and assignment." },
    ],
    routes: [
      { path: "/medical-evacuation", labelAr: "إِخلاء طِبّيّ", labelEn: "Medical evacuation" },
    ],
    status: "live",
  },
  {
    id: "reunification",
    iconName: "Users",
    titleAr: "لَمّ شَمل العائِلات",
    titleEn: "Family reunification",
    descriptionAr:
      "سَجِلّ مَفتوح لِلباحِثين عَن ذَويهم في غَزّة، يَحتَرِم الخُصوصيّة وَيَدعَم البَحث المُتَعَدِّد اللُّغات.",
    descriptionEn:
      "An open registry for people searching for loved ones in Gaza, privacy-respecting and multilingual.",
    audiences: ["general_public", "donors_diaspora", "local_ngos"],
    features: [
      { ar: "إِدخال طَلَب البَحث بِخُطوات قَليلة.", en: "Lightweight search-request entry." },
      { ar: "بَحث ثُنائيّ اللُّغة في السِّجِلّ.", en: "Bilingual registry search." },
      { ar: "ضَوابِط خُصوصيّة صارِمة.", en: "Strict privacy controls." },
    ],
    routes: [
      { path: "/reunification", labelAr: "لَمّ الشَّمل", labelEn: "Reunification" },
    ],
    status: "live",
  },
  {
    id: "aid-convoys",
    iconName: "Truck",
    titleAr: "قَوافِل الإِغاثة وَالتَّوزيعات",
    titleEn: "Aid convoys & distributions",
    descriptionAr:
      "تَسجيل قَوافِل الإِغاثة وَالتَّوزيعات، مَع تَفاصيل عامّة لِلشَّفافيّة وَإِشعار العائِلات.",
    descriptionEn:
      "Log aid convoys and distributions with public-facing details for transparency and to notify families.",
    audiences: ["field_responders", "local_ngos", "international_orgs"],
    features: [
      { ar: "صَفحة عامّة لِكُلّ قافِلة.", en: "Public detail page per convoy." },
      { ar: "تَواريخ وَأَماكِن وَكَمّيّات مُعلَنة.", en: "Published dates, locations, quantities." },
      { ar: "لَوحة إِدارة لِلجِهة المُنَفِّذة.", en: "Admin board for the operating agency." },
    ],
    routes: [
      { path: "/distributions", labelAr: "قَوافِل الإِغاثة", labelEn: "Aid convoys" },
    ],
    status: "live",
  },
  {
    id: "shelters",
    iconName: "Home",
    titleAr: "دَليل المَأوى",
    titleEn: "Shelter directory",
    descriptionAr:
      "دَليل لِلمَأوى وَنِقاط الإِيواء مَع المَوقِع وَالطّاقة الاِستيعابيّة وَالمُلاحَظات الميدانيّة.",
    descriptionEn:
      "Directory of shelters and IDP sites with location, capacity notes, and field updates.",
    audiences: ["field_responders", "local_ngos", "international_orgs", "general_public"],
    features: [
      { ar: "بَحث جُغرافيّ بَسيط.", en: "Simple geographic search." },
      { ar: "تَحديث الحالة مِن جِهة مَوثوقة.", en: "Trusted-source status updates." },
      { ar: "مُلاحَظات السَّلامة وَالاِحتِياجات.", en: "Safety and need notes." },
    ],
    routes: [
      { path: "/shelters", labelAr: "المَأوى", labelEn: "Shelters" },
    ],
    status: "live",
  },
  {
    id: "personal-needs",
    iconName: "HandHeart",
    titleAr: "لَوحة الاِحتِياجات الشَّخصيّة",
    titleEn: "Personal-needs board",
    descriptionAr:
      "لَوحة لِنَشر اِحتِياجات أُسَريّة مُحَدَّدة (طِبّيّة، رَضاعة، مِظَلّات، ماء…) لِيُلَبّيها داعِم مُباشَرة.",
    descriptionEn:
      "Board for publishing specific household needs (medical, baby, tents, water…) so a supporter can fulfill one directly.",
    audiences: ["field_responders", "local_ngos", "donors_diaspora"],
    features: [
      { ar: "تَصنيف الاِحتِياج بِدِقّة.", en: "Granular need categorization." },
      { ar: "تَوفيق مُباشِر بَين الاِحتِياج وَالدّاعِم.", en: "Direct need-to-supporter matching." },
      { ar: "حِفظ كَرامة الأُسرة وَخُصوصيّتها.", en: "Preserves family dignity and privacy." },
    ],
    routes: [
      { path: "/needs", labelAr: "الاِحتِياجات", labelEn: "Needs board" },
    ],
    status: "live",
  },
  {
    id: "volunteer-shifts",
    iconName: "ClipboardList",
    titleAr: "إِدارة وَردِيّات التَّطَوُّع",
    titleEn: "Volunteer shift management",
    descriptionAr:
      "نَشر وَردِيّات تَطَوُّع وَتَسجيل المُتَطَوِّعين، مَع لَوحة إِدارة وَأَدَوات تَوزيع.",
    descriptionEn:
      "Publish volunteer shifts, accept signups, and manage rosters from an admin board.",
    audiences: ["field_responders", "local_ngos"],
    features: [
      { ar: "تَقويم وَردِيّات وَاضِح.", en: "Clear shift calendar." },
      { ar: "تَسجيل ذاتيّ لِلمُتَطَوِّع.", en: "Self-service volunteer signup." },
      { ar: "صَلاحيّات إِدارة وَتَتَبُّع الحُضور.", en: "Admin permissions and attendance tracking." },
    ],
    routes: [
      { path: "/volunteer", labelAr: "التَّطَوُّع", labelEn: "Volunteer shifts" },
    ],
    status: "live",
  },
  {
    id: "sponsor-family",
    iconName: "Heart",
    titleAr: "كَفالة عائِلة",
    titleEn: "Sponsor a family",
    descriptionAr:
      "تَوفيق دَوريّ بَين عائِلة مُحتاجة وَكَفيل، مَع جِدار شَفّاف لِلكَفالات النَّشِطة.",
    descriptionEn:
      "Recurring matching between a family in need and a sponsor, with a transparent wall of active sponsorships.",
    audiences: ["donors_diaspora", "local_ngos"],
    features: [
      { ar: "صَفحة جِدار عامّة لِلتَّأكيد.", en: "Public wall for accountability." },
      { ar: "إِدارة الكَفالات مِن لَوحة الجَمعيّة.", en: "NGO-side admin for sponsorships." },
      { ar: "إِحصائيّات عَلَنيّة لِلكَفيل.", en: "Public sponsor-facing stats." },
    ],
    routes: [
      { path: "/sponsor-a-family", labelAr: "كَفالة عائِلة", labelEn: "Sponsor a family" },
    ],
    status: "live",
  },
  {
    id: "appeals",
    iconName: "Megaphone",
    titleAr: "بَثّ المُناشَدات",
    titleEn: "Appeals broadcasting",
    descriptionAr:
      "نَشر مُناشَدات إِنسانيّة عاجِلة لِيَراها الجُمهور وَالداعِمون، مَع لَوحة إِحصاءات.",
    descriptionEn:
      "Publish urgent humanitarian appeals visible to the public and supporters, with stats dashboard.",
    audiences: ["local_ngos", "donors_diaspora", "general_public"],
    features: [
      { ar: "نَموذَج مُناشَدة مَع تَحَقُّق.", en: "Vetted appeal submission form." },
      { ar: "تَصنيف حَسَب النَّوع وَالعاجِل.", en: "Category and urgency tagging." },
      { ar: "إِدارة المُناشَدات لِلشَّريك.", en: "Partner-side appeal admin." },
    ],
    routes: [
      { path: "/appeals", labelAr: "المُناشَدات", labelEn: "Appeals" },
    ],
    status: "live",
  },
  {
    id: "daily-brief",
    iconName: "FileText",
    titleAr: "اليَوميّة وَتَقرير الوَضع",
    titleEn: "Daily brief & sit-rep",
    descriptionAr:
      "مُلَخَّص يَوميّ مُحَرَّر وَتَقرير وَضع شامِل، مَع خِدمات حَيّة لِمُتابَعة الحالة.",
    descriptionEn:
      "Edited daily summary, comprehensive sit-rep, and a live-services view to track operational status.",
    audiences: ["international_orgs", "donors_diaspora", "general_public"],
    features: [
      { ar: "نَشَرة يَوميّة مُحَرَّرة.", en: "Edited daily bulletin." },
      { ar: "تَقرير وَضع مُحَدَّث.", en: "Live situation report." },
      { ar: "صَفحة خَدَمات تَعمَل لَحظيًّا.", en: "Live-status services page." },
    ],
    routes: [
      { path: "/daily-brief", labelAr: "اليَوميّة", labelEn: "Daily brief" },
      { path: "/sitrep", labelAr: "تَقرير الوَضع", labelEn: "Sit-rep" },
      { path: "/live-services", labelAr: "خَدَمات حَيّة", labelEn: "Live services" },
    ],
    status: "live",
  },
  {
    id: "voices-letters",
    iconName: "MessageSquare",
    titleAr: "أَصوات وَرَسائل غَزّة",
    titleEn: "Voices & letters from/to Gaza",
    descriptionAr:
      "مِنَصّة لِنَشر أَصوات السُّكّان مِن داخِل غَزّة، وَتَلَقّي رَسائل تَضامُن مِنَ العالَم.",
    descriptionEn:
      "A platform for publishing residents' voices from inside Gaza, and receiving letters of solidarity from around the world.",
    audiences: ["general_public", "donors_diaspora", "international_orgs"],
    features: [
      { ar: "نَشر مُحَرَّر لِلأَصوات.", en: "Curated publication of voices." },
      { ar: "تَلَقّي رَسائل عامّة بِلُغات مُتَعَدِّدة.", en: "Multi-language public letter intake." },
      { ar: "إِحصاءات وَدَوَل المَصدَر.", en: "Source-country and stats panels." },
    ],
    routes: [
      { path: "/voices-from-gaza", labelAr: "أَصوات مِن غَزّة", labelEn: "Voices from Gaza" },
      { path: "/letters-to-gaza", labelAr: "رَسائل إِلى غَزّة", labelEn: "Letters to Gaza" },
    ],
    status: "live",
  },
  {
    id: "solidarity-bridge",
    iconName: "Network",
    titleAr: "جِسر التَّضامُن",
    titleEn: "Bridge of solidarity",
    descriptionAr:
      "صَفحة جامِعة لِأَفعال التَّضامُن العالَميّة، تُبرِز المُبادَرات وَتَدعو لِلاِنضِمام.",
    descriptionEn:
      "A hub that highlights global solidarity actions and invites others to join.",
    audiences: ["donors_diaspora", "general_public"],
    features: [
      { ar: "إِبراز مُبادَرات مُختارة.", en: "Featured initiatives." },
      { ar: "إِحصاءات تَضامُن عامّة.", en: "Public solidarity stats." },
      { ar: "إِدارة المُبادَرات بِسُهولة.", en: "Easy initiative admin." },
    ],
    routes: [
      { path: "/bridge-of-solidarity", labelAr: "جِسر التَّضامُن", labelEn: "Solidarity Bridge" },
    ],
    status: "live",
  },
  {
    id: "memorial",
    iconName: "ScrollText",
    titleAr: "ذِكرى الشُّهَداء وَالحامِلين وَالتِّلاوة",
    titleEn: "Memorial, carriers & recital",
    descriptionAr:
      "صَفَحات تَكريم وَذِكرى لِلشُّهَداء، وَلِأَطفال وَأُسَر فَقَدوا أَفرادًا، وَتِلاوة قُرآنيّة جَماعيّة.",
    descriptionEn:
      "Pages honoring martyrs, families and children who lost loved ones, with a collective Qur'an recital.",
    audiences: ["general_public", "local_ngos", "donors_diaspora"],
    features: [
      { ar: "إِحصاءات شُهَداء مَع تَعَهُّدات الذِّكر.", en: "Martyrs stats with remembrance pledges." },
      { ar: "صَفحة الحامِلين لِلذِّكرى.", en: "Carriers-of-remembrance page." },
      { ar: "تِلاوة قُرآنيّة جَماعيّة.", en: "Collective Qur'an recital." },
    ],
    routes: [
      { path: "/martyrs", labelAr: "الشُّهَداء", labelEn: "Martyrs" },
      { path: "/carriers", labelAr: "الحامِلون", labelEn: "Carriers" },
      { path: "/recital", labelAr: "التِّلاوة", labelEn: "Recital" },
    ],
    status: "live",
  },
  {
    id: "gaza-atlas",
    iconName: "MapPin",
    titleAr: "أَطلَس غَزّة وَالواقِع المَيدانيّ",
    titleEn: "Gaza atlas & ground reality",
    descriptionAr:
      "خَريطة وَمَلامِح المُحافَظات، وَلَوحة الواقِع المَيدانيّ بِأَرقام وَمَصادِر مَوثوقة.",
    descriptionEn:
      "Map and governorate profiles plus a ground-reality dashboard with sourced numbers.",
    audiences: ["international_orgs", "general_public"],
    features: [
      { ar: "بَيانات مُسنَدة لِكُلّ مُحافَظة.", en: "Sourced data per governorate." },
      { ar: "روابِط لِتَقارير الأُمَم وَالمُنَظَّمات.", en: "Links to UN and INGO reports." },
      { ar: "صَفحة قِراءة سَهلة.", en: "Easy-read reality page." },
    ],
    routes: [
      { path: "/gaza", labelAr: "أَطلَس غَزّة", labelEn: "Gaza atlas" },
      { path: "/gaza-reality", labelAr: "الواقِع في غَزّة", labelEn: "Reality in Gaza" },
    ],
    status: "live",
  },
  {
    id: "orgs-atlas",
    iconName: "ShieldCheck",
    titleAr: "أَطلَس المُؤَسَّسات الإِنسانيّة",
    titleEn: "Verified humanitarian orgs atlas",
    descriptionAr:
      "دَليل لِـ ٣٠ مُؤَسَّسة حَقيقيّة عامِلة في غَزّة، مَع رَوابِط رَسميّة وَتَبَرُّع مُباشِر.",
    descriptionEn:
      "Directory of 30 real organizations active in Gaza with official sites and direct-donation links.",
    audiences: ["donors_diaspora", "international_orgs", "general_public"],
    features: [
      { ar: "مَصدَر تَحَقُّق مَنشور لِكُلّ مُؤَسَّسة.", en: "Published verification source per org." },
      { ar: "تَبَرُّع مُباشِر بِلا وَسيط.", en: "Direct, intermediary-free donation links." },
      { ar: "بَحث وَتَصفية حَسَب الفِئة وَالنِّطاق.", en: "Search and filter by category and scope." },
    ],
    routes: [
      { path: "/orgs", labelAr: "أَطلَس المُؤَسَّسات", labelEn: "Orgs atlas" },
    ],
    status: "live",
  },
  {
    id: "incidents",
    iconName: "AlertTriangle",
    titleAr: "بَلاغات الحَوادِث",
    titleEn: "Incident reporting",
    descriptionAr:
      "رَفع بَلاغات عَن حَوادِث لِفِرَق الاِستِجابة، مَع لَوحة إِدارة لِلتَّحقُّق.",
    descriptionEn:
      "File incident reports for response teams, with an admin board for verification.",
    audiences: ["field_responders", "local_ngos"],
    features: [
      { ar: "نَموذَج بَلاغ مَيدانيّ سَريع.", en: "Quick field-report form." },
      { ar: "تَصنيف وَخَطّ زَمَنيّ لِكُلّ بَلاغ.", en: "Categorization and timeline per report." },
      { ar: "إِدارة وَتَدقيق مِن اللَّوحة.", en: "Admin review and audit." },
    ],
    routes: [
      { path: "/incidents", labelAr: "البَلاغات", labelEn: "Incidents" },
    ],
    status: "live",
  },
  {
    id: "wellbeing",
    iconName: "HeartPulse",
    titleAr: "الصِّحّة النَّفسيّة وَالرِّعاية الذّاتيّة",
    titleEn: "Mental health & wellbeing",
    descriptionAr:
      "مَوارِد وَأَدَوات لِدَعم الصِّحّة النَّفسيّة لِلمُسعِفين وَالأُسَر، بِلُغة هادِئة وَمُحتَرَمة.",
    descriptionEn:
      "Resources and tools for mental-health support for responders and families, in calm respectful language.",
    audiences: ["field_responders", "local_ngos", "general_public"],
    features: [
      { ar: "مَكتَبة مَوارِد ثُنائيّة اللُّغة.", en: "Bilingual resource library." },
      { ar: "أَدَوات تَنَفُّس وَتَخفيف.", en: "Breathing and grounding tools." },
      { ar: "إِدارة المُحتَوى مِن لَوحة الشَّريك.", en: "Partner-side content admin." },
    ],
    routes: [
      { path: "/mental-health", labelAr: "الدَّعم النَّفسيّ", labelEn: "Wellbeing" },
    ],
    status: "live",
  },
  {
    id: "vault",
    iconName: "Lock",
    titleAr: "الخَزنة الآمِنة لِلوَثائِق",
    titleEn: "Secure document vault",
    descriptionAr:
      "تَخزين وَمُشارَكة آمِنة لِلوَثائِق الحَسّاسة بَين الفِرَق، مَع تَتَبُّع الوُصول.",
    descriptionEn:
      "Secure storage and sharing of sensitive documents between teams, with access auditing.",
    audiences: ["field_responders", "local_ngos", "international_orgs"],
    features: [
      { ar: "صَلاحيّات وُصول دَقيقة.", en: "Fine-grained access controls." },
      { ar: "تَتَبُّع كُلّ مُشاهَدة وَتَنزيل.", en: "Auditing of every view and download." },
      { ar: "تَنبيهات لِلسُّلوك غَير المُعتاد.", en: "Alerts on unusual behavior." },
    ],
    routes: [
      { path: "/vault", labelAr: "الخَزنة", labelEn: "Vault" },
    ],
    status: "live",
  },
  {
    id: "alerts-inbox",
    iconName: "Bell",
    titleAr: "التَّنبيهات وَصُندوق الوارِد المُوَحَّد",
    titleEn: "Real-time alerts & unified inbox",
    descriptionAr:
      "تَنبيهات لَحظيّة لِلتَّحديثات المُهِمّة، وَصُندوق وارِد مُوَحَّد لِكُلّ نَشاط الحالات.",
    descriptionEn:
      "Real-time alerts for important updates, and a unified inbox covering all case activity.",
    audiences: ["field_responders", "local_ngos", "donors_diaspora"],
    features: [
      { ar: "تَنبيهات قابِلة لِلكَتم لِكُلّ نَوع حَدَث.", en: "Per-event-type mute controls." },
      { ar: "وارِد مُوَحَّد عَبر القَنَوات.", en: "Unified inbox across channels." },
      { ar: "تَفضيلات لُغَويّة وَتَواقيت.", en: "Language and timezone preferences." },
    ],
    routes: [
      { path: "/notifications", labelAr: "التَّنبيهات", labelEn: "Alerts" },
      { path: "/inbox", labelAr: "صُندوق الوارِد", labelEn: "Inbox" },
    ],
    status: "live",
  },
  {
    id: "ai-assistant",
    iconName: "Sparkles",
    titleAr: "المُساعِد الذَّكيّ ثُنائيّ اللُّغة",
    titleEn: "Bilingual AI assistant",
    descriptionAr:
      "مُساعِد ذَكيّ يَفهَم العَرَبيّة وَالإِنجليزيّة، يُعين الفِرَق عَلى التَّحرير وَالفَرز وَالاِسترِجاع داخِل لَوحة الإِدارة.",
    descriptionEn:
      "An AI assistant that understands Arabic and English to help teams draft, triage and retrieve inside the admin dashboard.",
    audiences: ["field_responders", "local_ngos"],
    features: [
      { ar: "إِجابات بِالعَرَبيّة المُشَكَّلة.", en: "Answers in fully vocalized Arabic." },
      { ar: "تَحويل تِلقائيّ لِنَموذَج اِحتِياطيّ عِند الحاجة.", en: "Automatic fallback model on degradation." },
      { ar: "بَثّ مُباشِر لِلاِستِجابة.", en: "Streaming response delivery." },
    ],
    routes: [
      {
        path: "/dashboard/ai-assistant",
        labelAr: "المُساعِد الذَّكيّ (يَتَطَلَّب الدُّخول)",
        labelEn: "AI assistant (sign-in required)",
        authRequired: true,
      },
    ],
    status: "live",
  },
  {
    id: "partner-onboarding",
    iconName: "Building2",
    titleAr: "اِنضِمام الشُّرَكاء وَالتَّفعيل",
    titleEn: "Partner onboarding",
    descriptionAr:
      "صَفحة لِلجَمعيّات وَالمُؤَسَّسات لِطَلَب الاِنضِمام كَشَريك مُعتَمَد، مَع وَثائِق وَمَلَفّ تَعريفيّ.",
    descriptionEn:
      "Onboarding for NGOs and organizations to apply as a verified partner, with documents and a profile.",
    audiences: ["local_ngos", "international_orgs"],
    features: [
      { ar: "نَموذَج طَلَب اِعتِماد رَسميّ.", en: "Formal accreditation request form." },
      { ar: "رَفع وَثائِق التَّحَقُّق.", en: "Verification document upload." },
      { ar: "تَواصُل وَاحِد بِواحِد بَعدَ القَبول.", en: "1:1 follow-up post-approval." },
    ],
    routes: [
      { path: "/partner", labelAr: "اِنضَم كَشَريك", labelEn: "Become a partner" },
    ],
    status: "live",
  },
  {
    id: "governance",
    iconName: "ShieldCheck",
    titleAr: "الحَوكَمة وَالشَّفافيّة وَالأَمان",
    titleEn: "Governance, trust & security",
    descriptionAr:
      "صَفَحات الثِّقة وَالخُصوصيّة وَالأَمان وَالبروتوكول وَخَريطة النِّظام، لِأَيّ جِهة تَطلُب التَّحَقُّق.",
    descriptionEn:
      "Trust, privacy, security, protocol and system-map pages for any party that requires due diligence.",
    audiences: ["international_orgs", "local_ngos", "general_public"],
    features: [
      { ar: "وَثائِق سياسات مَنشورة.", en: "Published policy documents." },
      { ar: "خَريطة نِظام مُعمارِيّ.", en: "Architectural system map." },
      { ar: "بروتوكول تَعامُل مَع البَيانات الحَسّاسة.", en: "Sensitive-data handling protocol." },
    ],
    routes: [
      { path: "/trust", labelAr: "الثِّقة", labelEn: "Trust" },
      { path: "/privacy", labelAr: "الخُصوصيّة", labelEn: "Privacy" },
      { path: "/security", labelAr: "الأَمان", labelEn: "Security" },
      { path: "/protocol", labelAr: "البروتوكول", labelEn: "Protocol" },
      { path: "/system", labelAr: "خَريطة النِّظام", labelEn: "System map" },
    ],
    status: "live",
  },
];

export function offeringsFor(audience: Audience | "all"): ReadonlyArray<PartnerOffering> {
  if (audience === "all") return PARTNER_OFFERINGS;
  return PARTNER_OFFERINGS.filter((o) => o.audiences.includes(audience));
}

export function offeringCountByAudience(): Record<Audience | "all", number> {
  const counts: Record<string, number> = { all: PARTNER_OFFERINGS.length };
  for (const a of AUDIENCES) {
    counts[a.value] = PARTNER_OFFERINGS.filter((o) => o.audiences.includes(a.value)).length;
  }
  return counts as Record<Audience | "all", number>;
}
