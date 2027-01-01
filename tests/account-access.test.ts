import {afterEach,expect,it,vi} from "vitest";
import {verifyAccountSession,verifyServerSession,requireServerAuth,ensureAuthenticatedRoleClaim} from "@/lib/firebase/admin";
import {POST} from "@/app/api/workspace/route";
import type {Auth,DecodedIdToken} from "firebase-admin/auth";

const verify=vi.hoisted(()=>vi.fn());
vi.mock("server-only",()=>({}));
vi.mock("next/headers",()=>({cookies:async()=>({get:()=>({value:"synthetic"})})}));
vi.mock("firebase-admin/app",()=>({getApps:()=>[{}],getApp:()=>({})}));
vi.mock("firebase-admin/auth",()=>({getAuth:()=>({verifySessionCookie:verify})}));
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks()});

it("gives password sessions personal access and blocks revoked cookies",async()=>{
  vi.stubEnv("FIREBASE_ADMIN_PROJECT_ID","synthetic");
  vi.stubEnv("FIREBASE_ADMIN_CLIENT_EMAIL","example@example.test");
  vi.stubEnv("FIREBASE_ADMIN_PRIVATE_KEY","synthetic");
  verify.mockResolvedValue({uid:"one",firebase:{sign_in_provider:"password"}});
  expect(await verifyServerSession()).toMatchObject({uid:"one",workspaceAccess:true});
  verify.mockRejectedValue(Error("revoked"));
  expect(await verifyAccountSession()).toBeNull();
  expect(await verifyServerSession()).toBeNull();
  expect(await requireServerAuth()).toMatchObject({ok:false});
  expect((await POST(new Request("http://localhost/api/workspace",{method:"POST"}))).status).toBe(401);
  verify.mockResolvedValue({uid:"one",firebase:{sign_in_provider:"anonymous"}});
  expect(await verifyAccountSession()).toBeNull();
});

it("refreshes stale role tokens without overwriting an existing custom role",async()=>{
  const auth={getUser:vi.fn(),setCustomUserClaims:vi.fn()};
  for(const role of ["authenticated","custom"]) {
    auth.getUser.mockResolvedValue({customClaims:{role}});
    expect(await ensureAuthenticatedRoleClaim(auth as unknown as Auth,{uid:"one"} as DecodedIdToken))
      .toEqual({role,claimUpdated:role==="authenticated"});
  }
  expect(auth.setCustomUserClaims).not.toHaveBeenCalled();
});
