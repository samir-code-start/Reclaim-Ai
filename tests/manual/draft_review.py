"""Run against the credential-free local demo with Python Playwright. Never open handoff links."""
import re
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    page = browser.new_page()
    page.set_default_timeout(30000)
    url = "http://127.0.0.1:3100"
    page.goto(url + "/")
    page.get_by_role("button", name=re.compile("Try Demo")).first.click()
    page.wait_for_url("**/dashboard**")
    page.wait_for_function("sessionStorage.getItem('reclaim-synthetic-v1') && JSON.parse(sessionStorage.getItem('reclaim-synthetic-v1')).sampleLoaded")
    page.evaluate("""() => {
        const k='reclaim-synthetic-v1', s=JSON.parse(sessionStorage.getItem(k));
        s.settings.asOfOverride='2026-12-22';
        s.invoices.find(i=>i.id==='demo-inv-006').invoiceNumber='INVABC';
        sessionStorage.setItem(k,JSON.stringify(s));
    }""")
    page.goto(url + "/buyer/demo-b03")
    assert page.locator('form input[type="date"]').first.input_value() == "2026-12-22"
    links = page.locator('a[href^="mailto:"],a[href^="https://wa.me/"]')
    for channel in ["Email", "WhatsApp"]:
        page.get_by_role("button", name=channel, exact=True).click()
        page.get_by_role("button", name=re.compile("Generate Stage")).click()
        page.get_by_role("checkbox", name=re.compile("I reviewed")).check()
        expect(page.get_by_text("Demo review complete",exact=True)).to_be_visible()
        assert links.count() == 0
        page.locator('input[placeholder="0"]').fill("100" if channel == "Email" else "101")
        page.get_by_role("button", name="Record Payment", exact=True).click()
        page.wait_for_function("""() => document.querySelector('input[placeholder="0"]').value === ''""")
        expect(page.get_by_text("Demo review complete",exact=True)).to_have_count(0)
        assert links.count() == 0, channel + " approval survived payment"
    browser.close()
    print("Both demo approvals expired after payment")

