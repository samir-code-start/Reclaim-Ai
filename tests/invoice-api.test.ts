import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "../src/app/api/invoices/extract/route";
import { resetInMemoryLimiterForTests } from "@/lib/rate-limit";

const mocks = vi.hoisted(() => ({ generate: vi.fn(), read: vi.fn() }));
vi.mock("@/lib/firebase/admin", () => ({ requireServerAuth: async () => ({ ok: true, user: {uid:"test"} }) }));
vi.mock("@/lib/workspace-server", () => ({ authorizedSnapshot: async () => ({}) }));
vi.mock("@/lib/local-reader", () => ({ readInvoiceImage: mocks.read }));
vi.mock("@/lib/llm", () => ({ generateStructuredJson: mocks.generate, logAiTelemetry: vi.fn() }));

const invoice = { invoiceNumber: "INV-01", fieldQuotes: { invoiceNumber: "Invoice No: INV-01" } };
const rawInvoice = {
  buyerName: null,
  invoiceNumber: "INV-01",
  invoiceDate: null,
  deliveryDate: null,
  acceptanceDate: null,
  principalRaw: "₹61,360.00",
  hasWrittenAgreement: null,
  agreedCreditDays: null,
  unreadableFields: [],
  fieldQuotes: { invoiceNumber: "Invoice No: INV-01", principalPaise: "₹61,360.00" },
};
beforeEach(() => {
  vi.resetAllMocks();
  resetInMemoryLimiterForTests();
  mocks.generate.mockResolvedValue({ ok: false, reason: "TIMEOUT" });
  mocks.read.mockResolvedValue(invoice);
});

async function upload(reader: string, pdf = false) {
  const body = new FormData();
  body.set("reader", reader);
  body.set("file", new File([pdf ? "%PDF-1.4" : new Uint8Array([137,80,78,71,13,10,26,10])],
    pdf ? "invoice.pdf" : "invoice.png", { type: pdf ? "application/pdf" : "image/png" }));
  return POST(new Request("http://localhost/api/invoices/extract", {method:"POST", body}));
}

it("signals temporary local OCR contention",async()=>{
  mocks.read.mockRejectedValueOnce(new Error("OCR_BUSY"));
  const r=await upload("local");
  expect(r.status).toBe(503);
  expect(r.headers.get("retry-after")).toBe("3");
});

it("does not accept a buyer reply as invoice evidence", async () => {
  mocks.read.mockResolvedValue({buyerName:"REPLY 07-Dec-2026", fieldQuotes:{buyerName:"Buyer REPLY 07-Dec-2026"}});
  expect((await upload("auto")).status).toBe(422);
});

it("never contacts Gemini in local mode, even for a PDF", async () => {
  expect((await (await upload("local")).json()).source).toBe("ocr");
  expect((await (await upload("local", true)).json()).reason).toBe("LOCAL_PDF");
  expect(mocks.generate).not.toHaveBeenCalled();
});

it("rejects unknown model choices before processing", async () => {
  expect((await upload("unknown")).status).toBe(400);
  expect(mocks.generate).not.toHaveBeenCalled();
});

it("accepts principalRaw quote when invoiceNumber is missing and invoiceDate + amount are present", async () => {
  mocks.generate.mockResolvedValue({
    ok: true,
    model: "gemini-3.5-flash-lite",
    data: {
      buyerName: "Aarav Industrial",
      invoiceNumber: null,
      invoiceDate: "2026-08-01",
      deliveryDate: null,
      acceptanceDate: null,
      principalRaw: "Rs. 118,000.00",
      hasWrittenAgreement: null,
      agreedCreditDays: null,
      unreadableFields: [],
      fieldQuotes: {
        invoiceDate: "01-Aug-2026",
        principalRaw: "Grand Total Rs. 118,000.00",
      },
    },
  });
  const res = await upload("auto");
  expect(res.status).toBe(200);
  const payload = await res.json();
  expect(payload.source).toBe("ai");
  expect(payload.extraction.principalPaise).toBe(11800000);
});

it("passes the selected model and PDF to Gemini and parses principalRaw in TS", async () => {
  mocks.generate.mockResolvedValue({ok:true, model:"gemini-3.1-flash-lite",data:rawInvoice});
  const payload = await (await upload("gemini-3.1-flash-lite", true)).json();
  expect(payload.source).toBe("ai");
  expect(payload.extraction.principalPaise).toBe(6136000);
  expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({
    models:["gemini-3.1-flash-lite"], inlineData:expect.objectContaining({mimeType:"application/pdf"}),
  }));
});
