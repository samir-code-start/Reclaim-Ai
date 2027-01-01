import { describe, expect, it } from "vitest";
import {
  addDaysUtc,
  addMonthsClamped,
  check43Bh,
  classifyStage,
  computeBuyerCase,
  computeClock,
  computeSec16Interest,
  diffDaysUtc,
  divRoundHalfUp,
  type Buyer,
  type Invoice,
  type Payment,
  type SupplierProfile,
} from "../src/engine";

const profileMicro: SupplierProfile = {
  name: "Test Micro Supplier",
  email: "test@example.com",
  phone: "9999999999",
  supplierClass: "micro",
  isTrader: false,
  udyamRegistered: true,
};

const baseBuyer: Buyer = {
  id: "b1",
  name: "Test Buyer",
  email: "buyer@example.com",
  phone: "8888888888",
  provenance: "manual",
  createdAt: "2026-01-01",
};

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv1",
    buyerId: "b1",
    invoiceNumber: "INV-001",
    invoiceDate: "2026-01-01",
    deliveryDate: "2026-01-05",
    acceptanceDate: "2026-01-06",
    principalPaise: 100_000 * 100, // ₹1,00,000.00
    hasWrittenAgreement: true,
    agreedCreditDays: 30,
    status: "confirmed",
    provenance: "confirmed",
    unreadableFields: [],
    fieldQuotes: {},
    createdAt: "2026-01-01",
    ...overrides,
  };
}

describe("UTC date utilities", () => {
  it("clamps month-end dates properly across leap and non-leap years", () => {
    expect(addMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsClamped("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonthsClamped("2026-01-31", 3)).toBe("2026-04-30");
  });

  it("handles DST-free UTC day arithmetic", () => {
    expect(addDaysUtc("2026-03-07", 2)).toBe("2026-03-09");
    expect(diffDaysUtc("2026-03-07", "2026-03-09")).toBe(2);
    expect(diffDaysUtc("2026-10-31", "2026-11-02")).toBe(2);
  });
});

describe("MSMED appointed due date clock", () => {
  it("uses 15d default when no written agreement exists", () => {
    const inv = makeInvoice({
      hasWrittenAgreement: false,
      agreedCreditDays: null,
      acceptanceDate: "2026-02-01",
    });
    const res = computeClock(inv, "2026-02-26");
    expect(res.value.blocked).toBe(false);
    expect(res.value.creditDaysApplied).toBe(15);
    expect(res.value.appointedDueDate).toBe("2026-02-16");
    expect(res.value.interestStartDate).toBe("2026-02-17");
    expect(res.value.daysOverdue).toBe(10);
  });

  it("caps written agreed credit days at 45d and emits UNVERIFIED note", () => {
    const inv = makeInvoice({
      hasWrittenAgreement: true,
      agreedCreditDays: 90,
      acceptanceDate: "2026-01-01",
    });
    const res = computeClock(inv, "2026-03-02");
    expect(res.value.creditDaysApplied).toBe(45);
    expect(res.value.cappedAt45).toBe(true);
    expect(res.value.appointedDueDate).toBe("2026-02-15");
    expect(res.value.daysOverdue).toBe(15);
    expect(res.unverifiedNotes.length).toBeGreaterThan(0);
  });

  it("falls back acceptanceDate -> deliveryDate -> invoiceDate", () => {
    const invDelivery = makeInvoice({ acceptanceDate: null, deliveryDate: "2026-01-10" });
    expect(computeClock(invDelivery, "2026-03-01").value.baseSource).toBe("deliveryDate");

    const invDate = makeInvoice({ acceptanceDate: null, deliveryDate: null, invoiceDate: "2026-01-05" });
    expect(computeClock(invDate, "2026-03-01").value.baseSource).toBe("invoiceDate");
  });

  it("blocks clock calculation if written agreement lacks agreedCreditDays", () => {
    const inv = makeInvoice({ hasWrittenAgreement: true, agreedCreditDays: null });
    const res = computeClock(inv, "2026-03-01");
    expect(res.value.blocked).toBe(true);
  });
});

describe("Sec 16 compound interest (BigInt whole paise)", () => {
  it("computes ₹0 when not overdue", () => {
    const inv = makeInvoice({ acceptanceDate: "2026-02-01", agreedCreditDays: 30 });
    const clock = computeClock(inv, "2026-02-15").value;
    const res = computeSec16Interest(inv.principalPaise, [], clock, "2026-02-15");
    expect(res.value.interestPaise).toBe(0);
    expect(res.value.totalDuePaise).toBe(inv.principalPaise);
  });

  it("compounds monthly at 18.75% p.a. (1.5625%/mo) on ₹1,00,000", () => {
    const inv = makeInvoice({
      principalPaise: 100_000 * 100,
      acceptanceDate: "2026-01-01",
      agreedCreditDays: 30,
    });
    // Due: 2026-01-31, Interest start: 2026-02-01
    // Exactly 1 full month at 2026-03-01 -> 100,000 * 0.015625 = ₹1,562.50 = 156250 paise
    const clock = computeClock(inv, "2026-03-01").value;
    const res = computeSec16Interest(inv.principalPaise, [], clock, "2026-03-01");
    expect(res.value.fullMonths).toBe(1);
    expect(res.value.partialDays).toBe(0);
    expect(res.value.interestPaise).toBe(156_250);
    expect(res.value.totalDuePaise).toBe(10_156_250);
  });

  it("preserves earlier accrual when principal changes after the receipt day", () => {
    const inv = makeInvoice({
      principalPaise: 100_000 * 100,
      acceptanceDate: "2026-01-01",
      agreedCreditDays: 30,
    });
    const pay: Payment = {
      id: "p1",
      invoiceId: "inv1",
      buyerId: "b1",
      amountPaise: 40_000 * 100,
      paidDate: "2026-02-10",
      provenance: "manual",
      createdAt: "2026-02-10",
    };
    const clock = computeClock(inv, "2026-03-01").value;
    const res = computeSec16Interest(inv.principalPaise, [pay], clock, "2026-03-01");
    expect(res.value.principalRemainingPaise).toBe(60_000 * 100);
    // Provisional arithmetic fixture, actual/365 rounded per segment.
    // Feb 1–10 on 100,000 and Feb 11–Mar 1 on 60,000 at 18.75%.
    expect(res.value.periods.map(row=>[row.days,row.interestPaise])).toEqual([[10,51_370],[19,58_562]]);
    expect(res.value.interestPaise).toBe(109_932);
    expect(res.unverifiedNotes.some((n) => n.includes("principal-first"))).toBe(true);
  });
});

describe("43B(h) flag, stage classification, and confirm gate", () => {
  it("flags 43B(h) only for overdue Udyam-registered micro/small non-traders", () => {
    const inv = makeInvoice({ acceptanceDate: "2026-01-01", agreedCreditDays: 30 });
    const clock = computeClock(inv, "2026-03-01").value;
    expect(check43Bh(clock, 100000, profileMicro).value).toBe(true);
    expect(check43Bh(clock, 100000, { ...profileMicro, isTrader: true }).value).toBe(false);
    expect(check43Bh(clock, 100000, { ...profileMicro, udyamRegistered: false }).value).toBe(false);
    expect(check43Bh(clock, 100000, { ...profileMicro, supplierClass: "medium" }).value).toBe(false);
  });

  it("classifies stages 0..4 and escalates unresponsive overdue buyers to 4", () => {
    expect(classifyStage(0, true)).toBe(0);
    expect(classifyStage(1, false)).toBe(1);
    expect(classifyStage(15, false)).toBe(1);
    expect(classifyStage(16, false)).toBe(2);
    expect(classifyStage(45, false)).toBe(2);
    expect(classifyStage(46, false)).toBe(3);
    expect(classifyStage(90, false)).toBe(3);
    expect(classifyStage(91, false)).toBe(4);
    expect(classifyStage(5, true)).toBe(4);
  });

  it("excludes unconfirmed invoices from buyer totals and priority", () => {
    const confirmed = makeInvoice({ id: "inv-c", status: "confirmed", principalPaise: 50_000 * 100 });
    const unconfirmed = makeInvoice({ id: "inv-u", status: "unconfirmed", principalPaise: 999_000 * 100 });
    const result = computeBuyerCase(baseBuyer, [confirmed, unconfirmed], [], profileMicro, "2026-03-01");
    expect(result.confirmedInvoiceCount).toBe(1);
    expect(result.unconfirmedInvoiceCount).toBe(1);
    expect(result.totalPrincipalPaise).toBe(50_000 * 100);
    expect(result.gaps.some((g) => g.code === "UNCONFIRMED_INVOICE")).toBe(true);
  });

  it("excludes unconfirmed invoice gaps from priorityScore and recommendation flags (F-04)", () => {
    const confirmed = makeInvoice({ id: "inv-c", status: "confirmed", principalPaise: 50_000 * 100 });
    const withoutUnconfirmed = computeBuyerCase(baseBuyer, [confirmed], [], profileMicro, "2026-03-01");
    const unconfirmedWithGaps = makeInvoice({
      id: "inv-u",
      status: "unconfirmed",
      principalPaise: 999_000 * 100,
      hasWrittenAgreement: true,
      agreedCreditDays: null,
      acceptanceDate: null,
      deliveryDate: null,
      unreadableFields: ["principalPaise"],
    });
    const withUnconfirmed = computeBuyerCase(
      baseBuyer,
      [confirmed, unconfirmedWithGaps],
      [],
      profileMicro,
      "2026-03-01",
    );
    expect(withUnconfirmed.priorityScore).toBe(withoutUnconfirmed.priorityScore);
    expect(withUnconfirmed.recommendation.flags).not.toContain("BLOCKED_AGREEMENT");
    expect(withUnconfirmed.recommendation.flags).not.toContain("MISSING_ACCEPTANCE_PROOF");
    expect(withUnconfirmed.recommendation.flags).toContain("UNCONFIRMED_PENDING");
    expect(withUnconfirmed.gaps.some((g) => g.code === "UNCONFIRMED_INVOICE")).toBe(true);
  });
});

describe("FIX_PROMPT edge-case regression tests", () => {
  it("diffDaysUtc uses floor behavior accurately for positive and negative diffs", () => {
    expect(diffDaysUtc("2026-01-01", "2026-01-02")).toBe(1);
    expect(diffDaysUtc("2026-01-02", "2026-01-01")).toBe(-1);
    expect(diffDaysUtc("2026-01-01", "2026-01-01")).toBe(0);
  });

  it("interest boundary: interestStartDate === asOf accrues 1 day (inclusive, UNVERIFIED)", () => {
    const inv = makeInvoice({
      principalPaise: 100_000 * 100,
      acceptanceDate: "2026-01-01",
      agreedCreditDays: 30,
    });
    // Due: 2026-01-31, Interest start: 2026-02-01 (1 day overdue)
    const clock = computeClock(inv, "2026-02-01").value;
    const res = computeSec16Interest(inv.principalPaise, [], clock, "2026-02-01");
    expect(clock.daysOverdue).toBe(1);
    expect(res.value.partialDays).toBe(1);
    expect(res.value.interestPaise).toBeGreaterThan(0);
  });

  it("clamps negative agreedCreditDays to 0 instead of using negative offset", () => {
    const inv = makeInvoice({
      hasWrittenAgreement: true,
      agreedCreditDays: -10,
      acceptanceDate: "2026-01-01",
    });
    const res = computeClock(inv, "2026-02-01");
    expect(res.value.blocked).toBe(false);
    expect(res.value.creditDaysApplied).toBe(0);
    expect(res.value.appointedDueDate).toBe("2026-01-01");
  });

  it("divRoundHalfUp rounds half-up accurately for BigInt paise", () => {
    expect(divRoundHalfUp(100n, 3n)).toBe(33n);
    expect(divRoundHalfUp(101n, 3n)).toBe(34n);
    expect(divRoundHalfUp(156_250n, 10_000n)).toBe(16n);
  });

  it("throws instead of silently overflowing MAX_SAFE_INTEGER in interest math (F-18)", () => {
    const hugeInv = makeInvoice({
      principalPaise: Number.MAX_SAFE_INTEGER,
      acceptanceDate: "2026-01-01",
      agreedCreditDays: 30,
    });
    const clock = computeClock(hugeInv, "2026-04-01").value;
    expect(() => computeSec16Interest(hugeInv.principalPaise, [], clock, "2026-04-01")).toThrow(
      /MAX_SAFE_INTEGER|overflow/i,
    );
  });
});
