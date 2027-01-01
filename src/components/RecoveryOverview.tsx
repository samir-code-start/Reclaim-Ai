import Link from "next/link";
import { Clock3, ListChecks } from "lucide-react";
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
  const href = "/buyer/" + encodeURIComponent(c.buyer.id);
  const receipts = c.invoices.flatMap(i => i.payments)
    .filter(p => p.paidDate <= c.asOf).sort((a,b) => b.paidDate.localeCompare(a.paidDate)).slice(0,3);
  const balances = [
    ["Overdue principal", c.principal.overdue], ["Within terms", c.principal.withinTerms],
    ["Blocked", c.principal.blocked], ["Total open", c.principal.open],
    ["Held separately", c.principal.held], ["Estimated interest", c.totalInterestPaise],
  ] as const;
  return <WorkspaceDialog title="Buyer quick view" close={close} drawer>
    <div><h3 className="text-lg font-semibold">{c.buyer.name}</h3>
      <p className="text-xs text-slate-500">As of {formatDateDisplay(c.asOf)} (IST)</p></div>
    <dl className="space-y-2 text-sm">{balances.map(([label,value]) =>
      <div key={label} className="flex flex-wrap justify-between gap-1 first:font-semibold">
        <dt>{label}</dt><dd className="tabular-nums">{money(value)}</dd>
      </div>)}</dl>
    <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
      <p className="font-semibold">Next action · {c.recommendation.headline}</p>
      <p>Priority {c.priorityScore} · {c.priorityReason}</p>
      {c.priorityFactors.map(f => <div key={f.key} className="flex justify-between text-xs text-slate-600">
        <span>{f.label}</span><span>{f.score} / {f.maxScore}</span>
      </div>)}
    </div>
    <section className="space-y-3 text-sm">
      <h3 className="font-semibold">Supporting invoices</h3>
      {!c.invoices.length && <p>No invoices on this date.</p>}
      {c.invoices.map(i => {
        const remaining = i.interest.value.principalRemainingPaise;
        const status = i.invoice.status !== "confirmed" ? "Held" : !remaining ? "Settled" :
          i.clock.value.blocked ? "Blocked" : isOverdueForFollowUp(i) ? "Overdue" : "Within terms";
        return <div key={i.invoice.id} className="border-t border-slate-200 pt-3">
          <Link className="entry-accent font-mono underline" onClick={close}
            href={href + "#invoice-" + encodeURIComponent(i.invoice.id)}>{i.invoice.invoiceNumber}</Link>
          <p className="mt-1 flex flex-wrap justify-between gap-1"><span>{status}</span><span className="tabular-nums">{money(remaining)}</span></p>
          {i.invoice.status === "confirmed" && !i.clock.value.blocked &&
            <p className="text-xs text-slate-600">Due {formatDateDisplay(i.clock.value.appointedDueDate)}</p>}
          {i.gaps.map((gap,index) => <p key={index} className="mt-1 text-xs text-slate-600">{gap.message}</p>)}
        </div>;
      })}
    </section>
    <section className="space-y-2 text-sm">
      <h3 className="font-semibold">Recent payments</h3>
      {!receipts.length && <p>No receipts as of this date.</p>}
      {receipts.map(p => <p key={p.id} className="flex justify-between tabular-nums">
        {formatDateDisplay(p.paidDate)}<span>{money(p.amountPaise)}</span>
      </p>)}
    </section>
    <Link className="entry-primary block p-3 text-center text-sm font-medium text-white" onClick={close} href={href}>Open full case</Link>
  </WorkspaceDialog>;
}
