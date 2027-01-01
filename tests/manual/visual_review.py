"""Check responsive order and text contrast with local synthetic records only."""
import sys
from theme_picker import choose_theme
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
issues = []


def check_contrast(locator):
    # Check solid text against the nearest opaque surface in the rendered theme.
    issues.extend(locator.evaluate_all("""nodes => {
        const ctx = document.createElement("canvas").getContext("2d");
        function luminance(color) {
            ctx.fillStyle = color;
            ctx.fillRect(0,0,1,1);
            return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3).reduce((sum,n,i)=>{
                const c = n/255;
                return sum + [.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
            },0);
        }
        return nodes.flatMap(el=>{
            if (!el.getClientRects().length || !Array.from(el.childNodes).some(n=>n.nodeType===3 && n.textContent.trim())) return [];
            let bg=el;
            while(bg && getComputedStyle(bg).backgroundColor==="rgba(0, 0, 0, 0)") bg=bg.parentElement;
            if (!bg) return [];
            const style=getComputedStyle(el);
            const a=luminance(style.color), b=luminance(getComputedStyle(bg).backgroundColor);
            const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
            return ratio < (parseFloat(style.fontSize)>=24 ? 3 : 4.5) ? [el.className+" "+ratio.toFixed(2)] : [];
        });
    }"""))


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    p = browser.new_page()
    p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base+"/") and "/api/" not in r.request.url else r.abort())
    p.goto(base+"/")
    p.get_by_role("button", name="Try Demo", exact=True).click()
    row = p.locator("article.priority-row").first
    expect(row).to_be_visible(timeout=20000)
    nav = p.get_by_role("navigation", name="Workspace")
    expect(nav.get_by_role("link",name="Overview")).to_have_attribute("aria-current","page")
    p.get_by_role("button", name="Collapse sidebar").click()
    expect(nav.get_by_role("link",name="Buyers")).to_be_visible()
    nav.get_by_role("link",name="Buyers").click()
    expect(nav.get_by_role("link",name="Buyers")).to_have_attribute("aria-current","page")
    p.get_by_role("button", name="Expand sidebar").click()
    p.get_by_role("button", name="Search workspace").click()
    expect(p.get_by_label("Buyer or invoice")).to_be_focused()
    p.keyboard.press("Escape")
    for width in [360, 768, 1024, 1366]:
        p.set_viewport_size({"width":width, "height":820})
        if width == 360 and row.locator("a").first.bounding_box()["y"] > row.locator("p.tabular-nums, .tabular-nums p").first.bounding_box()["y"]:
            issues.append("Buyer name below balance")
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    p.set_viewport_size({"width":360, "height":760})
    p.get_by_role("button", name="Open navigation").click()
    p.get_by_role("dialog").get_by_role("link", name="Overview").click()
    expect(p.get_by_role("dialog")).to_have_count(0)
    p.get_by_role("button", name="Quick view Horizon").click()
    dialog = p.get_by_role("dialog")
    dialog.get_by_role("button", name="Recent payments").click()
    expect(dialog.get_by_text("No receipts as of this date.")).to_be_in_viewport(ratio=1)
    dialog.get_by_role("button", name="Supporting invoices").click()
    expect(dialog.get_by_role("link", name="/011")).to_be_in_viewport(ratio=1)
    expect(dialog.get_by_role("link", name="Open full case")).to_be_in_viewport(ratio=1)
    p.keyboard.press("Escape")
    p.set_viewport_size({"width":1366, "height":820})
    for path in ["dashboard", "buyer/demo-b03", "settings", "invoices/new", "about"]:
        p.goto(base+"/"+path)
        p.locator("main h1").first.wait_for()
        if path == "about":
            expect(p.locator("main")).to_contain_text("Synthetic demo")
            expect(p.locator("main")).not_to_contain_text("Gemini")
            expect(p.locator("main .about-notes li")).to_have_count(6)
            expect(p.locator("main")).to_contain_text("Unverified")
            for width in (320, 768, 1366):
                p.set_viewport_size({"width":width, "height":820})
                assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        for mode in ["light", "dark"]:
            choose_theme(p, mode)
            p.wait_for_function("mode => document.documentElement.dataset.theme === mode", arg=mode)
            p.evaluate("() => Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished))")
            check_contrast(p.locator("main *, aside *"))
    browser.close()
assert not issues, sorted(set(issues))
print("Buyer order, viewport widths and visible text contrast passed")
