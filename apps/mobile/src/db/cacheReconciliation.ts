export type CacheSyncState = "synced" | "pending" | "orphan" | "rejected";
export interface CacheMeta { savedAt?: string; shedId?: string; batchId?: string; syncState?: CacheSyncState; fetchStartedAt?: number }
export interface FetchScope { shedId: string; batchId?: string; dateFrom: string; dateTo: string; startedAt: number; complete: boolean }
const LOCAL_ID = /^(exp|in|out|f|c|med|sample|used|daily-out)-|^daily_/;
export const isLocalPatternId = (id: unknown) => LOCAL_ID.test(String(id || ""));
export const rowIds = (r:any)=>[r?.id,r?._id,r?.serverId,r?.taskId,r?.clientMutationId].filter(Boolean).map(String);
export const rowDate=(r:any)=>String(r?.date||r?.rawDate||"").slice(0,10);
export function protectedIds(queue:any[]):Set<string>{const s=new Set<string>();for(const q of queue||[]){if(q?.clientMutationId)s.add(String(q.clientMutationId));for(const id of rowIds(q?.payload))s.add(id);const p=q?.payload;if(p?.shedId&&p?.date)s.add(`daily:${p.shedId}:${String(p.date).slice(0,10)}`)}return s}
export function isProtected(row:any,prot:Set<string>):boolean{if(rowIds(row).some(id=>prot.has(id)))return true;const shed=row?.shedId?.id||row?.shedId?._id||row?.shedId;return Boolean(shed&&rowDate(row)&&prot.has(`daily:${shed}:${rowDate(row)}`))}
export function classifyLegacyRow(row:any,queue:any[]):CacheSyncState{
 if(isProtected(row,protectedIds(queue)))return "pending";
 if(row?._cache?.syncState)return row._cache.syncState;
 if(row?.syncState==="rejected"||row?.needsAttention)return "rejected";
 if(row?.fromServer||row?.serverId||rowIds(row).some(id=>!isLocalPatternId(id)))return "synced";
 return "orphan";
}
export function annotateRow<T extends object>(row:T,state:CacheSyncState,savedAt=new Date().toISOString()):T&any{
 return {...row,syncState:state,syncLabel:state==="orphan"?"Sync nahi hui":state==="pending"?"Pending sync":state==="rejected"?"Tawajjo chahiye":undefined,_cache:{...(row as any)._cache,savedAt,syncState:state}};
}
/**
 * Cleanup is deliberately narrow: only server-origin rows inside a
 * complete fetched shed/date range, absent from that exact server list,
 * and not protected by queue/rejected/orphan state. New rows created
 * at/after fetch start are outside cleanup. Legacy local-pattern rows
 * are orphans, never auto-deleted.
 */
export function reconcileCacheRows(cached:any[],serverRows:any[],queue:any[],scope:FetchScope){
 if(!scope.complete) return {rows:cached.map(r=>annotateRow(r,classifyLegacyRow(r,queue),r?._cache?.savedAt)),removed:0,orphans:cached.filter(r=>classifyLegacyRow(r,queue)==="orphan").length};
 const serverIds=new Set(serverRows.flatMap(rowIds));
 const serverDaily=new Set(serverRows.map(r=>{const shed=r?.shedId?.id||r?.shedId?._id||r?.shedId||scope.shedId;return `daily:${shed}:${rowDate(r)}`}));
 const prot=protectedIds(queue); let removed=0,orphans=0; const rows:any[]=[];
 for(const row of cached){
  const state=classifyLegacyRow(row,queue);
  const shed=String(row?.shedId?.id||row?.shedId?._id||row?.shedId||scope.shedId);
  const d=rowDate(row); const created=Date.parse(row?.createdAt||row?._cache?.createdAt||"");
  const inScope=shed===scope.shedId&&(!d||(d>=scope.dateFrom&&d<=scope.dateTo));
  const present=rowIds(row).some(id=>serverIds.has(id))||serverDaily.has(`daily:${shed}:${d}`);
  const isNew=Number.isFinite(created)&&created>=scope.startedAt;
  if(state==="synced"&&inScope&&!present&&!isNew&&!isProtected(row,prot)){removed++;continue}
  if(state==="orphan")orphans++;
  rows.push(annotateRow(row,state,row?._cache?.savedAt));
 }
 for(const srv of serverRows){if(!rows.some(r=>rowIds(r).some(id=>serverIds.has(id)&&rowIds(srv).includes(id))))rows.push(annotateRow({...srv,fromServer:true,serverId:srv.serverId||srv.id||srv._id},"synced"))}
 return {rows,removed,orphans};
}
export function offlineWarning(savedAt?:string,now=Date.now()):string|null{
 if(!savedAt)return "Offline — purana data, aakhri update maloom nahi";
 const age=now-Date.parse(savedAt); if(!Number.isFinite(age))return "Offline — purana data";
 const label=new Date(savedAt).toLocaleString("en-GB");
 return age>7*864e5?`Ye data 7 din se purana hai. Aakhri update: ${label}. Server se fresh data lene ke liye net on karein.`:`Offline — purana data, aakhri update ${label}`;
}
export function envelopeRows(rows:any[],scope:Partial<FetchScope>={}){return {savedAt:new Date().toISOString(),shedId:scope.shedId,batchId:scope.batchId,dateFrom:scope.dateFrom,dateTo:scope.dateTo,rows}}
export function unpackRows(raw:any):{rows:any[];savedAt?:string}{if(Array.isArray(raw))return{rows:raw};if(raw&&Array.isArray(raw.rows))return{rows:raw.rows,savedAt:raw.savedAt};return{rows:[]}}
export const PERMANENT_SYNC_CODES=["RECORD_GONE","VALIDATION","FORBIDDEN","NOT_FOUND"];
export function isPermanentSyncError(result:any):boolean{const m=String(result?.message||result?.error||"");return PERMANENT_SYNC_CODES.includes(result?.code)||/RECORD_GONE|server par nahi raha|not found|requires|must be|category is required|description is required|accept nahi|permission|forbidden/i.test(m)}
