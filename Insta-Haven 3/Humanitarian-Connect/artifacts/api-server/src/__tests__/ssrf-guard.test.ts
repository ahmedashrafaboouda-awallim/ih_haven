import { afterEach, describe, expect, it, vi } from "vitest";
import dns from "node:dns";

import {
  assertOutboundUrlAllowed,
  BlockedUrlError,
  isBlockedIp,
  sendPinnedRequest,
  staticWebhookUrlRejectionReason,
} from "../lib/ssrf-guard";

// Pure unit coverage for the outbound-SSRF egress guard. The guard is the only
// thing standing between an org-supplied webhook URL and a server-side fetch
// from inside the trust boundary, so every blocked range is pinned here. The
// runtime tests stub `dns.promises.lookup` (the guard reads it at call time)
// so we can exercise the DNS-rebinding path without real network access.

afterEach(() => {
  vi.restoreAllMocks();
});

describe("isBlockedIp", () => {
  // One representative address inside EVERY blocked IPv4 CIDR.
  it("blocks a representative address in each blocked IPv4 range", () => {
    expect(isBlockedIp("10.1.2.3")).toBe(true); // 10.0.0.0/8
    expect(isBlockedIp("172.16.5.5")).toBe(true); // 172.16.0.0/12 (low edge)
    expect(isBlockedIp("172.31.255.255")).toBe(true); // 172.16.0.0/12 (high edge)
    expect(isBlockedIp("192.168.1.1")).toBe(true); // 192.168.0.0/16
    expect(isBlockedIp("127.0.0.1")).toBe(true); // 127.0.0.0/8 loopback
    expect(isBlockedIp("169.254.0.1")).toBe(true); // 169.254.0.0/16 link-local
    expect(isBlockedIp("169.254.169.254")).toBe(true); // cloud metadata
    expect(isBlockedIp("100.64.0.1")).toBe(true); // 100.64.0.0/10 CGNAT
    expect(isBlockedIp("0.0.0.0")).toBe(true); // 0.0.0.0/8 unspecified
  });

  // One representative address inside every blocked IPv6 range.
  it("blocks a representative address in each blocked IPv6 range", () => {
    expect(isBlockedIp("::1")).toBe(true); // loopback
    expect(isBlockedIp("::")).toBe(true); // unspecified
    expect(isBlockedIp("fc00::1")).toBe(true); // fc00::/7 ULA (0xfc)
    expect(isBlockedIp("fd12:3456::1")).toBe(true); // fc00::/7 ULA (0xfd)
    expect(isBlockedIp("fe80::1")).toBe(true); // fe80::/10 link-local
    expect(isBlockedIp("febf::1")).toBe(true); // fe80::/10 high edge
    expect(isBlockedIp("::ffff:10.0.0.1")).toBe(true); // IPv4-mapped private
    expect(isBlockedIp("::ffff:127.0.0.1")).toBe(true); // IPv4-mapped loopback
  });

  it("allows public addresses (v4 and v6)", () => {
    expect(isBlockedIp("8.8.8.8")).toBe(false);
    expect(isBlockedIp("1.1.1.1")).toBe(false);
    expect(isBlockedIp("2606:4700:4700::1111")).toBe(false); // public Cloudflare v6
    // Just outside the blocked ranges → must NOT be blocked.
    expect(isBlockedIp("172.15.0.1")).toBe(false); // below 172.16.0.0/12
    expect(isBlockedIp("172.32.0.1")).toBe(false); // above 172.16.0.0/12
    expect(isBlockedIp("fec0::1")).toBe(false); // above fe80::/10
  });
});

describe("staticWebhookUrlRejectionReason", () => {
  it("rejects empty / non-string input", () => {
    expect(staticWebhookUrlRejectionReason(undefined)).not.toBeNull();
    expect(staticWebhookUrlRejectionReason(null)).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("   ")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason(123)).not.toBeNull();
  });

  it("rejects non-http(s) schemes", () => {
    expect(staticWebhookUrlRejectionReason("javascript:alert(1)")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("file:///etc/passwd")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("ftp://example.com/x")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("not a url")).not.toBeNull();
  });

  it("rejects localhost", () => {
    expect(staticWebhookUrlRejectionReason("http://localhost/hook")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("https://LOCALHOST:8080/hook")).not.toBeNull();
  });

  it("rejects blocked literal IPv4 hosts", () => {
    expect(staticWebhookUrlRejectionReason("http://127.0.0.1/hook")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("http://10.0.0.5/hook")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("http://169.254.169.254/latest/meta-data")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("http://192.168.0.1/hook")).not.toBeNull();
  });

  it("rejects blocked literal IPv6 hosts even when bracketed (R2-16 regression)", () => {
    // URL.hostname keeps the brackets ("[::1]"); the guard must strip them so
    // the IPv6 blocklist actually applies. Before the fix these all returned
    // null (dead code) and were silently accepted.
    expect(staticWebhookUrlRejectionReason("http://[::1]/hook")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("http://[::1]:8080/hook")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("http://[fc00::1]/hook")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("http://[fe80::1]/hook")).not.toBeNull();
    expect(staticWebhookUrlRejectionReason("http://[::ffff:10.0.0.1]/hook")).not.toBeNull();
  });

  it("accepts a public https URL with a DNS hostname", () => {
    expect(staticWebhookUrlRejectionReason("https://hooks.example.com/webhooks/abc")).toBeNull();
    expect(staticWebhookUrlRejectionReason("https://example.com")).toBeNull();
  });

  // WHATWG URL canonicalizes obfuscated IPv4 literals to a dotted-quad, so the
  // static guard sees the real loopback address and refuses to store them.
  it("rejects octal / decimal / hex obfuscated loopback literals", () => {
    expect(staticWebhookUrlRejectionReason("http://0177.0.0.1/hook")).not.toBeNull(); // octal
    expect(staticWebhookUrlRejectionReason("http://2130706433/hook")).not.toBeNull(); // decimal
    expect(staticWebhookUrlRejectionReason("http://0x7f.0.0.1/hook")).not.toBeNull(); // hex
  });
});

describe("assertOutboundUrlAllowed", () => {
  it("throws on a non-http(s) scheme without any DNS lookup", async () => {
    const spy = vi.spyOn(dns.promises, "lookup");
    await expect(assertOutboundUrlAllowed("file:///etc/passwd")).rejects.toBeInstanceOf(
      BlockedUrlError,
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it("throws on localhost without a DNS lookup", async () => {
    const spy = vi.spyOn(dns.promises, "lookup");
    await expect(assertOutboundUrlAllowed("http://localhost/hook")).rejects.toBeInstanceOf(
      BlockedUrlError,
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it("throws for a blocked literal IPv4 host without a DNS lookup", async () => {
    const spy = vi.spyOn(dns.promises, "lookup");
    await expect(assertOutboundUrlAllowed("http://169.254.169.254/latest")).rejects.toBeInstanceOf(
      BlockedUrlError,
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it("throws for a blocked bracketed IPv6 literal host without a DNS lookup (R2-16)", async () => {
    const spy = vi.spyOn(dns.promises, "lookup");
    await expect(assertOutboundUrlAllowed("http://[::1]:9200/hook")).rejects.toBeInstanceOf(
      BlockedUrlError,
    );
    await expect(assertOutboundUrlAllowed("http://[fe80::1]/hook")).rejects.toBeInstanceOf(
      BlockedUrlError,
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it("throws when a hostname resolves to a private address (DNS rebinding)", async () => {
    vi.spyOn(dns.promises, "lookup").mockResolvedValue([
      { address: "10.0.0.5", family: 4 },
    ] as any);
    await expect(
      assertOutboundUrlAllowed("https://rebind.example.com/hook"),
    ).rejects.toBeInstanceOf(BlockedUrlError);
  });

  it("throws when ANY of several resolved addresses is private", async () => {
    vi.spyOn(dns.promises, "lookup").mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ] as any);
    await expect(
      assertOutboundUrlAllowed("https://mixed.example.com/hook"),
    ).rejects.toBeInstanceOf(BlockedUrlError);
  });

  it("throws when a hostname resolves to a private IPv6 address", async () => {
    vi.spyOn(dns.promises, "lookup").mockResolvedValue([
      { address: "::ffff:127.0.0.1", family: 6 },
    ] as any);
    await expect(
      assertOutboundUrlAllowed("https://rebind6.example.com/hook"),
    ).rejects.toBeInstanceOf(BlockedUrlError);
  });

  it("resolves (does not throw) when the hostname resolves to a public address", async () => {
    vi.spyOn(dns.promises, "lookup").mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
      { address: "2606:4700:4700::1111", family: 6 },
    ] as any);
    await expect(
      assertOutboundUrlAllowed("https://hooks.example.com/webhooks/abc"),
    ).resolves.toBeUndefined();
  });

  it("throws when DNS resolution fails", async () => {
    vi.spyOn(dns.promises, "lookup").mockRejectedValue(new Error("ENOTFOUND"));
    await expect(
      assertOutboundUrlAllowed("https://nope.example.com/hook"),
    ).rejects.toBeInstanceOf(BlockedUrlError);
  });

  it("throws when DNS returns no addresses", async () => {
    vi.spyOn(dns.promises, "lookup").mockResolvedValue([] as any);
    await expect(
      assertOutboundUrlAllowed("https://empty.example.com/hook"),
    ).rejects.toBeInstanceOf(BlockedUrlError);
  });

  // End-to-end pinning: obfuscated literals are canonicalized by URL parsing to
  // loopback and rejected on the literal-IP branch (no DNS lookup happens).
  it("throws for octal / decimal / hex obfuscated loopback literals without DNS", async () => {
    const spy = vi.spyOn(dns.promises, "lookup");
    await expect(assertOutboundUrlAllowed("http://0177.0.0.1/hook")).rejects.toBeInstanceOf(
      BlockedUrlError,
    ); // octal
    await expect(assertOutboundUrlAllowed("http://2130706433/hook")).rejects.toBeInstanceOf(
      BlockedUrlError,
    ); // decimal
    await expect(assertOutboundUrlAllowed("http://0x7f.0.0.1/hook")).rejects.toBeInstanceOf(
      BlockedUrlError,
    ); // hex
    expect(spy).not.toHaveBeenCalled();
  });
});

// The pinned-dispatch path is the actual SSRF-safe transport used by webhook
// delivery. These tests pin the *decision* side of the TOCTOU fix without a
// live network: they assert the function resolves the hostname EXACTLY ONCE
// (so undici/global fetch can't re-resolve to a different IP) and refuses to
// connect when that single resolution lands on a blocked address. The positive
// "connects to the validated IP while preserving the Host header + TLS SNI"
// path is verified manually against a loopback server (see PR notes) because a
// truthful positive test requires binding a routable non-private address.
describe("sendPinnedRequest", () => {
  const opts = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    timeoutMs: 2000,
  };

  it("rejects a non-http(s) scheme without any DNS lookup", async () => {
    const spy = vi.spyOn(dns.promises, "lookup");
    await expect(sendPinnedRequest("file:///etc/passwd", opts)).rejects.toBeInstanceOf(
      BlockedUrlError,
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it("rejects a blocked literal IP host without any DNS lookup", async () => {
    const spy = vi.spyOn(dns.promises, "lookup");
    await expect(
      sendPinnedRequest("http://169.254.169.254/latest/meta-data", opts),
    ).rejects.toBeInstanceOf(BlockedUrlError);
    expect(spy).not.toHaveBeenCalled();
  });

  it("refuses to connect when the single DNS resolution is a private/metadata IP (rebinding)", async () => {
    // The guard resolves ONCE; the resolved record is the cloud-metadata IP, so
    // we must throw before any socket — there is no second, independent
    // resolution that could disagree.
    const spy = vi.spyOn(dns.promises, "lookup").mockResolvedValue([
      { address: "169.254.169.254", family: 4 },
    ] as any);
    await expect(
      sendPinnedRequest("https://rebind.example.com/hook", opts),
    ).rejects.toBeInstanceOf(BlockedUrlError);
    // Pinned: resolution happens exactly once for the whole request.
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("refuses when ANY resolved record is blocked, even mixed with a public one", async () => {
    vi.spyOn(dns.promises, "lookup").mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
      { address: "10.0.0.5", family: 4 },
    ] as any);
    await expect(
      sendPinnedRequest("https://mixed.example.com/hook", opts),
    ).rejects.toBeInstanceOf(BlockedUrlError);
  });

  it("throws when DNS resolution fails", async () => {
    vi.spyOn(dns.promises, "lookup").mockRejectedValue(new Error("ENOTFOUND"));
    await expect(
      sendPinnedRequest("https://nope.example.com/hook", opts),
    ).rejects.toBeInstanceOf(BlockedUrlError);
  });

  it("throws when DNS returns no addresses", async () => {
    vi.spyOn(dns.promises, "lookup").mockResolvedValue([] as any);
    await expect(
      sendPinnedRequest("https://empty.example.com/hook", opts),
    ).rejects.toBeInstanceOf(BlockedUrlError);
  });
});
