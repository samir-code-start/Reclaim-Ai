"""Shared appearance picker interaction for browser walkthroughs."""
def choose_theme(page, mode):
    page.get_by_role("button", name="Colour theme:").click()
    page.get_by_role("group", name="Appearance").get_by_role("button", name=mode.capitalize(), exact=True).click()


if __name__ == "__main__":
    import sys
    from playwright.sync_api import sync_playwright, expect

    base = "http://127.0.0.1:" + str(int(sys.argv[1]))
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge")
        page = browser.new_page()
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base+"/") and "/api/" not in r.request.url else r.abort())
        page.goto(base+"/")
        trigger = page.get_by_role("button", name="Colour theme:")
        group = page.get_by_role("group", name="Appearance")
        for width in [320, 1366]:
            page.set_viewport_size({"width":width,"height":800})
            for mode, icon in [("Dark","moon"),("Light","sun"),("System","monitor")]:
                scroll = page.evaluate("window.scrollY")
                choose_theme(page,mode)
                expect(trigger.locator(".lucide-"+icon)).to_be_visible()
                assert abs(page.evaluate("window.scrollY") - scroll) < 2, mode
                expect(trigger).to_be_focused()
                trigger.press("Enter")
                expect(group).to_be_in_viewport(ratio=1)
                expect(group.get_by_role("button", name=mode)).to_have_attribute("aria-pressed","true")
                if len(sys.argv)>2:
                    page.screenshot(path=sys.argv[2]+str(width)+mode+".png",animations="disabled")
                page.keyboard.press("Tab")
                page.keyboard.press("Escape")
                expect(trigger).to_be_focused()
                expect(group).to_be_hidden()
            for scheme in ["dark","light"]:
                page.emulate_media(color_scheme=scheme)
                expect(page.locator("html")).to_have_css("color-scheme",scheme)
            if width == 320:
                choose_theme(page,"Dark")
                page.reload()
                expect(trigger.locator(".lucide-moon")).to_be_visible()
                page.get_by_role("button",name="Try Demo",exact=True).click()
                page.wait_for_url("**/dashboard")
                expect(trigger.locator(".lucide-moon")).to_be_visible()
        browser.close()
        print("Theme icons, keyboard, system changes, reload and dashboard passed")
