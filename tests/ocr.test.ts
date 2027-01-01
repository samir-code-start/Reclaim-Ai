import {expect,it} from "vitest";
import {parseOcr} from "../src/lib/ocr";

it("reads source evidence without mixing invoice and acceptance dates",()=>{
 const text = "Invoice No.: RCL/26-27/006 Invoice Date: 20-Nov-2026\nBILLTO\nCrestline Packaging Industries\nDelivery Date: 20-Nov-2026 Acceptance Date: 21-Nov-2026\nGrand Total Rs. 61,360.00\nNo written agreement";
 const result=parseOcr(text);
 expect(result).toMatchObject({invoiceNumber:"RCL/26-27/006",buyerName:"Crestline Packaging Industries",principalPaise:6136000,acceptanceDate:"2026-11-21",invoiceDate:"2026-11-20",hasWrittenAgreement:false});
 for(const quote of Object.values(result.fieldQuotes)) expect(text).toContain(quote);
});
it("leaves invalid dates and missing amounts unconfirmed",()=>{
 const result=parseOcr("Invoice Date: 31-Feb-2026\nWritten agreement referenced");
 expect(result.invoiceDate).toBeNull();
 expect(result.principalPaise).toBeNull();
 expect(result.agreedCreditDays).toBeNull();
});
it("reads Indian dates and totals without treating the unpaid balance as principal",()=>{
 expect(parseOcr("Invoice Date: 15/11/2026\nDelivery Date: 18-11-2026\nTotal Amount: Rs. 50,000.00")).toMatchObject({invoiceDate:"2026-11-15",deliveryDate:"2026-11-18",principalPaise:5000000});
 expect(parseOcr("Net Total 100.25").principalPaise).toBe(10025);
 expect(parseOcr("Balance Due: 55").principalPaise).toBeNull();
});
