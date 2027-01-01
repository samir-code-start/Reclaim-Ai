"""Run on a clean local build. Never open a generated link or use a connected server."""
import re
import sys
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    p = browser.new_page()
    p.set_default_timeout(90000)
    p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/")
            and "/api/rates/rbi" not in r.request.url else r.abort())
    assert p.request.get(base + "/api/invoices/extract").status == 401
    p.goto(base + "/invoices/new")
    picker = p.locator('input[accept*=".csv"]')
    def upload(text):
        picker.set_input_files({"name":"test.csv","mimeType":"text/csv","buffer":text.encode()})
    def counts():
        p.get_by_text("Saving workspace…",exact=True).wait_for(state="hidden")
        return p.evaluate("""() => new Promise(resolve=>{
            const req=indexedDB.open('reclaim-local-v1');
            req.onsuccess=()=>{
                const db=req.result;
                const cursor=db.transaction('revisions').objectStore('revisions').openCursor(null,'prev');
                cursor.onsuccess=()=>{
                    const s=cursor.result?.value;
                    db.close();
                    resolve(s?[s.buyers.length,s.invoices.length,s.payments.length]:[0,0,0]);
                };
            };
        })""")

    header = "buyer_name,invoice_number,invoice_date,amount_rupees"
    upload(header + ",paid_amount\nSynthetic,AX,2026-09-01,1000,500")
    expect(p.get_by_text("Report, receipt",exact=False).first).to_be_visible()
    assert counts() == [0,0,0]
    upload(header + ",buyer_gstin\nSynthetic,AX,01/09/2026,1000,27AAAAA0000A1Z5\nSynthetic,BX,2026-09-02,2000,29BBBBB0000B1Z5")
    expect(p.get_by_text("2 held",exact=False)).to_be_visible()
    expect(p.get_by_role("button",name="Confirm 0 new")).to_be_disabled()
    assert counts() == [0,0,0]
    csv = header + "\nSynthetic,AX,01/09/2026,1000"
    upload(csv)
    confirm = p.get_by_role("button",name="Confirm 1 new")
    expect(confirm).to_be_enabled()
    assert counts() == [0,0,0]
    confirm.click()
    expect(p.get_by_text("Imported 1",exact=False)).to_be_visible()
    assert counts() == [1,1,0]
    upload(csv)
    expect(p.get_by_text("Skip duplicate",exact=False)).to_be_visible()
    p.locator('main select').first.select_option(index=0)
    p.locator('input[placeholder="INV-2026-101"]').fill("AX")
    p.locator('input[placeholder="150000.00"]').fill("1000")
    p.locator('input[type="date"]').first.fill("2026-09-01")
    p.get_by_role("button",name=re.compile("Confirm & Run")).click()
    expect(p.get_by_text("This invoice is already recorded.",exact=False)).to_be_visible()
    assert counts() == [1,1,0]
    p.goto(base + "/dashboard")
    p.get_by_role("link",name="Synthetic",exact=True).first.click()
    amount = p.locator('input[placeholder="0"]')
    submit = p.get_by_role("button",name="Record Payment",exact=True)
    ref = p.get_by_label("Receipt reference",exact=False)
    date = p.locator('form input[type="date"]').first
    amount.fill("1001")
    submit.click()
    expect(p.get_by_text("Amount must be positive",exact=False)).to_be_visible()
    amount.fill("200")
    date.fill("2026-08-31")
    submit.click()
    assert counts() == [1,1,0]
    date.fill("2026-09-02")
    ref.fill("Receipt-A")
    # Simulate failed storage and retry the same pending snapshot.
    p.evaluate("""() => { window.originalSave=IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add=()=>{throw Error('simulated quota')}; }""")
    submit.click()
    retry = p.get_by_role("button",name="Retry save")
    expect(retry).to_be_visible()
    expect(p.get_by_role("button",name=re.compile("MSEFC Summary"))).to_be_disabled()
    expect(p.get_by_role("button",name=re.compile("Generate Stage"))).to_be_disabled()
    assert counts() == [1,1,0]
    p.evaluate("() => { IDBObjectStore.prototype.add=window.originalSave; }")
    retry.click()
    expect(retry).to_have_count(0)
    assert counts() == [1,1,1]
    amount.fill("200")
    ref.fill("receipt-a")
    submit.click()
    expect(p.get_by_text("This receipt reference",exact=False)).to_be_visible()
    assert counts() == [1,1,1]
    ref.fill("Receipt-B")
    p.get_by_role("button",name="Use full balance").click()
    expect(amount).to_have_value("800.00")
    submit.click()
    expect(submit).to_be_disabled()
    p.reload()
    expect(submit).to_be_disabled()
    assert counts() == [1,1,2]
    print("CSV review, identity holds, duplicates, invalid payments, failed save, retry and settlement passed")
    browser.close()
