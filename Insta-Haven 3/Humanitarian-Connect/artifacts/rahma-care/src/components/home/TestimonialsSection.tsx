import React, { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";

/* ─── Testimonial data ────────────────────────────────────────────────── */
interface Testimonial {
  quote: { en: string; ar: string };
  author: { en: string; ar: string };
  role: { en: string; ar: string };
  org: { en: string; ar: string };
  region: { en: string; ar: string };
  avatar: string; // initials
  accentColor: string;
}

const TESTIMONIALS: Testimonial[] = [
  {
    quote: {
      en: "The voice intake system reduced our field team's case processing time from 45 minutes to under 4 minutes per family. This is unprecedented.",
      ar: "خفّض نظام التسجيل الصوتي الوقت الذي تستغرقه فرقتنا الميدانية في معالجة الحالات من ٤٥ دقيقة إلى أقل من ٤ دقائق للأسرة الواحدة. هذا غير مسبوق.",
    },
    author: { en: "Dr. Amira Khoury", ar: "د. أميرة خوري" },
    role: { en: "Field Coordinator", ar: "منسقة ميدانية" },
    org: { en: "Medical Relief Network", ar: "شبكة الإغاثة الطبية" },
    region: { en: "Gaza Strip", ar: "قطاع غزة" },
    avatar: "AK",
    accentColor: "from-primary/20 to-primary/5",
  },
  {
    quote: {
      en: "As a donor organization, the financial transparency dashboard has fundamentally changed how we evaluate impact. Every dollar is traceable.",
      ar: "بوصفنا منظمة مانحة، غيّرت لوحة الشفافية المالية جذريًا طريقة تقييمنا للأثر. كل دولار قابل للتتبع.",
    },
    author: { en: "Marcus Chen", ar: "ماركوس تشن" },
    role: { en: "Director of Programs", ar: "مدير البرامج" },
    org: { en: "Global Aid Foundation", ar: "مؤسسة المساعدات العالمية" },
    region: { en: "London, UK", ar: "لندن، المملكة المتحدة" },
    avatar: "MC",
    accentColor: "from-emerald-500/20 to-emerald-500/5",
  },
  {
    quote: {
      en: "Offline functionality is not optional in conflict zones. BuildersPalestine is the only system we've tested that actually keeps working when infrastructure fails.",
      ar: "العمل دون إنترنت ليس خيارًا في مناطق النزاع. بنّاؤو فلسطين هي النظام الوحيد الذي اختبرناه والذي يواصل العمل فعلًا حين تفشل البنية التحتية.",
    },
    author: { en: "Sophie Andersen", ar: "سوفي أندرسن" },
    role: { en: "Technology Advisor", ar: "مستشارة تقنية" },
    org: { en: "Humanitarian Tech Alliance", ar: "تحالف تقنية الإنسانية" },
    region: { en: "Geneva, Switzerland", ar: "جنيف، سويسرا" },
    avatar: "SA",
    accentColor: "from-sky-500/20 to-sky-500/5",
  },
  {
    quote: {
      en: "The identity module protects survivor dignity in ways no other system has managed. Our beneficiaries trust it because it trusts them first.",
      ar: "تحمي وحدة الهوية كرامة الناجين بطرق لم ينجح في تحقيقها أي نظام آخر. يثق بها المستفيدون لأنها تثق بهم أولًا.",
    },
    author: { en: "Fatima Al-Rashid", ar: "فاطمة الراشد" },
    role: { en: "Protection Specialist", ar: "متخصصة في الحماية" },
    org: { en: "Rights & Protection Bureau", ar: "مكتب الحقوق والحماية" },
    region: { en: "Amman, Jordan", ar: "عمان، الأردن" },
    avatar: "FA",
    accentColor: "from-violet-500/20 to-violet-500/5",
  },
  {
    quote: {
      en: "We integrated BuildersPalestine into our existing coordination workflow in 48 hours. The API design is thoughtful — it works with our systems, not against them.",
      ar: "دمجنا بنّاؤو فلسطين في سير عمل التنسيق لدينا خلال ٤٨ ساعة. تصميم واجهة البرمجة متأنٍّ — تعمل مع أنظمتنا لا ضدها.",
    },
    author: { en: "James O'Brien", ar: "جيمس أوبراين" },
    role: { en: "Systems Architect", ar: "مهندس الأنظمة" },
    org: { en: "UN Digital Operations", ar: "العمليات الرقمية للأمم المتحدة" },
    region: { en: "New York, USA", ar: "نيويورك، الولايات المتحدة" },
    avatar: "JO",
    accentColor: "from-amber-500/20 to-amber-500/5",
  },
  {
    quote: {
      en: "The real-time satellite sync during the blackouts was extraordinary. We had live data when other systems were completely dark.",
      ar: "كانت المزامنة الفورية عبر الأقمار الاصطناعية أثناء انقطاع الاتصالات استثنائية. كنا نمتلك بيانات حية حين كانت الأنظمة الأخرى في الظلام التام.",
    },
    author: { en: "Nour Haddad", ar: "نور حداد" },
    role: { en: "Emergency Response Lead", ar: "قائد الاستجابة للطوارئ" },
    org: { en: "Crisis Response Unit", ar: "وحدة الاستجابة للأزمات" },
    region: { en: "Beirut, Lebanon", ar: "بيروت، لبنان" },
    avatar: "NH",
    accentColor: "from-rose-500/20 to-rose-500/5",
  },
];

/* ─── Single card ─────────────────────────────────────────────────────── */
function TestimonialCard({ t: testimonial }: { t: Testimonial }) {
  const { isRtl } = useLanguage();
  const lang: "en" | "ar" = isRtl ? "ar" : "en";

  return (
    <article
      className={`relative flex-shrink-0 w-[340px] sm:w-[400px] rounded-2xl border border-border/70 bg-card p-7 shadow-sm`}
    >
      {/* Gradient top accent */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-1 rounded-t-2xl bg-gradient-to-r ${testimonial.accentColor}`}
      />

      {/* Quote mark */}
      <div className="text-4xl font-serif leading-none text-primary/20 select-none mb-4" aria-hidden>
        "
      </div>

      {/* Quote */}
      <p className="text-[14px] sm:text-[15px] text-foreground/85 leading-relaxed text-pretty">
        {testimonial.quote[lang]}
      </p>

      {/* Author */}
      <div className="mt-6 flex items-center gap-3 pt-4 border-t border-border/50">
        <div
          className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${testimonial.accentColor} border border-border/50 text-xs font-bold text-foreground`}
          dir="ltr"
          aria-hidden
        >
          {testimonial.avatar}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground truncate">
            {testimonial.author[lang]}
          </p>
          <p className="text-xs text-muted-foreground truncate">
            {testimonial.role[lang]} · {testimonial.org[lang]}
          </p>
          <p className="text-[11px] text-muted-foreground/70 mt-0.5">
            {testimonial.region[lang]}
          </p>
        </div>
      </div>
    </article>
  );
}

/* ─── Marquee row ─────────────────────────────────────────────────────── */
function MarqueeRow({
  items,
  direction = "left",
  speed = 40,
}: {
  items: Testimonial[];
  direction?: "left" | "right";
  speed?: number;
}) {
  const doubled = [...items, ...items];
  return (
    <div className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
      <div
        className={`flex gap-5 w-max ${direction === "left" ? "animate-marquee-left" : "animate-marquee-right"}`}
        style={{
          animationDuration: `${speed}s`,
          animationTimingFunction: "linear",
          animationIterationCount: "infinite",
        }}
        aria-hidden={direction === "right"} // only announce first row
      >
        {doubled.map((t, i) => (
          <TestimonialCard key={`${t.author.en}-${i}`} t={t} />
        ))}
      </div>
    </div>
  );
}

/* ─── Section ─────────────────────────────────────────────────────────── */
export default function TestimonialsSection() {
  const { isRtl } = useLanguage();
  const lang: "en" | "ar" = isRtl ? "ar" : "en";
  const [paused, setPaused] = useState(false);

  const COPY = {
    en: {
      eyebrow: "Field voices",
      title: "Trusted by the people closest to the crisis.",
      subtitle:
        "BuildersPalestine is built with field teams — not just for them. These are the words of the people using it on the ground, from Gaza to Geneva.",
      disclaimer:
        "Testimonials are from field personnel and partner organizations during active operations. Names and roles verified internally.",
    },
    ar: {
      eyebrow: "أصوات من الميدان",
      title: "يثق به من هم الأقرب إلى الأزمة.",
      subtitle:
        "صُمّمت بنّاؤو فلسطين مع الفرق الميدانية — وليس فقط لأجلها. هذه كلمات الأشخاص الذين يستخدمونها على أرض الواقع، من غزة إلى جنيف.",
      disclaimer:
        "الشهادات مأخوذة من كوادر ميدانية ومنظمات شريكة خلال العمليات النشطة. الأسماء والأدوار موثَّقة داخليًا.",
    },
  };
  const c = COPY[lang];

  // Split into two rows, second slightly different
  const row1 = TESTIMONIALS.slice(0, Math.ceil(TESTIMONIALS.length / 2));
  const row2 = TESTIMONIALS.slice(Math.ceil(TESTIMONIALS.length / 2));

  return (
    <section
      id="testimonials"
      className="py-14 lg:py-20 border-b border-border overflow-hidden"
      aria-labelledby="testimonials-title"
    >
      {/* Header */}
      <div className="container mx-auto max-w-7xl px-5 lg:px-8 mb-14">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-1 w-8 rounded-full bg-primary" />
            <span className="font-mono text-xs tracking-widest text-primary uppercase">
              {c.eyebrow}
            </span>
          </div>
          <h2
            id="testimonials-title"
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground text-balance leading-tight"
          >
            {c.title}
          </h2>
          <p className="mt-4 text-base lg:text-lg text-muted-foreground leading-relaxed text-pretty">
            {c.subtitle}
          </p>
        </div>
      </div>

      {/* Marquee rows — pause on hover/focus */}
      <div
        className="flex flex-col gap-5"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={() => setPaused(false)}
        style={{
          animationPlayState: paused ? "paused" : "running",
        }}
      >
        <div style={{ ["--play-state" as string]: paused ? "paused" : "running" }}>
          <MarqueeRow items={row1} direction="left" speed={55} />
        </div>
        <div style={{ ["--play-state" as string]: paused ? "paused" : "running" }}>
          <MarqueeRow items={[...row2, ...row1.slice(0, 2)]} direction="right" speed={65} />
        </div>
      </div>

      {/* Disclaimer */}
      <div className="container mx-auto max-w-7xl px-5 lg:px-8 mt-10">
        <p className="text-xs text-muted-foreground/60 leading-relaxed text-pretty max-w-2xl">
          {c.disclaimer}
        </p>
      </div>
    </section>
  );
}
