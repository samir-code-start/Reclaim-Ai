"""Synthetic Firebase SDK responses and server sessions. Build with synthetic-only API key."""
import sys
from theme_picker import choose_theme
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as pw:
    expect.set_options(timeout=20000)
    browser = pw.chromium.launch(channel="msedge")
    def profile():
        ctx = browser.new_context()
        ctx.set_default_navigation_timeout(90000)
        session = {"user": None}
        workspaces = {}
        def cloud(r):
            user=session["user"]
            body=r.request.post_data_json
            params=body["params"]
            if not user or not user.get("workspaceAccess") or user["uid"]!=params["workspace"]:
                return r.fulfill(status=403,json={})
            uid=user["uid"]
            row=workspaces.setdefault(uid,dict(workspace=uid,role="owner",revision=0,
                    snapshot=None,choices=[dict(workspace=uid,role="owner")]))
            if body["command"]=="save":
                assert params["expected"]==row["revision"]
                row.update(revision=row["revision"]+1,snapshot=params["snapshot"])
                return r.fulfill(json=dict(workspace=uid,operation=params["operation"],revision=row["revision"]))
            return r.fulfill(json=row)
        def route(r):
            req = r.request
            if req.url==base+"/api/workspace":
                return cloud(r)
            if req.url.startswith(base+"/api/auth/"):
                if req.url.endswith("/signout"):
                    session["user"] = None
                elif req.method == "POST":
                    uid = req.post_data_json["idToken"].split("-")[-1]
                    session["user"] = dict(uid=uid, workspaceAccess=True, email=uid+"@example.test", isAnonymous=False, emailVerified=False)
                return r.fulfill(json=dict(configured=True, user=session["user"]))
            if req.url.startswith("https://identitytoolkit.googleapis.com/") and "key=synthetic-only" in req.url:
                if req.method == "OPTIONS":
                    return r.fulfill(headers={"access-control-allow-origin":"*", "access-control-allow-headers":"*"})
                data = req.post_data_json
                uid = data["email"].split("@")[0] if "email" in data else data["idToken"].split("-")[-1]
                u = dict(localId=uid,email=uid+"@example.test",emailVerified=False,
                         providerUserInfo=[dict(providerId="password",email=uid+"@example.test")])
                return r.fulfill(json=dict(**u,users=[u],idToken="synthetic-token-"+uid,
                                            refreshToken="synthetic-refresh",expiresIn="3600"))
            if req.url.startswith(base+"/") and "/api/" not in req.url:
                return r.continue_()
            return r.abort()
        ctx.route("**/*",route)
        return ctx, session

    def login(p,uid,register=False):
        p.goto(base+"/login")
        if register:
            p.get_by_role("button",name="Create Account").first.click()
        p.locator("#auth-email").fill(uid+"@example.test")
        p.locator("#auth-password").fill("synthetic-only")
        p.locator("button[type=submit]").click()
        p.wait_for_url("**/dashboard",timeout=45000)

    ctx, session = profile()
    p = ctx.new_page()
    for route in ["/login", "/"]:
        p.goto(base+route)
        p.set_viewport_size({"width":320, "height":800})
        choose_theme(p, "dark")
        switch = p.get_by_role("group", name="Account access")
        for create in [True, False]:
            option = switch.get_by_role("button",name="Create account" if create else "Sign in")
            option.click()
            expect(option).to_have_attribute("aria-pressed","true")
            expect(p.locator("#auth-password")).to_have_attribute("autocomplete","new-password" if create else "current-password")
            assert switch.evaluate("el => el.scrollWidth <= el.clientWidth")
            assert option.evaluate("el => getComputedStyle(el).backgroundColor !== 'rgb(255, 255, 255)'")
        p.emulate_media(reduced_motion="reduce")
        assert switch.evaluate("el => getComputedStyle(el,'::before').transitionDuration === '0s'")
        p.emulate_media(reduced_motion="no-preference")
    p.goto(base+"/")
    expect(p.get_by_role("heading",name="Welcome to Reclaim")).to_be_visible(timeout=45000)
    for width,theme in [(1220,"light"),(1242,"dark"),(360,"dark"),(768,"light")]:
        p.set_viewport_size({"width":width,"height":760})
        choose_theme(p, theme)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if len(sys.argv)>2:
            p.screenshot(path=sys.argv[2]+str(width)+".png",full_page=True)
    p.set_viewport_size({"width":1280,"height":850})
    p.get_by_role("button",name="Create an account",exact=True).click()
    expect(p.locator("button[type=submit]")).to_have_text("Create account")
    p.locator("#auth-email").fill("ordinary@example.test")
    p.locator("#auth-password").fill("synthetic-only")
    p.get_by_role("button",name="Show password").click()
    expect(p.locator("#auth-password")).to_have_attribute("type","text")
    p.get_by_role("button",name="Hide password").click()
    p.locator("button[type=submit]").click()
    p.wait_for_url("**/dashboard",timeout=45000)
    expect(p.get_by_text("Your workspace is empty")).to_be_visible()
    p.reload()
    expect(p.get_by_text("Your workspace is empty")).to_be_visible()
    expect(p.get_by_text("Manage access")).to_have_count(0)
    p.get_by_role("link", name="About & data").click()
    for text in ["Personal workspace", "Firebase", "Supabase", "Gemini", "Unverified"]:
        expect(p.locator("main")).to_contain_text(text)
    expect(p.locator("main .about-notes li")).to_have_count(6)
    p.get_by_role("link",name="Back to Dashboard").click()
    p.wait_for_url("**/dashboard")
    p.goto(base+"/")
    p.wait_for_url("**/dashboard",timeout=45000)
    expect(p.locator("#auth-email")).to_have_count(0)
    p.get_by_role("button",name="Try Demo").click()
    expect(p.get_by_role("button",name="Exit demo")).to_be_visible()
    p.get_by_role("button",name="Exit demo").click()
    expect(p.get_by_text("Your workspace is empty")).to_be_visible()
    p.goto(base+"/login")
    p.get_by_role("button",name="Sign Out",exact=True).click()
    p.wait_for_url(base+"/")
    login(p,"alpha",True)
    p.get_by_role("button",name="Add Buyer",exact=True).click()
    p.get_by_placeholder("Buyer company name *").fill("Alpha Synthetic")
    p.get_by_role("button",name="Save Buyer").click()
    buyer = p.get_by_role("link",name="Alpha Synthetic",exact=True).first
    expect(buyer).to_be_visible()
    for width in [320, 360, 1280]:
        p.set_viewport_size({"width":width, "height":800})
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
    p.get_by_role("button",name="Quick view Alpha Synthetic").click()
    preview = p.get_by_role("dialog",name="Buyer quick view")
    expect(preview).to_contain_text("No invoices on this date.")
    preview.get_by_role("button", name="Recent payments").click()
    expect(preview).to_contain_text("No receipts as of this date.")
    p.keyboard.press("Escape")
    expect(p.get_by_text("Revision 1",exact=True)).to_be_visible()
    p.reload()
    expect(buyer).to_be_visible()
    other, other_session = profile()
    q = other.new_page()
    login(q,"beta")
    expect(q.get_by_text("Your workspace is empty")).to_be_visible()
    other_session["user"] = {"uid":"alpha","workspaceAccess":True}
    q.evaluate("window.dispatchEvent(new Event('focus'))")
    q.wait_for_url("**/login**",timeout=45000)
    expect(q.get_by_text("Your workspace is empty")).to_have_count(0)
    second = ctx.new_page()
    second.goto(base+"/dashboard")
    expect(second.get_by_role("link",name="Alpha Synthetic",exact=True).first).to_be_visible()
    second.goto(base+"/login")
    second.get_by_role("button",name="Sign Out",exact=True).click()
    p.wait_for_url("**/login**",timeout=45000)
    expect(buyer).to_have_count(0)
    login(p,"beta")
    expect(p.get_by_text("Your workspace is empty")).to_be_visible()
    p.keyboard.press("Control+k")
    p.get_by_label("Buyer or invoice").fill("Alpha Synthetic")
    expect(p.get_by_role("dialog")).to_contain_text("No matches")
    p.keyboard.press("Escape")
    p.goto(base+"/login")
    p.get_by_role("button",name="Sign Out",exact=True).click()
    p.wait_for_url(base+"/")
    p.get_by_role("link",name="Sign in",exact=True).click()
    p.locator("#auth-email").fill("alpha@example.test")
    p.locator("#auth-password").fill("synthetic-only")
    p.locator("button[type=submit]").click()
    p.wait_for_url("**/dashboard",timeout=45000)
    expect(buyer).to_be_visible()
    p.goto(base+"/")
    p.wait_for_url("**/dashboard",timeout=45000)
    expect(buyer).to_be_visible()
    p.get_by_role("button",name="Try Demo").click()
    p.get_by_role("button",name="Reset Demo").click()
    expect(p.get_by_text("Your workspace is empty")).to_be_visible()
    p.get_by_role("button",name="Exit demo").click()
    expect(buyer).to_be_visible()
    session["user"] = None
    p.reload()
    p.wait_for_url("**/login**",timeout=45000)
    expect(buyer).to_have_count(0)
    browser.close()
    print("Synthetic registration, refresh, isolation, sign-out, demo round trip and expiry passed")
