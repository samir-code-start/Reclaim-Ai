"""Synthetic, credential-free localhost build. No external drafts or live rates."""
import re
import sys
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    p = browser.new_page()
    p.set_default_timeout(15000)
    p.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base+"/")
            and "/api/rates/rbi" not in route.request.url else route.abort())
    assert not p.request.get(base+"/api/auth/session").json()["configured"]
    p.clock.install(time=datetime(2026,12,7,18,29,tzinfo=timezone.utc))
    p.goto(base+"/")
    p.get_by_role("button",name=re.compile("Try Demo")).first.click()
    p.wait_for_url("**/dashboard**")
    expect(p.get_by_text("As of 7 Dec 2026 (IST)")).to_be_visible()
    p.clock.fast_forward(65000)
    expect(p.get_by_text("As of 8 Dec 2026 (IST)")).to_be_visible()
    p.goto(base+"/settings")
    p.get_by_label("Reporting date (India)").fill("2026-12-08")
    p.get_by_label("Bank rate percent").fill("6.50")
    p.get_by_label("Rate effective date",exact=False).fill("2026-08-01")
    p.get_by_role("button",name="Save & Recalculate").click()
    expect(p.get_by_text("Saved — all calculations",exact=False)).to_be_visible()
    p.goto(base+"/dashboard")
    p.clock.fast_forward(86400000)
    expect(p.get_by_text("As of 8 Dec 2026 (IST)")).to_be_visible()
    p.get_by_text("Compare priority methods",exact=False).click()
    expect(p.get_by_text("Largest open balances")).to_be_visible()
    for width in [360,768,1024,1440]:
        p.set_viewport_size({"width":width,"height":900})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
    p.evaluate("""() => {
      const k="reclaim-synthetic-v1",s=JSON.parse(sessionStorage.getItem(k));
      if(s.settings.rate.source!=="manual" || s.settings.rate.effectiveDate!=="2026-08-01") throw Error("lost provenance");
      const b=s.buyers[0];
      s.buyers=[{...b,unresponsive:false}];
      s.invoices=[["041","2026-07-19",980000],["058","2026-08-20",420000],["079","2026-09-25",180000]]
        .map(([id,date,value])=>({...s.invoices[0],id,buyerId:b.id,invoiceNumber:"PPW/26-27/"+id,
         invoiceDate:date,deliveryDate:null,acceptanceDate:date,principalPaise:value*100,hasWrittenAgreement:false,
         agreedCreditDays:null,fieldQuotes:{}}));
      s.payments=[];
      sessionStorage.setItem(k,JSON.stringify(s));
    }""")
    p.goto(base+"/buyer/demo-b01")
    p.get_by_text("Review calculation assumptions",exact=False).click()
    expect(p.get_by_text(re.compile("Reference.*70,218.67")).first).to_be_visible()
    expect(p.get_by_role("button",name="Generate Stage 4 Draft")).to_be_enabled()
    comparison=p.locator("details").filter(has_text="Compare the terms clock").last
    comparison.locator("summary").first.click()
    for phrase in ["10 Oct 2026","9 Nov 2026","10 Nov 2026","2,827.50","2026-11-10","2026-12-08"]:
        expect(comparison).to_contain_text(phrase)
    for width in [360,768,1024,1440]:
        p.set_viewport_size({"width":width,"height":900})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
    p.locator("form select").first.select_option("058")
    p.locator('input[placeholder="0"]').fill("200000")
    p.get_by_role("button",name="Record Payment",exact=True).click()
    expect(p.get_by_text(re.compile("Reference.*70,218.67")).first).to_be_visible()
    expect(p.get_by_text("Raw Stage 4",exact=True).first).to_be_visible()
    p.get_by_role("button",name="Generate Stage 3 Draft").click()
    body=p.locator("textarea").input_value()
    assert "13,80,000" in body and "2,00,000" in body and "interest" not in body
    for invoice in ["041","058","079"]:
        p.locator("form select").first.select_option(invoice)
        p.get_by_role("button",name="Use full balance").click()
        p.get_by_role("button",name="Record Payment",exact=True).click()
    expect(p.get_by_role("button",name="Monitor · No collection draft")).to_be_disabled()
    expect(p.get_by_text("on settled principal",exact=False).first).to_be_visible()
    expect(p.get_by_role("checkbox",name=re.compile("I reviewed"))).to_have_count(0)
    print("IST rollover, override, manual rate, rankings, PPW estimates, four case widths, Stage 3 and settlement passed")
    browser.close()
