import SlideShell from "@/components/SlideShell";

const cols = [
  {
    label: "Now",
    labelAr: "الآن",
    note: "Done",
    noteAr: "مُنجَز",
    items: [
      { en: "Public Ledger live", ar: "الدفترُ العامّ حيّ" },
      { en: "Browser-side verify", ar: "التحقُّقُ في المتصفِّح" },
      { en: "Daily Merkle anchor", ar: "ترسيخٌ يوميٌّ بـ Merkle" },
    ],
    accent: true,
  },
  {
    label: "30 days",
    labelAr: "٣٠ يوماً",
    note: "Next",
    noteAr: "التالي",
    items: [
      { en: "Org signup + verification", ar: "تسجيلُ المنظَّمات والتحقُّق" },
      { en: "Federations across regions", ar: "اتّحاداتٌ بين المناطق" },
      { en: "Crisis Mode (rapid burst)", ar: "وضعُ الأزمة (دفقٌ سريع)" },
    ],
  },
  {
    label: "90 days",
    labelAr: "٩٠ يوماً",
    note: "Then",
    noteAr: "ثمّ",
    items: [
      { en: "On-chain anchoring (Polygon)", ar: "ترسيخٌ على السلسلة (Polygon)" },
      { en: "Live Trust Score", ar: "درجةُ الثقةِ الحيّة" },
      { en: "Mobile PWA + offline", ar: "تطبيقُ PWA يعملُ دون اتّصال" },
    ],
  },
];

export default function L10_Roadmap() {
  return (
    <div className="relative w-screen h-screen overflow-hidden bg-bg flex flex-col">
      <div className="h-[0.35vh] w-full bg-primary" />
      <div className="flex items-center justify-between px-[5.5vw] h-[9vh] border-b border-line">
        <span style={{ fontFamily: "var(--font-body-family)" }} className="text-[0.9vw] tracking-[0.3em] uppercase text-muted font-medium">
          09 · Roadmap
        </span>
        <span className="ar-h text-[1.05vw] text-muted font-bold" dir="rtl">
          خارطةُ الطريق
        </span>
      </div>

      <div className="px-[5.5vw] pt-[4vh] pb-[2vh]">
        <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[2.6vw] leading-[1.05] text-primary tracking-tight max-w-[60vw]">
          We shipped the hardest layer first. <em className="text-accent not-italic">Everything else compounds on top.</em>
        </h2>
      </div>

      <div className="flex-1 grid grid-cols-3 gap-[1px] bg-line">
        {cols.map((col) => (
          <div key={col.label} className={`p-[3vw] flex flex-col ${col.accent ? "bg-primary-dark text-bg" : "bg-bg"}`}>
            <div className="flex items-baseline justify-between mb-[3vh]">
              <span style={{ fontFamily: "var(--font-display-family)" }} className={`font-black text-[1.8vw] tracking-tight ${col.accent ? "text-accent" : "text-primary"}`}>
                {col.label}
              </span>
              <span style={{ fontFamily: "var(--font-mono)" }} className={`text-[0.75vw] tracking-[0.2em] uppercase ${col.accent ? "text-bg/50" : "text-muted"}`}>
                {col.note}
              </span>
            </div>
            <ul className="space-y-[1.6vh] flex-1">
              {col.items.map(({ en }) => (
                <li key={en} className="flex gap-[1vw] items-start">
                  <span className={`text-[1vw] mt-[0.3vh] ${col.accent ? "text-accent" : "text-primary"}`}>●</span>
                  <span style={{ fontFamily: "var(--font-body-family)" }} className={`text-[1.05vw] leading-snug ${col.accent ? "text-bg/95" : "text-text/85"}`}>
                    {en}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-[3vh] pt-[2vh] border-t border-current/20">
              <div className={`ar-h text-[1.1vw] font-bold mb-[1vh] ${col.accent ? "text-accent" : "text-primary"}`} dir="rtl">
                {col.labelAr} · <span className={col.accent ? "text-bg/60" : "text-muted"}>{col.noteAr}</span>
              </div>
              <ul className="space-y-[0.8vh]" dir="rtl">
                {col.items.map(({ ar }) => (
                  <li key={ar} className={`ar-h text-[0.95vw] leading-relaxed ${col.accent ? "text-bg/85" : "text-text/75"}`}>
                    · {ar}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
