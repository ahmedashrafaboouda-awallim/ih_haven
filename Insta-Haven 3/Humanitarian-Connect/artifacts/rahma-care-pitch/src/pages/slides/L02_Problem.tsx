import SlideShell from "@/components/SlideShell";

export default function L02_Problem() {
  return (
    <SlideShell n="01 · The Problem" nAr="المُشكلة">
      <div className="flex flex-col h-full justify-between">
        <div>
          <p style={{ fontFamily: "var(--font-body-family)" }} className="text-[1vw] tracking-[0.3em] uppercase text-muted mb-[3vh]">
            The trust gap
          </p>
          <div style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[7vw] leading-[0.95] text-primary tracking-tight">
            $200B<span className="text-accent">+</span>
          </div>
          <p className="text-[1.5vw] text-text/80 mt-[2vh] leading-snug max-w-[36vw]">
            in humanitarian aid moves through global systems every year.
          </p>
          <div className="mt-[5vh] border-t border-line pt-[3vh]">
            <div style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[3.5vw] text-accent leading-none">
              &lt; 5%
            </div>
            <p className="text-[1.25vw] text-text/70 mt-[1.5vh] leading-snug">
              has any cryptographic provenance. The other 95% asks you to trust a PDF.
            </p>
          </div>
        </div>
        <p style={{ fontFamily: "var(--font-body-family)" }} className="text-[0.85vw] text-muted/70 tracking-wide">
          Sources: OECD DAC, IATI Standard adoption survey 2024.
        </p>
      </div>

      <div className="flex flex-col h-full justify-between text-right">
        <div>
          <p className="text-[1vw] tracking-[0.2em] text-muted mb-[3vh]">فجوةُ الثقة</p>
          <div className="ar-h font-black text-[7vw] leading-[1.1] text-primary tracking-tight">
            ٢٠٠ مليار<span className="text-accent">+</span>
          </div>
          <p className="ar-h text-[1.5vw] text-text/80 mt-[2vh] leading-relaxed max-w-[36vw] mr-0 ml-auto">
            دولارٍ من المساعداتِ الإنسانيّةِ تتحرّكُ عبرَ الأنظمةِ العالميّةِ كلَّ عام.
          </p>
          <div className="mt-[5vh] border-t border-line pt-[3vh]">
            <div className="ar-h font-black text-[3.5vw] text-accent">أقلُّ من ٥٪</div>
            <p className="ar-h text-[1.25vw] text-text/70 mt-[1.5vh] leading-relaxed">
              تملكُ إثباتاً تشفيريّاً. أمّا الباقي، فيطلبُ منكَ أن تثقَ بملفِّ PDF.
            </p>
          </div>
        </div>
        <p className="text-[0.85vw] text-muted/70">المصدر: منظَّمةُ التعاونِ الاقتصاديّ · معيار IATI ٢٠٢٤</p>
      </div>
    </SlideShell>
  );
}
