"use client";

import { useEffect, useRef, useState } from "react";
import type { BuyerCaseResult } from "@/engine/types";
import { currentFacts, promiseReport } from "@/engine/promises";
import { formatInrPaise, parseRupeesToPaise } from "@/engine/format";
import { kinds, localRead, reviewSchema, samples, supported, type Suggestion } from "@/lib/replies";
import { uid, type WorkspaceFact } from "@/lib/store";
import { useAuth } from "./AuthProvider";
import { useReclaim } from "./ReclaimProvider";

export function ReplyReview({account}: {account: BuyerCaseResult}) {
  const {cloud,ensureCurrent,state,saved,readOnly,recordFact} = useReclaim();
  const {user} = useAuth();
  const demo = state.isJudgeMode;
  const {buyer,asOf} = account;
  const [text,setText] = useState(demo ? samples[0]! : "");
  const [source,setSource] = useState<Suggestion>();
  const [kind,setKind] = useState<Suggestion["kind"]>("unknown");
  const [amount,setAmount] = useState("");
  const [date,setDate] = useState("");
  const [invoice,setInvoice] = useState("");
  const [replace,setReplace] = useState("");
  const [manual,setManual] = useState(false);
  const [method,setMethod] = useState<"sample"|"model"|"local"|"manual">("local");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(),[]);
  const report = promiseReport(account,state.facts);
  const facts = currentFacts(state.facts,asOf).filter(f => f.buyerId === buyer.id && f.reply);
  const conflicts = facts.filter(f => f.review === "confirmed" && (f.kind === "promise" || f.kind === "dispute") &&
    (!f.invoiceId || !invoice || invoice === f.invoiceId) &&
    !report.rows.some(r => r.fact.id === f.id && r.status === "Fulfilled"));
  const locked = readOnly || !saved || busy;
  function reset(value:string) {
    active.current?.abort();
    setBusy(false); setSource(undefined); setNotice(""); setText(value); setReplace(""); setManual(false);
  }
  async function analyze(online=false) {
    const controller = new AbortController();
    active.current = controller;
    setBusy(true); setReplace(""); setSource(undefined); setNotice("");
    const original = text.trim();
    let result = localRead(original);
    let fallback = false;
    try {
      if (demo && original === samples[5]) throw Error();
      if (online && user && !demo) {
        if (!cloud || cloud.role==="ca") throw Error();
        if (!await ensureCurrent()) { if (!controller.signal.aborted) { setBusy(false); setNotice("Refresh your workspace before reading this reply."); } return; }
        const response = await fetch("/api/replies/analyze",{
            method:"POST",headers:{...await cloud.headers(),"Content-Type":"application/json"},body:JSON.stringify({buyerId:buyer.id,text:original}),
            signal:AbortSignal.any([controller.signal,AbortSignal.timeout(22000)]),
          });
          if (controller.signal.aborted) return;
          if ([401,403,409].includes(response.status)) {
            setBusy(false);
            setNotice("Refresh your workspace or sign in again before reading this reply.");
            return;
          }
          if (!response.ok) throw Error();
          const candidate = await response.json();
          if (!supported(original,candidate)) throw Error();
          if (!await ensureCurrent()) { if (!controller.signal.aborted) { setBusy(false); setNotice("Workspace changed. Refresh before continuing."); } return; }
          result = candidate;
      }
    } catch { fallback = true; }
    if (controller.signal.aborted) return;
    setMethod(demo ? "sample" : fallback ? "manual" : online ? "model" : "local");
    setBusy(false); setManual(fallback || result.kind === "unknown");
    setSource(result); setKind(result.kind);
    setAmount(result.amountPaise ? (result.amountPaise/100).toFixed(2) : "");
    setDate(result.date ?? "");
    if (fallback) setNotice("Reader unavailable. Your input is intact. Review manually.");
  }

  function decide(reject:boolean) {
    if (!source || locked) return;
    const paise = amount ? parseRupeesToPaise(amount) : null;
    if (!reject && amount && !paise) return setNotice("Check the amount in rupees.");
    if (!reject && kind === "promise" && (!date || date < asOf))
      return setNotice("Confirm the exact promise date on or after the reply date.");
    if (!reject && kind === "dispute" && !invoice) return setNotice("Choose the disputed invoice.");
    if (!reject && conflicts.length && !replace) return setNotice("Review the earlier commitment before continuing.");
    if (!reject && replace && replace !== "keep" && !conflicts.some(f => f.id === replace)) {
      return setNotice("Earlier evidence changed. Read the reply again.");
    }
    if (!reject && replace === "keep" && conflicts.some(f => f.invoiceId === (invoice || undefined) &&
      f.reply?.decision.kind === kind && f.reply.decision.date === (date || null) && f.reply.decision.amountPaise === paise)) {
      return setNotice("Already recorded. Replace the prior entry to correct it.");
    }
    const decision = reject ? source : {kind,quote:source.quote,amountPaise:paise,date:date || null};
    const review = reviewSchema.safeParse({original:text.trim(), suggested:source, decision, method,
      recordedAt:new Date().toISOString(),supersedes: !reject && replace && replace !== "keep" ? replace : undefined});
    if (!review.success) return setNotice("Check the date and source wording.");
    recordFact({id:uid("reply"),buyerId:buyer.id,invoiceId:invoice || undefined,
      kind:decision.kind === "promise" || decision.kind === "dispute" ? decision.kind : "evidence",
      source:method + " review",value:decision.quote,review:reject ? "rejected" : "confirmed",
      businessDate:asOf,reply:review.data});
    reset(demo ? samples[0]! : ""); setInvoice("");
    setNotice(reject ? "Rejected · excluded from follow-up." : "Reviewed · no receipt created.");
  }

  function reconcile(f:WorkspaceFact,receiptIds:string[]) {
    if (!f.reply || locked) return;
    recordFact({...f,id:uid("match"),reply:{...f.reply, supersedes:f.id,receiptIds,effectiveOn:asOf,recordedAt:new Date().toISOString()}});
  }
  return <section id="replies" className="reply-panel no-print scroll-mt-28 rounded-xl border border-slate-200 bg-white p-5 text-sm">
    <div className="flex flex-wrap justify-between gap-3">
      <h2 className="text-lg font-semibold">Buyer replies</h2>
      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs">Promise reliability · {report.reliability}</span>
    </div>
    <div className="mt-4 grid gap-5 xl:grid-cols-2">
      <div className="space-y-3">
        <p className="text-xs text-slate-600">Reply date · {asOf} (reporting date). Adjust in Settings before recording. Only a receipt changes the balance.</p>
        {demo ? <label>Fixed synthetic reply
          <select value={text} onChange={e=>reset(e.target.value)}>
            {samples.map((s,i)=><option key={s} value={s}>{["Vague date","Changed promise","Dispute","Payment claimed","Delay","Reader unavailable"][i]}</option>)}
          </select>
        </label> : <label>Paste one buyer reply
          <textarea rows={3} maxLength={1500} value={text} onChange={e=>reset(e.target.value)} placeholder="Paste a reply without contact or account details"/>
        </label>}
        {demo && <blockquote className="rounded-lg bg-slate-50 p-3">{text}</blockquote>}
        <label>Related invoice
          <select value={invoice} onChange={e=>{setInvoice(e.target.value);setReplace("");}}>
            <option value="">Buyer only</option>
            {account.invoices.filter(i=>i.invoice.status==="confirmed").map(({invoice:i})=>
              <option value={i.id} key={i.id}>{i.invoiceNumber}</option>)}
          </select>
        </label>
        <button className="entry-primary" disabled={locked || !text.trim()} onClick={()=>void analyze()}>
          {busy ? "Reading…" : demo ? "Read sample" : "Read locally"}
        </button>
        {cloud && !readOnly && user && !demo && <details>
          <summary>Optional online review</summary>
          <p>Remove personal details first. This sends your reply to the model only after a matching private workspace is verified.</p>
          <button disabled={locked || !text.trim()} onClick={()=>void analyze(true)}>Analyze online</button>
        </details>}
        {notice && <p role="status" className="rounded-lg bg-slate-50 p-3">{notice}</p>}
      </div>
      <div className="space-y-3 rounded-xl bg-slate-50 p-4">
        {!source ? <p>Read a reply to check its exact wording and review any dates or amounts.</p> : <>
          <p className="text-xs font-medium uppercase tracking-wide">{method === "sample" ? "Synthetic example" : method} · Suggested {source.kind}</p>
          <blockquote className="whitespace-pre-wrap border-l-2 border-indigo-400 pl-3">{source.quote}</blockquote>
          {kind === "payment claim" && <p>Check the bank record. Record a separate receipt in Payments.</p>}
          {kind === "promise" && !source.date && <p>Exact date required. Ask the buyer to clarify the date.</p>}
          {manual && <p className="text-xs text-slate-600">Check edited values independently. Your original reply is retained alongside the decision.</p>}
          <label>Classification<select disabled={!manual} value={kind} onChange={e=>setKind(e.target.value as Suggestion["kind"])}>
            {kinds.map(k=><option key={k}>{k}</option>)}
          </select></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Amount (₹)<input placeholder="Unknown" disabled={!manual} value={amount} onChange={e=>setAmount(e.target.value)}/></label>
            <label>Exact date<input type="date" disabled={!manual && !!source.date} value={date} onChange={e=>setDate(e.target.value)}/></label>
          </div>
          {conflicts.length>0 && <div className="space-y-2 rounded-lg border border-amber-300 p-3">
            {conflicts.map(f => <p key={f.id} className="text-xs">Earlier {f.kind} · {f.reply!.decision.date ?? f.businessDate} · {f.value}</p>)}
            <label>Earlier evidence · check for conflicts
            <select value={replace} onChange={e=>setReplace(e.target.value)}>
              <option value="">Choose how to handle it</option>
              <option value="keep">Keep as a separate event</option>
              {conflicts.map(f=><option key={f.id} value={f.id}>Replace · {f.reply?.decision.date} · {f.value}</option>)}
            </select>
          </label></div>}
          <div className="flex flex-wrap gap-2">
            <button disabled={locked} onClick={()=>setManual(true)}>Edit</button>
            <button disabled={locked} onClick={()=>decide(true)}>Reject</button>
            <button className="entry-primary" disabled={locked} onClick={()=>decide(false)}>Confirm reply</button>
          </div>
        </>}
      </div>
    </div>
    {!!report.rows.length && <p className="mt-4 text-xs text-slate-600">Kept means fully received by the promised date. Late or unpaid expired commitments count as missed. Matches under review stay outside the rate. Three resolved promises are required.</p>}
    {report.action && <p className="entry-accent mt-4 font-medium">{report.action}</p>}
    {report.rows.map(({fact,status,candidates,kept})=>
      <div className="mt-3 space-y-2 border-t border-slate-200 pt-3" key={fact.id}>
        <p><strong>{status}</strong> · {fact.reply!.decision.date} · {fact.reply!.decision.amountPaise ? formatInrPaise(fact.reply!.decision.amountPaise!) : "Amount unknown"}
          {status==="Fulfilled" && (kept ? " · On time" : " · Late")}</p>
        <p>{fact.value}</p>
        {status==="Review match" && <p className="text-xs text-slate-600">Check the amount and invoice before linking. An unmatched or partial receipt does not fulfil this promise.</p>}
        {(!!candidates.length || !!fact.reply?.receiptIds?.length) && <details>
          <summary>Review receipt links</summary>
          <p className="text-xs text-slate-600">Select only receipts verified against this promise. Save an empty selection to exclude current candidates. Partial and excess amounts remain under review.</p>
          <form onSubmit={e=>{e.preventDefault();reconcile(fact,new FormData(e.currentTarget).getAll("receipt").map(String));}}>
            {candidates.map(p=><label key={p.id} className="block"><input type="checkbox" name="receipt" value={p.id}
              defaultChecked={fact.reply?.receiptIds?.includes(p.id)}/> {p.paidDate} · {formatInrPaise(p.amountPaise)} · {p.reference || p.id}</label>)}
            <button disabled={locked}>Save receipt links</button>
          </form>
        </details>}
      </div>)}
    {state.facts?.some(f=>f.buyerId===buyer.id && f.reply) && <details className="mt-4">
      <summary>Reply review history</summary>
      {state.facts.filter(f=>f.buyerId===buyer.id && f.reply).map(f=><p key={f.id} className="mt-2">
        {f.businessDate} · {facts.includes(f) ? f.review : (f.reply?.effectiveOn ?? f.businessDate) > asOf ? "Later event" : "Superseded"} · {f.reply!.decision.kind} · {f.reply!.original}
      </p>)}
    </details>}
  </section>;
}
