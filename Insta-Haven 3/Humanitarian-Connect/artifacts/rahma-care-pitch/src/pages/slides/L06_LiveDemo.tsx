import SlideShell from "@/components/SlideShell";

const endpoints = [
  { path: "/ledger", note: "Live public feed" },
  { path: "/ledger/verify", note: "Browser-side verification" },
  { path: "/api/ledger/:id/verify", note: "Server check (machine-readable)" },
  { path: "/api/.well-known/rahmacare-pubkey", note: "Public Ed25519 key" },
];

const endpointsAr = [
  { path: "/ledger", note: "البثُّ العامّ المباشر" },
  { path: "/ledger/verify", note: "التحقُّقُ في المتصفِّح" },
  { path: "/api/ledger/:id/verify", note: "فحصٌ آليّ (للأنظمة)" },
  { path: "/api/.well-known/rahmacare-pubkey", note: "المفتاحُ العامّ" },
];

export default function L06_LiveDemo() {
  return (
    <SlideShell n="05 · Verify, don't trust" nAr="تحقَّقْ، لا تثق" dark>
      <div className="flex flex-col h-full justify-between">
        <div>
          <p style={{ fontFamily: "var(--font-body-family)" }} className="text-[1vw] tracking-[0.3em] uppercase text-accent/70 mb-[3vh]">
            Open the slide. Open the proof.
          </p>
          <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[3vw] leading-[1.08] text-bg tracking-tight">
            Don't trust this slide.<br />
            <em className="text-accent not-italic">Verify it yourself.</em>
          </h2>
        </div>
        <div className="space-y-[1.6vh]">
          {endpoints.map(({ path, note }) => (
            <div key={path} className="flex items-baseline justify-between border-b border-accent/20 pb-[1.2vh]">
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[1vw] text-accent">
                {path}
              </span>
              <span className="text-[0.95vw] text-bg/55">{note}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col h-full justify-between items-center text-center">
        <div className="w-full text-right">
          <p className="text-[1vw] tracking-[0.2em] text-accent/70 mb-[3vh]">افتحِ الشريحةَ، افتحِ البرهان</p>
          <h2 className="ar-h font-black text-[3vw] leading-[1.3] text-bg">
            لا تثقْ بالشريحة.<br />
            <span className="text-accent">تحقَّقْ بنفسِك.</span>
          </h2>
        </div>

        <div className="flex flex-col items-center">
          <div className="w-[14vw] h-[14vw] bg-bg p-[1vw] flex items-center justify-center">
            <QrPlaceholder />
          </div>
          <p style={{ fontFamily: "var(--font-mono)" }} className="text-[0.85vw] text-accent mt-[1.5vh] tracking-widest">
            rahmacare.org/ledger
          </p>
        </div>

        <div className="w-full space-y-[1vh]">
          {endpointsAr.map(({ path, note }) => (
            <div key={path} className="flex items-baseline justify-between border-b border-accent/20 pb-[0.8vh]">
              <span className="ar-h text-[0.9vw] text-bg/55">{note}</span>
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.85vw] text-accent">
                {path}
              </span>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}

function QrPlaceholder() {
  // Decorative QR-style grid (real QR is generated dynamically in /ledger).
  const cells = Array.from({ length: 21 * 21 }, (_, i) => {
    const x = i % 21;
    const y = Math.floor(i / 21);
    const isFinder =
      (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
    const finderRing =
      isFinder &&
      ((x === 0 || x === 6 || y === 0 || y === 6) ||
        (x >= 16 && (x === 16 || x === 20 || y === 0 || y === 6)) ||
        (y >= 16 && (y === 16 || y === 20 || x === 0 || x === 6)));
    const finderCore =
      isFinder &&
      ((x >= 2 && x <= 4 && y >= 2 && y <= 4) ||
        (x >= 16 && x <= 18 && y >= 2 && y <= 4) ||
        (x >= 2 && x <= 4 && y >= 16 && y <= 18));
    const on = finderRing || finderCore || (!isFinder && (x * 7 + y * 13 + (x ^ y)) % 3 === 0);
    return (
      <div
        key={i}
        className={on ? "bg-primary-dark" : "bg-bg"}
        style={{ aspectRatio: "1 / 1" }}
      />
    );
  });
  return <div className="grid grid-cols-[repeat(21,1fr)] gap-0 w-full h-full">{cells}</div>;
}
