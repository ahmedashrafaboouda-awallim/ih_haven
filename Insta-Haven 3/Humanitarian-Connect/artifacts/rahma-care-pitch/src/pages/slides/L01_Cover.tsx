export default function L01_Cover() {
  return (
    <div className="relative w-screen h-screen overflow-hidden bg-primary-dark">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-dark via-primary-dark to-[#062a30]" />
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(var(--tw-gradient-stops)), repeating-linear-gradient(0deg,transparent 0,transparent 2px,rgba(255,255,255,.5) 2px,rgba(255,255,255,.5) 3px)",
        }}
      />
      <div className="absolute top-0 left-0 w-full h-[0.35vh] bg-accent" />

      <div className="absolute top-[5.5vh] left-[5.5vw] flex items-center gap-[0.8vw]">
        <div className="w-[0.5vw] h-[0.5vw] rounded-full bg-green-400 animate-pulse" />
        <span style={{ fontFamily: "var(--font-body-family)" }} className="text-[0.85vw] tracking-[0.3em] uppercase text-bg/60 font-medium">
          Live · Signed · Verifiable
        </span>
      </div>
      <div className="absolute top-[5.5vh] right-[5.5vw] text-right">
        <div className="ar-h text-[1.4vw] text-accent font-bold">رَحْمَة كِير</div>
        <div style={{ fontFamily: "var(--font-body-family)" }} className="text-[0.8vw] tracking-[0.25em] uppercase text-bg/50 mt-[0.4vh]">
          Investor Brief · 2026
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-2 h-full px-[5.5vw] pb-[8vh] pt-[18vh] gap-[5vw]">
        <div className="flex flex-col justify-end" style={{ fontFamily: "var(--font-body-family)" }}>
          <div className="h-[0.3vh] w-[8vw] bg-accent mb-[3.5vh]" />
          <div className="text-[1.05vw] tracking-[0.3em] uppercase text-accent/80 mb-[2vh]">RahmaCare</div>
          <h1 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[5.4vw] leading-[0.96] text-bg tracking-tight">
            The world's first<br />
            <em className="text-accent not-italic">cryptographically</em><br />
            verifiable<br />
            humanitarian ledger.
          </h1>
          <p className="text-[1.15vw] text-bg/50 mt-[3.5vh] tracking-wide">
            Don't trust this slide. <span className="text-accent">Verify it.</span>{" "}
            <span style={{ fontFamily: "var(--font-mono)" }} className="text-bg/70">/ledger</span>
          </p>
        </div>

        <div className="flex flex-col justify-end items-end ar">
          <div className="h-[0.3vh] w-[8vw] bg-accent mb-[3.5vh]" />
          <div className="ar-h text-[1.05vw] tracking-[0.2em] text-accent/80 mb-[2vh]">رَحْمَة كِير</div>
          <h1 className="ar-h font-black text-[5.4vw] leading-[1.15] text-bg tracking-tight text-right">
            أوّل دفترٍ إنسانيٍّ عامّ<br />
            في العالم،<br />
            <span className="text-accent">موقَّعٌ رياضيّاً،</span><br />
            قابلٌ للتحقُّقِ علنيّاً.
          </h1>
          <p className="text-[1.15vw] text-bg/50 mt-[3.5vh] text-right">
            لا تثقْ بالشريحة. <span className="text-accent">تحقَّقْ بنفسِك.</span>
          </p>
        </div>
      </div>

      <div className="absolute bottom-[3vh] left-[5.5vw] right-[5.5vw] flex justify-between items-center">
        <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.75vw] tracking-[0.2em] text-bg/30">
          ed25519 · sha-256 · merkle-anchored · open-spec
        </span>
        <span style={{ fontFamily: "var(--font-body-family)" }} className="text-[0.8vw] tracking-[0.2em] uppercase text-bg/30">
          Confidential — Investor Round
        </span>
      </div>
    </div>
  );
}
