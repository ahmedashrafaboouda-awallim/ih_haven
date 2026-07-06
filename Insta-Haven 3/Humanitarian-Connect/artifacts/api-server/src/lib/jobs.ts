import { registerJobHandler, enqueue } from "./queue.js";
import {
  notifyAdminsOfCaseEscalation,
  notifyAdminsOfPartnerRegistration,
  notifyAdminsOfPartnerApproval,
  notifyAdminsOfPartnerNoDocuments,
  notifyAdminsOfPartnerOneDocument,
  notifyAdminsOfPeerDocReviewAck,
  notifyAdminsOfAuditAlert,
  type CaseEscalationParams,
  type NewPartnerNotificationParams,
  type PartnerApprovalNotificationParams,
  type PartnerNoDocumentsParams,
  type PartnerOneDocumentParams,
  type PeerDocReviewAckParams,
  type AuditAlertParams,
} from "./notifications.js";

// Job-name constants. Centralised so producers (routes) and the worker agree on
// the string. Payloads MUST be JSON-serialisable (they round-trip through Redis).
export const JOB_CASE_ESCALATION = "notify:case-escalation";
export const JOB_PARTNER_REGISTRATION = "notify:partner-registration";
export const JOB_PARTNER_APPROVAL = "notify:partner-approval";
export const JOB_PARTNER_NO_DOCS = "notify:partner-no-documents";
export const JOB_PARTNER_ONE_DOC = "notify:partner-one-document";
export const JOB_PEER_DOC_REVIEW_ACK = "notify:peer-doc-review-ack";
export const JOB_AUDIT_ALERT = "notify:audit-alert";

// Typed producers. Call these at the route sites instead of the notify*
// functions: they enqueue when a worker is configured, else run inline. They
// never reject (enqueue swallows + logs), so a trailing `.catch` is harmless.
export const enqueueCaseEscalation = (p: CaseEscalationParams) => enqueue(JOB_CASE_ESCALATION, p);
export const enqueuePartnerRegistration = (p: NewPartnerNotificationParams) => enqueue(JOB_PARTNER_REGISTRATION, p);
export const enqueuePartnerApproval = (p: PartnerApprovalNotificationParams) => enqueue(JOB_PARTNER_APPROVAL, p);
export const enqueuePartnerNoDocuments = (p: PartnerNoDocumentsParams) => enqueue(JOB_PARTNER_NO_DOCS, p);
export const enqueuePartnerOneDocument = (p: PartnerOneDocumentParams) => enqueue(JOB_PARTNER_ONE_DOC, p);
export const enqueuePeerDocReviewAck = (p: PeerDocReviewAckParams) => enqueue(JOB_PEER_DOC_REVIEW_ACK, p);
export const enqueueAuditAlert = (p: AuditAlertParams) => enqueue(JOB_AUDIT_ALERT, p);

// Wire job names to their handlers. Called at startup in the web process (so the
// inline fallback works with no Redis) and the worker (to process enqueued jobs).
// Single source of truth for which background jobs exist.
export function registerJobs(): void {
  registerJobHandler(JOB_CASE_ESCALATION, (data) =>
    notifyAdminsOfCaseEscalation(data as CaseEscalationParams),
  );
  registerJobHandler(JOB_PARTNER_REGISTRATION, (data) =>
    notifyAdminsOfPartnerRegistration(data as NewPartnerNotificationParams),
  );
  registerJobHandler(JOB_PARTNER_APPROVAL, (data) =>
    notifyAdminsOfPartnerApproval(data as PartnerApprovalNotificationParams),
  );
  registerJobHandler(JOB_PARTNER_NO_DOCS, (data) =>
    notifyAdminsOfPartnerNoDocuments(data as PartnerNoDocumentsParams),
  );
  registerJobHandler(JOB_PARTNER_ONE_DOC, (data) =>
    notifyAdminsOfPartnerOneDocument(data as PartnerOneDocumentParams),
  );
  registerJobHandler(JOB_PEER_DOC_REVIEW_ACK, (data) =>
    notifyAdminsOfPeerDocReviewAck(data as PeerDocReviewAckParams),
  );
  // occurredAt round-trips through JSON as a string when queued; rehydrate to a
  // Date so the handler works for BOTH the queued and inline paths.
  registerJobHandler(JOB_AUDIT_ALERT, (data) => {
    const d = data as AuditAlertParams;
    return notifyAdminsOfAuditAlert({ ...d, occurredAt: new Date(d.occurredAt) });
  });
}
