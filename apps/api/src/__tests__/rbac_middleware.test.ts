import {
  requireAdmin,
  requireShedAccess,
  normalizeResourceId,
  resolveRequestedShedId,
} from "../middleware/rbac";
import { AuthRequest } from "../middleware/auth";
import { Response, NextFunction } from "express";

jest.mock("../models", () => ({
  Batch: {
    findById: jest.fn(),
  },
  DailyRecord: {
    findById: jest.fn(),
  },
  VaccinationTask: {
    findById: jest.fn(),
  },
}));

import { Batch, DailyRecord, VaccinationTask } from "../models";

const mockBatchFind = Batch.findById as jest.Mock;
const mockDailyFind = DailyRecord.findById as jest.Mock;
const mockTaskFind = VaccinationTask.findById as jest.Mock;

function selectChain(result: any) {
  return {
    select: jest.fn().mockResolvedValue(result),
  };
}

describe("RBAC Middleware Tests", () => {
  let mockReq: Partial<AuthRequest>;
  let mockRes: Partial<Response>;
  let nextFn: NextFunction;

  beforeEach(() => {
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    nextFn = jest.fn();
    mockBatchFind.mockReset();
    mockDailyFind.mockReset();
    mockTaskFind.mockReset();
  });

  describe("normalizeResourceId", () => {
    it("rejects arrays, empty strings, and whitespace", () => {
      expect(normalizeResourceId(["shed-1"])).toBeUndefined();
      expect(normalizeResourceId("")).toBeUndefined();
      expect(normalizeResourceId("   ")).toBeUndefined();
      expect(normalizeResourceId(null)).toBeUndefined();
    });

    it("accepts string ids and populated objects", () => {
      expect(normalizeResourceId("shed-1")).toBe("shed-1");
      expect(normalizeResourceId({ id: "shed-2" })).toBe("shed-2");
      expect(normalizeResourceId({ _id: "shed-3" })).toBe("shed-3");
    });
  });

  describe("requireAdmin", () => {
    it("returns 401 when request is unauthenticated", () => {
      mockReq = {};
      requireAdmin(mockReq as AuthRequest, mockRes as Response, nextFn);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ error: "Unauthenticated" }),
      );
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("returns 403 when user is a worker", () => {
      mockReq = {
        user: {
          _id: "worker-1",
          username: "worker1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
      };

      requireAdmin(mockReq as AuthRequest, mockRes as Response, nextFn);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("calls next() when user is an admin", () => {
      mockReq = {
        user: {
          _id: "admin-1",
          username: "admin",
          role: "admin",
        } as any,
      };

      requireAdmin(mockReq as AuthRequest, mockRes as Response, nextFn);

      expect(nextFn).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });
  });

  describe("requireShedAccess", () => {
    it("returns 401 when request is unauthenticated", async () => {
      mockReq = {};
      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("allows admin full access to any shed", async () => {
      mockReq = {
        user: {
          _id: "admin-1",
          username: "admin",
          role: "admin",
        } as any,
        params: { shedId: "shed-4" },
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(nextFn).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("allows worker access to their own assigned shed", async () => {
      mockReq = {
        user: {
          _id: "worker-1",
          username: "worker1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        params: { shedId: "shed-1" },
        baseUrl: "/api/daily-records",
        path: "/",
        method: "POST",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(nextFn).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("forbids worker access to a different shed (403 Forbidden)", async () => {
      mockReq = {
        user: {
          _id: "worker-1",
          username: "worker1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        params: { shedId: "shed-2" },
        baseUrl: "/api/daily-records",
        path: "/",
        method: "POST",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error:
            "Forbidden: You are only authorized to access your assigned shed",
        }),
      );
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("forbids worker without an assigned shed", async () => {
      mockReq = {
        user: {
          _id: "worker-floating",
          username: "worker99",
          role: "worker",
        } as any,
        params: { shedId: "shed-1" },
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: "Forbidden: Worker has no assigned shed",
        }),
      );
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("rejects missing shed context on worker mutation (no silent next)", async () => {
      mockReq = {
        user: {
          _id: "worker-1",
          username: "worker1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        params: {},
        query: {},
        body: {},
        baseUrl: "/api/weights",
        path: "/",
        method: "POST",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error:
            "Forbidden: shedId or batchId is required to authorize shed access",
        }),
      );
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("rejects array shedId manipulation", async () => {
      mockReq = {
        user: {
          _id: "worker-1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        body: { shedId: ["shed-1", "shed-2"] },
        baseUrl: "/api/weights",
        path: "/",
        method: "POST",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("treats /sheds/:id param as shed id for workers", async () => {
      mockReq = {
        user: {
          _id: "worker-1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        params: { id: "shed-2" },
        baseUrl: "/api/sheds",
        path: "/shed-2",
        method: "GET",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("allows worker GET /sheds/:id for assigned shed", async () => {
      mockReq = {
        user: {
          _id: "worker-1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        params: { id: "shed-1" },
        baseUrl: "/api/sheds",
        path: "/shed-1",
        method: "GET",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(nextFn).toHaveBeenCalled();
    });

    it("resolves shed from batchId and forbids foreign batch", async () => {
      mockBatchFind.mockReturnValue(selectChain({ shedId: "shed-2" }));

      mockReq = {
        user: {
          _id: "worker-1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        body: { batchId: "batch-foreign" },
        baseUrl: "/api/weights",
        path: "/",
        method: "POST",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("resolves shed from daily record id", async () => {
      mockDailyFind.mockReturnValue(selectChain({ shedId: "shed-1" }));

      mockReq = {
        user: {
          _id: "worker-1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        params: { id: "daily-1" },
        baseUrl: "/api/daily-records",
        path: "/daily-1",
        method: "PUT",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(nextFn).toHaveBeenCalled();
    });

    it("forbids updating another shed daily record by id", async () => {
      mockDailyFind.mockReturnValue(selectChain({ shedId: "shed-2" }));

      mockReq = {
        user: {
          _id: "worker-1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        params: { id: "daily-other" },
        baseUrl: "/api/daily-records",
        path: "/daily-other",
        method: "PUT",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("resolves shed from vaccination task id", async () => {
      mockTaskFind.mockReturnValue(selectChain({ shedId: "shed-2" }));

      mockReq = {
        user: {
          _id: "worker-1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        params: { id: "task-1" },
        baseUrl: "/api/vaccinations",
        path: "/tasks/task-1/complete",
        method: "POST",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(nextFn).not.toHaveBeenCalled();
    });

    it("allows GET /daily-records/today without shedId (uses assigned)", async () => {
      mockReq = {
        user: {
          _id: "worker-1",
          role: "worker",
          assignedShedId: "shed-1",
        } as any,
        params: {},
        baseUrl: "/api/daily-records",
        path: "/today",
        method: "GET",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(nextFn).toHaveBeenCalled();
      expect((mockReq as any).authorizedShedId).toBe("shed-1");
    });

    it("supports populated assignedShedId objects", async () => {
      mockReq = {
        user: {
          _id: "worker-1",
          role: "worker",
          assignedShedId: { id: "shed-1", name: "Shed 1" },
        } as any,
        query: { shedId: "shed-1" },
        baseUrl: "/api/daily-records",
        path: "/",
        method: "GET",
      };

      await requireShedAccess(
        mockReq as AuthRequest,
        mockRes as Response,
        nextFn,
      );

      expect(nextFn).toHaveBeenCalled();
    });
  });

  describe("resolveRequestedShedId", () => {
    it("returns missingResource when batch does not exist", async () => {
      mockBatchFind.mockReturnValue(selectChain(null));
      const req = {
        body: { batchId: "missing" },
        params: {},
        query: {},
        baseUrl: "/api/weights",
        path: "/",
      } as any;

      const result = await resolveRequestedShedId(req);
      expect(result.missingResource).toBe("batch");
    });
  });
});
