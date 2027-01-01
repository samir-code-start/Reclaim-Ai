"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Clock, RotateCcw } from "lucide-react";
import { buildBuyerTimeline, type HistoryEvent } from "@/engine/history";
import { formatDateDisplay, formatInrPaise } from "@/engine/format";
import type { HistoryCursor } from "@/lib/workspace";
import { useReclaim } from "./ReclaimProvider";

const KIND_LABELS: Record<string, string> = {
  "buyer.created": "Buyer added",
  "buyer.updated": "Buyer updated",
  "buyer.archived": "Buyer archived",
  "buyer.restored": "Buyer restored",
  "invoice.created": "Invoice added",
  "invoice.corrected": "Invoice corrected",
  "invoice.confirmed": "Invoice confirmed",
  "invoice.rejected": "Invoice rejected",
  "invoice.archived": "Invoice archived",
  "invoice.restored": "Invoice restored",
  "payment.recorded": "Payment recorded",
  "payment.reversed": "Payment reversed",
  "draft.generated": "Draft generated",
  "draft.approved": "Draft approved",
  "draft.expired": "Draft expired",
  "handoff.opened": "Handoff opened",
  "handoff.marked_sent": "Marked sent",
  "reply.analyzed": "Reply analyzed",
  "reply.confirmed": "Reply confirmed",
  "reply.rejected": "Reply rejected",
  "promise.created": "Promise recorded",
  "promise.matched": "Promise matched",
  "promise.fulfilled": "Promise fulfilled",
  "promise.overdue": "Promise overdue",
  "dispute.opened": "Dispute opened",
  "dispute.resolved": "Dispute resolved",
  "evidence.attached": "Evidence attached",
  "workspace.baseline_imported": "Baseline imported",
};

const STATE_BADGE: Record<string, string> = {
  confirmed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  rejected: "bg-rose-50 text-rose-800 border-rose-200",
  archived: "bg-slate-100 text-slate-700 border-slate-200",
  system: "bg-sky-50 text-sky-800 border-sky-200",
};

export function BuyerTimeline({ buyerId }: { buyerId: string }) {
  const { cloud, state, saved, readOnly, restoreInvoice } = useReclaim();
  const [remoteEvents, setRemoteEvents] = useState<HistoryEvent[]>([]);
  const [nextCursor, setNextCursor] = useState<HistoryCursor | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [category, setCategory] = useState<string>("all");

  useEffect(() => {
    if (!cloud || state.isJudgeMode) {
      setRemoteEvents([]);
      setNextCursor(null);
      return;
    }
    let active = true;
    setLoading(true);
    setLoadError("");
    void cloud
      .readHistory({ buyerId, limit: 25 })
      .then((res) => {
        if (!active) return;
        setRemoteEvents(res.events);
        setNextCursor(res.nextCursor);
      })
      .catch(() => {
        if (active) setLoadError("Remote history unavailable. Showing current session activity.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buyerId, cloud, state.isJudgeMode]);

  const loadMore = async () => {
    if (!cloud || !nextCursor || loading) return;
    setLoading(true);
    try {
      const res = await cloud.readHistory({ buyerId, limit: 25, cursor: nextCursor });
      setRemoteEvents((prev) => {
        const seen = new Set(prev.map((e) => e.id));
        return [...prev, ...res.events.filter((e) => !seen.has(e.id))];
      });
      setNextCursor(res.nextCursor);
    } catch {
      setLoadError("Could not load earlier history events.");
    } finally {
      setLoading(false);
    }
  };

  const mergedEvents = useMemo(() => {
    const byId = new Map<string, HistoryEvent>();
    for (const e of remoteEvents) byId.set(e.id, e);
    for (const e of state.historyEvents ?? []) {
      if (!byId.has(e.id)) byId.set(e.id, e);
    }
    return Array.from(byId.values());
  }, [remoteEvents, state.historyEvents]);

  const timeline = useMemo(() => {
    const entries = buildBuyerTimeline(buyerId, mergedEvents);
    if (category === "all") return entries;
    return entries.filter((e) => e.kind.startsWith(category + "."));
  }, [buyerId, category, mergedEvents]);

  const archivedInvoices = (state.archivedInvoices ?? []).filter((i) => i.buyerId === buyerId);

  return (
    <section id="timeline" className="no-print scroll-mt-28 space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-slate-600" />
          <h2 className="text-lg font-semibold">Activity timeline</h2>
        </div>
        <select
          aria-label="Filter activity timeline"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
        >
          <option value="all">All events</option>
          <option value="invoice">Invoices</option>
          <option value="payment">Payments</option>
          <option value="reply">Replies</option>
          <option value="promise">Promises</option>
          <option value="dispute">Disputes</option>
          <option value="draft">Drafts</option>
          <option value="handoff">Handoffs</option>
        </select>
      </div>

      <p className="text-xs text-slate-600">
        Read-only chronological record of buyer changes, invoices, receipts, drafts, replies, promises, and disputes. Historical or archived entries do not affect overdue totals unless active and confirmed.
      </p>

      {loadError && <p className="text-xs text-amber-800">{loadError}</p>}

      {archivedInvoices.length > 0 && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-semibold text-slate-700">Archived invoices (excluded from balances)</p>
          {archivedInvoices.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono">
                {inv.invoiceNumber} · {formatDateDisplay(inv.invoiceDate)} · {formatInrPaise(inv.principalPaise)}
              </span>
              <button
                type="button"
                disabled={!saved || readOnly}
                onClick={() => restoreInvoice(inv.id)}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 font-medium hover:bg-slate-100 disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" />
                Restore
              </button>
            </div>
          ))}
        </div>
      )}

      {timeline.length === 0 ? (
        <p className="text-xs text-slate-500">
          {loading ? "Loading activity history…" : "No activity events recorded yet for this buyer."}
        </p>
      ) : (
        <ol className="divide-y divide-slate-100">
          {timeline.map((event) => {
            const label = KIND_LABELS[event.kind] ?? event.kind;
            const badge = STATE_BADGE[event.reviewState] ?? STATE_BADGE.system;
            const invoiceNumber =
              typeof event.payload.invoiceNumber === "string" ? event.payload.invoiceNumber : null;
            const amountPaise =
              typeof event.payload.amountPaise === "number"
                ? event.payload.amountPaise
                : typeof event.payload.principalPaise === "number"
                  ? event.payload.principalPaise
                  : null;
            const summary = typeof event.payload.summary === "string" ? event.payload.summary : null;
            return (
              <li data-entity={event.entityId} tabIndex={-1} key={event.id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-900">{label}</span>
                    <span className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${badge}`}>
                      {event.reviewState}
                    </span>
                    <span className="text-[11px] text-slate-500">source: {event.source}</span>
                  </div>
                  {(invoiceNumber || amountPaise !== null) && (
                    <p className="font-mono text-xs text-slate-700 tabular-nums">
                      {invoiceNumber ?? ""}
                      {invoiceNumber && amountPaise !== null ? " · " : ""}
                      {amountPaise !== null ? formatInrPaise(amountPaise) : ""}
                    </p>
                  )}
                  {summary && <p className="break-words text-xs text-slate-600">{summary}</p>}
                  {event.supersedesEventId && (
                    <p className="font-mono text-[11px] text-slate-500">Supersedes: {event.supersedesEventId}</p>
                  )}
                  {event.supersededByEventId && (
                    <p className="font-mono text-[11px] text-amber-800">Superseded by: {event.supersededByEventId}</p>
                  )}
                </div>
                <div className="shrink-0 text-left font-mono text-[11px] text-slate-500 sm:text-right">
                  <div>{event.businessDate}</div>
                  <div>{event.recordedAt.slice(0, 19).replace("T", " ")} UTC</div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {nextCursor && (
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadMore()}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? "Loading…" : "Load earlier events"}
        </button>
      )}
    </section>
  );
}
