import type { WorkspaceFact } from "@/lib/store";
import type { HistoryEvent } from "./history";
import { diffDaysUtc } from "./dates";
import { currentFacts, promiseReport } from "./promises";
import type { BuyerCaseResult, IsoDate } from "./types";

export interface DraftMemorySignals {
  overdueCount: number;
  missedPromises: number;
  keptPromises: number;
  hasDispute: boolean;
  priorFollowUps: number;
  hasPaymentClaim: boolean;
  recentPayment: boolean;
  recurringLate: boolean;
}

export interface MemorySignalItem {
  key:
    | "late_pattern"
    | "promises"
    | "follow_ups"
    | "dispute"
    | "payment_claim"
    | "recent_payment"
    | "insufficient_history";
  tone: "neutral" | "positive" | "warn" | "danger";
  label: string;
  sourceRefs: string[];
}

export interface BuyerMemorySummary {
  buyerId: string;
  asOf: IsoDate;
  hasSufficientHistory: boolean;
  paymentHistory: {
    settledCount: number;
    avgDaysLate: number | null;
    recurringLate: boolean;
    label: string;
  };
  promises: {
    kept: number;
    missed: number;
    overdue: number;
    reviewMatch: number;
    resolved: number;
    reliability: string;
  };
  followUps: {
    priorSentCount: number;
    lastSentDate: IsoDate | null;
  };
  disputes: {
    count: number;
    invoiceIds: string[];
  };
  latestReplyKind: string | null;
  hasUnverifiedPaymentClaim: boolean;
  recentPayment30d: boolean;
  outstandingOverduePaise: number;
  signals: MemorySignalItem[];
  sourceRefs: string[];
  recommendationReason: string;
  draftSignals: DraftMemorySignals;
}

/**
 * Pure, deterministic buyer memory summary derived strictly from confirmed,
 * non-rejected, non-superseded records matching this exact buyerId on or before asOf.
 */
export function buildBuyerMemory(
  buyerCase: BuyerCaseResult,
  historyEvents: HistoryEvent[] = [],
  facts: WorkspaceFact[] = [],
  asOf: IsoDate = buyerCase.asOf,
): BuyerMemorySummary {
  const buyerId = buyerCase.buyer.id;

  // Exclude rejected, pending, superseded, future-dated, and foreign-buyer history events.
  const supersededIds = new Set(
    historyEvents
      .filter((e) => e.buyerId === buyerId && e.reviewState === "confirmed" && e.supersedesEventId && e.businessDate <= asOf)
      .map((e) => e.supersedesEventId!),
  );
  const activeHistory = historyEvents.filter(
    (e) =>
      e.buyerId === buyerId &&
      e.businessDate <= asOf &&
      e.reviewState === "confirmed" &&
      !supersededIds.has(e.id),
  );

  // Confirmed active facts on or before asOf for this buyer only.
  const confirmedFacts = currentFacts(facts, asOf).filter(
    (f) => f.buyerId === buyerId && f.review === "confirmed",
  );

  const sourceRefs = new Set<string>();

  // 1. Historical payment delay across settled confirmed invoices.
  let settledCount = 0;
  let totalDelayDays = 0;
  const settledInvoiceIds: string[] = [];
  for (const item of buyerCase.invoices) {
    if (item.invoice.status !== "confirmed") continue;
    if (item.clock.value.blocked) continue;
    if (item.interest.value.principalRemainingPaise > 0) continue;
    const paidDates = item.payments
      .filter((p) => p.buyerId === buyerId && p.paidDate <= asOf)
      .map((p) => p.paidDate)
      .sort();
    const lastPaid = paidDates[paidDates.length - 1];
    if (!lastPaid) continue;
    settledCount += 1;
    totalDelayDays += diffDaysUtc(item.clock.value.appointedDueDate, lastPaid);
    settledInvoiceIds.push(item.invoice.id);
    sourceRefs.add(item.invoice.id);
  }
  const avgDaysLate = settledCount >= 2 ? Math.round(totalDelayDays / settledCount) : null;
  const recurringLate = settledCount >= 2 && avgDaysLate !== null && avgDaysLate > 0;
  const paymentHistoryLabel =
    settledCount < 2
      ? "Insufficient history"
      : avgDaysLate! > 0
        ? `Avg ${avgDaysLate}d late across ${settledCount} settled`
        : avgDaysLate === 0
          ? `On time across ${settledCount} settled`
          : `Avg ${Math.abs(avgDaysLate!)}d early across ${settledCount} settled`;

  // 2. Promise metrics from deterministic promiseReport.
  const report = promiseReport(buyerCase, facts);
  const missed = Math.max(0, report.resolved - report.kept);
  const overduePromises = report.rows.filter((r) => r.status === "Overdue").length;
  const reviewMatchPromises = report.rows.filter((r) => r.status === "Review match").length;
  const promiseRefs: string[] = [];
  for (const row of report.rows) {
    promiseRefs.push(row.fact.id);
    sourceRefs.add(row.fact.id);
  }

  // 3. Prior manually confirmed follow-ups (ignores unapproved drafts!).
  const sentFactRefs = confirmedFacts.filter((f) => f.kind === "markedSent");
  const sentHistRefs = activeHistory.filter((e) => e.kind === "handoff.marked_sent");
  const sentEntityIds = new Set<string>([
    ...sentFactRefs.map((f) => f.id),
    ...sentHistRefs.map((e) => e.entityId),
  ]);
  const sentDates = [
    ...sentFactRefs.map((f) => f.businessDate),
    ...sentHistRefs.map((e) => e.businessDate),
  ].sort();
  const lastSentDate = sentDates[sentDates.length - 1] ?? null;
  for (const id of sentEntityIds) sourceRefs.add(id);

  // 4. Unresolved confirmed disputes (scoped strictly to this buyer).
  const disputeFacts = confirmedFacts.filter((f) => f.kind === "dispute");
  const disputedInvoiceIds = Array.from(
    new Set(disputeFacts.map((f) => f.invoiceId).filter((id): id is string => Boolean(id))),
  );
  const disputeRefs = disputeFacts.map((f) => f.id);
  for (const id of [...disputeRefs, ...disputedInvoiceIds]) sourceRefs.add(id);

  // 5. Latest confirmed buyer response & unverified payment claim.
  const replyFacts = confirmedFacts.filter((f) => f.reply);
  const latestReply = replyFacts[replyFacts.length - 1];
  const latestReplyKind = latestReply?.reply?.decision.kind ?? null;
  if (latestReply) sourceRefs.add(latestReply.id);

  const receipts = [
    ...new Map(
      buyerCase.invoices
        .flatMap((i) => i.payments)
        .filter((p) => p.buyerId === buyerId && p.paidDate <= asOf)
        .map((p) => [p.id, p]),
    ).values(),
  ];
  const hasUnverifiedPaymentClaim = Boolean(
    latestReply?.reply?.decision.kind === "payment claim" &&
      !receipts.some(
        (p) =>
          p.paidDate >= latestReply.businessDate &&
          (!latestReply.invoiceId || latestReply.invoiceId === p.invoiceId) &&
          p.amountPaise === latestReply.reply?.decision.amountPaise,
      ),
  );

  // 6. Recent receipt within 30 days.
  const recentPayments = receipts.filter((p) => {
    const delta = diffDaysUtc(p.paidDate, asOf);
    return delta >= 0 && delta <= 30;
  });
  const recentPayment30d = recentPayments.length > 0;
  const recentPaymentRefs = recentPayments.map((p) => p.id);
  for (const id of recentPaymentRefs) sourceRefs.add(id);

  // Build explainable memory signals.
  const signals: MemorySignalItem[] = [];
  if (disputeFacts.length > 0) {
    signals.push({
      key: "dispute",
      tone: "danger",
      label: `${disputeFacts.length} unresolved confirmed dispute${disputeFacts.length === 1 ? "" : "s"}`,
      sourceRefs: disputeRefs,
    });
  }
  if (hasUnverifiedPaymentClaim && latestReply) {
    signals.push({
      key: "payment_claim",
      tone: "warn",
      label: "Payment claimed — verify bank receipt before marking paid",
      sourceRefs: [latestReply.id],
    });
  }
  if (report.resolved >= 3) {
    signals.push({
      key: "promises",
      tone: missed > 0 ? "warn" : "positive",
      label: `Promise history: ${report.reliability}${missed > 0 ? ` (${missed} missed)` : ""}`,
      sourceRefs: promiseRefs,
    });
  } else if (missed > 0 || overduePromises > 0) {
    signals.push({
      key: "promises",
      tone: "warn",
      label: `${overduePromises || missed} unkept promise${(overduePromises || missed) === 1 ? "" : "s"} recorded (below 3-promise threshold)`,
      sourceRefs: promiseRefs,
    });
  }
  if (recurringLate) {
    signals.push({
      key: "late_pattern",
      tone: "warn",
      label: paymentHistoryLabel,
      sourceRefs: settledInvoiceIds,
    });
  } else if (settledCount >= 2 && avgDaysLate !== null) {
    signals.push({
      key: "late_pattern",
      tone: "positive",
      label: paymentHistoryLabel,
      sourceRefs: settledInvoiceIds,
    });
  }
  if (sentEntityIds.size > 0) {
    signals.push({
      key: "follow_ups",
      tone: "neutral",
      label: `${sentEntityIds.size} prior sent follow-up${sentEntityIds.size === 1 ? "" : "s"}${lastSentDate ? ` (last ${lastSentDate})` : ""}`,
      sourceRefs: Array.from(sentEntityIds),
    });
  }
  if (recentPayment30d) {
    signals.push({
      key: "recent_payment",
      tone: "positive",
      label: `Recent receipt within 30 days`,
      sourceRefs: recentPaymentRefs,
    });
  }

  const hasSufficientHistory =
    settledCount >= 2 ||
    report.resolved >= 3 ||
    disputeFacts.length > 0 ||
    hasUnverifiedPaymentClaim ||
    sentEntityIds.size > 0;

  if (!hasSufficientHistory) {
    signals.push({
      key: "insufficient_history",
      tone: "neutral",
      label: "Insufficient history — using neutral baseline recommendation",
      sourceRefs: [],
    });
  }

  // Concise recommendation reason citing confirmed buyer memory.
  const reasonParts: string[] = [];
  if (disputeFacts.length > 0) reasonParts.push(`${disputeFacts.length} unresolved dispute${disputeFacts.length === 1 ? "" : "s"}`);
  if (hasUnverifiedPaymentClaim) reasonParts.push("unverified payment claim");
  if (missed > 0) reasonParts.push(`${missed} missed promise${missed === 1 ? "" : "s"}`);
  if (recurringLate && avgDaysLate !== null) reasonParts.push(`${avgDaysLate}-day recurring payment delay`);
  if (sentEntityIds.size > 0) reasonParts.push(`${sentEntityIds.size} prior follow-up${sentEntityIds.size === 1 ? "" : "s"} sent`);

  let recommendationReason: string;
  if (disputeFacts.length > 0) {
    recommendationReason = `${reasonParts.join(", ")} — confirm receipt/terms before escalating.`;
  } else if (hasUnverifiedPaymentClaim) {
    recommendationReason = `${reasonParts.join(", ")} — reconcile bank receipt before sending a demand.`;
  } else if (reasonParts.length > 0) {
    recommendationReason = `History shows ${reasonParts.join(", ")} — follow up with firm date/reference verification.`;
  } else if (recentPayment30d) {
    recommendationReason = "Recent confirmed receipt recorded — acknowledge payment and confirm schedule for remaining overdue balance.";
  } else {
    recommendationReason = "New buyer — insufficient payment history (baseline recommendation unchanged).";
  }

  const draftSignals: DraftMemorySignals = {
    overdueCount: buyerCase.principal.overdueCount,
    missedPromises: missed,
    keptPromises: report.kept,
    hasDispute: disputeFacts.length > 0,
    priorFollowUps: sentEntityIds.size,
    hasPaymentClaim: hasUnverifiedPaymentClaim,
    recentPayment: recentPayment30d,
    recurringLate,
  };

  return {
    buyerId,
    asOf,
    hasSufficientHistory,
    paymentHistory: {
      settledCount,
      avgDaysLate,
      recurringLate,
      label: paymentHistoryLabel,
    },
    promises: {
      kept: report.kept,
      missed,
      overdue: overduePromises,
      reviewMatch: reviewMatchPromises,
      resolved: report.resolved,
      reliability: report.reliability,
    },
    followUps: {
      priorSentCount: sentEntityIds.size,
      lastSentDate,
    },
    disputes: {
      count: disputeFacts.length,
      invoiceIds: disputedInvoiceIds,
    },
    latestReplyKind,
    hasUnverifiedPaymentClaim,
    recentPayment30d,
    outstandingOverduePaise: buyerCase.principal.overdue,
    signals,
    sourceRefs: Array.from(sourceRefs),
    recommendationReason,
    draftSignals,
  };
}
