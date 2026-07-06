# Threat Model

## Project Overview

RahmaCare is a pnpm monorepo for a humanitarian aid coordination platform. Production traffic is served by an Express 5 API (`artifacts/api-server/src/index.ts`, `artifacts/api-server/src/app.ts`) and a React/Vite frontend (`artifacts/rahma-care/src/main.tsx`) backed by PostgreSQL/Drizzle (`lib/db`). Users include unauthenticated public visitors, applicants, staff, partner organizations, and administrators. The platform handles aid requests, case tracking, identity/verification workflows, document uploads, public storytelling surfaces, operational dashboards, email notifications, AI-assisted staff tools, push notifications, and signed object-storage flows.

This threat model assumes:
- only production-reachable code is in scope;
- `NODE_ENV` is `production` in deployed environments;
- Replit provides TLS for client↔server transport;
- `artifacts/mockup-sandbox` is dev-only and should be ignored unless production reachability is later demonstrated.

## Assets

- **User accounts and active sessions** — bearer tokens, password hashes, lockout state, role assignments, email-change tokens, and notification preferences. Compromise enables impersonation and privilege abuse.
- **Sensitive humanitarian case data** — aid requests, case notes, verification state, assignments, reunification information, medical-evacuation records, incidents, and personal needs. This data can contain highly sensitive personal and operational information.
- **Private uploaded documents and media** — verification documents, vault documents, voice/martyr uploads, and other signed object-storage content. Unauthorized read/write access would expose PII or allow tampering with evidence.
- **Administrative and audit data** — diagnostics history, audit logs, user-management actions, reviewer decisions, email-delivery history, and moderation metadata. This data supports accountability and should not be forgeable or broadly exposed.
- **Application secrets and privileged integrations** — database credentials, `SESSION_SECRET`, object-storage configuration, SendGrid/AI provider keys, VAPID keys, and any deployment salts used for recovery/privacy features.
- **Public trust surfaces** — public statistics, public feeds, trust-room/decision-map snapshots, and OG/public content endpoints. These must not leak protected back-office data or enable content injection.

## Trust Boundaries

- **Browser / API boundary** — every frontend request crosses from an untrusted client into the Express API. All request bodies, query parameters, headers, and uploaded metadata are attacker-controlled.
- **API / PostgreSQL boundary** — the API server has broad database access. Any injection or broken authorization at the route layer can become broad data compromise.
- **API / Object storage boundary** — the server issues signed upload/download URLs and stores object references. Mistakes here can expose private files or allow unauthorized overwrite/deletion.
- **Public / authenticated / admin boundary** — the app has a large unauthenticated public surface plus staff/admin dashboards. These boundaries must be enforced server-side, not just in React.
- **API / external service boundary** — the backend calls email providers, AI providers, push infrastructure, Google/object-storage services, and may probe remote URLs. User-controlled data crossing this boundary creates SSRF, exfiltration, and integrity risks.
- **Production / dev-only boundary** — mockups, scripts, seeds, tests, and experimental artifacts exist in the repo but are generally out of scope unless they are wired into production entry points.

## Scan Anchors

- **Production entry points:** `artifacts/api-server/src/index.ts`, `artifacts/api-server/src/app.ts`, `artifacts/api-server/src/routes/**`, `artifacts/rahma-care/src/main.tsx`, `artifacts/rahma-care/src/App.tsx`.
- **Highest-risk server code:** `artifacts/api-server/src/routes/auth.ts`, `users.ts`, `vault.ts`, `storage.ts`, `diagnostics.ts`, `ai-assistant.ts`, `medical-*.ts`, `reunification*.ts`, plus `artifacts/api-server/src/lib/auth.ts`, `rbac.ts`, `objectStorage.ts`, `verification-docs.ts`, `notifications.ts`.
- **Public surfaces:** `cases`, `case-events`, `public-stats`, `locations`, `martyrs`, `reunification`, `medical-bridge`, `trust-room`, `decision-map`, `sitrep`, `daily-briefs`, `letters`, `voices`, `bridges`, `vault`, `storage`, `og`.
- **Authenticated/admin surfaces:** `auth/me`, `dashboard`, `users`, `audit`, `diagnostics`, admin queue/review endpoints, AI assistant, write paths on operational modules, and signed object/document management flows.
- **Usually dev-only / lower-priority:** `artifacts/mockup-sandbox/**`, `scripts/**`, tests, seed/bootstrap utilities, and documentation unless referenced by production code.

## Validated Recurring Risk Anchors

- `artifacts/api-server/src/routes/users.ts` contains a bespoke `/registration-stream` auth path mounted before `router.use(requireAuth)`. Future scans should compare any pre-middleware route against forced-password-change enforcement and alternate token transport rules.
- Partner approval in `artifacts/api-server/src/routes/users.ts` promotes most approved partners to `org_admin`, and `artifacts/api-server/src/lib/rbac.ts` currently gives `org_admin` global `audit:read`, `dashboard:read`, `diagnostics:read`, and `diagnostics:write`. Future scans should treat every `org_admin`-reachable route as potentially cross-tenant unless scoping is explicit in the handler.
- `artifacts/api-server/src/routes/vault.ts` uses caller-supplied `trackingCode` values as recovery handles across multiple rows. Treat all shared tracking-code or recovery-code workflows as authorization-sensitive even when they are not authenticated.
- `artifacts/api-server/src/lib/verification-docs.ts` performs server-side URL fetches for user-supplied verification-document references. Any feature that accepts remote URLs should be reviewed for SSRF and redirect-based trust-boundary crossing.
- `artifacts/api-server/src/routes/martyr-voices.ts` and `artifacts/api-server/src/routes/volunteer-shifts.ts` expose publish/modify flows where UI intent does not equal server enforcement. Future scans should check object ownership and creator-role enforcement on content/media workflows, not just authentication.
- `artifacts/api-server/src/routes/cases.ts` and the `artifacts/api-server/src/lib/ai-*.ts` helpers send case data to an external Anthropic-compatible provider. `ai-auditor-summary.ts` has a `scrubPii()` control, but several other AI helpers do not. Future scans should compare every AI integration against that minimization baseline.
- `artifacts/api-server/src/lib/id.ts` generates public case tracking identifiers as `RC-<year>-<5 digits>`. Any endpoint keyed by those IDs should be treated as enumeration-sensitive rather than secrecy-preserving.

## Threat Categories

### Spoofing

The platform uses database-backed bearer sessions with role-based access control. The API must validate the bearer token on every protected request, reject expired or revoked sessions, and avoid alternate token transport mechanisms that leak credentials through logs, URLs, or browser history. Email-change, password-reset, and streaming/admin endpoints must not create weaker authentication paths than the main API.

### Tampering

Many public and staff workflows accept attacker-controlled bodies that drive case creation, moderation, uploads, document recovery, public stories, and operational records. The server must validate input shape, size, and ownership server-side; signed upload/download flows must bind writes and reads to the intended actor or recovery secret; and clients must never be able to alter privileged fields, moderation state, or another user’s records by guessing identifiers or reusing shared recovery handles.

### Repudiation

Administrative actions such as user approval, password resets, migration-failure resolution, moderation decisions, and document review acknowledgements need reliable audit trails. Sensitive state changes must record the acting user and time, and endpoints must not allow silent changes that bypass these logs.

### Information Disclosure

This codebase stores humanitarian case data, private documents, contact details, and operational metadata. The API must scope every read to the correct user/role, avoid public enumeration through trackers or recovery flows, keep secrets and tokens out of URLs/logs, and ensure public endpoints only return explicitly public fields. Signed URLs, diagnostics responses, verification documents, and AI-related features are especially sensitive because they can expose high-impact data in a single mistake.

### Denial of Service

The public surface includes multiple unauthenticated write endpoints, document uploads, AI-assisted features, and dynamic image/report generation. Production must enforce practical request-size limits, route-level rate limiting, and timeouts on external calls so attackers cannot exhaust CPU, storage, outbound quota, or staff-facing services.

### Elevation of Privilege

The app has meaningful separation between public users, applicants, staff, reviewers, org admins, and super admins. Every route that reads or mutates protected data must enforce ownership or permission checks on the server. Broken access control, IDOR, recovery-code takeover, insecure signed-URL issuance, or server-side fetch abuse could turn a low-privilege or unauthenticated actor into a reader/writer of privileged data.
