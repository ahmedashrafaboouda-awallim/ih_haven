import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import rateLimit, { type Store } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import cookieParser from "cookie-parser";
import router from "./routes/index.js";
import { wellKnownRouter } from "./routes/ledger.js";
import { logger } from "./lib/logger.js";
import { getRedis } from "./lib/cache.js";
import { db, organizationsTable, orgApiKeysTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const app: Express = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(cookieParser());

// Dynamic CSP Frame-Ancestors Middleware
app.use(async (req, res, next) => {
  const originHeader = req.headers.origin || req.headers.referer;
  let authorizedOrigin = "";
  if (originHeader && typeof originHeader === "string") {
    try {
      const url = new URL(originHeader);
      const origin = url.origin;
      const allowed = await isDomainAuthorized(origin);
      if (allowed) {
        authorizedOrigin = origin;
      }
    } catch {
      // ignore
    }
  }

  // Intercept headers to inject dynamic frame-ancestors
  const originalSetHeader = res.setHeader;
  res.setHeader = function (name: string, value: any) {
    if (name.toLowerCase() === "content-security-policy" && typeof value === "string") {
      const replacement = authorizedOrigin 
        ? `frame-ancestors 'self' ${authorizedOrigin}` 
        : "frame-ancestors 'self'";
      value = value.replace(/frame-ancestors 'none'/g, replacement);
    }
    return originalSetHeader.apply(this, [name, value]);
  };
  
  next();
});

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "default-src": ["'self'"],
        "img-src": ["'self'", "data:", "blob:", "https:"],
        "script-src": ["'self'"],
        "style-src": ["'self'", "'unsafe-inline'"],
        "connect-src": ["'self'", "https:", "wss:"],
        "frame-ancestors": ["'none'"],
        "object-src": ["'none'"],
        "base-uri": ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    hsts:
      process.env.NODE_ENV === "production"
        ? { maxAge: 60 * 60 * 24 * 365, includeSubDomains: true, preload: false }
        : false,
  }),
);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        // SECURITY: feedback + DSAR download tokens travel in the URL path.
        // Strip them so live bearer secrets never land in pino logs.
        const rawPath = req.url?.split("?")[0] ?? "";
        const safePath = rawPath
          .replace(/(\/api\/feedback)\/[^/]+/, "$1/[REDACTED]")
          .replace(/(\/api\/privacy\/download)\/[^/]+/, "$1/[REDACTED]")
          // Invitation preview routes carry a bearer in the path on
          // both /api/invitations/by-token/:t and the org-scoped form
          // /api/orgs/<slug>/invitations/by-token/:t.
          .replace(/(\/invitations\/by-token)\/[^/]+/, "$1/[REDACTED]")
          // Family-bridge sessionToken is the client's opaque polling
          // capability for /api/family-bridge/poll/:sessionToken and
          // DELETE /api/family-bridge/:sessionToken.
          .replace(/(\/api\/family-bridge\/poll)\/[^/]+/, "$1/[REDACTED]")
          .replace(/(\/api\/family-bridge)\/(?!poll\b|sessions\b|create\b|reply\b|admin\b)[^/]+/, "$1/[REDACTED]");
        return {
          id: req.id,
          method: req.method,
          url: safePath,
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

const ALLOWED_ORIGINS = (() => {
  if (process.env.NODE_ENV === "production") {
    const raw = process.env["CORS_ALLOWED_ORIGINS"] || "";
    const explicit = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (process.env["REPL_SLUG"]) {
      explicit.push(`https://${process.env["REPL_SLUG"]}.replit.app`);
    }
    if (process.env["REPLIT_DEV_DOMAIN"]) {
      explicit.push(`https://${process.env["REPLIT_DEV_DOMAIN"]}`);
    }
    return explicit.length > 0 ? explicit : undefined;
  }
  return undefined;
})();

const domainCache = new Map<string, { value: boolean; expiresAt: number }>();

function cacheGet(key: string): boolean | undefined {
  const entry = domainCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    domainCache.delete(key);
    return undefined;
  }
  return entry.value;
}

function cacheSet(key: string, value: boolean, ttlMs: number = 300_000) {
  domainCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

async function isDomainAuthorized(origin: string): Promise<boolean> {
  const cleanOrigin = origin.toLowerCase().trim();
  
  if (!cleanOrigin.startsWith("http://") && !cleanOrigin.startsWith("https://")) {
    return false;
  }

  const cached = cacheGet(cleanOrigin);
  if (cached !== undefined) return cached;

  try {
    const [org] = await db
      .select({ websiteUrl: organizationsTable.websiteUrl })
      .from(organizationsTable)
      .where(eq(organizationsTable.websiteUrl, cleanOrigin))
      .limit(1);

    if (org) {
      cacheSet(cleanOrigin, true);
      return true;
    }

    const activeKeys = await db
      .select({ whitelistedDomains: orgApiKeysTable.whitelistedDomains })
      .from(orgApiKeysTable)
      .where(eq(orgApiKeysTable.isActive, true));

    for (const k of activeKeys) {
      const domains = k.whitelistedDomains as string[] | null;
      if (domains && Array.isArray(domains)) {
        if (domains.map((d) => d.toLowerCase().trim()).includes(cleanOrigin)) {
          cacheSet(cleanOrigin, true);
          return true;
        }
      }
    }

    cacheSet(cleanOrigin, false);
    return false;
  } catch (err) {
    logger.error({ err }, "Error authorizing origin");
    return false;
  }
}

const corsOriginResolver = async (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
  if (!origin) {
    return callback(null, true);
  }
  
  if (
    process.env.NODE_ENV !== "production" &&
    (origin.startsWith("http://localhost") || origin.startsWith("http://127.0.0.1"))
  ) {
    return callback(null, true);
  }

  if (ALLOWED_ORIGINS && ALLOWED_ORIGINS.includes(origin)) {
    return callback(null, true);
  }

  const authorized = await isDomainAuthorized(origin);
  if (authorized) {
    callback(null, true);
  } else {
    callback(new Error("Not allowed by CORS"));
  }
};

if (process.env.NODE_ENV === "production" && !ALLOWED_ORIGINS) {
  logger.error(
    "CORS hardening: production NODE_ENV with no allowlist (CORS_ALLOWED_ORIGINS unset and REPL_SLUG/REPLIT_DEV_DOMAIN not detected). Cross-origin requests will be denied. Set CORS_ALLOWED_ORIGINS to your production domain(s).",
  );
}

app.use(
  cors({
    origin: corsOriginResolver,
    credentials: true,
  }),
);

import { rawBodyCapture as stripeRawBodyCapture } from "./routes/billing.js";

// Stripe donation webhook needs the RAW request body for signature
// verification (HMAC over the exact bytes). Mount express.raw on this one
// path BEFORE express.json so the JSON parser never consumes/re-encodes it.
// The giving router reads req.body as a Buffer there. (The billing webhook at
// /api/billing/webhooks/stripe uses its own manual raw-body reader instead.)
app.use("/api/giving/webhook", express.raw({ type: "*/*", limit: "1mb" }));

app.use(express.json({ limit: "1mb", verify: stripeRawBodyCapture }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

const RATE_LIMIT_MESSAGE = {
  error: "Too Many Requests",
  messageEn: "Too many requests. Please wait and try again.",
  messageAr: "طَلَبات كَثيرة جِدًّا. اِنتَظِر قَليلًا ثُمَّ حاوِل مُجَدَّدًا.",
};

// Wrap a store so a Redis error NEVER fails the request. If Redis is
// unreachable, express-rate-limit would otherwise propagate the store rejection
// and 500 every /api call — worse than the thing rate limiting protects against.
// We fail OPEN instead: a failed increment reports 0 hits (request allowed), and
// best-effort ops swallow errors. Availability > strict limiting during an outage.
function failOpen(inner: Store, label: string): Store {
  return {
    init: inner.init?.bind(inner),
    localKeys: inner.localKeys,
    prefix: inner.prefix,
    async increment(key) {
      try {
        return await inner.increment(key);
      } catch (err) {
        logger.warn({ err: (err as Error)?.message, label }, "[rate-limit] store error — failing open");
        return { totalHits: 0, resetTime: undefined };
      }
    },
    async decrement(key) {
      try {
        await inner.decrement(key);
      } catch {
        /* best-effort */
      }
    },
    async resetKey(key) {
      try {
        await inner.resetKey(key);
      } catch {
        /* best-effort */
      }
    },
    async resetAll() {
      try {
        await inner.resetAll?.();
      } catch {
        /* best-effort */
      }
    },
    async get(key) {
      try {
        return await inner.get?.(key);
      } catch {
        return undefined;
      }
    },
  };
}

// Rate-limit store. When REDIS_URL is set, counters live in the SHARED Redis so
// the limit is enforced across the whole autoscaled fleet instead of per
// instance (per-instance in-memory counters effectively multiply the real limit
// by the instance count). Without Redis we return undefined so express-rate-limit
// falls back to its default in-process MemoryStore (unchanged single-instance
// behaviour + the test suite needs no Redis).
function rateLimitStore(prefix: string): Store | undefined {
  const redis = getRedis();
  if (!redis) return undefined;
  const store = new RedisStore({
    // Bridge express-rate-limit's command interface onto ioredis. The first arg
    // is the command name; ioredis.call requires it explicitly (>=1 arg). The
    // reply is cast to satisfy rate-limit-redis's RedisReply return type.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    sendCommand: (...args: string[]): Promise<any> =>
      redis.call(args[0]!, ...args.slice(1)) as Promise<any>,
    prefix,
  });
  return failOpen(store, prefix);
}

const baseLimiter = rateLimit({
  windowMs: 60_000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999999 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: RATE_LIMIT_MESSAGE,
  store: rateLimitStore("rl:base:"),
});

const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999999 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: RATE_LIMIT_MESSAGE,
  store: rateLimitStore("rl:write:"),
});

app.use("/api", baseLimiter);

const WRITE_GUARDED_PREFIXES = [
  "/api/cases",
  // Defense-in-depth rate limit on the civil-registry write/recover routes
  // (enumeration / junk-row flooding). NOTE: this does NOT fix the open
  // auth/authz gap on that router — see audit ranks 1-3, pending redesign.
  "/api/civil-registry",
  "/api/medical-evacuations",
  "/api/reunification",
  "/api/letters",
  "/api/voices",
  "/api/appeals",
  "/api/family-sponsorships",
  "/api/shelters",
  "/api/personal-needs",
  "/api/volunteer-shifts",
  "/api/bridges",
  "/api/incidents",
  "/api/eyewitness",
  "/api/aid-distributions",
  "/api/mental-health",
];

app.use((req, res, next) => {
  if (req.method !== "POST" && req.method !== "PUT" && req.method !== "PATCH" && req.method !== "DELETE") {
    return next();
  }
  const matched = WRITE_GUARDED_PREFIXES.some((p) => req.path.startsWith(p));
  if (matched) {
    writeLimiter(req, res, next);
    return;
  }
  next();
});

// Public ledger key discovery. We mount /api/.well-known BEFORE the
// catch-all /api router so the dev preview's path-based proxy (only
// /api routes here) can reach it without falling through to /api's
// 404. In production, where everything is on one domain, /.well-known
// also resolves to the same handler.
app.use("/api/.well-known", wellKnownRouter);
app.use("/.well-known", wellKnownRouter);
app.use("/api", router);

app.use((_req, res) => {
  res.status(404).json({ error: "Not Found", message: "Endpoint not found" });
});

export default app;
