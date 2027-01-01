import { beforeEach, describe, expect, it, vi } from "vitest";
import { privateModeRequired } from "@/lib/auth/private-mode";
import { POST as signout } from "@/app/api/auth/signout/route";

const mocks = vi.hoisted(() => ({
  revokeRefreshTokens: vi.fn(async () => undefined),
  verifyForSignOut: vi.fn(async () => ({ uid: "user-1" }) as { uid: string } | null),
}));

vi.mock("@/lib/firebase/admin", () => ({
  resolveSessionCookieName: () => "__session",
  getFirebaseAdminAuth: () => ({ revokeRefreshTokens: mocks.revokeRefreshTokens }),
  verifySessionCookieForSignOut: mocks.verifyForSignOut,
}));

describe("private-mode and scoped sign-out", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of [
      "NEXT_PUBLIC_DEMO_MODE",
      "JUDGE_ENTRY_ENABLED",
      "NEXT_PUBLIC_FIREBASE_API_KEY",
      "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
      "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
      "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
      "NEXT_PUBLIC_FIREBASE_APP_ID",
      "FIREBASE_ADMIN_PROJECT_ID",
      "FIREBASE_ADMIN_CLIENT_EMAIL",
      "FIREBASE_ADMIN_PRIVATE_KEY",
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    ]) {
      vi.stubEnv(key, "");
    }
  });

  it("ignores placeholder env values and legacy JUDGE_ENTRY_ENABLED=false", () => {
    vi.stubEnv("JUDGE_ENTRY_ENABLED", "false");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "replace_me");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "replace_me");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "your_value_here");
    expect(privateModeRequired()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "configured-key");
    expect(privateModeRequired()).toBe(true);
  });

  it("normal sign-out clears only the current cookie without revoking other sessions", async () => {
    const res = await signout(new Request("http://localhost/api/auth/signout", { method: "POST" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(mocks.revokeRefreshTokens).not.toHaveBeenCalled();
  });

  it("explicit everywhere sign-out revokes refresh tokens and clears cookie", async () => {
    const res = await signout(
      new Request("http://localhost/api/auth/signout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ everywhere: true }),
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(mocks.revokeRefreshTokens).toHaveBeenCalledWith("user-1");
    expect(await res.json()).toMatchObject({ ok: true, revoked: true });
  });

  it("everywhere sign-out still clears the cookie when revocation fails", async () => {
    mocks.revokeRefreshTokens.mockRejectedValueOnce(new Error("boom"));
    const res = await signout(
      new Request("http://localhost/api/auth/signout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ everywhere: true }),
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(await res.json()).toMatchObject({ ok: true, revoked: false });
  });
});
it("rejects cross-origin signout before revocation",async()=>{
 const res=await signout(new Request("https://app.test/api/auth/signout",{method:"POST",headers:{origin:"https://other.test"},body:'{"everywhere":true}'}));
 expect(res.status).toBe(403);
});
