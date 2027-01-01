import { UNVERIFIED_NOTES } from "./constants";
import type { Calc, InvoiceClockResult, SupplierProfile } from "./types";

/**
 * Checks whether Income Tax Sec 43B(h) / Sec 37(2)(g) deduction-deferral flag applies.
 * Always framed as a flag ("deduction deferred to payment year", never a tax bill).
 */
export function check43Bh(
  clock: InvoiceClockResult,
  outstandingPaise: number,
  profile: SupplierProfile,
): Calc<boolean> {
  const isMicroOrSmall = profile.supplierClass === "micro" || profile.supplierClass === "small";
  const eligibleSupplier = isMicroOrSmall && !profile.isTrader && profile.udyamRegistered;
  const isOverdue = !clock.blocked && clock.daysOverdue > 0 && outstandingPaise > 0;
  const flagged = eligibleSupplier && isOverdue;

  const formula = flagged
    ? "Review flagged unpaid principal. The warning date has passed and the supplier profile meets the configured criteria."
    : clock.blocked ? "Warning blocked pending evidence review." : !eligibleSupplier
      ? "Not flagged: Supplier profile must be Udyam-registered Micro/Small non-trader."
      : "No unpaid balance past the warning date.";

  return {
    value: flagged,
    formula,
    inputs: {
      warningDate: clock.blocked ? null : clock.appointedDueDate,
      warningFyEnd: clock.warningFyEnd,
      flaggedPrincipalPaise: flagged ? outstandingPaise : 0,
      daysOverdue: clock.daysOverdue,
      outstandingPaise,
      supplierClass: profile.supplierClass,
      isTrader: profile.isTrader,
      udyamRegistered: profile.udyamRegistered,
    },
    unverifiedNotes: flagged ? [UNVERIFIED_NOTES.amendment2026] : [],
  };
}
