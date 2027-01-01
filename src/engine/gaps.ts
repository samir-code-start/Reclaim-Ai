import { MAX_AGREED_CREDIT_DAYS } from "./constants";
import type { GapAlert, Invoice } from "./types";

export function detectGaps(invoice: Invoice): GapAlert[] {
  const gaps: GapAlert[] = [];

  if (invoice.status === "unconfirmed") {
    gaps.push({
      code: "UNCONFIRMED_INVOICE",
      severity: "block",
      invoiceId: invoice.id,
      message: `Invoice ${invoice.invoiceNumber} is unconfirmed and excluded from calculations until reviewed.`,
    });
  }

  if (!invoice.hasWrittenAgreement) {
    gaps.push({
      code: "MISSING_WRITTEN_AGREEMENT",
      severity: "info",
      invoiceId: invoice.id,
      message: "No written terms recorded. The current estimate uses 15 days.",
    });
  } else if (invoice.agreedCreditDays === null || invoice.agreedCreditDays < 0) {
    gaps.push({
      code: "MISSING_AGREED_DAYS",
      severity: "block",
      invoiceId: invoice.id,
      message: "Written agreement selected, but agreed credit days is missing (blocks due-date calc).",
    });
  } else if (invoice.agreedCreditDays > MAX_AGREED_CREDIT_DAYS) {
    gaps.push({
      code: "AGREED_DAYS_CAPPED_45",
      severity: "warn",
      invoiceId: invoice.id,
      message: `Agreed ${invoice.agreedCreditDays}d exceeds statutory cap — capped at ${MAX_AGREED_CREDIT_DAYS}d (UNVERIFIED, confirm with CA).`,
    });
  }

  if (!invoice.acceptanceDate) {
    gaps.push({
      code: "MISSING_ACCEPTANCE_PROOF",
      severity: "warn",
      invoiceId: invoice.id,
      message: invoice.deliveryDate
        ? "Acceptance date missing — falling back to delivery date."
        : "Acceptance and delivery dates missing — falling back to invoice date.",
    });
  } else if (!invoice.deliveryDate) {
    gaps.push({
      code: "MISSING_DELIVERY_PROOF",
      severity: "info",
      invoiceId: invoice.id,
      message: "Delivery date missing (acceptance date is present).",
    });
  }

  if (invoice.unreadableFields.length > 0) {
    gaps.push({
      code: "UNREADABLE_FIELDS",
      severity: "warn",
      invoiceId: invoice.id,
      message: `Unreadable field(s) from scan: ${invoice.unreadableFields.join(", ")}.`,
    });
  }

  return gaps;
}
