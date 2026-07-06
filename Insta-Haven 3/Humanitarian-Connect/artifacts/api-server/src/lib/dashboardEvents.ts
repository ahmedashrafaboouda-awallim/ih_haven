import crypto from "node:crypto";
import type { Response } from "express";
import { logger } from "./logger.js";

// Lightweight in-process pub/sub used to push reviewer-dashboard activity
// to admins over Server-Sent Events. Replaces 15-second polling of
// /users/pending and /users/recent-reviews so a decision made by one
// admin shows up on every other admin's dashboard within ~1 second, and
// extends the same channel to cover the rest of the dashboard tabs:
//
//   - "registration-reviewed" / "registration-pending-created" — the
//     pending-registration list and the recent-reviews banner
//   - "peer-doc-review-ack" — toast + doc-updates list refresh when a
//     teammate has just cleared the same partner's recent doc updates
//   - "partner-documents-changed" — the Doc updates and Removals tabs
//     refresh when a partner adds, edits-expiry, or removes one of their
//     verification documents
//   - "doc-updates-changed" — the Doc updates tab refreshes when an
//     admin edits/clears their reviewer note or rejects/restores a
//     likely-replacement pair (mutations that change what other admins
//     see on the same partner row but are not full acks)
//   - "audit-log-entry-added" — the standalone Audit log page refreshes
//     when any new audit-loggable activity has been recorded so admins
//     do not have to manually reload to see what teammates just did
//
// All event types share the same SSE channel so the dashboard only
// holds one open connection per admin regardless of how many tabs they
// have open.

export type DashboardEvent =
  | {
      type: "registration-reviewed";
      registrationId: string;
      action: "approve" | "reject";
      actorId: string | null;
      actorName: string | null;
      occurredAt: string;
    }
  | {
      type: "registration-pending-created";
      registrationId: string;
      organizationName: string | null;
      occurredAt: string;
    }
  | {
      type: "peer-doc-review-ack";
      partnerId: string;
      partnerName: string;
      actorId: string;
      actorName: string;
      occurredAt: string;
    }
  | {
      type: "partner-documents-changed";
      partnerId: string;
      partnerName: string | null;
      change: "added" | "removed" | "expiry-updated";
      occurredAt: string;
    }
  | {
      type: "doc-updates-changed";
      partnerId: string;
      partnerName: string | null;
      // Distinguishes per-admin opinion changes (note edits, pair
      // rejections / restorations) so the client can decide whether to
      // refetch only its own row or the whole list.
      change:
        | "note-added"
        | "note-edited"
        | "note-cleared"
        | "pair-rejected"
        | "pair-restored";
      actorId: string | null;
      actorName: string | null;
      occurredAt: string;
    }
  | {
      type: "audit-log-entry-added";
      entryId: string;
      action: string;
      actorId: string | null;
      occurredAt: string;
    };

interface Subscriber {
  id: string;
  res: Response;
  heartbeat: NodeJS.Timeout;
  // Identifies the admin holding this stream so peer-only events can be
  // filtered (don't notify the actor about their own ack).
  userId: string | null;
  // Cheap predicate used to honor opt-out preferences for events that
  // support them. Currently used for peer-doc-review-ack.
  wantsPeerDocReviewAck: boolean;
  // Per-partner mutes for the peer-doc-review-ack channel. Snapshotted
  // at subscribe time, but kept fresh by
  // `updatePeerDocReviewAckMutesForUser` so that toggling a mute on the
  // Settings page or via the toast action takes effect immediately on
  // every other dashboard tab the same admin already has open. Mutes
  // and the global opt-out compose: an event is delivered only when the
  // global flag is on AND the partner is not in this set.
  peerDocReviewAckMutedPartnerIds: Set<string>;
}

const subscribers = new Set<Subscriber>();
const HEARTBEAT_INTERVAL_MS = 25_000;

function safeWrite(res: Response, chunk: string): boolean {
  try {
    res.write(chunk);
    return true;
  } catch (err) {
    logger.warn({ err }, "Failed to write to SSE subscriber");
    return false;
  }
}

function writeSseEvent(
  res: Response,
  event: { type: string; data: unknown; id?: string },
): boolean {
  let payload = "";
  if (event.id) payload += `id: ${event.id}\n`;
  payload += `event: ${event.type}\n`;
  payload += `data: ${JSON.stringify(event.data)}\n\n`;
  return safeWrite(res, payload);
}

export interface SubscribeOptions {
  userId?: string | null;
  wantsPeerDocReviewAck?: boolean;
  // Initial set of partner ids the admin has muted for the
  // peer-doc-review-ack channel. Refreshed in-place via
  // `updatePeerDocReviewAckMutesForUser` whenever the same admin mutes
  // or unmutes a partner during the session.
  peerDocReviewAckMutedPartnerIds?: Iterable<string>;
}

export function subscribeDashboardEvents(
  res: Response,
  options: SubscribeOptions = {},
): () => void {
  const sub: Subscriber = {
    id: crypto.randomUUID(),
    res,
    userId: options.userId ?? null,
    wantsPeerDocReviewAck: options.wantsPeerDocReviewAck ?? true,
    peerDocReviewAckMutedPartnerIds: new Set(
      options.peerDocReviewAckMutedPartnerIds ?? [],
    ),
    heartbeat: setInterval(() => {
      // SSE comment line — keeps proxies/load balancers from idling out the
      // connection while no real events are flowing.
      if (!safeWrite(res, ": heartbeat\n\n")) {
        unsubscribe();
      }
    }, HEARTBEAT_INTERVAL_MS),
  };

  subscribers.add(sub);

  // Hello frame so the client can flip into a "live" state immediately.
  writeSseEvent(res, {
    type: "ready",
    data: { connectedAt: new Date().toISOString() },
  });

  let unsubscribed = false;
  function unsubscribe(): void {
    if (unsubscribed) return;
    unsubscribed = true;
    clearInterval(sub.heartbeat);
    subscribers.delete(sub);
    try {
      res.end();
    } catch {
      // ignore — already closed
    }
  }

  return unsubscribe;
}

function shouldDeliver(sub: Subscriber, event: DashboardEvent): boolean {
  if (event.type === "peer-doc-review-ack") {
    if (!sub.wantsPeerDocReviewAck) return false;
    if (sub.userId && sub.userId === event.actorId) return false;
    // Per-partner mute: silences the in-app SSE toast for one specific
    // partner without disabling the global opt-out. Mirrors the email
    // filter in `notifyAdminsOfPeerDocReviewAck`.
    if (sub.peerDocReviewAckMutedPartnerIds.has(event.partnerId)) return false;
  }
  return true;
}

// Refreshes the per-partner peer-doc-review-ack mute set on every
// active subscriber for `userId`. Called from the
// mute/unmute API routes so the change takes effect immediately on
// every other dashboard tab the same admin already has open instead of
// having to wait for the SSE channel to reconnect.
export function updatePeerDocReviewAckMutesForUser(
  userId: string,
  mutedPartnerIds: Iterable<string>,
): void {
  const next = new Set(mutedPartnerIds);
  for (const sub of subscribers) {
    if (sub.userId === userId) {
      sub.peerDocReviewAckMutedPartnerIds = next;
    }
  }
}

export function emitDashboardEvent(event: DashboardEvent): void {
  if (subscribers.size === 0) return;
  for (const sub of subscribers) {
    if (!shouldDeliver(sub, event)) continue;
    const ok = writeSseEvent(sub.res, {
      id: crypto.randomUUID(),
      type: event.type,
      data: event,
    });
    if (!ok) {
      // The subscriber's connection is broken — clean it up so it doesn't
      // accumulate.
      clearInterval(sub.heartbeat);
      subscribers.delete(sub);
      try {
        sub.res.end();
      } catch {
        // ignore
      }
    }
  }
}

export function getDashboardEventSubscriberCount(): number {
  return subscribers.size;
}
