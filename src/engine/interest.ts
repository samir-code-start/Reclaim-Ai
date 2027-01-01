import {
  DAYS_IN_YEAR,
  SEC16_ANNUAL_RATE_BPS,
  SEC16_MULTIPLIER,
} from "./constants";
import { addDaysUtc, addMonthsClamped, diffDaysUtc, isValidIsoDate } from "./dates";
import { allocationBasis, calendarBasis, referenceBasis } from "./policy";
import { addPaise } from "./eligibility";
import type {
  Calc,
  InterestPeriodBreakdown,
  InvoiceClockResult,
  InvoiceInterestResult,
  IsoDate,
  Payment,
} from "./types";

/**
 * Half-up integer division for non-negative BigInt numerator & positive denominator.
 */
export function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (2n * denominator);
}

const MAX_SAFE_PAISE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

function toSafePaise(value: bigint): number {
  if (value < 0n || value > MAX_SAFE_PAISE_BIGINT) {
    throw new RangeError(
      `Paise value exceeds safe integer range (MAX_SAFE_INTEGER): ${value.toString()}`,
    );
  }
  return Number(value);
}

const monthly = 120000n;
const limit = 60;
// Common exact denominator for 0..60 compounded rests and a prorated tail.
// Reference row amounts are differences of rounded cumulative interest. The
// schedule reconciles to the invoice without feeding displayed rounding back in.
const scale = monthly ** BigInt(limit+1) * 30n;

export function computeSec16Interest(
  principalPaise:number, payments:Payment[], clock:InvoiceClockResult, asOf:IsoDate,
  annualRateBps:number=SEC16_ANNUAL_RATE_BPS, basis:"calendar"|"reference"="calendar",
):Calc<InvoiceInterestResult> {
  const reference=basis==="reference";
  const rate=BigInt(annualRateBps);
  if (!Number.isSafeInteger(annualRateBps) || rate<0n) throw RangeError("Invalid rate");
  const bankRateBps=annualRateBps/SEC16_MULTIPLIER;
  const monthlyRateDisplay=((annualRateBps/100)/12).toFixed(4)+"%";
  const periods:InterestPeriodBreakdown[]=[];
  let remaining=addPaise(0,principalPaise);
  let totalPaidPaise=0;
  let accrued=0n;
  let fullMonths=0, partialDays=0, capped=false;
  let exactAccrued=0n;
  let start=clock.interestStartDate;

  function segment(end:IsoDate) {
    if (clock.blocked || end<start || !remaining) return;
    let balance=BigInt(remaining);
    let exact=balance*scale;
    let from=start;
    let rests=0;
    function append(to:IsoDate,full:boolean) {
      const days=diffDaysUtc(from,to)+1;
      let interest:bigint;
      if (reference) {
        const increment=full ? exact*rate/monthly : exact*rate*BigInt(days)/(monthly*30n);
        exact+=increment;
        exactAccrued+=increment;
        interest=divRoundHalfUp(exactAccrued,scale)-accrued;
      } else {
        interest=full ? divRoundHalfUp(balance*rate,monthly)
          : divRoundHalfUp(balance*rate*BigInt(days),10000n*BigInt(DAYS_IN_YEAR));
      }
      periods.push({from,to,days,kind:full?"full_month_compound":"partial_month_simple",
        openingPaise:toSafePaise(balance),interestPaise:toSafePaise(interest),
        closingPaise:toSafePaise(balance+interest)});
      accrued+=interest;
      balance+=interest;
      if (full) { rests++; fullMonths++; }
      else partialDays+=days;
      from=addDaysUtc(to,1);
    }
    while (from.length===10 && from<=end) {
      if (reference && rests===limit) { capped=true; break; }
      // Preserve the app's tested first anniversary boundary. Subsequent rows
      // begin the day after the prior row, so both endpoints are inclusive.
      const to=reference ? addDaysUtc(from,29) : addMonthsClamped(start,rests+1);
      if (to>end || to.length!==10) { append(end,false); break; }
      append(to,true);
    }
  }

  const receipts=new Map<string,number>();
  for (const p of payments) {
    if (p.paidDate>asOf || !isValidIsoDate(p.paidDate) || !p.amountPaise ||
        !["manual","confirmed","sample"].includes(p.provenance)) continue;
    receipts.set(p.paidDate, addPaise(receipts.get(p.paidDate)??0,p.amountPaise));
  }
  for (const date of [...receipts.keys()].sort()) {
    segment(date);
    const amount=receipts.get(date)!;
    totalPaidPaise=addPaise(totalPaidPaise,amount);
    remaining=Math.max(0,remaining-amount);
    if (date>=start) start=addDaysUtc(date,1);
  }
  segment(asOf);

  const interestPaise=toSafePaise(accrued);
  const description=reference ? referenceBasis : calendarBasis;
  const rateLabel=(bankRateBps/100).toFixed(2)+"%";
  const notes=["UNVERIFIED · "+rateLabel+" bank rate. "+allocationBasis,description];
  if (capped) notes.push("Reference truncated at 1,800 days in at least one segment.");
  return {
    value:{principalRemainingPaise:remaining,totalPaidPaise,interestPaise,
      totalDuePaise:addPaise(remaining,interestPaise),annualRateBps,monthlyRateDisplay,
      fullMonths,partialDays,periods,capped},
    formula:clock.blocked ? clock.blockReason ?? "Review required" :
      `3 × ${rateLabel} = ${(annualRateBps/100).toFixed(2)}% p.a. · ${monthlyRateDisplay} per ${reference?"30 days":"month"} · ${fullMonths} rests + ${partialDays} prorated days across dated segments`+
      (remaining===0 ? ". Principal settled. Review earlier estimates separately." : ""),
    inputs:{principalPaise,totalPaidPaise,principalRemainingPaise:remaining,daysOverdue:clock.daysOverdue,
      bankRateBps,annualRateBps,asOf,basis,interestStartDate:clock.blocked?null:clock.interestStartDate,fullMonths,partialDays},
    unverifiedNotes:notes,
  };
}
