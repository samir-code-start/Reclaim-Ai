import { describe, expect, it } from "vitest";
import {
  buildMsefcCaseMarkdown,
  computeBuyerCase,
  computeNextFyEnd,
  exportCasesToCsv,
  parseInvoicesCsv,
  parsePercentToBps,
  parseRupeesToPaise,
  type Buyer,
  type Invoice,
  type Payment,
  type SupplierProfile,
} from "../src/engine";

const profile: SupplierProfile = {
  name: "Test Micro Supplier",
  email: "supplier@example.com",
  phone: "9000000000",
  supplierClass: "micro",
  isTrader: false,
  udyamRegistered: true,
};

const buyer: Buyer = {
  id: "b1",
  name: "Alpha Industries",
  email: "buyer@example.com",
  phone: "9000000001",
  provenance: "manual",
  createdAt: "2026-01-01",
};

function makeInv(id: string, num: string, invoiceDate: string, amountRupees: number): Invoice {
  return {
    id,
    buyerId: "b1",
    invoiceNumber: num,
    invoiceDate,
    deliveryDate: invoiceDate,
    acceptanceDate: invoiceDate,
    principalPaise: amountRupees * 100,
    hasWrittenAgreement: true,
    agreedCreditDays: 30,
    status: "confirmed",
    provenance: "confirmed",
    unreadableFields: [],
    fieldQuotes: {},
    createdAt: invoiceDate,
  };
}

describe("Next FY End (31 March)", () => {
  it("computes the correct upcoming 31 March date", () => {
    expect(computeNextFyEnd("2026-12-22")).toBe("2027-03-31");
    expect(computeNextFyEnd("2026-04-01")).toBe("2027-03-31");
    expect(computeNextFyEnd("2026-02-15")).toBe("2026-03-31");
    expect(computeNextFyEnd("2026-03-31")).toBe("2026-03-31");
  });
});

describe("Rule-based Action Recommender & custom RBI rate", () => {
  it("softens tone when a payment occurred in the last 30 days", () => {
    const inv = makeInv("i1", "INV-1", "2026-07-01", 100_000);
    const pay: Payment = {
      id: "p1",
      invoiceId: "i1",
      buyerId: "b1",
      amountPaise: 20_000 * 100,
      paidDate: "2026-12-10",
      provenance: "manual",
      createdAt: "2026-12-10",
    };
    const res = computeBuyerCase(buyer, [inv], [pay], profile, "2026-12-22");
    expect(res.recommendation.flags).toContain("RECENT_PAYMENT_30D");
    expect(res.recommendation.headline.toLowerCase()).toContain("soften");
  });

  it("recommends consolidating when 3+ confirmed invoices are overdue", () => {
    const invs = [
      makeInv("i1", "INV-1", "2026-09-01", 50_000),
      makeInv("i2", "INV-2", "2026-09-10", 60_000),
      makeInv("i3", "INV-3", "2026-09-20", 70_000),
    ];
    const res = computeBuyerCase(buyer, invs, [], profile, "2026-12-22");
    expect(res.recommendation.flags).toContain("CONSOLIDATE_3PLUS");
    expect(res.recommendation.guidance.toLowerCase()).toContain("consolidate");
  });

  it("recalculates interest when bankRateBps changes via settings", () => {
    const inv = makeInv("i1", "INV-1", "2026-08-01", 100_000);
    const low = computeBuyerCase(buyer, [inv], [], profile, "2026-12-22", { bankRateBps: 500 });
    const high = computeBuyerCase(buyer, [inv], [], profile, "2026-12-22", { bankRateBps: 800 });
    expect(high.totalInterestPaise).toBeGreaterThan(low.totalInterestPaise);
  });

  it("uses the passed bankRateBps in interest inputs and formula string (F-03)", () => {
    const inv = makeInv("i1", "INV-1", "2026-08-01", 100_000);
    const res = computeBuyerCase(buyer, [inv], [], profile, "2026-12-22", { bankRateBps: 700 });
    const interest = res.invoices[0]!.interest;
    expect(interest.inputs.bankRateBps).toBe(700);
    expect(interest.formula).toContain("7.00%");
    expect(interest.formula).not.toContain("6.25%");
    expect(interest.unverifiedNotes.some((n) => n.includes("7.00%"))).toBe(true);
    expect(interest.unverifiedNotes.some((n) => n.includes("6.25%"))).toBe(false);
  });
});

describe("MSEFC Markdown Summary Generator", () => {
  it("produces audit-ready markdown with disclaimer and month-by-month table", () => {
    const inv = makeInv("i1", "INV-42", "2026-08-01", 100_000);
    const res = computeBuyerCase(buyer, [inv], [], profile, "2026-12-22");
    const md = buildMsefcCaseMarkdown(res, profile);
    expect(md).toContain("# MSEFC Case Summary — Alpha Industries");
    expect(md).toContain("INV-42");
    expect(md).toContain("Month-by-Month Interest Audit");
    expect(md).toContain("Not legal advice. Verify with your CA.");
    expect(md).toContain("UNVERIFIED");
  });
});

describe("Offline CSV Invoice Loader", () => {
  it("accepts valid rows, rejects bad/duplicate rows, and escapes formula injection", () => {
    const csv = [
      "buyer_name,invoice_number,invoice_date,amount_rupees,has_written_agreement,agreed_credit_days",
      "Beta Co,INV-100,2026-10-01,50000.50,true,30",
      "Beta Co,INV-100,2026-10-02,10000,false,",
      "=HYPERLINK(bad),INV-101,not-a-date,20000,false,",
      "Gamma Ltd,INV-102,2026-11-01,-500,false,",
    ].join("\n");

    const parsed = parseInvoicesCsv(csv);
    expect(parsed.accepted).toHaveLength(1);
    expect(parsed.accepted[0]?.principalPaise).toBe(5_000_050);
    expect(parsed.rejected).toHaveLength(3);
    expect(parsed.rejectedCsv).toContain("Duplicate invoice_number");
    expect(parsed.rejectedCsv).toContain("'=HYPERLINK(bad)");
  });

  it("exports all buyer invoices with live engine totals and formula escaping", () => {
    const evilBuyer: Buyer = { ...buyer, name: "=SUM(1,1)" };
    const inv = makeInv("i1", "INV-99", "2026-08-01", 100_000);
    const res = computeBuyerCase(evilBuyer, [inv], [], profile, "2026-12-22");
    const csv = exportCasesToCsv([res]);
    const rows = csv.split("\n");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("invoice_number");
    expect(rows[0]).toContain("sec16_interest_rupees");
    expect(rows[1]).toContain("\"'=SUM(1,1)\"");
    expect(rows[1]).toContain("INV-99");
    expect(rows[1]).toContain("100000.00");
  });

  it("parses rupees/percent strings exactly without float currency drift (F-17)", () => {
    expect(parseRupeesToPaise("19.99")).toBe(1999);
    expect(parseRupeesToPaise("0.29")).toBe(29);
    expect(parseRupeesToPaise("₹1,23,456.5")).toBe(12_345_650);
    expect(parseRupeesToPaise("500")).toBe(50_000);
    expect(parseRupeesToPaise("10.123")).toBeNull();
    expect(parseRupeesToPaise("-5")).toBeNull();
    expect(parseRupeesToPaise("0")).toBe(0);
    expect(parseRupeesToPaise("99999999999999999")).toBeNull();

    expect(parsePercentToBps("6.25")).toBe(625);
    expect(parsePercentToBps("6.2")).toBe(620);
    expect(parsePercentToBps("6")).toBe(600);
    expect(parsePercentToBps("6.255")).toBeNull();

    const csv = [
      "buyer_name,invoice_number,invoice_date,amount_rupees,has_written_agreement,agreed_credit_days",
      "Exact Co,INV-E1,2026-10-01,19.99,false,",
      "Exact Co,INV-E2,2026-10-01,10.123,false,",
    ].join("\n");
    const parsed = parseInvoicesCsv(csv);
    expect(parsed.accepted).toHaveLength(1);
    expect(parsed.accepted[0]?.principalPaise).toBe(1999);
    expect(parsed.rejected).toHaveLength(1);
  });
});
