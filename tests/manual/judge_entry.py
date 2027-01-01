"""Run against a fresh credential-free local server."""
import re
import sys
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    page = browser.new_page()
    page.set_default_timeout(90000)
    base = sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:3100"
    writes = []
    page.on("request", lambda req: writes.append(req.method) if any(path in req.url for path in ["/rest/v1/reclaim_workspaces", "/api/workspace", "/rpc/reclaim_ledger"]) else None)
    page.goto(base + "/")
    page.get_by_role("button", name=re.compile("Try Demo")).wait_for()
    page.evaluate("sessionStorage.setItem('reclaim-local-judge','legacy-data')")
    page.on("request", lambda req: writes.append(req.method) if "/api/" in req.url or not req.url.startswith(base + "/") else None)
    page.get_by_role("button", name=re.compile("Try Demo")).click()
    page.wait_for_url("**/dashboard**")
    empty = page.get_by_text("Your workspace is empty", exact=True)
    buyer = page.locator('a[href="/buyer/demo-b03"]:visible').first
    buyer.wait_for()
    page.reload()
    buyer.wait_for()
    page.get_by_role("button",name="Reset Demo",exact=True).click()
    expect(empty).to_be_visible()
    page.reload()
    expect(empty).to_be_visible(timeout=30000)
    page.goto(base + "/invoices/new")
    expect(page.get_by_role("heading",name="Sample invoices")).to_be_visible()
    expect(page.locator('input[type="file"]')).to_have_count(0)
    page.get_by_role("button",name=re.compile("Add for review")).first.click()
    page.wait_for_url("**/buyer/demo-b01")
    page.get_by_role("button",name=re.compile("Confirm")).first.click()
    expect(page.get_by_role("button",name="Record Payment",exact=True)).to_be_enabled()
    page.goto(base+"/settings")
    expect(page.locator('input[type="email"]')).to_have_attribute("readonly","")
    assert not writes, writes
    page.get_by_role("button",name="Exit demo").click()
    page.wait_for_url("**/dashboard")
    expect(page.get_by_role("button",name="Try Demo")).to_be_visible()
    assert page.evaluate("sessionStorage.getItem('reclaim-synthetic-v1')") is None
    assert page.evaluate("sessionStorage.getItem('reclaim-local-judge')") == "legacy-data"
    for path in ["workspace","drafts/email","invoices/extract"]:
        assert page.request.post(base + "/api/" + path, data={}).status == 401
    print("Try Demo loaded samples, retained them on refresh and reset without private API access.")
    browser.close()
