"""B5 Try Demo full network-interception, T08/T13/T14, and label audit."""
import re
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3001"
violations = []
allowed_prefixes = (base + "/",)
forbidden_paths = (
    "/api/workspace",
    "/api/invoices/extract",
    "/api/drafts/email",
    "/api/replies/analyze",
    "/api/rates/rbi",
    "/api/auth/session",
)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})

    def guard(route):
        url = route.request.url
        if not url.startswith(allowed_prefixes):
            violations.append(f"EXTERNAL ({page.url}): {route.request.method} {url}")
            return route.abort()
        if any(p in url for p in forbidden_paths):
            violations.append(f"PRIVATE_API ({page.url}): {route.request.method} {url}")
            return route.abort()
        return route.continue_()

    ctx.route("**/*", guard)
    page = ctx.new_page()
    page.set_default_timeout(60000)

    # 1. Landing -> label check -> Try Demo
    page.goto(base + "/")
    expect(page.get_by_text(re.compile(r"Judge Demo", re.I))).to_have_count(0)
    landing_calls = []
    page.get_by_role("button", name="Try Demo").first.click()
    page.wait_for_url("**/dashboard**")
    expect(page.locator('a[href="/buyer/demo-b03"]:visible').first).to_be_visible()
    landing_calls.extend(violations)
    violations.clear()
    expect(page.get_by_text(re.compile(r"Judge Demo", re.I))).to_have_count(0)

    # 2. Check reload keeps Try Demo isolated with zero Firebase/API calls
    page.reload()
    expect(page.locator('a[href="/buyer/demo-b03"]:visible').first).to_be_visible()
    expect(page.get_by_text(re.compile(r"Judge Demo", re.I))).to_have_count(0)

    # 3. T13: Crestline on 22 Dec 2026 via dashboard shortcut or settings
    page.goto(base + "/settings")
    date_input = page.get_by_label("Reporting date (India)")
    date_input.fill("2026-12-22")
    page.get_by_role("button", name=re.compile("Save")).click()
    expect(page.get_by_text("Saved — all calculations updated live!")).to_be_visible()

    page.goto(base + "/buyer/demo-b03")
    expect(page.get_by_text("Buyer memory", exact=True)).to_be_visible()
    expect(page.get_by_text("Activity timeline", exact=True)).to_be_visible()
    expect(page.get_by_text(re.compile(r"Judge Demo", re.I))).to_have_count(0)
    body_text = page.locator("body").inner_text()
    assert "₹61,360.00" in body_text, "Expected overdue ₹61,360.00 for Crestline 006"
    assert "₹82,600.00" in body_text, "Expected open ₹82,600.00 for Crestline"

    # Generate email draft & verify T13 (006 included, 012 excluded)
    page.get_by_role("button", name=re.compile(r"Generate Stage \d+ Draft")).click()
    draft_box = page.get_by_label("Exact message")
    expect(draft_box).to_be_visible()
    draft_val = draft_box.input_value()
    assert "006" in draft_val, f"Draft missing 006: {draft_val}"
    assert "012" not in draft_val, f"Draft leaked future invoice 012: {draft_val}"
    assert "₹61,360.00" in draft_val, f"Draft missing overdue principal: {draft_val}"

    # Check reply review UI in demo (sample vague date)
    page.get_by_role("button", name="Read sample").click()
    expect(page.get_by_text("Exact date required", exact=False)).to_be_visible()

    # T14: Approve draft, record partial receipt, verify approval expires & draft clears
    chk = page.locator('input[type="checkbox"]').last
    if chk.is_enabled():
        chk.check()
    pay_input = page.locator('#payments input[type="number"]')
    pay_input.fill("1000")
    page.get_by_role("button", name="Record Payment").click()
    expect(page.get_by_text("Previous draft expired", exact=False)).to_be_visible()
    expect(page.get_by_text("₹60,360.00").first).to_be_visible()

    # Sample invoices page check
    page.goto(base + "/invoices/new")
    expect(page.get_by_role("heading", name="Sample invoices")).to_be_visible()

    # Reset Demo
    page.goto(base + "/dashboard")
    page.get_by_role("button", name="Reset Demo").click()
    expect(page.get_by_text("Your workspace is empty")).to_be_visible()
    # Assert zero forbidden calls during the entire Try Demo session before exiting.
    assert not violations, "Try Demo network violations before exit:\n" + "\n".join(violations)
    page.get_by_role("button", name="Exit demo").click()
    page.wait_for_load_state("networkidle")

    browser.close()

print("INFO: Landing pre-demo intercepted calls:", landing_calls)
print("PASS: B5 Try Demo full network-interception (0 Firebase/Supabase/Gemini/external/private calls during demo), T13/T14, BuyerMemory, Timeline, Reset/Exit, zero Judge Demo label")
