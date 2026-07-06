import { useEffect, useState, useCallback } from "react";
import { useLocation } from "wouter";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { useLanguage } from "@/lib/i18n";
import {
  HeartHandshake, Search, Mic, FileText, Stethoscope, HeartPulse, Home as HomeIcon,
  Truck, Users, Heart, HandHeart, Bell, ShieldCheck, Hammer, Building2, Network,
  MapPin, Activity, BookOpen, ScrollText, Inbox, Lock, Map as MapIcon, HelpCircle, Sparkles, Compass,
  HandCoins,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Global ⌘K / Ctrl-K command palette. The platform is ~155 routes; this is the
// single keystroke that makes it feel like ONE navigable institution instead of
// a burger-menu maze. Built on the (previously-unused) cmdk primitive. Bilingual
// (each item is searchable in BOTH Arabic and English via its `value`), keyboard-
// first, RTL-safe, screen-reader-friendly (cmdk handles roles/aria + focus trap).
//
// Decoupled by design: owns its own open state + the global key binding, and also
// opens on a `rc:open-search` window event so any trigger (e.g. the Navbar search
// affordance) can open it without lifting state.
// ---------------------------------------------------------------------------

type Cmd = { href: string; en: string; ar: string; kw?: string; Icon: typeof Search };

const GROUPS: { en: string; ar: string; items: Cmd[] }[] = [
  {
    en: "Get help", ar: "أحتاج مساعدة",
    items: [
      { href: "/request-aid", en: "Request aid", ar: "اطلب المساعدة", kw: "help need food medicine ايد طلب", Icon: HeartHandshake },
      { href: "/request-aid/voice", en: "Request aid by voice", ar: "اطلب المساعدة بالصوت", kw: "voice speak صوت", Icon: Mic },
      { href: "/track", en: "Track my case", ar: "تتبّع حالتي", kw: "status tracking code تتبع", Icon: Search },
      { href: "/my-file", en: "My file & access log", ar: "ملفّي وسجلّ الوصول", kw: "identity privacy consent ملف", Icon: FileText },
      { href: "/services", en: "Services directory", ar: "دليل الخدمات", kw: "clinic خدمات", Icon: Stethoscope },
      { href: "/dawaee", en: "Dawa'ee — medicine assistant", ar: "دوائي — مساعد الدواء", kw: "medicine pharmacy دواء", Icon: HeartPulse },
      { href: "/mental-health", en: "Wellbeing & mental health", ar: "الدعم النفسي", kw: "support نفسي", Icon: HeartPulse },
      { href: "/shelters", en: "Shelter", ar: "المأوى", kw: "housing مأوى", Icon: HomeIcon },
      { href: "/distributions", en: "Aid convoys", ar: "قوافل الإغاثة", kw: "distribution convoy قافلة", Icon: Truck },
      { href: "/dawri", en: "Dawri — clinic queues", ar: "دوري — طوابير العيادات", kw: "queue طابور", Icon: Users },
    ],
  },
  {
    en: "Give & support", ar: "ادعم وتبرّع",
    items: [
      { href: "/support", en: "Donate & support", ar: "تبرّع وادعم", kw: "give donation تبرع", Icon: Heart },
      { href: "/your-impact", en: "Your impact (track a gift)", ar: "أثر تبرّعك", kw: "gift receipt impact أثر", Icon: HandHeart },
      { href: "/transparency", en: "Where your money goes (transparency)", ar: "إلى أين يذهب تبرّعك (الشفافية المالية)", kw: "transparency finances spending overhead allocated شفافية مالية أين", Icon: HandCoins },
      { href: "/sponsor-a-family", en: "Sponsor a family", ar: "كفالة عائلة", kw: "sponsor كفالة", Icon: HandHeart },
      { href: "/appeals", en: "Appeals", ar: "المناشدات", kw: "campaign نداء", Icon: Bell },
      { href: "/signup/donor", en: "Donor subscription", ar: "اشتراك مانح", kw: "monthly recurring اشتراك", Icon: HandHeart },
    ],
  },
  {
    en: "My identity", ar: "هويتي",
    items: [
      { href: "/me", en: "My things (cases, gifts, identity)", ar: "أشيائي (حالاتي وتبرّعاتي وهويّتي)", kw: "hub my space tracked أشيائي مساحتي", Icon: Sparkles },
      { href: "/howeity", en: "Howeity — sovereign identity", ar: "هويتي السيادية", kw: "did key recover هوية", Icon: ShieldCheck },
      { href: "/inbox", en: "Inbox & updates", ar: "الوارد والتحديثات", kw: "messages notifications إشعارات", Icon: Inbox },
      { href: "/vault", en: "Document vault", ar: "خزنة الوثائق", kw: "documents خزنة", Icon: Lock },
    ],
  },
  {
    en: "Build & govern", ar: "ابنِ وشارك",
    items: [
      { href: "/rebuild", en: "Rebuild OS", ar: "نظام الإعمار", kw: "permit reconstruction إعمار", Icon: Hammer },
      { href: "/orgs", en: "Organizations", ar: "المؤسسات", kw: "ngo partner مؤسسات", Icon: ShieldCheck },
      { href: "/for-partners", en: "For partners", ar: "للشركاء", kw: "partner شركاء", Icon: HeartHandshake },
      { href: "/signup/org", en: "Register an organization", ar: "سجّل منظمتك", kw: "signup register تسجيل", Icon: Building2 },
      { href: "/federations", en: "Federations", ar: "الاتحادات", kw: "اتحاد", Icon: Network },
      { href: "/network", en: "Live network", ar: "الشبكة الحيّة", kw: "شبكة", Icon: Network },
    ],
  },
  {
    en: "Understand Gaza", ar: "افهم غزة",
    items: [
      { href: "/gaza-reality", en: "Reality in Gaza", ar: "الواقع في غزة", kw: "stats واقع", Icon: MapPin },
      { href: "/sitrep", en: "Situation report", ar: "تقرير الوضع", kw: "sitrep وضع", Icon: Activity },
      { href: "/daily-brief", en: "Daily brief", ar: "اليوميات", kw: "news يوميات", Icon: BookOpen },
      { href: "/martyrs", en: "Martyrs memorial", ar: "نصب الشهداء", kw: "memorial names شهداء", Icon: ScrollText },
      { href: "/letters-to-gaza", en: "Letters to Gaza", ar: "رسائل إلى غزة", kw: "رسائل", Icon: BookOpen },
      { href: "/voices-from-gaza", en: "Voices from Gaza", ar: "أصوات من غزة", kw: "أصوات", Icon: Mic },
      { href: "/ledger", en: "Public ledger", ar: "السجلّ العام", kw: "verify proof سجل", Icon: ShieldCheck },
      { href: "/trust-room", en: "Trust room", ar: "غرفة الثقة", kw: "audit ثقة", Icon: ShieldCheck },
    ],
  },
  {
    en: "Platform", ar: "المنصة",
    items: [
      { href: "/", en: "Home", ar: "الرئيسية", kw: "start home رئيسية", Icon: HomeIcon },
      { href: "/start", en: "Start here (how it works)", ar: "من أين أبدأ (كيف تعمل)", kw: "guide journey get started دليل ابدأ", Icon: Compass },
      { href: "/help", en: "Help & FAQ", ar: "المساعدة والأسئلة", kw: "support faq مساعدة", Icon: HelpCircle },
      { href: "/system-map", en: "System map (all sections)", ar: "خريطة المنصة", kw: "directory sitemap خريطة", Icon: MapIcon },
      { href: "/trust-hub", en: "Our promises (Trust)", ar: "وعودنا", kw: "promises trust وعود", Icon: ShieldCheck },
      { href: "/trust", en: "Trust room — transparency dashboard", ar: "غرفة الثقة — لوحة الشفافية", kw: "transparency audit شفافية تدقيق", Icon: ShieldCheck },
    ],
  },
];

export default function GlobalSearch() {
  const { isRtl } = useLanguage();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpenEvent = () => setOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("rc:open-search", onOpenEvent);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("rc:open-search", onOpenEvent);
    };
  }, []);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      setLocation(href);
    },
    [setLocation],
  );

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={isRtl ? "بحث بنّاؤو فلسطين" : "Search BuildersPalestine"}
      description={isRtl ? "ابحث في المنصّة ونفّذ إجراءً" : "Search the platform and run a command"}
    >
      <CommandInput
        placeholder={isRtl ? "ابحث في بنّاؤو فلسطين… (صفحات، خدمات، إجراءات)" : "Search BuildersPalestine… (pages, services, actions)"}
        dir={isRtl ? "rtl" : "ltr"}
      />
      <CommandList>
        <CommandEmpty>{isRtl ? "لا نتائج." : "No results."}</CommandEmpty>
        {GROUPS.map((g) => (
          <CommandGroup key={g.en} heading={isRtl ? g.ar : g.en}>
            {g.items.map((it) => (
              <CommandItem
                key={it.href}
                value={`${it.en} ${it.ar} ${it.kw ?? ""} ${it.href}`}
                onSelect={() => go(it.href)}
                className="gap-2.5"
              >
                <it.Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
                <span className="truncate">{isRtl ? it.ar : it.en}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
