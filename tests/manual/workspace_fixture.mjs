// Run from the root of a dependency-installed, credential-free test checkout.
// Print a disposable Next project path. Never install an auth fixture in application source.
import {readFileSync,cpSync,existsSync,mkdirSync,mkdtempSync,writeFileSync} from "node:fs";
import {join} from "node:path";

if ([".env",".env.local",".env.development",".env.development.local"].some(f=>existsSync(f))) {
  throw Error("Use an isolated test checkout");
}
mkdirSync(".cache",{recursive:true});
const dir=mkdtempSync(".cache/ledger-ui-");
for(const path of ["src","supabase","package.json","postcss.config.mjs","tsconfig.json"]) {
  cpSync(path,join(dir,path),{recursive:true});
}
const fixture=(file,code)=>writeFileSync(join(dir,file),code);
fixture("next.config.ts",'export default {env:{RECLAIM_WEB:"1"},serverExternalPackages:["@electric-sql/pglite","firebase-admin","tesseract.js"]};');
fixture("src/components/AuthProvider.tsx",`"use client";
export const DEMO_STORAGE="unused";
import React from "react";
const Context=React.createContext(null);
export function useAuth(){return React.useContext(Context);}
export function AuthProvider({children}){
  const [uid,setUid]=React.useState("synthetic");
  React.useEffect(()=>{window.testAccount=setUid;},[]);
  const getIdToken=React.useCallback(async()=>uid,[uid]);
  return <Context.Provider value={{user:uid?{uid,workspaceAccess:true}:null,getIdToken,configured:true,
    adminConfigured:true,sessionSynced:!!uid,loading:false,signOut:async()=>setUid(null)}}>{children}</Context.Provider>
}
`);
// The same SQL and app client run in both tabs. Replace only the network/identity boundary.
fixture("src/app/api/workspace/route.ts",`
import {PGlite} from "@electric-sql/pglite";
import {readFileSync,readdirSync} from "node:fs";
async function setup(){
  const db=new PGlite();
  await db.exec("create role anon; create role authenticated; create schema auth; create function auth.jwt() returns jsonb language sql as $$ select current_setting('request.jwt.claims',true)::jsonb $$;");
  for (const file of readdirSync("supabase/migrations").filter(f=>f.endsWith(".sql")).sort())
    await db.exec(readFileSync("supabase/migrations/"+file,"utf8"));
  await db.exec("set role authenticated");
  for (const sub of ["second","staff-space","synthetic"]) {
    await db.query("select set_config('request.jwt.claims',$1,false)",
      [JSON.stringify({sub,exp:4102444800,firebase:{sign_in_provider:"password"}})]);
    await db.query("select reclaim_ledger('read',$1)",[{workspace:sub}]);

  }
  return db;
}
const ready=globalThis.syntheticLedger ??= setup();
export async function POST(req:Request){
  const {command,params}=await req.json();
  const db=await ready;
  const sub=req.headers.get("authorization")?.replace("Bearer ","") ?? "synthetic";
  try {
    return await db.transaction(async tx=>{
      await tx.query("select set_config('request.jwt.claims',$1,true)",
        [JSON.stringify({sub,exp:4102444800,firebase:{sign_in_provider:"password"}})]);
      const result=await tx.query("select reclaim_ledger($1,$2) as row",[command,params]);
      return Response.json(result.rows[0].row);
    });
  } catch {return Response.json({}, {status:403});}
}
`);
if (!process.argv.includes("--editor")) {
  fixture("src/lib/firebase/admin.ts", `
    export async function requireServerAuth() {return {ok:true,user:{uid:"synthetic"}};}
  `);
  fixture("src/lib/workspace-server.ts", `
    import {POST} from "@/app/api/workspace/route";
    export async function authorizedSnapshot(req:Request) {
      const workspace=decodeURIComponent(req.headers.get("x-reclaim-workspace")??"");
      const row=await (await POST(new Request("http://localhost/api/workspace",{
        method:"POST",body:JSON.stringify({command:"read",params:{workspace}})
      }))).json();
      return row.role==="owner" && String(row.revision)===req.headers.get("x-reclaim-revision")
        ? row.snapshot : null;
    }
  `);
}
// Exercise the full editor with synthetic files and simulated quota failures.
// Only this disposable test project connects the editor to session storage.
if (process.argv.includes("--editor")) {
  cpSync("public",join(dir,"public"),{recursive:true});
  const file="src/components/ReclaimProvider.tsx";
  fixture(file,readFileSync(file,"utf8")
    .replace('import { DEMO_STORAGE, useAuth }','import { useAuth }')
    .replace("getIdToken, judgeMode}", "getIdToken}")
    .replace(/const owner = .*;/, "const owner = null;")
    .replace("judgeMode ? DEMO_STORAGE : null", '"editor-fixture"'));
}
console.log(dir);
