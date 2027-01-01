import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeBuyerCase } from "@/engine";
import { buildDraftContext } from "@/lib/draft-context";
import { requestEmailDraft } from "@/lib/draft-client";
import { buildSampleSeed } from "@/lib/sample-seed";
import { ManualInvoiceSchema, PaymentInputSchema } from "@/lib/schemas";
import { engineSettings } from "@/lib/store";

const date = "2026-12-22";
const seed = buildSampleSeed(date);
const crestline = seed.buyers.find((b) => b.id === "demo-b03")!;
const buyerCase = computeBuyerCase(
  crestline,
  seed.invoices,
  seed.payments,
  seed.profile,
  date,
  engineSettings({
    version: 1,
    isJudgeMode: true,
    sampleLoaded: true,
    settings: { asOfOverride: date, bankRateBps: 625 },
    profile: seed.profile,
    buyers: seed.buyers,
    invoices: seed.invoices,
    payments: seed.payments,
    checklist: {
      loadedSample: true,
      uploadedInvoice: false,
      confirmedInvoice: true,
      recordedPayment: false,
      draftedEmail: false,
    },
  }),
);
const req = buildDraftContext(buyerCase, seed.profile.name, "email", "")!;

describe("B4 AI integration, consent, and stale-workspace guards", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("never calls /api/drafts/email in Try Demo or local mode and excludes future invoice 012", async () => {
    const res = await requestEmailDraft({
      request: req,
      buyerId: crestline.id,
      demo: true,
      hasCloud: false,
      ensureCurrent: async () => true,
      signal: new AbortController().signal,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.draft.body).toContain("006");
      expect(res.draft.body).not.toContain("012");
      expect(res.draft.body).toContain("₹61,360.00");
    }
  });

  it("blocks draft generation (zero fallback) on 401/403/409 or stale workspace", async () => {
    const stale = await requestEmailDraft({
      request: req,
      buyerId: crestline.id,
      demo: false,
      hasCloud: true,
      getHeaders: async () => ({ Authorization: "Bearer tok" }),
      ensureCurrent: async () => false,
      signal: new AbortController().signal,
    });
    expect(stale.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    for (const status of [401, 403, 409]) {
      fetchMock.mockResolvedValueOnce(new Response(null, { status }));
      const blocked = await requestEmailDraft({
        request: req,
        buyerId: crestline.id,
        demo: false,
        hasCloud: true,
        getHeaders: async () => ({ Authorization: "Bearer tok" }),
        ensureCurrent: async () => true,
        signal: new AbortController().signal,
      });
      expect(blocked.ok).toBe(false);
    }
  });

  it("falls back to verified standard template when AI returns 503 on a fresh authorized workspace", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
    const res = await requestEmailDraft({
      request: req,
      buyerId: crestline.id,
      demo: false,
      hasCloud: true,
      getHeaders: async () => ({ Authorization: "Bearer tok" }),
      ensureCurrent: async () => true,
      signal: new AbortController().signal,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.draft.source).toBe("fallback");
      expect(res.draft.label).toContain("Standard template");
      expect(res.draft.body).toContain("006");
      expect(res.draft.body).not.toContain("012");
    }
  });

  it("validates integer paise directly in ManualInvoiceSchema and PaymentInputSchema", () => {
    expect(
      ManualInvoiceSchema.safeParse({
        buyerId: "b1",
        invoiceNumber: "INV-1",
        invoiceDate: "2026-12-01",
        deliveryDate: null,
        acceptanceDate: null,
        principalPaise: 6136000,
        hasWrittenAgreement: false,
        agreedCreditDays: null,
      }).success,
    ).toBe(true);
    expect(
      ManualInvoiceSchema.safeParse({
        buyerId: "b1",
        invoiceNumber: "INV-1",
        invoiceDate: "2026-12-01",
        deliveryDate: null,
        acceptanceDate: null,
        principalPaise: 12.5,
        hasWrittenAgreement: false,
        agreedCreditDays: null,
      }).success,
    ).toBe(false);
    expect(
      PaymentInputSchema.safeParse({
        invoiceId: "i1",
        buyerId: "b1",
        amountPaise: 2000000,
        paidDate: "2026-12-10",
      }).success,
    ).toBe(true);
  });
});
