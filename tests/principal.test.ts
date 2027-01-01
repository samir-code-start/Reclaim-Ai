import { destination, matchesPrincipalDraft } from "../src/lib/handoff";
import { expect, it, vi } from "vitest";
import { computeBuyerCase, buildMsefcCaseMarkdown } from "../src/engine";
import { buildSampleSeed } from "../src/lib/sample-seed";
import { buildDraftContext } from "../src/lib/draft-context";
import { buildFallbackTemplate } from "../src/lib/templates";
import { POST } from "../src/app/api/drafts/email/route";

const generate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/firebase/admin", () => ({ requireServerAuth: async () => ({ ok: true, user:{uid:"test"} }) }));
vi.mock("@/lib/workspace-server",()=>({
  authorizedSnapshot:async()=>({...seed,settings:{asOfOverride:date,bankRateBps:550}})
}));
vi.mock("@/lib/llm", () => ({ generateStructuredJson: generate, logAiTelemetry: vi.fn() }));
const date = "2026-12-22";
const seed = buildSampleSeed(date);
const buyer = seed.buyers.find(b => b.id === "demo-b03")!;
const c = computeBuyerCase(buyer, seed.invoices, seed.payments, seed.profile, date);
const late = c.invoices.find(x=>x.clock.value.daysOverdue>0)!.invoice;

it("separates overdue, due today, later, blocked and held principal", () => {
  const extra = [
    {...late,id:"held",invoiceNumber:"HELD",status:"unconfirmed" as const},
    {...late,id:"blocked",invoiceNumber:"BLOCK",hasWrittenAgreement:true,agreedCreditDays:null},
    {...late,id:"today",invoiceNumber:"TODAY",acceptanceDate:"2026-12-07"}
  ];
  const result=computeBuyerCase(buyer,[...seed.invoices,...extra],[],seed.profile,date);
  expect(result.principal).toEqual({overdue:6136000,withinTerms:8260000,blocked:6136000,held:6136000,open:20532000,overdueCount:1});
  const md=buildMsefcCaseMarkdown(result,seed.profile);
  expect(md).not.toMatch(/Total Claim Amount|HELD/);
  expect(md).toContain("Blocked");
  expect(md).toContain("Overdue principal:** ₹61,360.00");
  expect(md.split("## Account statement")[0]).not.toContain("/012");
});

it("rejects unsafe aggregate balances even when individual invoices fit",()=>{
  const huge={...late,invoiceDate:date,acceptanceDate:date,principalPaise:Number.MAX_SAFE_INTEGER};
  expect(()=>computeBuyerCase(buyer,[huge,{...huge,id:"other"}],[],seed.profile,date)).toThrow(RangeError);
});

it.each(["email","whatsapp"] as const)("keeps %s principal-only and excludes unverified assertions",async channel=>{
  const context=buildDraftContext(c,seed.profile.name,channel,"A complaint has already been filed.")!;
  expect(context.totalDueFormatted).toBe("₹61,360.00");
  expect(JSON.stringify(context)).not.toMatch(/504\.33|61,864|complaint/);
  expect(buildFallbackTemplate({...context,stage:4,customNote:"We filed yesterday."}).templateBody)
    .not.toMatch(/filed|interest|prior|samadhaan|total_due/i);
  generate.mockReset().mockResolvedValue({ok:true,data:{subject:"Demand",templateBody:"Complaint filed for {{invoice_numbers}} {{principal}}"}});
  const res=await POST(new Request("http://localhost/api/drafts/email",{method:"POST",headers:{"x-reclaim-buyer":buyer.id},body:JSON.stringify(context)}));
  const output=await res.json();
  expect(output.guard.passed).toBe(true);
  expect(output.body).toContain("₹61,360.00");
  expect(output.body).not.toMatch(/filed|interest|012|tax|61,864/i);
  if(channel==="whatsapp") expect(generate).not.toHaveBeenCalled();
});

it("does not attribute multiple payments to a single date",()=>{
  const payments=["2026-12-08","2026-12-10"].map((paidDate,i)=>({...seed.payments[0]!,buyerId:buyer.id,id:String(i),invoiceId:late.id,paidDate}));
  const result=computeBuyerCase(buyer,[late],payments,seed.profile,date);
  const request=buildDraftContext(result,"Supplier","email","")!;
  expect(request.partialPaidFormatted).toBe("₹40,000.00");
  expect(request.lastPaymentDateDisplay).toBe("");
});

it("validates a single destination and checks the exact returned wording", async () => {
  expect(destination({...buyer,email:"accounts@example.invalid"},"email")).toBe("");
  expect(destination({...buyer,phone:""},"whatsapp")).toBe("");
  expect(destination({...buyer,phone:"90000/+111"},"whatsapp")).toBe("");
  expect(destination(buyer,"whatsapp")).toMatch(/^91\d{10}$/);
  const input=buildDraftContext(c,seed.profile.name,"email","warm")!;
  generate.mockResolvedValue({ ok:true, data:{request:"date"} });
  const res=await POST(new Request("http://localhost/api/drafts/email",{method:"POST",headers:{"x-reclaim-buyer":buyer.id},body:JSON.stringify(input)}));
  const draft=await res.json();
  expect(draft.source).toBe("ai");
  expect(matchesPrincipalDraft(input,draft)).toBe(true);
  expect(matchesPrincipalDraft(input,{...draft,body:draft.body+" We filed."})).toBe(false);
});
