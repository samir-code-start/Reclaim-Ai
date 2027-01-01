import type { HistoryEvent } from "@/engine/history";
import { createEmptyState, type ReclaimState } from "./store";

export type Access = "owner" | "staff" | "ca";
export interface HistoryCursor {
  businessDate: string;
  recordedAt: string;
  seq: number;
  id: string;
}
export class AccessDenied extends Error {}
export class Conflict extends Error {
  constructor() { super("Workspace changed elsewhere. Compare and refresh."); }
}

export function workspaceClient(workspace:string, getToken:()=>Promise<string|null>) {
  const controller = new AbortController();
  let revision = -1;
  let role:Access | undefined;
  let queue = Promise.resolve();
  let conflict = false;
  let pending: {snapshot:ReclaimState; operation:string; expected:number; reversal?:string; events?:HistoryEvent[]} | undefined;

  async function headers() {
    const token = await getToken();
    controller.signal.throwIfAborted();
    if (!token) throw new AccessDenied();
    return { Authorization:"Bearer "+token, "x-reclaim-workspace":encodeURIComponent(workspace),
      "x-reclaim-revision":String(revision) };
  }
  async function request(command:string, params:object={}) {
    const response = await fetch("/api/workspace", {
      method:"POST", cache:"no-store", redirect:"error",
      headers:{...await headers(), "Content-Type":"application/json"},
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),
      body:JSON.stringify({command,params:{workspace,...params}}),
    });
    if ([401,403].includes(response.status)) throw new AccessDenied();
    if (response.status === 413) throw Error("Workspace exceeds the 4 MiB snapshot limit.");
    if (!response.ok) throw Error("Workspace unavailable");
    const row = await response.json();
    controller.signal.throwIfAborted();
    if (row?.workspace !== workspace) throw new AccessDenied();
    return row;
  }
  async function read() {
    const row = await request("read");
    const state:ReclaimState = row.revision===0 && row.snapshot===null ? createEmptyState() : row.snapshot;
    if (!Number.isSafeInteger(row.revision) || row.revision<0 || row.role!=="owner"
      || state?.version!==1 || state.isJudgeMode!==false || state.sampleLoaded
      || !state.profile || !state.settings || !state.checklist || !Array.isArray(state.buyers)
      || !Array.isArray(state.invoices) || !Array.isArray(state.payments)) throw Error("Unsupported workspace");
    return {state, revision:row.revision as number, role:row.role as Access};
  }
  async function post() {
    if (!pending) return;
    const row = await request("save",pending);
    if (row.conflict) {
      conflict=true;
      throw new Conflict();
    }
    if (row.operation!==pending.operation || row.revision!==revision+1) throw Error("Unacknowledged save");
    revision=row.revision;
    pending=undefined;
  }
  return {
    headers, read, workspace,
    close() { controller.abort(); },
    async load() {
      const row = await read();
      revision=row.revision;
      role=row.role;
      return row.state;
    },
    async fresh() {
      const row=await read();
      if (role!==row.role) throw new AccessDenied();
      if (revision!==row.revision || pending || conflict) throw new Conflict();
      return row;
    },
    async verifyAccess() {
      const row=await read();
      if (row.role!==role) throw new AccessDenied();
    },
    async readHistory(options?: { buyerId?: string; limit?: number; cursor?: HistoryCursor }) {
      const row = await request("readHistory", {
        ...(options?.buyerId ? { buyerId: options.buyerId } : {}),
        ...(options?.limit ? { limit: options.limit } : {}),
        ...(options?.cursor ? { cursor: options.cursor } : {}),
      });
      return {
        events: (Array.isArray(row.events) ? row.events : []) as HistoryEvent[],
        nextCursor: (row.nextCursor ?? null) as HistoryCursor | null,
      };
    },
    get role(){return role;},
    get revision(){return revision;},
    save(snapshot:ReclaimState,reversal?:string,events?:HistoryEvent[]) {
      queue=queue.catch(()=>undefined).then(async()=>{
        if (role==="ca" || revision<0 || snapshot.isJudgeMode || snapshot.sampleLoaded) throw Error("Workspace not writable");
        if (conflict) throw new Conflict();
        // Resolve an unknown outcome before posting a subsequent edit.
        const retry=pending?.snapshot===snapshot;
        await post();
        if (retry) return;
        const operation = events?.[0]?.operationId ?? crypto.randomUUID();
        const stamped = events?.length
          ? events.map((e, seq) => ({ ...e, operationId: operation, seq }))
          : undefined;
        pending={snapshot,reversal,operation,expected:revision,...(stamped ? { events: stamped } : {})};
        await post();
      });
      return queue;
    },
  };
}
