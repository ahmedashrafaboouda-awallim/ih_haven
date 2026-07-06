# RahmaCare — 2-minute walkthrough script

Total: ~120 seconds. Voice-over over screen-recording of the actual deck
plus three live cuts to `/ledger` and `/ledger/verify`.

---

## 0:00–0:08 — Cover

> *(slow, calm)*
> RahmaCare. The world's first cryptographically verifiable humanitarian ledger.
> Don't trust this slide. Verify it.

**Cut to:** browser address bar typing `rahmacare.org/ledger`.

## 0:08–0:25 — Problem

> Two hundred billion dollars moves through humanitarian aid every year.
> Less than five percent of it has any cryptographic provenance.
> The other ninety-five percent asks you to trust a PDF.

**On screen:** slide 2.

## 0:25–0:35 — Insight

> Aid doesn't fail because of bad intent.
> It fails because trust can't scale without proof.
> So we built the proof layer.

## 0:35–0:55 — The Moment (live cut)

> This is the public ledger, live.
> Every action, signed with Ed25519, the moment it happens.
> Hash-chained. Anchored daily with a Merkle root.

**Cut to:** real `/ledger` page, click any event, expand, click "Verify now".
Show the green checkmark.

## 0:55–1:10 — How it works

> Three steps. Sign. Chain. Anchor. No blockchain. No new crypto.
> Standard primitives, composed correctly.

**On screen:** slide 5.

## 1:10–1:25 — Verify in your browser (live cut)

> Open the verify page. Paste any event JSON. The math runs in your browser.
> No SDK. No API key. No login.

**Cut to:** `/ledger/verify`, paste mode, watch all four checks turn green.

## 1:25–1:40 — Why this is a first

> No one else publishes a verifiable humanitarian ledger.
> Not OCHA. Not GiveDirectly. Not the rating agencies.
> We are not better than them. We are in a different category.

**On screen:** slide 7.

## 1:40–1:55 — Why now

> Gaza exposed the trust gap.
> WebCrypto made browser verification consumer-grade.
> The primitives have been battle-tested for a decade.
> The infrastructure was waiting. We built it.

## 1:55–2:00 — Closing

> Verifiable. Forever.
> Join us.

**On screen:** slide 15. Hold for two beats. Cut to URL: `rahmacare.org/ledger`.

---

## Recording notes

- Record at 1920×1080, 30fps.
- Voice-over: single take, low-pass filter, no music in first 25 seconds.
- Add ambient pad starting at 0:35 (the live cut), keep it under -22 LUFS.
- The two live cuts must be from the actual running app — do not re-stage them.
