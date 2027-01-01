import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyState } from "@/lib/store";
import { POST } from "@/app/api/workspace/route";

const { session, verify } = vi.hoisted(() => ({ session: vi.fn(), verify: vi.fn() }));
vi.mock("@/lib/firebase/admin", () => ({
  verifyServerSession: session,
  getFirebaseAdminAuth: () => ({ verifyIdToken: verify }),
}));

function makeSnapshot(tag: string, principalPaise = 100000, paidPaise = 25000) {
  return {
    ...createEmptyState(),
    buyers: [{ id: `b-${tag}`, name: `Buyer ${tag}`, email: "", phone: "", provenance: "confirmed", createdAt: "2026-12-01" }],
    invoices: [
      {
        id: `i-${tag}`,
        buyerId: `b-${tag}`,
        invoiceNumber: `INV/${tag}/01`,
        invoiceDate: "2026-12-01",
        deliveryDate: "2026-12-01",
        acceptanceDate: "2026-12-02",
        principalPaise,
        hasWrittenAgreement: true,
        agreedCreditDays: 30,
        status: "confirmed",
        provenance: "confirmed",
        unreadableFields: [],
        fieldQuotes: {},
        createdAt: "2026-12-01",
      },
    ],
    payments: paidPaise
      ? [
          {
            id: `p-${tag}`,
            invoiceId: `i-${tag}`,
            buyerId: `b-${tag}`,
            amountPaise: paidPaise,
            paidDate: "2026-12-10",
            provenance: "manual",
            createdAt: "2026-12-10",
          },
        ]
      : [],
    facts: [
      {
        id: `f-${tag}`,
        buyerId: `b-${tag}`,
        invoiceId: `i-${tag}`,
        kind: "promise",
        value: "Will pay remaining balance",
        source: "local review",
        review: "confirmed",
        businessDate: "2026-12-15",
      },
    ],
  };
}

async function setupDb() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    grant usage on schema auth to authenticated;
    create function auth.jwt() returns jsonb language sql as $$
      select current_setting('request.jwt.claims', true)::jsonb $$;`);
  await db.exec(readFileSync("supabase/migrations/202612290001_private_workspaces.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/202701010001_personal_history_events.sql", "utf8"));
  await db.exec("set role authenticated");
  const login = (sub: string, provider = "password") =>
    db.query("select set_config('request.jwt.claims',$1,false)", [
      JSON.stringify({ sub, firebase: { sign_in_provider: provider } }),
    ]);
  return { db, login };
}

describe("B4.1 additive migration PGlite verification", () => {
  it("keeps reclaim_workspaces intact, enforces RLS, append-only grants, and atomic rollback", async () => {
    const { db, login } = await setupDb();
    try {
      await login("owner-a");
      const snapA = makeSnapshot("a", 11800000, 2000000);
      const evtOk = {
        id: "op-1:0",
        seq: 0,
        buyerId: "b-a",
        invoiceId: "i-a",
        kind: "buyer.created",
        entityId: "b-a",
        businessDate: "2026-12-01",
        recordedAt: "2026-12-01T10:00:00Z",
        reviewState: "confirmed",
        supersedesEventId: null,
        source: "confirmed",
        payload: { id: "b-a" },
      };

      // Atomic commit rev 1
      const save1 = (
        await db.query("select public.reclaim_save_with_history($1,$2,$3,$4,$5) as res", [
          "owner-a",
          0,
          "op-1",
          { ...snapA, historyEvents: [{ bogus: true }] },
          [evtOk],
        ])
      ).rows[0] as { res: { revision: number; eventCount: number } };
      expect(save1.res).toMatchObject({ revision: 1, eventCount: 1 });

      // Hot projection strips historyEvents!
      const wsRow = (await db.query("select revision, snapshot from public.reclaim_workspaces")).rows[0] as {
        revision: number;
        snapshot: Record<string, unknown>;
      };
      expect(wsRow.revision).toBe(1);
      expect("historyEvents" in wsRow.snapshot).toBe(false);

      // Idempotent retry after simulated lost ACK returns committed revision with 0 duplicates
      const retry = (
        await db.query("select public.reclaim_save_with_history($1,$2,$3,$4,$5) as res", [
          "owner-a",
          0,
          "op-1",
          snapA,
          [evtOk],
        ])
      ).rows[0] as { res: { revision: number; idempotent: boolean; eventCount: number } };
      expect(retry.res).toMatchObject({ revision: 1, idempotent: true, eventCount: 0 });
      expect((await db.query("select count(*)::int as c from public.reclaim_history_events")).rows[0]).toEqual({ c: 1 });

      // Atomic rollback: failing second event MUST roll back workspace revision update (stays 1!)
      const evtBad = { ...evtOk, id: "op-2:0", seq: 0, kind: "not.a.real.kind" };
      await expect(
        db.query("select public.reclaim_save_with_history($1,$2,$3,$4,$5)", [
          "owner-a",
          1,
          "op-2",
          snapA,
          [evtOk, evtBad],
        ]),
      ).rejects.toThrow();
      const afterFail = (await db.query("select revision from public.reclaim_workspaces")).rows[0];
      expect(afterFail).toEqual({ revision: 1 });
      expect((await db.query("select count(*)::int as c from public.reclaim_history_events")).rows[0]).toEqual({ c: 1 });

      // Duplicate (owner_id, operation_id, seq) rejected
      await expect(
        db.query("select public.reclaim_save_with_history($1,$2,$3,$4,$5)", [
          "owner-a",
          1,
          "op-1",
          snapA,
          [{ ...evtOk, id: "op-1:dup" }],
        ]),
      ).rejects.toThrow();

      // Cross-buyer supersession rejected
      const crossBuyer = {
        ...evtOk,
        id: "op-3:0",
        seq: 0,
        buyerId: "other-buyer",
        supersedesEventId: "op-1:0",
      };
      await expect(
        db.query("select public.reclaim_save_with_history($1,$2,$3,$4,$5)", [
          "owner-a",
          1,
          "op-3",
          snapA,
          [crossBuyer],
        ]),
      ).rejects.toThrow(/Cross-buyer/);

      // Append-only: UPDATE and DELETE denied for authenticated
      await expect(
        db.query("update public.reclaim_history_events set source='tampered' where id='op-1:0'"),
      ).rejects.toThrow(/permission denied/);
      await expect(
        db.query("delete from public.reclaim_history_events where id='op-1:0'"),
      ).rejects.toThrow(/permission denied/);

      // Cross-owner isolation
      await login("owner-b");
      expect((await db.query("select id from public.reclaim_history_events")).rows).toEqual([]);
      await expect(
        db.query("select public.reclaim_save_with_history($1,$2,$3,$4,$5)", [
          "owner-a",
          1,
          "op-evil",
          snapA,
          [],
        ]),
      ).rejects.toThrow(/Access denied/);
      await expect(
        db.query(
          "insert into public.reclaim_history_events (id,owner_id,operation_id,seq,workspace_revision,buyer_id,invoice_id,kind,entity_id,business_date,review_state,source,payload) values ('x','owner-a','opx',0,1,'b-a',null,'buyer.created','b-a','2026-12-01','confirmed','test','{}')",
        ),
      ).rejects.toThrow(/row-level security/);
    } finally {
      await db.close();
    }
  }, 60000);

  it("rehearses idempotent baseline backfill across 3 existing workspaces and preserves rollback", async () => {
    const { db, login } = await setupDb();
    try {
      const owners = [
        { uid: "ws-1", snap: makeSnapshot("1", 11800000, 2000000) },
        { uid: "ws-2", snap: makeSnapshot("2", 6136000, 0) },
        { uid: "ws-3", snap: makeSnapshot("3", 2124000, 1000000) },
      ];
      // Pre-migration existing rows
      for (const { uid, snap } of owners) {
        await login(uid);
        await db.query("insert into public.reclaim_workspaces (owner_id, revision, snapshot) values ($1, 1, $2)", [
          uid,
          snap,
        ]);
      }

      // Backup snapshot before backfill
      const backups = new Map<string, unknown>();
      for (const { uid } of owners) {
        await login(uid);
        const row = (await db.query("select snapshot from public.reclaim_workspaces where owner_id=$1", [uid]))
          .rows[0] as { snapshot: unknown };
        backups.set(uid, row.snapshot);

        // First backfill inserts baseline + buyer + invoice + payment(if any) + fact
        const first = (
          await db.query("select public.reclaim_backfill_baseline_history($1) as res", [uid])
        ).rows[0] as { res: { alreadyBackfilled: boolean; insertedCount: number } };
        expect(first.res.alreadyBackfilled).toBe(false);
        expect(first.res.insertedCount).toBeGreaterThanOrEqual(4);

        // Repeat backfill is a clean no-op
        const second = (
          await db.query("select public.reclaim_backfill_baseline_history($1) as res", [uid])
        ).rows[0] as { res: { alreadyBackfilled: boolean; insertedCount: number } };
        expect(second.res).toMatchObject({ alreadyBackfilled: true, insertedCount: 0 });

        // Reconcile baseline event payload against pre-migration snapshot
        const baseline = (
          await db.query(
            "select owner_id, payload from public.reclaim_history_events where kind='workspace.baseline_imported'",
          )
        ).rows[0] as { owner_id: string; payload: Record<string, number> };
        const expectedInv = (backups.get(uid) as ReturnType<typeof makeSnapshot>).invoices.reduce(
          (s, i) => s + i.principalPaise,
          0,
        );
        const expectedPay = (backups.get(uid) as ReturnType<typeof makeSnapshot>).payments.reduce(
          (s, p) => s + p.amountPaise,
          0,
        );
        expect(baseline.owner_id).toBe(uid);
        expect(baseline.payload.invoicePrincipalPaise).toBe(expectedInv);
        expect(baseline.payload.receiptsPaise).toBe(expectedPay);
      }

      // Rollback drill: original snapshots in reclaim_workspaces are completely untouched
      for (const { uid } of owners) {
        await login(uid);
        const current = (await db.query("select snapshot from public.reclaim_workspaces where owner_id=$1", [uid]))
          .rows[0] as { snapshot: unknown };
        expect(current.snapshot).toEqual(backups.get(uid));
      }
    } finally {
      await db.close();
    }
  }, 60000);
});

describe("B4.1 workspace API readHistory & atomic save", () => {
  const dbFetch = vi.fn();
  const user = { uid: "supplier", isAnonymous: false };
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "synthetic");
    vi.stubEnv("RECLAIM_STORAGE", "personal");
    vi.stubEnv("RECLAIM_HISTORY", "1");
    vi.stubGlobal("fetch", dbFetch);
    session.mockResolvedValue(user);
    verify.mockResolvedValue({ ...user, role: "authenticated", firebase: { sign_in_provider: "password" } });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it("paginates owner-scoped readHistory and blocks foreign buyer workspaces", async () => {
    dbFetch.mockResolvedValueOnce(
      Response.json([
        {
          id: "op1:0",
          operation_id: "op1",
          seq: 0,
          workspace_revision: 1,
          buyer_id: "b1",
          invoice_id: "i1",
          kind: "invoice.created",
          entity_id: "i1",
          business_date: "2026-12-22",
          recorded_at: "2026-12-22T10:00:00.000Z",
          review_state: "confirmed",
          supersedes_event_id: null,
          source: "confirmed",
          payload: { invoiceNumber: "INV-1" },
        },
        {
          id: "op0:0",
          operation_id: "op0",
          seq: 0,
          workspace_revision: 1,
          buyer_id: "b1",
          invoice_id: null,
          kind: "buyer.created",
          entity_id: "b1",
          business_date: "2026-12-20",
          recorded_at: "2026-12-20T09:00:00.000Z",
          review_state: "confirmed",
          supersedes_event_id: null,
          source: "manual",
          payload: {},
        },
      ]),
    );
    const okRes = await POST(
      new Request("http://localhost/api/workspace", {
        method: "POST",
        headers: { authorization: "Bearer tok", "content-type": "application/json" },
        body: JSON.stringify({ command: "readHistory", params: { workspace: "supplier", buyerId: "b1", limit: 1 } }),
      }),
    );
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.events).toHaveLength(1);
    expect(body.events[0].businessDate).toBe("2026-12-22");
    expect(body.nextCursor).toEqual({ businessDate: "2026-12-22", recordedAt: "2026-12-22T10:00:00.000Z", seq:0, id:"op1:0" });

    const denied = await POST(
      new Request("http://localhost/api/workspace", {
        method: "POST",
        headers: { authorization: "Bearer tok", "content-type": "application/json" },
        body: JSON.stringify({ command: "readHistory", params: { workspace: "other-user" } }),
      }),
    );
    expect(denied.status).toBe(403);
  });

  it("strips historyEvents from hot snapshot and calls atomic reclaim_save_with_history RPC", async () => {
    const snap = {
      ...makeSnapshot("1"),
      historyEvents: [
        {
          id: "op-9:0",
          operationId: "op-9",
          seq: 0,
          buyerId: "b-1",
          invoiceId: null,
          kind: "buyer.created",
          entityId: "b-1",
          businessDate: "2026-12-01",
          recordedAt: "2026-12-01T00:00:00.000Z",
          reviewState: "confirmed",
          supersedesEventId: null,
          source: "confirmed",
          payload: {},
        },
      ],
    };
    dbFetch.mockResolvedValueOnce(Response.json({ workspace: "supplier", revision: 1, operation: "op-9", eventCount: 1 }));
    const res = await POST(
      new Request("http://localhost/api/workspace", {
        method: "POST",
        headers: { authorization: "Bearer tok", "content-type": "application/json" },
        body: JSON.stringify({
          command: "save",
          params: { workspace: "supplier", expected: 0, operation: "op-9", snapshot: snap, events: snap.historyEvents },
        }),
      }),
    );
    expect(res.status).toBe(200);
    const [url, init] = dbFetch.mock.calls[0]!;
    expect(String(url)).toContain("/rest/v1/rpc/reclaim_save_with_history");
    const rpcBody = JSON.parse(init.body);
    expect("historyEvents" in rpcBody.p_snapshot).toBe(false);
    expect(rpcBody.p_events).toHaveLength(1);
  });
});
