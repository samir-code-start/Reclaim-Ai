import { exclusionReason, isOverdueForFollowUp } from "./eligibility";
import { LEGAL_DISCLAIMER } from "./constants";
import { formatDateDisplay, formatInrPaise } from "./format";
import type { BuyerCaseResult, SupplierProfile } from "./types";

/**
 * Generates an audit-ready MSEFC Case Summary in Markdown (pure deterministic, zero AI).
 */
export function buildMsefcCaseMarkdown(
  buyerCase: BuyerCaseResult,
  profile: SupplierProfile,
): string {
  const lines: string[] = [];

  lines.push(`# MSEFC Case Summary — ${buyerCase.buyer.name}`);
  lines.push("");
  lines.push(`> **${LEGAL_DISCLAIMER}**`);
  lines.push(`> Reporting date **${formatDateDisplay(buyerCase.asOf)}** (whole-paise integer engine, RBI bank rate ${(buyerCase.bankRateBps / 100).toFixed(2)}% p.a., 3× = ${((buyerCase.bankRateBps * 3) / 100).toFixed(2)}% p.a.).`);
  lines.push("");

  lines.push("## 1. Parties");
  lines.push(`- **Supplier:** ${profile.name} (${profile.supplierClass.toUpperCase()}, ${profile.udyamRegistered ? "Udyam-registered" : "Not Udyam-registered"}, ${profile.isTrader ? "Trader" : "Non-trader"})`);
  if (profile.gstin) lines.push(`- **Supplier GSTIN:** ${profile.gstin}`);
  lines.push(`- **Buyer:** ${buyerCase.buyer.name}`);
  lines.push(`- **Buyer Contact:** ${buyerCase.buyer.email}${buyerCase.buyer.phone ? ` | ${buyerCase.buyer.phone}` : ""}`);
  if (buyerCase.buyer.gstin) lines.push(`- **Buyer GSTIN:** ${buyerCase.buyer.gstin}`);
  lines.push("");

  lines.push("## Overdue principal for review");
  lines.push(`- **Overdue principal:** ${formatInrPaise(buyerCase.principal.overdue)}`);
  lines.push("Interest estimates are excluded. Verify eligibility and supporting records independently.");
  for (const c of buyerCase.invoices.filter(isOverdueForFollowUp)) {
    lines.push(`- ${c.invoice.invoiceNumber} · due ${c.clock.value.appointedDueDate} · ${formatInrPaise(c.interest.value.principalRemainingPaise)}`);
  }
  lines.push("", "## Account statement", "");
  for (const item of buyerCase.invoices) {
    const reason = exclusionReason(item);
    if (reason && item.invoice.status === "confirmed") {
      lines.push(`- Excluded from follow-up · ${item.invoice.invoiceNumber} · ${reason} · ${formatInrPaise(item.interest.value.principalRemainingPaise)}`);
    }
  }
  const {policy}=buyerCase;
  lines.push(`- ${policy.version} · ${policy.reason}`,policy.calendarBasis,policy.allocationBasis);
  lines.push(`- Bank rate source · ${policy.rate.source} ${policy.rate.sourceUrl??""} · retrieved ${policy.rate.retrievedAt??"unknown"} · effective ${policy.rate.effectiveDate??"unknown"}`);
  lines.push(`- Raw Stage ${buyerCase.stage} · suggested Stage ${buyerCase.recommendation.stage}. ${buyerCase.recommendation.guidance}`);
  lines.push(`- ${policy.comparisonVersion} · ${policy.referenceBasis}`);
  lines.push(`- Later issue dates excluded · ${buyerCase.futureInvoiceCount} · disputed principal within blocked items ${formatInrPaise(buyerCase.disputedPaise)}`);
  const { open, withinTerms, blocked } = buyerCase.principal;
  lines.push(`- Open principal including overdue: ${formatInrPaise(open)}`);
  lines.push(`- Within terms: ${formatInrPaise(withinTerms)}`);
  lines.push(`- Blocked pending review: ${formatInrPaise(blocked)}`);
  lines.push(`- Held invoices excluded: ${buyerCase.unconfirmedInvoiceCount}`);
  lines.push(`- Estimated interest across the account: ${formatInrPaise(buyerCase.totalInterestPaise)}`);
  lines.push(`- Included estimate on settled principal for separate review · ${formatInrPaise(buyerCase.residualInterestPaise)}`);
  lines.push(`- Reference estimate only · ${formatInrPaise(buyerCase.reference.interestPaise)}`);
  lines.push("", "| Invoice | Due | Original | Paid | Open principal | Estimated interest |",
    "|---|---|---:|---:|---:|---:|");
  const confirmed = buyerCase.invoices.filter(c => c.invoice.status === "confirmed");
  for (const c of confirmed) {
    const clock = c.clock.value;
    const details = c.interest.value;
    lines.push(`| ${c.invoice.invoiceNumber} | ${clock.blocked ? "Blocked" : clock.appointedDueDate} | ${formatInrPaise(c.invoice.principalPaise)} | ${formatInrPaise(details.totalPaidPaise)} | ${formatInrPaise(details.principalRemainingPaise)} | ${clock.blocked ? "Pending" : formatInrPaise(details.interestPaise)} |`);
  }
  lines.push("");
  for (const c of confirmed) {
    lines.push(`### Invoice ${c.invoice.invoiceNumber}`);
    lines.push(`- **Clock Formula:** \`${c.clock.formula}\``);
    lines.push(`- **Interest Formula:** \`${c.interest.formula}\``);
    lines.push(`- Raw Stage ${c.rawStage} · ${c.clock.value.assumed?"assumed base":"recorded acceptance"} · warning FY ends ${c.clock.value.warningFyEnd??"pending"}`);
    lines.push(`- ${c.exposure43Bh.formula} Flagged principal ${formatInrPaise(Number(c.exposure43Bh.inputs.flaggedPrincipalPaise))}.`);
    const ref=c.reference;
    if (!c.clock.value.disputed) {
      lines.push(`- Reference only · warning ${ref.warningDate} · FY ends ${ref.warningFyEnd} · recovery ${ref.clock.value.appointedDueDate} · interest from ${ref.clock.value.interestStartDate} · estimate ${formatInrPaise(ref.interest.value.interestPaise)}`);
      lines.push(...ref.clock.unverifiedNotes);
    }
    if (c.payments.length > 0) {
      lines.push("- **Recorded Payments:**");
      for (const p of c.payments) {
        lines.push(`  - ${formatDateDisplay(p.paidDate)}: ${formatInrPaise(p.amountPaise)}${p.reference ? ` (Ref: ${p.reference})` : ""}`);
      }
    }
    if (c.interest.value.periods.length > 0) {
      lines.push("- **Month-by-Month Interest Audit:**");
      lines.push("");
      lines.push("  | From | To | Days | Type | Opening | Interest | Closing |");
      lines.push("  |---|---|---:|---|---:|---:|---:|");
      for (const row of c.interest.value.periods) {
        lines.push(
          `  | ${row.from} | ${row.to} | ${row.days} | ${row.kind === "full_month_compound" ? "Compound" : "Partial"} | ${formatInrPaise(row.openingPaise)} | ${formatInrPaise(row.interestPaise)} | ${formatInrPaise(row.closingPaise)} |`,
        );
      }
    }
    lines.push("");
  }

  if (confirmed.some(c => c.gaps.length > 0)) {
    lines.push("## 4. Evidence Gaps & Alerts");
    for (const g of confirmed.flatMap(c => c.gaps)) {
      lines.push(`- **[${g.severity.toUpperCase()}]** ${g.message}`);
    }
    lines.push("");
  }

  if (buyerCase.unverifiedNotes.length > 0) {
    lines.push("## 5. Statutory Assumptions Marked UNVERIFIED");
    for (const n of buyerCase.unverifiedNotes) {
      lines.push(`- ${n}`);
    }
    lines.push("");
  }

  lines.push("---");
  lines.push(`*${LEGAL_DISCLAIMER}*`);
  return lines.join("\n");
}
