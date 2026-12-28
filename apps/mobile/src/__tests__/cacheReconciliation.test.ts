import { reconcileCacheRows, classifyLegacyRow, offlineWarning, isPermanentSyncError } from "../db/cacheReconciliation";
const scope={shedId:"s1",dateFrom:"2026-12-01",dateTo:"2026-12-31",startedAt:Date.parse("2026-12-28T00:00:00Z"),complete:true};
describe("offline stale cache reconciliation",()=>{
 it("removes SQL-deleted server row on complete fetch",()=>{const r=reconcileCacheRows([{id:"feed_issue_1",shedId:"s1",date:"2026-12-20",fromServer:true}],[],[],scope);expect(r.removed).toBe(1);expect(r.rows).toHaveLength(0)});
 it("orphan ledger row is kept and labelled Sync nahi hui",()=>{const r=reconcileCacheRows([{id:"out-123",shedId:"s1",date:"2026-12-20"}],[],[],scope);expect(r.rows[0].syncLabel).toBe("Sync nahi hui");expect(r.removed).toBe(0)});
 it("pending queue row never removed",()=>{const q=[{clientMutationId:"m1",payload:{id:"exp-1",shedId:"s1",date:"2026-12-20"}}];const r=reconcileCacheRows([{id:"exp-1",shedId:"s1",date:"2026-12-20"}],[],q,scope);expect(r.rows).toHaveLength(1);expect(r.rows[0].syncState).toBe("pending")});
 it("incomplete fetch and out-of-range/new rows do not cleanup",()=>{expect(reconcileCacheRows([{id:"feed_issue_1",fromServer:true,date:"2026-12-20",shedId:"s1"}],[],[],{...scope,complete:false}).removed).toBe(0);expect(reconcileCacheRows([{id:"feed_issue_2",fromServer:true,date:"2026-11-01",shedId:"s1"}],[],[],scope).removed).toBe(0);expect(reconcileCacheRows([{id:"feed_issue_3",fromServer:true,date:"2026-12-20",shedId:"s1",createdAt:"2026-12-28T01:00:00Z"}],[],[],scope).removed).toBe(0)});
 it("legacy daily synthetic row is orphan, not auto-deleted",()=>{expect(classifyLegacyRow({id:"daily_2026-12-20_s1",shedId:"s1",date:"2026-12-20"},[])).toBe("orphan")});
 it("7 day warning does not delete",()=>{expect(offlineWarning("2026-12-01T00:00:00Z",Date.parse("2026-12-20T00:00:00Z"))).toContain("7 din se purana")});
 it("permanent reject detection",()=>{expect(isPermanentSyncError({code:"RECORD_GONE",message:"x"})).toBe(true);expect(isPermanentSyncError({message:"Network unavailable"})).toBe(false)});
});
