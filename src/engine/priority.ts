import {
  AGE_CAP_DAYS,
  INTEREST_REF_PAISE,
  OUTSTANDING_REF_PAISE,
  W_AGE,
  W_EXPOSURE,
  W_GAP_OR_RISK,
  W_INTEREST,
  W_OUTSTANDING,
} from "./constants";
import { addPaise } from "./eligibility";
import type { BuyerCaseResult, GapAlert, PriorityFactor } from "./types";

export interface PriorityResult {
  score: number;
  factors: PriorityFactor[];
  reason: string;
}

export function scoreBuyer(params: {
  outstandingPaise: number;
  maxDaysOverdue: number;
  totalInterestPaise: number;
  hasExposure43Bh: boolean;
  gaps: GapAlert[];
  unresponsive?: boolean;
}): PriorityResult {
  const { outstandingPaise, maxDaysOverdue, totalInterestPaise, hasExposure43Bh, gaps, unresponsive } =
    params;

  if (outstandingPaise <= 0 || maxDaysOverdue <= 0) {
    return {
      score: 0,
      factors: [
        { key: "outstanding", label: "Outstanding", score: 0, maxScore: W_OUTSTANDING, detail: "No overdue balance" },
        { key: "age", label: "Overdue age", score: 0, maxScore: W_AGE, detail: "0 days overdue" },
        { key: "interest", label: "Interest", score: 0, maxScore: W_INTEREST, detail: "₹0 accruing" },
        { key: "exposure", label: "43B(h) flag", score: 0, maxScore: W_EXPOSURE, detail: "Not triggered" },
        { key: "gap_or_risk", label: "Risk / gaps", score: 0, maxScore: W_GAP_OR_RISK, detail: "Up to date" },
      ],
      reason: outstandingPaise <= 0 ? "Fully settled" : "Not due yet — monitor clock",
    };
  }

  const outstandingScore = Math.round(
    Math.min(1, outstandingPaise / OUTSTANDING_REF_PAISE) * W_OUTSTANDING,
  );
  const ageScore = Math.round(Math.min(1, maxDaysOverdue / AGE_CAP_DAYS) * W_AGE);
  const interestScore = Math.round(Math.min(1, totalInterestPaise / INTEREST_REF_PAISE) * W_INTEREST);
  const exposureScore = hasExposure43Bh ? W_EXPOSURE : 0;

  const warnOrBlockCount = gaps.filter((g) => g.severity === "warn" || g.severity === "block").length;
  const riskRaw = unresponsive ? W_GAP_OR_RISK : Math.min(W_GAP_OR_RISK, warnOrBlockCount * 4);
  const riskScore = Math.round(riskRaw);

  const score = Math.min(100, outstandingScore + ageScore + interestScore + exposureScore + riskScore);

  const factors: PriorityFactor[] = [
    {
      key: "outstanding",
      label: "Outstanding",
      score: outstandingScore,
      maxScore: W_OUTSTANDING,
      detail: `₹${(outstandingPaise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`,
    },
    {
      key: "age",
      label: "Overdue age",
      score: ageScore,
      maxScore: W_AGE,
      detail: `${maxDaysOverdue}d overdue`,
    },
    {
      key: "interest",
      label: "Interest",
      score: interestScore,
      maxScore: W_INTEREST,
      detail: `₹${(totalInterestPaise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`,
    },
    {
      key: "exposure",
      label: "43B(h) flag",
      score: exposureScore,
      maxScore: W_EXPOSURE,
      detail: hasExposure43Bh ? "Active flag" : "Not flagged",
    },
    {
      key: "gap_or_risk",
      label: "Risk / gaps",
      score: riskScore,
      maxScore: W_GAP_OR_RISK,
      detail: unresponsive
        ? "Buyer unresponsive"
        : warnOrBlockCount > 0
          ? `${warnOrBlockCount} evidence gap(s)`
          : gaps.length ? "Review evidence notes" : "No flagged gaps",
    },
  ];

  const topReasonParts: string[] = [];
  topReasonParts.push(`${maxDaysOverdue}d overdue`);
  if (hasExposure43Bh) topReasonParts.push("43B(h) flag");
  if (unresponsive) topReasonParts.push("unresponsive");
  else if (warnOrBlockCount > 0) topReasonParts.push(`${warnOrBlockCount} gap(s)`);

  return {
    score,
    factors,
    reason: topReasonParts.join(" · "),
  };
}

/** Worklist order is unchanged. The two comparisons never re-order the caller's cases. */
export function compareRankings(cases:BuyerCaseResult[]) {
  const balances=cases.filter(c=>c.principal.open>0).sort((a,b)=>
    b.principal.open-a.principal.open || a.buyer.name.localeCompare(b.buyer.name,"en"));
  const largest=balances[0]?.principal.open ?? 0;
  const accrued=cases.reduce((sum,c)=>addPaise(sum,c.reference.interestPaise),0);
  const rows=cases.map((c,index)=>{
    const amount=largest ? 40*c.principal.open/largest : 0;
    const age=30*Math.min(c.reference.maxDaysOverdue,180)/180;
    const interest=accrued ? 20*c.reference.interestPaise/accrued : 0;
    const exposure=c.reference.hasExposure ? 10 : 0;
    const referenceScore=Math.round(Math.min(100,amount+age+interest+exposure)*10)/10;
    const retained=c.invoices.filter(i=>i.invoice.status==="confirmed" &&
      (i.clock.value.daysOverdue>0 || i.clock.value.blocked || i.interest.value.principalRemainingPaise===0));
    const withoutWithinScore=scoreBuyer({
      outstandingPaise:c.principal.open-c.principal.withinTerms,
      maxDaysOverdue:c.maxDaysOverdue,totalInterestPaise:c.totalInterestPaise,
      hasExposure43Bh:c.hasExposure43Bh,gaps:retained.flatMap(i=>i.gaps),unresponsive:c.buyer.unresponsive,
    }).score;
    return {id:c.buyer.id,name:c.buyer.name,open:c.principal.open,rank:index+1,score:c.priorityScore,
      withoutWithinScore,referenceScore,amount,age,interest,exposure};
  });
  rows.sort((a,b)=>b.referenceScore-a.referenceScore || b.open-a.open ||
    a.name.localeCompare(b.name,"en") || a.id.localeCompare(b.id,"en"));
  return {rows,largest,accrued,balances:balances.slice(0,15)};
}
