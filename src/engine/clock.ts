import {
  DEFAULT_CREDIT_DAYS,
  MAX_AGREED_CREDIT_DAYS,
  UNVERIFIED_NOTES,
} from "./constants";
import { addDaysUtc, diffDaysUtc, formatIsoUtc, parseIso } from "./dates";
import type { Calc, Invoice, InvoiceClockResult, IsoDate } from "./types";

/**
 * Returns the Indian financial year end (31 March) on or after `iso`.
 * E.g. 2026-12-22 -> 2027-03-31; 2026-02-10 -> 2026-03-31; 2026-03-31 -> 2026-03-31.
 */
export function computeNextFyEnd(iso: IsoDate): IsoDate {
  const { year, month } = parseIso(iso);
  const fyEndYear = month >= 4 ? year + 1 : year;
  return formatIsoUtc(fyEndYear, 3, 31);
}

/**
 * Computes MSMED Act Sec 15 appointed due date, next FY end (31 Mar), and days overdue.
 * Base date fallback order: acceptanceDate ?? deliveryDate ?? invoiceDate.
 * Credit period: if written agreement -> min(agreedCreditDays, 45); else 15.
 * Written agreement with missing agreedCreditDays blocks calculation.
 */
export function computeClock(invoice: Invoice, asOf: IsoDate, disputed = false): Calc<InvoiceClockResult> {
  const baseDate = invoice.acceptanceDate ?? invoice.deliveryDate ?? invoice.invoiceDate;
  const baseSource: InvoiceClockResult["baseSource"] = invoice.acceptanceDate
    ? "acceptanceDate"
    : invoice.deliveryDate
      ? "deliveryDate"
      : "invoiceDate";

  const nextFyEndDate = computeNextFyEnd(asOf);
  const unverifiedNotes: string[] = [];

  const assumed = baseSource !== "acceptanceDate";
  if (assumed) unverifiedNotes.push("Acceptance missing. Review the assumed base from " + baseSource + ".");
  const held=invoice.status!=="confirmed";
  if (held || disputed || (invoice.hasWrittenAgreement && !Number.isSafeInteger(invoice.agreedCreditDays))) {
    const reason = held ? "Awaiting confirmation. Calculations are on hold." : disputed ? "Objection recorded. Review the disputed dates and terms." :
      "Written agreement marked true, but agreed credit days is missing.";
    return {
      value: {
        baseDate, assumed, disputed, warningFyEnd:null,
        baseSource,
        creditDaysApplied: 0,
        cappedAt45: false,
        appointedDueDate: baseDate,
        interestStartDate: addDaysUtc(baseDate, 1),
        nextFyEndDate,
        daysOverdue: 0,
        blocked: true,
        blockReason: reason,
      },
      formula: "BLOCKED · " + reason,
      inputs: {
        baseDate,
        baseSource,
        hasWrittenAgreement: invoice.hasWrittenAgreement,
        agreedCreditDays: invoice.agreedCreditDays,
        asOf,
      },
      unverifiedNotes,
    };
  }

  let creditDaysApplied = DEFAULT_CREDIT_DAYS;
  let cappedAt45 = false;

  if (invoice.hasWrittenAgreement && invoice.agreedCreditDays !== null) {
    if (invoice.agreedCreditDays > MAX_AGREED_CREDIT_DAYS) {
      creditDaysApplied = MAX_AGREED_CREDIT_DAYS;
      cappedAt45 = true;
      unverifiedNotes.push(UNVERIFIED_NOTES.agreedCap);
    } else {
      creditDaysApplied = Math.max(0, invoice.agreedCreditDays);
    }
  }

  const appointedDueDate = addDaysUtc(baseDate, creditDaysApplied);
  const interestStartDate = addDaysUtc(appointedDueDate, 1);
  const rawDays = diffDaysUtc(appointedDueDate, asOf);
  const daysOverdue = Math.max(0, rawDays);

  const formula = invoice.hasWrittenAgreement
    ? `${baseSource} (${baseDate}) + min(${invoice.agreedCreditDays}d, ${MAX_AGREED_CREDIT_DAYS}d) = ${appointedDueDate}; overdue = max(0, ${asOf} - ${appointedDueDate}) = ${daysOverdue}d`
    : `${baseSource} (${baseDate}) + ${DEFAULT_CREDIT_DAYS}d default = ${appointedDueDate}; overdue = max(0, ${asOf} - ${appointedDueDate}) = ${daysOverdue}d`;

  return {
    value: {
      baseDate, assumed, disputed, warningFyEnd:computeNextFyEnd(appointedDueDate),
      baseSource,
      creditDaysApplied,
      cappedAt45,
      appointedDueDate,
      interestStartDate,
      nextFyEndDate,
      daysOverdue,
      blocked: false,
    },
    formula,
    inputs: {
      baseDate,
      baseSource,
      hasWrittenAgreement: invoice.hasWrittenAgreement,
      agreedCreditDays: invoice.agreedCreditDays,
      creditDaysApplied,
      cappedAt45,
      asOf,
      nextFyEndDate,
    },
    unverifiedNotes,
  };
}

// The comparison uses invoice date when acceptance is absent, even if delivery exists.
export function referenceClocks(invoice: Invoice, asOf: IsoDate, disputed: boolean) {
  const input = {...invoice, deliveryDate:null};
  const assumedDays = invoice.hasWrittenAgreement && invoice.agreedCreditDays === null;
  const warning = computeClock({...input, agreedCreditDays:assumedDays ? 45 : invoice.agreedCreditDays},asOf,disputed);
  const recovery = computeClock({...input,hasWrittenAgreement:true,agreedCreditDays:45},asOf,disputed);
  if (!recovery.value.blocked) {
    recovery.formula = "Reference recovery · " + recovery.value.baseDate + " + fixed 45 days = " + recovery.value.appointedDueDate;
    recovery.inputs = {baseDate:recovery.value.baseDate,baseSource:recovery.value.baseSource,asOf,fixedDays:45};
    recovery.value.warningFyEnd = warning.value.warningFyEnd;
    if (assumedDays) recovery.unverifiedNotes.push("Missing written days assumed to be 45 for the comparison only.");
  }
  return {recovery, warning};
}
