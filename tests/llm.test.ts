import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  generateStructuredJsonWithClient,
  type LlmClient,
} from "@/lib/llm";

const TestSchema = z.object({
  summary: z.string().min(3),
  count: z.number().int().nonnegative(),
});

describe("LLM client caps, retries, and Zod feedback (F-14)", () => {
  it("reserves time for the next automatic invoice reader", async () => {
    const generate = vi.fn<LlmClient["generate"]>()
      .mockRejectedValueOnce(Error("LLM_TIMEOUT"))
      .mockResolvedValueOnce(JSON.stringify({ summary: "Valid result", count: 1 }));
    const result = await generateStructuredJsonWithClient({generate}, {
      models: ["one", "two"], splitDeadline: true, maxRetries: 0, timeoutMs: 10000,
      systemPrompt: "test", userText: "synthetic", schema: TestSchema,
    });
    expect(generate.mock.calls[0]?.[0].timeoutMs).toBeLessThanOrEqual(5000);
    expect(result).toMatchObject({ok:true, model:"two"});
  });
  it("shares the timeout across model attempts", async () => {
    vi.useFakeTimers();
    try {
      const generate = vi.fn<LlmClient["generate"]>().mockImplementation(async () => {
        vi.advanceTimersByTime(101);
        throw Error("LLM_TIMEOUT");
      });
      const res = await generateStructuredJsonWithClient({ generate }, {
        models: ["one", "two"], timeoutMs: 100, systemPrompt: "test",
        userText: "synthetic", schema: TestSchema,
      });
      expect(res).toMatchObject({ok: false, reason: "TIMEOUT"});
      expect(generate).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
  it("retries once with Zod error feedback and succeeds on second attempt", async () => {
    const generate = vi
      .fn<LlmClient["generate"]>()
      .mockResolvedValueOnce(JSON.stringify({ summary: "ok", count: -5 }))
      .mockResolvedValueOnce(JSON.stringify({ summary: "Valid result", count: 2 }));

    const res = await generateStructuredJsonWithClient(
      { generate },
      {
        models: ["mock-model"],
        systemPrompt: "sys",
        userText: "extract",
        schema: TestSchema,
        maxRetries: 1,
        maxTotalAttempts: 3,
        maxOutputTokens: 512,
        temperature: 0,
      },
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data).toEqual({ summary: "Valid result", count: 2 });
    }
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[0]?.[0].maxOutputTokens).toBe(512);
    expect(generate.mock.calls[0]?.[0].temperature).toBe(0);
    // Second attempt must include Zod schema feedback
    expect(generate.mock.calls[1]?.[0].userText).toContain("schema validation");
  });

  it("caps total attempts across fallback models to prevent quota multiplication", async () => {
    const generate = vi
      .fn<LlmClient["generate"]>()
      .mockRejectedValue(new Error("429 RESOURCE_EXHAUSTED"));

    const res = await generateStructuredJsonWithClient(
      { generate },
      {
        models: ["m1", "m2", "m3", "m4"],
        systemPrompt: "sys",
        userText: "draft",
        schema: TestSchema,
        maxRetries: 2,
        maxTotalAttempts: 3,
      },
    );

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("RATE_LIMIT");
    expect(generate).toHaveBeenCalledTimes(3);
  });

  it("immediately falls back to the next model on 503 UNAVAILABLE", async () => {
    const generate = vi
      .fn<LlmClient["generate"]>()
      .mockRejectedValueOnce(new Error('503 {"error":{"code":503,"status":"UNAVAILABLE","message":"high demand"}}'))
      .mockResolvedValueOnce(JSON.stringify({ summary: "Recovered", count: 1 }));

    const res = await generateStructuredJsonWithClient(
      { generate },
      {
        models: ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"],
        systemPrompt: "sys",
        userText: "extract",
        schema: TestSchema,
        maxRetries: 2,
        maxTotalAttempts: 3,
      },
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.model).toBe("gemini-3.1-flash-lite");
      expect(res.fallbackUsed).toBe(true);
      expect(res.data).toEqual({ summary: "Recovered", count: 1 });
    }
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("stops retrying on JSON parse error once maxTotalAttempts is reached", async () => {
    const generate = vi.fn<LlmClient["generate"]>().mockResolvedValue("not json {{{");

    const res = await generateStructuredJsonWithClient(
      { generate },
      {
        models: ["m1", "m2"],
        systemPrompt: "sys",
        userText: "draft",
        schema: TestSchema,
        maxRetries: 2,
        maxTotalAttempts: 2,
      },
    );

    expect(res.ok).toBe(false);
    expect(generate).toHaveBeenCalledTimes(2);
  });
});
