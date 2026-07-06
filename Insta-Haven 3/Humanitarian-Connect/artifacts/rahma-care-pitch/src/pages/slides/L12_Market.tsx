import SlideShell from "@/components/SlideShell";

const layers = [
  {
    label: "TAM",
    en: "Total Addressable",
    ar: "إجماليُّ السوقِ المتاح",
    value: "$200B",
    desc: "Global humanitarian aid annually.",
    descAr: "إجماليُّ المساعداتِ الإنسانيّةِ العالميّة سنويّاً.",
    width: "100%",
  },
  {
    label: "SAM",
    en: "Serviceable Available",
    ar: "السوقُ القابلُ للخدمة",
    value: "$40B",
    desc: "Routed through digital platforms.",
    descAr: "يَمرُّ عبرَ المنصّاتِ الرقميّة.",
    width: "55%",
  },
  {
    label: "SOM",
    en: "Serviceable Obtainable",
    ar: "السوقُ القابلُ للاكتساب",
    value: "$400M",
    desc: "5-year obtainable share.",
    descAr: "الحصّةُ القابلةُ للاكتسابِ خلالَ ٥ سنوات.",
    width: "20%",
  },
];

export default function L12_Market() {
  return (
    <SlideShell n="11 · The Market" nAr="السوق">
      <div className="flex flex-col h-full">
        <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[2.6vw] leading-[1.05] text-primary tracking-tight">
          A category that <em className="text-accent not-italic">demands trust</em><br />
          but has <em className="text-accent not-italic">no infrastructure for it.</em>
        </h2>
        <div className="mt-[4vh] space-y-[2.5vh] flex-1">
          {layers.map(({ label, en, value, desc, width }) => (
            <div key={label}>
              <div className="flex items-baseline justify-between mb-[1vh]">
                <div className="flex items-baseline gap-[1.2vw]">
                  <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.85vw] tracking-[0.25em] text-accent font-bold">
                    {label}
                  </span>
                  <span style={{ fontFamily: "var(--font-body-family)" }} className="text-[1vw] text-text/70">
                    {en}
                  </span>
                </div>
                <span style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[1.6vw] text-primary">
                  {value}
                </span>
              </div>
              <div className="h-[1vh] rounded-full bg-line/60 overflow-hidden">
                <div className="h-full bg-accent" style={{ width }} />
              </div>
              <p className="text-[0.95vw] text-text/60 mt-[0.8vh]">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col h-full text-right">
        <h2 className="ar-h font-black text-[2.6vw] leading-[1.3] text-primary">
          فئةٌ <span className="text-accent">تتطلَّبُ الثقة</span><br />
          ولا تملكُ <span className="text-accent">بنيةً تحتيّةً لها.</span>
        </h2>
        <div className="mt-[4vh] space-y-[2.5vh] flex-1">
          {layers.map(({ label, ar, value, descAr, width }) => (
            <div key={label}>
              <div className="flex items-baseline justify-between mb-[1vh] flex-row-reverse">
                <div className="flex items-baseline gap-[1.2vw] flex-row-reverse">
                  <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.85vw] tracking-[0.25em] text-accent font-bold">
                    {label}
                  </span>
                  <span className="ar-h text-[1.05vw] text-text/70">{ar}</span>
                </div>
                <span style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[1.6vw] text-primary">
                  {value}
                </span>
              </div>
              <div className="h-[1vh] rounded-full bg-line/60 overflow-hidden flex flex-row-reverse">
                <div className="h-full bg-accent" style={{ width }} />
              </div>
              <p className="ar-h text-[1vw] text-text/60 mt-[0.8vh]">{descAr}</p>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}
