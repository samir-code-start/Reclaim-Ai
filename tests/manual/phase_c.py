"""Run on the isolated no-credentials build. Never open a handoff."""
import re
import sys
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    p = browser.new_page(viewport={"width":360,"height":840})
    p.set_default_timeout(10000)
    errors = []
    p.on("pageerror",lambda exc: errors.append(str(exc)))
    p.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base+"/") and "/api/" not in r.request.url else r.abort())
    def button(name):
        return p.get_by_role("button",name=name,exact=True)
    p.goto(base+"/invoices/new")
    button("Fields").click()
    p.get_by_placeholder("Enter buyer company name").fill("Review Synthetic")
    p.get_by_placeholder("INV-2026-101").fill("HOLD-1")
    p.get_by_placeholder("150000.00").fill("1850")
    p.locator('input[type=date]').first.fill("2026-08-01")
    button("Document").click()
    button("Fields").click()
    expect(p.get_by_placeholder("150000.00")).to_have_value("1850")
    for width in [360,768,1024,1440]:
        p.set_viewport_size({"width":width,"height":840})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
    button("Save as Unconfirmed (Hold)").click()
    expect(p.locator("#case-summary")).to_contain_text("Held separately ₹1,850.00")
    p.get_by_role("link",name="Correct invoice",exact=True).click()
    expect(p.get_by_placeholder("150000.00")).to_have_value("1850.00")
    p.get_by_placeholder("150000.00").fill("1950")
    button("Save as Unconfirmed (Hold)").click()
    expect(p.locator("#case-summary")).to_contain_text("Superseded")
    p.reload()
    expect(p.locator("#case-summary")).to_contain_text("Held separately ₹1,950.00")
    p.once("dialog",lambda d:d.accept())
    button("Reject hold").click()
    expect(p.locator("#case-summary")).to_contain_text("Rejected")
    expect(p.locator("#case-summary")).to_contain_text("Held separately ₹0.00")
    expect(p.locator("#follow-up")).not_to_contain_text("HOLD-1")
    p.goto(base+"/invoices/new")
    p.get_by_placeholder("INV-2026-101").fill("HOLD-2")
    p.get_by_label("Buyer",exact=True).select_option(index=0)
    p.get_by_placeholder("150000.00").fill("100")
    p.locator('input[type=date]').first.fill("2026-08-01")
    button("Save as Unconfirmed (Hold)").click()
    p.get_by_role("link",name="Correct invoice",exact=True).click()
    p.get_by_placeholder("150000.00").fill("250")
    button("Confirm & Run Engine").click()
    expect(p.locator("#case-summary")).to_contain_text("Overdue principal ₹250.00")
    expect(p.locator("#follow-up")).not_to_contain_text("HOLD-1")
    button("Try Demo").click()
    p.wait_for_url("**/dashboard")
    p.evaluate("""() => {
        const key='reclaim-synthetic-v1',s=JSON.parse(sessionStorage.getItem(key));
        s.settings.asOfOverride='2026-12-22';
        sessionStorage.setItem(key,JSON.stringify(s));
    }""")
    p.reload()
    p.get_by_role("button",name="Quick view Crestline Packaging Industries").click()
    p.get_by_role("link",name="Open full case").click()
    p.wait_for_url("**/buyer/demo-b03")
    summary = p.locator("#case-summary")
    for text in ["₹61,360.00","Within terms","₹21,240.00","/006","/012"]:
        expect(summary).to_contain_text(text)
    p.emulate_media(media="print")
    expect(summary).to_be_visible()
    expect(p.locator("#follow-up")).not_to_be_visible()
    assert p.pdf().startswith(b"%PDF")
    p.emulate_media(media="screen")
    scope = p.locator("#follow-up")
    expect(scope).to_contain_text("Excluded · Within terms")
    generate = p.get_by_role("button",name=re.compile("Generate Stage"))
    review = p.get_by_role("checkbox",name=re.compile("I reviewed"))
    for channel in ["Email","WhatsApp"]:
        button(channel).click()
        generate.click()
        body = p.get_by_label("Exact message").input_value()
        assert "/006" in body and "61,360.00" in body and "/012" not in body
        review.check()
        expect(p.get_by_text("Demo review complete",exact=True)).to_be_visible()
    p.locator("#payments select").select_option(label="RCL/26-27/006")
    amount = p.get_by_placeholder("0",exact=True)
    amount.fill("1000")
    button("Record Payment").click()
    expect(scope).to_contain_text("Previous draft expired")
    expect(summary).to_contain_text("₹60,360.00")
    expect(p.locator("#payments")).to_contain_text("₹60,360.00 remaining")
    amount.fill("1000")
    button("Record Payment").click()
    expect(p.locator("#payments")).to_contain_text("similar receipt")
    p.locator("#payments input[type=date]").fill("2026-12-23")
    button("Record Payment").click()
    assert p.locator("#payments input[type=date]").evaluate("e=>e.validity.rangeOverflow")
    expect(summary).to_contain_text("₹60,360.00")
    for channel in ["Email","WhatsApp"]:
        button(channel).click()
        generate.click()
        body = p.get_by_label("Exact message").input_value()
        assert "60,360.00" in body and "/012" not in body
        expect(review).not_to_be_checked()
    review.check()
    button("Email").click()
    expect(review).to_have_count(0)
    generate.click()
    review.check()
    p.get_by_label("Email style").select_option("formal")
    expect(review).to_have_count(0)
    expect(scope).to_contain_text("Previous draft expired")
    for day,expected in [("2026-12-09","₹1,18,000.00"),("2026-12-10","₹98,000.00")]:
        p.evaluate("""day => {
            const k='reclaim-synthetic-v1',s=JSON.parse(sessionStorage.getItem(k));
            s.settings.asOfOverride=day;
            s.facts=['pending','rejected','confirmed'].map((review,index)=>({
              id:'m'+index,buyerId:'demo-b01',invoiceId:'demo-inv-001',kind:'promise',
              value:'₹50,000',source:review+'-reply',review,businessDate:'2026-12-01'
            }));
            sessionStorage.setItem(k,JSON.stringify(s));
        }""",day)
        p.goto(base+"/buyer/demo-b01")
        expect(summary.locator("article").filter(has_text="/001")).to_contain_text(expected)
        expect(summary).to_contain_text("pending-reply")
        expect(summary).to_contain_text("confirmed-reply")
        expect(summary).not_to_contain_text("rejected-reply")
        generate.click()
        body = p.get_by_label("Exact message").input_value()
        assert "₹50,000" not in body and "-reply" not in body
    assert not errors,errors
    browser.close()
    print("Mobile field retention, held corrections, rejection, print, mixed balances, receipt checks and regenerated drafts passed")
