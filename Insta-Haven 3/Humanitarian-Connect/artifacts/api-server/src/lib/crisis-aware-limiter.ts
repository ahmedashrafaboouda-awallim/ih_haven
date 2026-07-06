import rateLimit, { type RateLimitRequestHandler, type Options } from "express-rate-limit";
import { getCrisisRateMultiplier } from "./crisis-mode.js";
import { logger } from "./logger.js";

// ---------------------------------------------------------------------------
// During crisis mode, write-rate ceilings are scaled by the active multiplier
// so first responders aren't throttled at the worst possible moment. The
// helper relies on `crisis-mode.ts`'s 30-second cache + inflight dedup, so the
// per-request cost is one in-process map lookup.
//
// Always sets the `X-Crisis-Mode-Multiplier` header so partner orgs and the
// /developers page can show callers exactly what ceiling they're getting.
// ---------------------------------------------------------------------------

interface LimiterOptions extends Partial<Options> {
  baseMax: number;
}

export function crisisAwareLimiter(opts: LimiterOptions): RateLimitRequestHandler {
  const { baseMax, windowMs = 60_000, ...rest } = opts;
  return rateLimit({
    windowMs,
    standardHeaders: true,
    legacyHeaders: false,
    ...rest,
    max: async (_req, res) => {
      try {
        const m = await getCrisisRateMultiplier();
        res.setHeader("X-Crisis-Mode-Multiplier", String(m));
        return baseMax * m;
      } catch (err) {
        logger.warn({ err }, "crisis multiplier lookup failed; defaulting to 1×");
        res.setHeader("X-Crisis-Mode-Multiplier", "1");
        return baseMax;
      }
    },
  });
}
