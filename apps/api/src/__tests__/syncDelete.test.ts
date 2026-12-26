/**
 * Sync DELETE must clear the offline queue for every entity:
 * previously only DAILY_RECORD handled DELETE, so an EXPENSE delete
 * failed validation (and a SALE delete created a sale) forever.
 */
jest.mock("../models", () => {
  const model = () => ({
    find: jest.fn(),
    findById: jest.fn(),
    findOne: jest.fn(),
    findByIdAndDelete: jest.fn(async () => null),
    create: jest.fn(),
  });
  return {
    DailyRecord: model(),
    WeightRecord: model(),
    VaccinationTask: model(),
    MedicineRecord: model(),
    DailyMedicineSheet: model(),
    FeedIssue: model(),
    FeedTransfer: model(),
    Expense: model(),
    Attendance: model(),
    AuditLog: model(),
    FeedStock: model(),
    Batch: model(),
    Sale: model(),
    Shed: model(),
    DailyKharchaEntry: model(),
  };
});
jest.mock("../services/auditService", () => ({
  logAuditEvent: jest.fn(async () => {}),
}));

import * as models from "../models";
import { SyncService } from "../services/syncService";

const M = models as any;

function q(rows: any): any {
  const p: any = Promise.resolve(rows);
  p.sort = () => q(rows);
  p.populate = () => q(rows);
  p.limit = () => q(rows);
  p.select = () => q(rows);
  return p;
}

describe("sync DELETE clears queue", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    M.AuditLog.findOne.mockImplementation(() => q(null));
    for (const m of [M.Expense, M.Sale, M.WeightRecord, M.DailyKharchaEntry]) {
      m.findByIdAndDelete.mockImplementation(async (id: string) => ({ _id: id }));
    }
  });

  it.each([
    ["EXPENSE", "Expense"],
    ["SALE", "Sale"],
    ["WEIGHT_RECORD", "WeightRecord"],
    ["DAILY_KHARCHA", "DailyKharchaEntry"],
  ])("%s DELETE deletes by id and resolves synced", async (entityType, modelName) => {
    const results = await SyncService.processSyncPacket(
      {
        items: [
          {
            clientMutationId: `mut-${entityType}`,
            entityType,
            action: "DELETE",
            payload: { id: "row_1" },
            clientTimestamp: new Date().toISOString(),
          },
        ],
      } as any,
      "user1",
    );
    expect(results[0].status).toBe("synced");
    expect(results[0].serverId).toBe("row_1");
    expect(M[modelName].findByIdAndDelete).toHaveBeenCalledWith("row_1");
    expect(M[modelName].create).not.toHaveBeenCalled();
  });

  it("DELETE of already-missing row is idempotent (synced)", async () => {
    M.Expense.findByIdAndDelete.mockImplementation(async () => null);
    const results = await SyncService.processSyncPacket(
      {
        items: [
          {
            clientMutationId: "mut-missing",
            entityType: "EXPENSE",
            action: "DELETE",
            payload: { id: "gone" },
            clientTimestamp: new Date().toISOString(),
          },
        ],
      } as any,
      "user1",
    );
    expect(results[0].status).toBe("synced");
  });
});
