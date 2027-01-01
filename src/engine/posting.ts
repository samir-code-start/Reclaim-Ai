import type { Buyer, Invoice, Payment } from "./types";
import type { ParsedCsvInvoiceRow } from "./csv";
import { isValidIsoDate } from "./dates";
import { addPaise } from "./eligibility";

export const identityKey = (text: string) => text.trim().replace(/\s+/g, " ").toUpperCase();

export function availablePrincipal(invoice: Invoice, payments: Payment[]) {
  // Include later recorded allocations even when the user is reviewing a historical date.
  const allocated = payments.filter(p => p.invoiceId === invoice.id)
    .reduce((sum, p) => addPaise(sum, p.amountPaise), 0);
  return Math.max(0, invoice.principalPaise - allocated);
}

export function receiptIssue(invoices: Invoice[], payments: Payment[], payment: Payment, asOf: string, today: string) {
  const invoice = invoices.find(i => i.id === payment.invoiceId && i.buyerId === payment.buyerId);
  if (!invoice || invoice.status !== "confirmed") return "Select a confirmed invoice for this buyer.";
  if (!payment.id || payments.some(p => p.id === payment.id)) return "Receipt already recorded.";
  if (!isValidIsoDate(payment.paidDate) || payment.paidDate < invoice.invoiceDate ||
      payment.paidDate > asOf || payment.paidDate > today) {
    return "Choose a date from issue through the earlier of today and the reporting date.";
  }
  if (!Number.isSafeInteger(payment.amountPaise) || payment.amountPaise <= 0 ||
      payment.amountPaise > availablePrincipal(invoice, payments)) {
    return "Amount must be positive and within the balance after all recorded payments.";
  }
  const reference = identityKey(payment.reference ?? "");
  if (reference && payments.some(p => identityKey(p.reference ?? "") === reference)) {
    return "This receipt reference is already in the ledger. Check payment history.";
  }
  if (payments.some(p => p.buyerId === payment.buyerId && p.paidDate === payment.paidDate &&
      p.amountPaise === payment.amountPaise && (!reference || !p.reference?.trim()))) {
    return "A similar receipt needs reconciliation. Check both references before posting.";
  }
  return null;
}

type Candidate = Pick<Invoice, "buyerId" | "invoiceNumber" | "invoiceDate" | "principalPaise" |
  "deliveryDate" | "acceptanceDate" | "hasWrittenAgreement" | "agreedCreditDays" | "sourceFingerprint">;

function registerKey(i: Pick<Candidate,"invoiceNumber" | "invoiceDate">) {
  const year = Number(i.invoiceDate.slice(0,4)) - (i.invoiceDate.slice(5,7) < "04" ? 1 : 0);
  return year + ":" + identityKey(i.invoiceNumber);
}

// A workspace currently represents one supplier. Check the entire register before buyer assignment.
export function invoiceMatch(candidate: Candidate, invoices: Invoice[]) {
  const key = registerKey(candidate);
  const matches = invoices.filter(i => registerKey(i) === key ||
    (candidate.sourceFingerprint && i.sourceFingerprint === candidate.sourceFingerprint));
  const found = matches[0];
  if (!found) return null;
  const same = matches.length === 1 && registerKey(found) === key &&
    found.buyerId === candidate.buyerId && found.invoiceDate === candidate.invoiceDate &&
    found.principalPaise === candidate.principalPaise && found.deliveryDate === candidate.deliveryDate &&
    found.acceptanceDate === candidate.acceptanceDate && found.hasWrittenAgreement === candidate.hasWrittenAgreement &&
    found.agreedCreditDays === candidate.agreedCreditDays;
  return same ? {kind:"duplicate", reason:"This invoice is already recorded. Existing receipts were preserved."}
    : {kind:"conflict", reason:"This file or invoice number conflicts with an existing record. Review the original before posting."};
}

export function reconcile(rows: ParsedCsvInvoiceRow[], buyers: Buyer[], invoices: Invoice[]) {
  const additions: { row: ParsedCsvInvoiceRow; buyerId?: string }[] = [];
  const holds: {row: ParsedCsvInvoiceRow; reason: string}[] = [];
  const duplicates: ParsedCsvInvoiceRow[] = [];
  let amountPaise = 0;
  const groups = new Map<string, Set<string>>();
  const registers = new Set<string>();
  const repeated = new Set<string>();
  for (const row of rows) {
    const name = identityKey(row.buyerName);
    for (const [key,value] of [
      ["name:"+name, JSON.stringify([row.buyerGstin,row.buyerEmail.toLowerCase(),row.buyerPhone])],
      ...(row.buyerGstin ? [["gst:"+row.buyerGstin,name] as const] : []),
    ] as const) {
      const values = groups.get(key) ?? new Set<string>();
      values.add(value);
      groups.set(key, values);
    }
    const key = registerKey(row);
    if (registers.has(key)) repeated.add(key);
    registers.add(key);
  }
  for (const row of rows) {
    const name = identityKey(row.buyerName);
    const candidates = buyers.filter(b => identityKey(b.name) === name ||
      (row.buyerGstin && row.buyerGstin === b.gstin?.toUpperCase()));
    const buyer = candidates[0];
    const id = buyer?.id;
    const match = invoiceMatch({...row,buyerId:id ?? ""}, invoices);
    let reason = row.conflict;
    if (repeated.has(registerKey(row))) reason = "Invoice register conflict in this file";
    if ((groups.get("name:"+name)?.size ?? 0) > 1 || (groups.get("gst:"+row.buyerGstin)?.size ?? 0) > 1)
      reason = "Conflicting identities or contacts in this file";
    if (buyer && (candidates.length !== 1 || identityKey(buyer.name) !== name ||
      (row.buyerGstin && row.buyerGstin !== buyer.gstin?.toUpperCase()) ||
      (row.buyerEmail && row.buyerEmail.toLowerCase() !== buyer.email.toLowerCase()) ||
      (row.buyerPhone && row.buyerPhone !== buyer.phone))) reason = "Verify buyer registration and contact separately";
    if (match?.kind === "conflict") reason = match.reason;
    if (!reason && match?.kind === "duplicate") {
      duplicates.push(row);
      continue;
    }
    if (buyer && !row.buyerGstin) reason ??= "Name alone cannot identify an existing buyer. Verify GSTIN or select the buyer manually.";
    if (row.principalPaise > 100_000_000_000) reason = "Amount exceeds invoice entry limit";
    if (reason) holds.push({row, reason});
    else {
      additions.push({row,buyerId:id});
      amountPaise = addPaise(amountPaise,row.principalPaise);
    }
  }
  return { additions, holds, duplicates, amountPaise };
}
