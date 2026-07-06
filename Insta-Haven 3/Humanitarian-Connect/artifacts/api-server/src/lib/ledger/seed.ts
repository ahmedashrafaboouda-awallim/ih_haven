import { db, ledgerEventsTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "../logger.js";
import { emit } from "./service.js";

// In dev, if the ledger is empty, mint a small set of demo events so the
// /ledger UI has something to show on first boot. No-op if any rows exist.
//
// These events are real: they go through the full sign-and-chain pipeline
// and are byte-for-byte indistinguishable from production events. They
// just describe synthetic activity. We deliberately don't tag them with
// a "demo: true" flag — that would let an operator hide real events by
// mislabeling them. Instead, the seed is gated on NODE_ENV !== production.
export async function seedDemoLedgerIfEmpty(): Promise<void> {
  if (process.env.NODE_ENV === "production") return;

  const countResult = await db.execute<{ count: string }>(
    sql`SELECT COUNT(*)::text AS count FROM ledger_events`,
  );
  const count = Number(countResult.rows[0]?.count ?? "0");
  if (count > 0) return;

  logger.info("Seeding demo ledger events for first boot");

  const samples: Array<Parameters<typeof emit>[0]> = [
    { type: "org_verified", actorOrgSlug: "rahmacare-platform", subject: { orgSlug: "wafa-hospital", verifiedTier: "verified_initiator", reviewedBy: "platform" } },
    { type: "org_verified", actorOrgSlug: "rahmacare-platform", subject: { orgSlug: "rahma-kitchen-rafah", verifiedTier: "verified_initiator", reviewedBy: "platform" } },
    { type: "trust_score_updated", actorOrgSlug: "wafa-hospital", subject: { orgSlug: "wafa-hospital", scoreBefore: 712, scoreAfter: 738, axes: { transparency: 92, delivery: 85 } } },
    { type: "donation_received", actorOrgSlug: "rahma-kitchen-rafah", subject: { orgSlug: "rahma-kitchen-rafah", currency: "USD", amount: 1250, source: "stripe", batchId: "btch_kQa12" } },
    { type: "aid_distribution", actorOrgSlug: "rahma-kitchen-rafah", subject: { orgSlug: "rahma-kitchen-rafah", governorate: "Rafah", area: "Tel al-Sultan", beneficiaryCount: 312, kind: "hot_meals" } },
    { type: "case_closed", actorOrgSlug: "wafa-hospital", subject: { caseRef: "C-2031", category: "medical_supply", outcome: "resolved", durationDays: 4 } },
    { type: "donation_received", actorOrgSlug: "rahma-kitchen-rafah", subject: { orgSlug: "rahma-kitchen-rafah", currency: "EUR", amount: 480, source: "stripe", batchId: "btch_kQa18" } },
    { type: "aid_distribution", actorOrgSlug: "wafa-hospital", subject: { orgSlug: "wafa-hospital", governorate: "Khan Younis", area: "Al-Amal", beneficiaryCount: 87, kind: "medical_supplies" } },
    { type: "invoice_issued", actorOrgSlug: "rahmacare-platform", subject: { orgSlug: "wafa-hospital", currency: "USD", amount: 49, period: "2026-04", tier: "verified_initiator" } },
    { type: "trust_score_updated", actorOrgSlug: "rahma-kitchen-rafah", subject: { orgSlug: "rahma-kitchen-rafah", scoreBefore: 654, scoreAfter: 689, axes: { transparency: 88, beneficiary: 81 } } },
    { type: "case_closed", actorOrgSlug: "wafa-hospital", subject: { caseRef: "C-2034", category: "shelter", outcome: "resolved", durationDays: 2 } },
    { type: "federation_joined", actorOrgSlug: "wafa-hospital", subject: { orgSlug: "wafa-hospital", federationSlug: "gaza-medical-coalition" } },
    { type: "case_closed", actorOrgSlug: "rahma-kitchen-rafah", subject: { caseRef: "C-2037", category: "food_water", outcome: "resolved", durationDays: 1 } },
    { type: "governance_decision", actorOrgSlug: "rahmacare-council", subject: { proposalRef: "P-014", title: "Quarterly transparency baseline", outcome: "passed", forVotes: 11, againstVotes: 2 } },
    { type: "crisis_declared", actorOrgSlug: "rahmacare-platform", subject: { region: "North Gaza", severity: "critical", source: "GDACS+local", crisisRef: "CR-2026-07" } },
    { type: "aid_distribution", actorOrgSlug: "rahma-kitchen-rafah", subject: { orgSlug: "rahma-kitchen-rafah", governorate: "Rafah", area: "Mawasi", beneficiaryCount: 540, kind: "water_jugs" } },
    { type: "donation_received", actorOrgSlug: "wafa-hospital", subject: { orgSlug: "wafa-hospital", currency: "USD", amount: 7400, source: "stripe", batchId: "btch_kQa31" } },
    { type: "trust_score_updated", actorOrgSlug: "wafa-hospital", subject: { orgSlug: "wafa-hospital", scoreBefore: 738, scoreAfter: 751, axes: { delivery: 89, beneficiary: 84 } } },
    { type: "case_closed", actorOrgSlug: "wafa-hospital", subject: { caseRef: "C-2041", category: "medical_evac", outcome: "resolved", durationDays: 6 } },
    { type: "receipt_issued", actorOrgSlug: "rahma-kitchen-rafah", subject: { orgSlug: "rahma-kitchen-rafah", receiptRef: "R-A12-2026-04-02", currency: "USD", amount: 1250 } },
    { type: "aid_distribution", actorOrgSlug: "wafa-hospital", subject: { orgSlug: "wafa-hospital", governorate: "Khan Younis", area: "Bani Suheila", beneficiaryCount: 124, kind: "medical_supplies" } },
    { type: "donation_received", actorOrgSlug: "rahma-kitchen-rafah", subject: { orgSlug: "rahma-kitchen-rafah", currency: "USD", amount: 320, source: "stripe", batchId: "btch_kQa42" } },
    { type: "case_closed", actorOrgSlug: "rahma-kitchen-rafah", subject: { caseRef: "C-2046", category: "food_water", outcome: "resolved", durationDays: 1 } },
    { type: "governance_decision", actorOrgSlug: "rahmacare-council", subject: { proposalRef: "P-015", title: "Add Spanish UI", outcome: "passed", forVotes: 13, againstVotes: 0 } },
    { type: "trust_score_updated", actorOrgSlug: "rahma-kitchen-rafah", subject: { orgSlug: "rahma-kitchen-rafah", scoreBefore: 689, scoreAfter: 702, axes: { responsiveness: 91 } } },
    { type: "aid_distribution", actorOrgSlug: "rahma-kitchen-rafah", subject: { orgSlug: "rahma-kitchen-rafah", governorate: "Rafah", area: "Tel al-Sultan", beneficiaryCount: 412, kind: "hot_meals" } },
    { type: "case_closed", actorOrgSlug: "wafa-hospital", subject: { caseRef: "C-2049", category: "shelter", outcome: "resolved", durationDays: 3 } },
    { type: "invoice_issued", actorOrgSlug: "rahmacare-platform", subject: { orgSlug: "rahma-kitchen-rafah", currency: "USD", amount: 49, period: "2026-04", tier: "verified_initiator" } },
    { type: "receipt_issued", actorOrgSlug: "wafa-hospital", subject: { orgSlug: "wafa-hospital", receiptRef: "R-W14-2026-04-02", currency: "USD", amount: 7400 } },
    { type: "trust_score_updated", actorOrgSlug: "wafa-hospital", subject: { orgSlug: "wafa-hospital", scoreBefore: 751, scoreAfter: 763, axes: { transparency: 94 } } },
  ];

  // Sequential emit so the chain hashes properly. (emit() is serialized
  // by an advisory lock anyway, but doing them awaited here keeps the
  // boot log clean.)
  for (const sample of samples) {
    await emit(sample);
  }

  logger.info({ count: samples.length }, "Demo ledger events seeded");
}
