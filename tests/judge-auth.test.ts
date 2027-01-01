import {afterEach, beforeEach, expect, it, vi} from "vitest";
import {GET, POST} from "@/app/api/auth/session/route";

const auth = vi.hoisted(()=>({
  verifyIdToken:vi.fn(), createSessionCookie:vi.fn(async()=>"test-session"),
  claim:vi.fn(async()=>({role:"authenticated",claimUpdated:true})),
  consistent:true,
  adminConfigured:true,
}));
vi.mock("@/lib/firebase/admin",()=>({
  getFirebaseAdminAuth:()=>auth, ensureAuthenticatedRoleClaim:auth.claim,
  resolveSessionCookieName:()=>"test-session",
  isFirebaseProjectConsistent:()=>auth.consistent,
  isFirebaseAdminConfigured:()=>auth.adminConfigured,
  verifyAccountSession:async()=>null,
}));

beforeEach(()=>{
  vi.clearAllMocks();
  auth.consistent = true;
  auth.adminConfigured = true;
  auth.claim.mockResolvedValue({role:"authenticated",claimUpdated:true});
});
afterEach(()=>vi.unstubAllEnvs());
async function login(provider?:string) {
  auth.verifyIdToken.mockResolvedValue({uid:"test",firebase:{sign_in_provider:provider}});
  return POST(new Request("http://localhost/api/auth/session",{
    method:"POST",body:JSON.stringify({idToken:"synthetic-test-token"})
  }));
}
it.each(["anonymous","custom",undefined])("refuses %s before issuing claims or cookies",async provider=>{
  const response=await login(provider);
  expect(response.status).toBe(403);
  expect(response.headers.has("set-cookie")).toBe(false);
  expect(auth.claim).not.toHaveBeenCalled();
  expect(auth.createSessionCookie).not.toHaveBeenCalled();
});
it("keeps the password session and Supabase claim refresh",async()=>{
  const response=await login("password");
  expect(response.status).toBe(200);
  expect(response.headers.has("set-cookie")).toBe(true);
  expect(await response.json()).toMatchObject({claimUpdated:true,user:{workspaceAccess:true,role:"authenticated",isAnonymous:false}});
});
it("fails closed with 503 when authenticated role claim sync throws",async()=>{
  auth.claim.mockRejectedValueOnce(new Error("iam_error"));
  const response=await login("password");
  expect(response.status).toBe(503);
  expect(response.headers.has("set-cookie")).toBe(false);
  expect(auth.createSessionCookie).not.toHaveBeenCalled();
  expect(await response.json()).toMatchObject({error:"CLAIM_SYNC_FAILED"});
});
it("fails closed with 503 when role claim is not authenticated",async()=>{
  auth.claim.mockResolvedValueOnce({role:"viewer",claimUpdated:false});
  const response=await login("password");
  expect(response.status).toBe(503);
  expect(response.headers.has("set-cookie")).toBe(false);
  expect(auth.createSessionCookie).not.toHaveBeenCalled();
});
it("returns 500 CONFIG_MISMATCH when client and admin project IDs differ",async()=>{
  auth.consistent = false;
  const response=await login("password");
  expect(response.status).toBe(500);
  expect(response.headers.has("set-cookie")).toBe(false);
  expect(await response.json()).toMatchObject({error:"CONFIG_MISMATCH"});
});
it("keeps Try Demo enabled regardless of legacy JUDGE_ENTRY_ENABLED=false",async()=>{
  vi.stubEnv("JUDGE_ENTRY_ENABLED","false");
  const response = await GET();
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({judgeEntryEnabled:true});
});
