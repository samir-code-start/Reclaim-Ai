import {it,expect} from "vitest";
import {computeBuyerCase,computeSec16Interest} from "../src/engine";
import {buildSampleSeed} from "../src/lib/sample-seed";
import {buildDraftContext} from "../src/lib/draft-context";

it.each([["2026-12-09",11800000,0],["2026-12-10",9800000,1]] as const)(
  "applies invoice 001 receipt as of %s", (day,remaining,count)=>{
    const s=buildSampleSeed("2026-12-22");
    const c=computeBuyerCase(s.buyers[0]!,[s.invoices[0]!],s.payments,s.profile,day);
    const invoice=c.invoices[0]!;
    expect(c.outstandingPrincipalPaise).toBe(remaining);
    expect(invoice.payments).toHaveLength(count);
    expect(computeSec16Interest(11800000,[s.payments[0]!],invoice.clock.value,day).value.principalRemainingPaise).toBe(remaining);
    const draft=buildDraftContext(c,s.profile.name,"email","")!;
    expect(Boolean(draft.partialPaidFormatted)).toBe(Boolean(count));
    expect(Boolean(draft.lastPaymentDateDisplay)).toBe(Boolean(count));
  });
