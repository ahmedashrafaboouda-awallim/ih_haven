import SlideShell from "@/components/SlideShell";

const tiers = [
  { tier: "Initiator", price: "Free", priceAr: "مجّاناً", scope: "5 cases", scopeAr: "٥ حالات" },
  { tier: "Verified Initiator", price: "$19/mo", priceAr: "١٩$ شهريّاً", scope: "50 cases", scopeAr: "٥٠ حالة" },
  { tier: "Local Org", price: "$99/mo", priceAr: "٩٩$ شهريّاً", scope: "500 cases · finance module", scopeAr: "٥٠٠ حالة · الوحدةُ الماليّة" },
  { tier: "National NGO", price: "$499/mo", priceAr: "٤٩٩$ شهريّاً", scope: "5K cases · API access", scopeAr: "٥٠٠٠ حالة · واجهةُ برمجة" },
  { tier: "International", price: "$2,499/mo", priceAr: "٢٤٩٩$ شهريّاً", scope: "Unlimited · white-label", scopeAr: "بلا حدود · علامةٌ خاصّة" },
  { tier: "Sovereign", price: "Custom", priceAr: "حسب الطلب", scope: "Entire cluster · dedicated", scopeAr: "تكتُّلٌ كامل · مخصَّص" },
];

export default function L11_BusinessModel() {
  return (
    <SlideShell n="10 · Business Model" nAr="نموذجُ العمل">
      <div className="flex flex-col h-full">
        <h2 style={{ fontFamily: "var(--font-display-family)" }} className="font-black text-[2.4vw] leading-[1.05] text-primary tracking-tight">
          Subscription = <em className="text-accent not-italic">membership in the trust network</em>,<br />
          not feature unlocking.
        </h2>
        <div className="mt-[3vh] space-y-[1.2vh] flex-1">
          {tiers.map(({ tier, price, scope }, i) => (
            <div
              key={tier}
              className={`grid grid-cols-[7vw_1fr_8vw] items-baseline gap-[1.5vw] py-[1.2vh] px-[1.2vw] rounded-[0.4vw] ${
                i === 4 ? "bg-primary-dark text-bg" : "border border-line"
              }`}
            >
              <span style={{ fontFamily: "var(--font-mono)" }} className={`text-[0.95vw] font-bold tracking-widest ${i === 4 ? "text-accent" : "text-primary"}`}>
                {tier.toUpperCase().slice(0, 8)}
              </span>
              <span style={{ fontFamily: "var(--font-body-family)" }} className={`text-[1vw] ${i === 4 ? "text-bg/85" : "text-text/80"}`}>
                {scope}
              </span>
              <span style={{ fontFamily: "var(--font-display-family)" }} className={`text-[1.1vw] font-black text-right ${i === 4 ? "text-accent" : "text-primary"}`}>
                {price}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col h-full text-right">
        <h2 className="ar-h font-black text-[2.4vw] leading-[1.3] text-primary">
          الاشتراكُ = <span className="text-accent">عضويّةٌ في شبكةِ الثقة</span>،<br />
          لا فتحَ ميزات.
        </h2>
        <div className="mt-[3vh] space-y-[1.2vh] flex-1">
          {tiers.map(({ tier, priceAr, scopeAr }, i) => (
            <div
              key={tier}
              className={`grid grid-cols-[8vw_1fr_7vw] items-baseline gap-[1.5vw] py-[1.2vh] px-[1.2vw] rounded-[0.4vw] flex-row-reverse ${
                i === 4 ? "bg-primary-dark text-bg" : "border border-line"
              }`}
              dir="rtl"
            >
              <span style={{ fontFamily: "var(--font-mono)" }} className={`text-[0.95vw] font-bold tracking-widest ${i === 4 ? "text-accent" : "text-primary"}`} dir="ltr">
                {tier.toUpperCase().slice(0, 8)}
              </span>
              <span className={`ar-h text-[1.05vw] ${i === 4 ? "text-bg/85" : "text-text/80"}`}>
                {scopeAr}
              </span>
              <span className={`ar-h font-black text-[1.1vw] ${i === 4 ? "text-accent" : "text-primary"}`}>
                {priceAr}
              </span>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}
