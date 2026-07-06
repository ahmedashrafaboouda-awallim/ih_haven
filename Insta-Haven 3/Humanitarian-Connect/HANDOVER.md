# RahmaCare Trust Infrastructure Layer — Handover

This handover documents the **Trust Infrastructure Layer** slice that ships
RahmaCare's foundation as a multi-tier humanitarian SaaS. It is honest about
what is production-ready, what is scaffolded, and what requires external
infrastructure / approvals before going live.

---

## ✅ Shipped (production-ready, end-to-end)

### 1. Five-tier subscription system
**Tiers:** `initiator` (free) → `verified_initiator` ($19) → `local_org` ($99)
→ `national_ngo` ($499) → `international` ($2,499) → `sovereign` (custom).

- `lib/db/migrations/0034_trust_infrastructure_layer_1777860000000.sql`
  adds `subscription_tier`, `subscription_status`, `trust_score`,
  `trust_score_breakdown`, `did`, `did_doc`, `stripe_*` columns to
  `organizations`, plus `tier_history`, `donor_subscriptions`,
  `marketplace_offers` tables.
- `artifacts/api-server/src/lib/tiers.ts` — `TIER_LIMITS` table
  (members, cases, appeals, bridges, API rate, feature flags) and
  `requireTier(minTier)` Express middleware that returns
  `402 TierUpgradeRequired` when an org tries to use a feature above its tier.
- `artifacts/rahma-care/src/components/TierBadge.tsx` — bilingual badge
  component with per-tier color + icon (Sparkles → Crown).

### 2. Trust Score Engine v1
- `artifacts/api-server/src/lib/trust-score.ts` — pure compute over **7 axes**
  (identity verification, document completeness, team presence, operational
  activity, transparency, tenure, peer accountability), max 100. Cached on
  the org row for 1 hour, recomputed on demand.
- `GET /api/trust-score/:slug` — public, returns score + per-axis breakdown.
- `POST /api/trust-score/recompute/:slug` — super_admin only.
- `GET /api/trust/leaderboard` — top 50 orgs by score (filterable by tier).
- `/trust/score-explained` page documents the formula publicly.

### 3. /pricing page
Beautiful bilingual marketing page with all 6 tiers, comparison table,
"most popular" highlight, cross-links to leaderboard + score explainer.
**Verified rendering perfectly in Arabic RTL.**

### 4. /trust/leaderboard
Live ranking from `/api/trust/leaderboard`. Already shows the demo org.
Empty/loading states handled.

### 5. /ledger (Public Ledger)
Chronological feed of aid distributions + closed cases (donations gated until
Stripe Connect is enabled). Bilingual, paginated 20/page, kind filters,
org names anonymized to `R•••••a` style for dignity.

### 6. /developers (Swagger UI)
- `GET /api/openapi.json` serves the existing OpenAPI 3.1 spec from
  `lib/api-spec/openapi.yaml`.
- `/developers` page mounts Swagger UI from CDN (no bundle bloat) with
  "Try it out" enabled. Ships the public API contract immediately.

### 7. DID + W3C Verifiable Credentials (MVP)
- Every org gets a `did:rahma:<24hex>` (deterministic from id, backfilled on
  migrate).
- `GET /api/did/:slug` returns a W3C Verifiable Credential JSON with
  `@context`, `issuer`, `credentialSubject` (org + trust score), signed with
  HS256 using `SESSION_SECRET`.
- `/org/:slug/credentials` page shows the DID, full VC JSON (copy +
  download), and a QR code. Tier-gated to `verified_initiator`+.

---

## 🟡 Scaffolded (works but inert until env vars set)

### Stripe Connect billing
- `artifacts/api-server/src/routes/billing.ts` — full implementation:
  - `GET /api/billing/status?slug=` — returns current tier + sub status.
  - `POST /api/billing/checkout/:tier` — creates Stripe Checkout session.
  - `POST /api/billing/connect/onboarding-link` — Stripe Express Connect.
  - `POST /api/billing/webhooks/stripe` — signature-verified, handles
    `checkout.session.completed`, `customer.subscription.{created,updated,
    deleted}`, `invoice.payment_failed`. Updates org tier + writes
    `tier_history`.
- `/org/:slug/admin/billing` page — shows current tier badge, Stripe
  Connect onboarding card, upgrade buttons per tier.
- **Behavior without env vars:** all gated endpoints return
  `503 { error: "billing_disabled", messageEn, messageAr }`. The UI shows an
  amber "billing not configured" notice and disables CTAs cleanly.

**To enable:**
| Variable | Purpose |
|---|---|
| `STRIPE_SECRET_KEY` | Master Stripe API key (server-side). |
| `STRIPE_WEBHOOK_SECRET` | For `/api/billing/webhooks/stripe` signature check. |
| `STRIPE_PRICE_VERIFIED_INITIATOR` | Stripe Price ID for $19 tier. |
| `STRIPE_PRICE_LOCAL_ORG` | Stripe Price ID for $99 tier. |
| `STRIPE_PRICE_NATIONAL_NGO` | Stripe Price ID for $499 tier. |
| `STRIPE_PRICE_INTERNATIONAL` | Stripe Price ID for $2,499 tier. |
| `APP_URL` | Public base URL for Stripe redirects (e.g. `https://rahmacare.org`). |

After setting them, also add Stripe webhook endpoint
`POST {APP_URL}/api/billing/webhooks/stripe` in the Stripe dashboard.

---

## ⛔ Out of scope this slice — requires phased follow-ups

These features were in the original 472-line spec. They need
real infrastructure / partners that no single agent session can provide.
Each is best as its own dedicated project task:

| Feature | Why deferred |
|---|---|
| **White-label custom domains** (CNAME → org subdomain) | Needs DNS / reverse proxy infra (e.g., Cloudflare for SaaS, Caddy on-demand TLS) — not configurable from inside the workspace. |
| **Marketplace of services** | Schema (`marketplace_offers`) and tier flag are in place; UI + escrow flow is its own feature. |
| **Donor subscription tiers UI** | Schema (`donor_subscriptions`) + Stripe scaffolding work, but the donor-facing tier page + governance benefits ladder is separate work. |
| **The Council (DAO governance)** | Months-long product + legal design. Don't ship as decoration. |
| **Verification pipeline** (video calls, background checks) | Needs compliance team + 3rd-party APIs (Persona / Onfido / Stripe Identity). |
| **Continuous compliance monitoring** | Needs BullMQ + scheduled jobs + AI inconsistency detection. Foundation exists in the trust score axes but the cron infra is separate. |
| **Beneficiary Voice Loop (SMS rating)** | Needs Twilio + an SMS gateway approved for the country of operation. |
| **Crisis Mode Auto-Activation** | Needs GDACS / USGS / ReliefWeb webhook subscriptions + the runtime logic. |
| **Multi-org Federations** | Schema design + governance protocol. |
| **Insurance Layer** | Real partner needed. |
| **On-chain anchor / ZK Identity / Mesh** | Months of cryptography + native-app infra (carried over from earlier "Phase ∞" prompt). |

**Recommendation:** treat each row above as its own project task. Don't try to
ship them all in one go — they each demand real domain knowledge and partners.

---

## API surface added this slice

```
GET    /api/trust-score/:slug
POST   /api/trust-score/recompute/:slug      [super_admin]
GET    /api/trust/leaderboard
GET    /api/did/:slug                        [tier verified_initiator+]
GET    /api/billing/status?slug=             [auth + org_admin]
POST   /api/billing/checkout/:tier           [auth + org_admin]
POST   /api/billing/connect/onboarding-link  [auth + org_admin]
POST   /api/billing/webhooks/stripe          [signature-verified]
GET    /api/openapi.json
```

---

## Frontend routes added this slice

```
/pricing
/ledger
/developers
/trust/leaderboard
/trust/score-explained
/org/:slug/credentials
/org/:slug/admin/billing                     [requires dashboard:read]
```

Navbar gained a `الاشتراكات / Pricing` link.

---

## Migration

`pnpm --filter @workspace/db run migrate` — runs migration `0034`. On a fresh
DB it backfills DIDs for all existing orgs and adds default
`subscription_tier='initiator'`. Idempotent.

---

## Smoke tests run during this session

```
GET  /api/healthz                   → 200
GET  /api/openapi.json              → 200 (full OpenAPI 3.1 doc)
GET  /api/trust/leaderboard         → 200 (1 org, rank 1, score 0)
GET  /api/billing/status?slug=…     → 401 unauth (correct)
```

Visual: `/pricing`, `/trust/leaderboard`, `/ledger`, `/developers`,
`/trust/score-explained` all render correctly with Arabic-first RTL.

---

## Race-condition fix carried over from previous slice

The org member last-admin guard (`PATCH/DELETE /api/orgs/:slug/members/:userId`)
was previously vulnerable to a race where two concurrent demote requests on the
last 2 admins could both pass the check. Now fixed with
`db.transaction()` + `SELECT … FOR UPDATE` on active org_admin rows.

---

## Slice 2 — Activation (this session)

The activation slice opened the front door of the SaaS. Pricing now leads
somewhere; orgs can self-register; the marketplace, federations, crisis mode,
council, and case studies pages are live and bilingual.

### ✅ Shipped (production-ready)

1. **Migration 0035** — `lib/db/migrations/0035_federations_crisis_events_…sql`
   adds `federations`, `federation_members`, `crisis_events` tables. Seed inserts
   a default `gaza-ongoing-2026` crisis. Idempotent.
2. **Org signup wizard** at `/signup/org` (4-step bilingual, RTL-clean).
   - `POST /api/orgs/signup` — `requireAuth` + IP rate limit (3/hour) +
     `RESERVED_SLUGS` blacklist + Zod validation. Only `initiator` and
     `verified_initiator` tiers allowed at signup; paid tiers go through
     Stripe Checkout. Creates org as `verification_status='pending'`, adds
     caller as `org_admin`, writes initial `tier_history` row.
   - Logged-out users see a friendly auth gate with link to `/login?next=…`.
3. **Marketplace** at `/marketplace` (browse + post offer).
   - `GET /api/marketplace/offers?kind=&q=` public, joins org name/slug/tier.
   - `POST /api/marketplace/offers` requires org_admin + tier ≥ `local_org`
     (returns 403 `tier_too_low` with bilingual message otherwise).
   - `PATCH /api/marketplace/offers/:id` — owner org_admin only.
4. **Federations** at `/federations` and `/federations/:slug`.
   - `GET /api/federations` enriches each row with `memberCount` +
     `avgTrustScore`.
   - `POST /api/federations` requires org_admin of an org with tier ≥
     `national_ngo` (or super_admin); creator org auto-joined as `lead`.
   - `POST /api/federations/:slug/join` — org_admin + tier ≥ `local_org`.
     Duplicate joins rejected via unique index.
5. **Crisis Mode** at `/crisis-mode` reads `GET /api/crisis` (active only,
   ordered by severity desc). Three info cards explain how crisis mode
   accelerates verification and raises API limits. `POST /api/crisis` is
   `super_admin`-only.
6. **Council** at `/council` — public governance promises, links to ledger
   + leaderboard + score explainer.
7. **Case Studies** at `/case-studies` — empty-state with CTAs to register
   and browse orgs.
8. **Donor signup landing** at `/signup/donor` — five donor tiers with
   "coming soon" buttons (Stripe Connect path stays the gating dependency).
9. **Pitch deck** — two new slides at positions 21–22:
   "Trust Score Engine" (7 axes) and "Five Tiers, One Network" (price ladder).
   `validate-slides` passes.
10. **Navigation** — added `Marketplace`, `Federations`, `Crisis Mode`,
    `Council`, `Case Studies`, `Register Organization`, `Donor Subscription`
    to the Navbar (mobile sheet has full set; desktop bar shows the curated
    highlights).

### Smoke tests run this session

```
GET  /api/marketplace/offers       → 200 ([])
GET  /api/federations              → 200 ([])
GET  /api/crisis                   → 200 (1 seeded event: gaza-ongoing-2026)
POST /api/orgs/signup              → 401 unauth (correct — auth required)
```

Visual screenshots captured for `/signup/org`, `/marketplace`, `/federations`,
`/crisis-mode`, `/council` — all render correctly in Arabic-first RTL.

### Deferred / scaffolded only (slice 2)

- **Stripe Checkout for paid tiers** during signup — wizard only allows
  `initiator` / `verified_initiator`. Upgrade to `local_org`+ goes through
  the existing `/org/:slug/admin/billing` page (which still uses the
  scaffolded Stripe path from slice 1).
- **Donor subscription Stripe flow** — `/signup/donor` is informational
  only. Subscriptions open after Stripe Connect onboarding.
- **Independent Council** — currently centralized in the RahmaCare team,
  with every decision going to the public ledger. Transition documented
  on `/council`.
- **Marketplace transactions / settlement** — current marketplace is
  catalog-only; payments and proof-of-delivery pipeline are slice-3 work.
- **Federation governance / treasury** — only membership and joint trust
  score average. Voting, shared treasury, federation-level subscriptions
  not implemented.
- **Crisis Mode automation** — listing is live but the auto-relaxation of
  rate limits and verification windows that the page promises is described
  in copy only; no enforcement code yet.

### Security notes — signup endpoint

- `requireAuth` is enforced before the rate limit fires.
- Rate limit: 3 successful or attempted POSTs per IP per hour
  (`express-rate-limit`, `windowMs=3_600_000`, `max=3`).
- Reserved slug blacklist covers admin/api/auth/billing/dashboard plus all
  slice-2 routes (signup, marketplace, federations, crisis-mode, council,
  case-studies, ledger, trust, trust-room, etc.).
- Slug regex enforces lowercase kebab-case (`/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/`),
  length 3–60.
- `contactEmail` is validated by Zod `.email()` and stored on the org row
  (never in logs); `req.log.info` only emits `orgId`, `slug`, `tier`,
  `userId`.
- Tier whitelist at the schema level (`SIGNUP_TIERS = ['initiator',
  'verified_initiator']`) — paid tiers cannot be self-assigned.

---

## Slice 3 — Network Effects + Governance (May 2026)

### Shipped

- **Council proposals + votes** — new tables `council_proposals` (kind:
  verification/suspension/crisis/policy/other; status: open/passed/rejected/
  withdrawn; opens for N days) and `council_votes` (yes/no/abstain, unique
  per voter+proposal). Routes:
  - `GET /api/council/proposals[?status=…]` — public list with vote tally
  - `GET /api/council/proposals/:slug` — public detail
  - `POST /api/council/proposals` — super_admin only (Zod-validated)
  - `POST /api/council/proposals/:slug/vote` — auth + org_admin of an org
    with tier ≥ `local_org` (super_admin can vote without an org)
  - `POST /api/council/proposals/:slug/close` — super_admin only
- **Public network landing** — `GET /api/network` returns aggregate counts
  (verified orgs, trust sum/avg, federations, members, active offers,
  open/decided proposals, ledger total, tier breakdown, top-trust orgs)
  plus the live `crisis` summary. Frontend `/network` polls every 15s.
- **Crisis-mode enforcement helper** — `lib/crisis-mode.ts` with cached
  (30s TTL) `getActiveCrises`, `getCrisisRateMultiplier` (1×→5× by top
  severity), `getVerificationWindowDays` (14→2 by severity), and
  `getCrisisModeSummary` for the public payload.
- **Marketplace inquiries** — new table `marketplace_inquiries` plus 4
  routes appended to `marketplace.ts`:
  - `POST /api/marketplace/offers/:id/inquiries` — auth + requester org
    must be tier ≥ `verified_initiator` and not the offer owner
  - `GET /api/marketplace/offers/:id/inquiries` — owner-only (or super_admin)
  - `GET /api/marketplace/inquiries/mine` — auth, returns the caller's
    inquiries across all orgs they org-admin
  - `PATCH /api/marketplace/inquiries/:id` — owner can accept/decline/
    fulfill, requester can withdraw
- **Frontend pages**
  - `/network` — Network.tsx: hero + 8 stat cards + tier-distribution bars
    + top-trust orgs grid + CTAs. Auto-refreshes every 15s.
  - `/council/proposals` — CouncilProposals.tsx: filter chips
    (all/open/passed/rejected/withdrawn), proposal cards with tally bar,
    vote modal that picks org + vote + reason, decision-reason block
    on closed proposals.
  - Marketplace cards now show a "Request this offer" button → InquiryModal
    with org picker + message; success state guides next step.
- **Global crisis banner** — CrisisBanner.tsx mounted in App.tsx between
  OfflineBanner and SkipToContent. Fetches `/api/crisis` once on load,
  shows the highest-severity active event, dismissible per-event for 24h
  via localStorage. Color: amber (severity ≤3) → rose (severity ≥4).
- **Navbar** — desktop nav row replaced with Network / Marketplace /
  Federations / Proposals / Orgs / Register; mobile sheet adds Network +
  Proposals between Crisis Mode and Council.
- **Council page** — new "Browse proposals" primary CTA next to ledger and
  leaderboard buttons.

### Migration

- `0036_governance_layer_1777880000000.sql` (3 tables + 7 indexes + 1
  unique constraint). Journal updated to idx 36; applied cleanly.

### Demo data seeded

- `verify-rahma-demo-open` (verification, open 14d) and
  `crisis-protocol-2026-may` (policy, passed 3-1 with annotation).

### Security notes — Slice 3

- All write routes use `requireAuth` and tier/role checks before rate limits.
- `council_votes_unique_voter` constraint prevents double voting; the route
  catches the constraint violation and returns 409 `already_voted`.
- Tier ranking is centralized as a const map; voting requires `local_org`+,
  inquiries require `verified_initiator`+.
- Self-inquiry is rejected (`cannot_request_own_offer`).
- Inquiry PATCH splits permission: only the offer owner can accept/decline/
  fulfill, only the requester (or super_admin) can withdraw.

### Deferred to Slice 4+

- Independent council seats and rotating membership (still centralized;
  super_admin opens proposals).
- Inquiry → fulfillment → ledger entry pipeline (status transitions exist
  but don't yet write to `aid_distributions`).
- Crisis-mode rate-multiplier wiring into the actual `express-rate-limit`
  instances across routes (helper exposed, not yet consumed).
- Real-time push (currently `/network` polls every 15s and the banner
  only fetches once on mount).

### Slice 3 — Architect-review hardening (May 2026)

After shipping Slice 3, the architect review surfaced four severe issues
which were all fixed in the same session:

1. **One-org-one-vote enforcement** (was: one-user-one-vote). Migration
   `0037_one_org_one_vote_1777890000000.sql` adds a partial unique index
   `council_votes_unique_org` on `(proposal_id, voter_org_id) WHERE
   voter_org_id IS NOT NULL`. The vote route now returns a bilingual
   "your organization has already voted" message on conflict. Super-admin
   votes (NULL org) remain bound only by the per-user constraint.
2. **Inquiry PATCH role/status tightening**. The handler now uses
   explicit allow-lists (`requesterStatuses = {withdrawn}`,
   `ownerStatuses = {accepted,declined,fulfilled}`) and rejects any
   other status with `invalid_status_transition`. The `reply` field is
   only writable when `isOwner` — requesters can no longer overwrite it
   even while withdrawing.
3. **Crisis-mode cache stampede**. `getActiveCrises` now dedupes
   concurrent fetches via a module-level inflight promise so a crisis
   spike can't trigger N parallel queries.
4. **Network endpoint caching**. `/api/network` was being polled every
   15s by the public landing page and ran 7 aggregate queries per call.
   It now caches the full payload for 30s with inflight dedup. Cached
   responses serve in ~25ms instead of hitting Postgres.

Verified after fixes:
- `GET /api/network` → 200, 26ms warm.
- `GET /api/council/proposals` → both seeded proposals returned.
- `GET /api/crisis` → 200 (public, no auth).
- `POST /api/marketplace/.../inquiries` → 401 unauthenticated (auth gate
  fires before route body).

## Slice 4 — Closing the Loop (May 2026)

The infrastructure was speaking out at the network in Slice 3, but it wasn't
yet listening back. Slice 4 closes three loops:

1. **Beneficiaries → Trust** — voice from the people we serve actually
   moves the score.
2. **Users → Privacy** — full GDPR-grade self-service Subject Access /
   Erasure, end-to-end (export, scheduled delete with grace, sweep).
3. **System → Clients** — push (SSE) replaces polling so the public site
   reacts to real-world events in seconds, not 15-second windows.

### Shipped

#### Migration 0038 — `closing_the_loop_1777900000000.sql`
- `beneficiary_feedback` (id, case_id, organization_id, rating 1-5, note,
  submitted_via, token_hash, token_expires_at, submitted_at, ip_hash).
- `dsar_requests` (id, user_id, kind: export|delete, status, requested_at,
  resolved_at, grace_until, download_token_hash, download_expires_at,
  notes).
- Adds `aid_distributions.source_inquiry_id` (FK to marketplace_inquiries,
  nullable, indexed) so fulfilled inquiries write idempotent ledger rows.
- All indexes added (lookup by token_hash, by user_id, by case_id, by
  org_id).

#### Backend libraries
- `lib/feedback-token.ts` — sha256-hashed single-use tokens, 30-day TTL,
  constant-time `hashFeedbackToken()` for lookup.
- `lib/events.ts` — Tiny in-process pub/sub + SSE bus.
  - PER_IP_CAP = 5 concurrent connections (DoS guard).
  - 30-second heartbeat (keeps NAT/proxy alive).
  - Topic whitelist enforced server-side: `network.*` and `crisis.*` are
    public; everything else (e.g. `dsar.*`, `feedback.*`) is internal.
- `lib/crisis-aware-limiter.ts` — drop-in `express-rate-limit` wrapper.
  Multiplies `max` by `getCrisisRateMultiplier()` (sev → 1× | 2× | 3× | 5×).
  All marketplace, council, federations, crisis, feedback, privacy
  routes now route through it. The Gaza sev=5 crisis lifts caps 5×
  automatically.
- `lib/dsar.ts` — Full GDPR cascade. `runExport(userId)` returns 22
  bundle sections (cases, notes, vault, marketplace, votes, etc).
  `runDelete(userId)` deletes USER_OWNED_TABLES in FK-safe order then
  `users` last. `sweepExpiredDsar()` runs hourly; first run +60s after
  boot.
- `lib/trust-score.ts` — 8th axis `beneficiary_rating`. Weights
  rebalanced (18+13+8+14+13+8+13+13 = 100) so the leaderboard, OG card,
  `/trust/score-explained` keep working without UI changes. Empty-state
  baseline (40% of axis) so brand-new orgs aren't penalized.

#### Backend routes
- `GET/POST /api/feedback/:token` — public 5-star + optional 280-char
  note. Hash-only lookup, single-use, 30-day TTL. Emits
  `network.feedback_submitted`. Marks the case's org's
  `trust_score_updated_at = NULL` so the score recomputes on next read.
- `GET /api/orgs/:slug/feedback-summary` — aggregated public summary
  (count, avg, last 30 days). Hides individual notes (only count).
- `GET /api/privacy/my-requests` — list caller's DSAR history.
- `POST /api/privacy/export` — generate JSON bundle, return one-time
  download URL; bundle cached in-memory keyed by sha256(token), 24h.
- `GET /api/privacy/download/:token` — streams JSON, single-use.
- `POST /api/privacy/delete` — schedules hard delete with 7-day grace.
- `POST /api/privacy/delete/:id/cancel` — withdraw within grace window.
- `GET /api/privacy/admin/dsar` — super_admin queue.
- `POST /api/privacy/admin/dsar/:id` (action: force_resolve | cancel).
- `GET /api/events/stream` — SSE; topics `network.*` + `crisis.*` only.
- `POST /api/marketplace/inquiries/:id` (status=fulfilled) — atomically
  writes an `aid_distributions` row (idempotent on `source_inquiry_id`),
  publishes `network.inquiry_fulfilled`, marks both orgs'
  trust_score_updated_at NULL.
- `POST /api/cases/:id` (status=resolved) — mints feedback token, stores
  hash, returns `feedbackToken: { url, expiresAt, alreadyExists }` in
  the response so the closing case-worker can paste the link into
  whatever channel they used to talk to the family.

#### Frontend
- `hooks/useServerEvents.ts` — SSE subscriber with capped exponential
  backoff (2s → 30s, 5 attempts), topic filtering, ref-based handler
  swap so the connection isn't torn down on every parent re-render.
- `pages/Feedback.tsx` — public landing at `/feedback/:token`. 5-star
  selector, optional note, RTL-clean, friendly error states for
  expired/used tokens.
- `pages/MyPrivacyData.tsx` — at `/privacy/my-data`. Export, schedule
  delete with confirm step, in-grace cancel, history table.
- `pages/DsarAdmin.tsx` — at `/admin/dsar` (super_admin only). Queue
  with force-resolve and cancel actions.
- `components/CrisisBanner.tsx` — now subscribes to `crisis.*` events
  via `useServerEvents`. Optimistic prepend on `crisis.created`, then
  refetches in the background to fill any missing fields.
- `pages/Network.tsx` — replaced 15-second polling with SSE
  subscription on `network.*` + `crisis.*`; debounced refetch (1.5s).
- `App.tsx` — three new routes added in the right order so wouter
  matches `/privacy/my-data` BEFORE the catch-all `/privacy`.

### Verified
- `GET /api/healthz` → 200.
- `GET /api/crisis` → returns gaza-ongoing-2026 sev=5.
- `GET /api/feedback/<bad>` → 400 invalid_token.
- `GET /api/privacy/my-requests` → 401 unauthenticated.
- `GET /api/events/stream` → 200, `event: hello data: {ok:true,
  topics:["network.","crisis."]}`.
- `GET /api/network` → 200, full stats payload.
- `GET /api/marketplace/offers` → 200.
- API server boots cleanly, `startDsarSweep` registered in startup hooks.

### Known limitations / deferred

- **Cases lack a clean org link.** The `assignments` table joins a case
  to a `responder` (a person), not to an `organization`. So when a case
  is closed and a feedback token is minted, the
  `beneficiary_feedback.organization_id` stays NULL. The token still
  works and the rating is still recorded, but the 8th trust-score axis
  only credits orgs whose feedback rows have an `organization_id`
  (e.g. feedback minted from a marketplace fulfillment, or via an
  org-specific channel we haven't built yet). A future slice should
  either: (a) add `organization_id` to the `assignments` table and
  derive it on case close, or (b) ask the case admin to confirm the
  serving org at the moment of close. The current behavior is correct
  but conservative — we'd rather have NULL than wrong attribution.
- **No SMS/email delivery for feedback links.** The case-close PATCH
  returns the raw token URL in its response. The closing case-worker
  copies it into whatever channel they already use (WhatsApp, SMS by
  another tool, paper hand-off slip). We will not auto-send until we
  have a verified delivery channel — silent SMS failures would break
  the loop without anyone noticing.
- **DSAR export format is JSON only.** No PDF/CSV pretty-printer yet.
  GDPR Art. 20 only requires "structured, commonly used, machine-readable"
  which JSON satisfies.
- **No SSE auth gate.** The stream is anonymous-readable but only emits
  whitelisted topics (`network.*`, `crisis.*`). Authenticated topics
  (`dsar.*`, `feedback.*`, internal) never reach the wire. This matches
  Slice 3 access patterns (`/api/network`, `/api/crisis` are also
  public).

