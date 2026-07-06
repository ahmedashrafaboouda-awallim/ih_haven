import SlideShell from "@/components/SlideShell";

const reasons = [
  {
    en: "Gaza exposed the gap",
    enDesc: "The humanitarian trust gap is no longer abstract — it's televised.",
    ar: "غزّةُ كشفتِ الفجوة",
    arDesc: "فجوةُ الثقةِ الإنسانيّةِ لم تَعُدْ مجرَّدةً — بل مَنقولةً على الشاشات.",
  },
  {
    en: "Donor fatigue is at a peak",
    enDesc: "Givers want proof, not promises. Aggregate giving keeps falling.",
    ar: "إنهاكُ المانحين بلغَ ذروته",
    arDesc: "المانحون يطلبون البرهان، لا الوعود. التبرّعاتُ في تراجُعٍ مستمرّ.",
  },
  {
    en: "Crypto verification is consumer-grade",
    enDesc: "WebCrypto ships in every browser. No SDK, no plugin, no friction.",
    ar: "التحقُّقُ التشفيريّ صار في متناوُل الجميع",
    arDesc: "WebCrypto متوفِّرٌ في كلِّ متصفِّح. بلا تثبيت، بلا احتكاك.",
  },
  {
    en: "The primitives are battle-tested",
    enDesc: "Ed25519, Merkle trees, SHA-256 — boring, fast, audited for a decade.",
    ar: "المُكوِّناتُ مُختبَرةٌ ميدانيّاً",
    arDesc: "Ed25519 وMerkle وSHA-256: بسيطة، سريعة، مُدَقَّقَة منذ عقد.",
  },
];

export default function L13_WhyNow() {
  return (
    <SlideShell n="12 · Why now" nAr="لماذا الآن">
      <div className="flex flex-col h-full">
        <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[2.8vw] leading-[1.05] text-primary tracking-tight">
          The infrastructure was waiting.<br />
          <em className="text-accent not-italic">We built it.</em>
        </h2>
        <div className="mt-[3vh] grid grid-cols-2 gap-[1.5vw] flex-1">
          {reasons.map(({ en, enDesc }, i) => (
            <div key={en} className="border-t-[0.2vh] border-accent/40 pt-[1.5vh] flex flex-col">
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.7vw] text-muted tracking-[0.2em]">
                0{i + 1}
              </span>
              <h3 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[1.3vw] text-primary leading-tight mt-[0.6vh]">
                {en}
              </h3>
              <p className="text-[0.95vw] text-text/65 leading-snug mt-[0.8vh]">{enDesc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col h-full text-right">
        <h2 className="ar-h font-black text-[2.8vw] leading-[1.3] text-primary">
          البنيةُ كانت تنتظر.<br />
          <span className="text-accent">نحن بنيناها.</span>
        </h2>
        <div className="mt-[3vh] grid grid-cols-2 gap-[1.5vw] flex-1">
          {reasons.map(({ ar, arDesc }, i) => (
            <div key={ar} className="border-t-[0.2vh] border-accent/40 pt-[1.5vh] flex flex-col text-right">
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.7vw] text-muted tracking-[0.2em]">
                0{i + 1}
              </span>
              <h3 className="ar-h font-black text-[1.3vw] text-primary leading-tight mt-[0.6vh]">
                {ar}
              </h3>
              <p className="ar-h text-[1vw] text-text/65 leading-relaxed mt-[0.8vh]">{arDesc}</p>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}
