import { currentFacts } from "@/engine/promises";
import Link from "next/link";
import type { BuyerCaseResult, Invoice } from "@/engine/types";
import { exclusionReason } from "@/engine/eligibility";
import { formatDateDisplay, formatInrPaise as money } from "@/engine/format";
import type { ReclaimState } from "@/lib/store";

export function InvoiceScope({account}: {account: BuyerCaseResult}) {
  return <div className="space-y-2 text-sm" aria-label="Follow-up scope">
    {account.invoices.map(item => {
      const reason = exclusionReason(item);
      return <div key={item.invoice.id} className="rounded-lg border border-slate-200 p-3">
        <div className="flex flex-wrap justify-between gap-1">
          <a href={"#invoice-" + encodeURIComponent(item.invoice.id)} className="entry-accent font-mono underline">{item.invoice.invoiceNumber}</a>
          <span className="tabular-nums">{money(item.interest.value.principalRemainingPaise)}</span>
        </div>
        <p className="mt-1 text-xs text-slate-600">{reason ? "Excluded · " + reason : "Included · Overdue principal"}</p>
      </div>;
    })}
    {account.futureInvoiceCount > 0 && <p>{account.futureInvoiceCount} later issues excluded.</p>}
  </div>;
}

export function SourceRecord({invoice}: {invoice: Invoice}) {
  return <details className="rounded-lg border border-slate-200 p-3 text-sm">
    <summary className="cursor-pointer font-medium">Source and recorded values · {invoice.invoiceNumber}</summary>
    <p className="mt-2">{invoice.sourceFileName || invoice.provenance} · {formatDateDisplay(invoice.invoiceDate)} · {money(invoice.principalPaise)}</p>
    <p>Delivery {invoice.deliveryDate ?? "missing"} · Acceptance {invoice.acceptanceDate ?? "missing"}</p>
    <p>{invoice.hasWrittenAgreement ? "Written terms · " + (invoice.agreedCreditDays ?? "missing") + " days" : "No written terms recorded"}</p>
    {invoice.sourceFileName && /^demo-\d{2}-rcl-\d{3}\.png$/.test(invoice.sourceFileName) && invoice.id.startsWith("demo-inv-") &&
      <a className="entry-accent underline" target="_blank" rel="noopener noreferrer" href={"/sample-invoices/" + invoice.sourceFileName}>View synthetic invoice</a>}
    {invoice.sourceFingerprint && <p className="break-all font-mono text-xs">SHA-256 · {invoice.sourceFingerprint}</p>}
    {Object.entries(invoice.fieldQuotes).map(([key,quote]) => <p key={key} className="mt-1 text-xs">Original reading · {key} · {quote}</p>)}
  </details>;
}

export function CaseEvidence({account, state}: {account: BuyerCaseResult; state: ReclaimState}) {
  const history = state.invoiceReviews?.filter(r => r.original.buyerId === account.buyer.id) ?? [];
  const messages = currentFacts(state.facts, account.asOf).filter(f => f.buyerId === account.buyer.id && f.businessDate <= account.asOf &&
    f.review !== "rejected" && ["dispute","promise","evidence","acceptance","terms","markedSent"].includes(f.kind)) ?? [];
  return <section id="case-summary" className="scroll-mt-28 space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-sm">
    <h2 className="text-lg font-semibold">Case summary · {formatDateDisplay(account.asOf)}</h2>
    <p>Overdue principal {money(account.principal.overdue)} · Within terms {money(account.principal.withinTerms)} · Held separately {money(account.principal.held)}</p>
    <p className="text-xs text-slate-600">Verified means confirmed in this workspace. A recorded date alone does not verify a document. Check original evidence before sending.</p>
    <div className="grid gap-3 xl:grid-cols-2">
      {account.invoices.map(item => {
        const i = item.invoice;
        const held = i.status !== "confirmed";
        const reason = exclusionReason(item);
        return <article key={i.id} className="space-y-2 rounded-lg bg-slate-50 p-4">
          <div className="flex flex-wrap justify-between gap-2">
            <a href={"#invoice-" + encodeURIComponent(i.id)} className="entry-accent font-mono underline">{i.invoiceNumber}</a>
            <span>{reason ?? "Included · Overdue"} · {money(item.interest.value.principalRemainingPaise)}</span>
          </div>
          <p>{held ? "Unconfirmed · Check the original before confirming" : "Verified entry · Invoice confirmed"}</p>
          {item.clock.value.disputed && <p>Conflicting evidence · Resolve the dispute before follow-up.</p>}
          <p>Delivery {i.deliveryDate ?? "missing"} · Acceptance {i.acceptanceDate ?? "missing"}</p>
          <p>{i.hasWrittenAgreement ? "Written terms · " + (i.agreedCreditDays ?? "missing") + " days" : "Missing written terms · Check the agreement or purchase order"}</p>
          <p>Receipts · {item.payments.length ? money(item.interest.value.totalPaidPaise) : "None recorded"}</p>
          {item.payments.map(payment => <p className="text-xs text-slate-600" key={payment.id}>
            {payment.paidDate} · {money(payment.amountPaise)} · {payment.reference || "No external reference"}
          </p>)}
          {item.gaps.map(g => <a key={g.code} className="entry-accent block text-xs underline" href={"#invoice-" + encodeURIComponent(i.id)}>{g.message}</a>)}
          {held && !state.isJudgeMode && <Link className="entry-accent block underline" href={"/invoices/new?review=" + encodeURIComponent(i.id)}>Correct held fields</Link>}
        </article>;
      })}
    </div>
    <h3 className="font-semibold">Messages and evidence references</h3>
    {!messages.length && <p>No relevant messages recorded for this date.</p>}
    {messages.map(m => <p key={m.id}>{m.review === "pending" ? "Unconfirmed" : m.kind === "dispute" ? "Conflicting" : "Verified entry"} · {m.businessDate} · {m.kind} · {m.source}
      {m.invoiceId && <a className="entry-accent ml-2 underline" href={"#invoice-" + encodeURIComponent(m.invoiceId)}>View invoice</a>}</p>)}
    {!!history.length && <div className="no-print space-y-2">
      <h3 className="font-semibold">Review history · excluded originals</h3>
      {history.map(r => <div key={r.recordedAt}>
        <p className="text-xs">{r.decision === "rejected" ? "Rejected" : "Superseded"} · {r.recordedAt}</p>
        <SourceRecord invoice={r.original}/>
      </div>)}
    </div>}
  </section>;
}
