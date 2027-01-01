"""Local production demo only. Never open a generated link or use a connected server."""
import re
import sys
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    p = browser.new_page()
    p.set_default_timeout(10000)
    p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/")
            and "/api/rates/rbi" not in r.request.url else r.abort())
    assert not p.request.get(base + "/api/auth/session").json()["configured"]
    assert p.request.get(base + "/api/invoices/extract").status == 401
    p.goto(base + "/")
    p.get_by_role("button", name=re.compile("Try Demo")).first.click()
    p.wait_for_url("**/dashboard**")
    p.wait_for_function("JSON.parse(sessionStorage.getItem('reclaim-synthetic-v1')).sampleLoaded")
    p.evaluate("""() => {
        const k='reclaim-synthetic-v1', s=JSON.parse(sessionStorage.getItem(k));
        s.settings.asOfOverride='2026-12-22';
        sessionStorage.setItem(k,JSON.stringify(s));
    }""")
    p.goto(base + "/buyer/demo-b03")
    with p.expect_download() as down:
        p.get_by_role("button", name=re.compile("MSEFC Summary")).click()
    summary = down.value.path().read_text(encoding="utf-8")
    assert "₹61,360.00" in summary and "Total Claim Amount" not in summary
    assert "/012" not in summary.split("## Account statement")[0]
    links = p.locator('a[href^="mailto:"],a[href^="https://wa.me/"]')
    review = p.get_by_role("checkbox", name=re.compile("I reviewed"))
    generate = p.get_by_role("button", name=re.compile("Generate Stage"))
    for channel in ["Email", "WhatsApp"]:
        p.get_by_role("button", name=channel, exact=True).click()
        generate.click()
        body = p.locator("textarea").input_value()
        assert "006" in body and "₹61,360.00" in body
        assert not re.search("012|interest|61,864|82,600", body, re.I)
        expect(links).to_have_count(0)
        review.check()
        expect(p.get_by_text("Demo review complete",exact=True)).to_be_visible()
        expect(links).to_have_count(0)
    p.evaluate("""() => {
        const k='reclaim-synthetic-v1', s=JSON.parse(sessionStorage.getItem(k));
        const buyer=s.buyers.find(b=>b.id==='demo-b03');
        buyer.email='accounts@example.invalid';
        buyer.phone='';
        sessionStorage.setItem(k,JSON.stringify(s));
    }""")
    p.reload()
    for channel in ["Email", "WhatsApp"]:
        p.get_by_role("button", name=channel, exact=True).click()
        generate.click()
        expect(review).to_be_disabled()
        expect(links).to_have_count(0)
    print("Mixed account, case export, manual review and invalid recipients passed")
    browser.close()
