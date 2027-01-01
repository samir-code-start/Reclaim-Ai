import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight, Building2, ChevronDown, ChevronRight, Clock3, FileText, ListChecks, ReceiptText } from "lucide-react";
import type { BuyerCaseResult } from "@/engine/types";
import { isOverdueForFollowUp, principalBreakdown } from "@/engine/eligibility";
import { formatDateDisplay, formatInrPaise as money } from "@/engine/format";
import { WorkspaceDialog } from "./WorkspaceDialog";

export function needsAttention(c: BuyerCaseResult) {
  return c.principal.overdue > 0 || c.principal.blocked > 0 || c.unconfirmedInvoiceCount > 0;
}

export function RecoverySummary({ cases }: { cases: BuyerCaseResult[] }) {
  const amounts = principalBreakdown(cases.flatMap(c => c.invoices));
  const attention = cases.filter(needsAttention).length;
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
    <article className="summary-card">
      <h2><Clock3 size={16}/>Overdue principal</h2>
      <strong>{money(amounts.overdue)}</strong>
      <p>{amounts.overdueCount} overdue invoices · {amounts.open ? (100 * amounts.overdue / amounts.open).toFixed(1) : 0}% of open</p>
    </article>
    <article className="summary-card">
      <h2><ListChecks size={17}/>Needs attention</h2>
      <strong>{attention} {attention === 1 ? "buyer" : "buyers"}</strong>
      <p>Overdue, blocked or awaiting confirmation</p>
    </article>
  </div>;
}

export function BuyerPreview({ buyerCase: c, close }: {buyerCase: BuyerCaseResult; close: () => void}) {
  const [payments, setPayments] = useState(false);
  const records = useRef<HTMLElement>(null);
  function showRecords(showPayments: boolean) {
    setPayments(showPayments);
    requestAnimationFrame(() => records.current?.scrollIntoView({block: "start"}));
  }
  const href = "/buyer/" + encodeURIComponent(c.buyer.id);
  const receipts = c.invoices.flatMap(i => i.payments)
    .filter(p => p.paidDate <= c.asOf).sort((a,b) => b.paidDate.localeCompare(a.paidDate)).slice(0,3);
  const balances = [
    ["Total open", c.principal.open], ["Within terms", c.principal.withinTerms],
    ["Blocked", c.principal.blocked],
    ["Held separately", c.principal.held], ["Estimated interest", c.totalInterestPaise],
  ] as const;
  const caseLink = <Link className="entry-primary flex items-center justify-center gap-2 p-3 text-sm font-semibold text-white"
    onClick={close} href={href}>Open full case <ArrowRight size={16}/></Link>;
  const control = "flex-1 cursor-pointer rounded-lg px-1 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 aria-pressed:bg-[var(--surface)] aria-pressed:text-[var(--accent)] aria-pressed:shadow-sm";
  return <WorkspaceDialog title="Buyer quick view" close={close} drawer footer={caseLink}>
    <div className="space-y-5 text-sm tabular-nums">
      <div className="flex items-center gap-3">
        <span className="entry-accent rounded-xl bg-[var(--accent)]/10 p-3"><Building2 size={21}/></span>
        <div>
          <h3 className="text-lg leading-tight font-semibold">{c.buyer.name}</h3>
          <p className="mt-1 text-xs text-slate-500">As of {formatDateDisplay(c.asOf)} (IST)</p>
        </div>
      </div>
      <dl className="rounded-2xl border border-slate-200 bg-linear-to-br from-[var(--accent)]/8 to-transparent p-4">
        <div className="mb-3 border-b border-slate-200 pb-3">
          <dt className="entry-accent flex items-center gap-2 font-medium"><Clock3 size={16}/>Overdue principal</dt>
          <dd className="mt-1 text-3xl font-semibold tracking-tight">{money(c.principal.overdue)}</dd>
        </div>
        {balances.map(([label,value]) => <div key={label} className="flex flex-wrap justify-between gap-1 py-0.5">
          <dt className="text-slate-600">{label}</dt><dd className="font-medium">{money(value)}</dd>
        </div>)}
      </dl>
      <section className="rounded-2xl border border-slate-200 px-4 pt-4">
        <h3 className="entry-accent flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
          <ListChecks size={16}/>Next action
        </h3>
        <p className="mt-1 text-base font-semibold leading-snug">{c.recommendation.headline}</p>
        <p className="mt-1 mb-3 text-sm text-slate-600">{c.priorityReason}</p>
        <details className="group border-t border-slate-200">
          <summary className="flex cursor-pointer list-none items-center gap-2 py-3 hover:underline">
            <span className="entry-accent rounded-md bg-[var(--accent)]/10 px-2 py-1 text-xs font-semibold">Priority {c.priorityScore}</span>
            <span className="text-sm">Why this score?</span>
            <ChevronDown size={16} className="ml-auto group-open:rotate-180"/>
          </summary>
          <dl className="space-y-3 pb-4">
            {c.priorityFactors.map(f => <div key={f.key} className="grid grid-cols-[1fr_auto] items-center gap-1 text-xs">
              <dt>{f.label}</dt><dd>{f.score} / {f.maxScore}</dd>
              <div aria-hidden className="col-span-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-[var(--accent)]" style={{width: (100 * f.score / f.maxScore) + "%"}}/>
              </div>
            </div>)}
          </dl>
        </details>
      </section>
      <section ref={records} className="scroll-mt-3 space-y-3">
        <div role="group" aria-label="Buyer records" className="flex gap-1 rounded-xl bg-slate-100 p-1">
          <button className={control} aria-pressed={!payments} onClick={() => showRecords(false)}>
            <span className="max-[400px]:sr-only">Supporting </span><span className="max-[400px]:capitalize">invoices</span> ({c.invoices.length})
          </button>
          <button className={control} aria-pressed={payments} onClick={() => showRecords(true)}>Recent payments</button>
        </div>
        {payments ? <div className="divide-y divide-slate-200">
          {!receipts.length && <p className="py-4 text-center text-slate-500">No receipts as of this date.</p>}
          {receipts.map(p => <div key={p.id} className="flex flex-wrap items-center gap-2 py-3">
            <ReceiptText size={17} className="entry-accent"/>{formatDateDisplay(p.paidDate)}
            <span className="ml-auto font-semibold">{money(p.amountPaise)}</span>
          </div>)}
        </div> : <>
          {!c.invoices.length && <p className="py-4 text-center text-slate-500">No invoices on this date.</p>}
          {c.invoices.map(i => {
            const remaining = i.interest.value.principalRemainingPaise;
            const status = i.invoice.status !== "confirmed" ? "Held" : !remaining ? "Settled" :
              i.clock.value.blocked ? "Blocked" : isOverdueForFollowUp(i) ? "Overdue" : "Within terms";
            const tone = status === "Overdue" ? "text-[light-dark(#ab3d16,#ffb696)] bg-orange-500/10" :
              status === "Settled" ? "text-[light-dark(#08704c,#81e6bd)] bg-emerald-500/10" : "bg-slate-100 text-slate-600";
            return <Link key={i.invoice.id} onClick={close} href={href + "#invoice-" + encodeURIComponent(i.invoice.id)}
              className="block space-y-2 rounded-xl border border-slate-200 p-3 hover:border-[var(--accent)] hover:bg-[var(--accent)]/5">
              <div className="entry-accent flex items-center gap-2 font-semibold">
                <FileText className="shrink-0" size={16}/>{i.invoice.invoiceNumber}<ChevronRight className="ml-auto shrink-0" size={16}/>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className={"rounded-md px-2 py-1 text-xs font-medium " + tone}>{status}</span>
                <span className="font-semibold">{money(remaining)}</span>
              </div>
              {i.invoice.status === "confirmed" && !i.clock.value.blocked &&
                <p className="text-xs text-slate-600">Due {formatDateDisplay(i.clock.value.appointedDueDate)}</p>}
              {i.gaps.map((gap,index) => <p key={index} className="text-xs text-slate-600">{gap.message}</p>)}
            </Link>;
          })}
        </>}
      </section>
    </div>
  </WorkspaceDialog>;
}
