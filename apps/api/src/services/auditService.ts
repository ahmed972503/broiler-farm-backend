import { AuditLog } from "../models";
import { AuditAction } from "@broiler/shared";

/**
 * Audit write. Awaited: callers that `await` it (sync idempotency)
 * get the record persisted before the response is sent, so a
 * serverless freeze cannot lose it and a replayed packet is
 * recognised. Pass throwOnError when the audit row is load-bearing
 * (sync mutation guard); other callers keep log-and-continue.
 */
export async function logAuditEvent(
  params: {
    entityType: string;
    entityId: string;
    action: AuditAction;
    performedBy: string;
    previousState?: any;
    newState?: any;
  },
  options?: { throwOnError?: boolean },
): Promise<void> {
  try {
    await AuditLog.create({
      entityType: params.entityType,
      entityId: params.entityId.toString(),
      action: params.action,
      performedBy: params.performedBy.toString(),
      previousState: params.previousState || null,
      newState: params.newState || null,
      timestamp: new Date(),
    });
  } catch (err) {
    console.error("[AuditLog Error]: Failed to create audit log", err);
    if (options?.throwOnError) throw err;
  }
}
