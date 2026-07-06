# RahmaCare — Investor Brief (Public Ledger)

A 15-slide bilingual (Arabic-first RTL + English) deck pitching RahmaCare's
Public Ledger — the world's first cryptographically verifiable humanitarian
ledger.

## Run locally

```sh
pnpm --filter @workspace/rahma-care-pitch run dev
```

The deck is served by Vite at the artifact's path (preview pane handles
routing). Use the arrow keys to navigate.

## Structure

```
src/
├── components/SlideShell.tsx         # bilingual 50/50 chrome
├── data/slides-manifest.json         # ordered slide list + speaker notes
├── pages/slides/L01..L15_*.tsx       # one slide per file, in order
└── slideLoader.ts                    # validates + composes
```

Every slide is a single React component that renders one full screen.
Most use `<SlideShell>` for the consistent header / 50–50 EN/AR split;
Cover, Roadmap, and Closing render their own bespoke chrome.

## Design tokens

Inherited from `index.css` (shared with `rahma-care`):

- `var(--font-display-family)` — IBM Plex Sans (EN headlines)
- `var(--font-body-family)` — Inter (EN body)
- `var(--font-arabic-family)` — IBM Plex Sans Arabic (all AR text)
- `var(--font-mono)` — JetBrains Mono (hashes, endpoints, code)
- Palette: `bg`, `text`, `primary`, `primary-dark`, `accent` (teal), `line`, `muted`

## Verifying the deck claims

Every numerical or technical claim in the deck can be checked against the
running app:

| Slide | Claim | How to verify |
|------:|-------|---------------|
| 4     | Live signed events | `GET /api/ledger?limit=10` |
| 4     | Browser-side verify | Open `/ledger/verify`, paste an event |
| 5     | Hash formula | See `lib/ledger/crypto.ts` and `lib/ledger/service.ts` |
| 6     | Public key on `.well-known` | `GET /api/.well-known/rahmacare-pubkey` |
| 8     | Append-only DB triggers | `lib/db/migrations/0045_public_ledger_*.sql` |

## Speaker notes

`slides-manifest.json` carries `speakerNotes` per slide. They are not
rendered in the deck UI but are part of the source and surface in editor
tooling and PDF export pipelines.

## Validate

```sh
pnpm --filter @workspace/rahma-care-pitch run validate-slides
pnpm --filter @workspace/rahma-care-pitch run typecheck
```

## Export to PDF

The deck is plain HTML. Use Chrome's `Save as PDF` from the running deck
URL with landscape A4 / 16:9, or a headless export script (Playwright):
each route is a single full-screen slide.

## Companion script

A 2-minute walkthrough script lives in `VIDEO_SCRIPT.md`.
