"""Hosted synthetic release journey. Optional second argument saves walkthrough frames."""
import sys, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base="http://127.0.0.1:"+str(int(sys.argv[1]))
out=Path(sys.argv[2]) if len(sys.argv)>2 else None
if out:
    out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="msedge")
    p=browser.new_page(viewport={"width":1440,"height":810})
    p.set_default_timeout(12000)
    errors=[]
    def guard(route):
        url=route.request.url
        if url.startswith(base+"/") and "/api/" not in url:
            return route.continue_()
        errors.append("Unexpected request")
        route.abort()
    p.route("**/*",guard)
    p.on("pageerror",lambda _:errors.append("Page error"))
    def button(name):
        return p.get_by_role("button",name=name,exact=True)
    def shot(name,target=None):
        if target:
            target.evaluate("el=>el.scrollIntoView({block:'start',behavior:'instant'})")
        if out:
            p.screenshot(path=out/(name+".png"),animations="disabled")
    def layouts():
        for w in [360,767,768,1440]:
            p.set_viewport_size({"width":w,"height":810})
            for mode in ["dark","light"]:
                p.get_by_label("Colour theme").select_option(mode)
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),(w,mode,p.url)
                assert p.evaluate("getComputedStyle(document.documentElement).colorScheme")==mode
    checked=set()
    def links():
        for href in p.locator("a:visible").evaluate_all("a=>a.map(x=>x.href)"):
            assert href.startswith(base+"/"), href.split("?")[0]
            url,_,anchor=href.partition("#")
            if url not in checked:
                response=p.request.get(url,max_redirects=0)
                assert response.status in (200,307,308),url
                checked.add(url)
            if anchor and url==p.url.split("#")[0]:
                assert p.evaluate("id=>!!document.getElementById(decodeURIComponent(id))",anchor),anchor
    p.goto(base+"/")
    expect(button("Try Demo")).to_be_visible()
    for scheme in ["dark","light"]:
        p.emulate_media(color_scheme=scheme)
        assert p.evaluate("getComputedStyle(document.documentElement).colorScheme")==scheme
    layouts()
    links()
    contrast=button("Try Demo").evaluate("""el=>{
        const style=getComputedStyle(el);
        function luminance(color){
            const c=document.createElement('canvas').getContext('2d');
            c.fillStyle=color;c.fillRect(0,0,1,1);
            return c.getImageData(0,0,1,1).data.slice(0,3).reduce((total,x,i)=>{
              let v=x/255;return total+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
            },0)
        }
        const a=luminance(style.color),b=luminance(style.backgroundColor);
        return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
    }""")
    print("Try Demo contrast",contrast)
    assert contrast>=4.5
    shot("01-start")
    button("Try Demo").focus()
    p.keyboard.press("Enter")
    p.wait_for_url("**/dashboard")
    guide=p.get_by_label("Guided example")
    expect(guide).to_be_visible()
    if button("View 22 Dec 2026").count():
        button("View 22 Dec 2026").click()
    expect(p.get_by_text("As of 22 Dec 2026 (IST)")).to_be_visible()
    layouts()
    links()
    shot("02-dashboard")
    quick=p.locator("article.priority-row").filter(has_text="Crestline").get_by_role("button",name=re.compile("Quick view"))
    quick.focus()
    p.keyboard.press("Enter")
    expect(p.get_by_role("dialog")).to_contain_text("/006")
    shot("03-preview")
    p.keyboard.press("Escape")
    expect(quick).to_be_focused()
    guide.get_by_role("link").click()
    case=p.locator("#case-summary")
    expect(case).to_contain_text("Overdue principal ₹61,360.00")
    expect(case).to_contain_text("Within terms ₹21,240.00")
    layouts()
    links()
    shot("04-evidence",case)
    p.get_by_label("Colour theme").select_option("dark")
    p.emulate_media(media="print")
    assert p.evaluate("getComputedStyle(document.documentElement).colorScheme")=="light"
    expect(case).to_be_visible()
    p.emulate_media(media="screen")
    panel=p.locator("#replies")
    button("Read sample").click()
    panel.get_by_label("Exact date").fill("2026-12-25")
    shot("05-promise",panel)
    button("Confirm reply").click()
    expect(panel).to_contain_text("Upcoming")
    expect(case).to_contain_text("₹61,360.00")
    p.get_by_label("Colour theme").select_option("light")
    generate=p.get_by_role("button",name=re.compile("Generate Stage"))
    generate.click()
    msg=p.get_by_label("Exact message")
    expect(msg).to_be_visible()
    assert "/006" in msg.input_value() and "/012" not in msg.input_value()
    p.get_by_role("checkbox",name=re.compile("I reviewed")).check()
    shot("06-review",p.locator("#follow-up"))
    p.locator("#payments select").select_option(label="RCL/26-27/006")
    p.locator('input[placeholder="0"]').fill("10000")
    shot("07-receipt",p.locator("#payments"))
    button("Record Payment").click()
    expect(case).to_contain_text("₹51,360.00")
    expect(msg).to_have_count(0)
    generate.click()
    expect(msg).to_be_visible()
    assert "51,360" in msg.input_value() and "/012" not in msg.input_value()
    shot("08-updated",p.locator("#follow-up"))
    panel.get_by_label("Fixed synthetic reply").select_option(index=5)
    button("Read sample").click()
    expect(panel).to_contain_text("Reader unavailable")
    p.context.set_offline(True)
    button("Reject").click()
    expect(case).to_contain_text("₹51,360.00")
    p.context.set_offline(False)
    p.goto(base+"/dashboard")
    expect(guide).to_be_visible()
    p.evaluate("""()=>{let key='reclaim-synthetic-v1',s=JSON.parse(sessionStorage.getItem(key));
        s.buyers[0].name='Components'.repeat(12);s.invoices[0].principalPaise=99999999999;
        sessionStorage.setItem(key,JSON.stringify(s))}""")
    p.reload()
    expect(p.locator("article.priority-row").first).to_be_visible()
    layouts()
    p.evaluate("document.body.style.zoom='200%'")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print(len(checked),"distinct link targets checked")
    assert not errors,errors
    print("Release walkthrough passed with both themes, keyboard, print, fallback and offline review")
    browser.close()
