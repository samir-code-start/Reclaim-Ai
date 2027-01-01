"""Hosted mode, RECLAIM_WEB=1, no credentials. Only loopback traffic."""
import sys
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    page = browser.new_page(viewport={"width":360, "height":800})
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base+"/") else r.abort())
    page.goto(base+"/")
    expect(page.get_by_role("link", name="Sign In").first).to_be_visible()
    expect(page.get_by_text("Download for Windows")).to_have_count(0)
    from theme_picker import choose_theme
    theme = page.get_by_role("button",name="Colour theme:")
    choose_theme(page,"Dark")
    page.reload()
    expect(theme).to_have_accessible_name("Colour theme: Dark")
    assert page.evaluate("getComputedStyle(document.documentElement).colorScheme") == "dark"
    page.goto(base+"/buyer/demo-b03")
    page.wait_for_url("**/login?auth=required**")
    expect(page.locator("button[type=submit]")).to_be_disabled()
    expect(page.get_by_text("Crestline Packaging Industries")).to_have_count(0)
    page.get_by_role("button",name="Try Demo").click()
    page.wait_for_url("**/dashboard")
    expect(page.locator('a[href="/buyer/demo-b03"]:visible').first).to_be_visible()
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    choose_theme(page,"Light")
    page.get_by_role("button",name="Exit demo").click()
    page.wait_for_url("**/login?auth=required**")
    expect(theme).to_have_accessible_name("Colour theme: Light")
    browser.close()
    print("Hosted entry, missing configuration, mobile themes and demo exit passed")
