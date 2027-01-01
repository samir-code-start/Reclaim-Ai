"""Use only with the disposable workspace_fixture.mjs server on port 3198."""
import re, sys
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:"+str(int(sys.argv[1]) if len(sys.argv)>1 else 3198)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    ctx = browser.new_context()
    ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base+"/")
              and "/api/rates" not in r.request.url else r.abort())
    def rpc(command, **params):
        response = ctx.request.post(base+"/api/workspace", timeout=35000,
            data=dict(command=command, params=dict(workspace="synthetic", **params)))
        assert response.ok
        return response.json()
    initial = rpc("read")
    assert initial["role"] == "owner" and initial["workspace"] == "synthetic"
    assert [x["workspace"] for x in initial["choices"]] == ["synthetic"]
    revision = initial["revision"]
    day = "2026-12-08"
    buyer = dict(id="fixed",name="Test Co",email="recipient@synthetic.test",phone="",createdAt=day,provenance="manual")
    invoice = dict(id="058",buyerId="fixed",invoiceNumber="PPW/26-27/058",invoiceDate="2026-08-18",
        acceptanceDate="2026-08-20",deliveryDate=None,hasWrittenAgreement=False,agreedCreditDays=None,
        status="confirmed",principalPaise=42000000,provenance="confirmed",createdAt=day,unreadableFields=[],fieldQuotes={})
    if revision == 0:
        snapshot = dict(version=1,isJudgeMode=False,sampleLoaded=False,buyers=[buyer],invoices=[invoice],
            payments=[],checklist={},profile=dict(name="Supplier",email="",phone="",isTrader=False,udyamRegistered=False,
            supplierClass="micro"),settings=dict(bankRateBps=550,asOfOverride=day))
        revision = rpc("save",snapshot=snapshot,operation="start",expected=0)["revision"]
    for path in ["/dashboard","/buyer/fixed"]:
        assert ctx.request.get(base+path,timeout=90000).ok
    a, b = ctx.new_page(), ctx.new_page()
    def button(p,label):
        return p.get_by_role("button",name=label,exact=True)
    for p in [a,b]:
        p.set_default_timeout(90000)
        p.goto(base+"/dashboard")
        print("Loaded dashboard",flush=True)
        p.get_by_text("Revision "+str(revision),exact=True).wait_for()
        button(p,"Add Buyer").click()
        p.get_by_placeholder("Buyer company name *").fill(("Winner " if p==a else "Stale ")+str(revision))
    def lose_ack(route):
        if route.request.post_data_json["command"] == "save":
            assert route.fetch().ok
            route.fulfill(status=503,body="")
        else:
            route.continue_()
    a.route("**/api/workspace",lose_ack)
    button(a,"Save Buyer").click()
    button(a,"Retry save").wait_for()
    expect(button(a,"Export CSV report")).to_be_disabled()
    a.unroute("**/api/workspace",lose_ack)
    button(a,"Retry save").click()
    a.get_by_text("Revision "+str(revision+1),exact=True).wait_for()
    assert rpc("read")["revision"] == revision+1
    button(b,"Save Buyer").click()
    button(b,"Compare changes").click()
    expect(b.locator("pre").first).to_contain_text("Stale "+str(revision))
    expect(b.locator("pre").last).to_contain_text("Winner "+str(revision))
    b.once("dialog",lambda dialog: dialog.accept())
    button(b,"Refresh").click()
    b.get_by_text("Revision "+str(revision+1),exact=True).wait_for()
    expect(b.get_by_text("Stale "+str(revision),exact=True)).to_have_count(0)
    a.goto(base+"/buyer/fixed")
    reply="We will pay INR 5000 on 2026-12-26."
    a.get_by_placeholder("Paste a reply without contact or account details").fill(reply)
    a.get_by_text("Optional online review").click()
    def analyze(route):
        request=route.request
        assert request.headers["content-type"]=="application/json"
        assert request.headers["x-reclaim-workspace"]=="synthetic"
        assert request.post_data_json==dict(buyerId="fixed",text=reply)
        route.fulfill(json=dict(kind="promise",quote=reply,date="2026-12-26",amountPaise=500000))
    a.route("**/api/replies/analyze",analyze)
    button(a,"Analyze online").click()
    expect(a.get_by_text("model · Suggested promise")).to_be_visible()
    a.route("**/api/replies/analyze",lambda route:route.fulfill(status=403,body=""))
    button(a,"Analyze online").click()
    expect(a.get_by_text("Refresh your workspace or sign in again before reading this reply.")).to_be_visible()
    expect(a.get_by_text("model · Suggested promise")).to_have_count(0)
    a.locator('input[placeholder="0"]').fill("200000")
    button(a,"Record Payment").click()
    a.get_by_text("Revision "+str(revision+2),exact=True).wait_for()
    a.reload()
    a.get_by_title("Reverse payment").wait_for()
    assert len(rpc("read")["snapshot"]["payments"]) == 1
    expect(a.get_by_text(re.compile("2,20,000")).first).to_be_visible()
    a.once("dialog",lambda dialog: dialog.accept())
    a.get_by_title("Reverse payment").click()
    a.get_by_text("Revision "+str(revision+3),exact=True).wait_for()
    assert rpc("read")["snapshot"]["payments"] == []
    generate = a.get_by_role("button",name=re.compile("Generate Stage"))
    with a.expect_response("**/api/drafts/email") as draft_response:
        generate.click()
    assert draft_response.value.ok, draft_response.value.status
    review=a.get_by_role("checkbox",name=re.compile("I reviewed"))
    expect(review).to_be_visible(timeout=12000)
    review.check()
    expect(button(a,"Open email app")).to_be_enabled()
    assert rpc("read")["snapshot"]["facts"][-1]["kind"] == "draft"
    other = browser.new_context()
    other.route("**/*",lambda r: r.continue_() if r.request.url.startswith(base+"/") else r.abort())
    device = other.new_page()
    device.goto(base+"/dashboard")
    expect(device.get_by_text("Winner "+str(revision),exact=True).first).to_be_visible()
    assert not device.evaluate("indexedDB.databases().then(d=>d.some(x=>x.name.startsWith('reclaim-local')))")
    button(device,"Search workspace").click()
    device.get_by_role("searchbox",name="Buyer or invoice").fill("Test Co")
    expect(device.get_by_role("dialog")).to_contain_text("Test Co")
    held=[]
    def hold_old(route):
        if route.request.post_data_json["params"]["workspace"]=="synthetic":
            held.append(route)
        else:
            route.continue_()
    device.route("**/api/workspace",hold_old)
    with device.expect_request("**/api/workspace"):
        device.evaluate("window.dispatchEvent(new Event('focus'))")
    device.evaluate("window.testAccount('stranger')")
    expect(device.get_by_text("Revision 0",exact=True)).to_be_visible()
    expect(device.get_by_role("dialog")).to_have_count(0)
    assert held
    for pending in held:
        pending.fulfill(json=rpc("read"))
    expect(device.locator("body")).not_to_contain_text("Test Co")
    assert other.request.post(base+"/api/workspace",headers={"Authorization":"Bearer stranger"},
        data={"command":"read","params":{"workspace":"synthetic"}}).status==403
    device.evaluate("window.testAccount(null)")
    device.wait_for_url("**/login?auth=required**")
    expect(device.get_by_text("Your Reclaim account")).to_be_visible()
    expect(device.get_by_role("searchbox")).to_have_count(0)
    expect(device.locator("body")).not_to_contain_text("Test Co")
    other.close()
    expect(a.get_by_text("Manage access")).to_have_count(0)
    a.evaluate("window.testAccount('second')")
    expect(a.get_by_text("Revision 0",exact=True)).to_be_visible()
    expect(review).to_have_count(0)
    assert "Test Co" not in a.locator("body").inner_text()
    a.goto(base+"/dashboard")
    expect(button(a,"Add Buyer")).to_be_enabled()
    a.route("**/api/workspace",lambda route: route.fulfill(status=401,body=""))
    button(a,"Refresh").click()
    a.get_by_role("alert").wait_for()
    expect(button(a,"Add Buyer")).to_have_count(0)
    browser.close()
    print("Two tabs, lost ACK, conflict comparison, refresh, receipt reopen and reversal, draft reset, personal isolation and session denial passed.")
