import {it,expect} from "vitest";
import {computeAllBuyerCases} from "../src/engine";
import {buildSampleSeed} from "../src/lib/sample-seed";
import {buildDraftContext} from "../src/lib/draft-context";
import {buildPlaceholderMap,checkRenderedDraft,fillPlaceholders} from "../src/lib/guards";
import {buildFallbackTemplate} from "../src/lib/templates";
import {renderPrincipalDraft} from "../src/lib/templates";
import {matchesPrincipalDraft} from "../src/lib/handoff";

const day="2026-12-22";
const s=buildSampleSeed(day);
it("accepts the verified late-stage template after the last receipt is reversed",()=>{
  const c=computeAllBuyerCases(s.buyers,s.invoices,[],s.profile,day).find(c=>c.buyer.id==="demo-b03")!;
  const request={...buildDraftContext(c,s.profile.name,"email","")!,stage:4 as const};
  const draft=renderPrincipalDraft(request);
  expect(draft.guard.passed).toBe(true);
  expect(matchesPrincipalDraft(request,draft)).toBe(true);
  expect(matchesPrincipalDraft(request,{...draft,body:draft.body+" ₹900"})).toBe(false);
});
for(const c of computeAllBuyerCases(s.buyers,s.invoices,s.payments,s.profile,day)) {
  for(const channel of ["email","whatsapp"] as const) {
    const request=buildDraftContext(c,s.profile.name,channel,"");
    if(!request) continue;
    it(`checks ${channel} for ${c.buyer.id} without treating invoice IDs as dates`,()=>{
      const tpl=buildFallbackTemplate(request);
      const map=buildPlaceholderMap(request);
      const text=fillPlaceholders(tpl.subject+"\n"+tpl.templateBody,map);
      expect(checkRenderedDraft(text,map,tpl.templateBody).unverifiedTokens).toEqual([]);
      for(const extra of ["₹777777.11","31/12/2031","RCL/26-27/999"]) {
        expect(checkRenderedDraft(text+" "+extra,map).passed).toBe(false);
      }
    });
  }
}
