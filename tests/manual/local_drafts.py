"""Local synthetic records only. Do not open handoffs."""
import re
import sys
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    p = browser.new_page()
    p.set_default_timeout(12000)
    blocked=[]
    def local(r):
        if r.request.url.startswith(base + "/") and "/api/" not in r.request.url:
            return r.continue_()
        blocked.append(r.request.method)
        r.abort()
    p.route("**/*",local)
    p.goto(base+"/settings")
    p.get_by_text("Supplier Name",exact=True).locator("..").locator("input").fill("Synthetic Supplier")
    p.get_by_label("Reporting date (India)").fill("2026-12-22")
    p.get_by_role("button",name="Save & Recalculate").click()
    expect(p.get_by_text("Saved — all calculations",exact=False)).to_be_visible()
    p.goto(base+"/invoices/new")
    csv = b"buyer_name,invoice_number,invoice_date,amount_rupees,buyer_email,buyer_phone,acceptance_date,has_written_agreement\nSynthetic,AX,2026-09-01,1000,recipient@synthetic.test,12025550123,2026-09-01,no"
    p.locator('input[accept*=".csv"]').set_input_files({"name":"demo.csv","mimeType":"text/csv","buffer":csv})
    p.get_by_role("button",name="Confirm 1 new").click()
    expect(p.get_by_text("Imported 1",exact=False)).to_be_visible()
    p.goto(base+"/dashboard")
    p.get_by_role("link",name="Synthetic",exact=True).first.click()
    for channel,action in [("Email","Open email app"),("WhatsApp","Open WhatsApp")]:
        p.get_by_role("button",name=channel,exact=True).click()
        p.get_by_role("button",name=re.compile("Generate Stage")).click()
        review=p.get_by_role("checkbox",name=re.compile("I reviewed"))
        button=p.get_by_role("button",name=action,exact=True)
        expect(button).to_be_disabled()
        review.check()
        expect(button).to_be_enabled()
        p.locator('input[placeholder="0"]').fill("100" if channel=="Email" else "101")
        p.get_by_role("button",name="Record Payment",exact=True).click()
        expect(button).to_have_count(0)
        expect(p.get_by_title("Reverse payment")).to_have_count(1 if channel=="Email" else 2)
    p.reload()
    expect(p.get_by_title("Reverse payment")).to_have_count(2)
    assert not blocked,blocked
    print("Both local draft approvals expired on payment, both receipts survived reload, no API calls")
    browser.close()
