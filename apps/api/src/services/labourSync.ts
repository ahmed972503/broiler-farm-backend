import { Staff, User } from "../models";
import { NeonUserRepository } from "../config/postgres";

type WorkerLike = {
  id?: string;
  _id?: string;
  name?: string;
  phone?: string;
  role?: string;
  assignedShedId?: any;
  isActive?: boolean;
  createdAt?: string | Date;
};

let inflight: Promise<void> | null = null;

export function idOf(value: any): string {
  if (!value) return "";
  if (typeof value === "object") return String(value.id || value._id || "");
  return String(value);
}

function digits(phone: any): string {
  return String(phone || "").replace(/\D/g, "");
}

function ymd(value: any): string {
  if (!value) return new Date().toISOString().slice(0, 10);
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const dt = new Date(value);
  if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function normName(value: any): string {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function isPlaceholderPhone(phone: string): boolean {
  return !phone || phone === "03000000000";
}

/**
 * Match one login worker to at most one labour row.
 * Shared phones and duplicate names never collapse two workers into one row.
 */
export function pickStaffForWorker(
  staffList: any[],
  worker: WorkerLike,
  workers: WorkerLike[],
  claimedStaffIds: Set<string>,
): any | null {
  const workerId = idOf(worker.id || worker._id);
  const available = (staffList || []).filter((staff) => {
    const staffId = idOf(staff?.id || staff?._id);
    return staffId && !claimedStaffIds.has(staffId);
  });

  if (workerId) {
    const byUser = available.find(
      (staff) => staff.userId && String(staff.userId) === workerId,
    );
    if (byUser) return byUser;
  }

  const unlinked = available.filter((staff) => !staff.userId);

  const workerPhone = digits(worker.phone);
  const phoneUniqueAmongWorkers =
    !isPlaceholderPhone(workerPhone) &&
    workers.filter((w) => digits(w.phone) === workerPhone).length === 1;
  if (phoneUniqueAmongWorkers) {
    const phoneMatches = unlinked.filter(
      (staff) => digits(staff.phone) === workerPhone,
    );
    if (phoneMatches.length === 1) return phoneMatches[0];
  }

  const workerName = normName(worker.name);
  const nameUniqueAmongWorkers =
    Boolean(workerName) &&
    workers.filter((w) => normName(w.name) === workerName).length === 1;
  if (nameUniqueAmongWorkers) {
    const nameMatches = unlinked.filter(
      (staff) => normName(staff.name) === workerName,
    );
    if (nameMatches.length === 1) return nameMatches[0];
  }

  return null;
}

async function listWorkerUsers(): Promise<WorkerLike[]> {
  try {
    const neonUsers = await NeonUserRepository.findAll();
    const workers = (neonUsers || []).filter(
      (u) => u && u.role === "worker" && u.isActive !== false,
    );
    if (workers.length > 0) return workers;
  } catch (err) {
    console.warn("[Labour] Neon worker list failed:", err);
  }

  const fromModel = ((await User.find({ role: "worker" })) as any[]) || [];
  return fromModel.filter((u) => u && u.isActive !== false);
}

async function syncWorkerLabourRecords(): Promise<void> {
  const [workers, staffDocs] = await Promise.all([
    listWorkerUsers(),
    Staff.find({}) as any,
  ]);
  const staffList: any[] = Array.isArray(staffDocs) ? staffDocs : [];
  const claimedStaffIds = new Set<string>();

  for (const worker of workers) {
    const workerId = idOf(worker.id || worker._id);
    if (!workerId) continue;

    const existing = pickStaffForWorker(
      staffList,
      worker,
      workers,
      claimedStaffIds,
    );
    const assignedShedId = idOf(worker.assignedShedId) || null;
    const phone =
      worker.phone && String(worker.phone).trim().length >= 10
        ? String(worker.phone).trim()
        : "03000000000";

    if (existing) {
      claimedStaffIds.add(idOf(existing.id || existing._id));
      // Deleted labour: claim the tombstone so no fresh row is created
      // for this login worker, and never update/resurrect it.
      if (isDeletedStaff(existing)) continue;
      let dirty = false;
      if (!existing.userId) {
        existing.userId = workerId;
        dirty = true;
      }
      if (worker.name && existing.name !== worker.name) {
        existing.name = worker.name;
        dirty = true;
      }
      if (phone && existing.phone !== phone) {
        existing.phone = phone;
        dirty = true;
      }
      if (assignedShedId && idOf(existing.assignedShedId) !== assignedShedId) {
        existing.assignedShedId = assignedShedId;
        dirty = true;
      }
      if (dirty && typeof existing.save === "function") {
        await existing.save();
      }
      continue;
    }

    const created = await Staff.create({
      name: worker.name || "Worker",
      phone,
      role: "worker",
      userId: workerId,
      assignedShedId,
      dailyWage: 0,
      monthlySalary: 0,
      status: "active",
      joiningDate: ymd(worker.createdAt),
      notes: "Linked from worker login",
    });
    staffList.push(created);
    claimedStaffIds.add(idOf(created.id || created._id));
  }
}

/** Deleted labour tombstone — hidden everywhere, never resurrected. */
export function isDeletedStaff(staff: any): boolean {
  return Boolean(staff?.isDeleted || staff?.deletedAt);
}

/**
 * What deleting one labour row touches. Cascade is scoped to that
 * labour's own advance + attendance/leave records only. A linked login
 * user account and its shed assignment are never deleted; the staff
 * row becomes a tombstone so sync does not recreate it. Labour expense
 * ledger rows (money already paid) stay as accounting history.
 */
export function labourDeletePlan(staff: any) {
  return {
    cascadeCollections: ["staff_advances", "attendance"] as const,
    keepLoginUser: Boolean(staff?.userId),
    // The login user's own shed assignment (users.assigned_shed_id)
    // is never touched by a labour delete.
    keepShedAssignment: Boolean(staff?.userId),
    // The staff row's own assignedShedId is unlinked on the tombstone
    // (see prepareStaffTombstone) so a dangling shed reference can
    // never block the delete with an FK violation.
    unlinkStaffShedAssignment: true,
    tombstoneStaffRow: true,
    keepExpenseLedger: true,
  };
}

/**
 * Turn a staff row into its delete tombstone, in place.
 *
 * assignedShedId must be cleared before save(): staff rows are stored
 * as JSONB and a DB trigger syncs data->>'assignedShedId' into the
 * staff.assigned_shed_id FK column on every update. If that shed was
 * already deleted (e.g. a test shed removed directly in the DB), the
 * stored id dangles and rewriting it on the tombstone save fails with
 * staff_assigned_shed_id_fkey, trapping the row undeletable. A deleted
 * labour holds no shed, so unlink it; userId stays so worker sync
 * claims this tombstone instead of recreating the labour, and the
 * login user plus its own shed assignment are never touched.
 */
export function prepareStaffTombstone(staff: any, nowIso: string): any {
  staff.isDeleted = true;
  staff.deletedAt = nowIso;
  staff.status = "inactive";
  staff.monthlySalary = 0;
  staff.dailyWage = 0;
  staff.assignedShedId = null;
  return staff;
}

/** Keep Labour rows in sync with login workers. Workers are labour. */
export async function ensureWorkerLabourRecords(): Promise<void> {
  if (inflight) return inflight;
  inflight = syncWorkerLabourRecords()
    .catch((err) => {
      console.warn("[Labour] worker sync skipped:", err);
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
