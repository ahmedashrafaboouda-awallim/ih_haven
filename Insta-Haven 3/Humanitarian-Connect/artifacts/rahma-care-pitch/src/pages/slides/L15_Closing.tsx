export default function L15_Closing() {
  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black flex flex-col">
      <div className="h-[0.35vh] w-full bg-accent" />

      <div className="absolute top-[5.5vh] left-[5.5vw] flex items-center gap-[0.8vw]">
        <div className="w-[0.5vw] h-[0.5vw] rounded-full bg-green-400 animate-pulse" />
        <span style={{ fontFamily: "var(--font-body-family)" }} className="text-[0.85vw] tracking-[0.3em] uppercase text-bg/50">
          Live · Anchoring · Right now
        </span>
      </div>
      <div className="absolute top-[5.5vh] right-[5.5vw] ar-h text-[1.2vw] text-bg/50" dir="rtl">
        البثُّ مُستمرّ
      </div>

      <div className="flex-1 grid grid-cols-2 px-[5.5vw] gap-[5vw] items-center">
        <div style={{ fontFamily: "var(--font-display-family)" }} className="text-bg">
          <p style={{ fontFamily: "var(--font-mono)" }} className="text-[0.85vw] tracking-[0.25em] uppercase text-accent/70 mb-[3vh]">
            In the time you read this slide
          </p>
          <h2 className="font-black text-[4.6vw] leading-[1.04] tracking-tight">
            we anchored<br />
            <em className="text-accent not-italic">forty-seven events.</em>
          </h2>
          <h2 className="font-black text-[4vw] leading-[1.04] tracking-tight mt-[3vh] text-bg/85">
            Verifiable.<br />
            <em className="text-accent not-italic">Forever.</em>
          </h2>
          <div className="mt-[5vh] border-t border-accent/30 pt-[2.5vh]">
            <p style={{ fontFamily: "var(--font-body-family)" }} className="text-[1.5vw] text-bg font-semibold">
              Join us.
            </p>
          </div>
        </div>

        <div className="text-right ar-h text-bg" dir="rtl">
          <p className="text-[0.95vw] tracking-[0.2em] text-accent/70 mb-[3vh]">في الزمنِ الذي قرأتَ فيه هذه الشريحة</p>
          <h2 className="font-black text-[4.6vw] leading-[1.3] tracking-tight">
            رسَّخنا<br />
            <span className="text-accent">سبعةً وأربعين حدثاً.</span>
          </h2>
          <h2 className="font-black text-[4vw] leading-[1.3] tracking-tight mt-[3vh] text-bg/85">
            قابلٌ للتحقُّق.<br />
            <span className="text-accent">إلى الأبد.</span>
          </h2>
          <div className="mt-[5vh] border-t border-accent/30 pt-[2.5vh]">
            <p className="text-[1.5vw] text-bg font-bold">انضمّوا إلينا.</p>
          </div>
        </div>
      </div>

      <div className="border-t border-bg/10 px-[5.5vw] py-[3vh] grid grid-cols-3 gap-[2vw]">
        <div>
          <div style={{ fontFamily: "var(--font-mono)" }} className="text-[0.7vw] tracking-[0.2em] uppercase text-bg/40 mb-[0.6vh]">
            Verify
          </div>
          <div style={{ fontFamily: "var(--font-mono)" }} className="text-[1vw] text-accent">
            rahmacare.org/ledger
          </div>
        </div>
        <div>
          <div style={{ fontFamily: "var(--font-mono)" }} className="text-[0.7vw] tracking-[0.2em] uppercase text-bg/40 mb-[0.6vh]">
            Contact
          </div>
          <div style={{ fontFamily: "var(--font-body-family)" }} className="text-[1vw] text-bg">
            partners@rahmacare.org
          </div>
        </div>
        <div className="text-right">
          <div style={{ fontFamily: "var(--font-mono)" }} className="text-[0.7vw] tracking-[0.2em] uppercase text-bg/40 mb-[0.6vh]">
            Founder
          </div>
          <div style={{ fontFamily: "var(--font-body-family)" }} className="text-[1vw] text-bg">
            Founder name · founder@rahmacare.org
          </div>
        </div>
      </div>
    </div>
  );
}
