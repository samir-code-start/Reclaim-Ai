import { describe, expect, it } from "vitest";
import {
  addDaysUtc,
  addMonthsClamped,
  computeBuyerCase,
  computeClock,
  computeSec16Interest,
  diffDaysUtc,
  todayIstIso,
  type Buyer,
  type Invoice,
  type Payment,
  type SupplierProfile,
} from "../src/engine";

function makeRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const profile: SupplierProfile = {
  name: "Synthetic Property Supplier",
  email: "supplier@example.invalid",
  phone: "",
  supplierClass: "micro",
  isTrader: false,
  udyamRegistered: true,
};

const buyer: Buyer = {
  id: "prop-b1",
  name: "Synthetic Property Buyer",
  email: "buyer@example.invalid",
  phone: "",
  provenance: "manual",
  createdAt: "2026-01-01",
};

describe("Pure engine property invariants (F-27)", () => {
  it("satisfies monotonicity, payment, bounds, and determinism across 100 seeded cases", () => {
    const rng = makeRng(20261225);

    for (let i = 0; i < 100; i++) {
      const principalPaise = Math.floor(rng() * 50_000_000) + 100;
      const hasWrittenAgreement = rng() > 0.4;
      const agreedCreditDays = hasWrittenAgreement ? Math.floor(rng() * 90) + 1 : null;
      const startOffset = Math.floor(rng() * 200);
      const baseDate = addDaysUtc("2025-01-01", startOffset);

      const inv: Invoice = {
        id: `prop-inv-${i}`,
        buyerId: buyer.id,
        invoiceNumber: `PROP-${i}`,
        invoiceDate: baseDate,
        deliveryDate: baseDate,
        acceptanceDate: rng() > 0.3 ? baseDate : null,
        principalPaise,
        hasWrittenAgreement,
        agreedCreditDays,
        status: "confirmed",
        provenance: "confirmed",
        unreadableFields: [],
        fieldQuotes: {},
        createdAt: baseDate,
      };

      const asOfEarlier = addDaysUtc(baseDate, Math.floor(rng() * 220));
      const asOfLater = addDaysUtc(asOfEarlier, Math.floor(rng() * 120) + 1);

      const clockA = computeClock(inv, asOfEarlier).value;
      const clockB = computeClock(inv, asOfLater).value;
      expect(clockB.daysOverdue).toBeGreaterThanOrEqual(clockA.daysOverdue);

      const intA = computeSec16Interest(principalPaise, [], clockA, asOfEarlier).value;
      const intB = computeSec16Interest(principalPaise, [], clockB, asOfLater).value;
      expect(intA.interestPaise).toBeGreaterThanOrEqual(0);
      expect(intB.interestPaise).toBeGreaterThanOrEqual(intA.interestPaise);
      expect(Number.isSafeInteger(intA.interestPaise)).toBe(true);
      expect(Number.isSafeInteger(intB.interestPaise)).toBe(true);

      const paymentPaise = Math.floor(rng() * principalPaise) + 1;
      const pay: Payment = {
        id: `prop-pay-${i}`,
        invoiceId: inv.id,
        buyerId: buyer.id,
        amountPaise: paymentPaise,
        paidDate: asOfLater,
        provenance: "manual",
        createdAt: asOfLater,
      };
      const intPaid = computeSec16Interest(principalPaise, [pay], clockB, asOfLater).value;
      expect(intPaid.principalRemainingPaise).toBeLessThanOrEqual(intB.principalRemainingPaise);
      expect(intPaid.totalDuePaise).toBeLessThanOrEqual(intB.totalDuePaise);

      const case1 = computeBuyerCase(buyer, [inv], [pay], profile, asOfLater);
      const case2 = computeBuyerCase(buyer, [inv], [pay], profile, asOfLater);
      expect(case1.stage).toBeGreaterThanOrEqual(0);
      expect(case1.stage).toBeLessThanOrEqual(4);
      expect(case1.priorityScore).toBeGreaterThanOrEqual(0);
      expect(case1.priorityScore).toBeLessThanOrEqual(100);
      expect(case1.totalDuePaise).toBe(case2.totalDuePaise);
      expect(case1.priorityScore).toBe(case2.priorityScore);
    }
  });

  it("handles UTC DST boundaries, leap years, year rollovers, and IST midnight accurately", () => {
    // DST transitions in US/EU must never shift UTC calendar math
    expect(diffDaysUtc("2026-03-07", "2026-03-10")).toBe(3);
    expect(diffDaysUtc("2026-10-31", "2026-11-03")).toBe(3);
    expect(addDaysUtc("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDaysUtc("2024-02-29", 1)).toBe("2024-03-01");
    expect(addDaysUtc("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonthsClamped("2028-01-31", 1)).toBe("2028-02-29");
    // Exact IST midnight rollover (UTC 18:29:59 -> 23:59:59 IST; UTC 18:30:00 -> 00:00:00 IST next day)
    expect(todayIstIso(new Date("2026-12-22T18:29:59Z"))).toBe("2026-12-22");
    expect(todayIstIso(new Date("2026-12-22T18:30:00Z"))).toBe("2026-12-23");
  });

  it.skip("UNVERIFIED, needs CA confirmation: golden expected interestPaise cases await CA sign-off", () => {
    // Intentionally skipped until CA verifies A-01..A-15; never invent expected statutory values.
  });
});
