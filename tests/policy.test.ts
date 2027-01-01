import { expect, it } from "vitest";
import { engineSettings, createEmptyState } from "@/lib/store";
import { addDaysUtc, exportCasesToCsv, buildMsefcCaseMarkdown, computeBuyerCase, computeAllBuyerCases, diffDaysUtc, todayIstIso,
  type Buyer, type Invoice, type Payment, type EngineSettings, type SupplierProfile } from "@/engine";
import { compareRankings } from "@/engine/priority";
import { buildDraftContext } from "@/lib/draft-context";
import { renderPrincipalDraft } from "@/lib/templates";

const day="2026-12-08";
const buyer:Buyer={id:"b",name:"Test",email:"",phone:"",provenance:"manual",createdAt:day};
const profile:SupplierProfile={name:"Supplier",email:"",phone:"",supplierClass:"micro",isTrader:false,udyamRegistered:true};
function invoice(id:string,date:string,rupees:number):Invoice {
  return {id,buyerId:"b",invoiceNumber:"PPW/26-27/"+id,invoiceDate:date,acceptanceDate:date,
    deliveryDate:null,principalPaise:rupees*100,hasWrittenAgreement:false,agreedCreditDays:null,
    status:"confirmed",provenance:"confirmed",unreadableFields:[],fieldQuotes:{},createdAt:day};
}
// Synthetic dates where absent. 041's anchor reconstructs the specified 97 reference days.
const oldest=invoice("041","2026-07-19",980000);
const paid={...invoice("058","2026-08-18",420000),acceptanceDate:"2026-08-20"};
const late=invoice("079","2026-09-25",180000);
function receipt(date=day,amount=20000000,id="r"):Payment {
  return {id,buyerId:"b",invoiceId:paid.id,amountPaise:amount,paidDate:date,provenance:"manual",createdAt:day};
}
function run(invoices:Invoice[],payments:Payment[]=[],asOf=day,settings:Partial<EngineSettings>={}) {
  return computeBuyerCase(buyer,invoices,payments,profile,asOf,{bankRateBps:650,...settings});
}
it("does not retroactively shrink interest on the day money arrives",()=>{
  expect(run([paid],[receipt()]).totalInterestPaise).toBe(run([paid]).totalInterestPaise);
});
it("preserves estimates after settlement and removes collection actions",()=>{
  const c=run([paid],[receipt(day,42000000)],"2026-12-20");
  expect(c.totalInterestPaise).toBe(run([paid]).totalInterestPaise);
  expect(c.residualInterestPaise).toBe(c.totalInterestPaise);
  expect(c.invoices[0]?.clock.value.daysOverdue).toBe(0);
  expect(c.stage).toBe(0);
  expect(c.recommendation.stage).toBe(0);
  expect(c.priorityScore).toBe(0);
  expect(buildDraftContext(c,"Supplier","email","")).toBeNull();
});
it("compares 079 on the same basis-point input and keeps the warning independent of recovery",()=>{
  const c=run([late]);
  const i=c.invoices[0]!;
  expect(i.clock.value.appointedDueDate).toBe("2026-10-10");
  expect(i.reference.clock.value.appointedDueDate).toBe("2026-11-09");
  expect(i.reference.clock.value.interestStartDate).toBe("2026-11-10");
  expect(i.reference.interest.value.interestPaise).toBe(282750);
  expect(i.reference.interest.value.partialDays).toBe(29);
  expect(i.reference.warningDate).toBe("2026-10-10");
  expect(i.reference.warningFyEnd).toBe("2027-03-31");
  expect(run([late],[],"2026-10-10").invoices[0]?.reference.exposure.value).toBe(false);
  const next=run([late],[],"2026-10-11").invoices[0]!;
  expect(next.reference.exposure.value).toBe(true);
  expect(next.reference.clock.value.daysOverdue).toBe(0);
  expect(next.reference.interest.value.interestPaise).toBe(0);
  expect(c.principal.overdue).toBe(18000000);
  expect(c.totalDuePaise).toBe(18000000+c.totalInterestPaise);
  expect(i.clock.value.warningFyEnd).toBe("2027-03-31");
  expect(run([late],[],"2027-04-02").invoices[0]?.clock.value.warningFyEnd).toBe("2027-03-31");
});
it("reconciles the supplied three-invoice example and shares a single suggested response",()=>{
  const c=run([oldest,paid,late],[receipt()]);
  expect(c.stage).toBe(4);
  expect(c.recommendation.stage).toBe(3);
  expect(c.reference.interestPaise).toBe(7021867);
  expect(c.reference.maxDaysOverdue).toBe(97);
  expect(c.principal.overdue).toBe(138000000);
  expect(c.invoices.map(i=>i.rawStage)).toEqual([4,4,3]);
  for(const channel of ["email","whatsapp"] as const) {
    const req=buildDraftContext(c,"Supplier",channel,"")!;
    expect(req.stage).toBe(3);
    const rendered=renderPrincipalDraft(req);
    expect(rendered.guard.passed).toBe(true);
    expect(rendered.body).toContain("13,80,000");
    expect(rendered.body).toContain("2,00,000");
    expect(rendered.body).not.toMatch(/interest|43B|filing/i);
  }
});
it("restarts after each receipt day, grouping same-day receipts and preserving accrued amounts",()=>{
  const a=receipt("2026-08-21",2000000,"a");
  const b=receipt("2026-10-15",5000000,"b");
  const d=receipt("2026-10-15",5000000,"d");
  const e=receipt("2026-11-25",8000000,"e");
  const i=run([paid],[e,b,d,a]).invoices[0]!;
  expect(i).toEqual(run([paid],[a,b,d,e]).invoices[0]);
  expect(i.reference.interest.value.periods.find(p=>p.from==="2026-10-16")).toMatchObject({
    openingPaise:30000000,days:30,to:"2026-11-14",interestPaise:487500,closingPaise:30487500,
  });
  for (const calc of [i.interest,i.reference.interest]) {
    const rows=calc.value.periods;
    expect(rows[0]?.openingPaise).toBe(40000000);
    expect(rows.at(-1)?.openingPaise).toBe(22000000);
    expect(rows.reduce((sum,p)=>sum+p.interestPaise,0)).toBe(calc.value.interestPaise);
    rows.forEach((p,n)=>{
      expect(p.days).toBe(diffDaysUtc(p.from,p.to)+1);
      if(n) expect(p.from).toBe(addDaysUtc(rows[n-1]!.to,1));
      expect(p.closingPaise).toBe(p.openingPaise+p.interestPaise);
    });
  }
});
it("limits only the 30-day reference at 60 blocks per segment",()=>{
  const i=run([paid],[],"2033-01-01").invoices[0]!;
  expect(i.reference.interest.value.fullMonths).toBe(60);
  expect(i.reference.interest.value.capped).toBe(true);
  expect(i.interest.value.fullMonths).toBeGreaterThan(60);
});
it.each([[0,0],[1,1],[15,1],[16,2],[45,2],[46,3],[90,3],[91,4]])("maps %i days to invoice and buyer stage %i",(age,stage)=>{
  const c=run([late],[],addDaysUtc("2026-10-10",age));
  expect(c.invoices[0]?.rawStage).toBe(stage);
  expect(c.recommendation.stage).toBe(stage);
});
it.each([[0,3],[30,3],[31,4],[-1,4]])("applies recent receipt rules at %i days",(days,stage)=>{
  const c=run([paid],[receipt(addDaysUtc(day,-days))]);
  expect(c.recommendation.stage).toBe(stage);
});
it("ignores unverified and orphan receipts, but counts settled confirmed invoices for tone only",()=>{
  const unknown=receipt();
  expect(run([oldest],[unknown]).recommendation.stage).toBe(4);
  expect(run([oldest,paid],[{...unknown,provenance:"ai-suggested"}]).totalPaidPaise).toBe(0);
  const c=run([oldest,paid],[receipt(day,42000000)]);
  expect(c.recommendation.stage).toBe(3);
  expect(buildDraftContext(c,"Supplier","email","")?.partialPaidFormatted).toBe("");
});
it("counts only three open raw Stage 2+ invoices and holds a softened Stage 0 demand",()=>{
  const young=invoice("new","2026-11-20",50000);
  expect(run([oldest,paid,young]).recommendation.flags).not.toContain("CONSOLIDATE_3PLUS");
  expect(run([oldest,paid,late]).recommendation.flags).toContain("CONSOLIDATE_3PLUS");
  const c=run([young],[{...receipt(day,5),invoiceId:young.id}]);
  expect(c.recommendation.stage).toBe(0);
  expect(buildDraftContext(c,"Supplier","email","")).toBeNull();
});
it("keeps future issues, objections and missing written terms out of demands",()=>{
  const future=invoice("future","2026-12-09",7000);
  expect(run([future]).principal.open).toBe(0);
  const blocked=run([{...late,hasWrittenAgreement:true}]);
  expect(blocked.principal.blocked).toBe(18000000);
  expect(blocked.invoices[0]?.reference.warningDate).toBe("2026-11-09");
  expect(blocked.invoices[0]?.clock.value.warningFyEnd).toBeNull();
  const dispute=run([late],[],day,{disputes:[{buyerId:"b",invoiceId:late.id,businessDate:day}]});
  expect(dispute.principal.blocked).toBe(18000000);
  expect(dispute.hasExposure43Bh).toBe(false);
  expect(buildDraftContext(dispute,"Supplier","email","")).toBeNull();
  const fallback=run([{...late,acceptanceDate:null,deliveryDate:"2026-09-29"}]).invoices[0]!;
  expect(fallback.clock.value.baseSource).toBe("deliveryDate");
  expect(fallback.clock.value.assumed).toBe(true);
  expect(fallback.reference.clock.value.baseSource).toBe("invoiceDate");
});
it("compares rankings without changing the worklist or sorting balances by priority",()=>{
  const second={...buyer,id:"a",name:"A"};
  const extra={...invoice("large",day,3000000),buyerId:second.id};
  const list=computeAllBuyerCases([buyer,second],[oldest,extra],[],profile,day);
  const ranks=compareRankings(list);
  expect(list[0]?.buyer.id).toBe("b");
  expect(ranks.balances[0]?.buyer.id).toBe("a");
  expect(ranks.rows.find(r=>r.id==="a")?.referenceScore).toBe(40);
  expect(ranks.rows.find(r=>r.id==="b")?.referenceScore).toBe(59.2);
  const mixed=run([late,{...extra,buyerId:"b"}]);
  expect(compareRankings([mixed]).rows[0]?.withoutWithinScore).toBe(run([late]).priorityScore);
  expect(mixed.priorityScore).toBeGreaterThan(run([late]).priorityScore);
  expect(compareRankings([run([])]).rows[0]?.referenceScore).toBe(0);
});
it("records rate provenance without inventing a rate effective date",()=>{
  const info={source:"manual" as const,retrievedAt:null,effectiveDate:"2026-01-01",sourceUrl:null};
  const c=run([paid],[],day,{rate:info});
  expect(c.policy.rate).toMatchObject({...info,bankRateBps:650});
  expect(c.policy.version).toBeTruthy();
  expect(run([paid]).policy.rate.effectiveDate).toBeNull();
  expect(todayIstIso(new Date("2026-12-07T18:30:00Z"))).toBe(day);
});

it("keeps warning dates, held amounts and the recommendation distinct in both exports",()=>{
  const c=run([paid,late,oldest],[receipt()]);
  const csv=exportCasesToCsv([c]);
  const md=buildMsefcCaseMarkdown(c,profile);
  expect(csv).toContain("raw_invoice_stage,suggested_stage,warning_fy_end");
  expect(csv).toContain("2026-11-09,2026-10-10,2827.50");
  expect(md).toContain("Raw Stage 4 · suggested Stage 3");
  expect(md).toContain("70,218.67");
  expect(md.split("## Account statement")[0]).not.toContain("70,218.67");
});
it("does not activate future or rejected objections and applies a confirmed one as of its business date",()=>{
  const state=createEmptyState();
  state.facts=[{id:"objection",buyerId:buyer.id,kind:"dispute",review:"rejected",businessDate:day,value:"test",source:"manual"}];
  expect(run([late],[],day,engineSettings(state)).principal.blocked).toBe(0);
  state.facts[0]!.review="confirmed";
  expect(run([late],[],addDaysUtc(day,-1),engineSettings(state)).principal.blocked).toBe(0);
  expect(run([late],[],day,engineSettings(state)).principal.blocked).toBe(18000000);
});
it("keeps an operator flag from creating obligations before a deadline or implying filing eligibility",()=>{
  const calculate=(date:string)=>computeBuyerCase({...buyer,unresponsive:true},[late],[],profile,date);
  expect(calculate("2026-10-10").stage).toBe(0);
  expect(buildDraftContext(calculate("2026-10-10"),"Test","email","")).toBeNull();
  expect(calculate(day).recommendation.flags).not.toContain("MSEFC_ELIGIBLE");
});
it("keeps currency inputs exact and rejects invalid basis points",()=>{
  expect(()=>run([paid],[],day,{bankRateBps:650.5})).toThrow();
  expect(()=>run([{...paid,principalPaise:1.5}])).toThrow();
  const tiny=run([{...paid,principalPaise:100}],[],"2026-12-03").invoices[0]!;
  expect(tiny.reference.interest.value.interestPaise).toBe(3);
});
it("breaks portfolio ties by open balance and name without changing the default sort",()=>{
  const rows=computeAllBuyerCases([{...buyer,name:"Zed"},{...buyer,id:"a",name:"Alpha"}],
    [late,{...late,id:"second",buyerId:"a"}],[],profile,day);
  expect(rows.map(c=>c.buyer.name)).toEqual(["Zed","Alpha"]);
  expect(compareRankings(rows).rows.map(c=>c.name)).toEqual(["Alpha","Zed"]);
});

it("makes a calendar anniversary dip visible for accountant review instead of silently changing the convention",()=>{
  const jan=invoice("edge","2026-12-16",100000);
  const before=run([jan],[],"2027-01-31").totalInterestPaise;
  const after=run([jan],[],"2027-02-01");
  expect(after.totalInterestPaise).toBeLessThan(before);
  expect(after.unverifiedNotes.join(" ")).toContain("can decrease at the first anniversary");
});
it("does not expose unconfirmed accrual as a calculated amount in the ledger export",()=>{
  const held=run([{...late,status:"unconfirmed",provenance:"ai-suggested"}]);
  expect(held.totalInterestPaise).toBe(0);
  expect(held.invoices[0]?.interest.value.interestPaise).toBe(0);
  expect(held.invoices[0]?.reference.interest.value.interestPaise).toBe(0);
  expect(held.invoices[0]?.clock.value.blocked).toBe(true);
  expect(exportCasesToCsv([held])).toContain("Blocked");
  expect(held.principal.held).toBe(18000000);
  expect(held.principal.open).toBe(0);
});
