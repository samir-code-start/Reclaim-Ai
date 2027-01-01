import { computeBuyerCase } from "@/engine";
import { buildBuyerMemory } from "@/engine/memory";
import { buildDraftContext } from "@/lib/draft-context";
import { buildSampleSeed } from "@/lib/sample-seed";
import { engineSettings, createEmptyState, type WorkspaceFact } from "@/lib/store";
import { renderPrincipalDraft } from "@/lib/templates";

/**
 * Reproducible synthetic comparison fixture (with vs without confirmed buyer history)
 * demonstrating identical financial balances while history adjusts recommendation & wording.
 */
export function buildMemoryComparisonFixture() {
  const asOf = "2026-12-22";
  const seed = buildSampleSeed(asOf);
  const crestline = seed.buyers.find((b) => b.id === "demo-b03")!;
  const overdueInv = seed.invoices.find((i) => i.buyerId === crestline.id && i.invoiceNumber.endsWith("/006"))!;

  const baseState = {
    ...createEmptyState(),
    ...seed,
    settings: { asOfOverride: asOf, bankRateBps: 625 },
  };
  const buyerCase = computeBuyerCase(
    crestline,
    seed.invoices,
    seed.payments,
    seed.profile,
    asOf,
    engineSettings(baseState, asOf),
  );

  const historyFacts: WorkspaceFact[] = [
    {
      id: "cmp-p1",
      buyerId: crestline.id,
      invoiceId: overdueInv.id,
      kind: "promise",
      value: "Will clear ₹61,360 on 2026-12-10",
      source: "local review",
      review: "confirmed",
      businessDate: "2026-12-05",
      reply: {
        original: "Will clear ₹61,360 on 2026-12-10",
        suggested: { kind: "promise", quote: "Will clear ₹61,360 on 2026-12-10", amountPaise: 6136000, date: "2026-12-10" },
        decision: { kind: "promise", quote: "Will clear ₹61,360 on 2026-12-10", amountPaise: 6136000, date: "2026-12-10" },
        method: "local",
        recordedAt: "2026-12-05T10:00:00.000Z",
      },
    },
    {
      id: "cmp-p2",
      buyerId: crestline.id,
      invoiceId: overdueInv.id,
      kind: "promise",
      value: "Will transfer ₹61,360 on 2026-12-18",
      source: "local review",
      review: "confirmed",
      businessDate: "2026-12-12",
      reply: {
        original: "Will transfer ₹61,360 on 2026-12-18",
        suggested: { kind: "promise", quote: "Will transfer ₹61,360 on 2026-12-18", amountPaise: 6136000, date: "2026-12-18" },
        decision: { kind: "promise", quote: "Will transfer ₹61,360 on 2026-12-18", amountPaise: 6136000, date: "2026-12-18" },
        method: "local",
        recordedAt: "2026-12-12T10:00:00.000Z",
      },
    },
    {
      id: "cmp-sent-1",
      buyerId: crestline.id,
      invoiceId: overdueInv.id,
      kind: "markedSent",
      value: "cmp-draft-1",
      source: "email",
      review: "confirmed",
      businessDate: "2026-12-15",
    },
  ];

  const baselineMemory = buildBuyerMemory(buyerCase, [], [], asOf);
  const withHistoryMemory = buildBuyerMemory(buyerCase, [], historyFacts, asOf);

  const baselineReq = buildDraftContext(buyerCase, seed.profile.name, "email", "", baselineMemory.draftSignals)!;
  const withHistoryReq = buildDraftContext(buyerCase, seed.profile.name, "email", "", withHistoryMemory.draftSignals)!;

  return {
    asOf,
    buyerCase,
    baseline: {
      memory: baselineMemory,
      draft: renderPrincipalDraft(baselineReq),
      req: baselineReq,
    },
    withHistory: {
      memory: withHistoryMemory,
      draft: renderPrincipalDraft(withHistoryReq),
      req: withHistoryReq,
    },
  };
}
