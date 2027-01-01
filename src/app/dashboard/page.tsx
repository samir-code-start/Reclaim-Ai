"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,

  Download,
  FilePlus2,
  Plus,
  RotateCw,
  Trash2,
  Users,
} from "lucide-react";
import { promiseReport } from "@/engine/promises";
import { buildBuyerMemory } from "@/engine/memory";
import { todayIstIso } from "@/engine/dates";
import { addPaise, principalBreakdown } from "@/engine/eligibility";
import { exportCasesToCsv } from "@/engine/csv";
import { formatDateDisplay, formatInrPaise } from "@/engine/format";
import { ProvenanceBadge, StageBadge } from "@/components/ProvenanceBadge";
import { PortfolioComparison } from "@/components/PolicyComparison";
import { useReclaim } from "@/components/ReclaimProvider";
import { BuyerInputSchema } from "@/lib/schemas";
import { BuyerPreview, needsAttention, RecoverySummary } from "@/components/RecoveryOverview";
import { uid } from "@/lib/store";

export default function DashboardPage() {
  const { state: { isJudgeMode: demo } } = useReclaim();
  const {
    hydrated,
    saved, readOnly, ensureCurrent,
    asOf,
    bankRateBps,
    state,
    cases,
    updateSettings,
    loadSampleData,
    resetDemo,
    addBuyer,
    deleteBuyer,
    restoreBuyer,
  } = useReclaim();

  const [showAddBuyer, setShowAddBuyer] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [attention, setAttention] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const preview = cases.find(c => c.buyer.id === selected);
  const visible = cases.filter(c => (!attention || needsAttention(c)) &&
    c.buyer.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const memories = useMemo(() => new Map(cases.map(c => [c.buyer.id,
    buildBuyerMemory(c, state.historyEvents ?? [], state.facts ?? [], asOf)])),
    [cases,state.historyEvents,state.facts,asOf]);
  const totals = useMemo(() => {
    const principal = principalBreakdown(cases.flatMap(c => c.invoices));
    return {
      ...principal,
      residual: cases.reduce((a,c)=>addPaise(a,c.residualInterestPaise),0),
      disputed: cases.reduce((a,c)=>addPaise(a,c.disputedPaise),0),
      future: cases.reduce((a,c)=>a+c.futureInvoiceCount,0),
      totalInterest: cases.reduce((a,c) => addPaise(a, c.totalInterestPaise), 0),
      flagged43BhCount: cases.filter(c => c.hasExposure43Bh).length,
    };
  }, [cases]);

  const checklistItems = [
    { done: state.checklist.loadedSample, label: "Load sample data", tag: null },
    { done: state.checklist.recordedPayment, label: "Record payment", tag: null },
    { done: state.checklist.draftedEmail, label: "Guard email draft", tag: null },
  ];
  const doneCount = checklistItems.filter((i) => i.done).length;

  const handleCreateBuyer = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = BuyerInputSchema.safeParse({ name, email, phone, gstin });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Please check buyer fields.");
      return;
    }
    addBuyer({
      id: uid("buyer"),
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone ?? "",
      gstin: parsed.data.gstin || undefined,
      provenance: "manual",
      createdAt: todayIstIso(),
    });
    setName("");
    setEmail("");
    setPhone("");
    setGstin("");
    setShowAddBuyer(false);
  };

  const handleResetDemo = () => {
    resetDemo();
    setFilter("");
    setAttention(false);
    setSelected(null);
    setShowAddBuyer(false);
    setName("");
    setEmail("");
    setPhone("");
    setGstin("");
    setFormError(null);
    setStatusNotice("Workspace reset — all buyers, invoices, payments, and custom settings cleared.");
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const handleLoadSample = () => {
    loadSampleData();
    setStatusNotice("Loaded sample data · 8 buyers, 12 invoices, 2 partial payments.");
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const handleExportCsv = async () => {
    if (!saved || cases.length === 0 || !await ensureCurrent()) return;
    const csv = exportCasesToCsv(cases);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reclaim-invoices-${asOf}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusNotice(`Exported all invoices across ${cases.length} buyer(s) to CSV.`);
    setTimeout(() => setStatusNotice(null), 4000);
  };

  if (!hydrated) {
    return <div className="py-16 text-center text-sm text-[#64748b]">Loading workspace…</div>;
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-slate-900">
              Recovery Dashboard
            </h1>
          </div>
          <p className="text-sm text-slate-600">As of {formatDateDisplay(asOf)} (IST)</p>
          <p className="text-xs text-slate-500 tabular-nums">
            Applied rate · {state.settings.rate?.source??"unknown"} · {(bankRateBps / 100).toFixed(2)}% (3× ={" "}
            {((bankRateBps * 3) / 100).toFixed(2)}% p.a.)
          </p>
        </div>

        <div className="dashboard-actions flex flex-wrap items-center gap-2 lg:justify-end">
          {!demo && <button
            type="button"
            disabled={!saved || readOnly}
            onClick={() => setShowAddBuyer((v) => !v)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#cbd5e1] bg-white px-3 text-[13px] font-medium text-slate-900 transition hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            Add Buyer
          </button>}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!saved || cases.length === 0}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 px-3 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            Export CSV report
          </button>
          {state.isJudgeMode && cases.length > 0 && (
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#cbd5e1] bg-white px-3 text-[13px] font-medium text-slate-900 transition hover:bg-slate-50"
            >
              <RotateCw className="h-3.5 w-3.5 shrink-0" />
              {state.sampleLoaded ? "Reload Sample Data" : "Load Sample Data"}
            </button>
          )}
          {state.isJudgeMode && cases.length > 0 && (
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-md border border-slate-200 px-3 text-[13px] font-medium transition"
            >
              Reset Demo
            </button>
          )}
        </div>
      </div>

      {demo && state.sampleLoaded && cases.some(c=>c.buyer.id==="demo-b03") && (
        <section aria-label="Guided example" className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-5 py-4 text-sm">
          <div className="min-w-0">
            <h2 className="font-semibold">Which Crestline invoice is overdue?</h2>
            <p className="mt-1 text-slate-600">Compare the two invoices on 22 Dec 2026. A promise leaves the balance unchanged.</p>
          </div>
          {asOf==="2026-12-22" ?
            <Link href="/buyer/demo-b03#case-summary" className="entry-accent inline-flex min-h-11 items-center font-semibold">Check Crestline evidence →</Link> :
            <button disabled={!saved} onClick={()=>updateSettings({asOfOverride:"2026-12-22"})}
              className="entry-primary min-h-11 rounded-full px-4 font-medium text-white">View 22 Dec 2026</button>}
        </section>
      )}

      {statusNotice && (
        <div className="flex items-center justify-between rounded-md border border-[#a7f3d0] bg-[#ecfdf5] px-4 py-2 text-[12px] font-medium text-[#047857]">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="ml-3 text-[11px] font-semibold underline hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Inline Add Buyer form */}
      {showAddBuyer && (
        <form
          onSubmit={handleCreateBuyer}
          className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-[14px] font-semibold text-slate-900">New Buyer</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <input
              required
              placeholder="Buyer company name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border border-[#cbd5e1] px-3 py-2 text-[13px] focus:border-[#059669] focus:outline-none"
            />
            <input
              type="email"
              placeholder="Accounts email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-md border border-[#cbd5e1] px-3 py-2 text-[13px] focus:border-[#059669] focus:outline-none"
            />
            <input
              placeholder="Phone (+91 ...)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="rounded-md border border-[#cbd5e1] px-3 py-2 text-[13px] focus:border-[#059669] focus:outline-none"
            />
            <input
              placeholder="GSTIN (optional)"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              className="rounded-md border border-[#cbd5e1] px-3 py-2 text-[13px] focus:border-[#059669] focus:outline-none"
            />
          </div>
          {formError && <p className="mt-2 text-xs text-[#be123c]">{formError}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddBuyer(false)}
              className="rounded-md px-3 py-1.5 text-[12px] font-medium text-[#64748b] hover:bg-[#f1f5f9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0f172a] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1e293b]"
            >
              Save Buyer
            </button>
          </div>
        </form>
      )}

      {state.isJudgeMode && cases.length === 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <div>
            <h2 className="font-semibold text-emerald-950">Explore your temporary workspace</h2>
            <p className="mt-1 text-sm text-emerald-900">
              Load 8 buyers, 12 invoices and 2 receipts, or select a sample invoice to confirm individually.
            </p>
          </div>
          <button type="button" onClick={handleLoadSample}
            className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
            Load Sample Data
          </button>
        </section>
      )}

      <RecoverySummary cases={cases}/>
      <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 p-5 text-xs text-slate-600 lg:grid-cols-4">
        {([["Total open", totals.open], ["Within terms", totals.withinTerms], ["Blocked", totals.blocked], ["Held separately", totals.held]] as const)
          .map(([label,value]) => <div key={label}>{label}
            <p className="mt-1 text-base font-medium text-slate-900 tabular-nums">{formatInrPaise(value)}</p>
          </div>)}
        <p className="col-span-full border-t border-slate-200 pt-3 leading-5">
          Estimated interest {formatInrPaise(totals.totalInterest)} · Calendar estimate · {totals.flagged43BhCount} buyers flagged for 43B(h) review
          {totals.residual>0 && <> · Includes {formatInrPaise(totals.residual)} on settled principal for review</>}
          {totals.disputed>0 && <> · Disputed within blocked {formatInrPaise(totals.disputed)}</>}
          {totals.future>0 && <> · {totals.future} later issues excluded</>}
          <Link href="/settings" className="entry-accent ml-2 underline">Date and rate settings</Link>
        </p>
      </div>

      {/* Ranked Priority List */}
      {cases.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#cbd5e1] bg-white px-6 py-12 text-center">
          <Users className="mx-auto h-8 w-8 text-[#94a3b8]" />
          <h2 className="mt-3 text-[16px] font-semibold text-slate-900">Your workspace is empty</h2>
          <p className="mt-1 text-[13px] text-[#64748b]">
            {state.isJudgeMode
              ? "Your demo records stay in this tab. Use synthetic data only."
              : "Add your first buyer or upload an invoice to start tracking payments."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              href="/invoices/new"
              className="inline-flex items-center gap-2 rounded-md border border-[#cbd5e1] bg-white px-4 py-2.5 text-[13px] font-semibold text-slate-900 hover:bg-slate-50"
            >
              <FilePlus2 className="h-4 w-4" />
              {demo ? "Choose a sample invoice" : "Add First Invoice"}
            </Link>
          </div>
        </div>
      ) : (
        <section id="buyers" className="scroll-mt-28 rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Today’s priorities</h2>
              <p className="text-xs text-slate-600">Engine rank · {visible.length} of {cases.length} buyers</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input aria-label="Filter buyers" placeholder="Filter buyers" type="search" value={filter}
                onChange={e => setFilter(e.target.value)} className="w-40 max-w-full rounded-lg border border-slate-200 px-3 text-sm"/>
              <button aria-pressed={attention} onClick={() => setAttention(!attention)}
                className="rounded-full border border-slate-200 px-3 text-xs font-medium aria-pressed:bg-indigo-50 aria-pressed:text-indigo-800">Needs attention</button>
            </div>
          </div>
          {!visible.length && <p role="status" className="p-5 text-sm">No buyers match these filters.
            <button className="entry-accent ml-2 underline" onClick={() => {setAttention(false); setFilter("");}}>Clear filters</button>
          </p>}
          {visible.map(c => {
            const reminders = promiseReport(c,state.facts);
            const memory = memories.get(c.buyer.id)!;
            const href = "/buyer/" + encodeURIComponent(c.buyer.id);
            return <article key={c.buyer.id} className="priority-row">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-slate-100 px-2 py-1 text-xs tabular-nums" title="Priority score">Score {c.priorityScore}</span>
                  <Link className="font-semibold hover:underline" href={href}>{c.buyer.name}</Link>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <StageBadge stage={c.stage} label={c.stageLabel}/>
                  <ProvenanceBadge type={c.buyer.provenance}/>
                  {c.hasExposure43Bh && <span>43B(h) flag</span>}
                  {c.unconfirmedInvoiceCount > 0 && <span>{c.unconfirmedInvoiceCount} unconfirmed</span>}
                </div>
                <p className="text-xs leading-5 text-slate-600">Why this rank · {c.priorityReason}</p>
                {reminders.action ? <Link className="entry-accent block text-sm font-medium" href={href + "#replies"}>{reminders.action}</Link>
                  : <p className="text-sm font-medium">Suggested action · {c.recommendation.headline}</p>}
                {memory.hasSufficientHistory && (
                  <p className="text-xs text-indigo-800">Memory · {memory.recommendationReason}</p>
                )}
                {reminders.rows.length > 0 && <p className="text-xs text-slate-600">Promise reliability · {reminders.reliability}</p>}
              </div>
              <div className="space-y-1 text-xs text-slate-600 tabular-nums">
                <p className="text-base font-semibold text-slate-900">{formatInrPaise(c.principal.overdue)} overdue</p>
                <p>{c.maxDaysOverdue} days overdue{c.earliestDueDate && " · Due " + formatDateDisplay(c.earliestDueDate)}</p>
                <p>Open {formatInrPaise(c.principal.open)}</p>
                <p>Est. interest {formatInrPaise(c.totalInterestPaise)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button className="entry-primary px-3 py-2 text-xs font-medium text-white" aria-label={"Quick view " + c.buyer.name}
                  onClick={() => setSelected(c.buyer.id)}>Quick view</button>
                <Link className="entry-accent text-xs underline" href={href + "#invoices"}>Invoices</Link>
                <button
                  disabled={!saved || readOnly || (!state.isJudgeMode && (state.payments.some(p=>p.buyerId===c.buyer.id) || state.facts?.some(f=>f.buyerId===c.buyer.id)))}
                  onClick={() => {
                    const message = state.isJudgeMode
                      ? `Delete ${c.buyer.name} and all its invoices/payments?`
                      : `Delete ${c.buyer.name} and its invoices? Current snapshot mode overwrites previous data.`;
                    if (confirm(message)) {
                      deleteBuyer(c.buyer.id);
                    }
                  }}
                  title="Delete buyer"
                  className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#be123c] transition hover:bg-[#fff1f2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>;
          })}
        </section>
      )}
      {preview && <BuyerPreview buyerCase={preview} close={() => setSelected(null)}/>}
      {(state.archivedBuyers ?? []).length > 0 && (
        <details className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
          <summary className="cursor-pointer font-medium text-slate-700">
            Archived buyers ({(state.archivedBuyers ?? []).length}) · excluded from totals
          </summary>
          <div className="mt-3 space-y-2">
            {(state.archivedBuyers ?? []).map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                <span>{b.name}</span>
                <button
                  type="button"
                  disabled={!saved || readOnly}
                  onClick={() => restoreBuyer(b.id)}
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
                >
                  Restore buyer
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
      <PortfolioComparison cases={cases}/>
      {/* Demo Checklist Stepper */}
      {state.isJudgeMode && (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 sm:flex-row sm:items-center">
          <span className="shrink-0 text-[12px] font-semibold text-slate-600">
            Demo checklist · {doneCount} of {checklistItems.length}
          </span>
          <div className="flex w-full items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            {checklistItems.map((item, idx) => (
              <React.Fragment key={item.label}>
                <div
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] font-medium ${item.done
                    ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]"
                    : "border-slate-200 bg-white text-slate-700"
                    }`}
                >
                  {item.done ? (
                    <Check className="h-3 w-3 text-[#059669]" />
                  ) : (
                    <span className="h-3 w-3 rounded-full border border-[#94a3b8]" />
                  )}
                  <span>{item.label}</span>
                  {item.tag && (
                    <span className="rounded bg-[#f5f3ff] px-1 text-[10px] font-semibold text-[#6d28d9]">
                      {item.tag}
                    </span>
                  )}
                </div>
                {idx < checklistItems.length - 1 && (
                  <span className="h-px w-4 shrink-0 bg-[#cbd5e1]" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
