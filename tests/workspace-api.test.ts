import { afterEach,beforeEach,expect,it,vi } from "vitest";
import { POST } from "@/app/api/workspace/route";
import { POST as draft } from "@/app/api/drafts/email/route";
import { POST as extract } from "@/app/api/invoices/extract/route";
import { computeBuyerCase } from "@/engine";
import { buildDraftContext } from "@/lib/draft-context";
import { buildSampleSeed } from "@/lib/sample-seed";
import { createEmptyState } from "@/lib/store";
import { privateModeRequired } from "@/lib/auth/private-mode";

vi.mock("@/lib/llm",()=>({generateStructuredJson:vi.fn()}));
vi.mock("@/lib/local-reader",()=>({readInvoiceImage:vi.fn()}));
const {session,verify}=vi.hoisted(()=>({session:vi.fn(),verify:vi.fn()}));
vi.mock("@/lib/firebase/admin",()=>({
  verifyServerSession:session,
  requireServerAuth:async()=>({ok:true,user:await session()}),
  getFirebaseAdminAuth:()=>({verifyIdToken:verify}),
}));
const db=vi.fn();
const user={uid:"supplier",isAnonymous:false};
const date="2026-12-22";
const seed=buildSampleSeed(date);
const buyer=seed.buyers.find(b=>b.id==="demo-b03")!;
const state={...createEmptyState(),...seed,settings:{asOfOverride:date,bankRateBps:550}};
const input=buildDraftContext(computeBuyerCase(buyer,seed.invoices,seed.payments,seed.profile,date,state.settings),
  seed.profile.name,"whatsapp","")!;
const current={workspace:"supplier",role:"owner",revision:3,snapshot:state};
function req(body:unknown={command:"read",params:{workspace:"supplier"}}) {
  return new Request("http://localhost/api/workspace",{method:"POST",headers:{
    authorization:"Bearer synthetic","x-reclaim-workspace":"supplier","x-reclaim-revision":"3",
    "x-reclaim-buyer":buyer.id,"content-type":"application/json"},body:JSON.stringify(body)});
}

beforeEach(()=>{
  vi.stubEnv("RECLAIM_STORAGE","ledger");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL","https://example.invalid");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY","synthetic");
  vi.stubGlobal("fetch",db);
  session.mockResolvedValue(user);
  verify.mockResolvedValue({...user,role:"authenticated",firebase:{sign_in_provider:"password"}});
});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.resetAllMocks();});
it("requires a server session and matching password identity before calling storage",async()=>{
  session.mockResolvedValueOnce(null).mockResolvedValueOnce({...user,isAnonymous:true});
  expect((await POST(req())).status).toBe(401);
  expect((await POST(req())).status).toBe(401);
  verify.mockResolvedValueOnce({...user,uid:"another",role:"authenticated",firebase:{sign_in_provider:"password"}});
  expect((await POST(req())).status).toBe(403);
  verify.mockRejectedValueOnce(Error("expired"));
  expect((await POST(req())).status).toBe(403);
  expect(db).not.toHaveBeenCalled();
});
it("fails closed on partial configuration, database failure and denied membership",async()=>{
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY","");
  expect(privateModeRequired()).toBe(true);
  expect((await POST(req())).status).toBe(503);
  expect(db).not.toHaveBeenCalled();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY","synthetic");
  db.mockRejectedValueOnce(Error("unavailable")).mockResolvedValueOnce(new Response(null,{status:403}));
  expect((await POST(req())).status).toBe(503);
  expect((await POST(req())).status).toBe(403);
});
it("recomputes private drafts and rejects stale or foreign data before drafting or extracting",async()=>{
  db.mockResolvedValueOnce(Response.json(current)).mockResolvedValueOnce(Response.json(current))
    .mockResolvedValueOnce(Response.json({...current,revision:4}))
    .mockResolvedValueOnce(Response.json({...current,workspace:"other"}));
  expect((await draft(req(input))).status).toBe(200);
  expect((await draft(req({...input,principalFormatted:"₹999"}))).status).toBe(409);
  expect((await draft(req(input))).status).toBe(403);
  expect((await extract(req())).status).toBe(403);
  expect(db.mock.calls.every(call=>call[1].cache==="no-store")).toBe(true);
});

it("rejects legacy anonymous identities on both model endpoints before accessing the ledger",async()=>{
  session.mockResolvedValue({...user,isAnonymous:true});
  expect((await draft(req(input))).status).toBe(403);
  expect((await extract(req())).status).toBe(403);
  expect(db).not.toHaveBeenCalled();
});

it("rejects foreign reads, writes and grants before calling Supabase",async()=>{
  for(const command of ["read","save","member"]){
    expect((await POST(req({command,params:{workspace:"other",role:"staff"}}))).ok).toBe(false);
  }
  expect((await POST(req({command:"member",params:{workspace:"supplier",subject:"other",role:"ca"}}))).ok).toBe(false);
  expect(db).not.toHaveBeenCalled();
});
it("uses only the token owner's row and acknowledges a lost save once",async()=>{
  vi.stubEnv("RECLAIM_STORAGE","");
  db.mockResolvedValueOnce(Response.json([]));
  expect(await (await POST(req())).json()).toMatchObject({workspace:"supplier",role:"owner",revision:0});
  expect(new URL(db.mock.calls[0]![0]).searchParams.get("owner_id")).toBe("eq.supplier");
  const write=()=>POST(req({command:"save",params:{workspace:"supplier",expected:0,operation:"op",snapshot:state}}));
  db.mockResolvedValueOnce(new Response(null,{status:409})).mockResolvedValueOnce(Response.json([{owner_id:"supplier",revision:1,snapshot:{...state,_operation:"op"}}]));
  expect(await (await write()).json()).toMatchObject({revision:1,operation:"op"});
  db.mockResolvedValueOnce(Response.json([{owner_id:"other",revision:1,snapshot:state}]));
  expect((await POST(req())).ok).toBe(false);
});

it("writes only the signed-in owner's revision and rejects stale changes",async()=>{
  vi.stubEnv("RECLAIM_STORAGE","personal");
  const write=(expected:number)=>POST(req({command:"save",params:{
    workspace:"supplier",expected,operation:"op"+expected,snapshot:state}}));
  const row=(revision:number)=>({owner_id:"supplier",revision,snapshot:{...state,_operation:"op"+(revision-1)}});
  for(const expected of [0,1]){
    db.mockResolvedValueOnce(Response.json([row(expected+1)]));
    expect(await (await write(expected)).json()).toMatchObject({revision:expected+1,operation:"op"+expected});
    const [url,options]=db.mock.calls[expected]!;
    expect(options.headers.Authorization).toBe("Bearer synthetic");
    expect(options.method).toBe(expected===0?"POST":"PATCH");
    if(expected===0) expect(JSON.parse(options.body).owner_id).toBe("supplier");
    else {
      expect(url.searchParams.get("owner_id")).toBe("eq.supplier");
      expect(url.searchParams.get("revision")).toBe("eq.1");
    }
  }
  db.mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json([row(3)]));
  expect(await (await write(1)).json()).toMatchObject({revision:3,conflict:true});
});
