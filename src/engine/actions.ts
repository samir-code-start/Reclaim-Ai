import { diffDaysUtc } from "./dates";
import type { ActionRecommendation, GapAlert, InvoiceComputation, IsoDate, Stage } from "./types";

export function recommendAction(params: {
  stage: Stage;
  outstandingPrincipalPaise: number;
  confirmedComputations: InvoiceComputation[];
  gaps: GapAlert[];
  hasExposure43Bh: boolean;
  unconfirmedCount: number;
  asOf: IsoDate;
  unresponsive?:boolean;
}): ActionRecommendation {
  const {stage:raw,outstandingPrincipalPaise,confirmedComputations,gaps,hasExposure43Bh,
    unconfirmedCount,asOf,unresponsive}=params;
  const flags:ActionRecommendation["flags"]=[];
  const reasons:string[]=[];
  if (unconfirmedCount) flags.push("UNCONFIRMED_PENDING");
  if (hasExposure43Bh) flags.push("TAX_EXPOSURE_43BH");
  if (gaps.some(g=>g.code==="MISSING_AGREED_DAYS")) flags.push("BLOCKED_AGREEMENT");
  if (gaps.some(g=>g.code==="MISSING_ACCEPTANCE_PROOF")) flags.push("MISSING_ACCEPTANCE_PROOF");
  if (confirmedComputations.some(i=>i.clock.value.disputed)) flags.push("DISPUTED");
  if (!outstandingPrincipalPaise) {
    return {stage:0,tone:"monitor",flags,
      headline:unconfirmedCount ? "Check unconfirmed invoices" : "No open principal",
      guidance:"No collection action. Review any earlier interest estimate separately."};
  }
  const recent=confirmedComputations.some(c=>c.payments.some(p=>{
    const days=diffDaysUtc(p.paidDate,asOf);
    return p.amountPaise>0 && days>=0 && days<=30;
  }));
  const stage=Math.max(0,raw-(recent?1:0)) as Stage;
  if (unresponsive && raw>0) reasons.push("Operator marked the buyer unresponsive. Verify contact history before escalating.");
  if (recent) {
    flags.push("RECENT_PAYMENT_30D");
    reasons.push("A recorded receipt within 30 days softens the response by one stage, down to monitoring.");
  }
  const count=confirmedComputations.filter(c=>c.rawStage>=2).length;
  if (count>=3) {
    flags.push("CONSOLIDATE_3PLUS");
    reasons.push(`Consolidate the ${count} open invoices at Stage 2 or higher for review.`);
  }
  if (flags.includes("DISPUTED")) reasons.push("Review disputed invoices separately.");
  if (flags.includes("BLOCKED_AGREEMENT")) reasons.push("Verify missing written terms.");
  if (flags.includes("MISSING_ACCEPTANCE_PROOF")) reasons.push("Check the acceptance evidence.");
  if (stage===4) reasons.push("The stage alone establishes no filing eligibility.");
  const headlines=["Monitor the account","Request a payment update","Confirm a payment date",
    "Request a firm payment schedule","Review a formal follow-up with the owner"];
  const tones=["monitor","soft","firm","urgent","escalate"] as const;
  return {
    stage,flags,tone:tones[stage],
    headline:(recent && raw ? "Soften follow-up · " : "")+headlines[stage],
    guidance:reasons.join(" ") || (stage ? "Verify amounts and recipient before manual handoff." : "No collection action."),
  };
}
