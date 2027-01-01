import { overdueSummary } from "@/engine/eligibility";
import { formatDateDisplay, formatInrPaise } from "@/engine/format";
import type { DraftMemorySignals } from "@/engine/memory";
import type { BuyerCaseResult } from "@/engine/types";
import type { EmailDraftRequest } from "./schemas";

export function buildDraftContext(
  buyerCase: BuyerCaseResult,
  supplierName: string,
  channel: EmailDraftRequest["channel"],
  customNote: string,
  memorySignals?: DraftMemorySignals,
): EmailDraftRequest | null {
  const summary = overdueSummary(buyerCase.invoices);
  if (!summary || buyerCase.recommendation.stage === 0) return null;
  const { eligible, days, earliest, principal, paid, lastPayment } = summary;
  const terms = new Set(eligible.map(c => c.invoice.hasWrittenAgreement
    ? `written agreement (${c.clock.value.creditDaysApplied}-day credit clock)`
    : "15-day statutory MSMED clock (no written agreement)"));
  const isUnresponsive = Boolean(buyerCase.buyer.unresponsive);
  return {
    buyerName: buyerCase.buyer.name,
    supplierName,
    channel,
    stage: buyerCase.recommendation.stage,
    totalDueFormatted: formatInrPaise(principal),
    principalFormatted: formatInrPaise(principal),
    interestFormatted: "",
    appointedDueDateDisplay: formatDateDisplay(earliest),
    daysOverdue: days,
    invoiceNumbers: eligible.map(c => c.invoice.invoiceNumber).join(", "),
    invoiceCount: eligible.length,
    creditTermsSummary: [...terms].join("; ").length <= 120
      ? [...terms].join("; ")
      : "individual invoice terms (earliest due date shown)",
    partialPaidFormatted: paid > 0 ? formatInrPaise(paid) : "",
    lastPaymentDateDisplay: lastPayment ? formatDateDisplay(lastPayment) : "",
    hasMissingAcceptanceProof: eligible.some(c => !c.invoice.acceptanceDate),
    isUnresponsive,
    customNote: ["warm", "concise", "formal"].includes(customNote) ? customNote : "",
    hasExposure43Bh: false,
    asOfDisplay: formatDateDisplay(buyerCase.asOf),
    ...(memorySignals ? { memorySignals } : {}),
  };
}
