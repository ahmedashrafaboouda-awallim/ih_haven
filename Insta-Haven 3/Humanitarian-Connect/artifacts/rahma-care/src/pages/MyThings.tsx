import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { CinematicHero } from "@/components/ui/cinematic-hero";
import { useLanguage } from "@/lib/i18n";
import MyTrackedCases from "@/components/MyTrackedCases";
import { getTrackedGifts, forgetTrackedGift, type TrackedGift } from "@/lib/trackedGifts";
import { HOWEITY_KEYS } from "@/lib/howeity";
import {
  ShieldCheck, KeyRound, HandHeart, FileText, HeartHandshake, Search,
  ArrowLeft, ArrowRight, Receipt, Trash2, Sparkles,
} from "lucide-react";

// ---------------------------------------------------------------------------
// "My things" — the returning, NO-LOGIN beneficiary/donor hub. The pieces this
// person accumulates (tracked cases, tracked gifts, a saved sovereign identity)
// already exist but were scattered across the app with no single home. This
// assembles them into one dignified landing. All data is local/device-held or
// signature-gated; nothing here requires an account.
// ---------------------------------------------------------------------------

function fmtUsd(n?: number) {
  if (n == null) return null;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

export default function MyThings() {
  const { isRtl } = useLanguage();
  const [, setLocation] = useLocation();
  const Arrow = isRtl ? ArrowLeft : ArrowRight;
  const [did, setDid] = useState<string | null>(null);
  const [gifts, setGifts] = useState<TrackedGift[]>([]);

  useEffect(() => {
    try {
      setDid(localStorage.getItem(HOWEITY_KEYS.did));
    } catch {
      setDid(null);
    }
    setGifts(getTrackedGifts());
  }, []);

  const dropGift = (ref: string) => {
    forgetTrackedGift(ref);
    setGifts(getTrackedGifts());
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <CinematicHero
          testId="mythings-hero"
          eyebrow={isRtl ? "مساحتك" : "Your space"}
          eyebrowIcon={Sparkles}
          title={isRtl ? "أشياؤك في مكان واحد" : "Your things, in one place"}
          subtitle={isRtl
            ? "حالاتك، تبرّعاتك، وهويّتك السيادية — محفوظة على جهازك، بلا حساب ولا تسجيل دخول. الكرامة أوّلاً."
            : "Your cases, your gifts, and your sovereign identity — kept on your device, with no account and no login. Dignity first."}
        />

        <div className="mx-auto max-w-5xl px-5 sm:px-8 py-12 space-y-12">
          {/* Identity */}
          <section aria-labelledby="mt-identity">
            <h2 id="mt-identity" className="text-display-3 text-foreground mb-5">
              {isRtl ? "هويّتك" : "Your identity"}
            </h2>
            {did ? (
              <div className="rounded-2xl border border-border bg-card p-6 elevation-1">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary glow-gold">
                    <ShieldCheck className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground">
                      {isRtl ? "هويّة سيادية محفوظة على هذا الجهاز" : "A sovereign identity is saved on this device"}
                    </div>
                    <div className="mt-1 font-mono text-xs text-muted-foreground truncate" dir="ltr">{did}</div>
                  </div>
                </div>
                <div className="mt-5 flex flex-col sm:flex-row flex-wrap gap-3">
                  <Button asChild>
                    <Link href="/my-file"><FileText className="me-2 h-4 w-4" aria-hidden />{isRtl ? "ملفّي وسجلّ الوصول" : "My file & access log"}</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/howeity"><KeyRound className="me-2 h-4 w-4" aria-hidden />{isRtl ? "إدارة الهويّة" : "Manage identity"}</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border bg-card/50 p-6">
                <div className="font-semibold text-foreground">
                  {isRtl ? "لا توجد هويّة سيادية بعد" : "No sovereign identity yet"}
                </div>
                <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed max-w-xl">
                  {isRtl
                    ? "أنشئ هويّة سيادية لتتبّع طلباتك بخصوصية، وترى من فتح ملفّك، وتتحكّم بموافقتك على الإحالة — كلّها بمفتاحٍ تملكه وحدك."
                    : "Create a sovereign identity to track your requests privately, see who opened your file, and control your referral consent — all with a key only you hold."}
                </p>
                <Button asChild className="mt-4">
                  <Link href="/howeity"><KeyRound className="me-2 h-4 w-4" aria-hidden />{isRtl ? "أنشئ هويّتي" : "Create my identity"}</Link>
                </Button>
              </div>
            )}
          </section>

          {/* Tracked cases — reuse the self-contained component (empty state + polling) */}
          <section aria-labelledby="mt-cases">
            <h2 id="mt-cases" className="text-display-3 text-foreground mb-5">
              {isRtl ? "حالاتك المتابَعة" : "Cases you're following"}
            </h2>
            <MyTrackedCases onPick={(id) => setLocation(`/track?id=${encodeURIComponent(id)}`)} />
          </section>

          {/* Tracked gifts */}
          <section aria-labelledby="mt-gifts">
            <h2 id="mt-gifts" className="text-display-3 text-foreground mb-5">
              {isRtl ? "تبرّعاتك" : "Your gifts"}
            </h2>
            {gifts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card/50 p-6 text-center">
                <HandHeart className="mx-auto h-8 w-8 text-muted-foreground/60" aria-hidden />
                <p className="mt-3 text-sm text-muted-foreground">
                  {isRtl ? "لم تتبّع أيّ تبرّع بعد. كل تبرّع يعطيك رمزًا لتتبّع أثره." : "No gifts tracked yet. Every gift gives you a reference to follow its impact."}
                </p>
                <Button asChild variant="outline" className="mt-4">
                  <Link href="/support"><HandHeart className="me-2 h-4 w-4" aria-hidden />{isRtl ? "تبرّع وادعم" : "Donate & support"}</Link>
                </Button>
              </div>
            ) : (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4" role="list">
                {gifts.map((g, i) => (
                  <li key={g.ref} className={`rc-fade-up rc-stagger-${Math.min(i + 1, 8)}`}>
                    <div className="group relative rounded-2xl border border-border bg-card p-5 elevation-1 transition hover:elevation-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 font-mono text-sm font-semibold text-primary" dir="ltr">
                          <Receipt className="h-4 w-4" aria-hidden />{g.ref}
                        </span>
                        {fmtUsd(g.amountUsd) && (
                          <span className="font-display text-lg font-bold tabular-nums text-foreground">{fmtUsd(g.amountUsd)}</span>
                        )}
                      </div>
                      {g.designation && (
                        <div className="mt-1 text-xs text-muted-foreground">{g.designation}</div>
                      )}
                      <div className="mt-4 flex items-center justify-between">
                        <Link
                          href={`/your-impact?ref=${encodeURIComponent(g.ref)}`}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline underline-offset-4"
                        >
                          {isRtl ? "أثر تبرّعي" : "Your impact"}<Arrow className="h-3.5 w-3.5" aria-hidden />
                        </Link>
                        <button
                          type="button"
                          onClick={() => dropGift(g.ref)}
                          className="text-muted-foreground/60 hover:text-destructive transition p-1 rounded"
                          aria-label={isRtl ? `إزالة ${g.ref}` : `Remove ${g.ref}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Quick actions */}
          <section aria-labelledby="mt-quick" className="border-t border-border/50 pt-10">
            <h2 id="mt-quick" className="sr-only">{isRtl ? "إجراءات سريعة" : "Quick actions"}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { to: "/request-aid", Icon: HeartHandshake, label: isRtl ? "اطلب مساعدة" : "Request aid" },
                { to: "/track", Icon: Search, label: isRtl ? "تتبّع بالرمز" : "Track by code" },
                { to: "/support", Icon: HandHeart, label: isRtl ? "تبرّع" : "Give" },
                { to: "/help", Icon: FileText, label: isRtl ? "مساعدة" : "Help" },
              ].map(({ to, Icon, label }) => (
                <Link
                  key={to}
                  href={to}
                  className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-4 text-center text-sm font-medium text-foreground transition hover:elevation-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <Icon className="h-5 w-5 text-primary" aria-hidden />
                  {label}
                </Link>
              ))}
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
