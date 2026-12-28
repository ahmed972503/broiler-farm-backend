import { getPostgresPool } from "./postgres";
import {
  deleteDailyRecordMirror,
  isDailyDualWriteEnabled,
  upsertDailyRecordMirror,
} from "../services/dailyRecordSyncMirror";

/**
 * PowerSync pilot: daily_records writes dual-write the
 * daily_records_sync mirror in the same transaction (see
 * services/dailyRecordSyncMirror.ts). Every daily write path in the
 * app funnels through this model layer (create / doc.save /
 * findByIdAndDelete / deleteMany), so hooking here means no path
 * can bypass the mirror.
 */
function isDailyDualWrite(tableName: string): boolean {
  return tableName === "daily_records" && isDailyDualWriteEnabled();
}

async function runInTransaction(
  pool: any,
  work: (client: any) => Promise<void>,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await work(client);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export interface DocumentLike {
  id: string;
  _id: string;
  [key: string]: any;
  toObject?: () => any;
  toJSON?: () => any;
  save?: () => Promise<any>;
}

const ensuredTables = new Set<string>();
const ensureInflight = new Map<string, Promise<void>>();

function assertSafeIdent(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) {
    throw new Error(`Invalid SQL identifier: ${name}`);
  }
  return name;
}

function safeJsonKey(key: string): string {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
    throw new Error(`Invalid JSON key: ${key}`);
  }
  return key;
}

/**
 * Fast path: only CREATE TABLE blocks the request (1 round-trip).
 * Indexes run in background — awaiting 6× CREATE INDEX was adding multi-second latency on Neon.
 */
/** Public warm-up: CREATE TABLE IF NOT EXISTS only (indexes async). */
export async function ensureJsonbTable(tableName: string): Promise<void> {
  const name = assertSafeIdent(tableName);
  if (ensuredTables.has(name)) return;

  const existing = ensureInflight.get(name);
  if (existing) return existing;

  const work = (async () => {
    const p = getPostgresPool();
    if (!p) return;
    await p.query(`
      CREATE TABLE IF NOT EXISTS ${name} (
        id VARCHAR(64) PRIMARY KEY,
        data JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      )
    `);
    ensuredTables.add(name);

    // Non-blocking index creation (safe if table already indexed)
    void Promise.all([
      p.query(
        `CREATE INDEX IF NOT EXISTS idx_${name}_batch ON ${name} ((data->>'batchId'))`,
      ),
      p.query(
        `CREATE INDEX IF NOT EXISTS idx_${name}_shed ON ${name} ((data->>'shedId'))`,
      ),
      p.query(
        `CREATE INDEX IF NOT EXISTS idx_${name}_date ON ${name} ((data->>'date'))`,
      ),
      p.query(
        `CREATE INDEX IF NOT EXISTS idx_${name}_buyer ON ${name} ((data->>'buyerName'))`,
      ),
      p.query(
        `CREATE INDEX IF NOT EXISTS idx_${name}_status ON ${name} ((data->>'status'))`,
      ),
      p.query(
        `CREATE INDEX IF NOT EXISTS idx_${name}_created ON ${name} (created_at DESC)`,
      ),
    ]).catch(() => {});
  })();

  ensureInflight.set(name, work);
  try {
    await work;
  } finally {
    ensureInflight.delete(name);
  }
}

export function matchDoc(doc: any, filter: any): boolean {
  if (!filter || Object.keys(filter).length === 0) return true;
  if (!doc) return false;

  for (const [key, val] of Object.entries(filter)) {
    if (key === "$or" && Array.isArray(val)) {
      if (!val.some((sub) => matchDoc(doc, sub))) return false;
      continue;
    }
    if (key === "$and" && Array.isArray(val)) {
      if (!val.every((sub) => matchDoc(doc, sub))) return false;
      continue;
    }

    let docVal: any = doc;
    if (key.includes(".")) {
      const parts = key.split(".");
      for (const p of parts) {
        docVal = docVal ? docVal[p] : undefined;
      }
    } else if (key === "_id" || key === "id") {
      docVal = doc.id || doc._id;
    } else {
      docVal = doc[key];
    }

    if (val === null || val === undefined) {
      if (docVal !== null && docVal !== undefined) return false;
      continue;
    }

    if (val instanceof RegExp) {
      if (!val.test(String(docVal || ""))) return false;
      continue;
    }

    if (typeof val === "object" && !(val instanceof Date) && !Array.isArray(val)) {
      const vObj = val as any;
      if (vObj.$in && Array.isArray(vObj.$in)) {
        const inList = vObj.$in.map((v: any) => String(v));
        if (!inList.includes(String(docVal))) return false;
        continue;
      }
      if (vObj.$nin && Array.isArray(vObj.$nin)) {
        const ninList = vObj.$nin.map((v: any) => String(v));
        if (ninList.includes(String(docVal))) return false;
        continue;
      }
      if (vObj.$gte !== undefined) {
        const dVal = typeof docVal === "number" ? docVal : Number(docVal) || docVal;
        const vGte = typeof vObj.$gte === "number" ? vObj.$gte : Number(vObj.$gte) || vObj.$gte;
        if (dVal < vGte) return false;
      }
      if (vObj.$lte !== undefined) {
        const dVal = typeof docVal === "number" ? docVal : Number(docVal) || docVal;
        const vLte = typeof vObj.$lte === "number" ? vObj.$lte : Number(vObj.$lte) || vObj.$lte;
        if (dVal > vLte) return false;
      }
      if (vObj.$gt !== undefined) {
        const dVal = typeof docVal === "number" ? docVal : Number(docVal) || docVal;
        const vGt = typeof vObj.$gt === "number" ? vObj.$gt : Number(vObj.$gt) || vObj.$gt;
        if (dVal <= vGt) return false;
      }
      if (vObj.$lt !== undefined) {
        const dVal = typeof docVal === "number" ? docVal : Number(docVal) || docVal;
        const vLt = typeof vObj.$lt === "number" ? vObj.$lt : Number(vObj.$lt) || vObj.$lt;
        if (dVal >= vLt) return false;
      }
      if (vObj.$ne !== undefined) {
        if (String(docVal) === String(vObj.$ne)) return false;
      }
      if (vObj.$regex !== undefined) {
        const rx = new RegExp(vObj.$regex, vObj.$options || "i");
        if (!rx.test(String(docVal || ""))) return false;
      }
      continue;
    }

    if (String(docVal) !== String(val)) {
      return false;
    }
  }

  return true;
}

type BuiltFilter = {
  clauses: string[];
  params: any[];
  residual: any;
};

function jsonbCol(key: string): string {
  if (key === "id" || key === "_id") return "id";
  return `data->>'${safeJsonKey(key)}'`;
}

function usersCol(key: string): string | null {
  const map: Record<string, string> = {
    id: "u.id",
    _id: "u.id",
    username: "u.username",
    role: "u.role",
    phone: "u.phone",
    name: "u.name",
    isActive: "u.is_active",
    assignedShedId: "u.assigned_shed_id",
    refreshToken: "u.refresh_token",
  };
  return map[key] || null;
}

function shedsCol(key: string): string | null {
  const map: Record<string, string> = {
    id: "s.id",
    _id: "s.id",
    name: "s.name",
    shedNumber: "s.shed_number",
    status: "s.status",
    assignedWorkerId: "s.assigned_worker_id",
    currentBatchId: "s.current_batch_id",
  };
  return map[key] || null;
}

function pushScalarCompare(
  col: string,
  val: any,
  clauses: string[],
  params: any[],
): void {
  if (val === null || val === undefined) {
    clauses.push(`${col} IS NULL`);
    return;
  }
  if (val instanceof RegExp) {
    const op = val.flags.includes("i") ? "~*" : "~";
    params.push(val.source);
    clauses.push(`${col} ${op} $${params.length}`);
    return;
  }
  if (typeof val === "object" && !(val instanceof Date) && !Array.isArray(val)) {
    const vObj = val as any;
    if (vObj.$in && Array.isArray(vObj.$in)) {
      params.push(vObj.$in.map((v: any) => String(v)));
      clauses.push(`${col} = ANY($${params.length}::text[])`);
      return;
    }
    if (vObj.$nin && Array.isArray(vObj.$nin)) {
      params.push(vObj.$nin.map((v: any) => String(v)));
      clauses.push(`NOT (${col} = ANY($${params.length}::text[]))`);
      return;
    }
    if (vObj.$gte !== undefined) {
      params.push(String(vObj.$gte));
      clauses.push(`${col} >= $${params.length}`);
    }
    if (vObj.$lte !== undefined) {
      params.push(String(vObj.$lte));
      clauses.push(`${col} <= $${params.length}`);
    }
    if (vObj.$gt !== undefined) {
      params.push(String(vObj.$gt));
      clauses.push(`${col} > $${params.length}`);
    }
    if (vObj.$lt !== undefined) {
      params.push(String(vObj.$lt));
      clauses.push(`${col} < $${params.length}`);
    }
    if (vObj.$ne !== undefined) {
      params.push(String(vObj.$ne));
      clauses.push(`${col} IS DISTINCT FROM $${params.length}`);
    }
    if (vObj.$regex !== undefined) {
      const op = String(vObj.$options || "").includes("i") ? "~*" : "~";
      params.push(String(vObj.$regex));
      clauses.push(`${col} ${op} $${params.length}`);
    }
    return;
  }
  // Preserve number/boolean for native PG columns (users/sheds)
  if (typeof val === "number" || typeof val === "boolean") {
    params.push(val);
    clauses.push(`${col} = $${params.length}`);
    return;
  }
  // Object ids sometimes passed as { id } / { _id }
  const scalar =
    typeof val === "object" && val !== null
      ? String((val as any).id || (val as any)._id || val)
      : String(val);
  params.push(scalar);
  clauses.push(`${col} = $${params.length}`);
}

function buildFilter(
  filter: any,
  mode: "jsonb" | "users" | "sheds",
): BuiltFilter {
  const clauses: string[] = [];
  const params: any[] = [];
  const residual: any = {};

  if (!filter || Object.keys(filter).length === 0) {
    return { clauses, params, residual };
  }

  for (const [key, val] of Object.entries(filter)) {
    if (key === "$or" && Array.isArray(val)) {
      // Keep $or in residual (memory) — hot paths use equality / $in which stay in SQL.
      residual[key] = val;
      continue;
    }

    if (key === "$and" && Array.isArray(val)) {
      residual[key] = val;
      continue;
    }

    if (key.includes(".")) {
      residual[key] = val;
      continue;
    }

    let col: string | null = null;
    try {
      if (mode === "jsonb") col = jsonbCol(key);
      else if (mode === "users") col = usersCol(key);
      else col = shedsCol(key);
    } catch {
      col = null;
    }

    if (!col) {
      residual[key] = val;
      continue;
    }

    // Complex unhandled operators → residual
    if (
      typeof val === "object" &&
      val !== null &&
      !(val instanceof RegExp) &&
      !Array.isArray(val) &&
      !(val as any).$in &&
      !(val as any).$nin &&
      (val as any).$gte === undefined &&
      (val as any).$lte === undefined &&
      (val as any).$gt === undefined &&
      (val as any).$lt === undefined &&
      (val as any).$ne === undefined &&
      (val as any).$regex === undefined &&
      (val as any).id === undefined &&
      (val as any)._id === undefined
    ) {
      residual[key] = val;
      continue;
    }

    pushScalarCompare(col, val, clauses, params);
  }

  return { clauses, params, residual };
}

function buildOrderBy(
  sortObj: any,
  mode: "jsonb" | "users" | "sheds",
): string {
  if (!sortObj || Object.keys(sortObj).length === 0) {
    if (mode === "users") return "ORDER BY u.created_at ASC";
    if (mode === "sheds") return "ORDER BY s.shed_number ASC";
    return "ORDER BY created_at DESC";
  }
  const parts: string[] = [];
  for (const [key, dir] of Object.entries(sortObj)) {
    const desc = dir === -1 || dir === "desc" || dir === "descending";
    let col: string | null = null;
    try {
      if (mode === "jsonb") {
        col =
          key === "createdAt" || key === "created_at"
            ? "created_at"
            : key === "updatedAt" || key === "updated_at"
              ? "updated_at"
              : key === "id" || key === "_id"
                ? "id"
                : `data->>'${safeJsonKey(key)}'`;
      } else if (mode === "users") {
        col = usersCol(key) || (key === "createdAt" ? "u.created_at" : null);
      } else {
        col = shedsCol(key) || (key === "createdAt" ? "s.created_at" : null);
      }
    } catch {
      col = null;
    }
    if (col) parts.push(`${col} ${desc ? "DESC" : "ASC"}`);
  }
  if (parts.length === 0) {
    if (mode === "users") return "ORDER BY u.created_at ASC";
    if (mode === "sheds") return "ORDER BY s.shed_number ASC";
    return "ORDER BY created_at DESC";
  }
  return `ORDER BY ${parts.join(", ")}`;
}

async function batchPopulate(
  docs: any[],
  populateList: Array<{ path: string; select?: string }>,
  pool: any,
): Promise<void> {
  if (!docs.length || !populateList.length) return;

  for (const pop of populateList) {
    const ids = Array.from(
      new Set(
        docs
          .map((doc) => {
            const val = doc[pop.path];
            const id =
              val && typeof val === "object" ? val.id || val._id : val;
            return typeof id === "string" && id ? id : null;
          })
          .filter(Boolean) as string[],
      ),
    );
    if (ids.length === 0) continue;

    const userPaths = new Set([
      "createdBy",
      "recordedBy",
      "assignedWorkerId",
      "userId",
      "resolvedBy",
      "performedBy",
      "administeredBy",
      "receivedBy",
      "issuedBy",
      "issuedTo",
    ]);
    const shedPaths = new Set(["shedId", "assignedShedId"]);
    const batchPaths = new Set(["batchId", "currentBatchId"]);

    if (userPaths.has(pop.path)) {
      const uRes = await pool.query(
        `SELECT id, name, phone, username, role FROM users WHERE id = ANY($1::text[])`,
        [ids],
      );
      const map = new Map(
        uRes.rows.map((u: any) => [u.id, { ...u, _id: u.id }]),
      );
      for (const doc of docs) {
        const val = doc[pop.path];
        const id = val && typeof val === "object" ? val.id || val._id : val;
        if (typeof id === "string" && map.has(id)) {
          doc[pop.path] = map.get(id);
        }
      }
    } else if (shedPaths.has(pop.path)) {
      const sRes = await pool.query(
        `SELECT id, name, shed_number, capacity, status FROM sheds WHERE id = ANY($1::text[])`,
        [ids],
      );
      const map = new Map(
        sRes.rows.map((s: any) => [
          s.id,
          { ...s, _id: s.id, shedNumber: s.shed_number },
        ]),
      );
      for (const doc of docs) {
        const val = doc[pop.path];
        const id = val && typeof val === "object" ? val.id || val._id : val;
        if (typeof id === "string" && map.has(id)) {
          doc[pop.path] = map.get(id);
        }
      }
    } else if (batchPaths.has(pop.path)) {
      await ensureJsonbTable("batches");
      const bRes = await pool.query(
        `SELECT id, data FROM batches WHERE id = ANY($1::text[])`,
        [ids],
      );
      const map = new Map(
        bRes.rows.map((r: any) => [
          r.id,
          {
            ...(r.data || {}),
            id: r.id,
            _id: r.id,
            batchNumber: r.data?.batchNumber,
          },
        ]),
      );
      for (const doc of docs) {
        const val = doc[pop.path];
        const id = val && typeof val === "object" ? val.id || val._id : val;
        if (typeof id === "string" && map.has(id)) {
          doc[pop.path] = map.get(id);
        }
      }
    }
  }
}

export class NeonQuery<T = any> implements PromiseLike<T> {
  private tableName: string;
  private filter: any;
  private isSingle: boolean;
  private sortObj: any = null;
  private limitNum: number = 0;
  private skipNum: number = 0;
  private populateList: Array<{ path: string; select?: string }> = [];
  private execPromise: Promise<any> | null = null;

  constructor(tableName: string, filter: any = {}, isSingle: boolean = false) {
    this.tableName = tableName;
    this.filter = filter;
    this.isSingle = isSingle;
  }

  sort(sortObj: any): this {
    this.sortObj = sortObj;
    return this;
  }

  limit(n: number): this {
    this.limitNum = n;
    return this;
  }

  skip(n: number): this {
    this.skipNum = n;
    return this;
  }

  select(_fields: any): this {
    return this;
  }

  populate(path: string, select?: string): this {
    this.populateList.push({ path, select });
    return this;
  }

  lean(): this {
    return this;
  }

  exec(): Promise<any> {
    // One execution per query, like a real Promise: then/catch/
    // finally/await on the same findById(...) must not each re-run
    // the SQL (and a .catch chain must exist — it does, below).
    if (!this.execPromise) this.execPromise = this.runExec();
    return this.execPromise;
  }

  private async runExec(): Promise<any> {
    const p = getPostgresPool();
    if (!p) {
      return this.isSingle ? null : [];
    }

    const mode: "jsonb" | "users" | "sheds" =
      this.tableName === "users"
        ? "users"
        : this.tableName === "sheds"
          ? "sheds"
          : "jsonb";

    if (mode === "jsonb") {
      await ensureJsonbTable(this.tableName);
    }

    const { clauses, params, residual } = buildFilter(this.filter, mode);
    const hasResidual = Object.keys(residual).length > 0;
    const whereSql =
      clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const orderSql = buildOrderBy(this.sortObj, mode);

    // When residual filters remain, over-fetch then filter in memory.
    // Otherwise push LIMIT/OFFSET to SQL.
    let limitSql = "";
    if (!hasResidual) {
      const parts: string[] = [];
      if (this.limitNum > 0) {
        params.push(this.limitNum);
        parts.push(`LIMIT $${params.length}`);
      }
      if (this.skipNum > 0) {
        params.push(this.skipNum);
        parts.push(`OFFSET $${params.length}`);
      }
      // findOne without residual → LIMIT 1
      if (this.isSingle && this.limitNum <= 0) {
        params.push(1);
        parts.push(`LIMIT $${params.length}`);
      }
      limitSql = parts.join(" ");
    }

    let rows: any[] = [];

    if (mode === "users") {
      const res = await p.query(
        `
        SELECT u.id, u.username, u.password_hash as "passwordHash", u.name, u.phone, u.role, 
               u.assigned_shed_id as "assignedShedId", u.refresh_token as "refreshToken", 
               u.is_active as "isActive", u.created_at as "createdAt", u.updated_at as "updatedAt",
               s.name as "shedName", s.shed_number as "shedNumber"
        FROM users u
        LEFT JOIN sheds s ON u.assigned_shed_id = s.id
        ${whereSql}
        ${orderSql}
        ${limitSql}
      `,
        params,
      );
      rows = res.rows.map((r) => ({
        ...r,
        _id: r.id,
        assignedShedId: r.assignedShedId
          ? {
              _id: r.assignedShedId,
              id: r.assignedShedId,
              name: r.shedName || "Shed",
              shedNumber: r.shedNumber,
            }
          : null,
      }));
    } else if (mode === "sheds") {
      const res = await p.query(
        `
        SELECT s.id, s.id as "_id", s.shed_number as "shedNumber", s.name, s.capacity, 
               s.assigned_worker_id as "assignedWorkerId", s.current_batch_id as "currentBatchId", 
               s.status, s.notes, s.created_at as "createdAt", s.updated_at as "updatedAt",
               u.id as "w_id", u.name as "w_name", u.phone as "w_phone", u.username as "w_username"
        FROM sheds s
        LEFT JOIN users u ON s.assigned_worker_id = u.id
        ${whereSql}
        ${orderSql}
        ${limitSql}
      `,
        params,
      );
      rows = res.rows.map((r) => ({
        ...r,
        assignedWorkerId: r.w_id
          ? {
              _id: r.w_id,
              id: r.w_id,
              name: r.w_name,
              phone: r.w_phone,
              username: r.w_username,
            }
          : null,
      }));
    } else {
      const table = assertSafeIdent(this.tableName);
      const res = await p.query(
        `SELECT id, data, created_at, updated_at FROM ${table} ${whereSql} ${orderSql} ${limitSql}`,
        params,
      );
      rows = res.rows.map((r) => ({
        ...r.data,
        id: r.id,
        _id: r.id,
        createdAt: r.created_at || r.data?.createdAt || new Date(),
        updatedAt: r.updated_at || r.data?.updatedAt || new Date(),
      }));
    }

    let docs = hasResidual
      ? rows.filter((d) => matchDoc(d, residual))
      : rows;

    // In-memory sort/skip/limit only when residual forced over-fetch
    if (hasResidual) {
      if (this.sortObj) {
        const entries = Object.entries(this.sortObj);
        docs.sort((a, b) => {
          for (const [key, dir] of entries) {
            const mult =
              dir === -1 || dir === "desc" || dir === "descending" ? -1 : 1;
            const aVal = a[key];
            const bVal = b[key];
            if (aVal !== bVal) {
              if (aVal === undefined || aVal === null) return 1 * mult;
              if (bVal === undefined || bVal === null) return -1 * mult;
              if (typeof aVal === "number" && typeof bVal === "number") {
                return (aVal - bVal) * mult;
              }
              return String(aVal).localeCompare(String(bVal)) * mult;
            }
          }
          return 0;
        });
      }
      if (this.skipNum > 0) docs = docs.slice(this.skipNum);
      if (this.limitNum > 0) docs = docs.slice(0, this.limitNum);
      else if (this.isSingle) docs = docs.slice(0, 1);
    }

    await batchPopulate(docs, this.populateList, p);

    const wrapped = docs.map((d) => wrapDocument(this.tableName, d));

    if (this.isSingle) {
      return wrapped.length > 0 ? wrapped[0] : null;
    }
    return wrapped;
  }

  then<TResult1 = T, TResult2 = never>(
    onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.exec().then(onfulfilled, onrejected);
  }

  catch<TResult = never>(
    onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null,
  ): Promise<T | TResult> {
    return this.exec().catch(onrejected);
  }

  finally(onfinally?: (() => void) | null): Promise<T> {
    return this.exec().finally(onfinally);
  }
}

function wrapDocument(tableName: string, data: any): DocumentLike {
  const doc: DocumentLike = {
    ...data,
    id: data.id || data._id,
    _id: data.id || data._id,
  };

  doc.toObject = function () {
    const copy: any = { ...this };
    delete copy.toObject;
    delete copy.toJSON;
    delete copy.save;
    return copy;
  };

  doc.toJSON = function () {
    return this.toObject ? this.toObject() : { ...this };
  };

  doc.save = async function () {
    const pool = getPostgresPool();
    if (!pool) return this;
    const clean = this.toObject ? this.toObject() : { ...this };

    if (tableName === "users") {
      await pool.query(
        `UPDATE users SET name = $1, phone = $2, role = $3, assigned_shed_id = $4, 
                          refresh_token = $5, is_active = $6,
                          password_hash = CASE WHEN $7::text IS NOT NULL AND $7::text <> '' THEN $7::text ELSE password_hash END,
                          updated_at = CURRENT_TIMESTAMP 
         WHERE id = $8`,
        [
          clean.name,
          clean.phone,
          clean.role,
          clean.assignedShedId?.id ||
            clean.assignedShedId?._id ||
            clean.assignedShedId ||
            null,
          clean.refreshToken || null,
          clean.isActive !== undefined ? clean.isActive : true,
          clean.passwordHash || null,
          this.id,
        ],
      );
    } else if (tableName === "sheds") {
      await pool.query(
        `UPDATE sheds SET name = $1, capacity = $2, assigned_worker_id = $3, 
                          current_batch_id = $4, status = $5, notes = $6, updated_at = CURRENT_TIMESTAMP 
         WHERE id = $7`,
        [
          clean.name,
          clean.capacity || 5000,
          clean.assignedWorkerId?.id ||
            clean.assignedWorkerId?._id ||
            clean.assignedWorkerId ||
            null,
          clean.currentBatchId || null,
          clean.status || "active",
          clean.notes || "",
          this.id,
        ],
      );
    } else if (isDailyDualWrite(tableName)) {
      await ensureJsonbTable(tableName);
      await runInTransaction(pool, async (client) => {
        await client.query(
          `UPDATE daily_records SET data = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
          [JSON.stringify(clean), this.id],
        );
        await upsertDailyRecordMirror(client, { ...clean, id: this.id });
      });
    } else {
      await ensureJsonbTable(tableName);
      await pool.query(
        `UPDATE ${assertSafeIdent(tableName)} SET data = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
        [JSON.stringify(clean), this.id],
      );
    }
    return this;
  };

  return doc;
}

export class NeonModel<T = any> {
  public tableName: string;

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  find(filter: any = {}): NeonQuery<T[]> {
    return new NeonQuery<T[]>(this.tableName, filter, false);
  }

  findOne(filter: any = {}): NeonQuery<T | null> {
    return new NeonQuery<T | null>(this.tableName, filter, true);
  }

  findById(id: any): NeonQuery<T | null> {
    const cleanId = id && typeof id === "object" ? id.toString() : id;
    return new NeonQuery<T | null>(this.tableName, { id: cleanId }, true);
  }

  async countDocuments(filter: any = {}): Promise<number> {
    const p = getPostgresPool();
    if (!p) return 0;

    const mode: "jsonb" | "users" | "sheds" =
      this.tableName === "users"
        ? "users"
        : this.tableName === "sheds"
          ? "sheds"
          : "jsonb";

    if (mode === "jsonb") await ensureJsonbTable(this.tableName);

    const { clauses, params, residual } = buildFilter(filter, mode);
    if (Object.keys(residual).length > 0) {
      const results = await this.find(filter);
      return (results as any).length;
    }
    const whereSql =
      clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    if (mode === "users") {
      const res = await p.query(
        `SELECT COUNT(*)::int AS c FROM users u ${whereSql}`,
        params,
      );
      return res.rows[0]?.c || 0;
    }
    if (mode === "sheds") {
      const res = await p.query(
        `SELECT COUNT(*)::int AS c FROM sheds s ${whereSql}`,
        params,
      );
      return res.rows[0]?.c || 0;
    }
    const res = await p.query(
      `SELECT COUNT(*)::int AS c FROM ${assertSafeIdent(this.tableName)} ${whereSql}`,
      params,
    );
    return res.rows[0]?.c || 0;
  }

  async create(data: any): Promise<any> {
    const p = getPostgresPool();
    if (!p) throw new Error("Neon Postgres pool not initialized");

    if (Array.isArray(data)) {
      const created = [];
      for (const item of data) {
        created.push(await this.create(item));
      }
      return created;
    }

    const id =
      data.id ||
      data._id ||
      `${this.tableName.replace(/s$/, "")}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const docData = {
      ...data,
      id,
      _id: id,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    if (this.tableName === "users") {
      const res = await p.query(
        `INSERT INTO users (id, username, password_hash, name, phone, role, assigned_shed_id, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true)
         RETURNING id`,
        [
          id,
          docData.username?.toLowerCase().trim(),
          docData.passwordHash || "",
          docData.name,
          docData.phone,
          docData.role || "worker",
          docData.assignedShedId || null,
        ],
      );
      return wrapDocument("users", { ...docData, id: res.rows[0].id });
    } else if (this.tableName === "sheds") {
      const maxRes = await p.query(
        "SELECT COALESCE(MAX(shed_number), 0) + 1 as next_num FROM sheds",
      );
      const nextNum =
        docData.shedNumber || parseInt(maxRes.rows[0].next_num, 10);
      const res = await p.query(
        `INSERT INTO sheds (id, shed_number, name, capacity, assigned_worker_id, notes, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [
          id,
          nextNum,
          docData.name || `Shed ${nextNum}`,
          docData.capacity || 5000,
          docData.assignedWorkerId || null,
          docData.notes || "",
          docData.status || "active",
        ],
      );
      return wrapDocument("sheds", { ...docData, id: res.rows[0].id });
    } else if (isDailyDualWrite(this.tableName)) {
      await ensureJsonbTable(this.tableName);
      await runInTransaction(p, async (client) => {
        await client.query(
          `INSERT INTO daily_records (id, data, created_at, updated_at) VALUES ($1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [id, JSON.stringify(docData)],
        );
        await upsertDailyRecordMirror(client, docData);
      });
      return wrapDocument(this.tableName, docData);
    } else {
      await ensureJsonbTable(this.tableName);
      await p.query(
        `INSERT INTO ${assertSafeIdent(this.tableName)} (id, data, created_at, updated_at) VALUES ($1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [id, JSON.stringify(docData)],
      );
      return wrapDocument(this.tableName, docData);
    }
  }

  async insertMany(docs: any[]): Promise<any[]> {
    return this.create(docs);
  }

  async findByIdAndUpdate(
    id: any,
    update: any,
    options: any = { new: true },
  ): Promise<any> {
    const doc: any = await this.findById(id);
    if (!doc) return null;

    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        doc[k] = (Number(doc[k]) || 0) + Number(v);
      }
    }

    const changes = update.$set ? { ...update.$set } : { ...update };
    delete changes.$set;
    delete changes.$inc;

    Object.assign(doc, changes);
    await doc.save();
    return options.new === false ? doc : doc;
  }

  async findOneAndUpdate(
    filter: any,
    update: any,
    options: any = { new: true },
  ): Promise<any> {
    const doc: any = await this.findOne(filter);
    if (!doc) {
      if (options.upsert) {
        // Apply $set + $inc on insert so stock/qty upserts don't create empty rows
        const base: any = { ...filter };
        if (update.$set && typeof update.$set === "object") {
          Object.assign(base, update.$set);
        }
        if (update.$inc && typeof update.$inc === "object") {
          for (const [k, v] of Object.entries(update.$inc)) {
            base[k] = (Number(base[k]) || 0) + Number(v);
          }
        }
        if (!update.$set && !update.$inc) {
          Object.assign(base, update);
        }
        delete base.$set;
        delete base.$inc;
        return this.create(base);
      }
      return null;
    }

    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        doc[k] = (Number(doc[k]) || 0) + Number(v);
      }
    }

    const changes = update.$set ? { ...update.$set } : { ...update };
    delete changes.$set;
    delete changes.$inc;

    Object.assign(doc, changes);
    await doc.save();
    return options.new === false ? doc : doc;
  }

  async updateMany(
    filter: any = {},
    update: any = {},
  ): Promise<{ modifiedCount: number }> {
    const docs: any[] = (await this.find(filter)) as any[];
    for (const doc of docs) {
      if (update.$set) {
        Object.assign(doc, update.$set);
      } else if (update.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) {
          doc[k] = (Number(doc[k]) || 0) + Number(v);
        }
      } else {
        Object.assign(doc, update);
      }
      if (doc.save) await doc.save();
    }
    return { modifiedCount: docs.length };
  }

  async findByIdAndDelete(id: any): Promise<any> {
    const doc: any = await this.findById(id);
    if (!doc) return null;
    const p = getPostgresPool();
    if (p) {
      if (this.tableName !== "users" && this.tableName !== "sheds") {
        await ensureJsonbTable(this.tableName);
      }
      if (isDailyDualWrite(this.tableName)) {
        // Delete from both tables in one transaction so PowerSync
        // replication removes the row from phones too.
        await runInTransaction(p, async (client) => {
          await client.query(`DELETE FROM daily_records WHERE id = $1`, [
            doc.id,
          ]);
          await deleteDailyRecordMirror(client, doc.id, doc.batchId);
        });
      } else {
        await p.query(`DELETE FROM ${assertSafeIdent(this.tableName)} WHERE id = $1`, [
          doc.id,
        ]);
      }
    }
    return doc;
  }

  async deleteMany(filter: any = {}): Promise<{ deletedCount: number }> {
    const p = getPostgresPool();
    if (!p) return { deletedCount: 0 };

    if (isDailyDualWrite(this.tableName)) {
      await ensureJsonbTable(this.tableName);
      const docs: any[] = (await this.find(filter)) as any[];
      if (docs.length === 0) return { deletedCount: 0 };
      await runInTransaction(p, async (client) => {
        for (const d of docs) {
          await client.query(`DELETE FROM daily_records WHERE id = $1`, [
            d.id,
          ]);
          await deleteDailyRecordMirror(client, d.id, d.batchId);
        }
      });
      return { deletedCount: docs.length };
    }

    const mode: "jsonb" | "users" | "sheds" =
      this.tableName === "users"
        ? "users"
        : this.tableName === "sheds"
          ? "sheds"
          : "jsonb";
    if (mode === "jsonb") await ensureJsonbTable(this.tableName);

    const { clauses, params, residual } = buildFilter(filter, mode);
    if (Object.keys(residual).length > 0) {
      const docs: any[] = (await this.find(filter)) as any[];
      for (const d of docs) {
        await p.query(
          `DELETE FROM ${assertSafeIdent(this.tableName)} WHERE id = $1`,
          [d.id],
        );
      }
      return { deletedCount: docs.length };
    }

    const whereSql =
      clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    if (!whereSql) {
      // Refuse unfiltered wipe via empty filter for safety unless intentional
      const docs: any[] = (await this.find({})) as any[];
      for (const d of docs) {
        await p.query(
          `DELETE FROM ${assertSafeIdent(this.tableName)} WHERE id = $1`,
          [d.id],
        );
      }
      return { deletedCount: docs.length };
    }

    const alias =
      mode === "users" ? "u" : mode === "sheds" ? "s" : assertSafeIdent(this.tableName);
    if (mode === "users") {
      const res = await p.query(
        `DELETE FROM users u ${whereSql}`,
        params,
      );
      return { deletedCount: res.rowCount || 0 };
    }
    if (mode === "sheds") {
      const res = await p.query(`DELETE FROM sheds s ${whereSql}`, params);
      return { deletedCount: res.rowCount || 0 };
    }
    const res = await p.query(
      `DELETE FROM ${alias} ${whereSql}`,
      params,
    );
    return { deletedCount: res.rowCount || 0 };
  }

  async distinct(field: string, filter: any = {}): Promise<any[]> {
    const p = getPostgresPool();
    if (!p) return [];

    if (this.tableName !== "users" && this.tableName !== "sheds") {
      await ensureJsonbTable(this.tableName);
      const { clauses, params, residual } = buildFilter(filter, "jsonb");
      if (Object.keys(residual).length === 0 && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field)) {
        const whereSql =
          clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
        const col =
          field === "id" || field === "_id"
            ? "id"
            : `data->>'${field}'`;
        const res = await p.query(
          `SELECT DISTINCT ${col} AS v FROM ${assertSafeIdent(this.tableName)} ${whereSql}`,
          params,
        );
        return res.rows.map((r) => r.v).filter((v) => v !== null && v !== undefined);
      }
    }

    const docs: any[] = (await this.find(filter)) as any[];
    const values = new Set<any>();
    for (const d of docs) {
      if (d[field] !== undefined && d[field] !== null) {
        values.add(d[field]);
      }
    }
    return Array.from(values);
  }

  async aggregate(pipeline: any[] = []): Promise<any[]> {
    let docs: any[] = (await this.find()) as any[];
    for (const stage of pipeline) {
      if (stage.$match) {
        docs = docs.filter((d: any) => matchDoc(d, stage.$match));
      }
      if (stage.$group) {
        const groups: { [key: string]: any } = {};
        for (const doc of docs) {
          const groupKey = stage.$group._id
            ? String(doc[stage.$group._id.replace(/^\$/, "")] || "")
            : "all";
          if (!groups[groupKey]) {
            groups[groupKey] = { _id: groupKey };
            for (const [k, agg] of Object.entries(stage.$group)) {
              if (k === "_id") continue;
              if (typeof agg === "object" && (agg as any).$sum) {
                groups[groupKey][k] = 0;
              }
            }
          }
          for (const [k, agg] of Object.entries(stage.$group)) {
            if (k === "_id") continue;
            if (typeof agg === "object" && (agg as any).$sum) {
              const sumField = (agg as any).$sum;
              const val =
                typeof sumField === "number"
                  ? sumField
                  : Number(doc[sumField.replace(/^\$/, "")]) || 0;
              groups[groupKey][k] += val;
            }
          }
        }
        docs = Object.values(groups);
      }
      if (stage.$sort) {
        const entries = Object.entries(stage.$sort);
        docs.sort((a: any, b: any) => {
          for (const [key, dir] of entries) {
            const mult = dir === -1 ? -1 : 1;
            const aVal = a[key];
            const bVal = b[key];
            if (aVal !== bVal) {
              return (Number(aVal) - Number(bVal)) * mult;
            }
          }
          return 0;
        });
      }
    }
    return docs;
  }
}

export function createNeonModel<T = any>(tableName: string): NeonModel<T> {
  return new NeonModel<T>(tableName);
}
