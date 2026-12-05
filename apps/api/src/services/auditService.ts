import { AuditLog } from "../models";
import { AuditAction } from "@broiler/shared";

/**
 * Fire-and-forget audit write. Never block the API response on Neon latency.
 */
export function logAuditEvent(params: {
  entityType: string;
  entityId: string;
  action: AuditAction;
  performedBy: string;
  previousState?: any;
  newState?: any;
}): void {
  void (async () => {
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
    }
  })();
}
