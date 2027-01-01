import type { Bps, IsoDate, Paise } from "./types";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const DECIMAL_2DP_RE = /^(\d+)(?:\.(\d{1,2}))?$/;
const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * Pure decimal-string parser converting non-negative values with up to 2 decimal places
 * into exact scaled integers (×100) using BigInt — zero IEEE-754 float multiplication.
 */
function parseScaledHundredths(raw: string): number | null {
  const cleaned = raw.trim().replace(/[₹,\s%]/g, "");
  const match = DECIMAL_2DP_RE.exec(cleaned);
  if (!match || !match[1]) return null;
  const whole = BigInt(match[1]);
  const fracStr = (match[2] ?? "").padEnd(2, "0");
  const frac = BigInt(fracStr);
  const total = whole * 100n + frac;
  if (total < 0n || total > MAX_SAFE_BIG) return null;
  return Number(total);
}

export function parseRupeesToPaise(raw: string): Paise | null {
  return parseScaledHundredths(raw);
}

export function parsePercentToBps(raw: string): Bps | null {
  return parseScaledHundredths(raw);
}

export function formatInrPaise(paise: Paise): string {
  return inrFormatter.format(paise / 100);
}

export function formatInrCompactPaise(paise: Paise): string {
  const rupees = paise / 100;
  if (Math.abs(rupees) >= 10_000_000) {
    return `₹${(rupees / 10_000_000).toFixed(2)} Cr`;
  }
  if (Math.abs(rupees) >= 100_000) {
    return `₹${(rupees / 100_000).toFixed(2)} L`;
  }
  return formatInrPaise(paise);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDateDisplay(iso: IsoDate | null): string {
  if (!iso) return "—";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const month = MONTHS[monthIdx];
  if (!month || Number.isNaN(day)) return iso;
  return `${day} ${month} ${year}`;
}
