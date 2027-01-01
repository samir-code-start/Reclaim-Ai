import { getFirebaseAdminAuth } from "@/lib/firebase/admin";
import { isConfiguredValue, type SafeSessionUser } from "@/lib/auth/session-config";
import type { HistoryEvent } from "@/engine/history";
import { HistoryEventArraySchema, IsoDateSchema } from "@/lib/schemas";
import { isDeepStrictEqual } from "node:util";
import { createEmptyState, type ReclaimState } from "./store";

const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024; // 4 MiB matches Supabase check constraint

function isValidSnapshotShape(snapshot: unknown): snapshot is ReclaimState {
  if (!snapshot || typeof snapshot !== "object") return false;
  const s = snapshot as Record<string, unknown>;
  return (
    s.version === 1 &&
    s.isJudgeMode === false &&
    s.sampleLoaded === false &&
    Boolean(s.profile && typeof s.profile === "object") &&
    Boolean(s.settings && typeof s.settings === "object") &&
    Boolean(s.checklist && typeof s.checklist === "object") &&
    Array.isArray(s.buyers) &&
    Array.isArray(s.invoices) &&
    Array.isArray(s.payments)
  );
}

export async function ledgerRequest(req:Request, user:SafeSessionUser, command:string, params:object) {
  const denied = () => Response.json({error:"Access denied"},{status:403});
  const unavailable = (error="UNAVAILABLE", message="Workspace unavailable") =>
    Response.json({error,message},{status:503});
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  const data=params as {
    workspace?:string;
    expected?:number;
    operation?:string;
    snapshot?:ReclaimState;
    events?:HistoryEvent[];
    buyerId?:string;
    limit?:number;
    cursor?:{businessDate?:string;recordedAt?:string;seq?:number;id?:string};
  };
  if (!user.uid || data.workspace!==user.uid || !["read","save","readHistory"].includes(command)) return denied();
  if (user.isAnonymous || !token) return denied();
  if (!isConfiguredValue(base) || !isConfiguredValue(key) || !base.trim().startsWith("https://")) {
    return unavailable("STORAGE_NOT_CONFIGURED","Cloud storage is not configured.");
  }
  const storage=process.env.RECLAIM_STORAGE || "personal";
  if (storage!=="personal" && storage!=="ledger") {
    return unavailable("INVALID_STORAGE_MODE","Unsupported storage configuration.");
  }
  const identity=await getFirebaseAdminAuth()?.verifyIdToken(token,true).catch(()=>null);
  if (identity?.uid!==user.uid || identity?.role!=="authenticated" ||
      identity.firebase?.sign_in_provider!=="password") return denied();
  const json=(value:unknown)=>Response.json(value,{headers:{"Cache-Control":"private, no-store"}});
  const uid=user.uid;
  const {snapshot,expected,operation}=data;
  const historyEnabled = process.env.RECLAIM_HISTORY === "1";
  let validatedEvents: HistoryEvent[] = [];
  if (command==="save") {
    if (!isValidSnapshotShape(snapshot) ||
      typeof expected!=="number" || !Number.isSafeInteger(expected) || expected<0 ||
      typeof operation!=="string" || !operation || operation.length>128) {
      return Response.json({error:"Invalid save"},{status:400});
    }
    if (data.events !== undefined) {
      const parsedEvents = HistoryEventArraySchema.safeParse(data.events);
      if (!parsedEvents.success) {
        return Response.json({error:"Invalid history events"},{status:400});
      }
      if (parsedEvents.data.some((evt) => evt.operationId !== operation)) {
        return Response.json({error:"History event operation mismatch"},{status:400});
      }
      validatedEvents = parsedEvents.data;
    }
    const cleanForSize = historyEnabled
      ? (({historyEvents: _h, ...rest}) => { void _h; return rest; })(snapshot)
      : snapshot;
    const payloadBytes = Buffer.byteLength(JSON.stringify({...cleanForSize,_operation:operation}),"utf8");
    if (payloadBytes > MAX_SNAPSHOT_BYTES) {
      return Response.json(
        {error:"SNAPSHOT_TOO_LARGE",message:"Workspace exceeds the 4 MiB snapshot limit."},
        {status:413},
      );
    }
  }
  try {
    if (command==="readHistory") {
      if (!historyEnabled) {
        return json({workspace:uid,events:[],nextCursor:null,enabled:false});
      }
      const limit = Math.min(100, Math.max(1, Number.isInteger(data.limit) ? Number(data.limit) : 50));
      const url=new URL("/rest/v1/reclaim_history_events",base);
      url.searchParams.set("owner_id","eq."+uid);
      url.searchParams.set("select","id,operation_id,seq,workspace_revision,buyer_id,invoice_id,kind,entity_id,business_date,recorded_at,review_state,supersedes_event_id,source,payload");
      url.searchParams.set("order","business_date.desc,recorded_at.desc,seq.desc,id.desc");
      url.searchParams.set("limit",String(limit+1));
      if (data.buyerId) {
        if (typeof data.buyerId !== "string" || data.buyerId.length > 128) {
          return Response.json({error:"Invalid buyer filter"},{status:400});
        }
        url.searchParams.set("buyer_id","eq."+data.buyerId);
      }
      if (data.cursor) {
        const {businessDate,recordedAt,seq,id}=data.cursor;
        if (!businessDate || !IsoDateSchema.safeParse(businessDate).success ||
          !recordedAt || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(recordedAt) ||
          !Number.isFinite(Date.parse(recordedAt)) || typeof seq!=="number" || !Number.isSafeInteger(seq) || seq<0 ||
          typeof id!=="string" || !/^[\w:.-]{1,200}$/.test(id))
          return Response.json({error:"Invalid cursor"},{status:400});
        // Preserve PostgreSQL microseconds and include every ordering key.
        const day="business_date.eq."+businessDate;
        const same=day+",recorded_at.eq."+recordedAt;
        url.searchParams.set("or",`(business_date.lt.${businessDate},and(${day},recorded_at.lt.${recordedAt}),and(${same},seq.lt.${seq}),and(${same},seq.eq.${seq},id.lt.${id}))`);
      }
      const result=await fetch(url,{
        method:"GET",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{Authorization:"Bearer "+token,apikey:key},
      });
      if (!result.ok) return [401,403].includes(result.status)?denied():unavailable();
      const rows=await result.json();
      if (!Array.isArray(rows)) return unavailable("MALFORMED_HISTORY","History response could not be verified.");
      const hasMore = rows.length > limit;
      const slice = hasMore ? rows.slice(0, limit) : rows;
      const events: HistoryEvent[] = slice.map((r: Record<string, unknown>) => ({
        id: String(r.id),
        operationId: String(r.operation_id),
        seq: Number(r.seq),
        workspaceRevision: Number(r.workspace_revision),
        buyerId: r.buyer_id === null ? null : String(r.buyer_id),
        invoiceId: r.invoice_id === null ? null : String(r.invoice_id),
        kind: r.kind as HistoryEvent["kind"],
        entityId: String(r.entity_id),
        businessDate: String(r.business_date),
        recordedAt: String(r.recorded_at),
        reviewState: r.review_state as HistoryEvent["reviewState"],
        supersedesEventId: r.supersedes_event_id === null ? null : String(r.supersedes_event_id),
        source: String(r.source),
        payload: (r.payload && typeof r.payload === "object" ? r.payload : {}) as Record<string, unknown>,
      }));
      const last = events[events.length - 1];
      return json({
        workspace: uid,
        events,
        nextCursor: hasMore && last ? { businessDate: last.businessDate, recordedAt: last.recordedAt, seq: last.seq, id: last.id } : null,
        enabled: true,
      });
    }
    if (storage==="personal") {
      if (command==="save" && historyEnabled) {
        const cleanSnapshot = (({historyEvents: _h, ...rest}) => { void _h; return rest; })(snapshot!);
        const result=await fetch(new URL("/rest/v1/rpc/reclaim_save_with_history",base),{
          method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000),
          headers:{Authorization:"Bearer "+token,apikey:key,"Content-Type":"application/json"},
          body:JSON.stringify({
            p_owner_id:uid,
            p_expected:expected,
            p_operation:operation,
            p_snapshot:cleanSnapshot,
            p_events:validatedEvents,
          }),
        });
        if (!result.ok) return [401,403].includes(result.status)?denied():unavailable("HISTORY_SAVE_FAILED","Atomic save with history failed.");
        const row=await result.json();
        if (row?.workspace!==uid) return denied();
        return json(row);
      }
      const url=new URL("/rest/v1/reclaim_workspaces",base);
      url.searchParams.set("owner_id","eq."+uid);
      url.searchParams.set("select","owner_id,revision,snapshot");
      const headers={Authorization:"Bearer "+token,apikey:key,"Content-Type":"application/json",Prefer:"return=representation"};
      const send=(target:URL,method:string,body?:object)=>fetch(target,{method,headers,
        cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),body:JSON.stringify(body)});
      const fail=(result:Response)=>[401,403].includes(result.status)?denied():unavailable();
      if (command==="save") {
        const target=new URL(url);
        const revision=expected!+1;
        const values={revision,snapshot:{...snapshot,_operation:operation}};
        if (expected===0) target.searchParams.delete("owner_id");
        else target.searchParams.set("revision","eq."+expected);
        const result=expected===0 ? await send(target,"POST",{...values,owner_id:uid})
          : await send(target,"PATCH",values);
        if (!result.ok && result.status!==409) return fail(result);
        if (result.ok) {
          const rows=await result.json();
          if (rows.length===1 && rows[0].owner_id===uid && rows[0].revision===revision &&
            rows[0].snapshot?._operation===operation) return json({workspace:uid,revision,operation});
        }
      }
      const result=await send(url,"GET");
      if (!result.ok) return fail(result);
      const rows=await result.json();
      if (!Array.isArray(rows) || rows.length>1 || (rows.length && rows[0]?.owner_id!==uid)) return denied();
      const row=rows[0];
      const revision=row?.revision??0;
      if (row && (!Number.isSafeInteger(revision) || revision<1 || !isValidSnapshotShape(row.snapshot))) {
        return unavailable("MALFORMED_SNAPSHOT","Stored workspace format could not be verified.");
      }
      if (command==="save") {
        // A retry after a lost response must match both the operation and the exact content.
        if (revision===expected!+1 && isDeepStrictEqual(row?.snapshot,{...snapshot,_operation:operation}))
          return json({workspace:uid,revision,operation});
        return json({workspace:uid,revision,conflict:true});
      }
      const state=row ? {...row.snapshot} : null;
      if (state) delete state._operation;
      return json({workspace:uid,revision,snapshot:state,role:"owner"});
    }
    const result=await fetch(new URL("/rest/v1/rpc/reclaim_ledger",base),{
      method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000),
      headers:{Authorization:"Bearer "+token,apikey:key,"Content-Type":"application/json"},
      body:JSON.stringify({command,params}),
    });
    if (!result.ok) return [401,403].includes(result.status) ? denied() : unavailable();
    const row=await result.json();
    if (row.workspace!==uid || (command==="read" && row.role!=="owner")) return denied();
    if (command==="read" && row.snapshot!==null && !isValidSnapshotShape(row.snapshot)) {
      return unavailable("MALFORMED_SNAPSHOT","Stored workspace format could not be verified.");
    }
    const cleaned = command==="read" && row.snapshot ? {...row.snapshot} : row.snapshot;
    if (cleaned && typeof cleaned==="object" && "_operation" in cleaned) {
      delete (cleaned as Record<string,unknown>)._operation;
    }
    return command==="read" ? json({workspace:uid,revision:row.revision,role:"owner",snapshot:cleaned}) :
      json({workspace:uid,revision:row.revision,operation:row.operation,conflict:row.conflict});
  } catch { return unavailable(); }
}

export async function authorizedSnapshot(req:Request,user:SafeSessionUser):Promise<ReclaimState|null> {
  try {
    const workspace=decodeURIComponent(req.headers.get("x-reclaim-workspace")??"");
    const result=await ledgerRequest(req,user,"read",{workspace});
    if (!result.ok) return null;
    const row=await result.json();
    if (row.workspace!==workspace || String(row.revision)!==req.headers.get("x-reclaim-revision")
      || row.role!=="owner") return null;
    if (row.revision===0 && row.snapshot===null) return createEmptyState();
    const state = row.snapshot && typeof row.snapshot==="object" ? {...row.snapshot} : null;
    if (state && "_operation" in state) delete (state as Record<string,unknown>)._operation;
    return state as ReclaimState | null;
  } catch { return null; }
}
