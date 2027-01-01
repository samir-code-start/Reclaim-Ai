import { describe, expect, it } from "vitest";
import {
  buildBuyerTimeline,
  computeSnapshotHistoryDiff,
  HISTORY_EVENT_KINDS,
  reconcileProjectionWithHistory,
  sortHistoryChronologically,
  validateSupersessionChain,
  type HistoryEvent,
} from "@/engine/history";
import { buildSampleSeed } from "@/lib/sample-seed";
import { createEmptyState } from "@/lib/store";
import { HistoryEventSchema } from "@/lib/schemas";

describe("B4.1 pure buyer history model", () => {
  const seed = buildSampleSeed("2026-12-22");
  const base = { ...createEmptyState(), ...seed, isJudgeMode: false, sampleLoaded: false };

  it("covers all lifecycle event categories and separates businessDate from recordedAt across IST midnight", () => {
    expect(HISTORY_EVENT_KINDS).toContain("buyer.archived");
    expect(HISTORY_EVENT_KINDS).toContain("invoice.corrected");
    expect(HISTORY_EVENT_KINDS).toContain("payment.reversed");
    expect(HISTORY_EVENT_KINDS).toContain("draft.generated");
    expect(HISTORY_EVENT_KINDS).toContain("handoff.marked_sent");
    expect(HISTORY_EVENT_KINDS).toContain("reply.confirmed");
    expect(HISTORY_EVENT_KINDS).toContain("promise.created");
    expect(HISTORY_EVENT_KINDS).toContain("dispute.opened");
    expect(HISTORY_EVENT_KINDS).toContain("workspace.baseline_imported");

    // 00:30 IST on 2026-12-23 is 19:00 UTC on 2026-12-22
    const events = computeSnapshotHistoryDiff(
      { buyers: [], invoices: [], payments: [] },
      { buyers: [seed.buyers[0]!], invoices: [seed.invoices[0]!], payments: [] },
      {
        operationId: "op-ist",
        businessDate: "2026-12-23",
        recordedAt: "2026-12-22T19:00:00.000Z",
      },
    );
    expect(events.length).toBeGreaterThanOrEqual(2);
    const confirmed = events.find((e) => e.kind === "invoice.confirmed")!;
    expect(confirmed.businessDate).toBe("2026-12-23");
    expect(confirmed.recordedAt).toBe("2026-12-22T19:00:00.000Z");
    expect(HistoryEventSchema.safeParse(confirmed).success).toBe(true);
  });

  it("tracks archive and restore while preserving exact principal totals", () => {
    const buyer = seed.buyers[0]!;
    const inv = seed.invoices.find((i) => i.buyerId === buyer.id)!;
    const before = { buyers: [buyer], invoices: [inv], payments: [] };
    const archived = {
      buyers: [],
      invoices: [],
      payments: [],
      archivedBuyers: [buyer],
      archivedInvoices: [inv],
    };
    const archiveEvents = computeSnapshotHistoryDiff(before, archived, {
      operationId: "op-arch",
      businessDate: "2026-12-22",
      recordedAt: "2026-12-22T10:00:00.000Z",
    });
    expect(archiveEvents.map((e) => e.kind)).toEqual(
      expect.arrayContaining(["buyer.archived", "invoice.archived"]),
    );

    const restoreEvents = computeSnapshotHistoryDiff(archived, before, {
      operationId: "op-rest",
      businessDate: "2026-12-23",
      recordedAt: "2026-12-23T09:00:00.000Z",
    });
    expect(restoreEvents.map((e) => e.kind)).toEqual(
      expect.arrayContaining(["buyer.restored", "invoice.restored"]),
    );

    const report = reconcileProjectionWithHistory(before, [...archiveEvents, ...restoreEvents]);
    expect(report.matches).toBe(true);
    expect(report.totalsPaise.confirmedPrincipal).toBe(inv.principalPaise);
  });

  it("rejects supersession cycles and cross-buyer links", () => {
    const mk = (id: string, buyerId: string, supersedesEventId: string | null): HistoryEvent => ({
      id,
      operationId: "op",
      seq: 0,
      buyerId,
      invoiceId: null,
      kind: "invoice.corrected",
      entityId: "inv-1",
      businessDate: "2026-12-22",
      recordedAt: "2026-12-22T10:00:00.000Z",
      reviewState: "confirmed",
      supersedesEventId,
      source: "manual",
      payload: {},
    });

    expect(validateSupersessionChain([mk("a", "b1", "a")]).valid).toBe(false);
    expect(validateSupersessionChain([mk("a", "b1", "b"), mk("b", "b1", "a")]).valid).toBe(false);
    expect(validateSupersessionChain([mk("a", "b1", "b"), mk("b", "b2", null)]).valid).toBe(false);
    expect(validateSupersessionChain([mk("a", "b1", null), mk("b", "b1", "a")]).valid).toBe(true);
  });

  it("orders timeline chronologically and marks superseded events without leaking other buyers", () => {
    const e1: HistoryEvent = {
      id: "e1",
      operationId: "op1",
      seq: 0,
      buyerId: "b1",
      invoiceId: "i1",
      kind: "invoice.created",
      entityId: "i1",
      businessDate: "2026-12-20",
      recordedAt: "2026-12-20T08:00:00.000Z",
      reviewState: "pending",
      supersedesEventId: null,
      source: "ocr",
      payload: {},
    };
    const e2: HistoryEvent = {
      ...e1,
      id: "e2",
      operationId: "op2",
      kind: "invoice.corrected",
      businessDate: "2026-12-22",
      recordedAt: "2026-12-22T08:00:00.000Z",
      reviewState: "confirmed",
      supersedesEventId: "e1",
      source: "manual",
    };
    const other: HistoryEvent = { ...e1, id: "e3", buyerId: "b2" };

    const sorted = sortHistoryChronologically([e1, e2]);
    expect(sorted.map((e) => e.id)).toEqual(["e2", "e1"]);

    const timeline = buildBuyerTimeline("b1", [e1, e2, other]);
    expect(timeline.map((e) => e.id)).toEqual(["e2", "e1"]);
    expect(timeline[1]?.supersededByEventId).toBe("e2");
  });

  it("rejects raw base64 data URL blobs in history event payloads", () => {
    const bad = HistoryEventSchema.safeParse({
      id: "x:0",
      operationId: "x",
      seq: 0,
      buyerId: "b1",
      invoiceId: "i1",
      kind: "evidence.attached",
      entityId: "i1",
      businessDate: "2026-12-22",
      recordedAt: "2026-12-22T10:00:00.000Z",
      reviewState: "confirmed",
      supersedesEventId: null,
      source: "manual",
      payload: { blob: "data:image/png;base64,iVBORw0KGgo=" },
    });
    expect(bad.success).toBe(false);
  });

  it("keeps hot workspace projection well below 4 MiB even with 600 offloaded events", () => {
    const events: HistoryEvent[] = Array.from({ length: 600 }, (_, i) => ({
      id: `op-${i}:0`,
      operationId: `op-${i}`,
      seq: 0,
      buyerId: seed.buyers[0]!.id,
      invoiceId: seed.invoices[0]!.id,
      kind: "draft.generated",
      entityId: `d-${i}`,
      businessDate: "2026-12-22",
      recordedAt: "2026-12-22T10:00:00.000Z",
      reviewState: "pending",
      supersedesEventId: null,
      source: "email",
      payload: { summary: "Stage 2 reminder generated for overdue principal only.".repeat(4) },
    }));
    const withHistoryBytes = Buffer.byteLength(JSON.stringify({ ...base, historyEvents: events }), "utf8");
    const hotOnlyBytes = Buffer.byteLength(JSON.stringify(base), "utf8");
    expect(hotOnlyBytes).toBeLessThan(withHistoryBytes);
    expect(hotOnlyBytes).toBeLessThan(100_000);
    expect(reconcileProjectionWithHistory(base, []).matches).toBe(true);
  });
});
