import { describe, expect, it } from "vitest";
import { computeAllBuyerCases } from "../src/engine";
import { buildSampleSeed } from "../src/lib/sample-seed";
import { createEmptyState, mergeSampleData } from "../src/lib/store";

describe("Judge demo compact invoice pack (raw inputs only)", () => {
  it("contains 8 buyers, 12 invoices, 2 partial payments, and zero pre-computed outputs", () => {
    const seed = buildSampleSeed("2026-12-22");
    expect(seed.buyers).toHaveLength(8);
    expect(seed.invoices).toHaveLength(12);
    expect(seed.payments).toHaveLength(2);

    for (const inv of seed.invoices) {
      const record = inv as unknown as Record<string, unknown>;
      expect(record).not.toHaveProperty("appointedDueDate");
      expect(record).not.toHaveProperty("daysOverdue");
      expect(record).not.toHaveProperty("interestPaise");
      expect(record).not.toHaveProperty("totalDuePaise");
      expect(record).not.toHaveProperty("stage");
      expect(record).not.toHaveProperty("priorityScore");
      expect(Number.isInteger(inv.principalPaise)).toBe(true);
    }
  });

  it("exercises stages 0–4, consolidation, recent-payment soften, 15d default, and missing acceptance fallback", () => {
    const asOf = "2026-12-22";
    const seed = buildSampleSeed(asOf);
    const cases = computeAllBuyerCases(
      seed.buyers,
      seed.invoices,
      seed.payments,
      seed.profile,
      asOf,
    );

    const byId = new Map(cases.map((c) => [c.buyer.id, c]));
    const stages = new Set(cases.map((c) => c.stage));
    expect(stages.has(0)).toBe(true);
    expect(stages.has(1)).toBe(true);
    expect(stages.has(2)).toBe(true);
    expect(stages.has(3)).toBe(true);
    expect(stages.has(4)).toBe(true);

    // Aarav: 3 overdue invoices + partial payment within 30d -> consolidate + soften
    const aarav = byId.get("demo-b01");
    expect(aarav?.maxDaysOverdue).toBe(112);
    expect(aarav?.recommendation.flags).toContain("CONSOLIDATE_3PLUS");
    expect(aarav?.recommendation.flags).toContain("RECENT_PAYMENT_30D");

    // BluePeak: recent partial payment -> soften
    const bluePeak = byId.get("demo-b02");
    expect(bluePeak?.recommendation.flags).toContain("RECENT_PAYMENT_30D");

    // Crestline: no written agreement 15d default (16d overdue) + second not-due invoice
    const crestline = byId.get("demo-b03");
    expect(crestline?.confirmedInvoiceCount).toBe(2);
    expect(crestline?.maxDaysOverdue).toBe(16);

    // Deccan: missing acceptance date fallback
    const deccan = byId.get("demo-b04");
    expect(deccan?.recommendation.flags).toContain("MISSING_ACCEPTANCE_PROOF");
  });

  it("preserves non-sample records whose IDs start with demo-/sample- prefixes (F-28)", () => {
    const base = createEmptyState(false);
    base.buyers.push({
      id: "demo-custom-user",
      name: "Real Manual Buyer",
      email: "real@example.invalid",
      phone: "",
      provenance: "manual",
      createdAt: "2026-12-22",
    });
    const merged = mergeSampleData(base);
    expect(merged.buyers.some((b) => b.id === "demo-custom-user")).toBe(true);
    expect(merged.buyers.length).toBe(9);
  });
});
