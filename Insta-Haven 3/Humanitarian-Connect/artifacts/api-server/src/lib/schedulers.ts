import { logger } from "./logger.js";
import { startAbandonedUploadCleanupSchedule } from "./uploadCleanup.js";
import { startEmailHistoryCleanupSchedule } from "./emailHistoryCleanup.js";
import { startPartnerDocReviewAckCleanupSchedule } from "./partnerDocReviewAckCleanup.js";
import { startPartnerOneDocExpiringSchedule } from "./partnerOneDocExpiringScan.js";
import {
  startEmailChangeExpirySchedule,
  startEmailChangeRetentionSchedule,
} from "./emailChange.js";
import { startMatchScheduler } from "./matchEngine.js";
import { startAuditAlertDeliveryCleanupSchedule } from "./auditAlertDeliveryCleanup.js";
import { startFeedbackDispatchWorker } from "./feedback-dispatch.js";
import { startMerkleAnchorScheduler } from "./ledger/anchor.js";
import { startDsarSweep } from "../routes/privacy.js";

// All periodic in-process schedulers (cleanups, the reunification match pass,
// the feedback-dispatch outbox, DSAR sweep, Merkle anchoring).
//
// These must run on EXACTLY ONE process. In production (REDIS_URL + a dedicated
// worker) the WORKER owns them and the autoscaled web dynos skip them — running
// them on every web instance would duplicate matches, cleanups and anchor
// writes. Without a worker (dev / single web instance) the web process runs
// them. Each start is guarded so one failing scheduler can't stop the others.
export function startPeriodicSchedulers(context: "web" | "worker"): void {
  logger.info({ context }, "starting periodic schedulers");
  const guarded = (name: string, fn: () => void) => {
    try {
      fn();
    } catch (err) {
      logger.error({ err, name }, "Failed to start scheduler");
    }
  };
  guarded("abandonedUploadCleanup", startAbandonedUploadCleanupSchedule);
  guarded("emailHistoryCleanup", startEmailHistoryCleanupSchedule);
  guarded("partnerDocReviewAckCleanup", startPartnerDocReviewAckCleanupSchedule);
  guarded("auditAlertDeliveryCleanup", startAuditAlertDeliveryCleanupSchedule);
  guarded("partnerOneDocExpiring", startPartnerOneDocExpiringSchedule);
  guarded("emailChangeExpiry", startEmailChangeExpirySchedule);
  guarded("emailChangeRetention", startEmailChangeRetentionSchedule);
  guarded("matchScheduler", startMatchScheduler);
  guarded("dsarSweep", startDsarSweep);
  guarded("feedbackDispatch", startFeedbackDispatchWorker);
  guarded("merkleAnchor", startMerkleAnchorScheduler);
}
