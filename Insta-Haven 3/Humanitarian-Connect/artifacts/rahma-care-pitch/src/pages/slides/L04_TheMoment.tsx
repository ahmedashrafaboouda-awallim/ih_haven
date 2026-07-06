import SlideShell from "@/components/SlideShell";

const events = [
  { seq: "#30", type: "trust_score_updated", actor: "wafa-hospital", hash: "a1f3…c92e" },
  { seq: "#29", type: "aid_distribution", actor: "rahma-relief", hash: "b8d2…1f04" },
  { seq: "#28", type: "case_closed", actor: "shifa-clinic", hash: "44c0…9aa7" },
  { seq: "#27", type: "governance_decision", actor: "council-gz", hash: "7e1b…d3f8" },
  { seq: "#26", type: "aid_distribution", actor: "wafa-hospital", hash: "11a0…cb6d" },
];

export default function L04_TheMoment() {
  return (
    <SlideShell n="03 · The Moment" nAr="اللحظة">
      <div className="flex flex-col h-full">
        <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[3vw] leading-[1.05] text-primary tracking-tight">
          Live. Public.<br />
          <em className="text-accent not-italic">Cryptographically signed.</em>
        </h2>
        <p className="text-[1.2vw] text-text/70 mt-[2vh] leading-snug max-w-[34vw]">
          Verifiable in any browser, in three seconds.
          No login. No SDK. No API key. Just math.
        </p>

        <div className="mt-[4vh] flex-1 rounded-[0.6vw] bg-primary-dark text-bg overflow-hidden border border-line/30 flex flex-col">
          <div className="flex items-center justify-between px-[1.5vw] py-[1.2vh] border-b border-bg/10 bg-black/30">
            <div className="flex items-center gap-[0.6vw]">
              <div className="w-[0.45vw] h-[0.45vw] rounded-full bg-green-400 animate-pulse" />
              <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.8vw] text-bg/70 tracking-widest uppercase">
                rahmacare.org/ledger · live
              </span>
            </div>
            <span style={{ fontFamily: "var(--font-mono)" }} className="text-[0.7vw] text-bg/40">
              head #30
            </span>
          </div>
          <div className="flex-1 px-[1.5vw] py-[1vh] space-y-[0.8vh]" style={{ fontFamily: "var(--font-mono)" }}>
            {events.map((e) => (
              <div key={e.seq} className="grid grid-cols-[3vw_10vw_8vw_1fr] items-center text-[0.75vw] gap-[0.8vw]">
                <span className="text-accent font-bold">{e.seq}</span>
                <span className="text-bg/85">{e.type}</span>
                <span className="text-bg/55">{e.actor}</span>
                <span className="text-bg/40 text-right">sig {e.hash}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-col h-full text-right">
        <h2 className="ar-h font-black text-[3vw] leading-[1.3] text-primary tracking-tight">
          حيٌّ. عامّ.<br />
          <span className="text-accent">موقَّعٌ تشفيريّاً.</span>
        </h2>
        <p className="ar-h text-[1.2vw] text-text/70 mt-[2vh] leading-relaxed max-w-[34vw] ml-auto">
          قابلٌ للتحقُّقِ في أيِّ متصفِّح، خلال ثلاثِ ثوان. لا تسجيلَ دخول، ولا واجهةَ برمجة. فقط رياضيّات.
        </p>
        <div className="mt-[5vh] border-t border-line pt-[3vh] space-y-[1.5vh]">
          <Row k="السلسلة" v="٣٠ حدثاً موقَّعاً · بدون انقطاع" />
          <Row k="التوقيع" v="Ed25519 لكلِّ حدث" />
          <Row k="الترسيخ" v="جذرُ Merkle يوميّ" />
          <Row k="التحقُّق" v="عبرَ المتصفِّح، بدونِ تثبيت" />
          <Row k="المفتاح العامّ" v="منشورٌ علنيّاً تحت .well-known" />
        </div>
      </div>
    </SlideShell>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between border-b border-line/40 pb-[1vh]">
      <span className="ar-h text-[1.05vw] text-text/85 font-semibold">{v}</span>
      <span className="text-[0.85vw] text-muted tracking-[0.15em]">{k}</span>
    </div>
  );
}
