import { BANK_RATE_BPS, SEC16_MULTIPLIER } from "./constants";
import type { EngineSettings } from "./types";

export const policyVersion="calendar-allocations-v2";
export const calendarBasis = "Terms clock, acceptance then delivery then invoice date. Calendar rests on each monthly anniversary of the first accrual day. Actual days / 365 for the remainder. Half-up to paise per rest and partial period. No time cap. An estimate can decrease at the first anniversary when 31 prorated days convert to one monthly rest. Review that boundary with an accountant.";
export const referenceBasis = "Fixed 45 days from acceptance or assumed invoice date. Terms set the warning date, with missing written days assumed at 45. Compound every 30 days, prorate the remainder, cap each segment at 1,800 days. Round half-up once per invoice.";
export const allocationBasis = "Apply receipts principal-first. Count through the receipt day and restart on remaining principal the next day. Earlier estimates stay separate. One selected rate for the entire period.";

export function calculationPolicy(settings?:Partial<EngineSettings>) {
  const bankRateBps=settings?.bankRateBps ?? BANK_RATE_BPS;
  if (!Number.isSafeInteger(bankRateBps) || bankRateBps<0 || bankRateBps>3000) throw RangeError("Invalid bank rate");
  return {
    version:policyVersion,
    comparisonVersion:"reference-30-v1",
    reason:"Keep the existing terms and calendar convention while dated receipts preserve earlier accrual. Pending accountant review.",
    calendarBasis, referenceBasis, allocationBasis,
    rate:{
      source:settings?.rate?.source ?? (settings?.bankRateBps===undefined ? "default" : "unknown"),
      retrievedAt:settings?.rate?.retrievedAt ?? null,
      effectiveDate:settings?.rate?.effectiveDate ?? null,
      sourceUrl:settings?.rate?.sourceUrl ?? null,
      bankRateBps,annualRateBps:bankRateBps*SEC16_MULTIPLIER,
    },
  };
}
