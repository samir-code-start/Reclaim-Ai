import type { InvoiceComputation, PrincipalBreakdown } from "./types";

export function isOverdueForFollowUp(c: InvoiceComputation): boolean {
  return c.invoice.status === "confirmed" && !c.clock.value.blocked &&
    c.clock.value.daysOverdue > 0 && c.interest.value.principalRemainingPaise > 0;
}

/** Explain the same eligibility decision in the case, review and statement. */
export function exclusionReason(c: InvoiceComputation): string | null {
  if (isOverdueForFollowUp(c)) return null;
  if (c.invoice.status !== "confirmed") return "Held for confirmation";
  if (c.clock.value.disputed) return "Disputed";
  if (c.clock.value.blocked) return "Blocked pending evidence";
  if (!c.interest.value.principalRemainingPaise) return "Settled";
  return "Within terms";
}

export function addPaise(left: number, right: number): number {
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right) ||
      left < 0 || right < 0 || !Number.isSafeInteger(left + right)) {
    throw new RangeError("Invalid or unsafe paise total");
  }
  return left + right;
}

export function principalBreakdown(invoices: InvoiceComputation[]): PrincipalBreakdown {
  const totals = { open: 0, overdue: 0, withinTerms: 0, blocked: 0, held: 0, overdueCount: 0 };
  for (const item of invoices) {
    const amount = item.interest.value.principalRemainingPaise;
    if (item.invoice.status !== "confirmed") {
      totals.held = addPaise(totals.held, amount);
      continue;
    }
    totals.open = addPaise(totals.open, amount);
    if (item.clock.value.blocked) totals.blocked = addPaise(totals.blocked, amount);
    else if (isOverdueForFollowUp(item)) {
      totals.overdue = addPaise(totals.overdue, amount);
      totals.overdueCount++;
    } else totals.withinTerms = addPaise(totals.withinTerms, amount);
  }
  return totals;
}

export function overdueSummary(invoices: InvoiceComputation[]) {
  const eligible = invoices.filter(isOverdueForFollowUp);
  const first = eligible[0];
  if (!first) return null;

  let principal = 0;
  let interest = 0;
  let earliest = first.clock.value.appointedDueDate;
  let days = 0;
  for (const c of eligible) {
    principal += c.interest.value.principalRemainingPaise;
    interest += c.interest.value.interestPaise;
    if (c.clock.value.appointedDueDate < earliest) earliest = c.clock.value.appointedDueDate;
    days = Math.max(days, c.clock.value.daysOverdue);
  }
  const receipts = eligible.flatMap(c => c.payments);
  const paid = receipts.reduce((sum, p) => sum + p.amountPaise, 0);
  const total = principal + interest;
  if (![principal, interest, total, paid].every(Number.isSafeInteger)) return null;
  return { eligible, principal, interest, total, earliest, days, paid,
    lastPayment: receipts.length === 1 ? receipts[0]?.paidDate : undefined };
}
