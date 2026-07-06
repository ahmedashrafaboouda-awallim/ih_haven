/**
 * Outbound SSRF egress protection for server-side fetches of org-supplied
 * URLs (currently: outgoing webhook delivery in lib/webhooks.ts).
 *
 * Threat: an org admin can register a webhook whose URL points at a private,
 * loopback, link-local, CGNAT, or cloud-metadata address. The server fetches
 * it from inside the trust boundary, and (before this guard) reflected the
 * response back through the webhook-logs endpoint — a reflected-SSRF /
 * cloud-metadata credential-theft primitive.
 *
 * Two layers protect against this:
 *  - A best-effort *static* check (`isStaticallyBlockedWebhookUrl`) enforced at
 *    write time (org-management webhook create/update) so an obviously-internal
 *    URL is refused with a clean validation error.
 *  - An authoritative *runtime* path. `assertOutboundUrlAllowed` resolves the
 *    hostname via DNS and rejects blocked addresses; `sendPinnedRequest` goes
 *    further by resolving ONCE and connecting to that exact validated IP. The
 *    latter is what webhook delivery uses, because a separate allow-check
 *    followed by a `fetch(url)` leaves a DNS-rebinding TOCTOU: undici/global
 *    fetch re-resolves the name independently and could land on a private /
 *    cloud-metadata address (169.254.169.254). Pinning the connection to the
 *    already-validated IP — while preserving the original Host header + TLS SNI
 *    — eliminates that window.
 *
 * NOTE (accepted trade-off, user-flagged): tenants using internal / self-hosted
 * webhook receivers on private ranges are intentionally blocked.
 */

import dns from "node:dns";
import net from "node:net";
import http from "node:http";
import https from "node:https";

/** Error thrown by the runtime guard when a target resolves to a blocked address. */
export class BlockedUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BlockedUrlError";
  }
}

/**
 * Parse an IPv4 dotted-quad into its 32-bit unsigned integer value, or null if
 * it is not a valid IPv4 literal.
 */
function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value >>> 0;
}

/**
 * True when an IPv4 address (dotted-quad) falls in a private/loopback/
 * link-local/CGNAT/metadata/unspecified range we must never fetch from:
 *   10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 127.0.0.0/8,
 *   169.254.0.0/16 (link-local + cloud metadata 169.254.169.254),
 *   100.64.0.0/10 (CGNAT), 0.0.0.0/8 (unspecified/this-network).
 */
function isBlockedIpv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  if (n === null) return false;
  const inRange = (base: string, prefix: number) => {
    const baseInt = ipv4ToInt(base)!;
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    return (n & mask) === (baseInt & mask);
  };
  return (
    inRange("10.0.0.0", 8) ||
    inRange("172.16.0.0", 12) ||
    inRange("192.168.0.0", 16) ||
    inRange("127.0.0.0", 8) ||
    inRange("169.254.0.0", 16) ||
    inRange("100.64.0.0", 10) ||
    inRange("0.0.0.0", 8)
  );
}

/**
 * True when an IPv6 address falls in a blocked range: loopback (::1),
 * unspecified (::), ULA (fc00::/7), link-local (fe80::/10), or an
 * IPv4-mapped/compatible form (::ffff:a.b.c.d, ::a.b.c.d) whose embedded
 * IPv4 is itself blocked.
 */
function isBlockedIpv6(ip: string): boolean {
  let addr = ip.toLowerCase();
  // Strip a zone id (e.g. fe80::1%eth0) before classification.
  const zoneIdx = addr.indexOf("%");
  if (zoneIdx !== -1) addr = addr.slice(0, zoneIdx);

  // IPv4-mapped / IPv4-compatible forms embed a dotted-quad in the last group.
  const mappedMatch = /(?:^::ffff:|^::)(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(addr);
  if (mappedMatch) {
    return isBlockedIpv4(mappedMatch[1]);
  }

  if (addr === "::1" || addr === "::") return true;

  // Normalise the leading hextet to classify fc00::/7 and fe80::/10.
  const firstGroup = addr.split(":")[0];
  if (firstGroup === "") return true; // leading "::" → unspecified/loopback-ish
  const high = parseInt(firstGroup, 16);
  if (Number.isNaN(high)) return false;
  // fc00::/7 → top 7 bits == 1111 110x → first byte 0xfc or 0xfd.
  const firstByte = (high >> 8) & 0xff;
  if (firstByte === 0xfc || firstByte === 0xfd) return true;
  // fe80::/10 → first 10 bits 1111 1110 10 → first byte 0xfe and next 2 bits 10
  // (i.e. 0xfe80–0xfebf).
  if (high >= 0xfe80 && high <= 0xfebf) return true;
  return false;
}

/** True when a literal IP address (v4 or v6) is in a blocked range. */
export function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  // Some IPv4-mapped forms parse as v6 above; if isIP rejected it, also try v4.
  return isBlockedIpv4(ip);
}

/**
 * Best-effort *static* (no DNS) check used at write time. Returns a non-null
 * reason string when the URL must be rejected outright; null when it is
 * acceptable to store (the runtime DNS guard remains authoritative).
 *
 * Rejects: non-http(s) schemes, and host literals that are IPs in a blocked
 * range. A hostname (DNS name) passes here and is checked at fetch time.
 */
export function staticWebhookUrlRejectionReason(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") {
    return "URL is required.";
  }
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    return "Must be a valid absolute URL.";
  }
  const scheme = parsed.protocol.toLowerCase();
  if (scheme !== "http:" && scheme !== "https:") {
    return "Only http and https webhook URLs are allowed.";
  }
  // URL.hostname keeps the surrounding brackets on IPv6 literals
  // (e.g. "[::1]"), which would defeat net.isIP()/isBlockedIp(). Strip them so
  // an internal IPv6 literal host is classified and rejected here.
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (host === "") {
    return "Webhook URL must include a host.";
  }
  // "localhost" never resolves anywhere we want to talk to.
  if (host.toLowerCase() === "localhost") {
    return "Webhook URL must not target localhost or a private address.";
  }
  // If the host is a literal IP, reject it directly when in a blocked range.
  if (net.isIP(host) !== 0 && isBlockedIp(host)) {
    return "Webhook URL must not target a private, loopback, or metadata address.";
  }
  return null;
}

/** Convenience boolean wrapper for zod refinements. */
export function isStaticallyAllowedWebhookUrl(value: unknown): boolean {
  return staticWebhookUrlRejectionReason(value) === null;
}

/**
 * Result of a successful resolve-and-pin: the original parsed URL plus the
 * single validated IP address (and its family) we have committed to connect to.
 * `host` is the bracket-stripped hostname (used for the Host header + TLS SNI).
 */
export interface PinnedTarget {
  url: URL;
  host: string;
  /** The exact validated literal IP the socket must connect to. */
  address: string;
  /** 4 or 6. */
  family: number;
}

/**
 * Shared resolve-and-validate core. Validates the scheme + host, then either
 * accepts a literal-IP host directly or resolves the DNS name ONCE and returns
 * a single non-blocked address to commit to. Throws BlockedUrlError if the
 * scheme/host is disallowed, DNS fails, or every resolved address is blocked.
 *
 * Resolving exactly once and returning the chosen address is what lets the
 * caller pin the subsequent connection to THAT address — eliminating the
 * DNS-rebinding TOCTOU where a second, independent resolution (e.g. inside
 * undici/global fetch) could land on a private/metadata IP.
 */
async function resolveAndPin(rawUrl: string): Promise<PinnedTarget> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BlockedUrlError("Invalid webhook URL.");
  }
  const scheme = parsed.protocol.toLowerCase();
  if (scheme !== "http:" && scheme !== "https:") {
    throw new BlockedUrlError(`Refusing to fetch non-http(s) scheme: ${scheme}`);
  }

  // URL.hostname keeps the surrounding brackets on IPv6 literals (e.g.
  // "[::1]"); strip them so the literal-IP branch below classifies the
  // address instead of treating a bracketed string as an unresolved name.
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (host === "" || host.toLowerCase() === "localhost") {
    throw new BlockedUrlError("Webhook host is empty or localhost.");
  }

  // Literal IP host: no DNS needed — connect straight to the (validated) literal.
  if (net.isIP(host) !== 0) {
    if (isBlockedIp(host)) {
      throw new BlockedUrlError(`Refusing to fetch blocked IP literal: ${host}`);
    }
    return { url: parsed, host, address: host, family: net.isIP(host) };
  }

  // Hostname: resolve every record ONCE and reject if any is blocked. We reject
  // on ANY blocked record (not just "pick a good one") so a name that mixes a
  // public and a private answer — a classic rebinding payload — is refused
  // outright rather than silently connecting to the public answer.
  let resolved: { address: string; family: number }[];
  try {
    resolved = await dns.promises.lookup(host, { all: true });
  } catch (err: any) {
    throw new BlockedUrlError(`DNS resolution failed for ${host}: ${err?.message || err}`);
  }
  if (resolved.length === 0) {
    throw new BlockedUrlError(`DNS returned no addresses for ${host}.`);
  }
  for (const { address } of resolved) {
    if (isBlockedIp(address)) {
      throw new BlockedUrlError(
        `Refusing to fetch ${host}: resolves to blocked address ${address}.`
      );
    }
  }
  // Commit to the first validated record; the pinned connection will use this
  // exact address rather than re-resolving the name.
  const chosen = resolved[0];
  return { url: parsed, host, address: chosen.address, family: chosen.family };
}

/**
 * Authoritative runtime guard. Validates scheme, then resolves the hostname
 * (all A/AAAA records) and throws BlockedUrlError if ANY resolved address is in
 * a blocked range — closing the DNS-rebinding window. Literal-IP hosts are
 * checked directly without a lookup.
 *
 * Returns nothing on success; throw means "do not fetch". Retained for callers
 * (and tests) that only need the allow/deny decision; the actual webhook
 * delivery uses {@link sendPinnedRequest} so the validated address is also the
 * one connected to.
 */
export async function assertOutboundUrlAllowed(rawUrl: string): Promise<void> {
  await resolveAndPin(rawUrl);
}

/** Successful pinned-request outcome: the HTTP status and the byte length of
 * the (discarded) response body. The body itself is never returned or stored. */
export interface PinnedResponse {
  status: number;
  bytes: number;
}

/** Options for {@link sendPinnedRequest}. Headers + body mirror the previous
 * `fetch` call in webhooks.ts. */
export interface PinnedRequestOptions {
  method: string;
  headers: Record<string, string>;
  body: string;
  /** Overall timeout in milliseconds (abort + socket timeout). */
  timeoutMs: number;
}

/**
 * Resolve-once, then connect to the pinned address — the SSRF-safe replacement
 * for `fetch(url)`.
 *
 * Mechanism (closes the DNS-rebinding TOCTOU):
 *  - {@link resolveAndPin} resolves the hostname a SINGLE time and returns one
 *    validated, non-blocked IP.
 *  - We then issue the request with node:http(s), forcing the socket to that
 *    exact IP via a custom `lookup` that ignores the hostname and hands back
 *    the pinned address. The OS/undici never performs a second, independent
 *    resolution, so an attacker-controlled DNS server cannot return a public IP
 *    to the guard and a private one (e.g. 169.254.169.254) to the connect.
 *  - The original hostname is preserved as the `Host` header and the TLS
 *    `servername` (SNI), so legitimate name-based virtual hosts + certificate
 *    validation keep working for public webhook receivers.
 *  - Defence-in-depth: the pinned `lookup` re-validates the address with
 *    {@link isBlockedIp} before yielding it, so even a logic slip upstream
 *    cannot connect to a blocked range.
 *  - Redirects are NOT followed (node:http(s) never auto-follows 3xx), matching
 *    the previous `redirect: "manual"` behaviour: a 3xx Location pointing at an
 *    internal address can never be chased.
 *  - The response body is read and discarded (size only); its contents are
 *    never returned to the caller, preserving the no-raw-body-storage policy.
 */
export async function sendPinnedRequest(
  rawUrl: string,
  opts: PinnedRequestOptions,
): Promise<PinnedResponse> {
  const target = await resolveAndPin(rawUrl);
  const isHttps = target.url.protocol.toLowerCase() === "https:";
  const requestFn = isHttps ? https.request : http.request;
  const defaultPort = isHttps ? 443 : 80;
  const port = target.url.port ? Number(target.url.port) : defaultPort;
  // Preserve the full request target (path + query) exactly as supplied.
  const path = target.url.pathname + target.url.search;

  // Compute the Host header EXACTLY as a browser/fetch would. Because we always
  // pass an explicit numeric `port` to node:http(s).request (defaultPort even
  // when the URL had none), Node would otherwise synthesize a Host that
  // INCLUDES the default port (e.g. "example.com:443" / "example.com:80"),
  // which differs from fetch's "example.com" and can break the receiver's
  // signature/vhost matching. Append ":port" ONLY when the URL specified a
  // non-default port; we override Node's value via the headers below.
  const urlSpecifiedPort = target.url.port !== "";
  const hostHeader = urlSpecifiedPort && port !== defaultPort
    ? `${target.host}:${port}`
    : target.host;
  const requestHeaders: Record<string, string> = { ...opts.headers, Host: hostHeader };

  // Custom lookup pinned to the pre-validated address. node:http(s) calls this
  // with the *hostname*, but we ignore it and return our committed IP — so the
  // connection can only ever go to the address the guard already cleared.
  // Re-validate here as belt-and-suspenders against any future regression.
  //
  // Node's socket connect path invokes the lookup with `{ all: true }`, in
  // which case the callback expects an ARRAY of { address, family }; the legacy
  // single-result form expects (err, address, family). Handle both so the pin
  // works regardless of how the lookup is called.
  const pinnedLookup = ((hostname: string, options: any, callback: any) => {
    if (isBlockedIp(target.address)) {
      callback(new BlockedUrlError(`Pinned address is blocked: ${target.address}`));
      return;
    }
    if (options && options.all) {
      callback(null, [{ address: target.address, family: target.family }]);
    } else {
      callback(null, target.address, target.family);
    }
  }) as unknown as net.LookupFunction;

  return await new Promise<PinnedResponse>((resolve, reject) => {
    let settled = false;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      if (deadline) clearTimeout(deadline);
      reject(err);
    };
    const succeed = (value: PinnedResponse) => {
      if (settled) return;
      settled = true;
      if (deadline) clearTimeout(deadline);
      resolve(value);
    };

    const req = requestFn(
      {
        method: opts.method,
        // `host` (no port) drives both the Host header and, for TLS, the SNI
        // servername unless we override it. Keep it as the ORIGINAL hostname so
        // name-based vhosts + cert validation work; the socket target is forced
        // by `lookup`.
        host: target.host,
        port,
        path,
        // Explicit Host header (default port omitted, matching fetch) overrides
        // Node's "host:defaultPort" synthesis so vhost/signature matching works.
        headers: requestHeaders,
        lookup: pinnedLookup,
        // Explicit TLS SNI to the original hostname (defensive; mirrors `host`).
        ...(isHttps ? { servername: target.host } : {}),
        timeout: opts.timeoutMs,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        let bytes = 0;
        // Read + discard the body so the socket is released; never store it.
        res.on("data", (chunk: Buffer) => {
          bytes += chunk.length;
        });
        res.on("end", () => succeed({ status, bytes }));
        res.on("error", fail);
      },
    );

    // Absolute deadline: a hard cap on the whole exchange (connect + headers +
    // body read), mirroring the previous AbortSignal.timeout(5000). A socket
    // 'timeout' only fires on inactivity, so a slow-drip body could otherwise
    // hang past the limit. A timeout is a *delivery* failure, not a blocked
    // target, so we surface a plain Error (the caller maps BlockedUrlError →
    // "blocked_url" and everything else → "delivery_failed").
    deadline = setTimeout(() => {
      req.destroy(new Error(`Webhook request exceeded ${opts.timeoutMs}ms.`));
    }, opts.timeoutMs);

    // node:http(s) does not follow redirects, so a 3xx is surfaced as-is to the
    // caller (status in the 3xx range) — never chased to a new Location.
    req.on("error", fail);
    req.on("timeout", () => {
      req.destroy(new Error(`Webhook request timed out after ${opts.timeoutMs}ms.`));
    });
    req.setTimeout(opts.timeoutMs);

    if (opts.body) req.write(opts.body);
    req.end();
  });
}
