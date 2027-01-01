"use client";

import React from "react";
import { Brain } from "lucide-react";
import type { BuyerMemorySummary } from "@/engine/memory";

const TONE_CLASS: Record<string, string> = {
  danger: "border-rose-200 bg-rose-50 text-rose-800",
  warn: "border-amber-200 bg-amber-50 text-amber-900",
  positive: "border-emerald-200 bg-emerald-50 text-emerald-800",
  neutral: "border-slate-200 bg-slate-50 text-slate-700",
};

export function BuyerMemoryCard({ memory }: { memory: BuyerMemorySummary }) {
  return (
    <section
      id="buyer-memory"
      className="scroll-mt-28 space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Brain className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">Buyer memory</h2>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
            memory.hasSufficientHistory
              ? "border-indigo-200 bg-indigo-50 text-indigo-800"
              : "border-slate-200 bg-slate-50 text-slate-600"
          }`}
        >
          {memory.hasSufficientHistory ? "Confirmed history active" : "Insufficient history"}
        </span>
      </div>

      <p className="text-xs text-slate-700">{memory.recommendationReason}</p>

      <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
        <div className="rounded-lg bg-slate-50 p-2.5">
          <span className="block text-slate-500">Payment pattern</span>
          <strong className="mt-0.5 block font-medium text-slate-900">{memory.paymentHistory.label}</strong>
        </div>
        <div className="rounded-lg bg-slate-50 p-2.5">
          <span className="block text-slate-500">Promise reliability</span>
          <strong className="mt-0.5 block font-medium text-slate-900">{memory.promises.reliability}</strong>
        </div>
        <div className="rounded-lg bg-slate-50 p-2.5">
          <span className="block text-slate-500">Prior sent follow-ups</span>
          <strong className="mt-0.5 block font-medium text-slate-900">
            {memory.followUps.priorSentCount}
            {memory.followUps.lastSentDate ? ` · ${memory.followUps.lastSentDate}` : ""}
          </strong>
        </div>
        <div className="rounded-lg bg-slate-50 p-2.5">
          <span className="block text-slate-500">Confirmed disputes</span>
          <strong className="mt-0.5 block font-medium text-slate-900">{memory.disputes.count}</strong>
        </div>
      </div>

      <ul className="space-y-1.5">
        {memory.signals.map((sig) => (
          <li
            key={sig.key}
            className={`rounded-md border px-3 py-1.5 text-xs ${TONE_CLASS[sig.tone] ?? TONE_CLASS.neutral}`}
          >
            <span className="font-medium">{sig.label}</span>
            {sig.sourceRefs.length > 0 && (
              <span className="ml-2 font-mono text-[10px] opacity-80">
                [{sig.sourceRefs.slice(0, 4).map((id,index)=><React.Fragment key={id}>
                  {index>0 && ", "}<a className="underline" href="#timeline" onClick={e=>{
                    const target=document.getElementById("invoice-"+id) ?? document.getElementById("payment-"+id)
                      ?? Array.from(document.querySelectorAll<HTMLElement>("[data-entity]")).find(el=>el.dataset.entity===id);
                    if (target) { e.preventDefault(); target.scrollIntoView({block:"center"}); target.focus({preventScroll:true}); }
                  }}>{id}</a></React.Fragment>)}
                {sig.sourceRefs.length > 4 ? ` +${sig.sourceRefs.length - 4}` : ""}]
              </span>
            )}
          </li>
        ))}
      </ul>

      <p className="text-[11px] text-slate-500">
        Computed deterministically from confirmed records on or before {memory.asOf}. Messages never alter balances; rejected, unconfirmed, and superseded records are excluded.
      </p>
    </section>
  );
}
