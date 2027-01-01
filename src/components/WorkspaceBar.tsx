"use client";

import React, {useState} from "react";
import type { workspaceClient } from "@/lib/workspace";
import type { ReclaimState } from "@/lib/store";

type Remote=ReturnType<typeof workspaceClient>;

export function WorkspaceBar({remote,saved,refresh,onError,state,issue}:{
  remote:Remote; saved:boolean; refresh:()=>void;
  onError:(error:unknown)=>void; state:ReclaimState; issue:string;
}) {
  const [comparison,setComparison]=useState<Awaited<ReturnType<Remote["read"]>>>();
  return <section className="no-print border-b border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3">
      <span className="font-medium">My workspace</span>
      <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs text-indigo-800">Revision {remote.revision}</span>
      <button className="underline" disabled={!saved && !issue}
        onClick={()=>{if (saved || confirm("Replace this tab’s unsaved changes with the current server version?")) refresh();}}>
        Refresh
      </button>
      {issue && <button className="underline" onClick={()=>void remote.read().then(setComparison,onError)}>Compare changes</button>}

    </div>
    {comparison && issue && <div className="mx-auto grid max-w-6xl gap-2 py-2 sm:grid-cols-2">
      {[state,comparison.state].map((version,i)=><div key={i} className="min-w-0 rounded-xl border p-3">
        <strong>{i ? "Server revision "+comparison.revision : "This tab"}</strong>
        <p>{version.buyers.length} buyers · {version.invoices.length} invoices · {version.payments.length} receipts</p>
        <pre className="max-h-64 overflow-auto rounded bg-slate-50 p-2 text-xs">{JSON.stringify(version,null,2)}</pre>
      </div>)}
    </div>}
  </section>;
}
