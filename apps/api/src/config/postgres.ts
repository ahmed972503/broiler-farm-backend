import { Pool } from "pg";
import bcrypt from "bcryptjs";
import { config } from "./index";
import {
  assertTestDatabaseOrThrow,
  parseDatabaseIdentity,
  resolvePostgresUrlForProcess,
} from "./testDatabaseGuard";

let pool: Pool | null = null;

export function getPostgresPool(): Pool | null {
  // Fail-closed: Jest / NODE_ENV=test must never open production DATABASE_URL.
  if (process.env.NODE_ENV === "test") {
    try {
      assertTestDatabaseOrThrow(process.env);
    } catch (err: any) {
      throw new Error(
        err?.message ||
          "[TEST_DB_GUARD] Refusing Postgres pool without safe TEST_DATABASE_URL",
      );
    }
  }

  const resolved = resolvePostgresUrlForProcess(process.env);
  const url = resolved.url || config.databaseUrl;
  if (!url) {
    return null;
  }

  if (!pool) {
    // Prefer resolved URL (test isolation or runtime). Never silently swap
    // TEST mode back to DATABASE_URL — resolvePostgresUrlForProcess already gated.
    let pooledUrl = url;
    // pg v8+ may treat sslmode=require as verify-full; keep cloud poolers working
    if (pooledUrl && !/[?&]uselibpqcompat=/i.test(pooledUrl)) {
      pooledUrl +=
        (pooledUrl.includes("?") ? "&" : "?") + "uselibpqcompat=true";
    }

    const identity = parseDatabaseIdentity(pooledUrl);
    if (identity) {
      console.log(
        `[Postgres] Connecting host=${identity.host} db=${identity.database} source=${resolved.source}`,
      );
    }

    // Local Postgres (Phase 6 broiler_test) typically has no SSL.
    // Cloud poolers (Supabase/Neon) still require TLS.
    const isLocalHost =
      !!identity && /^(localhost|127\.0\.0\.1)$/i.test(identity.host);

    pool = new Pool({
      connectionString: pooledUrl,
      max: process.env.VERCEL ? 5 : 12,
      // Retire idle sockets before cloud poolers drop them (prevents ECONNRESET)
      idleTimeoutMillis: 45000,
      connectionTimeoutMillis: 20000,
      allowExitOnIdle: false,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      ssl: isLocalHost
        ? false
        : {
            rejectUnauthorized: false,
          },
    });

    pool.on("error", (err) => {
      console.warn("[Postgres] Pool idle client error:", err?.message || err);
    });
  }
  return pool;
}

export async function initNeonDatabase(attempt = 1): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    // Force explicit isolated DB before any schema/seed writes
    assertTestDatabaseOrThrow(process.env);
  }

  const p = getPostgresPool();
  if (!p) {
    console.log("[Neon Postgres] DATABASE_URL not set, skipping Neon initialization.");
    return;
  }

  try {
    const client = await p.connect();
    try {
      // 1. Create users table
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id VARCHAR(64) PRIMARY KEY,
          username VARCHAR(64) UNIQUE NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          name VARCHAR(128) NOT NULL,
          phone VARCHAR(32) NOT NULL,
          role VARCHAR(32) NOT NULL,
          assigned_shed_id VARCHAR(64),
          refresh_token TEXT,
          is_active BOOLEAN DEFAULT true,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // 2. Ensure initial admin and worker users exist (NO seed/dummy farm data)
      const adminExists = await client.query(
        "SELECT id FROM users WHERE username = $1",
        ["admin"]
      );
      if (adminExists.rows.length === 0) {
        const adminHash = await bcrypt.hash("admin123", 10);
        await client.query(
          `INSERT INTO users (id, username, password_hash, name, phone, role, is_active)
           VALUES ('user_admin_001', 'admin', $1, 'Haji Muhammad Ahmed', '03001234567', 'admin', true)`,
          [adminHash]
        );
        console.log("[Neon Postgres] Created default admin account (username: admin)");
      }

      const workerExists = await client.query(
        "SELECT id FROM users WHERE username = $1",
        ["worker1"]
      );
      if (workerExists.rows.length === 0) {
        const workerHash = await bcrypt.hash("worker123", 10);
        await client.query(
          `INSERT INTO users (id, username, password_hash, name, phone, role, is_active)
           VALUES ('user_worker_001', 'worker1', $1, 'Bashir Ahmed', '03019876543', 'worker', true)`,
          [workerHash]
        );
        console.log("[Neon Postgres] Created default worker account (username: worker1)");
      }

      // 3. Create sheds table in Neon Postgres
      await client.query(`
        CREATE TABLE IF NOT EXISTS sheds (
          id VARCHAR(64) PRIMARY KEY,
          shed_number INT UNIQUE NOT NULL,
          name VARCHAR(128) NOT NULL,
          capacity INT NOT NULL DEFAULT 5000,
          assigned_worker_id VARCHAR(64),
          current_batch_id VARCHAR(64),
          status VARCHAR(32) DEFAULT 'active',
          notes TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // Seed initial 5 sheds if none exist
      const shedsCountRes = await client.query("SELECT COUNT(*) FROM sheds");
      const shedsCount = parseInt(shedsCountRes.rows[0].count, 10);
      if (shedsCount === 0) {
        for (let i = 1; i <= 5; i++) {
          const workerId = i === 1 ? "user_worker_001" : null;
          await client.query(
            `INSERT INTO sheds (id, shed_number, name, capacity, assigned_worker_id, status)
             VALUES ($1, $2, $3, $4, $5, 'active')`,
            [`shed_00${i}`, i, `Shed ${i}`, 5000, workerId]
          );
        }
        console.log("[Neon Postgres] Seeded initial 5 sheds (Shed 1 to 5)");
      }

      // Keep one warm connection so the first API hit isn't a Neon cold start
      await client.query("SELECT 1");

      console.log("[Neon Postgres] Initialized successfully. Tables 'users' and 'sheds' verified.");
    } finally {
      client.release();
    }
  } catch (err: any) {
    const msg = String(err?.message || "");
    if (
      attempt < 2 &&
      (msg.includes("Connection terminated") || msg.includes("ECONNRESET"))
    ) {
      console.warn("[Neon Postgres] Cold/reset connection, retrying in 1.5s...");
      await new Promise((r) => setTimeout(r, 1500));
      return initNeonDatabase(attempt + 1);
    }
    console.error("[Neon Postgres] Initialization failed:", err.message);
  }
}

export interface NeonUser {
  id: string;
  _id?: string;
  username: string;
  passwordHash: string;
  name: string;
  phone: string;
  role: string;
  assignedShedId?: string | null;
  refreshToken?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class NeonUserRepository {
  static async findByUsername(username: string): Promise<NeonUser | null> {
    const p = getPostgresPool();
    if (!p) return null;
    const res = await p.query(
      `SELECT id, username, password_hash as "passwordHash", name, phone, role, 
              assigned_shed_id as "assignedShedId", refresh_token as "refreshToken", 
              is_active as "isActive", created_at as "createdAt", updated_at as "updatedAt"
       FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1`,
      [username.trim()]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return { ...row, _id: row.id };
  }

  static async findById(id: string): Promise<NeonUser | null> {
    const p = getPostgresPool();
    if (!p) return null;
    const res = await p.query(
      `SELECT u.id, u.username, u.password_hash as "passwordHash", u.name, u.phone, u.role, 
              u.assigned_shed_id as "assignedShedId", u.refresh_token as "refreshToken", 
              u.is_active as "isActive", u.created_at as "createdAt", u.updated_at as "updatedAt",
              s.name as "shedName", s.shed_number as "shedNumber"
       FROM users u
       LEFT JOIN sheds s ON u.assigned_shed_id = s.id
       WHERE u.id = $1 LIMIT 1`,
      [id]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return {
      ...row,
      _id: row.id,
      assignedShedId: row.assignedShedId
        ? { _id: row.assignedShedId, id: row.assignedShedId, name: row.shedName || "Shed", shedNumber: row.shedNumber }
        : null,
    };
  }

  static async updateRefreshToken(id: string, refreshToken: string | null): Promise<void> {
    const p = getPostgresPool();
    if (!p) return;
    await p.query(
      `UPDATE users SET refresh_token = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [refreshToken, id]
    );
  }

  static async updatePassword(id: string, passwordHash: string): Promise<void> {
    const p = getPostgresPool();
    if (!p) return;
    await p.query(
      `UPDATE users SET password_hash = $1, refresh_token = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [passwordHash, id]
    );
  }

  static async findAll(): Promise<NeonUser[]> {
    const p = getPostgresPool();
    if (!p) return [];
    const res = await p.query(
      `SELECT u.id, u.username, u.password_hash as "passwordHash", u.name, u.phone, u.role, 
              u.assigned_shed_id as "assignedShedId", u.refresh_token as "refreshToken", 
              u.is_active as "isActive", u.created_at as "createdAt", u.updated_at as "updatedAt",
              s.name as "shedName", s.shed_number as "shedNumber"
       FROM users u
       LEFT JOIN sheds s ON u.assigned_shed_id = s.id
       ORDER BY u.created_at ASC`
    );
    return res.rows.map((row) => ({
      ...row,
      _id: row.id,
      assignedShedId: row.assignedShedId
        ? { _id: row.assignedShedId, id: row.assignedShedId, name: row.shedName || "Shed", shedNumber: row.shedNumber }
        : null,
    }));
  }

  static async create(user: {
    id?: string;
    username: string;
    passwordHash: string;
    name: string;
    phone: string;
    role: string;
    assignedShedId?: string | null;
  }): Promise<NeonUser> {
    const p = getPostgresPool();
    if (!p) throw new Error("Neon Postgres pool not initialized");
    const id = user.id || `user_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const res = await p.query(
      `INSERT INTO users (id, username, password_hash, name, phone, role, assigned_shed_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true)
       RETURNING id, username, password_hash as "passwordHash", name, phone, role, 
                 assigned_shed_id as "assignedShedId", refresh_token as "refreshToken", 
                 is_active as "isActive", created_at as "createdAt", updated_at as "updatedAt"`,
      [id, user.username.toLowerCase().trim(), user.passwordHash, user.name, user.phone, user.role, user.assignedShedId || null]
    );
    const row = res.rows[0];

    // If worker was assigned a shed during creation, keep sheds & other users in 2-way sync
    if (user.assignedShedId) {
      await this.assignShed(id, user.assignedShedId);
    }

    return { ...row, _id: row.id };
  }

  static async assignShed(userId: string, shedId: string | null): Promise<void> {
    const p = getPostgresPool();
    if (!p) return;
    await p.query(
      `UPDATE sheds SET assigned_worker_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE assigned_worker_id = $1`,
      [userId]
    );
    await p.query(
      `UPDATE users SET assigned_shed_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [shedId, userId]
    );
    if (shedId) {
      await p.query(
        `UPDATE sheds SET assigned_worker_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
        [userId, shedId]
      );
    }
  }

  static async update(
    id: string,
    updates: {
      name?: string;
      phone?: string;
      role?: string;
      username?: string;
      assignedShedId?: string | null;
    }
  ): Promise<NeonUser | null> {
    const p = getPostgresPool();
    if (!p) return null;
    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (updates.name !== undefined) {
      fields.push(`name = $${idx++}`);
      values.push(updates.name);
    }
    if (updates.phone !== undefined) {
      fields.push(`phone = $${idx++}`);
      values.push(updates.phone);
    }
    if (updates.role !== undefined) {
      fields.push(`role = $${idx++}`);
      values.push(updates.role);
    }
    if (updates.username !== undefined) {
      fields.push(`username = $${idx++}`);
      values.push(updates.username.toLowerCase().trim());
    }
    if (updates.assignedShedId !== undefined) {
      fields.push(`assigned_shed_id = $${idx++}`);
      values.push(updates.assignedShedId || null);
    }

    if (fields.length > 0) {
      fields.push(`updated_at = CURRENT_TIMESTAMP`);
      values.push(id);
      const query = `UPDATE users SET ${fields.join(", ")} WHERE id = $${idx} RETURNING *`;
      await p.query(query, values);
    }

    // If assignedShedId was changed, keep sheds & other users in 2-way sync
    if (updates.assignedShedId !== undefined) {
      await p.query(
        `UPDATE sheds SET assigned_worker_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE assigned_worker_id = $1`,
        [id]
      );
      if (updates.assignedShedId) {
        await p.query(
          `UPDATE users SET assigned_shed_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE assigned_shed_id = $1 AND id != $2`,
          [updates.assignedShedId, id]
        );
        await p.query(
          `UPDATE sheds SET assigned_worker_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
          [id, updates.assignedShedId]
        );
      }
    }

    return await this.findById(id);
  }

  static async delete(id: string): Promise<boolean> {
    const p = getPostgresPool();
    if (!p) return false;
    await p.query(
      `UPDATE sheds SET assigned_worker_id = NULL WHERE assigned_worker_id = $1`,
      [id]
    );
    const res = await p.query(`DELETE FROM users WHERE id = $1`, [id]);
    return (res.rowCount || 0) > 0;
  }
}

export interface NeonShed {
  id: string;
  _id?: string;
  shedNumber: number;
  name: string;
  capacity: number;
  assignedWorkerId?: any;
  currentBatchId?: string | null;
  status: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class NeonShedRepository {
  static async findAll(workerId?: string): Promise<any[]> {
    const p = getPostgresPool();
    if (!p) return [];
    let query = `
      SELECT s.id, s.id as "_id", s.shed_number as "shedNumber", s.name, s.capacity, 
             s.assigned_worker_id as "assignedWorkerId", s.current_batch_id as "currentBatchId", 
             s.status, s.notes, s.created_at as "createdAt", s.updated_at as "updatedAt",
             u.id as "w_id", u.name as "w_name", u.phone as "w_phone", u.username as "w_username"
      FROM sheds s
      LEFT JOIN users u ON (s.assigned_worker_id = u.id OR (s.assigned_worker_id IS NULL AND u.assigned_shed_id = s.id))
    `;
    const params: any[] = [];
    if (workerId) {
      query += ` WHERE (s.assigned_worker_id = $1 OR u.id = $1)`;
      params.push(workerId);
    }
    query += ` ORDER BY s.shed_number ASC`;
    const res = await p.query(query, params);
    return res.rows.map((r) => ({
      _id: r.id,
      id: r.id,
      shedNumber: r.shedNumber,
      name: r.name,
      capacity: r.capacity,
      status: r.status,
      notes: r.notes,
      assignedWorkerId: r.w_id
        ? { _id: r.w_id, id: r.w_id, name: r.w_name, phone: r.w_phone, username: r.w_username }
        : null,
      currentBatchId: r.currentBatchId,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
  }

  static async findById(id: string): Promise<any | null> {
    const p = getPostgresPool();
    if (!p) return null;
    const res = await p.query(
      `SELECT s.id, s.id as "_id", s.shed_number as "shedNumber", s.name, s.capacity, 
              s.assigned_worker_id as "assignedWorkerId", s.current_batch_id as "currentBatchId", 
              s.status, s.notes, s.created_at as "createdAt", s.updated_at as "updatedAt",
              u.id as "w_id", u.name as "w_name", u.phone as "w_phone", u.username as "w_username"
       FROM sheds s
       LEFT JOIN users u ON (s.assigned_worker_id = u.id OR (s.assigned_worker_id IS NULL AND u.assigned_shed_id = s.id))
       WHERE s.id = $1 LIMIT 1`,
      [id]
    );
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      _id: r.id,
      id: r.id,
      shedNumber: r.shedNumber,
      name: r.name,
      capacity: r.capacity,
      status: r.status,
      notes: r.notes,
      assignedWorkerId: r.w_id
        ? { _id: r.w_id, id: r.w_id, name: r.w_name, phone: r.w_phone, username: r.w_username }
        : null,
      currentBatchId: r.currentBatchId,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  static async create(shed: {
    name?: string;
    capacity?: number;
    shedNumber?: number;
    assignedWorkerId?: string | null;
    notes?: string;
  }): Promise<any> {
    const p = getPostgresPool();
    if (!p) throw new Error("Neon Postgres pool not initialized");
    let nextNum = shed.shedNumber;
    if (!nextNum || nextNum <= 0) {
      const maxNumRes = await p.query("SELECT COALESCE(MAX(shed_number), 0) + 1 as next_num FROM sheds");
      nextNum = parseInt(maxNumRes.rows[0].next_num, 10);
    }
    const id = `shed_00${nextNum}_${Date.now()}`;
    const name = shed.name?.trim() || `Shed ${nextNum}`;
    const capacity = shed.capacity || 5000;
    const assignedWorkerId = shed.assignedWorkerId || null;

    const res = await p.query(
      `INSERT INTO sheds (id, shed_number, name, capacity, assigned_worker_id, notes, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'active')
       ON CONFLICT (shed_number) DO UPDATE SET
         name = EXCLUDED.name,
         capacity = EXCLUDED.capacity,
         assigned_worker_id = COALESCE(EXCLUDED.assigned_worker_id, sheds.assigned_worker_id),
         updated_at = CURRENT_TIMESTAMP
       RETURNING id, shed_number as "shedNumber", name, capacity, assigned_worker_id as "assignedWorkerId", status`,
      [id, nextNum, name, capacity, assignedWorkerId, shed.notes || ""]
    );

    if (assignedWorkerId) {
      await this.assignWorker(res.rows[0].id, assignedWorkerId);
    }

    return { ...res.rows[0], _id: res.rows[0].id };
  }

  static async assignWorker(shedId: string, workerId: string | null): Promise<void> {
    const p = getPostgresPool();
    if (!p) return;
    // Clear old user that was assigned to this shed
    await p.query(
      `UPDATE users SET assigned_shed_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE assigned_shed_id = $1`,
      [shedId]
    );
    // If workerId was assigned to another shed, unassign that shed
    if (workerId) {
      await p.query(
        `UPDATE sheds SET assigned_worker_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE assigned_worker_id = $1 AND id != $2`,
        [workerId, shedId]
      );
    }
    await p.query(
      `UPDATE sheds SET assigned_worker_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [workerId, shedId]
    );
    if (workerId) {
      await p.query(
        `UPDATE users SET assigned_shed_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
        [shedId, workerId]
      );
    }
  }

  static async update(id: string, updates: any): Promise<any> {
    const p = getPostgresPool();
    if (!p) return null;
    if (updates.assignedWorkerId !== undefined) {
      await this.assignWorker(id, updates.assignedWorkerId);
    }
    const current = await this.findById(id);
    if (!current) return null;
    const name = updates.name !== undefined ? updates.name : current.name;
    const capacity = updates.capacity !== undefined ? updates.capacity : current.capacity;
    const status = updates.status !== undefined ? updates.status : current.status;
    const notes = updates.notes !== undefined ? updates.notes : current.notes;
    await p.query(
      `UPDATE sheds SET name = $1, capacity = $2, status = $3, notes = $4, updated_at = CURRENT_TIMESTAMP WHERE id = $5`,
      [name, capacity, status, notes, id]
    );
    return await this.findById(id);
  }

  static async delete(id: string): Promise<boolean> {
    const p = getPostgresPool();
    if (!p) throw new Error("Neon Postgres pool not initialized");

    // 1. Unassign any worker assigned to this shed
    await p.query(
      `UPDATE users SET assigned_shed_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE assigned_shed_id = $1`,
      [id]
    );

    // 2. Delete the shed record
    const res = await p.query(
      `DELETE FROM sheds WHERE id = $1 RETURNING id`,
      [id]
    );

    return (res.rowCount || 0) > 0;
  }
}
