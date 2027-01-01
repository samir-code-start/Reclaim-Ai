import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getModelCandidates, logAiTelemetry } from "@/lib/llm";
import { normalizeInvoiceExtraction, parseRawAmountToPaise } from "@/lib/schemas";
import { INVOICE_EXTRACTOR_SYSTEM_PROMPT } from "@/lib/prompts";
import { reserveAiCall, resetInMemoryLimiterForTests } from "@/lib/rate-limit";
import { localRead, maskReplyText } from "@/lib/replies";
import { POST as analyzeReply } from "@/app/api/replies/analyze/route";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), workspace: vi.fn(), model: vi.fn() }));
vi.mock("@/lib/firebase/admin", () => ({ requireServerAuth: mocks.auth }));
vi.mock("@/lib/workspace-server", () => ({ authorizedSnapshot: mocks.workspace }));
vi.mock("@/lib/llm", async () => {
  const actual = await vi.importActual<typeof import("@/lib/llm")>("@/lib/llm");
  return { ...actual, generateStructuredJson: mocks.model };
});

describe("B3 AI backend reliability and safety", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    resetInMemoryLimiterForTests();
    mocks.auth.mockResolvedValue({ ok: true, user: { uid: "u1", isAnonymous: false } });
    mocks.workspace.mockResolvedValue({ buyers: [{ id: "buyer" }], isJudgeMode: false, sampleLoaded: false });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("prioritises gemini-3.5-flash-lite with task-specific overrides", () => {
    expect(getModelCandidates("extractor")).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
    expect(getModelCandidates("drafter")).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
    vi.stubEnv("LLM_MODEL_DRAFTER", "gemini-2.5-flash");
    expect(getModelCandidates("drafter")).toEqual(["gemini-2.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
  });

  it("removes rupee-to-paise math from extractor prompt and parses raw amounts deterministically", () => {
    expect(INVOICE_EXTRACTOR_SYSTEM_PROMPT).toContain("principalRaw");
    expect(INVOICE_EXTRACTOR_SYSTEM_PROMPT).toContain("NEVER do arithmetic");
    expect(parseRawAmountToPaise("₹61,360.00")).toBe(6136000);
    expect(parseRawAmountToPaise("INR 1,23,456.50")).toBe(12345650);
    expect(parseRawAmountToPaise("about 50k")).toBeNull();
    expect(parseRawAmountToPaise("1.234")).toBeNull();
    expect(parseRawAmountToPaise("₹5 lakh")).toBeNull();
    const norm = normalizeInvoiceExtraction({
      buyerName: "Crestline",
      invoiceNumber: "RCL/26-27/006",
      invoiceDate: "2026-11-21",
      deliveryDate: null,
      acceptanceDate: null,
      principalRaw: "invalid",
      hasWrittenAgreement: false,
      agreedCreditDays: null,
      unreadableFields: [],
      fieldQuotes: {},
    });
    expect(norm.principalPaise).toBeNull();
    expect(norm.unreadableFields).toContain("principalPaise");
  });

  it("allows benign invoice references in /api/replies/analyze while blocking GSTIN/email/phone", async () => {
    const valid = "We will pay invoice 006 ₹61,360 on 2026-12-28.";
    expect(maskReplyText(valid)).toContain("invoice");
    expect(maskReplyText(valid)).toContain("006");
    mocks.model.mockResolvedValueOnce({ ok: true, data: localRead(maskReplyText(valid)), model: "gemini-3.5-flash-lite", latencyMs: 12, attempts: 1, fallbackUsed: false });
    const okRes = await analyzeReply(
      new Request("https://localhost/api/replies/analyze", {
        method: "POST",
        headers: { "content-type": "application/json", "x-reclaim-workspace": "u1", "x-reclaim-revision": "1" },
        body: JSON.stringify({ buyerId: "buyer", text: valid }),
      }),
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual(localRead(valid));

    for (const bad of ["GSTIN 27AABCU9603R1ZM", "Call 9876543210", "Mail me@example.test"]) {
      const res = await analyzeReply(
        new Request("https://localhost/api/replies/analyze", {
          method: "POST",
          headers: { "content-type": "application/json", "x-reclaim-workspace": "u1", "x-reclaim-revision": "1" },
          body: JSON.stringify({ buyerId: "buyer", text: bad }),
        }),
      );
      expect(res.status).toBe(422);
    }
  });

  it("enforces per-user and global daily call caps via shared limiter", async () => {
    vi.stubEnv("LLM_USER_DAILY_CALL_CAP", "1");
    vi.stubEnv("LLM_GLOBAL_DAILY_CALL_CAP", "2");
    expect((await reserveAiCall("a")).allowed).toBe(true);
    expect(await reserveAiCall("a")).toEqual({ allowed: false, reason: "USER_CAP" });
    expect((await reserveAiCall("b")).allowed).toBe(true);
    expect(await reserveAiCall("c")).toEqual({ allowed: false, reason: "GLOBAL_CAP" });
  });

  it("emits strictly privacy-safe telemetry fields", () => {
    const safe = logAiTelemetry({
      route: "/api/drafts/email",
      task: "drafter",
      model: "gemini-3.5-flash-lite",
      outcome: "ok",
      latencyMs: 120,
      fallbackUsed: false,
    });
    expect(Object.keys(safe).sort()).toEqual(["fallbackUsed", "latencyMs", "model", "outcome", "route", "task"]);
  });
});
