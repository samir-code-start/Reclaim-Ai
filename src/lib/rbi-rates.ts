import { BANK_RATE_BPS, SEC16_MULTIPLIER } from "@/engine/constants";
import { parsePercentToBps } from "@/engine/format";

export const RBI_SOURCE_URL = "https://www.rbi.org.in/";
export const RBI_FORCE_COOLDOWN_MS = 60_000;

export function canForceRefreshRbi(
  lastFetchAtMs: number,
  nowMs: number,
  cooldownMs: number = RBI_FORCE_COOLDOWN_MS,
): boolean {
  if (lastFetchAtMs <= 0) return true;
  return nowMs - lastFetchAtMs > cooldownMs;
}

export interface RbiRatePayload {
  source: "live" | "fallback";
  bankRateBps: number;
  bankRatePercent: string;
  sec16AnnualPercent: string;
  repoRatePercent: string | null;
  msfRatePercent: string | null;
  sdfRatePercent: string | null;
  sourceUrl: string;
  checkedAt: string;
  note: string;
}

function extractPercentBpsForLabel(html: string, labelPattern: string): number | null {
  const re = new RegExp(
    `${labelPattern}[\\s\\S]{0,160}?<td[^>]*>[\\s\\S]{0,40}?:\\s*(\\d{1,2}\\.\\d{1,2})\\s*%`,
    "i",
  );
  const match = re.exec(html);
  if (!match?.[1]) return null;
  const bps = parsePercentToBps(match[1]);
  if (bps === null || bps < 100 || bps > 2000) return null;
  return bps;
}

/**
 * Pure parser for the official RBI homepage Current Rates HTML table.
 * Enforces sanity bounds (3.00% <= Bank Rate <= 15.00%) so malformed HTML
 * can never corrupt deterministic interest calculations.
 */
export function parseRbiRatesHtml(html: string, checkedAt: string = new Date().toISOString()): RbiRatePayload | null {
  const bankRateBps = extractPercentBpsForLabel(html, "Bank\\s+Rate");
  if (bankRateBps === null || bankRateBps < 300 || bankRateBps > 1500) {
    return null;
  }

  const repoRateBps = extractPercentBpsForLabel(html, "Policy\\s+Repo\\s+Rate");
  const msfRateBps = extractPercentBpsForLabel(html, "Marginal\\s+Standing\\s+Facility\\s+Rate");
  const sdfRateBps = extractPercentBpsForLabel(html, "Standing\\s+Deposit\\s+Facility\\s+Rate");

  return {
    source: "live",
    bankRateBps,
    bankRatePercent: (bankRateBps / 100).toFixed(2),
    sec16AnnualPercent: ((bankRateBps * SEC16_MULTIPLIER) / 100).toFixed(2),
    repoRatePercent: repoRateBps !== null ? (repoRateBps / 100).toFixed(2) : null,
    msfRatePercent: msfRateBps !== null ? (msfRateBps / 100).toFixed(2) : null,
    sdfRatePercent: sdfRateBps !== null ? (sdfRateBps / 100).toFixed(2) : null,
    sourceUrl: RBI_SOURCE_URL,
    checkedAt,
    note: "Fetched live from Reserve Bank of India (rbi.org.in).",
  };
}

export function buildFallbackRbiRate(
  checkedAt: string = new Date().toISOString(),
  reason?: string,
): RbiRatePayload {
  return {
    source: "fallback",
    bankRateBps: BANK_RATE_BPS,
    bankRatePercent: (BANK_RATE_BPS / 100).toFixed(2),
    sec16AnnualPercent: ((BANK_RATE_BPS * SEC16_MULTIPLIER) / 100).toFixed(2),
    repoRatePercent: null,
    msfRatePercent: null,
    sdfRatePercent: null,
    sourceUrl: RBI_SOURCE_URL,
    checkedAt,
    note:
      reason ??
      `Live RBI fetch unavailable — using provisional default (${(BANK_RATE_BPS / 100).toFixed(2)}%).`,
  };
}

