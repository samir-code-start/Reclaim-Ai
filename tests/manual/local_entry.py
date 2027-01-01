"""Run with a fresh local build. Only loopback requests are allowed."""
import re
import sys
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    ctx = browser.new_context()
    blocked = []
    def route(r):
        url = r.request.url
        if url.startswith(base+"/") and "/api/" not in url:
            return r.continue_()
        blocked.append(r.request.method)
        return r.abort()
    ctx.route("**/*",route)
    p = ctx.new_page()
    p.goto(base+"/")
    expect(p.get_by_role("button",name="Try Demo",exact=True).first).to_be_visible()
    expect(p.get_by_text(re.compile(r"sign in|sign up|judge|firebase",re.I))).to_have_count(0)
    p.get_by_role("link",name="Open Dashboard",exact=True).click()
    expect(p.get_by_text("Your workspace is empty")).to_be_visible()
    def add(page,name):
        page.get_by_role("button",name="Add Buyer",exact=True).click()
        page.get_by_placeholder("Buyer company name *").fill(name)
        page.get_by_role("button",name="Save Buyer").click()
        expect(page.get_by_role("link",name=name,exact=True).first).to_be_visible()
    add(p,"Local Synthetic")
    p.reload()
    expect(p.get_by_role("link",name="Local Synthetic",exact=True).first).to_be_visible()
    p.get_by_role("button",name="Try Demo").click()
    expect(p.get_by_role("link",name="Crestline Packaging Industries",exact=True).first).to_be_visible()
    expect(p.get_by_role("link",name="Local Synthetic",exact=True)).to_have_count(0)
    p.get_by_role("button",name="Reset Demo").click()
    expect(p.get_by_text("Your workspace is empty")).to_be_visible()
    p.get_by_role("button",name="Exit demo").click()
    expect(p.get_by_role("link",name="Local Synthetic",exact=True).first).to_be_visible()
    other=ctx.new_page()
    other.goto(base+"/dashboard")
    expect(other.get_by_role("link",name="Local Synthetic",exact=True).first).to_be_visible()
    add(p,"Second Synthetic")
    expect(other.get_by_role("alert").filter(has_text="another tab")).to_contain_text("another tab")
    other.reload()
    expect(other.get_by_role("link",name="Second Synthetic",exact=True).first).to_be_visible()
    p.goto(base+"/login")
    p.wait_for_url("**/dashboard")
    assert not blocked, blocked
    browser.close()
    print("Local entry, persistence, demo isolation, exit, concurrent change and old link passed")
