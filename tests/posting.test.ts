import { it, expect } from "vitest";
import { buildSampleSeed } from "../src/lib/sample-seed";
import { receiptIssue, availablePrincipal, reconcile, invoiceMatch } from "../src/engine/posting";
import { parseInvoicesCsv } from "../src/engine/csv";
const day = "2026-12-22";
const { invoices, buyers, payments } = buildSampleSeed(day);
const invoice = invoices[0]!;
const receipt = { ...payments[0]!, id:"fresh", reference:"AB01", paidDate:"2026-12-09", amountPaise:9800000 };

it("checks a backdated receipt against later payments, IDs, dates and references",()=>{
  expect(availablePrincipal(invoice,payments)).toBe(9800000);
  expect(receiptIssue(invoices,payments,receipt,day,day)).toBeNull();
  for(const patch of [{id:payments[0]!.id},{amountPaise:9800001},{amountPaise:0},{amountPaise:1.5},
    {buyerId:"other"},{invoiceId:"missing"},{paidDate:"2026-01-01"},{paidDate:"2026-12-23"},
    {paidDate:"2026-02-30"},{reference:" partial-demo-001 "}]) {
    expect(receiptIssue(invoices,payments,{...receipt,...patch},day,day)).toBeTruthy();
  }
  expect(receiptIssue(invoices,payments,receipt,"2026-12-08",day)).toBeTruthy();
  expect(receiptIssue(invoices,payments,receipt,day,"2026-12-08")).toBeTruthy();
  expect(receiptIssue([{...invoice,status:"unconfirmed"}],[],receipt,day,day)).toBeTruthy();
  expect(receiptIssue(invoices,[...payments,receipt],{...receipt,id:"another",reference:"B"},day,day)).toBeTruthy();
});
it("holds an ambiguous repeat but accepts independent references",()=>{
  const same={...payments[0]!,id:"new",reference:""};
  expect(receiptIssue(invoices,payments,same,day,day)).toMatch(/similar/i);
  expect(receiptIssue(invoices,payments,{...same,reference:"fresh"},day,day)).toBeNull();
});
it("checks identity, fingerprints and terms against the whole register",()=>{
  expect(invoiceMatch(invoice,invoices)?.kind).toBe("duplicate");
  for (const patch of [{buyerId:"other"},{invoiceDate:"2026-08-02"},{principalPaise:1},{agreedCreditDays:1}]) {
    expect(invoiceMatch({...invoice,...patch},invoices)?.kind).toBe("conflict");
  }
  expect(invoiceMatch({...invoice,invoiceNumber:"new",sourceFingerprint:"same"},[{...invoice,sourceFingerprint:"same"}])?.kind).toBe("conflict");
});
const header="buyer_name,invoice_number,invoice_date,amount,buyer_gstin";
it("holds both sides of same-name different GSTIN, and same number different buyer",()=>{
  const rows=parseInvoicesCsv([header,"Co A,A,2026-08-01,10,27AAAAA0000A1Z5","co a,B,2026-08-01,10,29BBBBB0000B1Z5",
    "Co B,C,2026-09-01,10,","Co C,C,2026-09-01,20,"].join("\n")).accepted;
  const review=reconcile(rows,buyers,invoices);
  expect(review.additions).toHaveLength(0);
  expect(review.holds).toHaveLength(4);
});
it("keeps the ledger untouched during preview and holds name-only assignments",()=>{
  const b=buyers[0]!;
  const rows=parseInvoicesCsv([header,b.name+",A,2026-08-01,20,","New Co,AX1,01/09/2026,15,"].join("\n")).accepted;
  const review=reconcile(rows,buyers,invoices);
  expect(review.holds).toHaveLength(1);
  expect(review.additions).toHaveLength(1);
  expect(review.amountPaise).toBe(1500);
  expect(invoices).toHaveLength(12);
});
