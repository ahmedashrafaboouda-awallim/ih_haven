import SlideShell from "@/components/SlideShell";

const layers = [
  { layer: "UI", en: "React + Vite + wouter — RTL-first", ar: "React + Vite + wouter، عربيّ أوّلاً" },
  { layer: "Stream", en: "SSE — capped, idle-reaped, drain-aware", ar: "SSE محصور، يُنظَّف عند الخمول" },
  { layer: "API", en: "Express + Zod — OpenAPI codegen", ar: "Express + Zod — توليدٌ من OpenAPI" },
  { layer: "Signer", en: "Ed25519 (@noble/ed25519) — pubkey published", ar: "Ed25519 — المفتاح العامّ منشور" },
  { layer: "Chain", en: "PostgreSQL + Drizzle — append-only triggers", ar: "PostgreSQL + Drizzle — قيودُ إلحاقٍ فقط" },
  { layer: "Anchor", en: "Daily Merkle root + inclusion proofs", ar: "جذرُ Merkle يوميّ + براهينُ الانتماء" },
];

export default function L08_Architecture() {
  return (
    <SlideShell n="07 · Architecture" nAr="البنية">
      <div className="flex flex-col h-full">
        <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[2.6vw] leading-[1.05] text-primary tracking-tight">
          Six layers. <em className="text-accent not-italic">All boring tech, all battle-tested.</em>
        </h2>
        <p className="text-[1vw] text-text/65 mt-[1.5vh] max-w-[34vw]">
          No blockchain. No new crypto. Standard primitives composed correctly.
        </p>
        <div className="mt-[3vh] space-y-[1.4vh] flex-1">
          {layers.map(({ layer, en }, i) => (
            <div key={layer} className="grid grid-cols-[3vw_7vw_1fr] items-baseline gap-[1.5vw] border-b border-line pb-[1.2vh]">
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.85vw] text-muted">
                0{i + 1}
              </span>
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.95vw] text-accent font-bold tracking-wider uppercase">
                {layer}
              </span>
              <span className="text-[1.05vw] text-text/85">{en}</span>
            </div>
          ))}
        </div>
        <div style={{ fontFamily: "var(--font-mono)" }} className="text-[0.7vw] text-muted/70 mt-[2vh] tracking-wider">
          drizzle · pg_advisory_xact_lock · bigserial · sse · openapi · zod · noble-ed25519
        </div>
      </div>

      <div className="flex flex-col h-full text-right">
        <h2 className="ar-h font-black text-[2.6vw] leading-[1.3] text-primary">
          ستُّ طبقات. <span className="text-accent">كلُّها بسيطةٌ ومُختبَرة.</span>
        </h2>
        <p className="ar-h text-[1.05vw] text-text/65 mt-[1.5vh] max-w-[34vw] ml-auto">
          لا بلوكتشين. لا تشفيرَ جديد. مُكوِّناتٌ قياسيّة، مُجمَّعةٌ بإتقان.
        </p>
        <div className="mt-[3vh] space-y-[1.4vh] flex-1">
          {layers.map(({ layer, ar }, i) => (
            <div key={layer} className="grid grid-cols-[1fr_7vw_3vw] items-baseline gap-[1.5vw] border-b border-line pb-[1.2vh]">
              <span className="ar-h text-[1.1vw] text-text/85">{ar}</span>
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.95vw] text-accent font-bold tracking-wider uppercase text-center">
                {layer}
              </span>
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.85vw] text-muted text-left">
                0{i + 1}
              </span>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}
