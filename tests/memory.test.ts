import { describe, expect, it } from "vitest";
import { computeBuyerCase } from "@/engine";
import { buildBuyerMemory } from "@/engine/memory";
import { buildSampleSeed } from "@/lib/sample-seed";
import { createEmptyState, engineSettings, type WorkspaceFact } from "@/lib/store";
import { renderPrincipalDraft } from "@/lib/templates";
import { EmailDraftRequestSchema } from "@/lib/schemas";
import { buildMemoryComparisonFixture } from "./fixtures/memory-comparison";

describe("B4.2 deterministic buyer memory & history-aware drafts", () => {
  const asOf = "2026-12-22";
  const seed = buildSampleSeed(asOf);
  const crestline = seed.buyers.find((b) => b.id === "demo-b03")!;
  const otherBuyer = seed.buyers.find((b) => b.id !== "demo-b03")!;
  const overdueInv = seed.invoices.find((i) => i.buyerId === crestline.id && i.invoiceNumber.endsWith("/006"))!;
  const baseState = { ...createEmptyState(), ...seed, settings: { asOfOverride: asOf, bankRateBps: 625 } };
  const buyerCase = computeBuyerCase(
    crestline,
    seed.invoices,
    seed.payments,
    seed.profile,
    asOf,
    engineSettings(baseState, asOf),
  );

  it("returns Insufficient history for new buyers with zero confirmed history", () => {
    const memory = buildBuyerMemory(buyerCase, [], [], asOf);
    expect(memory.hasSufficientHistory).toBe(false);
    expect(memory.paymentHistory.label).toBe("Insufficient history");
    expect(memory.promises.reliability).toBe("Not enough data");
    expect(memory.signals.some((s) => s.key === "insufficient_history")).toBe(true);
    expect(memory.recommendationReason).toContain("insufficient payment history");
  });

  it("excludes unconfirmed, rejected, superseded, future-dated, and foreign-buyer events", () => {
    const facts: WorkspaceFact[] = [
      {
        id: "f-pending",
        buyerId: crestline.id,
        invoiceId: overdueInv.id,
        kind: "dispute",
        value: "Unconfirmed objection",
        source: "manual",
        review: "pending",
        businessDate: "2026-12-20",
      },
      {
        id: "f-rejected",
        buyerId: crestline.id,
        invoiceId: overdueInv.id,
        kind: "dispute",
        value: "Rejected objection",
        source: "manual",
        review: "rejected",
        businessDate: "2026-12-20",
      },
      {
        id: "f-future",
        buyerId: crestline.id,
        invoiceId: overdueInv.id,
        kind: "markedSent",
        value: "Future event",
        source: "email",
        review: "confirmed",
        businessDate: "2026-12-29",
      },
      {
        id: "f-other-buyer",
        buyerId: otherBuyer.id,
        kind: "dispute",
        value: "Another buyer's dispute",
        source: "manual",
        review: "confirmed",
        businessDate: "2026-12-20",
      },
      {
        id: "f-superseded-dispute",
        buyerId: crestline.id,
        invoiceId: overdueInv.id,
        kind: "dispute",
        value: "Old dispute",
        source: "manual",
        review: "confirmed",
        businessDate: "2026-12-10",
      },
      {
        id: "f-supersedes",
        buyerId: crestline.id,
        invoiceId: overdueInv.id,
        kind: "evidence",
        value: "Resolved",
        source: "manual",
        review: "confirmed",
        businessDate: "2026-12-15",
        reply: {
          original: "Resolved",
          suggested: { kind: "unknown", quote: "Resolved", amountPaise: null, date: null },
          decision: { kind: "unknown", quote: "Resolved", amountPaise: null, date: null },
          method: "manual",
          supersedes: "f-superseded-dispute",
          recordedAt: "2026-12-15T10:00:00.000Z",
        },
      },
    ];
    const memory = buildBuyerMemory(buyerCase, [], facts, asOf);
    expect(memory.disputes.count).toBe(0);
    expect(memory.followUps.priorSentCount).toBe(0);
    expect(memory.sourceRefs).not.toContain("f-other-buyer");
    expect(memory.sourceRefs).not.toContain("f-rejected");
    expect(memory.sourceRefs).not.toContain("f-pending");
    expect(memory.sourceRefs).not.toContain("f-future");
  });

  it("produces identical financial numbers with vs without history while changing recommendations and wording", () => {
    const cmp = buildMemoryComparisonFixture();

    // Financial figures MUST stay 100% identical
    expect(cmp.baseline.memory.outstandingOverduePaise).toBe(6136000);
    expect(cmp.withHistory.memory.outstandingOverduePaise).toBe(6136000);
    expect(cmp.baseline.req.principalFormatted).toBe("₹61,360.00");
    expect(cmp.withHistory.req.principalFormatted).toBe("₹61,360.00");

    // Recommendations and wording differ citing real verified source IDs
    expect(cmp.baseline.memory.hasSufficientHistory).toBe(false);
    expect(cmp.withHistory.memory.hasSufficientHistory).toBe(true);
    expect(cmp.withHistory.memory.sourceRefs).toEqual(
      expect.arrayContaining(["cmp-p1", "cmp-p2", "cmp-sent-1"]),
    );
    expect(cmp.baseline.draft.body).not.toBe(cmp.withHistory.draft.body);
    expect(cmp.withHistory.draft.body).toContain("006");
    expect(cmp.withHistory.draft.body).not.toContain("012");
    expect(cmp.withHistory.draft.guard.passed).toBe(true);

    // Strictly non-PII memory signals validate with .strict()
    expect(EmailDraftRequestSchema.safeParse(cmp.withHistory.req).success).toBe(true);
    expect(Object.keys(cmp.withHistory.req.memorySignals!).sort()).toEqual([
      "hasDispute",
      "hasPaymentClaim",
      "keptPromises",
      "missedPromises",
      "overdueCount",
      "priorFollowUps",
      "recentPayment",
      "recurringLate",
    ]);
  });

  it("keeps all grounded template request kinds passing checkRenderedDraft and overdue-only scope", () => {
    const cmp = buildMemoryComparisonFixture();
    for (const kind of ["date", "schedule", "reconcile", "promise_followup", "dispute_check"] as const) {
      const rendered = renderPrincipalDraft(cmp.withHistory.req, kind);
      expect(rendered.guard.passed).toBe(true);
      expect(rendered.body).toContain("006");
      expect(rendered.body).not.toContain("012");
      expect(rendered.body).toContain("₹61,360.00");
    }
  });
});
