"""Internal walkthrough against an isolated, credential-free production build."""
import re
import sys
from theme_picker import choose_theme
from time import monotonic
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    p = browser.new_page(viewport={"width":1440, "height":900})
    p.set_default_timeout(8000)
    errors = []
    p.on("pageerror", lambda exc: errors.append(str(exc)))
    p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base+"/") and "/api/" not in r.request.url else r.abort())
    start = monotonic()
    p.goto(base+"/")
    expect(p.get_by_role("button",name="Try Demo")).to_be_visible()
    p.get_by_role("button",name="Try Demo").click()
    p.wait_for_url("**/dashboard")
    row = p.locator("article.priority-row").filter(has_text="Crestline Packaging Industries")
    expect(row).to_contain_text("Why this rank")
    expect(row).to_contain_text("days overdue")
    quick = row.get_by_role("button",name=re.compile("Quick view"))
    quick.click()
    dialog = p.get_by_role("dialog")
    expect(dialog).to_contain_text("Supporting invoices")
    expect(dialog).to_contain_text("Overdue principal")
    expect(dialog).to_contain_text("/006")
    elapsed = monotonic()-start
    print("Internal walkthrough to evidence %.2fs" % elapsed,flush=True)
    assert elapsed < 60
    p.keyboard.press("Escape")
    p.evaluate("""() => {
      const k='reclaim-synthetic-v1', s=JSON.parse(sessionStorage.getItem(k));
      s.settings.asOfOverride='2026-12-22';
      sessionStorage.setItem(k,JSON.stringify(s));
    }""")
    p.reload()
    expect(p.get_by_text("As of 22 Dec 2026 (IST)")).to_be_visible()
    attention = p.get_by_role("button",name="Needs attention")
    attention.click()
    expect(p.locator("article.priority-row")).to_have_count(7)
    attention.click()
    expect(p.locator("article.priority-row")).to_have_count(8)
    for width in [1440,768,767,360]:
        p.set_viewport_size({"width":width,"height":800})
        choose_theme(p, "dark" if width in [768,360] else "light")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
        field = p.get_by_label("Filter buyers")
        field.fill("absent buyer")
        expect(p.get_by_text("No buyers match", exact=False)).to_be_visible()
        field.fill("crestline")
        expect(row).to_contain_text("₹61,360.00 overdue")
        quick.focus()
        scroll = p.evaluate("scrollY")
        p.keyboard.press("Enter")
        expect(dialog).to_be_visible()
        assert dialog.bounding_box()["width"] == (width if width<768 else 424)
        assert dialog.evaluate("d=>d.scrollWidth<=d.clientWidth")
        dialog.locator("summary").click()
        expect(dialog.get_by_text("Overdue age",exact=True)).to_be_visible()
        dialog.get_by_role("button",name="Recent payments").click()
        expect(dialog.get_by_role("link",name="/006")).to_have_count(0)
        dialog.get_by_role("button",name="Supporting invoices").click()
        expect(dialog.get_by_role("link",name="/006")).to_be_visible()
        for text in ["₹61,360.00","₹82,600.00","₹21,240.00","/006","/012","Next action","Recent payments"]:
            expect(dialog).to_contain_text(text)
        p.keyboard.press("Escape")
        expect(quick).to_be_focused()
        expect(field).to_have_value("crestline")
        assert abs(p.evaluate("scrollY")-scroll)<2
        field.clear()
    p.get_by_role("button",name="Open navigation").click()
    dialog.get_by_role("link",name="Buyers").click()
    expect(dialog).not_to_be_visible()
    p.keyboard.press("Control+k")
    search = p.get_by_label("Buyer or invoice")
    expect(search).to_be_focused()
    search.fill("crestline")
    expect(dialog).to_contain_text("Crestline Packaging Industries")
    search.fill("/006")
    dialog.get_by_role("link").first.click()
    p.wait_for_url("**/buyer/demo-b03#invoice-*")
    # Next updates history without necessarily setting the browser's :target pseudo-class.
    target = p.locator("section" + p.url[p.url.index("#"):])
    expect(target).to_contain_text("/006")
    expect(target).to_be_in_viewport()
    p.get_by_role("button",name="Exit demo").click()
    expect(p.get_by_text("Your workspace is empty")).to_be_visible()
    p.keyboard.press("Control+k")
    search.fill("Crestline")
    expect(dialog).to_contain_text("No matches")
    p.keyboard.press("Escape")
    p.add_init_script("""
        indexedDB.open = () => {
          if (sessionStorage.getItem('forceError')) throw Error("Synthetic storage error");
          return {}; // Deliberately leave the open request pending.
        };
    """)
    p.reload()
    expect(p.get_by_text("Opening your local workspace",exact=False)).to_be_visible()
    p.evaluate("sessionStorage.setItem('forceError','1')")
    p.reload()
    expect(p.get_by_text("Browser storage unavailable",exact=False)).to_be_visible()
    expect(p.get_by_role("button",name="Retry")).to_be_visible()
    assert not errors,errors
    browser.close()
    print("Responsive layout, filters, focus, scroll, financial breakdown, deep links and search isolation passed")
