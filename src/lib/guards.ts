import { BANK_RATE_BPS, SEC16_MULTIPLIER } from "@/engine/constants";
import type { EmailDraftRequest } from "./schemas";

export interface GuardResult {
  passed: boolean;
  checkedTokens: string[];
  unverifiedTokens: string[];
}

export interface GuardOptions {
  bankRateBps?: number;
}

export const ALLOWED_PLACEHOLDERS = [
  "{{buyer_name}}",
  "{{supplier_name}}",
  "{{invoice_numbers}}",
  "{{invoice_count}}",
  "{{credit_terms}}",
  "{{total_due}}",
  "{{principal}}",
  "{{interest}}",
  "{{partial_paid}}",
  "{{last_payment_date}}",
  "{{appointed_due}}",
  "{{days_overdue}}",
  "{{as_of}}",
] as const;

const CURRENCY_KEYS = [
  "{{total_due}}",
  "{{principal}}",
  "{{interest}}",
  "{{partial_paid}}",
] as const;

const COUNT_KEYS = ["{{invoice_count}}", "{{days_overdue}}", "{{credit_terms}}"] as const;
const DATE_KEYS = ["{{last_payment_date}}", "{{appointed_due}}", "{{as_of}}"] as const;

const CURRENCY_RE = /(?:₹|Rs\.?|INR)\s?[\d,]+(?:\.\d{1,2})?/gi;
const ISO_DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/g;
const NUMERIC_DATE_RE = /\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/g;
const MONTH_NAME =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const NAMED_DATE_RE = new RegExp(
  `\\b(?:\\d{1,2}\\s+${MONTH_NAME}\\s+\\d{4}|${MONTH_NAME}\\s+\\d{1,2},?\\s+\\d{4})\\b`,
  "gi",
);
const APPROX_AMOUNT_WORD_RE = /\b(?:lakh|lakhs|lac|lacs|crore|crores|approx(?:imately)?|roughly)\b/gi;
const PCT_RE = /\b\d+(?:\.\d+)?%/g;
const BIG_NUM_RE = /\b\d[\d,]{2,}(?:\.\d{1,2})?\b/g;

export function buildPlaceholderMap(req: EmailDraftRequest): Record<string, string> {
  return {
    "{{buyer_name}}": req.buyerName,
    "{{supplier_name}}": req.supplierName,
    "{{invoice_numbers}}": req.invoiceNumbers,
    "{{invoice_count}}": String(req.invoiceCount ?? 1),
    "{{credit_terms}}": req.creditTermsSummary || "MSMED statutory terms",
    "{{total_due}}": req.totalDueFormatted,
    "{{principal}}": req.principalFormatted,
    "{{interest}}": req.interestFormatted,
    "{{partial_paid}}": req.partialPaidFormatted || "₹0.00",
    "{{last_payment_date}}": req.lastPaymentDateDisplay || "—",
    "{{appointed_due}}": req.appointedDueDateDisplay,
    "{{days_overdue}}": String(req.daysOverdue),
    "{{as_of}}": req.asOfDisplay,
  };
}

export function fillPlaceholders(template: string, map: Record<string, string>): string {
  return template.replace(/{{\w+}}/g, token => map[token] ?? token);
}

/**
 * Normalize numeric string by stripping currency symbols, commas, and spaces.
 */
function normalizeNumberToken(token: string): string {
  return token
    .replace(/(?:₹|Rs\.?|INR)/gi, "")
    .replace(/[,\s]/g, "")
    .replace(/\.00$/, "");
}

function normalizeRate(numStr: string): string {
  const n = Number(numStr);
  return Number.isFinite(n) ? n.toFixed(2) : numStr;
}

function maskKnownIdentifiers(text: string, map: Record<string, string>): string {
  let masked = text;
  const identKeys = ["{{buyer_name}}", "{{supplier_name}}", "{{invoice_numbers}}"];
  for (const key of identKeys) {
    const val = map[key];
    if (val && val !== "—") {
      masked = masked.replaceAll(val, " ");
    }
  }
  // Mask exact statutory act citations only (never standalone years like "pay 2026 rupees")
  masked = masked.replace(/\bMSMED(?:\s+\([^)]+\))?\s+Act(?:,?\s+(?:2006|2026))?\b/gi, " ");
  return masked;
}

/**
 * Deterministic grounding guard.
 * Verifies that every rendered currency amount (₹/Rs./INR), percentage, date (ISO, numeric,
 * or named-month), Indian amount word, large number, or unreplaced placeholder strictly matches
 * confirmed case-file facts and active bank rate.
 */
export function checkRenderedDraft(
  renderedText: string,
  placeholderMap: Record<string, string>,
  rawTemplate?: string,
  options?: GuardOptions,
): GuardResult {
  const checkedTokens: string[] = [];
  const unverifiedTokens: string[] = [];
  const effectiveBankRateBps = options?.bankRateBps ?? BANK_RATE_BPS;

  // 1. Block any unreplaced {{...}} placeholder
  const unreplacedMatches = renderedText.match(/\{\{[^}]+\}\}/g) ?? [];
  for (const tok of unreplacedMatches) {
    unverifiedTokens.push(tok);
  }

  // 2. If raw template is provided, block raw currency, dates, percentages, or Indian amount words injected by AI
  if (rawTemplate) {
    for (const tok of rawTemplate.match(CURRENCY_RE) ?? []) {
      unverifiedTokens.push(`RAW_IN_TEMPLATE:${tok}`);
    }
    for (const tok of rawTemplate.match(ISO_DATE_RE) ?? []) {
      unverifiedTokens.push(`RAW_DATE_IN_TEMPLATE:${tok}`);
    }
    for (const tok of rawTemplate.match(NUMERIC_DATE_RE) ?? []) {
      unverifiedTokens.push(`RAW_DATE_IN_TEMPLATE:${tok}`);
    }
    for (const tok of rawTemplate.match(NAMED_DATE_RE) ?? []) {
      unverifiedTokens.push(`RAW_DATE_IN_TEMPLATE:${tok}`);
    }
    for (const tok of rawTemplate.match(PCT_RE) ?? []) {
      unverifiedTokens.push(`RAW_PCT_IN_TEMPLATE:${tok}`);
    }
    for (const tok of rawTemplate.match(APPROX_AMOUNT_WORD_RE) ?? []) {
      unverifiedTokens.push(`RAW_WORD_IN_TEMPLATE:${tok}`);
    }
  }

  // 3. Build allowed normalized sets STRICTLY from numeric/date placeholder fields (never names/invoice numbers)
  const allowedCurrencyNumbers = new Set<string>();
  for (const key of CURRENCY_KEYS) {
    const val = placeholderMap[key];
    if (!val) continue;
    for (const m of val.match(/[\d,]+(?:\.\d{1,2})?/g) ?? []) {
      allowedCurrencyNumbers.add(normalizeNumberToken(m));
    }
  }

  const allowedStandaloneNumbers = new Set<string>(allowedCurrencyNumbers);
  for (const key of COUNT_KEYS) {
    const val = placeholderMap[key];
    if (!val) continue;
    for (const m of val.match(/[\d,]+(?:\.\d{1,2})?/g) ?? []) {
      allowedStandaloneNumbers.add(normalizeNumberToken(m));
    }
  }

  const allowedDates = new Set<string>();
  for (const key of DATE_KEYS) {
    const val = placeholderMap[key];
    if (val && val !== "—") {
      allowedDates.add(val.trim().toLowerCase().replace(/,/g, ""));
    }
  }

  // Allowed percentages derived from the ACTIVE bank rate (not hardcoded constants)
  const bankRatePct = normalizeRate((effectiveBankRateBps / 100).toFixed(2));
  const sec16Pct = normalizeRate(((effectiveBankRateBps * SEC16_MULTIPLIER) / 100).toFixed(2));
  const monthlyPct = ((effectiveBankRateBps * SEC16_MULTIPLIER) / 1200).toFixed(4);
  const allowedRates = new Set<string>([bankRatePct, sec16Pct, monthlyPct]);

  // 4. Verify every currency token (₹ / Rs. / INR) of any digit length
  for (const tok of renderedText.match(CURRENCY_RE) ?? []) {
    checkedTokens.push(tok);
    const norm = normalizeNumberToken(tok);
    if (!allowedCurrencyNumbers.has(norm)) {
      unverifiedTokens.push(tok);
    }
  }

  // 5. Reject vague/Indian amount words (lakh, crore, approx, roughly) in rendered text
  for (const tok of renderedText.match(APPROX_AMOUNT_WORD_RE) ?? []) {
    checkedTokens.push(tok);
    unverifiedTokens.push(tok);
  }

  // 6. Verify all date formats (ISO YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD MMM YYYY)
  for (const tok of renderedText.match(ISO_DATE_RE) ?? []) {
    checkedTokens.push(tok);
    if (!allowedDates.has(tok.toLowerCase())) {
      unverifiedTokens.push(tok);
    }
  }
  // A known reference such as RCL/26-27/009 contains a date-shaped fragment.
  // Do not mask arbitrary dates, names or unknown references.
  const knownRefs = new Set(placeholderMap["{{invoice_numbers}}"]?.split(", "));
  const dateText = renderedText.replace(/\b[\w-]+\/\d{1,2}-\d{1,2}\/\d+\b/g,
    ref => knownRefs.has(ref) ? " " : ref);
  for (const tok of dateText.match(NUMERIC_DATE_RE) ?? []) {
    checkedTokens.push(tok);
    if (!allowedDates.has(tok.toLowerCase())) {
      unverifiedTokens.push(tok);
    }
  }
  for (const tok of renderedText.match(NAMED_DATE_RE) ?? []) {
    checkedTokens.push(tok);
    const norm = tok.trim().toLowerCase().replace(/,/g, "").replace(/\s+/g, " ");
    if (!allowedDates.has(norm)) {
      unverifiedTokens.push(tok);
    }
  }

  // 7. Verify percentages against active bank rate
  for (const tok of renderedText.match(PCT_RE) ?? []) {
    checkedTokens.push(tok);
    const bare = tok.replace("%", "");
    const norm = normalizeRate(bare);
    if (!allowedRates.has(norm) && !allowedRates.has(bare)) {
      unverifiedTokens.push(tok);
    }
  }

  // 8. Verify standalone numbers (>= 3 digits) after masking exact buyer/supplier/invoice IDs, allowed dates & statutory Act citations
  let maskedText = maskKnownIdentifiers(renderedText, placeholderMap);
  for (const key of DATE_KEYS) {
    const val = placeholderMap[key];
    if (val && val !== "—") {
      maskedText = maskedText.replaceAll(val, " ");
    }
  }
  for (const tok of maskedText.match(BIG_NUM_RE) ?? []) {
    const norm = normalizeNumberToken(tok);
    checkedTokens.push(tok);
    if (!allowedStandaloneNumbers.has(norm)) {
      unverifiedTokens.push(tok);
    }
  }

  return {
    passed: unverifiedTokens.length === 0,
    checkedTokens: Array.from(new Set(checkedTokens)),
    unverifiedTokens: Array.from(new Set(unverifiedTokens)),
  };
}
