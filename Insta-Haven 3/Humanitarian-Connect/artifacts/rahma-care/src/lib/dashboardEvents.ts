// Fetch-based Server-Sent Events client for the live dashboard activity
// stream exposed by the API server at GET /api/users/registration-stream.
//
// Despite the historical URL name (kept stable for backward compatibility
// with deployed clients and tests), the stream multiplexes every kind of
// reviewer-dashboard event: pending registrations, recent reviews, peer
// doc-review acks, partner-document changes, doc-updates list edits, and
// audit-log entries. Components that care about a specific event type
// pass the matching `on…` handler.
//
// The native EventSource API can't attach an Authorization header, so we
// drive the stream with fetch + ReadableStream + a tiny SSE parser. This
// gives us:
//   - Standard bearer-token auth (same as every other API call).
//   - Manual reconnect with backoff on transient failures.
//   - A clean cancel hook via AbortController for React cleanup.

const STREAM_PATH = "/api/users/registration-stream";
const RECONNECT_DELAY_MS = 3_000;
const NO_TOKEN_RETRY_MS = 5_000;

export type PeerDocReviewAckEventData = {
  partnerId: string;
  partnerName: string;
  actorId: string;
  actorName: string;
  occurredAt: string;
};

export type PartnerDocumentsChangedEventData = {
  partnerId: string;
  partnerName: string | null;
  change: "added" | "removed" | "expiry-updated";
  occurredAt: string;
};

export type DocUpdatesChangedEventData = {
  partnerId: string;
  partnerName: string | null;
  change:
    | "note-added"
    | "note-edited"
    | "note-cleared"
    | "pair-rejected"
    | "pair-restored";
  actorId: string | null;
  actorName: string | null;
  occurredAt: string;
};

export type AuditLogEntryAddedEventData = {
  entryId: string;
  action: string;
  actorId: string | null;
  occurredAt: string;
};

export type DashboardStreamHandlers = {
  onReviewed?: () => void;
  onPendingCreated?: () => void;
  onPeerDocReviewAck?: (data: PeerDocReviewAckEventData) => void;
  onPartnerDocumentsChanged?: (data: PartnerDocumentsChangedEventData) => void;
  onDocUpdatesChanged?: (data: DocUpdatesChangedEventData) => void;
  onAuditLogEntryAdded?: (data: AuditLogEntryAddedEventData) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
};

export type DashboardStreamHandle = {
  close: () => void;
};

function readToken(): string | null {
  try {
    return localStorage.getItem("rahma_token");
  } catch {
    return null;
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      resolve();
    }
    signal.addEventListener("abort", onAbort);
  });
}

function parseObject<T>(raw: string, validate: (v: unknown) => T | null): T | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return validate(parsed);
  } catch {
    return null;
  }
}

function parsePeerDocReviewAck(raw: string): PeerDocReviewAckEventData | null {
  return parseObject<PeerDocReviewAckEventData>(raw, (v) => {
    if (
      v &&
      typeof v === "object" &&
      typeof (v as PeerDocReviewAckEventData).partnerId === "string" &&
      typeof (v as PeerDocReviewAckEventData).partnerName === "string" &&
      typeof (v as PeerDocReviewAckEventData).actorId === "string" &&
      typeof (v as PeerDocReviewAckEventData).actorName === "string" &&
      typeof (v as PeerDocReviewAckEventData).occurredAt === "string"
    ) {
      const o = v as PeerDocReviewAckEventData;
      return {
        partnerId: o.partnerId,
        partnerName: o.partnerName,
        actorId: o.actorId,
        actorName: o.actorName,
        occurredAt: o.occurredAt,
      };
    }
    return null;
  });
}

function parsePartnerDocumentsChanged(
  raw: string,
): PartnerDocumentsChangedEventData | null {
  return parseObject<PartnerDocumentsChangedEventData>(raw, (v) => {
    if (
      v &&
      typeof v === "object" &&
      typeof (v as PartnerDocumentsChangedEventData).partnerId === "string" &&
      typeof (v as PartnerDocumentsChangedEventData).change === "string" &&
      typeof (v as PartnerDocumentsChangedEventData).occurredAt === "string"
    ) {
      const o = v as PartnerDocumentsChangedEventData;
      if (
        o.change !== "added" &&
        o.change !== "removed" &&
        o.change !== "expiry-updated"
      ) {
        return null;
      }
      return {
        partnerId: o.partnerId,
        partnerName: typeof o.partnerName === "string" ? o.partnerName : null,
        change: o.change,
        occurredAt: o.occurredAt,
      };
    }
    return null;
  });
}

function parseDocUpdatesChanged(raw: string): DocUpdatesChangedEventData | null {
  return parseObject<DocUpdatesChangedEventData>(raw, (v) => {
    if (
      v &&
      typeof v === "object" &&
      typeof (v as DocUpdatesChangedEventData).partnerId === "string" &&
      typeof (v as DocUpdatesChangedEventData).change === "string" &&
      typeof (v as DocUpdatesChangedEventData).occurredAt === "string"
    ) {
      const o = v as DocUpdatesChangedEventData;
      const validChanges: DocUpdatesChangedEventData["change"][] = [
        "note-added",
        "note-edited",
        "note-cleared",
        "pair-rejected",
        "pair-restored",
      ];
      if (!validChanges.includes(o.change)) return null;
      return {
        partnerId: o.partnerId,
        partnerName: typeof o.partnerName === "string" ? o.partnerName : null,
        change: o.change,
        actorId: typeof o.actorId === "string" ? o.actorId : null,
        actorName: typeof o.actorName === "string" ? o.actorName : null,
        occurredAt: o.occurredAt,
      };
    }
    return null;
  });
}

function parseAuditLogEntryAdded(
  raw: string,
): AuditLogEntryAddedEventData | null {
  return parseObject<AuditLogEntryAddedEventData>(raw, (v) => {
    if (
      v &&
      typeof v === "object" &&
      typeof (v as AuditLogEntryAddedEventData).entryId === "string" &&
      typeof (v as AuditLogEntryAddedEventData).action === "string" &&
      typeof (v as AuditLogEntryAddedEventData).occurredAt === "string"
    ) {
      const o = v as AuditLogEntryAddedEventData;
      return {
        entryId: o.entryId,
        action: o.action,
        actorId: typeof o.actorId === "string" ? o.actorId : null,
        occurredAt: o.occurredAt,
      };
    }
    return null;
  });
}

function dispatchFrame(
  rawFrame: string,
  handlers: DashboardStreamHandlers,
): void {
  let event: string | null = null;
  let data = "";
  for (const line of rawFrame.split("\n")) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      // SSE allows multi-line data fields; concatenate with newlines per spec.
      const chunk = line.slice(5).replace(/^ /, "");
      data = data ? `${data}\n${chunk}` : chunk;
    }
  }
  if (!event) return;
  if (event === "registration-reviewed") handlers.onReviewed?.();
  else if (event === "registration-pending-created") handlers.onPendingCreated?.();
  else if (event === "peer-doc-review-ack") {
    const payload = parsePeerDocReviewAck(data);
    if (payload) handlers.onPeerDocReviewAck?.(payload);
  } else if (event === "partner-documents-changed") {
    const payload = parsePartnerDocumentsChanged(data);
    if (payload) handlers.onPartnerDocumentsChanged?.(payload);
  } else if (event === "doc-updates-changed") {
    const payload = parseDocUpdatesChanged(data);
    if (payload) handlers.onDocUpdatesChanged?.(payload);
  } else if (event === "audit-log-entry-added") {
    const payload = parseAuditLogEntryAdded(data);
    if (payload) handlers.onAuditLogEntryAdded?.(payload);
  }
}

export function subscribeToDashboardEvents(
  handlers: DashboardStreamHandlers,
): DashboardStreamHandle {
  const controller = new AbortController();
  let cancelled = false;

  async function run(): Promise<void> {
    while (!cancelled) {
      const token = readToken();
      if (!token) {
        await sleep(NO_TOKEN_RETRY_MS, controller.signal);
        continue;
      }

      let connected = false;
      try {
        const res = await fetch(STREAM_PATH, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "text/event-stream",
          },
          signal: controller.signal,
          cache: "no-store",
          credentials: "same-origin",
        });

        if (!res.ok || !res.body) {
          // Hard-fail on 401/403 still loops; the user may need to re-login,
          // and in that case the global app should redirect them anyway.
          await sleep(RECONNECT_DELAY_MS, controller.signal);
          continue;
        }

        connected = true;
        handlers.onConnect?.();

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let sepIdx: number;
          while ((sepIdx = buffer.indexOf("\n\n")) !== -1) {
            const frame = buffer.slice(0, sepIdx);
            buffer = buffer.slice(sepIdx + 2);
            if (frame.length === 0) continue;
            dispatchFrame(frame, handlers);
          }
        }
      } catch {
        if (cancelled) return;
        // Network error / aborted mid-stream — fall through to backoff.
      } finally {
        if (connected) handlers.onDisconnect?.();
      }

      if (!cancelled) {
        await sleep(RECONNECT_DELAY_MS, controller.signal);
      }
    }
  }

  void run();

  return {
    close() {
      if (cancelled) return;
      cancelled = true;
      controller.abort();
    },
  };
}
