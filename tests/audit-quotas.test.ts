import {afterEach,expect,it,vi} from "vitest";
import {reserveAiCall} from "@/lib/rate-limit";

afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.resetModules();});
it("does not allow paid calls without a working shared store on Vercel",async()=>{
  vi.stubEnv("VERCEL","1");
  vi.stubEnv("UPSTASH_REDIS_REST_URL","");
  expect(await reserveAiCall("first")).toEqual({allowed:false,reason:"STORE_UNAVAILABLE"});
});
it("shares the daily key across cold starts and fails closed on backend errors",async()=>{
  vi.stubEnv("UPSTASH_REDIS_REST_URL","https://example.invalid");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN","test");
  const calls=vi.fn().mockResolvedValueOnce(Response.json({result:1}))
    .mockResolvedValueOnce(Response.json({result:0})).mockRejectedValueOnce(new Error());
  vi.stubGlobal("fetch",calls);
  vi.resetModules();
  const second=await import("@/lib/rate-limit");
  const results=await Promise.all([reserveAiCall("test-subject"),second.reserveAiCall("test-subject")]);
  expect(results.map(r=>r.allowed).sort()).toEqual([false,true]);
  expect(calls.mock.calls[0]![1].body).toEqual(calls.mock.calls[1]![1].body);
  expect(calls.mock.calls[0]![1].body).not.toContain("test-subject");
  expect((await reserveAiCall("other")).reason).toBe("STORE_UNAVAILABLE");
});
