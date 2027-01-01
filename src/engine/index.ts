import { addPaise, principalBreakdown } from "./eligibility";
import { recommendAction } from "./actions";
import { computeClock, referenceClocks, computeNextFyEnd } from "./clock";
import { calculationPolicy } from "./policy";
import { isValidIsoDate } from "./dates";
import { STAGE_META } from "./constants";
import { check43Bh } from "./exposure";
import { detectGaps } from "./gaps";
import { computeSec16Interest } from "./interest";
import { scoreBuyer } from "./priority";
import { classifyStage } from "./stage";
import type {
  Buyer,
  BuyerCaseResult,
  EngineSettings,
  GapAlert,
  Invoice,
  InvoiceComputation,
  IsoDate,
  Payment,
  SupplierProfile,
} from "./types";

export * from "./types";
export * from "./policy";
export * from "./constants";
export * from "./dates";
export * from "./clock";
export * from "./interest";
export * from "./exposure";
export * from "./stage";
export * from "./priority";
export * from "./gaps";
export * from "./actions";
export * from "./documents";
export * from "./csv";
export * from "./format";

export function computeBuyerCase(
  buyer: Buyer,
  allInvoices: Invoice[],
  allPayments: Payment[],
  profile: SupplierProfile,
  asOf: IsoDate,
  settings?: Partial<EngineSettings>,
): BuyerCaseResult {
  const policy=calculationPolicy(settings);
  const {bankRateBps,annualRateBps}=policy.rate;
  const register=allInvoices.filter(inv=>inv.buyerId===buyer.id);
  const buyerInvoices=register.filter(inv=>inv.invoiceDate<=asOf);
  const confirmedInvoices = buyerInvoices.filter((inv) => inv.status === "confirmed");
  const unconfirmedCount = buyerInvoices.length - confirmedInvoices.length;
  const buyerPayments = allPayments.filter(p=>p.buyerId===buyer.id && isValidIsoDate(p.paidDate) &&
    p.paidDate<=asOf && p.amountPaise>0 && ["confirmed","manual","sample"].includes(p.provenance))
    .sort((a,b)=>a.paidDate.localeCompare(b.paidDate) || a.id.localeCompare(b.id));

  const computations: InvoiceComputation[] = buyerInvoices.map((invoice) => {
    const invPayments = invoice.status!=="confirmed" ? [] : buyerPayments.filter(p=>p.invoiceId===invoice.id && p.paidDate>=invoice.invoiceDate);
    const disputed=settings?.disputes?.some(d=>d.buyerId===buyer.id && (!d.invoiceId || d.invoiceId===invoice.id)
      && d.businessDate<=asOf) ?? false;
    const clock = computeClock(invoice, asOf, disputed);
    const {warning,recovery}=referenceClocks(invoice,asOf,disputed);
    const referenceInterest=computeSec16Interest(invoice.principalPaise,invPayments,recovery.value,asOf,annualRateBps,"reference");
    const interest = computeSec16Interest(
      invoice.principalPaise,
      invPayments,
      clock.value,
      asOf,
      annualRateBps,
    );
    const open=invoice.status==="confirmed" ? interest.value.principalRemainingPaise : 0;
    const exposure43Bh=check43Bh(clock.value,open,profile);
    const reference={
      clock:recovery,interest:referenceInterest,exposure:check43Bh(warning.value,open,profile),
      warningDate:warning.value.blocked ? null : warning.value.appointedDueDate,
      warningFyEnd:warning.value.warningFyEnd,
    };
    if (open===0 && invoice.status==="confirmed") {
      for (const result of [clock,recovery]) {
        result.value.daysOverdue=0;
        result.formula+=". Principal settled · 0 open days.";
      }
    }
    const rawStage=classifyStage(clock.value.daysOverdue,Boolean(buyer.unresponsive));
    const gaps = detectGaps(invoice);

    return {
      invoice,rawStage,reference,
      payments: invPayments,
      clock,
      interest,
      exposure43Bh,
      gaps,
    };
  });

  // Strict confirm gate: ONLY confirmed invoices enter totals, stage, and priority!
  const confirmedComputations = computations.filter((c) => c.invoice.status === "confirmed");

  let totalPrincipalPaise = 0;
  let totalPaidPaise = 0;
  const principal = principalBreakdown(computations);
  const outstandingPrincipalPaise = principal.open;
  let totalInterestPaise = 0;
  let residualInterestPaise=0, disputedPaise=0;
  let stage:BuyerCaseResult["stage"]=0;
  const reference={interestPaise:0,maxDaysOverdue:0,hasExposure:false};
  let maxDaysOverdue = 0;
  let earliestDueDate: IsoDate | null = null;
  let hasExposure43Bh = false;
  const unverifiedSet = new Set<string>();

  for (const c of confirmedComputations) {
    if (c.rawStage>stage) stage=c.rawStage;
    if (!c.interest.value.principalRemainingPaise)
      residualInterestPaise=addPaise(residualInterestPaise,c.interest.value.interestPaise);
    if (c.clock.value.disputed) disputedPaise=addPaise(disputedPaise,c.interest.value.principalRemainingPaise);
    reference.interestPaise=addPaise(reference.interestPaise,c.reference.interest.value.interestPaise);
    reference.maxDaysOverdue=Math.max(reference.maxDaysOverdue,c.reference.clock.value.daysOverdue);
    reference.hasExposure ||= c.reference.exposure.value;
    totalPrincipalPaise = addPaise(totalPrincipalPaise, c.invoice.principalPaise);
    totalPaidPaise = addPaise(totalPaidPaise, c.interest.value.totalPaidPaise);
    totalInterestPaise = addPaise(totalInterestPaise, c.interest.value.interestPaise);

    if (c.interest.value.principalRemainingPaise > 0 && !c.clock.value.blocked) {
      if (c.clock.value.daysOverdue > maxDaysOverdue) {
        maxDaysOverdue = c.clock.value.daysOverdue;
      }
      if (!earliestDueDate || c.clock.value.appointedDueDate < earliestDueDate) {
        earliestDueDate = c.clock.value.appointedDueDate;
      }
    }

    if (c.exposure43Bh.value) {
      hasExposure43Bh = true;
    }

    for (const n of c.clock.unverifiedNotes) unverifiedSet.add(n);
    for (const n of c.interest.unverifiedNotes) unverifiedSet.add(n);
    for (const n of c.exposure43Bh.unverifiedNotes) unverifiedSet.add(n);
  }

  const totalDuePaise = addPaise(outstandingPrincipalPaise, totalInterestPaise);
  const confirmedGaps: GapAlert[] = confirmedComputations.flatMap((c) => c.gaps);
  const allGaps: GapAlert[] = computations.flatMap((c) => c.gaps);

  const stageMeta = STAGE_META[stage];

  const recommendation = recommendAction({
    stage,
    outstandingPrincipalPaise,
    confirmedComputations,
    unresponsive: buyer.unresponsive,
    gaps: confirmedGaps,
    hasExposure43Bh,
    unconfirmedCount,
    asOf,
  });

  const priority = scoreBuyer({
    outstandingPaise: outstandingPrincipalPaise,
    maxDaysOverdue,
    totalInterestPaise,
    hasExposure43Bh,
    gaps: confirmedGaps,
    unresponsive: buyer.unresponsive,
  });

  return {
    buyer,policy,reference,residualInterestPaise,disputedPaise,
    futureInvoiceCount:register.length-buyerInvoices.length,
    asOf,
    bankRateBps,
    principal,
    invoiceCount: buyerInvoices.length,
    confirmedInvoiceCount: confirmedInvoices.length,
    unconfirmedInvoiceCount: unconfirmedCount,
    invoices: computations,
    totalPrincipalPaise,
    totalPaidPaise,
    outstandingPrincipalPaise,
    totalInterestPaise,
    totalDuePaise,
    maxDaysOverdue,
    earliestDueDate,
    nextFyEndDate: computeNextFyEnd(asOf),
    hasExposure43Bh,
    stage,
    stageLabel: stageMeta.label,
    stageAction: recommendation.headline,
    recommendation,
    priorityScore: priority.score,
    priorityFactors: priority.factors,
    priorityReason: priority.reason,
    gaps: allGaps,
    unverifiedNotes: Array.from(unverifiedSet),
  };
}

export function computeAllBuyerCases(
  buyers: Buyer[],
  invoices: Invoice[],
  payments: Payment[],
  profile: SupplierProfile,
  asOf: IsoDate,
  settings?: Partial<EngineSettings>,
): BuyerCaseResult[] {
  return buyers
    .map((buyer) => computeBuyerCase(buyer, invoices, payments, profile, asOf, settings))
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      if (b.totalDuePaise !== a.totalDuePaise) return b.totalDuePaise - a.totalDuePaise;
      return b.maxDaysOverdue - a.maxDaysOverdue;
    });
}
