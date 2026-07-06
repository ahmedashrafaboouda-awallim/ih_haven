import SlideShell from "@/components/SlideShell";

const phases = [
  { time: "15m", en: "Database schema", ar: "مخطَّطُ قاعدةِ البيانات" },
  { time: "25m", en: "Cryptographic core", ar: "النواةُ التشفيريّة" },
  { time: "30m", en: "API + SSE stream", ar: "الواجهةُ والبثُّ المباشر" },
  { time: "45m", en: "UI + design polish", ar: "الواجهةُ وتلميعُ التصميم" },
  { time: "25m", en: "E2E tests + docs", ar: "الاختباراتُ الشاملةُ والتوثيق" },
];

const total = "2 hours, 20 minutes";

export default function L09_Velocity() {
  return (
    <SlideShell n="08 · Built in hours" nAr="بُنيت في ساعات" teal>
      <div className="flex flex-col h-full justify-between">
        <div>
          <p style={{ fontFamily: "var(--font-body-family)" }} className="text-[1vw] tracking-[0.3em] uppercase text-accent/80 mb-[3vh]">
            Proof of execution
          </p>
          <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[3vw] leading-[1.05] text-bg tracking-tight">
            From zero to <em className="text-accent not-italic">verifiable infrastructure</em><br />
            in one session.
          </h2>
        </div>

        <div className="space-y-[1.6vh]">
          {phases.map(({ time, en }) => (
            <div key={en} className="flex items-baseline justify-between border-b border-accent/25 pb-[1.2vh]">
              <span className="text-[1.2vw] text-bg/85 font-medium">{en}</span>
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[1vw] text-accent tracking-widest">
                {time}
              </span>
            </div>
          ))}
        </div>

        <div className="border-t-[0.2vh] border-accent pt-[2vh] flex items-baseline justify-between">
          <span style={{ fontFamily: "var(--font-display-family)" }} className="text-[1.4vw] font-black text-bg">
            Total
          </span>
          <span style={{ fontFamily: "var(--font-mono)" }} className="text-[1.6vw] text-accent font-bold">
            {total}
          </span>
        </div>
      </div>

      <div className="flex flex-col h-full justify-between text-right">
        <div>
          <p className="text-[1vw] tracking-[0.2em] text-accent/80 mb-[3vh]">برهانُ التنفيذ</p>
          <h2 className="ar-h font-black text-[3vw] leading-[1.3] text-bg">
            من الصفر إلى <span className="text-accent">بنيةٍ قابلةٍ للتحقُّق</span><br />
            في جلسةٍ واحدة.
          </h2>
        </div>

        <div className="space-y-[1.6vh]">
          {phases.map(({ time, ar }) => (
            <div key={ar} className="flex items-baseline justify-between border-b border-accent/25 pb-[1.2vh] flex-row-reverse">
              <span className="ar-h text-[1.25vw] text-bg/85 font-semibold">{ar}</span>
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[1vw] text-accent tracking-widest">
                {time}
              </span>
            </div>
          ))}
        </div>

        <div className="border-t-[0.2vh] border-accent pt-[2vh] flex items-baseline justify-between flex-row-reverse">
          <span className="ar-h text-[1.5vw] font-black text-bg">المجموع</span>
          <span style={{ fontFamily: "var(--font-mono)" }} className="text-[1.6vw] text-accent font-bold">
            ساعتان و٢٠ دقيقة
          </span>
        </div>
      </div>
    </SlideShell>
  );
}
