import SlideShell from "@/components/SlideShell";

export default function L03_Insight() {
  return (
    <SlideShell n="02 · The Insight" nAr="الرؤية" teal>
      <div className="flex flex-col h-full justify-center">
        <p style={{ fontFamily: "var(--font-body-family)" }} className="text-[1vw] tracking-[0.3em] uppercase text-accent/80 mb-[4vh]">
          What everyone missed
        </p>
        <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[3.6vw] leading-[1.1] text-bg tracking-tight">
          Aid doesn't fail<br />
          because of <em className="text-accent not-italic">bad intent.</em>
        </h2>
        <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[3.6vw] leading-[1.1] text-bg/85 tracking-tight mt-[3vh]">
          It fails because <em className="text-accent not-italic">trust</em><br />
          can't scale without <em className="text-accent not-italic">proof.</em>
        </h2>
        <div className="mt-[6vh] border-t border-accent/30 pt-[3vh]">
          <p className="text-[1.6vw] text-bg/95 font-semibold">
            We built the proof layer.
          </p>
        </div>
      </div>

      <div className="flex flex-col h-full justify-center text-right">
        <p className="text-[1vw] tracking-[0.2em] text-accent/80 mb-[4vh]">ما فات الجميع</p>
        <h2 className="ar-h font-black text-[3.6vw] leading-[1.35] text-bg tracking-tight">
          الإغاثةُ لا تفشل<br />
          بسببِ <span className="text-accent">سوءِ النيّة.</span>
        </h2>
        <h2 className="ar-h font-black text-[3.6vw] leading-[1.35] text-bg/85 mt-[3vh]">
          تفشلُ لأنّ <span className="text-accent">الثقةَ</span><br />
          لا تتّسعُ بدونِ <span className="text-accent">إثبات.</span>
        </h2>
        <div className="mt-[6vh] border-t border-accent/30 pt-[3vh]">
          <p className="ar-h text-[1.6vw] text-bg/95 font-bold">نحن بنينا طبقةَ الإثبات.</p>
        </div>
      </div>
    </SlideShell>
  );
}
