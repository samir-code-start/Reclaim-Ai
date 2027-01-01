import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createEmptyState } from "@/lib/store";

it("isolates personal snapshots even when business identifiers match", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      grant usage on schema auth to authenticated;
      create function auth.jwt() returns jsonb language sql as $$
        select current_setting('request.jwt.claims', true)::jsonb $$;`);
    await db.exec(readFileSync("supabase/migrations/202612290001_private_workspaces.sql","utf8"));
    await db.exec("set role authenticated");
    const login = (sub:string, provider="password") => db.query(
      "select set_config('request.jwt.claims',$1,false)",
      [JSON.stringify({sub,firebase:{sign_in_provider:provider}})]);
    const read = async () => (await db.query("select owner_id, snapshot from reclaim_workspaces")).rows;
    const snapshot = (name:string) => ({...createEmptyState(), buyers:[{id:"b",name}],
      invoices:[{id:"i",buyerId:"b",invoiceNumber:name}], payments:[{id:"p",invoiceId:"i",amountPaise:name.length}]});
    const insert = (name:string) => db.query("insert into reclaim_workspaces values ($1,1,$2)",[name,snapshot(name)]);
    await login("first");
    await expect(insert("second")).rejects.toThrow(/row-level security/);
    await insert("first");
    await login("second");
    expect(await read()).toEqual([]);
    await insert("second");
    expect((await db.query("update reclaim_workspaces set revision=2 where owner_id='first' returning revision")).rows).toEqual([]);
    expect(await read()).toEqual([{owner_id:"second",snapshot:snapshot("second")}]);
    await login("first");
    expect(await read()).toEqual([{owner_id:"first",snapshot:snapshot("first")}]);
    expect((await db.query("update reclaim_workspaces set revision=2 where revision=1 returning owner_id")).rows).toEqual([{owner_id:"first"}]);
    await login("first","anonymous");
    expect(await read()).toEqual([]);
    await db.exec("set role anon");
    await expect(read()).rejects.toThrow(/permission denied/);
  } finally { await db.close(); }
},60000);
