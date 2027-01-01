import { createEmptyState, mergeSampleData, migrateState, type ReclaimState } from "./store";

export const DEMO_KEY = "reclaim-synthetic-v1";
const DATABASE = "reclaim-local-v1";
const REVISIONS = "revisions";

export class WorkspaceChanged extends Error {}

export function switchDemo(active: boolean) {
  if (active) {
    sessionStorage.setItem(DEMO_KEY, JSON.stringify(mergeSampleData(createEmptyState(true))));
    sessionStorage.setItem("reclaim-demo-active", "1");
  } else {
    sessionStorage.removeItem("reclaim-demo-active");
    sessionStorage.removeItem(DEMO_KEY);
  }
  window.location.replace("/dashboard");
}

function validate(value: ReclaimState, demo: boolean) {
  if (value?.version !== 1 || value.isJudgeMode !== demo || (!demo && value.sampleLoaded) ||
    !value.profile || !value.settings || !Array.isArray(value.payments) ||
    !Array.isArray(value.invoices) || !Array.isArray(value.buyers)) {
    throw Error("Unsupported workspace");
  }
  return migrateState(value);
}

// IndexedDB serializes read/write transactions across tabs. Each successful
// commit adds a revision and retains prior records, including reversed receipts.
export async function openWorkspace(scope: string) {
  if (scope === "demo") {
    const raw = sessionStorage.getItem(DEMO_KEY);
    return {
      initial: raw ? validate(JSON.parse(raw), true) : createEmptyState(true),
      async save(state: ReclaimState) {
        if (!state.isJudgeMode || sessionStorage.getItem("reclaim-demo-active") !== "1") throw new WorkspaceChanged();
        sessionStorage.setItem(DEMO_KEY, JSON.stringify(state));
      },
      async check() {
        if (sessionStorage.getItem("reclaim-demo-active") !== "1") throw new WorkspaceChanged();
      },
      close() {},
    };
  }
  if (scope === "guest") return {initial:createEmptyState(), async save(){ throw Error("Sign in required"); }, async check(){}, close(){}};
  if (scope !== "local") throw Error("Private records require cloud storage");
  const database = DATABASE;
  const db = await new Promise<IDBDatabase>((resolve,reject) => {
    const request = indexedDB.open(database,1);
    request.onupgradeneeded = () => request.result.createObjectStore(REVISIONS);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  db.onversionchange = () => db.close();
  let revision = 0;
  const latest = (load = false, snapshot?: ReclaimState) => new Promise<ReclaimState | undefined>((resolve,reject) => {
    const tx = db.transaction(REVISIONS, snapshot ? "readwrite" : "readonly");
    const store = tx.objectStore(REVISIONS);
    const cursor = store.openCursor(null, "prev");
    let result: ReclaimState | undefined;
    let next = revision;
    tx.onabort = () => reject(tx.error ?? new WorkspaceChanged());
    tx.oncomplete = () => {
      revision = next;
      resolve(result);
    };
    cursor.onsuccess = () => {
      const current = cursor.result;
      const head = Number(current?.key ?? 0);
      if (load) {
        next = head;
        result = current?.value;
      } else if (head !== revision) {
        tx.abort();
      } else if (snapshot) {
        next = head + 1;
        store.add(snapshot, next);
      }
    };
  });
  try {
    const existing = await latest(true);
    const initial = existing === undefined ? createEmptyState(false) : validate(existing,false);
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(database) : null;
    return {
      initial, channel,
      async save(state: ReclaimState) {
        if (state.isJudgeMode || state.sampleLoaded) throw Error("Sample workspace");
        await latest(false,state);
        channel?.postMessage("changed");
      },
      async check() { await latest(); },
      close() { channel?.close(); db.close(); },
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
