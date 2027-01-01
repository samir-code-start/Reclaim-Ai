import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { computeAllBuyerCases } from "@/engine";
import { parseInvoicesCsv } from "@/engine/csv";
import { reconcile } from "@/engine/posting";
import { createEmptyState, type ReclaimState } from "@/lib/store";

const db = new PGlite();
const date = "2026-12-08";
const buyer = {id:"b", name:"Synthetic", email:"", phone:"", provenance:"manual" as const, createdAt:date};
const invoices = ["041","058","079"].map((id,i) => ({
  id, invoiceNumber:"PPW/26-27/"+id, buyerId:buyer.id, invoiceDate:"2026-08-18",
  acceptanceDate:"2026-08-20", deliveryDate:null, agreedCreditDays:null, hasWrittenAgreement:false,
  principalPaise:[98000000,42000000,18000000][i]!, status:"confirmed" as const,
  provenance:"confirmed" as const, unreadableFields:[], fieldQuotes:{}, createdAt:date,
}));
const payment = {id:"receipt", invoiceId:"058", buyerId:"b", paidDate:date,
  amountPaise:20000000, createdAt:date, provenance:"manual" as const};
const original = {...createEmptyState(), buyers:[buyer], invoices, payments:[payment]};
const cases = (s:ReclaimState, day=date) => computeAllBuyerCases(s.buyers,s.invoices,s.payments,s.profile,day,s.settings);

beforeAll(async()=>{
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create function auth.jwt() returns jsonb language sql as $$
      select current_setting('request.jwt.claims',true)::jsonb $$;`);
  const [base,...rest] = readdirSync("supabase/migrations").filter(f=>f.endsWith(".sql")).sort();
  const migrate = (f:string)=>db.exec(readFileSync("supabase/migrations/"+f,"utf8"));
  await migrate(base!);
  await db.query("insert into reclaim_workspaces values ('legacy',7,$1), ('bad',1,$2)",
    [original,{...original,payments:[{...payment,invoiceId:"missing"}]}]);
  for (const file of rest) await migrate(file);
}, 60000);
afterAll(()=>db.close());

async function as(user:string,provider="password",exp=4102444800) {
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claims',$1,false)",
    [JSON.stringify({sub:user,exp,firebase:{sign_in_provider:provider}})]);
}
async function run(workspace:string,command="read",params:object={}) {
  const {rows} = await db.query<{result:{snapshot:ReclaimState;revision:number;conflict?:boolean;role:string}}>(
    "select reclaim_ledger($1,$2) result",[command,{workspace,...params}]);
  return rows[0]!.result;
}
function save(workspace:string,expected:number,operation:string,snapshot:ReclaimState) {
  return run(workspace,"save",{expected,operation,snapshot});
}

it("removes direct access to the original even for its owner",async()=>{
  await as("legacy");
  await expect(db.query("select * from reclaim_workspaces")).rejects.toThrow(/permission denied/);
  await expect(db.query("update reclaim_workspaces set revision=8")).rejects.toThrow(/permission denied/);
  await expect(run("legacy")).rejects.toThrow();
});
it("restricts every account to its own ledger even through direct SQL calls",async()=>{
  await as("a");
  expect((await run("a")).role).toBe("owner");
  for (const role of ["staff","ca","owner"]) {
    await expect(run("a","member",{subject:"b",role})).rejects.toThrow();
  }
  await as("b");
  expect((await run("b")).role).toBe("owner");
  await expect(run("a")).rejects.toThrow();
  await expect(save("a",0,"foreign",original)).rejects.toThrow();
  await expect(db.query("select ledger.reclaim_ledger('read',$1)",[{workspace:"a"}])).rejects.toThrow();
  await expect(db.query("select * from ledger.receipts")).rejects.toThrow();
  await as("a","anonymous");
  await expect(run("a")).rejects.toThrow();
  await as("a","password",1);
  await expect(run("a")).rejects.toThrow();
});

it("serializes competing tabs, retains both proposals and replays one receipt exactly once",async()=>{
  await as("supplier");
  const first = await run("supplier"), second = await run("supplier");
  const posted = await save("supplier",first.revision,"op",original);
  const other = {...original,payments:[]};
  expect((await save("supplier",second.revision,"late",other)).conflict).toBe(true);
  expect(await save("supplier",0,"op",original)).toEqual(posted);
  await expect(save("supplier",0,"op",other)).rejects.toThrow();
  await as("supplier");
  const {snapshot:s} = await run("supplier");
  expect(s).toEqual(original);
  const result = cases(s)[0]!;
  expect(result.outstandingPrincipalPaise).toBe(138000000);
  expect(result.invoices.find(i=>i.invoice.id==="058")?.interest.value.principalRemainingPaise).toBe(22000000);
  const csv = invoices.map(i=>({...i,buyerName:buyer.name,buyerGstin:"",buyerEmail:"",buyerPhone:"",rowNumber:1}));
  expect(reconcile(csv,s.buyers,s.invoices).duplicates).toHaveLength(3);
  const report=parseInvoicesCsv("buyer_name,invoice_number,invoice_date,amount_rupees,paid_amount\nSynthetic,PPW/26-27/058,2026-08-18,420000,0");
  expect(report.accepted).toHaveLength(0);
  expect(report.rejected[0]?.reason).toMatch(/receipt/i);
  expect((await run("supplier")).snapshot.payments).toEqual([payment]);
  await db.exec("reset role");
  expect((await db.query("select proposal from ledger.operations where operation='late'")).rows).toEqual([{proposal:other}]);
});

it("rolls back invalid allocations, duplicate invoices and ambiguous receipts, preserves reversals",async()=>{
  await as("atomic");
  await run("atomic");
  for (const patch of [{buyerId:"missing"},{amountPaise:42000001},{amountPaise:1.5},{paidDate:"2026-02-31"}]) {
    await expect(save("atomic",0,"op",{...original,payments:[{...payment,...patch}]})).rejects.toThrow();
  }
  await expect(save("atomic",0,"op",{...original,invoices:[...invoices,{...invoices[0]!,id:"copy"}]})).rejects.toThrow();
  await save("atomic",0,"op",original);
  await expect(save("atomic",1,"dup",{...original,payments:[payment,{...payment,id:"two"}]})).rejects.toThrow();
  await expect(save("atomic",1,"edit",{...original,payments:[{...payment,amountPaise:1}]})).rejects.toThrow();
  await expect(save("atomic",1,"cascade",createEmptyState())).rejects.toThrow();
  await expect(save("atomic",1,"omitted",{...original,payments:[]})).rejects.toThrow();
  await run("atomic","save",{expected:1,operation:"reverse",reversal:payment.id,snapshot:{...original,payments:[]}});
  await expect(save("atomic",2,"repost",original)).rejects.toThrow();
  await db.exec("reset role");
  expect((await db.query("select amount from ledger.allocations where workspace='atomic'")).rows).toHaveLength(1);
  expect((await db.query("select * from ledger.reversals where workspace='atomic'")).rows).toHaveLength(1);
});

it("holds invalid legacy rows, restores staged data, checks allocation and fixed-date parity before activation",async()=>{
  await db.exec("reset role");
  await expect(db.query("select ledger.stage('bad')")).rejects.toThrow();
  await db.query("select ledger.stage('legacy')");
  await as("legacy");
  await expect(run("legacy")).rejects.toThrow();
  await db.exec("reset role");
  const backup = await db.dumpDataDir();
  const restored = new PGlite({loadDataDir:backup});
  try {
    const {rows} = await restored.query<{snapshot:ReclaimState}>("select snapshot from ledger.workspaces where workspace='legacy'");
    expect(rows[0]!.snapshot).toEqual(original);
    for (const day of ["2026-12-07",date]) expect(cases(rows[0]!.snapshot,day)).toEqual(cases(original,day));
    expect((await restored.query("select receipt, invoice, amount::int from ledger.allocations where workspace='legacy'")).rows)
      .toEqual([{receipt:"receipt",invoice:"058",amount:20000000}]);
  } finally { await restored.close(); }
  await db.query("select ledger.activate('legacy',7)");
  await as("legacy");
  expect((await run("legacy")).snapshot).toEqual(original);
  await db.exec("reset role");
  expect((await db.query("select revision,snapshot from reclaim_workspaces where owner_id='legacy'")).rows)
    .toEqual([{revision:7,snapshot:original}]);
},60000);

it("links stable facts and invoice corrections to original records without promoting pending evidence",async()=>{
  await as("history");
  await run("history");
  const facts = (["alias","site","contact","registration","customerCode","evidence","terms","acceptance",
    "promise","dispute","preference","draft","opened","markedSent"] as const).map(kind=>({
      id:kind,buyerId:"b",kind,value:"synthetic",source:"manual",businessDate:date,review:"confirmed" as const,
    }));
  await expect(save("history",0,"hold",{...original,facts:[{...facts[0]!,review:"pending"}]})).rejects.toThrow();
  await save("history",0,"before",{...original,facts});
  await save("history",1,"after",{...original,
    facts:facts.map(f=>f.kind==="site"?{...f,value:"new site"}:f),
    invoices:invoices.map(i=>i.id==="058"?{...i,acceptanceDate:"2026-08-21"}:i)});
  await db.exec("reset role");
  const audit=await db.query(`select v.kind,v.author,p.payload->>'value' as old
    from ledger.versions v join ledger.versions p on v.supersedes=p.version
    where v.workspace='history' order by v.kind`);
  expect(audit.rows).toEqual([{kind:"invoices",author:"history",old:null},{kind:"site",author:"history",old:"synthetic"}]);
});
it("holds invalid terms, missing source fields and unsupported buyer data at the storage boundary",async()=>{
  await as("invalid");
  await run("invalid");
  for (const patch of [{agreedCreditDays:1.5},{deliveryDate:"2026-08-17"},{acceptanceDate:"2026-08-17"},
    {agreedCreditDays:-2},{invoiceNumber:5},{unreadableFields:[{}]}]) {
    await expect(save("invalid",0,"bad",{...original,invoices:invoices.map(i=>({...i,...patch}))} as ReclaimState)).rejects.toThrow();
  }
});
