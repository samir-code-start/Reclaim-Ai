"use client";

import { workspaceClient, Conflict, AccessDenied } from "@/lib/workspace";
import { useRouter } from "next/navigation";
import { WorkspaceBar } from "./WorkspaceBar";
import { useAuth } from "./AuthProvider";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { breakPromiseTies } from "@/engine/promises";
import { computeAllBuyerCases, policyVersion, todayIstIso } from "@/engine";
import { computeSnapshotHistoryDiff } from "@/engine/history";
import { identityKey, invoiceMatch, receiptIssue, reconcile } from "@/engine/posting";
import { openWorkspace, switchDemo, WorkspaceChanged } from "@/lib/local-workspace";
import type { ParsedCsvInvoiceRow } from "@/engine/csv";
import type {
  Buyer,
  BuyerCaseResult,
  Invoice,
  IsoDate,
  Payment,
  SupplierProfile,
} from "@/engine/types";
import {
  createEmptyState,
  engineSettings,
  mergeSampleData,
  uid,
  type AppSettingsState,
  type JudgeChecklistState,
  type ReclaimState,
  type WorkspaceFact,
} from "@/lib/store";

interface ReclaimContextValue {
  cloud?: ReturnType<typeof workspaceClient>;
  workspaceBar?: React.ReactNode;
  hydrated: boolean;
  saved: boolean;
  readOnly:boolean;
  ensureCurrent:()=>Promise<boolean>;
  toggleDemo: () => void;
  recordFact:(fact:WorkspaceFact)=>void;
  asOf: IsoDate;
  bankRateBps: number;
  state: ReclaimState;
  cases: BuyerCaseResult[];
  getCaseById: (buyerId: string) => BuyerCaseResult | null;
  loadSampleData: () => void;
  resetDemo: () => void;
  updateSettings: (patch: Partial<AppSettingsState>) => void;
  updateProfile: (patch: Partial<SupplierProfile>) => void;
  addBuyer: (buyer: Buyer) => void;
  updateBuyer: (buyer: Buyer) => void;
  deleteBuyer: (buyerId: string) => void;
  archiveBuyer: (buyerId: string) => string | null;
  restoreBuyer: (buyerId: string) => void;
  addInvoice: (invoice: Invoice, newBuyer?: Buyer) => string | null;
  reviewHeld: (original: Invoice, replacement: Invoice | null) => string | null;
  updateInvoice: (invoice: Invoice) => void;
  deleteInvoice: (invoiceId: string) => void;
  archiveInvoice: (invoiceId: string) => string | null;
  restoreInvoice: (invoiceId: string) => void;
  confirmInvoice: (invoiceId: string, patch?: Partial<Invoice>) => void;
  bulkImportCsv: (rows: ParsedCsvInvoiceRow[], holdForReview?: boolean) => number;
  addPayment: (payment: Payment) => string | null;
  deletePayment: (paymentId: string) => void;
  markChecklist: (key: keyof JudgeChecklistState) => void;
}

const ReclaimContext = createContext<ReclaimContextValue | null>(null);

export function ReclaimProvider({ children }: { children: React.ReactNode }) {
  const {configured, user, sessionSynced, judgeMode} = useAuth();
  const scope = judgeMode ? "demo" : configured ? (sessionSynced && user ? "account-" + user.uid : "guest") : "local";
  return <Selection key={scope} scope={scope}>{children}</Selection>;
}

function Selection({scope,children}:{scope:string;children:React.ReactNode}) {
  const router=useRouter();
  const [generation,setGeneration]=useState(0);
  const refresh=useCallback(()=>{
    router.replace("/dashboard");
    setGeneration(n=>n+1);
  },[router]);
  return <Workspace key={generation} scope={scope} id={scope.startsWith("account-") ? scope.slice(8) : ""} refresh={refresh}>{children}</Workspace>;
}

function Workspace({children,scope,id,refresh}:{children:React.ReactNode;scope:string;id:string;refresh:()=>void}) {
  const {getIdToken,signOut}=useAuth();
  const [cloud,setCloud]=useState<ReturnType<typeof workspaceClient>>();
  const [denied,setDenied]=useState(false);
  const [workspace,setWorkspace] = useState<Awaited<ReturnType<typeof openWorkspace>>>();
  const queue = React.useRef(Promise.resolve());
  const readOnly = cloud?.role==="ca";
  const [conflict,setConflict]=useState(false);
  const [issue, setIssue] = useState("");
  const [persisted, setPersisted] = useState<ReclaimState | null>(null);
  const last = React.useRef<ReclaimState | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [state, setState] = useState<ReclaimState>(() => createEmptyState(false));
  const [systemToday,setSystemToday]=useState(()=>todayIstIso());
  useEffect(()=>{
    let timer:number;
    const refreshDate=()=>{
      window.clearTimeout(timer);
      const now=new Date();
      const today=todayIstIso(now);
      setSystemToday(today);
      const next=new Date(today+"T00:00:00+05:30").getTime()+86400000;
      timer=window.setTimeout(refreshDate,Math.max(1,next-now.getTime()));
    };
    refreshDate();
    window.addEventListener("focus",refreshDate);
    document.addEventListener("visibilitychange",refreshDate);
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener("focus",refreshDate);
      document.removeEventListener("visibilitychange",refreshDate);
    };
  },[]);
  const asOf = state.settings.asOfOverride ?? systemToday;
  const bankRateBps = state.settings.bankRateBps;

  const onError = useCallback((error: unknown) => {
    if (id) {
      if (error instanceof AccessDenied) setDenied(true);
      if (error instanceof Conflict) setConflict(true);
      setIssue(error instanceof Conflict ? "The server has a newer revision. Compare changes before refreshing." :
        "Cloud sync failed. Keep this tab open and reconnect. No browser copy was saved.");
      return;
    }
    setIssue(error instanceof WorkspaceChanged
      ? "This workspace changed in another tab. Reload to see the latest records. Unsaved changes will be lost on reload."
      : "Browser storage unavailable. Check site permissions and free space. Keep this tab open to retry unsaved changes.");
  }, [id]);

  useEffect(() => {
    let active = true;
    let opened: Awaited<ReturnType<typeof openWorkspace>> | undefined;
    const remote=id ? workspaceClient(id,getIdToken) : undefined;
    async function open():Promise<Awaited<ReturnType<typeof openWorkspace>>> {
      if (!remote) return openWorkspace(scope);
      const initial=await remote.load();
      if (active) setCloud(remote);
      let previous=initial;
      return {initial,close:remote.close, async check(){await remote.fresh();},
        async save(snapshot:ReclaimState){
          const removed=previous.payments.filter(p=>!snapshot.payments.some(next=>next.id===p.id));
          if (removed.length>1) throw Error("Reverse one receipt at a time");
          // React can batch several commits. Keep their event IDs for the local/remote merge.
          const known = new Set(previous.historyEvents?.map(event => event.id));
          const added = snapshot.historyEvents?.filter(event => !known.has(event.id)) ?? [];
          const events = added.length ? added : computeSnapshotHistoryDiff(previous,snapshot,{
            operationId:crypto.randomUUID(),
            businessDate:snapshot.settings.asOfOverride ?? todayIstIso(),
            recordedAt:new Date().toISOString(),
          });
          await remote.save(snapshot,removed[0]?.id,events);
          previous=snapshot;
        }};
    }
    void open().then(client => {
      if (!active) return client.close();
      opened = client;
      setWorkspace(client);
      last.current = client.initial;
      setState(client.initial);
      setPersisted(client.initial);
      setHydrated(true);
    }).catch(error => { if (active) onError(error); });
    return () => { active = false; remote?.close(); opened?.close(); };
  }, [onError,scope,id,getIdToken]);

  const persist = useCallback((snapshot: ReclaimState) => {
    if (!workspace) return;
    last.current = snapshot;
    setIssue("");
    queue.current = queue.current.then(async () => {
      await workspace.save(snapshot);
      if (last.current === snapshot) setPersisted(snapshot);
    }).catch(onError);
  }, [workspace,onError]);

  useEffect(() => {
    if (hydrated && last.current !== state) persist(state);
  }, [state, hydrated, persist]);

  const saved = hydrated && persisted === state && !issue;
  const ensureCurrent = useCallback(async () => {
    if (!workspace || !saved || last.current!==state) return false;
    try {
      await workspace.check();
      return last.current === state;
    } catch (error) { onError(error); return false; }
  }, [workspace,saved,state,onError]);

  useEffect(() => {
    if (!workspace || !saved) return;
    const check = () => { void ensureCurrent(); };
    window.addEventListener("focus",check);
    window.addEventListener("pageshow",check);
    workspace.channel?.addEventListener("message",check);
    return () => {
      window.removeEventListener("focus",check);
      window.removeEventListener("pageshow",check);
      workspace.channel?.removeEventListener("message",check);
    };
  }, [workspace,saved,ensureCurrent]);

  useEffect(()=>{
    if (!cloud || denied) return;
    const verify=()=>{void cloud.verifyAccess().catch(error=>{
      if (error instanceof AccessDenied) onError(error);
    });};
    const timer=window.setInterval(verify,15000);
    if (!saved) window.addEventListener("focus",verify);
    return ()=>{clearInterval(timer); window.removeEventListener("focus",verify);};
  },[cloud,denied,onError,saved]);

  const toggleDemo = useCallback(() => {
    if (!saved) return;
    try { switchDemo(!state.isJudgeMode); } catch (error) { onError(error); }
  }, [saved,state.isJudgeMode,onError]);

  const commit = useCallback((updater: (prev: ReclaimState) => ReclaimState) => {
    if (!issue && !readOnly) setState(prev=>{
      const next=updater(prev);
      if (next===prev) return next;
      const recordedAt = new Date().toISOString();
      const businessDate = next.settings.asOfOverride ?? systemToday;
      const emitted = computeSnapshotHistoryDiff(prev, next, {
        operationId: uid("op"),
        businessDate,
        recordedAt,
      });
      const historyEvents = emitted.length
        ? [...(next.historyEvents ?? prev.historyEvents ?? []), ...emitted].slice(-500)
        : next.historyEvents;
      const withHistory = historyEvents ? { ...next, historyEvents } : next;
      if (withHistory.settings.policyVersion===policyVersion) return withHistory;
      return {...withHistory,settings:{...withHistory.settings,policyVersion}};
    });
  }, [issue,readOnly,systemToday]);

  const recordFact=useCallback((fact:WorkspaceFact)=>{
    if (readOnly || (!saved && fact.reply) || (state.isJudgeMode && fact.reply?.method !== "sample")) return;
    commit(prev=>({...prev,facts:[...(prev.facts??[]).filter(f=>f.id!==fact.id),fact]}));
  },[commit,state.isJudgeMode,saved,readOnly]);

  const loadSampleData = useCallback(() => {
    if (state.isJudgeMode) setState((prev) => mergeSampleData(prev));
  }, [state.isJudgeMode]);

  const resetDemo = useCallback(() => {
    if (state.isJudgeMode) setState(createEmptyState(true));
  }, [state.isJudgeMode]);

  const updateSettings = useCallback(
    (patch: Partial<AppSettingsState>) => {
      commit((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [commit],
  );

  const updateProfile = useCallback(
    (patch: Partial<SupplierProfile>) => {
      commit((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
    },
    [commit],
  );

  const addBuyer = useCallback(
    (buyer: Buyer) => {
      commit((prev) => ({ ...prev, buyers: [buyer, ...prev.buyers] }));
    },
    [commit],
  );

  const updateBuyer = useCallback(
    (buyer: Buyer) => {
      commit((prev) => ({
        ...prev,
        buyers: prev.buyers.map((b) => (b.id === buyer.id ? buyer : b)),
      }));
    },
    [commit],
  );

  const archiveBuyer = useCallback(
    (buyerId: string): string | null => {
      if (!saved || readOnly) return "Wait until your changes are saved.";
      if (state.payments.some((p) => p.buyerId === buyerId)) {
        return "Reverse allocated receipts for this buyer before archiving.";
      }
      commit((prev) => {
        const buyer = prev.buyers.find((b) => b.id === buyerId);
        if (!buyer) return prev;
        const buyerInvoices = prev.invoices.filter((i) => i.buyerId === buyerId);
        return {
          ...prev,
          buyers: prev.buyers.filter((b) => b.id !== buyerId),
          invoices: prev.invoices.filter((i) => i.buyerId !== buyerId),
          archivedBuyers: [buyer, ...(prev.archivedBuyers ?? []).filter((b) => b.id !== buyerId)],
          archivedInvoices: [
            ...buyerInvoices,
            ...(prev.archivedInvoices ?? []).filter((i) => i.buyerId !== buyerId),
          ],
        };
      });
      return null;
    },
    [commit, readOnly, saved, state.payments],
  );

  const restoreBuyer = useCallback(
    (buyerId: string) => {
      if (!saved || readOnly) return;
      commit((prev) => {
        const buyer = (prev.archivedBuyers ?? []).find((b) => b.id === buyerId);
        if (!buyer) return prev;
        const restoredInvoices = (prev.archivedInvoices ?? []).filter((i) => i.buyerId === buyerId);
        return {
          ...prev,
          buyers: [buyer, ...prev.buyers.filter((b) => b.id !== buyerId)],
          invoices: [...restoredInvoices, ...prev.invoices],
          archivedBuyers: (prev.archivedBuyers ?? []).filter((b) => b.id !== buyerId),
          archivedInvoices: (prev.archivedInvoices ?? []).filter((i) => i.buyerId !== buyerId),
        };
      });
    },
    [commit, readOnly, saved],
  );

  const deleteBuyer = useCallback(
    (buyerId: string) => {
      if (!state.isJudgeMode) {
        void archiveBuyer(buyerId);
        return;
      }
      commit((prev) => ({
        ...prev,
        buyers: prev.buyers.filter((b) => b.id !== buyerId),
        invoices: prev.invoices.filter((i) => i.buyerId !== buyerId),
        payments: prev.payments.filter((p) => p.buyerId !== buyerId),
      }));
    },
    [archiveBuyer, commit, state.isJudgeMode],
  );

  const addInvoice = useCallback((invoice: Invoice, newBuyer?: Buyer) => {
    if (!saved) return "Wait until your changes are saved.";
    const match = invoiceMatch(invoice, state.invoices);
    if (match) return match.reason;
    if (newBuyer && state.buyers.some(b => identityKey(b.name) === identityKey(newBuyer.name))) {
      return "A buyer with this name exists. Verify the registration and choose the correct existing buyer.";
    }
    if (!state.buyers.some(b => b.id === invoice.buyerId) && newBuyer?.id !== invoice.buyerId) {
      return "Select the buyer again.";
    }
    commit(prev => {
      if (invoiceMatch(invoice, prev.invoices)) return prev;
      return {
        ...prev, buyers: newBuyer ? [newBuyer, ...prev.buyers] : prev.buyers,
        invoices: [invoice, ...prev.invoices],
        checklist: { ...prev.checklist,
          uploadedInvoice: prev.checklist.uploadedInvoice || invoice.provenance === "ai-suggested",
          confirmedInvoice: prev.checklist.confirmedInvoice || invoice.status === "confirmed" },
      };
    });
    return null;
  }, [state, saved, commit]);

  const reviewHeld = useCallback((original: Invoice, replacement: Invoice | null) => {
    if (!saved || readOnly || state.isJudgeMode || original.status !== "unconfirmed" ||
        !state.invoices.includes(original) || state.payments.some(p => p.invoiceId === original.id) ||
        state.facts?.some(f => f.invoiceId === original.id)) {
      return "This hold cannot be changed. Reload and check linked records.";
    }
    if (replacement) {
      if (replacement.id !== original.id || replacement.buyerId !== original.buyerId)
        return "Review the original buyer first.";
      const match = invoiceMatch(replacement, state.invoices.filter(i => i.id !== original.id));
      if (match) return match.reason;
    }
    const recordedAt = new Date().toISOString();
    commit(prev => {
      if (!prev.invoices.includes(original)) return prev;
      return {
        ...prev,
        invoices: replacement ? prev.invoices.map(i => i === original ? replacement : i)
          : prev.invoices.filter(i => i !== original),
        invoiceReviews: [...(prev.invoiceReviews ?? []), {
          original, decision: replacement ? "corrected" : "rejected", recordedAt,
        }],
        checklist: { ...prev.checklist, confirmedInvoice: prev.checklist.confirmedInvoice || replacement?.status === "confirmed" },
      };
    });
    return null;
  }, [commit, readOnly, saved, state]);

  const updateInvoice = useCallback(
    (invoice: Invoice) => {
      commit((prev) => ({
        ...prev,
        invoices: prev.invoices.map((i) => (i.id === invoice.id ? invoice : i)),
      }));
    },
    [commit],
  );

  const archiveInvoice = useCallback(
    (invoiceId: string): string | null => {
      if (!saved || readOnly) return "Wait until your changes are saved.";
      if (state.payments.some((p) => p.invoiceId === invoiceId)) {
        return "Reverse allocated receipts for this invoice before archiving.";
      }
      commit((prev) => {
        const invoice = prev.invoices.find((i) => i.id === invoiceId);
        if (!invoice) return prev;
        return {
          ...prev,
          invoices: prev.invoices.filter((i) => i.id !== invoiceId),
          archivedInvoices: [invoice, ...(prev.archivedInvoices ?? []).filter((i) => i.id !== invoiceId)],
        };
      });
      return null;
    },
    [commit, readOnly, saved, state.payments],
  );

  const restoreInvoice = useCallback(
    (invoiceId: string) => {
      if (!saved || readOnly) return;
      commit((prev) => {
        const invoice = (prev.archivedInvoices ?? []).find((i) => i.id === invoiceId);
        if (!invoice) return prev;
        if (!prev.buyers.some((b) => b.id === invoice.buyerId)) return prev;
        return {
          ...prev,
          invoices: [invoice, ...prev.invoices.filter((i) => i.id !== invoiceId)],
          archivedInvoices: (prev.archivedInvoices ?? []).filter((i) => i.id !== invoiceId),
        };
      });
    },
    [commit, readOnly, saved],
  );

  const deleteInvoice = useCallback(
    (invoiceId: string) => {
      if (!state.isJudgeMode) {
        void archiveInvoice(invoiceId);
        return;
      }
      commit((prev) => ({
        ...prev,
        invoices: prev.invoices.filter((i) => i.id !== invoiceId),
        payments: prev.payments.filter((p) => p.invoiceId !== invoiceId),
      }));
    },
    [archiveInvoice, commit, state.isJudgeMode],
  );

  const confirmInvoice = useCallback(
    (invoiceId: string, patch?: Partial<Invoice>) => {
      commit((prev) => ({
        ...prev,
        invoices: prev.invoices.map((i) =>
          i.id === invoiceId
            ? {
                ...i,
                ...patch,
                status: "confirmed",
                provenance: "confirmed",
              }
            : i,
        ),
        checklist: {
          ...prev.checklist,
          confirmedInvoice: true,
        },
      }));
    },
    [commit],
  );

  const bulkImportCsv = useCallback((rows: ParsedCsvInvoiceRow[], holdForReview: boolean = false) => {
    if (!saved) return 0;
    const { additions } = reconcile(rows, state.buyers, state.invoices);
    if (!additions.length) return 0;
    const createdAt = todayIstIso();
    const created = new Map<string, Buyer>();
    const added = additions.map(({row, buyerId}): Invoice => {
      const key = identityKey(row.buyerName);
      if (!buyerId) {
        const buyer = created.get(key) ?? {
          id: uid("buyer"), name: row.buyerName, email: row.buyerEmail, phone: row.buyerPhone,
          gstin: row.buyerGstin || undefined, provenance: "manual", createdAt,
        };
        created.set(key, buyer);
        buyerId = buyer.id;
      }
      return {
        id: uid("inv"), buyerId, invoiceNumber: row.invoiceNumber, invoiceDate: row.invoiceDate,
        deliveryDate: row.deliveryDate, acceptanceDate: row.acceptanceDate, principalPaise: row.principalPaise,
        hasWrittenAgreement: row.hasWrittenAgreement, agreedCreditDays: row.agreedCreditDays,
        status: holdForReview ? "unconfirmed" : "confirmed",
        provenance: holdForReview ? "manual" : "confirmed",
        unreadableFields: [], fieldQuotes: {}, createdAt,
      };
    });
    commit(prev => prev.invoices !== state.invoices || prev.buyers !== state.buyers ? prev : ({
      ...prev, buyers: [...created.values(), ...prev.buyers], invoices: [...added, ...prev.invoices],
      checklist: {...prev.checklist, confirmedInvoice: prev.checklist.confirmedInvoice || !holdForReview},
    }));
    return added.length;
  }, [commit, saved, state]);

  const addPayment = useCallback((payment: Payment) => {
    if (!saved) return "Wait until your changes are saved.";
    const today = todayIstIso();
    const error = receiptIssue(state.invoices, state.payments, payment, asOf, today);
    if (error) return error;
    commit(prev => receiptIssue(prev.invoices, prev.payments, payment, asOf, today) ? prev : ({
      ...prev, payments: [payment, ...prev.payments],
      checklist: {...prev.checklist, recordedPayment: true},
    }));
    return null;
  }, [asOf, commit, saved, state]);

  const deletePayment = useCallback(
    (paymentId: string) => {
      if (!saved || readOnly || !state.payments.some(p=>p.id===paymentId)) return;
      commit((prev) => ({
        ...prev,
        payments: prev.payments.filter((p) => p.id !== paymentId),
      }));
    },
    [commit,saved,readOnly,state.payments],
  );

  const markChecklist = useCallback(
    (key: keyof JudgeChecklistState) => {
      if (!state.isJudgeMode) return;
      commit((prev) => ({
        ...prev,
        checklist: {
          ...prev.checklist,
          [key]: true,
        },
      }));
    },
    [commit,state.isJudgeMode],
  );

  const cases = useMemo(
    () => breakPromiseTies(
      computeAllBuyerCases(state.buyers,state.invoices,state.payments,state.profile,asOf,engineSettings(state,asOf)),
      state.facts ?? [],
    ),
    [state,asOf],
  );

  const getCaseById = useCallback(
    (buyerId:string) => cases.find(c=>c.buyer.id===buyerId)??null,
    [cases],
  );

  const workspaceBar=useMemo(()=>cloud && <WorkspaceBar remote={cloud} saved={saved}
    refresh={refresh} onError={onError} state={state} issue={issue}/>,[cloud,saved,refresh,onError,state,issue]);
  const value = useMemo<ReclaimContextValue>(
    () => ({
      hydrated,
      saved,
      cloud, workspaceBar, readOnly, ensureCurrent, toggleDemo, recordFact,
      asOf,
      bankRateBps,
      state,
      cases,
      getCaseById,
      loadSampleData,
      resetDemo,
      updateSettings,
      updateProfile,
      addBuyer,
      updateBuyer,
      deleteBuyer,
      archiveBuyer,
      restoreBuyer,
      addInvoice,
      reviewHeld, updateInvoice,
      deleteInvoice,
      archiveInvoice,
      restoreInvoice,
      confirmInvoice,
      bulkImportCsv,
      addPayment,
      deletePayment,
      markChecklist,
    }),
    [
      hydrated,
      saved,
      cloud, workspaceBar, readOnly, ensureCurrent, toggleDemo, recordFact,
      asOf,
      bankRateBps,
      state,
      cases,
      getCaseById,
      loadSampleData,
      resetDemo,
      updateSettings,
      updateProfile,
      addBuyer,
      updateBuyer,
      deleteBuyer,
      archiveBuyer,
      restoreBuyer,
      addInvoice,
      reviewHeld, updateInvoice,
      deleteInvoice,
      archiveInvoice,
      restoreInvoice,
      confirmInvoice,
      bulkImportCsv,
      addPayment,
      deletePayment,
      markChecklist,
    ],
  );

  if (denied || (id && issue && !hydrated)) return <section role="alert" className="mx-auto my-12 max-w-md space-y-4 rounded-xl border bg-white p-6">
    <h1 className="font-semibold">{denied ? "Access changed or session expired" : issue}</h1>
    <button className="underline" onClick={()=>refresh()}>Retry my workspace</button>{" "}
    <button className="underline" onClick={()=>void signOut()}>Sign out</button>
  </section>;
  if (!hydrated) return <p role="status" className="p-6 text-center">
    {issue || (id ? "Checking cloud access…" : "Opening your local workspace…")} {issue && <button onClick={() => location.reload()}>Retry</button>}
  </p>;
  return <ReclaimContext.Provider value={value}>
    {issue && <div role="alert" className="bg-amber-100 p-3 text-center text-sm">{issue} {!id && <button className="underline" onClick={() => location.reload()}>Reload workspace</button>} {hydrated && !conflict && persisted!==state && <>
      Changes are unsaved. Keep this tab open. <button className="underline" onClick={() => void persist(state)}>Retry save</button>
    </>}</div>}
    {hydrated && !issue && !saved && <div role="status" className="text-center text-sm">Saving workspace…</div>}
    {children}
  </ReclaimContext.Provider>;
}

export function useReclaim() {
  const ctx = useContext(ReclaimContext);
  if (!ctx) throw new Error("useReclaim must be used within ReclaimProvider");
  return ctx;
}
