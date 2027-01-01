import { formatDateDisplay, formatInrPaise } from "@/engine/format";
import { compareRankings } from "@/engine/priority";
import type { BuyerCaseResult, InvoiceComputation } from "@/engine/types";

export function PortfolioComparison({cases}:{cases:BuyerCaseResult[]}) {
  if (!cases.length) return null;
  const {balances,rows,largest,accrued}=compareRankings(cases);
  return <details className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
    <summary className="cursor-pointer font-semibold text-slate-800">Compare priority methods and open balances</summary>
    <div className="mt-4 grid gap-6 xl:grid-cols-[3fr_2fr]">
      <div className="min-w-0 space-y-3">
        <h3 className="font-semibold">Priority on the same portfolio</h3>
        <p className="text-xs leading-5 text-slate-600">
          The worklist scores buyers with overdue principal. Open principal contributes up to 35 points at ₹5 lakh,
          age 25 at 180 days, estimated interest 20 at ₹50,000, tax review 10 and evidence or response gaps 10.
          Each part rounds to whole points. Ties use the combined estimate, then age, then register order.
          The middle column removes invoices still within terms to show their effect.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs tabular-nums">
            <thead className="bg-slate-50 text-slate-600"><tr>
              <th className="p-2 text-left">Buyer</th><th className="p-2">Worklist</th>
              <th className="p-2">Without within-terms invoices</th><th className="p-2">Reference</th>
            </tr></thead>
            <tbody>{rows.map((r,index)=><tr key={r.id} className="border-t border-slate-100">
              <th className="p-2 text-left font-medium">{r.name}</th>
              <td className="p-2 whitespace-nowrap">#{r.rank} · {r.score}</td>
              <td className="p-2">{r.withoutWithinScore}</td>
              <td className="p-2 whitespace-nowrap">#{index+1} · {r.referenceScore.toFixed(1)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="text-xs leading-5 text-slate-600">
          Reference order uses 40 points for open principal relative to the largest balance ({formatInrPaise(largest)}),
          30 for age capped at 180 days, 20 for the share of reference interest ({formatInrPaise(accrued)}) and 10
          for a warning. A zero denominator gives zero points. The sum rounds once to one decimal.
          Ties use open principal, then buyer name and ID. Reference scores can include within-terms or settled
          accounts and never trigger a demand.
        </p>
      </div>
      <div className="min-w-0">
        <h3 className="mb-3 font-semibold">Largest open balances</h3>
        <ol className="space-y-3">{balances.map(c=><li key={c.buyer.id}>
          <div className="mb-1 flex flex-wrap justify-between gap-1 text-xs">
            <span>{c.buyer.name}</span><span className="font-mono">{formatInrPaise(c.principal.open)}</span>
          </div>
          <div className="h-2 rounded bg-slate-100">
            <div className="h-full rounded bg-emerald-600" style={{width:100*c.principal.open/largest+"%"}}/>
          </div>
        </li>)}</ol>
        {!balances.length && <p>No open principal.</p>}
      </div>
    </div>
  </details>;
}

export function PolicyNote({account}:{account:BuyerCaseResult}) {
  const {policy,reference}=account;
  const {rate}=policy;
  return <details className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Review calculation assumptions and rate</summary>
    <div className="mt-3 space-y-2 text-xs leading-5 text-slate-700">
      <p>Bank rate {(rate.bankRateBps/100).toFixed(2)}% · {rate.source}
        {rate.sourceUrl && " · "+rate.sourceUrl} · Retrieved {rate.retrievedAt??"unknown"} · Effective {rate.effectiveDate??"unknown"}</p>
      <p>{policy.reason} {policy.allocationBasis}</p>
      <p><strong>{policy.version}</strong> · {policy.calendarBasis}</p>
      <p><strong>{policy.comparisonVersion}</strong> · {policy.referenceBasis}</p>
      <p>Estimated interest across confirmed invoices · Calendar {formatInrPaise(account.totalInterestPaise)} ·
        Reference {formatInrPaise(reference.interestPaise)}. Both are excluded from reminders.</p>
    </div>
  </details>;
}

export function InvoiceComparison({item}:{item:InvoiceComputation}) {
  const {clock,reference,interest,exposure43Bh}=item;
  if (item.invoice.status!=="confirmed" || clock.value.disputed) return null;
  const ref=reference.clock.value;
  const result=reference.interest.value;
  const date=(value:string|null)=>value?formatDateDisplay(value):"Pending";
  return <details className="min-w-0 rounded-md border border-slate-200 bg-white p-3 text-xs">
    <summary className="cursor-pointer font-semibold text-slate-700">Compare the terms clock with the 45-day reference</summary>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {[false,true].map(compare=>{
        const basis=compare?ref:clock.value;
        const warning=compare?reference.warningDate:clock.value.blocked?null:clock.value.appointedDueDate;
        const review=compare?reference.exposure:exposure43Bh;
        return <div key={String(compare)} className="space-y-1 rounded-md bg-slate-50 p-3">
          <strong>{compare?"Reference · 30-day blocks":"Current · calendar months"}</strong>
          <p>{basis.assumed ? "Assumed from "+(basis.baseSource==="deliveryDate"?"delivery":"invoice") : "Recorded acceptance"} · {date(basis.baseDate)}</p>
          <p>Warning date · {date(warning)}</p>
          <p>Warning FY ends · {date(basis.warningFyEnd)}</p>
          <p>Recovery date · {date(basis.blocked?null:basis.appointedDueDate)}</p>
          <p>Interest starts · {date(basis.blocked?null:basis.interestStartDate)}</p>
          <p>Open overdue days · {basis.daysOverdue}</p>
          <p>Estimated interest · {basis.blocked?"Pending":formatInrPaise(compare?result.interestPaise:interest.value.interestPaise)}</p>
          <p>Unpaid principal flagged · {formatInrPaise(Number(review.inputs.flaggedPrincipalPaise))}</p>
          <p>{review.formula}</p>
        </div>;
      })}
    </div>
    <p className="my-2">The reference always waits 45 days for recovery. Its warning follows terms, or 15 days without written terms.
      The current clock uses the terms date for both. Check acceptance and any objections with your accountant.</p>
    {reference.clock.unverifiedNotes.map(n=><p key={n}>{n}</p>)}
    <p>{reference.interest.formula}{result.capped && " · Capped at 1,800 days per segment"}</p>
    {result.periods.length>0 && <div className="mt-2 overflow-x-auto">
      <table className="w-full whitespace-nowrap text-right font-mono text-xs">
        <caption className="mb-1 text-left font-sans">Reference schedule · rounded display, unrounded compounding</caption>
        <thead><tr>{["From","Through","Days","Opening","Interest","Closing"].map(h=><th key={h} className="p-1">{h}</th>)}</tr></thead>
        <tbody>{result.periods.map(p=><tr key={p.from} className="border-t border-slate-100">
          <td className="p-1">{p.from}</td><td className="p-1">{p.to}</td><td>{p.days}</td>
          {[p.openingPaise,p.interestPaise,p.closingPaise].map((v,i)=><td key={i} className="p-1">{formatInrPaise(v)}</td>)}
        </tr>)}</tbody>
      </table>
    </div>}
  </details>;
}
