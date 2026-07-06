# Load testing (k6)

Pre-launch load tests for the RahmaCare API. They validate that the Wave 1–3
hardening (indexes, shared cache, rate limiting, background queue) holds up under
concurrency toward the 2M target.

## Install

```
brew install k6      # macOS
# or see https://k6.io/docs/get-started/installation/
```

## Scenarios

| Script | What it hits | Safe to run against |
|---|---|---|
| `smoke.js` | 4 public reads, 5 VUs / 20s | anywhere (read-only) — CI guard |
| `public-read.js` | the CDN/cache-eligible public GETs | anywhere (read-only) |
| `submit-case.js` | `POST /api/cases` (beneficiary submission) | **staging only — creates rows** |

## Run

```
# read scenario against staging, ramp to 500 VUs
k6 run -e BASE_URL=https://staging.example.com -e PEAK_VUS=500 public-read.js

# write scenario — STAGING ONLY (creates real case rows)
k6 run -e BASE_URL=https://staging.example.com -e PEAK_VUS=100 submit-case.js

# CI smoke against a local server
k6 run -e BASE_URL=http://localhost:5001 smoke.js
```

Env knobs: `BASE_URL`, `PEAK_VUS`, `RAMP`, `HOLD`, `SMOKE_VUS`, `SMOKE_DURATION`.

## Thresholds (launch gates)

Defined in `config.js`; the run FAILS (non-zero exit) if breached:
- `http_req_failed` < 1% (read) / < 5% (smoke)
- `http_req_duration` p95 < 800ms, p99 < 2000ms

Tune these against real staging numbers before treating them as gospel.

## Reading results → what to tune

- **p99 climbs / errors at moderate VUs on reads** → confirm `REDIS_URL` is set
  (shared cache) and a CDN fronts the `public, max-age=*` GETs; check the
  decision-map / `trust/metrics` cache hit-rate. See `docs/caching-and-cdn.md`.
- **DB connection saturation / `too many clients`** → raise `PG_POOL_MAX` per
  instance, but keep `instances × PG_POOL_MAX` under the DB tier's
  `max_connections`.
- **Slow specific endpoints** → `EXPLAIN` the query on staging; confirm the
  Wave-1 indexes are used (migration `0076`).
- **429s on `submit-case`** → the per-endpoint write limiter (expected). With
  `REDIS_URL` set the limit is shared across instances; measure raw throughput
  by raising the limit on the staging box, not by removing it.
- **Email/notification latency spikes under write load** → confirm the worker is
  running so admin fan-outs are enqueued off-request (`docs/background-jobs-and-worker.md`).

## ⚠️ Per-route rate limiters throttle load tests

Several public endpoints carry their OWN limiter (e.g. `trust` `publicLimiter`
120/min, the sitrep and decision-map limiters, crisis-aware limiters). These do
**NOT** honour `DISABLE_RATE_LIMIT` (only the global `baseLimiter`/`writeLimiter`
do). So even a modest local burst returns lots of `429` — that is the limiter
working, not an endpoint failure. For a real **capacity** measurement on staging,
raise those per-route limits (or add a test bypass) so you measure the app/DB,
not the limiter. `smoke.js` treats 429 as healthy for exactly this reason.

## Note

No managed staging environment ships with this repo, so the write scenario has
not been executed here — run it against your staging deploy. `smoke.js` and
`public-read.js` were validated locally against `node dist/index.mjs` (endpoints
return 200 when not throttled; p95 ~35ms on an empty dev DB).
