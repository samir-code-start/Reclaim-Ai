import { isValidIsoDate } from "./dates";
import { parseRupeesToPaise } from "./format";
import type { BuyerCaseResult, IsoDate, Paise } from "./types";

export const CSV_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const CSV_MAX_ROWS = 2000;

export const CSV_TEMPLATE = "buyer_name,invoice_number,invoice_date,amount_rupees,buyer_gstin,buyer_email,buyer_phone,delivery_date,acceptance_date,has_written_agreement,agreed_credit_days";

function calendar(raw: string) {
  return raw.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1");
}

export interface ParsedCsvInvoiceRow {
  conflict?: string;
  rowNumber: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerGstin: string;
  invoiceNumber: string;
  invoiceDate: IsoDate;
  deliveryDate: IsoDate | null;
  acceptanceDate: IsoDate | null;
  principalPaise: Paise;
  hasWrittenAgreement: boolean;
  agreedCreditDays: number | null;
}

export interface RejectedCsvRow {
  rowNumber: number;
  reason: string;
  raw: Record<string, string>;
}

export interface CsvImportResult {
  accepted: ParsedCsvInvoiceRow[];
  rejected: RejectedCsvRow[];
  rejectedCsv: string;
  warnings?: string[];
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/** Prevents spreadsheet CSV formula injection on exported error files. */
function escapeCsvCell(value: string): string {
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(value);
  const safe = needsFormulaGuard ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

function normKey(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pick(row: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    const val = row[k];
    if (val !== undefined && val !== "") return val.trim();
  }
  return "";
}

function parseBool(val: string): boolean {
  const v = val.trim().toLowerCase();
  return v === "true" || v === "yes" || v === "1" || v === "y";
}

export function buildRejectedCsv(rejected: RejectedCsvRow[], headers: string[]): string {
  const cols = ["row_number", "error_reason", ...headers];
  const lines = [cols.map(escapeCsvCell).join(",")];
  for (const item of rejected) {
    const vals = [
      String(item.rowNumber),
      item.reason,
      ...headers.map((h) => item.raw[normKey(h)] ?? ""),
    ];
    lines.push(vals.map(escapeCsvCell).join(","));
  }
  return lines.join("\n");
}

/**
 * Pure deterministic CSV invoice loader & validator.
 * Checks size/row caps, date validity, positive integer paise conversion,
 * and deduplicates per (buyerName, invoiceNumber).
 */
export function parseInvoicesCsv(csvText: string): CsvImportResult {
  const byteSize = new TextEncoder().encode(csvText).byteLength;
  if (byteSize > CSV_MAX_BYTES) {
    return {
      accepted: [],
      rejected: [{ rowNumber: 0, reason: "CSV exceeds 2 MB limit.", raw: {} }],
      rejectedCsv: buildRejectedCsv([{ rowNumber: 0, reason: "CSV exceeds 2 MB limit.", raw: {} }], []),
    };
  }

  const rawLines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);

  if (rawLines.length < 2) {
    const err: RejectedCsvRow[] = [
      { rowNumber: 0, reason: "CSV must include a header row and at least 1 data row.", raw: {} },
    ];
    return { accepted: [], rejected: err, rejectedCsv: buildRejectedCsv(err, []) };
  }

  const headers = splitCsvLine(rawLines[0] ?? "");
  const normHeaders = headers.map(normKey);
  const warnings: string[] = [];
  const groups = [
    ["buyername","buyer","company","customer"], ["buyeremail","email"], ["buyerphone","buyerwhatsapp","phone","mobile"],
    ["buyergstin","gstin"], ["invoicenumber","invoiceno","invno","invoice"], ["invoicedate","date"],
    ["deliverydate","delivery"], ["acceptancedate","acceptance","grndate"],
    ["amountrupees","amount","principal","principalrupees","total","principalpaise","paise"],
    ["haswrittenagreement","writtenagreement","written"], ["agreedcreditdays","creditdays","termsdays"],
  ];
  const unknown = headers.filter(h => !groups.flat().includes(normKey(h)));
  const problem = normHeaders.some(h => /paid|payment|receipt|status|outstanding|balance|creditnote|settled|collected/i.test(h))
    ? "Report, receipt or status columns cannot be imported safely. Reconcile against original invoices and record receipts separately."
    : new Set(normHeaders).size !== headers.length || groups.some(g => g.filter(h => normHeaders.includes(h)).length > 1)
      ? "Repeated or ambiguous columns. Provide only one column for each field." : "";
  if (problem) {
    const rejected = [{ rowNumber: 1, reason: problem, raw: {} }];
    return { accepted: [], rejected, rejectedCsv: buildRejectedCsv(rejected,headers) };
  }
  if (unknown.length) warnings.push("Ignored columns: " + unknown.join(", "));
  const dataLines = rawLines.slice(1);

  if (dataLines.length > CSV_MAX_ROWS) {
    const err: RejectedCsvRow[] = [
      { rowNumber: 0, reason: `CSV exceeds ${CSV_MAX_ROWS} row limit.`, raw: {} },
    ];
    return { accepted: [], rejected: err, rejectedCsv: buildRejectedCsv(err, headers) };
  }

  const accepted: ParsedCsvInvoiceRow[] = [];
  const rejected: RejectedCsvRow[] = [];
  const seenKeys = new Map<string, ParsedCsvInvoiceRow>();

  for (let i = 0; i < dataLines.length; i++) {
    const rowNumber = i + 2;
    const cells = splitCsvLine(dataLines[i] ?? "");
    const raw: Record<string, string> = {};
    normHeaders.forEach((h, idx) => {
      raw[h] = cells[idx] ?? "";
    });

    if (cells.length !== headers.length || ((dataLines[i]?.match(/"/g)?.length ?? 0) % 2 !== 0)) {
      rejected.push({ rowNumber, reason: "Check quoting and column count", raw });
      continue;
    }
    const buyerName = pick(raw, ["buyername", "buyer", "company", "customer"]);
    let buyerEmail = pick(raw, ["buyeremail", "email"]);
    let buyerPhone = pick(raw, ["buyerphone", "buyerwhatsapp", "phone", "mobile"]);
    const buyerGstin = pick(raw, ["buyergstin", "gstin"]).toUpperCase();
    const invoiceNumber = pick(raw, ["invoicenumber", "invoiceno", "invno", "invoice"]);
    const invoiceDate = calendar(pick(raw, ["invoicedate", "date"]));
    const deliveryDateRaw = calendar(pick(raw, ["deliverydate", "delivery"]));
    const acceptanceDateRaw = calendar(pick(raw, ["acceptancedate", "acceptance", "grndate"]));
    const amountRaw = pick(raw, ["amountrupees", "amount", "principal", "principalrupees", "total"]);
    const paiseRaw = pick(raw, ["principalpaise", "paise"]);
    const writtenRaw = pick(raw, ["haswrittenagreement", "writtenagreement", "written"]);
    const creditDaysRaw = pick(raw, ["agreedcreditdays", "creditdays", "termsdays"]);

    if (!buyerName) {
      rejected.push({ rowNumber, reason: "Missing buyer_name", raw });
      continue;
    }
    if (!invoiceNumber) {
      rejected.push({ rowNumber, reason: "Missing invoice_number", raw });
      continue;
    }
    const dedupeKey = `${buyerName.toLowerCase()}::${invoiceNumber.toLowerCase()}`;
    if (buyerGstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(buyerGstin)) {
      rejected.push({ rowNumber, reason: "Invalid buyer GSTIN format", raw });
      continue;
    }
    if (buyerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
      warnings.push(`Row ${rowNumber}: invalid email ignored`);
      buyerEmail = "";
    }
    if (buyerPhone && !/^\+?[1-9]\d{7,14}$/.test(buyerPhone.replace(/[ ()-]/g, ""))) {
      warnings.push(`Row ${rowNumber}: invalid phone ignored`);
      buyerPhone = "";
    }
    if (!isValidIsoDate(invoiceDate)) {
      rejected.push({ rowNumber, reason: `Invalid invoice_date "${invoiceDate}" (expected YYYY-MM-DD)`, raw });
      continue;
    }

    const deliveryDate = deliveryDateRaw
      ? isValidIsoDate(deliveryDateRaw)
        ? deliveryDateRaw
        : null
      : null;
    if (deliveryDateRaw && !deliveryDate) {
      rejected.push({ rowNumber, reason: `Invalid delivery_date "${deliveryDateRaw}"`, raw });
      continue;
    }

    const acceptanceDate = acceptanceDateRaw
      ? isValidIsoDate(acceptanceDateRaw)
        ? acceptanceDateRaw
        : null
      : null;
    if (acceptanceDateRaw && !acceptanceDate) {
      rejected.push({ rowNumber, reason: `Invalid acceptance_date "${acceptanceDateRaw}"`, raw });
      continue;
    }

    if ((deliveryDate && deliveryDate < invoiceDate) || (acceptanceDate && acceptanceDate < (deliveryDate || invoiceDate))) {
      rejected.push({rowNumber,reason:"Check invoice, delivery and acceptance date order",raw});
      continue;
    }
    if (writtenRaw && !/^(true|yes|1|y|false|no|0|n)$/i.test(writtenRaw)) {
      rejected.push({rowNumber,reason:"Unknown written agreement value",raw});
      continue;
    }
    let principalPaise = -1;
    if (paiseRaw) {
      const cleaned = paiseRaw.replace(/,/g, "").trim();
      if (/^\d+$/.test(cleaned)) {
        const p = Number(cleaned);
        if (Number.isSafeInteger(p) && p > 0) principalPaise = p;
      }
    } else if (amountRaw) {
      const parsed = parseRupeesToPaise(amountRaw);
      if (parsed !== null && parsed > 0) principalPaise = parsed;
    }
    if (principalPaise <= 0 || !Number.isSafeInteger(principalPaise)) {
      rejected.push({ rowNumber, reason: "Invalid or non-positive invoice amount", raw });
      continue;
    }

    const hasWrittenAgreement = parseBool(writtenRaw);
    let agreedCreditDays: number | null = null;
    if (creditDaysRaw) {
      const d = Number(creditDaysRaw);
      if (!Number.isInteger(d) || d < 0 || d > 365) {
        rejected.push({ rowNumber, reason: `Invalid agreed_credit_days "${creditDaysRaw}"`, raw });
        continue;
      }
      agreedCreditDays = d;
    }

    if (hasWrittenAgreement !== (agreedCreditDays !== null)) {
      rejected.push({ rowNumber, reason: "Verify written agreement and credit days together", raw });
      continue;
    }
    const parsed: ParsedCsvInvoiceRow = {
      rowNumber,
      buyerName,
      buyerEmail,
      buyerPhone,
      buyerGstin,
      invoiceNumber,
      invoiceDate,
      deliveryDate,
      acceptanceDate,
      principalPaise,
      hasWrittenAgreement,
      agreedCreditDays,
    };
    const previous = seenKeys.get(dedupeKey);
    if (previous) {
      if (Object.keys(parsed).some(k => k !== "rowNumber" && previous[k as keyof ParsedCsvInvoiceRow] !== parsed[k as keyof ParsedCsvInvoiceRow])) {
        previous.conflict = "Conflicting duplicate in this file";
      }
      rejected.push({ rowNumber, reason: "Duplicate invoice_number for buyer", raw });
      continue;
    }
    seenKeys.set(dedupeKey, parsed);
    accepted.push(parsed);
  }

  return {
    accepted,
    warnings,
    rejected,
    rejectedCsv: rejected.length > 0 ? buildRejectedCsv(rejected, headers) : "",
  };
}

/**
 * Pure deterministic CSV exporter for all buyers' invoices with live engine calculations.
 * Escapes spreadsheet formula injection (=, +, -, @) on all string cells.
 */
export function exportCasesToCsv(cases: BuyerCaseResult[]): string {
  const headers = [
    "buyer_name",
    "buyer_email",
    "buyer_phone",
    "buyer_gstin",
    "invoice_number",
    "status",
    "provenance",
    "invoice_date",
    "delivery_date",
    "acceptance_date",
    "base_source",
    "has_written_agreement",
    "agreed_credit_days",
    "credit_days_applied",
    "appointed_due_date",
    "days_overdue",
    "principal_rupees",
    "paid_rupees",
    "outstanding_principal_rupees",
    "sec16_interest_rupees",
    "total_due_rupees",
    "exposure_43bh_flag",
    "buyer_stage",
    "buyer_priority_score",
    "as_of_date",
    "policy_version", "bank_rate_bps", "rate_source", "retrieved_at", "effective_date",
    "raw_invoice_stage", "suggested_stage", "warning_fy_end", "residual_estimate_rupees",
    "reference_recovery", "reference_warning", "reference_estimate_rupees", "disputed",
  ];

  const fmtRupees = (paise: number) => (paise / 100).toFixed(2);
  const lines = [headers.map(escapeCsvCell).join(",")];

  for (const c of cases) {
    for (const inv of c.invoices) {
      const row = [
        c.buyer.name,
        c.buyer.email,
        c.buyer.phone,
        c.buyer.gstin ?? "",
        inv.invoice.invoiceNumber,
        inv.invoice.status,
        inv.invoice.provenance,
        inv.invoice.invoiceDate,
        inv.invoice.deliveryDate ?? "",
        inv.invoice.acceptanceDate ?? "",
        inv.clock.value.baseSource,
        inv.invoice.hasWrittenAgreement ? "true" : "false",
        inv.invoice.agreedCreditDays !== null ? String(inv.invoice.agreedCreditDays) : "",
        String(inv.clock.value.creditDaysApplied),
        inv.clock.value.blocked ? "Blocked" : inv.clock.value.appointedDueDate,
        String(inv.clock.value.daysOverdue),
        fmtRupees(inv.invoice.principalPaise),
        fmtRupees(inv.interest.value.totalPaidPaise),
        fmtRupees(inv.interest.value.principalRemainingPaise),
        inv.clock.value.blocked?"":fmtRupees(inv.interest.value.interestPaise),
        inv.clock.value.blocked?"":fmtRupees(inv.interest.value.totalDuePaise),
        inv.exposure43Bh.value ? "true" : "false",
        c.stageLabel,
        String(c.priorityScore),
        c.asOf,
        c.policy.version, String(c.bankRateBps), c.policy.rate.source,
        c.policy.rate.retrievedAt??"", c.policy.rate.effectiveDate??"",
        String(inv.rawStage),String(c.recommendation.stage),inv.clock.value.warningFyEnd??"",
        fmtRupees(inv.interest.value.principalRemainingPaise ? 0 : inv.interest.value.interestPaise),
        inv.reference.clock.value.blocked?"":inv.reference.clock.value.appointedDueDate,
        inv.reference.warningDate??"",inv.reference.clock.value.blocked?"":fmtRupees(inv.reference.interest.value.interestPaise),
        String(inv.clock.value.disputed),
      ];
      lines.push(row.map(escapeCsvCell).join(","));
    }
  }

  return lines.join("\n");
}
