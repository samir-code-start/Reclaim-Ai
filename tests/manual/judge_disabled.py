"""Public Try Demo remains available with the legacy judge flag off."""
import sys
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    page = browser.new_page()
    blocked = []
    def guard(route):
        url = route.request.url
        if url.startswith(base+"/") and "/api/" not in url:
            return route.continue_()
        blocked.append(route.request.method)
        route.abort()
    page.route("**/*", guard)
    page.goto(base+"/")
    page.get_by_role("button",name="Try Demo").click()
    page.wait_for_url("**/dashboard")
    expect(page.get_by_label("Guided example")).to_be_visible()
    page.get_by_role("button",name="Reset Demo",exact=True).click()
    expect(page.get_by_label("Guided example")).to_have_count(0)
    page.reload()
    expect(page.get_by_role("button",name="Load Sample Data").first).to_be_visible()
    assert not blocked, blocked
    browser.close()
    print("Public demo and reset passed with no API requests")
