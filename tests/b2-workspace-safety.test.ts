import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/workspace/route";
import { authorizedSnapshot } from "@/lib/workspace-server";
import { workspaceClient } from "@/lib/workspace";
import { createEmptyState } from "@/lib/store";

const { session, verify } = vi.hoisted(() => ({ session: vi.fn(), verify: vi.fn() }));
vi.mock("@/lib/firebase/admin", () => ({
  verifyServerSession: session,
  getFirebaseAdminAuth: () => ({ verifyIdToken: verify }),
}));

const db = vi.fn();
const user = { uid: "supplier", email: "supplier@example.test", isAnonymous: false, emailVerified: true, role: "authenticated" };
const validState = createEmptyState(false);

function makeReq(body: unknown) {
  return new Request("http://localhost/api/workspace", {
    method: "POST",
    headers: {
      authorization: "Bearer synthetic",
      "x-reclaim-workspace": "supplier",
      "x-reclaim-revision": "1",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

describe("B2 Supabase storage safety and error taxonomy", () => {
  beforeEach(() => {
    vi.stubEnv("RECLAIM_STORAGE", "personal");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "synthetic-pub-key");
    vi.stubGlobal("fetch", db);
    session.mockResolvedValue(user);
    verify.mockResolvedValue({ ...user, role: "authenticated", firebase: { sign_in_provider: "password" } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it("bounds streamed workspace input even without a length header",async()=>{
    const req=makeReq({command:"read",params:{workspace:"supplier",junk:"x".repeat(5*1024*1024)}});
    expect((await POST(req)).status).toBe(413);
    expect(db).not.toHaveBeenCalled();
  });
  it("paginates equal timestamps without dropping siblings",async()=>{
    vi.stubEnv("RECLAIM_HISTORY","1");
    const row={business_date:"2026-12-01",recorded_at:"2026-12-01T00:00:00.123456+00:00",workspace_revision:2,seq:2,id:"op:2"};
    db.mockResolvedValueOnce(Response.json([row,{...row,seq:1,id:"op:1"}])).mockResolvedValueOnce(Response.json([]));
    const page=(cursor?:unknown)=>POST(makeReq({command:"readHistory",params:{workspace:"supplier",limit:1,cursor}}));
    const {nextCursor}=await (await page()).json();
    expect(nextCursor).toMatchObject({seq:2,id:"op:2"});
    await page(nextCursor);
    expect(db.mock.calls[1]![0].searchParams.get("or")).toContain("seq.lt.2");
  });
  it("returns 503 STORAGE_NOT_CONFIGURED for placeholder Supabase env values", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "replace_me");
    const res1 = await POST(makeReq({ command: "read", params: { workspace: "supplier" } }));
    expect(res1.status).toBe(503);
    expect(await res1.json()).toMatchObject({ error: "STORAGE_NOT_CONFIGURED" });

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "your_value_here");
    const res2 = await POST(makeReq({ command: "read", params: { workspace: "supplier" } }));
    expect(res2.status).toBe(503);
    expect(await res2.json()).toMatchObject({ error: "STORAGE_NOT_CONFIGURED" });
    expect(db).not.toHaveBeenCalled();
  });

  it("returns 503 INVALID_STORAGE_MODE for unsupported RECLAIM_STORAGE", async () => {
    vi.stubEnv("RECLAIM_STORAGE", "unknown_mode");
    const res = await POST(makeReq({ command: "read", params: { workspace: "supplier" } }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "INVALID_STORAGE_MODE" });
    expect(db).not.toHaveBeenCalled();
  });

  it("returns 413 SNAPSHOT_TOO_LARGE before calling Supabase when snapshot exceeds 4 MiB", async () => {
    const oversized = {
      ...validState,
      profile: { ...validState.profile, name: "A".repeat(4 * 1024 * 1024) },
    };
    const res = await POST(
      makeReq({
        command: "save",
        params: { workspace: "supplier", expected: 0, operation: "op-big", snapshot: oversized },
      }),
    );
    expect(res.status).toBe(413);
    expect(await res.json()).toMatchObject({ error: "SNAPSHOT_TOO_LARGE" });
    expect(db).not.toHaveBeenCalled();
  });

  it("returns 503 MALFORMED_SNAPSHOT when stored workspace shape is invalid", async () => {
    db.mockResolvedValueOnce(
      Response.json([{ owner_id: "supplier", revision: 1, snapshot: { version: 1, isJudgeMode: false } }]),
    );
    const res = await POST(makeReq({ command: "read", params: { workspace: "supplier" } }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "MALFORMED_SNAPSHOT" });
  });

  it("strips _operation from authorizedSnapshot before returning to downstream routes", async () => {
    db.mockResolvedValueOnce(
      Response.json([{ owner_id: "supplier", revision: 1, snapshot: { ...validState, _operation: "op-1" } }]),
    );
    const snap = await authorizedSnapshot(makeReq({}), user);
    expect(snap).not.toBeNull();
    expect("_operation" in (snap as unknown as Record<string, unknown>)).toBe(false);
  });

  it("surfaces explicit 4 MiB error message from workspaceClient on HTTP 413", async () => {
    db.mockResolvedValueOnce(
      Response.json({ workspace: "supplier", revision: 0, role: "owner", snapshot: null }),
    ).mockResolvedValueOnce(
      Response.json({ error: "SNAPSHOT_TOO_LARGE", message: "Workspace exceeds the 4 MiB limit." }, { status: 413 }),
    );
    const client = workspaceClient("supplier", async () => "test-token");
    const state = await client.load();
    await expect(client.save(state)).rejects.toThrow(/4 MiB/);
  });
});
