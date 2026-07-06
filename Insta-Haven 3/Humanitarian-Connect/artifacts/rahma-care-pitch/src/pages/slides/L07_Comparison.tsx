import SlideShell from "@/components/SlideShell";

const rows = [
  { en: "Live public ledger", ar: "دفترٌ عامٌّ حيّ", values: [true, false, false, false] },
  { en: "Per-event crypto signature", ar: "توقيعٌ تشفيريٌّ لكلِّ حدث", values: [true, false, false, false] },
  { en: "Merkle anchored history", ar: "تاريخٌ مُرسَّخٌ بـ Merkle", values: [true, false, false, false] },
  { en: "Browser-side verification", ar: "تحقُّقٌ في المتصفِّح", values: [true, false, false, false] },
  { en: "Open API + spec", ar: "واجهةٌ ومواصفةٌ مفتوحة", values: [true, "partial", false, "partial"] },
];

const cols = ["RahmaCare", "UN OCHA", "GiveDirectly", "Charity Navigator"];
const colsAr = ["رحمة كير", "أوتشا", "GiveDirectly", "Charity Navigator"];

function Cell({ v }: { v: boolean | "partial" }) {
  if (v === true) return <span className="text-accent font-bold text-[1.3vw]">●</span>;
  if (v === "partial") return <span className="text-amber-500 font-semibold text-[1vw]">◐</span>;
  return <span className="text-line text-[1vw]">—</span>;
}

export default function L07_Comparison() {
  return (
    <SlideShell n="06 · Why this is a first" nAr="لماذا هي الأولى">
      <div className="flex flex-col h-full">
        <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[2.6vw] leading-[1.05] text-primary tracking-tight">
          No one else publishes a <em className="text-accent not-italic">verifiable</em> humanitarian ledger.
        </h2>
        <div className="mt-[3vh] flex-1 overflow-hidden">
          <table className="w-full border-collapse" style={{ fontFamily: "var(--font-body-family)" }}>
            <thead>
              <tr className="border-b border-line">
                <th className="text-left py-[1.2vh] text-[0.8vw] tracking-[0.2em] uppercase text-muted font-medium">Capability</th>
                {cols.map((c, i) => (
                  <th key={c} className={`py-[1.2vh] text-[0.85vw] tracking-[0.15em] uppercase font-semibold text-center ${i === 0 ? "text-accent" : "text-text/70"}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ en, values }) => (
                <tr key={en} className="border-b border-line/60">
                  <td className="py-[1.4vh] text-[1vw] text-text/85 font-medium">{en}</td>
                  {values.map((v, i) => (
                    <td key={i} className="py-[1.4vh] text-center">
                      <Cell v={v as boolean | "partial"} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ fontFamily: "var(--font-mono)" }} className="text-[0.7vw] text-muted/70 tracking-wider mt-[1.5vh]">
          ● yes &nbsp;·&nbsp; ◐ partial &nbsp;·&nbsp; — none
        </p>
      </div>

      <div className="flex flex-col h-full text-right">
        <h2 className="ar-h font-black text-[2.6vw] leading-[1.3] text-primary">
          لا أحدَ سوانا ينشرُ <span className="text-accent">دفتراً قابلاً للتحقُّق</span>.
        </h2>
        <div className="mt-[3vh] flex-1 overflow-hidden">
          <table className="w-full border-collapse text-right">
            <thead>
              <tr className="border-b border-line">
                <th className="ar-h text-right py-[1.2vh] text-[0.95vw] text-muted font-bold">القدرة</th>
                {colsAr.map((c, i) => (
                  <th key={c} className={`ar-h py-[1.2vh] text-[0.95vw] font-bold text-center ${i === 0 ? "text-accent" : "text-text/70"}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ ar, values }) => (
                <tr key={ar} className="border-b border-line/60">
                  <td className="ar-h py-[1.4vh] text-[1.05vw] text-text/85 font-semibold">{ar}</td>
                  {values.map((v, i) => (
                    <td key={i} className="py-[1.4vh] text-center">
                      <Cell v={v as boolean | "partial"} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </SlideShell>
  );
}
