import SlideShell from "@/components/SlideShell";

const allocation = [
  { pct: 40, en: "Engineering — 3 senior engineers, 18 months", ar: "هندسة — ٣ مهندسين أوائل، ١٨ شهراً" },
  { pct: 25, en: "Field operations — Gaza + 2 expansion regions", ar: "عملياتٌ ميدانيّة — غزّة + منطقتانِ للتوسُّع" },
  { pct: 20, en: "Compliance — SOC 2, ISO 27001, IATI certification", ar: "الامتثال — SOC 2 وISO 27001 وIATI" },
  { pct: 10, en: "Partnerships — UN, ICRC, MSF integrations", ar: "شراكات — تكاملٌ مع الأممِ المتّحدةِ والصليبِ الأحمرِ وأطبّاءَ بلا حدود" },
  { pct: 5, en: "Reserve", ar: "احتياطيّ" },
];

const milestones = [
  { m: "M3", en: "50 verified orgs", ar: "٥٠ منظَّمةً موثَّقة" },
  { m: "M6", en: "1,000 cases anchored on-chain", ar: "١٠٠٠ حالة مُرسَّخة على السلسلة" },
  { m: "M12", en: "First UN agency integration live", ar: "أوّلُ تكاملٍ حيٍّ مع وكالةٍ أمميّة" },
];

export default function L14_Ask() {
  return (
    <SlideShell n="13 · The Ask" nAr="الطلب" dark>
      <div className="flex flex-col h-full justify-between">
        <div>
          <p style={{ fontFamily: "var(--font-body-family)" }} className="text-[1vw] tracking-[0.3em] uppercase text-accent/70 mb-[2vh]">
            Seed round
          </p>
          <div style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[5vw] leading-none text-bg tracking-tight">
            $3M
          </div>
          <p className="text-[1.2vw] text-bg/65 mt-[1.5vh] max-w-[30vw]">
            18-month runway. SAFE, post-money cap negotiable with lead.
          </p>
        </div>

        <div>
          <p style={{ fontFamily: "var(--font-body-family)" }} className="text-[0.85vw] tracking-[0.25em] uppercase text-accent/70 mb-[2vh]">
            Use of funds
          </p>
          <div className="space-y-[1.2vh]">
            {allocation.map(({ pct, en }) => (
              <div key={en}>
                <div className="flex items-baseline justify-between mb-[0.5vh]">
                  <span className="text-[0.95vw] text-bg/85">{en}</span>
                  <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.95vw] text-accent font-bold">
                    {pct}%
                  </span>
                </div>
                <div className="h-[0.5vh] bg-bg/10 rounded-full overflow-hidden">
                  <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-col h-full justify-between text-right">
        <div>
          <p className="text-[1vw] tracking-[0.2em] text-accent/70 mb-[2vh]">جولةُ التأسيس</p>
          <div style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[5vw] leading-none text-bg tracking-tight">
            ٣ ملايين دولار
          </div>
          <p className="ar-h text-[1.2vw] text-bg/65 mt-[1.5vh] max-w-[30vw] ml-auto">
            مدّةُ تشغيلٍ ١٨ شهراً، عبرَ SAFE، مع سقفٍ قابلٍ للتفاوض مع المستثمر القائد.
          </p>
        </div>

        <div>
          <p className="text-[0.85vw] tracking-[0.25em] text-accent/70 mb-[2vh]">المعالم</p>
          <div className="space-y-[1.4vh]">
            {milestones.map(({ m, ar }) => (
              <div key={m} className="flex items-baseline gap-[1.5vw] border-t border-accent/20 pt-[1vh] flex-row-reverse">
                <span style={{ fontFamily: "var(--font-mono)" }} className="text-[1vw] text-accent font-bold tracking-widest">
                  {m}
                </span>
                <span className="ar-h text-[1.1vw] text-bg/85 font-medium flex-1">{ar}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SlideShell>
  );
}
