"""Check local image reading with temporary previews and no live model call."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    page = browser.new_page()
    outside=[]
    def guard(r):
        if r.request.url.startswith("http://127.0.0.1:3100/") and r.request.method=="GET":
            return r.continue_()
        outside.append(r.request.method)
        r.abort()
    page.context.route("**/*",guard)
    page.set_default_timeout(60000)
    page.goto("http://127.0.0.1:3100/invoices/new")
    def check_selection(name):
        expect(page.get_by_text(name, exact=True)).to_be_visible()
        preview = page.locator('img[alt^="Preview:"], iframe[title^="Preview:"]')
        expect(preview).to_have_count(1)
        expect(preview).to_be_visible()
        assert preview.get_attribute("src").startswith("blob:")
        expect(page.get_by_text("Open full preview", exact=True)).to_have_count(0)

    picker = page.locator('input[accept*="image/png"]')
    picker.set_input_files("public/sample-invoices/demo-01-rcl-001.png")
    check_selection("demo-01-rcl-001.png")
    expect(page.get_by_text("Read on this device",exact=False)).to_be_visible(timeout=60000)
    expect(page.get_by_text("Extracted text",exact=False).first).to_be_visible()
    page.get_by_role("button",name="Zoom in").click()
    expect(page.get_by_role("button",name="Reset zoom")).to_have_text("125%")
    expect(picker).to_be_enabled(timeout=60000)
    page.get_by_role("button",name="Reject suggestions",exact=False).click()
    expect(page.get_by_placeholder("INV-2026-101")).to_have_value("")
    expect(page.get_by_text("Original source quotes",exact=True)).to_be_visible()
    page.locator('input[accept*="image/png"]').set_input_files("public/sample-invoices/demo-03-rcl-003.png")
    check_selection("demo-03-rcl-003.png")
    expect(picker).to_be_enabled(timeout=60000)
    page.get_by_role("button", name="Remove document").click()
    expect(page.get_by_text("demo-03-rcl-003.png", exact=True)).to_have_count(0)
    expect(page.locator('input[placeholder="INV-2026-101"]')).to_have_value("")
    fixture = browser.new_page()
    fixture.set_content("<h1>Synthetic invoice PDF-001</h1>")
    picker = page.locator('input[accept*="image/png"]')
    picker.set_input_files({"name": "invoice.pdf", "mimeType": "application/pdf",
                            "buffer": fixture.pdf()})
    fixture.close()
    check_selection("invoice.pdf")
    expect(picker).to_be_enabled(timeout=60000)
    zone = picker.locator("..")
    def drop(name, mime, content):
        transfer = page.evaluate_handle("""([name, mime, data]) => {
            const dt = new DataTransfer();
            dt.items.add(new File([Uint8Array.from(data)], name, {type: mime}));
            return dt;
        }""", [name, mime, list(content)])
        zone.dispatch_event("dragover", {"dataTransfer": transfer})
        zone.dispatch_event("drop", {"dataTransfer": transfer})
        transfer.dispose()

    drop("replacement.png", "image/png", Path("public/sample-invoices/demo-04-rcl-004.png").read_bytes())
    check_selection("replacement.png")
    expect(page.get_by_text("invoice.pdf", exact=True)).to_have_count(0)
    expect(picker).to_be_enabled(timeout=60000)
    drop("invalid.png", "image/png", b"invalid image")
    expect(page.get_by_text("Choose a valid PDF", exact=False)).to_be_visible()
    check_selection("replacement.png")
    blank = browser.new_page(viewport={"width":320,"height":220})
    blank.set_content("<body style='background:white'></body>")
    picker.set_input_files({"name":"blank.png","mimeType":"image/png","buffer":blank.screenshot()})
    blank.close()
    expect(page.get_by_text("No readable fields",exact=False)).to_be_visible(timeout=60000)
    page.get_by_placeholder("INV-2026-101").fill("MANUAL-01")
    expect(page.get_by_placeholder("INV-2026-101")).to_have_value("MANUAL-01")
    expect(page.get_by_text("Review a CSV import",exact=True)).to_be_visible()
    assert not outside, outside
    print("Local OCR, replacement, manual PDF and invalid file checks passed with no uploads")
    browser.close()
