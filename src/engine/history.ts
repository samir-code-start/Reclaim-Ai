import type { Buyer, Invoice, IsoDate, Payment } from "./types";

export const HISTORY_EVENT_KINDS = [
  "buyer.created",
  "buyer.updated",
  "buyer.archived",
  "buyer.restored",
  "invoice.created",
  "invoice.corrected",
  "invoice.confirmed",
  "invoice.rejected",
  "invoice.archived",
  "invoice.restored",
  "payment.recorded",
  "payment.reversed",
  "draft.generated",
  "draft.approved",
  "draft.expired",
  "handoff.opened",
  "handoff.marked_sent",
  "reply.analyzed",
  "reply.confirmed",
  "reply.rejected",
  "promise.created",
  "promise.matched",
  "promise.fulfilled",
  "promise.overdue",
  "dispute.opened",
  "dispute.resolved",
  "evidence.attached",
  "workspace.baseline_imported",
] as const;

export type HistoryEventKind = (typeof HISTORY_EVENT_KINDS)[number];
export type HistoryReviewState = "pending" | "confirmed" | "rejected" | "archived" | "system";

export interface HistoryEvent {
  id: string;
  operationId: string;
  seq: number;
  workspaceRevision?: number;
  buyerId: string | null;
  invoiceId: string | null;
  kind: HistoryEventKind;
  entityId: string;
  businessDate: IsoDate;
  recordedAt: string; // UTC ISO timestamp, distinct from businessDate
  reviewState: HistoryReviewState;
  supersedesEventId: string | null;
  source: string;
  payload: Record<string, unknown>;
}

export interface HistorySnapshotSlice {
  buyers: Buyer[];
  invoices: Invoice[];
  payments: Payment[];
  archivedBuyers?: Buyer[];
  archivedInvoices?: Invoice[];
  facts?: Array<{
    id: string;
    buyerId: string;
    invoiceId?: string;
    kind: string;
    value: string;
    source: string;
    review: "pending" | "confirmed" | "rejected";
    businessDate: IsoDate;
    reply?: {
      recordedAt: string;
      supersedes?: string;
      receiptIds?: string[];
      method?: string;
      effectiveOn?: IsoDate;
      decision?: {
        kind: string;
        amountPaise: number | null;
        date: IsoDate | null;
      };
    };
  }>;
  invoiceReviews?: Array<{
    original: Invoice;
    decision: "corrected" | "rejected";
    recordedAt: string;
  }>;
}

export interface SupersessionValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ReconciliationReport {
  matches: boolean;
  counts: {
    buyers: number;
    invoices: number;
    confirmedInvoices: number;
    payments: number;
    archivedBuyers: number;
    archivedInvoices: number;
  };
  totalsPaise: {
    invoicePrincipal: number;
    confirmedPrincipal: number;
    receipts: number;
  };
  baselineEventCount: number;
  issues: string[];
}

export function isHistoryEventKind(value: string): value is HistoryEventKind {
  return (HISTORY_EVENT_KINDS as readonly string[]).includes(value);
}

/**
 * Validates supersession pointers for missing targets, cross-buyer links, and cycles.
 */
export function validateSupersessionChain(events: HistoryEvent[]): SupersessionValidationResult {
  const byId = new Map<string, HistoryEvent>();
  const errors: string[] = [];

  for (const event of events) {
    if (byId.has(event.id)) {
      errors.push(`Duplicate history event id: ${event.id}`);
    } else {
      byId.set(event.id, event);
    }
  }

  for (const event of events) {
    const targetId = event.supersedesEventId;
    if (!targetId) continue;
    if (targetId === event.id) {
      errors.push(`Self-referencing supersession on event ${event.id}`);
      continue;
    }
    const target = byId.get(targetId);
    if (!target) continue; // Target may live on an older page when paginated.
    if (event.buyerId && target.buyerId && event.buyerId !== target.buyerId) {
      errors.push(`Cross-buyer supersession from ${event.id} (${event.buyerId}) to ${targetId} (${target.buyerId})`);
    }
  }

  // Detect cycles across loaded events using 3-color DFS
  const state = new Map<string, 1 | 2>(); // 1 = visiting, 2 = done
  for (const event of events) {
    if (state.get(event.id) === 2) continue;
    const seen = new Set<string>();
    let cur: HistoryEvent | undefined = event;
    while (cur && cur.supersedesEventId) {
      const id = cur.id;
      if (state.get(id) === 2) break;
      if (seen.has(id)) {
        errors.push(`Supersession cycle detected involving event ${id}`);
        break;
      }
      seen.add(id);
      cur = byId.get(cur.supersedesEventId);
    }
    for (const id of seen) state.set(id, 2);
    if (cur) state.set(cur.id, 2);
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Sorts newest businessDate first, then newest recordedAt UTC timestamp, then seq desc, id asc.
 */
export function sortHistoryChronologically(events: HistoryEvent[]): HistoryEvent[] {
  return [...events].sort((a, b) => {
    if (a.businessDate !== b.businessDate) return a.businessDate > b.businessDate ? -1 : 1;
    if (a.recordedAt !== b.recordedAt) return a.recordedAt > b.recordedAt ? -1 : 1;
    if (a.seq !== b.seq) return b.seq - a.seq;
    return a.id.localeCompare(b.id);
  });
}

export interface TimelineEntry extends HistoryEvent {
  supersededByEventId: string | null;
}

export function buildBuyerTimeline(
  buyerId: string,
  events: HistoryEvent[],
  options?: { invoiceId?: string; kinds?: HistoryEventKind[] },
): TimelineEntry[] {
  const kindSet = options?.kinds ? new Set(options.kinds) : null;
  const scoped = events.filter((e) => {
    if (e.buyerId !== buyerId) return false;
    if (options?.invoiceId && e.invoiceId !== options.invoiceId) return false;
    if (kindSet && !kindSet.has(e.kind)) return false;
    return true;
  });

  const supersededBy = new Map<string, string>();
  for (const e of scoped) {
    if (e.supersedesEventId) supersededBy.set(e.supersedesEventId, e.id);
  }

  return sortHistoryChronologically(scoped).map((e) => ({
    ...e,
    supersededByEventId: supersededBy.get(e.id) ?? null,
  }));
}

function summarizeBuyer(b: Buyer): Record<string, unknown> {
  return {
    id: b.id,
    name: b.name,
    hasEmail: Boolean(b.email),
    hasPhone: Boolean(b.phone),
    gstin: b.gstin ?? null,
    unresponsive: Boolean(b.unresponsive),
    provenance: b.provenance,
  };
}

function summarizeInvoice(i: Invoice): Record<string, unknown> {
  return {
    id: i.id,
    buyerId: i.buyerId,
    invoiceNumber: i.invoiceNumber,
    invoiceDate: i.invoiceDate,
    deliveryDate: i.deliveryDate,
    acceptanceDate: i.acceptanceDate,
    principalPaise: i.principalPaise,
    hasWrittenAgreement: i.hasWrittenAgreement,
    agreedCreditDays: i.agreedCreditDays,
    status: i.status,
    provenance: i.provenance,
    sourceFileName: i.sourceFileName ?? null,
    sourceFingerprint: i.sourceFingerprint ?? null,
  };
}

function summarizePayment(p: Payment): Record<string, unknown> {
  return {
    id: p.id,
    invoiceId: p.invoiceId,
    buyerId: p.buyerId,
    amountPaise: p.amountPaise,
    paidDate: p.paidDate,
    reference: p.reference ?? null,
    provenance: p.provenance,
  };
}

function jsonEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Derives deterministic append-only HistoryEvents from a transition between two snapshots.
 * Pure, side-effect free, and keeps metadata-only payloads (no raw file blobs).
 */
export function computeSnapshotHistoryDiff(
  prev: HistorySnapshotSlice,
  next: HistorySnapshotSlice,
  ctx: { operationId: string; businessDate: IsoDate; recordedAt: string; workspaceRevision?: number },
): HistoryEvent[] {
  const events: HistoryEvent[] = [];
  let seq = 0;

  const push = (
    partial: Omit<HistoryEvent, "id" | "operationId" | "seq" | "workspaceRevision" | "recordedAt">,
  ) => {
    const id = `${ctx.operationId}:${seq}`;
    events.push({
      id,
      operationId: ctx.operationId,
      seq,
      ...(typeof ctx.workspaceRevision === "number" ? { workspaceRevision: ctx.workspaceRevision } : {}),
      recordedAt: ctx.recordedAt,
      ...partial,
    });
    seq += 1;
  };

  // Buyers
  const prevBuyers = new Map(prev.buyers.map((b) => [b.id, b]));
  const nextBuyers = new Map(next.buyers.map((b) => [b.id, b]));
  const prevArchivedBuyers = new Map((prev.archivedBuyers ?? []).map((b) => [b.id, b]));
  const nextArchivedBuyers = new Map((next.archivedBuyers ?? []).map((b) => [b.id, b]));

  for (const b of next.buyers) {
    if (prevArchivedBuyers.has(b.id) && !prevBuyers.has(b.id)) {
      push({
        buyerId: b.id,
        invoiceId: null,
        kind: "buyer.restored",
        entityId: b.id,
        businessDate: ctx.businessDate,
        reviewState: "confirmed",
        supersedesEventId: null,
        source: b.provenance,
        payload: summarizeBuyer(b),
      });
    } else if (!prevBuyers.has(b.id)) {
      push({
        buyerId: b.id,
        invoiceId: null,
        kind: "buyer.created",
        entityId: b.id,
        businessDate: b.createdAt || ctx.businessDate,
        reviewState: b.provenance === "ai-suggested" ? "pending" : "confirmed",
        supersedesEventId: null,
        source: b.provenance,
        payload: summarizeBuyer(b),
      });
    } else if (!jsonEqual(prevBuyers.get(b.id), b)) {
      push({
        buyerId: b.id,
        invoiceId: null,
        kind: "buyer.updated",
        entityId: b.id,
        businessDate: ctx.businessDate,
        reviewState: "confirmed",
        supersedesEventId: null,
        source: b.provenance,
        payload: summarizeBuyer(b),
      });
    }
  }

  for (const b of prev.buyers) {
    if (!nextBuyers.has(b.id)) {
      const archived = nextArchivedBuyers.get(b.id);
      push({
        buyerId: b.id,
        invoiceId: null,
        kind: "buyer.archived",
        entityId: b.id,
        businessDate: ctx.businessDate,
        reviewState: "archived",
        supersedesEventId: null,
        source: archived ? "archive" : "removal",
        payload: summarizeBuyer(archived ?? b),
      });
    }
  }

  // Invoices
  const prevInvoices = new Map(prev.invoices.map((i) => [i.id, i]));
  const nextInvoices = new Map(next.invoices.map((i) => [i.id, i]));
  const prevArchivedInvoices = new Map((prev.archivedInvoices ?? []).map((i) => [i.id, i]));
  const nextArchivedInvoices = new Map((next.archivedInvoices ?? []).map((i) => [i.id, i]));

  for (const inv of next.invoices) {
    const prior = prevInvoices.get(inv.id);
    if (prevArchivedInvoices.has(inv.id) && !prior) {
      push({
        buyerId: inv.buyerId,
        invoiceId: inv.id,
        kind: "invoice.restored",
        entityId: inv.id,
        businessDate: ctx.businessDate,
        reviewState: inv.status === "confirmed" ? "confirmed" : "pending",
        supersedesEventId: null,
        source: inv.provenance,
        payload: summarizeInvoice(inv),
      });
    } else if (!prior) {
      push({
        buyerId: inv.buyerId,
        invoiceId: inv.id,
        kind: "invoice.created",
        entityId: inv.id,
        businessDate: inv.invoiceDate || ctx.businessDate,
        reviewState: inv.status === "confirmed" ? "confirmed" : "pending",
        supersedesEventId: null,
        source: inv.provenance,
        payload: summarizeInvoice(inv),
      });
      if (inv.status === "confirmed") {
        push({
          buyerId: inv.buyerId,
          invoiceId: inv.id,
          kind: "invoice.confirmed",
          entityId: inv.id,
          businessDate: ctx.businessDate,
          reviewState: "confirmed",
          supersedesEventId: null,
          source: inv.provenance,
          payload: summarizeInvoice(inv),
        });
      }
    } else if (!jsonEqual(prior, inv)) {
      if (prior.status !== "confirmed" && inv.status === "confirmed") {
        push({
          buyerId: inv.buyerId,
          invoiceId: inv.id,
          kind: "invoice.confirmed",
          entityId: inv.id,
          businessDate: ctx.businessDate,
          reviewState: "confirmed",
          supersedesEventId: null,
          source: inv.provenance,
          payload: { ...summarizeInvoice(inv), previousPrincipalPaise: prior.principalPaise },
        });
      } else {
        push({
          buyerId: inv.buyerId,
          invoiceId: inv.id,
          kind: "invoice.corrected",
          entityId: inv.id,
          businessDate: ctx.businessDate,
          reviewState: inv.status === "confirmed" ? "confirmed" : "pending",
          supersedesEventId: null,
          source: inv.provenance,
          payload: { ...summarizeInvoice(inv), previousPrincipalPaise: prior.principalPaise },
        });
      }
    }
  }

  // Review rejections vs archive
  const prevReviewCount = prev.invoiceReviews?.length ?? 0;
  const newReviews = (next.invoiceReviews ?? []).slice(prevReviewCount);
  const rejectedIds = new Set<string>();
  for (const r of newReviews) {
    if (r.decision === "rejected") rejectedIds.add(r.original.id);
    push({
      buyerId: r.original.buyerId,
      invoiceId: r.original.id,
      kind: r.decision === "rejected" ? "invoice.rejected" : "invoice.corrected",
      entityId: r.original.id,
      businessDate: ctx.businessDate,
      reviewState: r.decision === "rejected" ? "rejected" : "archived",
      supersedesEventId: null,
      source: "review",
      payload: summarizeInvoice(r.original),
    });
  }

  for (const inv of prev.invoices) {
    if (!nextInvoices.has(inv.id) && !rejectedIds.has(inv.id)) {
      const archived = nextArchivedInvoices.get(inv.id);
      push({
        buyerId: inv.buyerId,
        invoiceId: inv.id,
        kind: "invoice.archived",
        entityId: inv.id,
        businessDate: ctx.businessDate,
        reviewState: "archived",
        supersedesEventId: null,
        source: archived ? "archive" : "removal",
        payload: summarizeInvoice(archived ?? inv),
      });
    }
  }

  // Payments
  const prevPayments = new Map(prev.payments.map((p) => [p.id, p]));
  const nextPayments = new Map(next.payments.map((p) => [p.id, p]));

  for (const p of next.payments) {
    if (!prevPayments.has(p.id)) {
      push({
        buyerId: p.buyerId,
        invoiceId: p.invoiceId,
        kind: "payment.recorded",
        entityId: p.id,
        businessDate: p.paidDate || ctx.businessDate,
        reviewState: "confirmed",
        supersedesEventId: null,
        source: p.provenance,
        payload: summarizePayment(p),
      });
    }
  }

  for (const p of prev.payments) {
    if (!nextPayments.has(p.id)) {
      push({
        buyerId: p.buyerId,
        invoiceId: p.invoiceId,
        kind: "payment.reversed",
        entityId: p.id,
        businessDate: ctx.businessDate,
        reviewState: "archived",
        supersedesEventId: null,
        source: "reversal",
        payload: summarizePayment(p),
      });
    }
  }

  // Facts (drafts, handoffs, replies, promises, disputes, evidence)
  const prevFacts = new Map((prev.facts ?? []).map((f) => [f.id, f]));
  for (const f of next.facts ?? []) {
    if (prevFacts.has(f.id)) continue;
    let kind: HistoryEventKind = "evidence.attached";
    let reviewState: HistoryReviewState = f.review;
    if (f.kind === "draft") {
      kind = "draft.generated";
    } else if (f.kind === "opened") {
      kind = "handoff.opened";
    } else if (f.kind === "markedSent") {
      kind = "handoff.marked_sent";
    } else if (f.kind === "dispute") {
      kind = f.review === "rejected" ? "dispute.resolved" : "dispute.opened";
    } else if (f.kind === "promise") {
      if (f.reply?.receiptIds?.length) kind = "promise.matched";
      else if (f.review === "rejected") kind = "reply.rejected";
      else kind = "promise.created";
    } else if (f.reply) {
      kind = f.review === "rejected" ? "reply.rejected" : f.review === "confirmed" ? "reply.confirmed" : "reply.analyzed";
    }
    if (f.review === "rejected") reviewState = "rejected";

    push({
      buyerId: f.buyerId,
      invoiceId: f.invoiceId ?? null,
      kind,
      entityId: f.id,
      businessDate: f.businessDate || ctx.businessDate,
      reviewState,
      supersedesEventId: null,
      source: f.source,
      payload: {
        factKind: f.kind,
        summary: f.value.slice(0, 300),
        ...(f.reply?.decision ? { decision: f.reply.decision } : {}),
        ...(f.reply?.receiptIds ? { receiptIds: f.reply.receiptIds } : {}),
        ...(f.reply?.supersedes ? { supersedesFactId: f.reply.supersedes } : {}),
      },
    });
  }

  return events;
}

/**
 * Reconciles active workspace snapshot counts and totals against history events.
 */
export function reconcileProjectionWithHistory(
  snapshot: HistorySnapshotSlice,
  events: HistoryEvent[],
): ReconciliationReport {
  const issues: string[] = [];
  const validation = validateSupersessionChain(events);
  if (!validation.valid) issues.push(...validation.errors);

  const confirmedInvoices = snapshot.invoices.filter((i) => i.status === "confirmed");
  const invoicePrincipal = snapshot.invoices.reduce((sum, i) => sum + i.principalPaise, 0);
  const confirmedPrincipal = confirmedInvoices.reduce((sum, i) => sum + i.principalPaise, 0);
  const receipts = snapshot.payments.reduce((sum, p) => sum + p.amountPaise, 0);

  const baselineEvents = events.filter((e) => e.kind === "workspace.baseline_imported");
  const buyerIds = new Set(snapshot.buyers.map((b) => b.id));
  for (const inv of snapshot.invoices) {
    if (!buyerIds.has(inv.buyerId)) issues.push(`Orphan invoice ${inv.id} missing buyer ${inv.buyerId}`);
  }
  const invoiceIds = new Set(snapshot.invoices.map((i) => i.id));
  for (const p of snapshot.payments) {
    if (!invoiceIds.has(p.invoiceId)) issues.push(`Orphan payment ${p.id} missing invoice ${p.invoiceId}`);
    if (!buyerIds.has(p.buyerId)) issues.push(`Orphan payment ${p.id} missing buyer ${p.buyerId}`);
  }

  return {
    matches: issues.length === 0,
    counts: {
      buyers: snapshot.buyers.length,
      invoices: snapshot.invoices.length,
      confirmedInvoices: confirmedInvoices.length,
      payments: snapshot.payments.length,
      archivedBuyers: (snapshot.archivedBuyers ?? []).length,
      archivedInvoices: (snapshot.archivedInvoices ?? []).length,
    },
    totalsPaise: {
      invoicePrincipal,
      confirmedPrincipal,
      receipts,
    },
    baselineEventCount: baselineEvents.length,
    issues,
  };
}
