"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Check,
  Download,
  Loader2,
  Mail,
  MessageSquare,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { LEGAL_DISCLAIMER } from "@/engine/constants";
import { buildMsefcCaseMarkdown } from "@/engine/documents";
import { formatDateDisplay, formatInrPaise, parseRupeesToPaise } from "@/engine/format";
import { requestEmailDraft, type DraftClientResponse } from "@/lib/draft-client";
import { destination } from "@/lib/handoff";
import { buildDraftContext } from "@/lib/draft-context";
import { availablePrincipal } from "@/engine/posting";
import { todayIstIso } from "@/engine/dates";
import { PaymentInputSchema } from "@/lib/schemas";
import { ProvenanceBadge, StageBadge } from "@/components/ProvenanceBadge";
import { InvoiceComparison, PolicyNote } from "@/components/PolicyComparison";
import { useReclaim } from "@/components/ReclaimProvider";
import { ReplyReview } from "@/components/ReplyReview";
import { CaseEvidence, InvoiceScope, SourceRecord } from "@/components/CaseEvidence";
import { BuyerTimeline } from "@/components/BuyerTimeline";
import { BuyerMemoryCard } from "@/components/BuyerMemoryCard";
import { buildBuyerMemory } from "@/engine/memory";
import { uid } from "@/lib/store";

type DraftResponse = DraftClientResponse;

const FACTOR_COLORS: Record<string, string> = {
  outstanding: "bg-[#059669]",
  age: "bg-[#10b981]",
  interest: "bg-[#34d399]",
  exposure: "bg-[#d97706]",
  gap_or_risk: "bg-[#64748b]",
};

export default function BuyerCasePage() {
  const params = useParams<{ id: string }>();
  const buyerId = params?.id ?? "";
  const {
    hydrated,
    saved, readOnly, ensureCurrent, recordFact, cloud,
    asOf,
    state,
    getCaseById,
    confirmInvoice, reviewHeld,
    deleteInvoice,
    addPayment,
    deletePayment,
    markChecklist,
  } = useReclaim();

  const buyerCase = useMemo(() => getCaseById(buyerId), [getCaseById, buyerId]);
  const memory = useMemo(
    () =>
      buyerCase
        ? buildBuyerMemory(buyerCase, state.historyEvents ?? [], state.facts ?? [], asOf)
        : null,
    [buyerCase, state.historyEvents, state.facts, asOf],
  );

  // Payment form
  const [payInvoiceId, setPayInvoiceId] = useState("");
  const { state: { isJudgeMode: demo } } = useReclaim();
  const [reference, setReference] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [expired, setExpired] = useState(false);
  const hasDraft = React.useRef(false);
  const [receiptBefore, setReceiptBefore] = useState<{invoice:string; balance:number; at:string}>();
  const [submittedId, setSubmittedId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [enteredPayDate, setPayDate] = useState<string | null>(null);
  const today = todayIstIso();
  const maxPayDate = asOf < today ? asOf : today;
  const payDate = enteredPayDate ?? maxPayDate;
  const [payError, setPayError] = useState<string | null>(null);

  // Personalized Email / WhatsApp drafter
  const [channel, setChannel] = useState<"email" | "whatsapp">("email");
  const [customNote, setCustomNote] = useState("");
  const [drafting, setDrafting] = useState(false);
  const context = JSON.stringify([
    buyerCase, state.profile, channel, customNote, asOf,
    (state.facts ?? []).filter(f => f.buyerId === buyerId && f.reply && f.review === "confirmed"),
    state.payments.filter(payment => payment.buyerId === buyerId),
  ]);
  const [result, setResult] = useState<{ context: string; data: DraftResponse } | null>(null);
  const draft = result?.context === context ? result.data : null;
  const pending = React.useRef<AbortController | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [draftId,setDraftId]=useState("");
  const [opened,setOpened]=useState(false);
  const [sent,setSent]=useState(false);
  const [reviewed, setReviewed] = useState(false);
  const approval=React.useRef(0);
  React.useLayoutEffect(()=>()=>{approval.current++;},[context,reviewed,saved]);
  React.useLayoutEffect(() => {
    if (hasDraft.current) setExpired(true);
    hasDraft.current = false;
    setResult(null);
    setReviewed(false);
    setDrafting(false);
    setDraftError(null);
    return () => pending.current?.abort();
  }, [context]);

  if (!hydrated) {
    return <div className="py-16 text-center text-sm text-[#64748b]">Loading case file…</div>;
  }

  if (!buyerCase) {
    return (
      <div className="rounded-lg border border-[#e2e8f0] bg-white p-8 text-center">
        <p className="text-sm font-medium text-[#334155]">Buyer case file not found.</p>
        <Link
          href="/dashboard"
          className="mt-3 inline-block text-sm font-semibold text-[#047857] hover:underline"
        >
          ← Back to dashboard
        </Link>
      </div>
    );
  }

  const confirmedInvoices = buyerCase.invoices.filter(c => c.invoice.status === "confirmed" &&
    c.invoice.invoiceDate <= maxPayDate && availablePrincipal(c.invoice, state.payments) > 0);
  const selected = confirmedInvoices.find(c => c.invoice.id === payInvoiceId) ?? confirmedInvoices[0];
  const defaultPayInvId = selected?.invoice.id ?? "";
  const available = selected ? availablePrincipal(selected.invoice, state.payments) : 0;
  const preview = parseRupeesToPaise(payAmount);
  const submitted = state.payments.some(p => p.id === submittedId);

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setPayError(null);
    if (!defaultPayInvId) {
      setPayError("No confirmed invoice available.");
      return;
    }
    const amountPaise = parseRupeesToPaise(payAmount);
    if (amountPaise === null || amountPaise <= 0) {
      setPayError("Enter a valid payment amount in rupees with up to 2 decimal places (> 0).");
      return;
    }
    const parsed = PaymentInputSchema.safeParse({
      invoiceId: defaultPayInvId,
      buyerId: buyerCase.buyer.id,
      amountPaise,
      paidDate: payDate,
      reference,
    });
    if (!parsed.success) {
      setPayError(parsed.error.issues[0]?.message ?? "Check payment date and amount.");
      return;
    }
    const id = uid("pay");
    const error = addPayment({
      id,
      invoiceId: parsed.data.invoiceId,
      buyerId: parsed.data.buyerId,
      amountPaise,
      paidDate: parsed.data.paidDate,
      provenance: "manual",
      reference: parsed.data.reference,
      createdAt: today,
    });
    if (error) return setPayError(error);
    if (selected) setReceiptBefore({invoice:selected.invoice.invoiceNumber, balance:selected.interest.value.principalRemainingPaise, at:asOf});
    setSubmittedId(id);
    setReference("");
    setPayAmount("");
  };

  const handleGenerateDraft = async () => {
    if (!state.profile.name.trim()) {
      setDraftError("Add your supplier name in Settings before generating a draft.");
      return;
    }
    const request = buildDraftContext(
      buyerCase,
      state.profile.name,
      channel,
      customNote,
      memory?.draftSignals,
    );
    if (!request) {
      setDraftError("No overdue confirmed invoices to draft a follow-up for.");
      return;
    }
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setResult(null);
    setOpened(false);
    setSent(false);
    setDrafting(true);
    setDraftError(null);
    setReviewed(false);
    try {
      const outcome = await requestEmailDraft({
        request,
        buyerId,
        demo,
        hasCloud: Boolean(cloud),
        getHeaders: cloud ? () => cloud.headers() : undefined,
        ensureCurrent,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!outcome.ok) {
        if (outcome.reason !== "ABORTED") setDraftError(outcome.message);
        return;
      }
      const data = outcome.draft;
      const id = uid("draft");
      setDraftId(id);
      recordFact({id,buyerId,kind:"draft",businessDate:today,source:channel,review:"pending",
        value:JSON.stringify({subject:data.subject,body:data.body,recipient:address,asOf})});
      hasDraft.current = true;
      setExpired(false);
      setResult({ context, data });
      markChecklist("draftedEmail");
    } catch {
      if (!controller.signal.aborted) setDraftError("Could not prepare this draft. Review the records and try again.");
    } finally {
      if (!controller.signal.aborted) setDrafting(false);
    }
  };

  const posted = state.payments.find(p => p.id === submittedId);
  const revised = buyerCase.invoices.find(i => i.invoice.id === posted?.invoiceId);
  const address = destination(buyerCase.buyer, channel);
  const canOpen = Boolean(saved && address && reviewed && draft?.guard.passed);
  const href = !canOpen || !draft ? undefined : channel === "email"
    ? `mailto:${encodeURIComponent(address)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`
    : `https://wa.me/${address}?text=${encodeURIComponent(draft.body)}`;

  async function logHandoff(kind:"opened"|"markedSent") {
    const version=approval.current;
    if (!href || !await ensureCurrent() || version!==approval.current) return;
    if (kind==="opened") {
      if (channel==="email") window.location.href=href;
      else window.open(href,"_blank","noopener,noreferrer");
      setOpened(true);
    } else {
      if (!opened || sent || !confirm("Confirm you manually sent this message to the reviewed recipient?")) return;
      setSent(true);
    }
    recordFact({id:uid("event"),buyerId,kind,source:channel,businessDate:todayIstIso(),
      review:"confirmed",value:draftId});
  }

  const scoreFormula = buyerCase.priorityFactors.map((f) => f.score).join(" + ");

  const handleDownloadMsefc = async () => {
    if (!await ensureCurrent()) return;
    const md = buildMsefcCaseMarkdown(buyerCase, state.profile);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = buyerCase.buyer.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
    a.href = url;
    a.download = `msefc-case-summary-${slug}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="buyer-review mx-auto max-w-[1180px] space-y-6">
      {/* Top sub-nav */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-medium text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f172a]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden text-[12px] text-[#64748b] sm:inline">
            Updated {formatDateDisplay(asOf)} (IST)
          </span>
          <button
            disabled={!saved}
              onClick={handleDownloadMsefc}
            className="inline-flex items-center gap-1.5 entry-primary px-3 py-1.5 text-[13px] font-semibold text-white"
          >
            <Download className="h-4 w-4" />
            MSEFC Summary (.md)
          </button>
          <button
            disabled={!saved}
              onClick={async () => { if (await ensureCurrent()) window.print(); }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white px-3 py-1.5 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
          >
            <Printer className="h-4 w-4" />
            Print
          </button>
        </div>
      </div>

      <nav aria-label="Case sections" className="no-print flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 text-sm">
        {["Overview","Invoices","Payments","Replies","Follow-up","Case summary"].map(label =>
          <a key={label} className="entry-accent rounded-full px-3 py-2 font-medium hover:bg-slate-100"
            href={"#" + label.toLowerCase().replace(" ", "-")}>{label}</a>)}
      </nav>
      {reviewError && <p role="alert">{reviewError}</p>}
      <div id="overview" className="scroll-mt-28 space-y-5">
      {/* Buyer Header Card */}
      <section className="space-y-5 rounded-lg border border-[#e2e8f0] bg-white p-6">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-start">
          <div className="space-y-3">
            <span className="text-[12px] font-medium text-[#64748b]">Buyer case file</span>
            <h1 className="text-[26px] font-semibold leading-tight text-[#0f172a]">
              {buyerCase.buyer.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <StageBadge stage={buyerCase.stage} label={buyerCase.stageLabel} />
              <ProvenanceBadge type={buyerCase.buyer.provenance} />
              <span className="text-[12px] text-[#64748b]">{buyerCase.buyer.email}</span>
            </div>

            {/* Stacked Priority Bar */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-baseline gap-2">
                <span className="text-[13px] font-medium text-[#475569]">Priority score</span>
                <span className="font-mono text-[22px] font-semibold text-[#0f172a] tabular-nums">
                  {buyerCase.priorityScore}
                </span>
                <span className="font-mono text-[13px] text-[#64748b]">/100</span>
              </div>
              <div className="flex h-2 w-full max-w-xs overflow-hidden rounded bg-[#f1f5f9]">
                {buyerCase.priorityFactors.map((f) => (
                  <div
                    key={f.key}
                    style={{ width: `${Math.max(0, f.score)}%` }}
                    className={FACTOR_COLORS[f.key] ?? "bg-[#64748b]"}
                  />
                ))}
              </div>
              <span className="block font-mono text-[12px] text-[#64748b] tabular-nums">
                {scoreFormula} = {buyerCase.priorityScore}
              </span>
            </div>
          </div>

          {/* Mint Total Confirmed Due Card */}
          <div className="min-w-[280px] space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-5">
            <span className="block text-[13px] font-medium entry-accent">
              Overdue principal
            </span>
            <span className="block font-mono text-[28px] font-semibold leading-tight text-[#0f172a] tabular-nums">
              {formatInrPaise(buyerCase.principal.overdue)}
            </span>
            <div className="space-y-1 border-t border-[#a7f3d0] pt-2 text-[12px]">
              <div className="flex justify-between">
                <span className="text-[#475569]">Open principal</span>
                <span className="font-mono font-medium text-[#0f172a] tabular-nums">
                  {formatInrPaise(buyerCase.outstandingPrincipalPaise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Estimated interest</span>
                <span className="font-mono font-medium text-[#0f172a] tabular-nums">
                  {formatInrPaise(buyerCase.totalInterestPaise)}
                </span>
              </div>
              {[
                ["Within terms", buyerCase.principal.withinTerms],
                ["Blocked", buyerCase.principal.blocked],
                ["Held separately", buyerCase.principal.held],
                ["Combined estimate", buyerCase.totalDuePaise],
              ].map(([label, value]) => <div key={label} className="flex justify-between gap-3">
                <span>{label}</span><span className="tabular-nums">{formatInrPaise(Number(value))}</span>
              </div>)}
              <div className="flex justify-between">
                <span className="text-[#475569]">As of</span>
                <span className="font-mono text-[#0f172a]">{formatDateDisplay(asOf)}</span>
              </div>
            </div>
          </div>
        </div>

        {buyerCase.residualInterestPaise>0 && <p className="rounded-md bg-amber-50 p-3 text-sm">
          Estimated interest includes {formatInrPaise(buyerCase.residualInterestPaise)} on settled principal.
          Verify any residual interest separately. No collection request covers it.
        </p>}
        {buyerCase.disputedPaise>0 && <p className="text-sm">Blocked principal includes {formatInrPaise(buyerCase.disputedPaise)} under dispute.</p>}
        {buyerCase.futureInvoiceCount>0 && <p className="text-sm">{buyerCase.futureInvoiceCount} invoices issued after this reporting date are excluded.</p>}
        <PolicyNote account={buyerCase}/>
        {/* Recommended Next Action Banner (Rule-Based) */}
        <div
          className={`flex flex-col gap-1 rounded-md border px-4 py-3 text-[13px] sm:flex-row sm:items-center sm:justify-between ${
            buyerCase.recommendation.tone === "soft"
              ? "border-[#bae6fd] bg-[#f0f9ff] text-[#0c4a6e]"
              : buyerCase.recommendation.tone === "escalate"
                ? "border-[#fecdd3] bg-[#fff1f2] text-[#9f1239]"
                : buyerCase.recommendation.tone === "urgent" || buyerCase.recommendation.tone === "firm"
                  ? "border-[#fde68a] bg-[#fffbeb] text-[#92400e]"
                  : "border-[#e2e8f0] bg-[#f8fafc] text-[#334155]"
          }`}
        >
          <div>
            <p className="font-semibold">Suggested Stage {buyerCase.recommendation.stage} · {buyerCase.recommendation.headline}</p>
            <p className="mt-0.5 text-[12px] opacity-90">{buyerCase.recommendation.guidance}</p>
          </div>
          {buyerCase.nextFyEndDate && (
            <span className="shrink-0 rounded bg-white/70 px-2.5 py-1 font-mono text-[11px] font-medium">
              Reporting FY ends {formatDateDisplay(buyerCase.nextFyEndDate)}
            </span>
          )}
        </div>

        {/* 43B(h) Banner */}
        {buyerCase.hasExposure43Bh && (
          <div className="flex items-start gap-3 rounded-md border border-[#fcd34d] bg-[#fffbeb] px-4 py-3 text-[13px] text-[#92400e]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#d97706]" />
            <div>
              <p className="font-semibold">43B(h) review flag</p>
              <p className="mt-0.5">
                Check deduction timing with your accountant. This signal adds nothing to principal.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 5 Priority Factor Breakdown Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {buyerCase.priorityFactors.map((f) => {
          const pct = Math.min(100, Math.round((f.score / Math.max(1, f.maxScore)) * 100));
          const isFlag = f.key === "exposure" && f.score > 0;
          return (
            <div
              key={f.key}
              className={`space-y-2 rounded-lg border p-4 ${
                isFlag ? "border-[#fcd34d] bg-[#fffbeb]" : "border-[#e2e8f0] bg-white"
              }`}
            >
              <span className={`block text-[12px] font-medium ${isFlag ? "text-[#92400e]" : "text-[#64748b]"}`}>
                {f.label}
              </span>
              <div className="flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-[20px] font-semibold text-[#0f172a]">{f.score}</span>
                <span className={`text-[12px] ${isFlag ? "text-[#b45309]" : "text-[#94a3b8]"}`}>
                  /{f.maxScore}
                </span>
              </div>
              <div className={`h-1 w-full rounded ${isFlag ? "bg-[#fde68a]" : "bg-[#f1f5f9]"}`}>
                <div
                  style={{ width: `${pct}%` }}
                  className={`h-full rounded ${FACTOR_COLORS[f.key] ?? "bg-[#64748b]"}`}
                />
              </div>
              <span className={`block text-[11px] ${isFlag ? "text-[#92400e]" : "text-[#64748b]"}`}>
                {f.detail}
              </span>
            </div>
          );
        })}
      </section>

      </div>
      <ReplyReview key={JSON.stringify([buyerId,asOf])} account={buyerCase}/>
      <CaseEvidence account={buyerCase} state={state}/>
      {/* 2-Column Main Split: Left Invoices & Payments | Right Grounded AI Drafter */}
      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        {/* Left Column */}
        <div id="invoices" className="min-w-0 flex-1 scroll-mt-28 space-y-5">
          {buyerCase.invoices.map((comp) => {
            const { invoice, clock, interest, payments, gaps } = comp;
            return (
              <section
                key={invoice.id}
                id={"invoice-" + invoice.id}
                className="scroll-mt-28 space-y-4 rounded-lg border border-[#e2e8f0] bg-white p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="block text-[12px] text-[#64748b]">Invoice</span>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[18px] font-semibold text-[#0f172a]">
                        {invoice.invoiceNumber}
                      </span>
                      <ProvenanceBadge type={invoice.provenance} />
                      {invoice.status==="confirmed" && <span className="text-xs">Raw Stage {comp.rawStage}</span>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {invoice.status === "unconfirmed" && !demo && <>
                      <Link href={"/invoices/new?review=" + encodeURIComponent(invoice.id)} className="entry-accent text-sm underline">Correct invoice</Link>
                      <button className="text-sm underline" disabled={!saved || readOnly} onClick={() => {
                        if (confirm("Reject this held invoice? Its original values will stay in review history.")) {
                          setReviewError(reviewHeld(invoice, null) ?? "");
                        }
                      }}>Reject hold</button>
                    </>}
                    {invoice.status === "unconfirmed" ? (
                      <button
                        disabled={!saved || readOnly}
                        onClick={() => confirmInvoice(invoice.id)}
                        className="inline-flex items-center gap-1 rounded-md entry-primary px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#047857]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Confirm Invoice
                      </button>
                    ) : payments.length > 0 && interest.value.principalRemainingPaise > 0 ? (
                      <span className="rounded-md border border-[#fcd34d] bg-[#fffbeb] px-2 py-1 text-[11px] font-semibold text-[#b45309]">
                        Partially paid
                      </span>
                    ) : null}
                    <button
                      disabled={!saved || readOnly || (!state.isJudgeMode && (state.payments.some(p=>p.invoiceId===invoice.id) || state.facts?.some(f=>f.invoiceId===invoice.id)))}
                      onClick={() => {
                        if (confirm(`${state.isJudgeMode?"Delete":"Archive"} invoice ${invoice.invoiceNumber}?`)) {
                          deleteInvoice(invoice.id);
                        }
                      }}
                      title={state.isJudgeMode?"Delete invoice":"Archive invoice"}
                      className="rounded-md p-1.5 text-[#94a3b8] hover:bg-[#fff1f2] hover:text-[#be123c]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <SourceRecord invoice={invoice}/>
                <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                  <div>
                    <span className="block text-[12px] text-[#64748b]">Original principal</span>
                    <span className="font-mono text-[15px] font-semibold text-[#0f172a] tabular-nums">
                      {formatInrPaise(invoice.principalPaise)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[12px] text-[#64748b]">Appointed due date</span>
                    <span className="font-mono text-[15px] font-semibold text-[#0f172a]">
                      {clock.value.blocked ? "Blocked" : formatDateDisplay(clock.value.appointedDueDate)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[12px] text-[#64748b]">Estimated interest</span>
                    <span className="font-mono text-[15px] font-semibold text-[#0284c7] tabular-nums">
                      {clock.value.blocked ? "Pending" : formatInrPaise(interest.value.interestPaise)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[12px] text-[#64748b]">Remaining principal</span>
                    <span className="font-mono text-[15px] font-semibold text-[#047857] tabular-nums">
                      {formatInrPaise(interest.value.principalRemainingPaise)}
                    </span>
                  </div>
                </div>

                {/* Sky-blue Engine Workings */}
                <div className="space-y-2.5 rounded-md border border-[#bae6fd] bg-[#f0f9ff] p-4">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0369a1]">
                    <Calculator className="h-4 w-4 text-[#0284c7]" />
                    Engine workings
                  </div>
                  <div className="space-y-1 text-[12px] text-[#0c4a6e]">
                    <p className="font-semibold text-[#0369a1]">Clock (Sec 15)</p>
                    <p className="font-mono break-all">{clock.formula}</p>
                  </div>
                  <div className="space-y-1 text-[12px] text-[#0c4a6e]">
                    <p className="font-semibold text-[#0369a1]">
                      Compound interest (Sec 16, monthly rests)
                    </p>
                    <p className="font-mono break-all">{interest.formula}</p>
                  </div>
                  <p className="border-t border-[#bae6fd] pt-2 text-[11px] font-medium text-[#0369a1]">
                    {LEGAL_DISCLAIMER}
                  </p>
                </div>

                <InvoiceComparison item={comp}/>
                {/* Month-by-Month Interest Audit Table */}
                {interest.value.periods.length > 0 && (
                  <details className="rounded-md border border-[#e2e8f0] bg-white">
                    <summary className="cursor-pointer select-none px-4 py-2.5 text-[12px] font-semibold text-[#0f172a] hover:bg-[#f8fafc]">
                      Month-by-Month Interest Audit Table ({interest.value.periods.length} period
                      {interest.value.periods.length === 1 ? "" : "s"})
                    </summary>
                    <div className="overflow-x-auto border-t border-[#e2e8f0]">
                      <table className="w-full text-left text-[12px]">
                        <thead className="bg-[#f8fafc] text-[11px] font-semibold text-[#64748b]">
                          <tr>
                            <th className="px-3 py-2">From</th>
                            <th className="px-3 py-2">To</th>
                            <th className="px-3 py-2 text-right">Days</th>
                            <th className="px-3 py-2">Type</th>
                            <th className="px-3 py-2 text-right">Opening</th>
                            <th className="px-3 py-2 text-right">Interest</th>
                            <th className="px-3 py-2 text-right">Closing</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f1f5f9] font-mono tabular-nums">
                          {interest.value.periods.map((row, idx) => (
                            <tr key={`${row.from}-${row.to}-${idx}`}>
                              <td className="whitespace-nowrap px-3 py-2 text-[#334155]">{row.from}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-[#334155]">{row.to}</td>
                              <td className="px-3 py-2 text-right text-[#475569]">{row.days}</td>
                              <td className="px-3 py-2 font-sans text-[11px] text-[#475569]">
                                {row.kind === "full_month_compound" ? "Compound" : "Partial"}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right">
                                {formatInrPaise(row.openingPaise)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right text-[#047857]">
                                {formatInrPaise(row.interestPaise)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">
                                {formatInrPaise(row.closingPaise)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}

                {/* Gaps */}
                {gaps.length > 0 && (
                  <div className="space-y-2">
                    {gaps.map((g, i) => (
                      <div
                        key={`${g.code}-${i}`}
                        className={`flex items-start gap-2 rounded-md border px-3 py-2 text-[12px] ${
                          g.severity === "block"
                            ? "border-[#fecaca] bg-[#fef2f2] text-[#991b1b]"
                            : g.severity === "warn"
                              ? "border-[#fde68a] bg-[#fffbeb] text-[#92400e]"
                              : "border-[#e2e8f0] bg-[#f8fafc] text-[#475569]"
                        }`}
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{g.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Payment History */}
                {payments.length > 0 && (
                  <div className="space-y-2">
                    <span className="block text-[13px] font-semibold text-[#0f172a]">
                      Payment history
                    </span>
                    <div className="overflow-hidden rounded-md border border-[#e2e8f0]">
                      {payments.map((p) => (
                        <div
                          id={"payment-"+p.id} tabIndex={-1} key={p.id}
                          className="flex items-center justify-between border-b border-[#e2e8f0] px-4 py-2.5 last:border-b-0"
                        >
                          <div>
                            <span className="block text-[13px] font-medium text-[#0f172a]">
                              Payment recorded
                            </span>
                            <span className="font-mono text-[11px] text-[#64748b]">
                              {formatDateDisplay(p.paidDate)}
                              {p.reference ? ` · ${p.reference}` : ""}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[13px] font-semibold text-[#047857] tabular-nums">
                              −{formatInrPaise(p.amountPaise)}
                            </span>
                            <button
                              disabled={!saved || readOnly}
                              onClick={() => { if (confirm(state.isJudgeMode ? "Remove this receipt and recalculate the balance?" : "Reverse this receipt? Its history will be kept.")) deletePayment(p.id); }}
                              className="text-[#94a3b8] hover:text-[#be123c]"
                              title={state.isJudgeMode?"Remove payment":"Reverse payment"}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      <div className="flex items-center justify-between bg-[#f8fafc] px-4 py-2.5 text-[13px]">
                        <span className="font-medium text-[#475569]">Principal remaining</span>
                        <span className="font-mono font-semibold text-[#0f172a] tabular-nums">
                          {formatInrPaise(interest.value.principalRemainingPaise)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            );
          })}

          {/* Record Full / Partial Payment */}
          <section id="payments" className="no-print scroll-mt-28 space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-[14px] font-semibold text-[#0f172a]">
              Record Full / Partial Payment
            </h2>
            <p className="text-sm">
              {selected ? <>Available after all recorded receipts: <strong>{formatInrPaise(available)}</strong>{" "}
                <button className="underline" type="button" onClick={() => setPayAmount((available / 100).toFixed(2))}>Use full balance</button>
                {preview !== null && preview > 0 && preview <= available &&
                  <span className="block">Apply {formatInrPaise(preview)} · Remaining {formatInrPaise(available - preview)}</span>}
              </> : "No confirmed invoices available for payment."}
            </p>
            <form
              onSubmit={handleRecordPayment}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 space-y-1">
                <label className="text-[12px] font-medium text-[#475569]">Invoice</label>
                <select
                  value={defaultPayInvId}
                  onChange={(e) => {setPayInvoiceId(e.target.value); setPayAmount(""); setReference(""); setPayError(null);}}
                  className="h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3 font-mono text-[13px]"
                >
                  {confirmedInvoices.map((c) => (
                    <option key={c.invoice.id} value={c.invoice.id}>
                      {c.invoice.invoiceNumber}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 sm:w-36">
                <label className="text-[12px] font-medium text-[#475569]">Amount (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="0"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="h-10 w-full rounded-md border border-[#cbd5e1] px-3 font-mono text-[13px] focus:border-[#059669] focus:outline-none"
                />
              </div>
              <div className="space-y-1 sm:w-40">
                <label className="text-[12px] font-medium text-[#475569]">Payment date</label>
                <input
                  type="date"
                  required
                  min={selected?.invoice.invoiceDate}
                  max={maxPayDate}
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="h-10 w-full rounded-md border border-[#cbd5e1] px-3 font-mono text-[13px] focus:border-[#059669] focus:outline-none"
                />
              </div>
              <label className="text-xs text-slate-700">Receipt reference (optional)
                <input disabled={demo} value={reference} maxLength={80} className="mt-1 block h-10 rounded-md border px-3"
                  onChange={e=>setReference(e.target.value)} />
              </label>
              <button
                type="submit"
                disabled={readOnly || !saved || confirmedInvoices.length === 0}
                className="h-10 shrink-0 rounded-md entry-primary px-4 text-[13px] font-semibold text-white transition hover:bg-[#047857] disabled:opacity-50"
              >
                Record Payment
              </button>
            </form>
            {submitted && !payError && !payAmount && <p role="status" className="text-sm">
              {saved ? "Payment recorded. Review the revised balance before continuing." : "Receipt pending. Keep this tab open and retry the save if needed."}
            </p>}
            {saved && posted && revised && receiptBefore?.at === asOf && <p className="text-sm tabular-nums">
              {receiptBefore.invoice} · {formatInrPaise(receiptBefore.balance)} before receipt · {formatInrPaise(revised.interest.value.principalRemainingPaise)} remaining
            </p>}
            {payError && <p className="text-[12px] text-[#be123c]">{payError}</p>}
          </section>
        </div>

        {/* Right Sticky Column: Grounded AI Follow-Up Drafter */}
        <aside id="follow-up" className="no-print w-full shrink-0 scroll-mt-28 space-y-4 rounded-xl border border-slate-200 bg-white p-5 xl:w-[424px]">
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#f5f3ff] text-[#7c3aed]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[16px] font-semibold text-[#0f172a]">
                Review follow-up
              </h2>
              <p className="text-[12px] text-[#64748b]">
                Drafts use only figures from this case file. You send it yourself. {LEGAL_DISCLAIMER}
              </p>
            </div>
          </div>

          {/* Segmented Toggle */}
          <div className="flex rounded-md bg-[#f1f5f9] p-1">
            <button
              type="button"
              onClick={() => setChannel("email")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-[13px] font-semibold transition ${
                channel === "email"
                  ? "bg-white text-[#0f172a] shadow-sm"
                  : "text-[#64748b] hover:text-[#0f172a]"
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              Email
            </button>
            <button
              type="button"
              onClick={() => setChannel("whatsapp")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-[13px] font-semibold transition ${
                channel === "whatsapp"
                  ? "bg-white text-[#0f172a] shadow-sm"
                  : "text-[#64748b] hover:text-[#0f172a]"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              WhatsApp
            </button>
          </div>

          <p className="text-sm">
            Overdue principal only · {formatInrPaise(buyerCase.principal.overdue)}
          </p>
          <p className="break-all text-sm font-medium">{channel === "email" ? "Email" : "WhatsApp"} recipient · {address || "Missing or invalid recipient"}</p>
          <InvoiceScope account={buyerCase}/>
          <p className="text-xs text-slate-600">Only listed overdue principal enters the message. Interest stays separate.</p>
          {expired && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Previous draft expired. Generate and review a new message before handoff.</p>}
          {channel === "email" && <label className="block text-sm">Email style
            <select className="ml-2 rounded border p-2" value={customNote} onChange={e => setCustomNote(e.target.value)}>
              <option value="">Standard</option>
              <option value="warm">Warm</option>
              <option value="formal">Formal</option>
              <option value="concise">Concise</option>
            </select>
          </label>}

          <button
            onClick={() => void handleGenerateDraft()}
            disabled={readOnly || !saved || drafting || !buyerCase.principal.overdue || !buyerCase.recommendation.stage}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md entry-primary text-[13px] font-semibold text-white transition hover:bg-[#2559d6] disabled:opacity-50"
          >
            {drafting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {buyerCase.recommendation.stage ? `Generate Stage ${buyerCase.recommendation.stage} Draft` : "Monitor · No collection draft"}
          </button>

          {draftError && <p className="text-[12px] text-[#be123c]">{draftError}</p>}

          {draft && (
            <div className="space-y-3">
              <div
                className={`flex items-center gap-2 rounded-md border px-3 py-2 text-[12px] font-semibold ${
                  draft.guard.passed
                    ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]"
                    : "border-[#fecdd3] bg-[#fff1f2] text-[#be123c]"
                }`}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  {draft.label} ({draft.guard.checkedTokens.length} tokens checked)
                </span>
              </div>

              <div className="overflow-hidden rounded-md border border-[#e2e8f0]">
                {channel === "email" && (
                  <div className="border-b border-[#e2e8f0] bg-[#f8fafc] px-4 py-2.5">
                    <span className="block text-[11px] font-medium text-[#64748b]">Subject</span>
                    <span className="text-[13px] font-semibold text-[#0f172a]">{draft.subject}</span>
                  </div>
                )}

                <div className="bg-white p-3">
                  <textarea
                    readOnly
                    aria-label="Exact message"
                    rows={channel === "email" ? 10 : 7}
                    value={draft.body}
                    className="w-full resize-none text-[13px] leading-relaxed text-[#0f172a] focus:outline-none"
                  />
                </div>

                {draft.guard.checkedTokens.length > 0 && (
                  <div className="flex flex-wrap gap-1 border-t border-[#e2e8f0] bg-[#f8fafc] px-3 py-2">
                    {draft.guard.checkedTokens.map((tok, i) => (
                      <span
                        key={`${tok}-${i}`}
                        className="rounded bg-[#f0f9ff] px-1.5 py-0.5 font-mono text-[11px] text-[#0369a1]"
                      >
                        {tok} ✓
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#e2e8f0] bg-[#f8fafc] p-3 text-[12px] font-medium text-[#0f172a]">
                <input
                  type="checkbox"
                  disabled={!address || !draft.guard.passed || !saved}
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#cbd5e1] text-[#059669]"
                />
                <span>
                  I reviewed the dates, amounts and wording and independently verified this recipient.
                  <strong className="block break-all">{address || "Missing or invalid recipient. Handoff locked."}</strong>
                  {demo ? "Demo only. No message will be sent." :
                    <>Opening shares this draft with {channel === "email" ? "your email app" : "WhatsApp"}. You send manually.</>}
                </span>
              </label>

              {demo ? <p role="status">{canOpen ? "Demo review complete" : "Preview only"}</p> : <>
                <button disabled={!canOpen} onClick={()=>void logHandoff("opened")}
                  className="rounded-md bg-emerald-700 p-2 text-white disabled:bg-slate-400">
                  Open {channel==="email"?"email app":"WhatsApp"}
                </button>
                {opened && <button className="underline" disabled={!canOpen || sent} onClick={()=>void logHandoff("markedSent")}>
                  {sent ? (saved ? "Marked sent manually" : "Saving confirmation…") : "Mark as sent manually"}
                </button>}
              </>}
            </div>
          )}
        </aside>
      </div>

      {memory && <BuyerMemoryCard memory={memory} />}

      <BuyerTimeline buyerId={buyerCase.buyer.id} />

      {/* UNVERIFIED Statutory Assumptions Grid */}
      {buyerCase.unverifiedNotes.length > 0 && (
        <section className="space-y-4 rounded-lg border border-[#fcd34d] bg-[#fffbeb] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#92400e]">
              <AlertTriangle className="h-4 w-4 text-[#d97706]" />
              Statutory Assumptions Marked UNVERIFIED
            </span>
            <span className="rounded-md border border-[#d97706] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#b45309]">
              {buyerCase.unverifiedNotes.length} assumptions need review
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {buyerCase.unverifiedNotes.map((n, i) => (
              <div
                key={i}
                className="rounded-md border border-[#fde68a] bg-white px-4 py-3 text-[12px] leading-relaxed text-[#475569]"
              >
                {n}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
