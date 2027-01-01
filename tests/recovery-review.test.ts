import { expect, it } from "vitest";
import { buildMsefcCaseMarkdown, computeBuyerCase } from "../src/engine";
import { buildSampleSeed } from "../src/lib/sample-seed";
import { buildDraftContext } from "../src/lib/draft-context";

const date = "2026-12-22";
const seed = buildSampleSeed(date);
const buyer = seed.buyers.find(b => b.id === "demo-b03")!;
const c = computeBuyerCase(buyer, seed.invoices, seed.payments, seed.profile, date);
const late = c.invoices.find(x => x.clock.value.daysOverdue > 0)!.invoice;

it("explains later balances only in the account statement", () => {
  const [demand, account] = buildMsefcCaseMarkdown(c, seed.profile).split("## Account statement");
  expect(account).toContain("RCL/26-27/012 · Within terms · ₹21,240.00");
  expect(demand).not.toContain("/012");
});

it("rebuilds both channels after a partial payment, leaving future receipts out", () => {
  const payment = { id:"p", buyerId:buyer.id, invoiceId:late.id, amountPaise:100000,
    paidDate:date, createdAt:date, provenance:"manual" as const };
  const revised = computeBuyerCase(buyer,seed.invoices,[payment,{...payment,id:"later",paidDate:"2026-12-23"}],seed.profile,date);
  for (const channel of ["email","whatsapp"] as const) {
    const input = buildDraftContext(revised,seed.profile.name,channel,"")!;
    expect(input.invoiceNumbers).toBe(late.invoiceNumber);
    expect(input.principalFormatted).toBe("₹60,360.00");
    expect(input.partialPaidFormatted).toBe("₹1,000.00");
  }
});


it("does not label a case with missing written terms as evidence complete", () => {
  expect(c.gaps.some(g => g.code === "MISSING_WRITTEN_AGREEMENT")).toBe(true);
  expect(c.priorityFactors.find(f => f.key === "gap_or_risk")?.detail).not.toBe("Evidence complete");
});

it("keeps held and blocked records out of both drafts even with an overdue invoice", () => {
  const result = computeBuyerCase(buyer, [...seed.invoices,
    {...late, id:"held", invoiceNumber:"HOLD", status:"unconfirmed"},
    {...late, id:"blocked", invoiceNumber:"BLOCK", hasWrittenAgreement:true, agreedCreditDays:null},
  ], seed.payments, seed.profile, date);
  for (const channel of ["email","whatsapp"] as const) {
    const request = buildDraftContext(result, seed.profile.name, channel, "");
    expect(request?.invoiceNumbers).toBe(late.invoiceNumber);
    expect(request?.principalFormatted).toBe("₹61,360.00");
  }
});
