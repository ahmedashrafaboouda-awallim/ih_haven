import SlideShell from "@/components/SlideShell";

const steps = [
  {
    n: "01",
    en: "Sign",
    enDesc: "Every action becomes an event. Signed with Ed25519 the moment it happens.",
    ar: "توقيع",
    arDesc: "كلُّ فعلٍ يصبحُ حدثاً، يُوقَّعُ بـ Ed25519 لحظةَ وقوعه.",
  },
  {
    n: "02",
    en: "Chain",
    enDesc: "Each event hashes the previous. Tamper one byte, the whole tail breaks.",
    ar: "تسلسُل",
    arDesc: "كلُّ حدثٍ يُلخِّصُ ما قبله. إذا عُبِث ببايتٍ واحد، يَنكسرُ الذيلُ كلُّه.",
  },
  {
    n: "03",
    en: "Anchor",
    enDesc: "A daily Merkle root commits the whole day to a single 32-byte fingerprint.",
    ar: "ترسيخ",
    arDesc: "جذرُ Merkle يوميٌّ يُلزِمُ اليومَ كلَّه ببصمةٍ واحدة بطول ٣٢ بايتاً.",
  },
];

export default function L05_HowItWorks() {
  return (
    <SlideShell n="04 · How it works" nAr="كيف يعمل">
      <div className="flex flex-col h-full">
        <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[3vw] leading-[1.05] text-primary tracking-tight">
          Three steps. <em className="text-accent not-italic">No magic.</em>
        </h2>
        <div className="mt-[4vh] space-y-[2.5vh] flex-1">
          {steps.map(({ n, en, enDesc }) => (
            <div key={n} className="flex gap-[2vw] border-l-[0.3vw] border-accent pl-[2vw]">
              <div style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[2.4vw] text-accent leading-none shrink-0">
                {n}
              </div>
              <div>
                <div style={{ fontFamily: "var(--font-body-family)" }} className="font-bold text-[1.6vw] text-primary mb-[0.6vh]">
                  {en}
                </div>
                <p className="text-[1.1vw] text-text/70 leading-snug">{enDesc}</p>
              </div>
            </div>
          ))}
        </div>
        <div style={{ fontFamily: "var(--font-mono)" }} className="text-[0.75vw] text-muted/80 tracking-wider mt-[2vh] border-t border-line pt-[1.5vh]">
          sha256( seq : canonical(event) : prevHash ) → ed25519.sign(privKey)
        </div>
      </div>

      <div className="flex flex-col h-full text-right">
        <h2 className="ar-h font-black text-[3vw] leading-[1.3] text-primary">
          ثلاثُ خطوات. <span className="text-accent">بلا سحر.</span>
        </h2>
        <div className="mt-[4vh] space-y-[2.5vh] flex-1">
          {steps.map(({ n, ar, arDesc }) => (
            <div key={n} className="flex gap-[2vw] border-r-[0.3vw] border-accent pr-[2vw] flex-row-reverse">
              <div className="ar-h font-black text-[2.4vw] text-accent leading-none shrink-0">{n}</div>
              <div className="text-right">
                <div className="ar-h font-bold text-[1.6vw] text-primary mb-[0.6vh]">{ar}</div>
                <p className="ar-h text-[1.15vw] text-text/70 leading-relaxed">{arDesc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}
