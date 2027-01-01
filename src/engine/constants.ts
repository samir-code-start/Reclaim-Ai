import type { Bps, Stage } from "./types";

/**
 * RBI Bank Rate: 6.25% p.a. (625 bps) provisional application default.
 * MSMED Act Sec 16: 3 × Bank Rate = 18.75% p.a. (1875 bps).
 */
export const BANK_RATE_BPS: Bps = 625;
export const SEC16_MULTIPLIER = 3;
export const SEC16_ANNUAL_RATE_BPS: Bps = BANK_RATE_BPS * SEC16_MULTIPLIER; // 1875 bps = 18.75%

export const DEFAULT_CREDIT_DAYS = 15;
export const MAX_AGREED_CREDIT_DAYS = 45;
export const DAYS_IN_YEAR = 365;

/** Priority weights (sum = 100) */
export const W_OUTSTANDING = 35;
export const W_AGE = 25;
export const W_INTEREST = 20;
export const W_EXPOSURE = 10;
export const W_GAP_OR_RISK = 10;

export const AGE_CAP_DAYS = 180;
export const OUTSTANDING_REF_PAISE = 500_000 * 100; // ₹5,00,000 reference cap for normalized score
export const INTEREST_REF_PAISE = 50_000 * 100; // ₹50,000 reference cap for normalized score

export const STAGE_META: Record<Stage, { label: string; action: string }> = {
  0: { label: "Monitor", action: "Monitor clock" },
  1: { label: "Stage 1 · Gentle", action: "Gentle payment reminder" },
  2: { label: "Stage 2 · Firm", action: "Firm reminder + due date" },
  3: { label: "Stage 3 · Final", action: "Request a payment schedule" },
  4: { label: "Stage 4 · Review", action: "Review the account with the owner" },
};

export const UNVERIFIED_NOTES = {
  midPeriodRate:
    "UNVERIFIED (needs CA confirmation): Uses the selected bank rate 6.25% p.a. (3× = 18.75% p.a.) across the full period; mid-period rate changes are not split.",
  partialPayment:
    "UNVERIFIED (needs CA confirmation): Partial payments are appropriated principal-first.",
  rounding:
    "UNVERIFIED (needs CA confirmation): Half-up integer paise rounding applied once per monthly rest and once on the final partial period.",
  dayCount:
    "UNVERIFIED (needs CA confirmation): Final partial month uses actual-days / 365 simple interest base.",
  agreedCap:
    "UNVERIFIED (needs CA confirmation): Written agreed credit period > 45 days is capped at 45 days under MSMED Act Sec 15.",
  amendment2026:
    "UNVERIFIED (needs CA confirmation): Review the warning basis, profile and dates with your accountant.",
} as const;

export const LEGAL_DISCLAIMER = "Not legal advice. Verify with your CA.";
