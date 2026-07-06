import { useState } from "react";
import { Link } from "wouter";
import {
  ArrowLeft, ArrowRight, Mail, Phone, MessageCircle, Send,
  MapPin, HeartHandshake, Handshake, Camera, Briefcase, CheckCircle2,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { SectionHeader } from "@/components/ui/section-header";
import { Reveal } from "@/components/ui/reveal";

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const HERO_IMG = `${BASE}about/hero.webp`;

const OFFICES = [
  { key: "gaza", ar: "غزة — المكتب الميداني", en: "Gaza — field office", phone: "+972 592 709090" },
  { key: "qatar", ar: "قطر — الدوحة", en: "Qatar — Doha", phone: "+974 50 395 4951" },
  { key: "egypt", ar: "مصر — القاهرة", en: "Egypt — Cairo", phone: "+20 10 04592520" },
  { key: "turkey", ar: "تركيا — إسطنبول", en: "Türkiye — Istanbul", phone: null },
  { key: "jordan", ar: "الأردن — عمّان", en: "Jordan — Amman", phone: null },
];

/** Free-message form → opens the user's mail client (mailto). No backend, no fake "sent". */
function ContactMailtoForm() {
  const { isRtl } = useLanguage();
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [opened, setOpened] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const s = encodeURIComponent(subject || (isRtl ? "رسالة من موقع بنّاؤو فلسطين" : "Message from BuildersPalestine"));
    const b = encodeURIComponent(
      `${isRtl ? "الاسم" : "Name"}: ${name}\n\n${isRtl ? "الرسالة" : "Message"}:\n${message}\n\n---\n${isRtl ? "أُرسلت عبر" : "Sent via"} builderspalestine.com`,
    );
    window.location.href = `mailto:hello@builderspalestine.com?subject=${s}&body=${b}`;
    setOpened(true);
    setTimeout(() => setOpened(false), 8000);
  }

  const inputCls =
    "w-full rounded-xl border border-border bg-background/60 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition";

  if (opened) {
    return (
      <div className="flex max-w-xl items-center gap-3 rounded-xl border border-primary/30 bg-primary/10 px-5 py-4 text-sm text-primary" role="status">
        <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
        <span>{isRtl ? "تم فتح برنامج بريدك — أكمِل الإرسال من هناك. شكراً لتواصلك!" : "Your email client opened — complete the send there. Thanks for reaching out!"}</span>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid max-w-xl gap-4" dir={isRtl ? "rtl" : "ltr"}>
      <input type="text" aria-label={isRtl ? "اسمك" : "Your name"} placeholder={isRtl ? "اسمك" : "Your name"} value={name} onChange={(e) => setName(e.target.value)} required className={inputCls} />
      <input type="text" aria-label={isRtl ? "الموضوع" : "Subject"} placeholder={isRtl ? "الموضوع" : "Subject"} value={subject} onChange={(e) => setSubject(e.target.value)} required className={inputCls} />
      <textarea aria-label={isRtl ? "رسالتك" : "Your message"} placeholder={isRtl ? "رسالتك..." : "Your message..."} value={message} onChange={(e) => setMessage(e.target.value)} required rows={5} className={`${inputCls} resize-none`} />
      <button type="submit" className="inline-flex w-fit items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
        <Send className="h-4 w-4" aria-hidden />
        {isRtl ? "إرسال عبر البريد" : "Send via email"}
      </button>
      <p className="text-xs text-muted-foreground">
        {isRtl ? "يفتح هذا برنامج بريدك ليُرسل إلى hello@builderspalestine.com — لا نُخزّن رسالتك." : "This opens your email client to send to hello@builderspalestine.com — we don't store your message."}
      </p>
    </form>
  );
}

export default function Contact() {
  const { isRtl, dir } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  // Warm per-path accent for the topic-card top bar.
  const PATH_ACCENT = ["#22c55e", "#14b8a6", "#f59e0b", "#8b5cf6"];

  const topics = [
    { icon: HeartHandshake, href: "/request-aid", testId: "contact-relief",
      titleAr: "طلب إغاثة", titleEn: "Request relief", descAr: "تحتاج مساعدة الآن؟ ابدأ هنا — يراجعها إنسان.", descEn: "Need help now? Start here — reviewed by a human." },
    { icon: Handshake, href: "/for-partners", testId: "contact-partnership",
      titleAr: "شراكة وتكامل", titleEn: "Partnership & integration", descAr: "منظمة أو وكالة أو حكومة؟ ادخل عبر واجهتنا.", descEn: "An organization, agency or government? Integrate via our API." },
    { icon: Camera, href: "mailto:press@builderspalestine.com", external: true, testId: "contact-media",
      titleAr: "إعلام وصحافة", titleEn: "Media & press", descAr: "للصحفيين: الحقيبة الإعلامية والتصريحات.", descEn: "For journalists: the media kit and statements." },
    { icon: Briefcase, href: "/careers", testId: "contact-careers",
      titleAr: "وظائف وتطوّع", titleEn: "Careers & volunteering", descAr: "انضمّ للفريق الميداني أو التقني أو الإداري.", descEn: "Join the field, technical or administrative team." },
  ];

  const channels = [
    { icon: Mail, label: isRtl ? "البريد" : "Email", value: "hello@builderspalestine.com", href: "mailto:hello@builderspalestine.com" },
    { icon: MessageCircle, label: "WhatsApp", value: "+974 50 395 4951", href: "https://wa.me/97450395 4951".replace(" ", "") },
    { icon: Send, label: "Telegram", value: "@BuildersPalestine", href: "https://t.me/BuildersPalestine" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section
          className="hero-grain relative isolate flex overflow-hidden border-b border-white/10 bg-[hsl(196_46%_8%)] min-h-[400px] sm:min-h-[460px]"
          data-testid="contact-hero"
        >
          <div aria-hidden className="absolute inset-0 -z-20 bg-cover bg-center hero-kenburns" style={{ backgroundImage: `url(${HERO_IMG})`, filter: "brightness(0.9)" }} />
          <div aria-hidden className="absolute inset-0 -z-10" style={{ background: "linear-gradient(to top, hsl(196 46% 5% / 0.92) 0%, hsl(196 46% 6% / 0.78) 34%, hsl(196 46% 7% / 0.34) 62%, transparent 100%)" }} />
          <div aria-hidden className="absolute inset-0 -z-10" style={{ background: dir === "rtl" ? "linear-gradient(to left, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" : "linear-gradient(to right, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" }} />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 flex flex-col justify-end pb-12 sm:pb-14 pt-28">
            <div className="max-w-[44rem] me-auto flex flex-col items-start text-start">
              <span className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[hsl(40_30%_92%)]/85 ${isRtl ? "tracking-normal" : "tracking-[0.26em]"}`}>
                <Mail className="h-3.5 w-3.5 text-[hsl(40_30%_92%)]/85" aria-hidden />
                {isRtl ? "تواصل معنا" : "Contact us"}
              </span>
              <h1 className="mt-6 hero-clip-reveal text-display-1 text-[hsl(40_30%_96%)] text-balance drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
                {isRtl ? "بابٌ مفتوح — في كل توقيت." : "An open door — at every hour."}
              </h1>
              <p className="mt-5 max-w-[40rem] text-[15px] sm:text-base text-[hsl(40_25%_94%)]/78 leading-relaxed text-pretty">
                {isRtl ? "اختر سبب تواصلك لنوجّهك مباشرة لأسرع طريق." : "Choose your reason for reaching out and we'll route you straight to the fastest path."}
              </p>
            </div>
          </div>
        </section>

        {/* ── Topic routing ────────────────────────────────────────────── */}
        <section className="py-12 sm:py-16 border-b border-border/40" data-testid="contact-topics">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader eyebrow={isRtl ? "لكل سببٍ طريق" : "A path for every reason"} title={isRtl ? "كيف نقدر نساعدك؟" : "How can we help?"} />
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {topics.map((t, ti) => {
                const Icon = t.icon;
                const barStyle = { borderTopWidth: "4px", borderTopColor: PATH_ACCENT[ti % PATH_ACCENT.length] };
                const inner = (
                  <>
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <h3 className="mt-4 font-display text-lg font-semibold text-foreground">{isRtl ? t.titleAr : t.titleEn}</h3>
                    <p className="mt-1.5 text-[13.5px] text-muted-foreground leading-relaxed">{isRtl ? t.descAr : t.descEn}</p>
                    <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">{isRtl ? "تابِع" : "Continue"}<Arrow className="h-3.5 w-3.5" aria-hidden /></span>
                  </>
                );
                const cls = "group flex flex-col items-start rounded-2xl border border-border/60 bg-card p-6 text-start shadow-[0_1px_2px_rgba(16,40,34,0.05),0_10px_24px_-12px_rgba(16,40,34,0.14)] transition-transform duration-300 hover:-translate-y-0.5";
                return t.external ? (
                  <a key={t.testId} href={t.href} data-testid={t.testId} style={barStyle} className={cls}>{inner}</a>
                ) : (
                  <Link key={t.testId} href={t.href} data-testid={t.testId} style={barStyle} className={cls}>{inner}</Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── Free-message form (mailto) ───────────────────────────────── */}
        <section className="py-12 sm:py-16 border-b border-border/40 bg-muted/20" data-testid="contact-form">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader
              eyebrow={isRtl ? "أو أرسل رسالة حرة" : "Or send a free message"}
              title={isRtl ? "اكتب لنا مباشرة" : "Write to us directly"}
              noReveal
            />
            <div className="mt-8">
              <ContactMailtoForm />
            </div>
          </div>
        </section>

        {/* ── Offices + channels ───────────────────────────────────────── */}
        <section className="py-12 sm:py-16" data-testid="contact-offices">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 grid lg:grid-cols-2 gap-10">
            <div>
              <SectionHeader eyebrow={isRtl ? "مكاتبنا" : "Our offices"} title={isRtl ? "حاضرون حيث تُتَّخذ القرارات" : "Present where decisions are made"} />
              <div className="mt-6 space-y-3">
                {OFFICES.map((o) => (
                  <div key={o.key} data-testid={`office-${o.key}`} className="flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-card px-4 py-3">
                    <span className="inline-flex items-center gap-2.5 text-[15px] font-medium text-foreground"><MapPin className="h-4 w-4 text-primary" aria-hidden />{isRtl ? o.ar : o.en}</span>
                    {o.phone ? (
                      <a href={`tel:${o.phone.replace(/\s/g, "")}`} dir="ltr" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary"><Phone className="h-3.5 w-3.5" aria-hidden />{o.phone}</a>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">{isRtl ? "قريباً" : "Soon"}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <SectionHeader eyebrow={isRtl ? "قنوات مباشرة" : "Direct channels"} title={isRtl ? "تواصل سريع" : "Reach us fast"} />
              <div className="mt-6 space-y-3">
                {channels.map((c) => {
                  const Icon = c.icon;
                  return (
                    <a key={c.label} href={c.href} data-testid={`channel-${c.label}`} className="flex items-center gap-3 rounded-xl border border-border/60 bg-card px-4 py-3.5 hover:border-primary/30 hover:-translate-y-0.5 transition-all">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden /></span>
                      <span className="flex flex-col"><span className="text-xs uppercase tracking-wide text-muted-foreground">{c.label}</span><span dir="ltr" className="text-[15px] font-medium text-foreground">{c.value}</span></span>
                    </a>
                  );
                })}
              </div>
              <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 text-xs text-muted-foreground">
                {isRtl ? "للطوارئ الحرجة: استخدم «اطلب المساعدة» — أسرع طريق موثّق ويراجعه إنسان." : "For critical emergencies: use “Request aid” — the fastest verified path, reviewed by a human."}
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
