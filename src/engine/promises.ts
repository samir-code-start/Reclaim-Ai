import type { WorkspaceFact } from "@/lib/store";
import type { BuyerCaseResult } from "./types";
import { addPaise } from "./eligibility";

export function currentFacts(facts: WorkspaceFact[] = [], asOf: string) {
  const dated = facts.filter(f => (f.reply?.effectiveOn ?? f.businessDate) <= asOf);
  const replaced = new Set(dated.filter(f => f.review === "confirmed" && f.reply?.supersedes)
    .map(f => JSON.stringify([f.buyerId, f.reply!.supersedes])));
  return dated.filter(f => !replaced.has(JSON.stringify([f.buyerId, f.id])));
}

export function promiseReport(account: BuyerCaseResult, facts: WorkspaceFact[] = []) {
  const { asOf, buyer } = account;
  const confirmed = currentFacts(facts, asOf).filter(f => f.buyerId === buyer.id && f.review === "confirmed");
  const receipts = [...new Map(account.invoices.flatMap(i => i.payments)
    .filter(p => p.buyerId === buyer.id && p.paidDate <= asOf)
    .map(p => [p.id,p])).values()];
  const promises = confirmed.filter(f => f.kind === "promise" && f.reply?.decision.kind === "promise");
  const allocations = new Map<string,number>();
  for (const f of promises) for (const id of f.reply?.receiptIds ?? [])
    allocations.set(id,(allocations.get(id) ?? 0) + 1);
  const options = promises.map(f => receipts.filter(p =>
    (!f.invoiceId || p.invoiceId === f.invoiceId) && p.paidDate >= f.businessDate &&
    (!allocations.has(p.id) || f.reply?.receiptIds?.includes(p.id))));
  const rows = promises.map((fact,index) => {
    const {date,amountPaise} = fact.reply!.decision;
    const ids = fact.reply!.receiptIds;
    const candidates = options[index]!;
    const selected = ids ? candidates.filter(p => ids.includes(p.id)) : candidates;
    const ambiguous = ids
      ? ids.length !== selected.length || ids.some(id => allocations.get(id) !== 1)
      : selected.length > 1 || selected.some(p => options.some((other,j) =>
          j !== index && !promises[j]?.reply?.receiptIds && other.includes(p)));
    const paid = selected.reduce((sum,p) => addPaise(sum,p.amountPaise),0);
    const exact = amountPaise !== null && paid === amountPaise;
    const status = !date || ambiguous || (selected.length && !exact) ? "Review match"
      : exact ? "Fulfilled" : date < asOf ? "Overdue" : date === asOf ? "Due today" : "Upcoming";
    const resolved = status === "Fulfilled" || status === "Overdue";
    const kept = status === "Fulfilled" && selected.every(p => p.paidDate <= date!);
    return {fact, status, kept, resolved, candidates, paid};
  });
  const kept = rows.filter(r => r.kept).length;
  const resolved = rows.filter(r => r.resolved).length;
  const reliability = resolved < 3 ? "Not enough data" : kept + "/" + resolved + " kept · " + Math.round(100*kept/resolved) + "%";
  const next = ["Review match","Overdue","Due today","Upcoming"].flatMap(status =>
    rows.filter(row => row.status === status).sort((a,b) =>
      (a.fact.reply!.decision.date ?? "").localeCompare(b.fact.reply!.decision.date ?? "")))[0];
  const latest = confirmed.filter(f => f.reply).at(-1);
  const action = confirmed.some(f => f.kind === "dispute") ? "Review disputed evidence"
    : latest?.reply?.decision.kind === "payment claim" && !receipts.some(p =>
        p.paidDate >= latest.businessDate && (!latest.invoiceId || latest.invoiceId === p.invoiceId) &&
        p.amountPaise === latest.reply?.decision.amountPaise)
      ? "Check payment claim against receipts"
    : next ? next.status === "Review match" ? "Review receipt match" :
      "Promise · " + next.status + " · " + next.fact.reply!.decision.date
    : latest?.reply?.decision.kind === "excuse" ? "Ask for a firm payment date" : "";
  return {rows, reliability, resolved, kept, action};
}

// Only swap equally scored buyers with a usable history. Keep every other
// buyer's exact position, including those below the evidence threshold.
export function breakPromiseTies(cases:BuyerCaseResult[], facts:WorkspaceFact[]) {
  if (!facts.some(f => f.kind === "promise" && f.reply)) return cases;
  const groups = new Map<number,{index:number; rate:number; account:BuyerCaseResult}[]>();
  cases.forEach((account,index) => {
    if (!account.principal.overdue) return;
    const {kept,resolved} = promiseReport(account,facts);
    if (resolved < 3) return;
    const group = groups.get(account.priorityScore) ?? [];
    group.push({index,rate:kept/resolved,account});
    groups.set(account.priorityScore,group);
  });
  const ranked = [...cases];
  for (const group of groups.values()) {
    if (group.length < 2 || group.every(item => item.rate === group[0]!.rate)) continue;
    const sorted = [...group].sort((a,b) => a.rate-b.rate);
    group.forEach(({index},position) => {
      const c = sorted[position]!.account;
      ranked[index] = {...c, priorityReason:c.priorityReason+" · Equal score ordered by promise history"};
    });
  }
  return ranked;
}
