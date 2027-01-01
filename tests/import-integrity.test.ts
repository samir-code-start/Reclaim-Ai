import { expect, it } from "vitest";
import { buildSampleSeed } from "../src/lib/sample-seed";
import { computeAllBuyerCases, exportCasesToCsv, parseInvoicesCsv } from "../src/engine";

const date="2026-12-22";
const s=buildSampleSeed(date);
const header="buyer_name,invoice_number,invoice_date,amount_rupees";
const row="Test Co,AX1,2026-09-01,1000";

it("refuses to recreate a report without its receipts or hold status",()=>{
  const report=exportCasesToCsv(computeAllBuyerCases(s.buyers,s.invoices,s.payments,s.profile,date));
  for (const csv of [report,header+",paid_amount,payment_date\n"+row+",500,2026-10-01",
    header+",status\n"+row+",unconfirmed",header+",paid_rupees\n"+row+",0"]) {
    const result=parseInvoicesCsv(csv);
    expect(result.accepted).toHaveLength(0);
    expect(result.rejected[0]?.reason).toMatch(/report|receipt|status/i);
  }
});
it("supports both calendar formats but rejects impossible dates and inverted evidence",()=>{
  const result=parseInvoicesCsv(header+",delivery_date\nTest Co,001,01/09/2026,1000,02/09/2026\n"+row+",2026-08-30\nTest Co,002,31/02/2026,50,");
  expect(result.accepted.map(i=>[i.invoiceNumber,i.invoiceDate,i.deliveryDate])).toEqual([["001","2026-09-01","2026-09-02"]]);
  expect(result.rejected).toHaveLength(2);
});
it("does not silently overwrite a duplicate header or assume unknown terms",()=>{
  for(const col of ["amount_rupees","has_written_agreement"]) {
    expect(parseInvoicesCsv(header+","+col+"\n"+row+",99").accepted).toHaveLength(0);
  }
});
