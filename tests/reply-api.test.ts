import {beforeEach, expect, it, vi} from "vitest";
import {POST} from "@/app/api/replies/analyze/route";
import {localRead} from "@/lib/replies";
import {resetInMemoryLimiterForTests} from "@/lib/rate-limit";

const mocks=vi.hoisted(()=>({auth:vi.fn(),workspace:vi.fn(),model:vi.fn()}));
vi.mock("@/lib/firebase/admin",()=>({requireServerAuth:mocks.auth}));
vi.mock("@/lib/workspace-server",()=>({authorizedSnapshot:mocks.workspace}));
vi.mock("@/lib/llm",()=>({generateStructuredJson:mocks.model,logAiTelemetry:vi.fn()}));

const text="We will pay ₹50,000 on Friday.";
function post(message=text, extra={}) {
  return POST(new Request("https://localhost/api/replies/analyze",{
    method:"POST",headers:{"content-type":"application/json","x-reclaim-workspace":"a","x-reclaim-revision":"1"},
    body:JSON.stringify({buyerId:"buyer",text:message,...extra}),
  }));
}
beforeEach(()=>{
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  resetInMemoryLimiterForTests();
  mocks.auth.mockResolvedValue({ok:true,user:{uid:"a",isAnonymous:false}});
  mocks.workspace.mockResolvedValue({buyers:[{id:"buyer"}],isJudgeMode:false,sampleLoaded:false});
  mocks.model.mockResolvedValue({ok:true,data:localRead(text)});
});
it("denies anonymous, missing workspace, other buyers and samples before calling the reader",async()=>{
  mocks.auth.mockResolvedValueOnce({ok:false});
  expect((await post()).status).toBe(401);
  mocks.workspace.mockResolvedValueOnce(null);
  expect((await post()).status).toBe(403);
  expect((await post(text,{buyerId:"other"})).status).toBe(403);
  mocks.workspace.mockResolvedValueOnce({isJudgeMode:true});
  expect((await post()).status).toBe(403);
  expect(mocks.model).not.toHaveBeenCalled();
});
it("bounds messages, rejects extra keys and protects contact data",async()=>{
  expect((await post("z".repeat(9000))).ok).toBe(false);
  expect((await post("z".repeat(1501))).status).toBe(400);
  expect((await post(text,{date:"2026-12-31"})).status).toBe(400);
  expect((await post("Email me at sample@example.test")).status).toBe(422);
  expect(mocks.model).not.toHaveBeenCalled();
});
it("uses a deadline and rejects invented quotes, amount, relative date and model failure",async()=>{
  const result=await post();
  expect(await result.json()).toEqual(localRead(text));
  expect(mocks.model).toHaveBeenCalledWith(expect.objectContaining({timeoutMs:7000,maxTotalAttempts:1}));
  for (const change of [{quote:"Fabricated"},{amountPaise:100},{date:"2026-12-25"}]) {
    mocks.model.mockResolvedValueOnce({ok:true,data:{...localRead(text),...change}});
    expect((await post()).status).toBe(422);
  }
  mocks.model.mockResolvedValueOnce({ok:false,reason:"TIMEOUT"});
  expect((await post()).ok).toBe(false);
});
it("enforces usage limits",async()=>{
  vi.stubEnv("LLM_USER_DAILY_CALL_CAP","0");
  expect((await post()).status).toBe(429);
  expect(mocks.model).not.toHaveBeenCalled();
  vi.unstubAllEnvs();
});

it("masks names before calling the model and restores only the original quote",async()=>{
  const original="SampleSupplier will pay ₹500 on Friday.";
  mocks.model.mockImplementationOnce(({userText})=>({ok:true,data:localRead(JSON.parse(userText).message)}));
  const response=await post(original);
  expect(mocks.model.mock.calls[0]?.[0].userText).not.toContain("SampleSupplier");
  expect(await response.json()).toEqual(localRead(original));
});
it("blocks PAN and grouped identity numbers",async()=>{
 for(const msg of ["ABCDE1234F","1234 5678 9012"]) expect((await (await post(msg)).json()).reason).toBe("PII_BLOCKED");
 expect(mocks.model).not.toHaveBeenCalled();
});
