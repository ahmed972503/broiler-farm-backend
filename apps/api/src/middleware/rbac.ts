import { Response, NextFunction } from "express";
import { AuthRequest } from "./auth";
import { Batch, DailyRecord, VaccinationTask } from "../models";

export function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthenticated" });
    return;
  }
  if (req.user.role !== "admin") {
    res
      .status(403)
      .json({ success: false, error: "Forbidden: Admin access required" });
    return;
  }
  next();
}

export function requireWorker(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthenticated" });
    return;
  }
  if (req.user.role !== "worker") {
    res
      .status(403)
      .json({ success: false, error: "Forbidden: Worker access required" });
    return;
  }
  next();
}

/** Normalize id-like values; reject arrays / empty / whitespace-only. */
export function normalizeResourceId(value: unknown): string | undefined {
  if (value == null) return undefined;
  if (Array.isArray(value)) return undefined;
  if (typeof value === "object") {
    const obj = value as { id?: unknown; _id?: unknown };
    const nested = obj.id ?? obj._id;
    if (nested == null || Array.isArray(nested)) return undefined;
    const s = String(nested).trim();
    return s || undefined;
  }
  const s = String(value).trim();
  return s || undefined;
}

function workerAssignedShedId(user: AuthRequest["user"]): string | undefined {
  if (!user) return undefined;
  return normalizeResourceId(user.assignedShedId as unknown);
}

function requestMountPath(req: AuthRequest): string {
  const base = String(req.baseUrl || "");
  const path = String(req.path || "");
  return `${base}${path}`.replace(/\/+/g, "/");
}

/**
 * Resolve the shed the request is trying to access.
 * Sources (in order): explicit shedId → sheds/:id → batchId → daily record id → vaccine task id.
 */
export async function resolveRequestedShedId(
  req: AuthRequest,
): Promise<{ shedId?: string; missingResource?: "daily_record" | "vaccination_task" | "batch" }> {
  const explicit =
    normalizeResourceId(req.params?.shedId) ||
    normalizeResourceId(req.query?.shedId) ||
    normalizeResourceId(req.body?.shedId);

  const mount = requestMountPath(req);
  const base = String(req.baseUrl || "");

  // GET/PUT /sheds/:id — param is the shed id (not shedId)
  if (
    !explicit &&
    /\/sheds$/i.test(base) &&
    normalizeResourceId(req.params?.id)
  ) {
    return { shedId: normalizeResourceId(req.params.id) };
  }

  if (explicit) {
    const bid =
      normalizeResourceId(req.params?.batchId) ||
      normalizeResourceId(req.query?.batchId) ||
      normalizeResourceId(req.body?.batchId);
    if (bid) {
      const batch = await Batch.findById(bid).select("shedId");
      if (!batch) return { missingResource: "batch" };
      const batchShed = normalizeResourceId((batch as any).shedId);
      // Own shedId + other shed's batchId must not pass.
      if (batchShed && batchShed !== explicit) return { shedId: batchShed };
    }
    return { shedId: explicit };
  }

  const batchId =
    normalizeResourceId(req.params?.batchId) ||
    normalizeResourceId(req.query?.batchId) ||
    normalizeResourceId(req.body?.batchId);

  if (batchId) {
    const batch = await Batch.findById(batchId).select("shedId");
    if (!batch) {
      return { missingResource: "batch" };
    }
    return { shedId: normalizeResourceId((batch as any).shedId) };
  }

  // PUT /daily-records/:id — resolve shed from the record
  if (
    /daily-records/i.test(base) &&
    normalizeResourceId(req.params?.id) &&
    !/unlock/i.test(mount)
  ) {
    const record = await DailyRecord.findById(req.params.id).select(
      "shedId batchId",
    );
    if (!record) {
      return { missingResource: "daily_record" };
    }
    let shedId = normalizeResourceId((record as any).shedId);
    if (!shedId && (record as any).batchId) {
      const batch = await Batch.findById((record as any).batchId).select(
        "shedId",
      );
      shedId = normalizeResourceId((batch as any)?.shedId);
    }
    return { shedId };
  }

  // POST /vaccinations/tasks/:id/complete
  if (
    /vaccinations/i.test(base) &&
    /tasks/i.test(mount) &&
    normalizeResourceId(req.params?.id)
  ) {
    const task = await VaccinationTask.findById(req.params.id).select(
      "shedId batchId",
    );
    if (!task) {
      return { missingResource: "vaccination_task" };
    }
    let shedId = normalizeResourceId((task as any).shedId);
    if (!shedId && (task as any).batchId) {
      const batch = await Batch.findById((task as any).batchId).select(
        "shedId",
      );
      shedId = normalizeResourceId((batch as any)?.shedId);
    }
    return { shedId };
  }

  return {};
}

/** True when GET /daily-records/today may omit shedId and use the worker's assigned shed. */
function isOptionalWorkerShedRoute(req: AuthRequest): boolean {
  if (String(req.method || "GET").toUpperCase() !== "GET") return false;
  const mount = requestMountPath(req);
  return /\/daily-records\/today\/?$/i.test(mount);
}

/**
 * Workers may only access their assigned shed (UI + API).
 * Admins pass through.
 *
 * Hardening (Phase 2 P0):
 * - Resolves shed from params.shedId, query, body, sheds/:id, batchId, daily record, vaccine task
 * - Rejects cross-shed access
 * - Rejects missing shed context on worker mutations (except GET today without shedId)
 * - Rejects array / empty manipulated identifiers via normalizeResourceId
 */
export async function requireShedAccess(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: "Unauthenticated" });
      return;
    }

    if (req.user.role === "admin") {
      next();
      return;
    }

    const assignedShedId = workerAssignedShedId(req.user);
    if (!assignedShedId) {
      res.status(403).json({
        success: false,
        error: "Forbidden: Worker has no assigned shed",
      });
      return;
    }

    const resolved = await resolveRequestedShedId(req);

    if (resolved.missingResource === "batch") {
      res.status(404).json({ success: false, error: "Batch not found" });
      return;
    }
    // Let controllers return 404 for missing daily/task resources after authz
    // still deny if we cannot prove the resource belongs to the worker.
    if (
      resolved.missingResource === "daily_record" ||
      resolved.missingResource === "vaccination_task"
    ) {
      res.status(404).json({
        success: false,
        error:
          resolved.missingResource === "daily_record"
            ? "Daily record not found"
            : "Vaccination task not found",
      });
      return;
    }

    const requestedShedId = resolved.shedId;

    if (requestedShedId) {
      if (requestedShedId !== assignedShedId) {
        res.status(403).json({
          success: false,
          error:
            "Forbidden: You are only authorized to access your assigned shed",
        });
        return;
      }
      // Bind canonical shed for downstream handlers
      (req as any).authorizedShedId = assignedShedId;
      next();
      return;
    }

    // No shed context resolved
    if (isOptionalWorkerShedRoute(req)) {
      (req as any).authorizedShedId = assignedShedId;
      next();
      return;
    }

    res.status(403).json({
      success: false,
      error:
        "Forbidden: shedId or batchId is required to authorize shed access",
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: err?.message || "Shed authorization failed",
    });
  }
}
