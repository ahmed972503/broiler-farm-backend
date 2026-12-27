import { Response } from "express";
import { Staff, Attendance, StaffAdvance, Expense } from "../models";
import { AuthRequest } from "../middleware/auth";
import { logAuditEvent } from "../services/auditService";
import { calculateStaffWage } from "@broiler/shared";
import {
  ensureWorkerLabourRecords,
  isDeletedStaff,
  labourDeletePlan,
} from "../services/labourSync";
import { buildLabourHistory } from "../services/labourHistory";

export class StaffController {
  static async getStaff(_req: AuthRequest, res: Response): Promise<void> {
    try {
      try {
        await ensureWorkerLabourRecords();
      } catch (syncErr) {
        console.warn("[Labour] worker sync skipped:", syncErr);
      }
      const staffList = await Staff.find()
        .populate("assignedShedId", "name shedNumber")
        .sort({ name: 1 });
      res.json({
        success: true,
        data: (staffList as any[]).filter((s) => !isDeletedStaff(s)),
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createStaff(req: AuthRequest, res: Response): Promise<void> {
    try {
      const body = { ...req.body };
      let monthly = Math.round(Number(body.monthlySalary) || 0);
      let daily = Math.round(Number(body.dailyWage) || 0);
      // Prefer exact whole monthly; daily = floor(monthly/30) — no .3333 decimals
      if (monthly > 0) {
        daily = Math.max(1, Math.floor(monthly / 30));
      } else if (daily > 0) {
        monthly = daily * 30;
      }
      body.dailyWage = daily;
      body.monthlySalary = monthly;
      if (!body.phone || String(body.phone).trim().length < 10) {
        body.phone = "03000000000";
      }
      const staff = await Staff.create(body);
      await logAuditEvent({
        entityType: "Staff",
        entityId: staff._id.toString(),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: staff.toObject(),
      });
      res.status(201).json({ success: true, data: staff });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async updateStaff(req: AuthRequest, res: Response): Promise<void> {
    try {
      const staff = await Staff.findById(req.params.id);
      if (!staff || isDeletedStaff(staff)) {
        res
          .status(404)
          .json({ success: false, error: "Staff member not found" });
        return;
      }
      const previousState = staff.toObject();
      const body = { ...req.body };
      let monthly = Number(body.monthlySalary);
      let daily = Number(body.dailyWage);
      if (Number.isFinite(monthly) && monthly > 0) {
        monthly = Math.round(monthly);
        body.monthlySalary = monthly;
        body.dailyWage = Math.max(1, Math.floor(monthly / 30));
      } else if (
        Number.isFinite(daily) &&
        daily > 0 &&
        !(Number((staff as any).monthlySalary) > 0)
      ) {
        daily = Math.round(daily);
        body.dailyWage = daily;
        body.monthlySalary = daily * 30;
      }
      Object.assign(staff, body);
      await staff.save();

      await logAuditEvent({
        entityType: "Staff",
        entityId: staff._id.toString(),
        action: "UPDATE",
        performedBy: req.user!._id,
        previousState,
        newState: staff.toObject(),
      });
      res.json({ success: true, data: staff });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async recordAttendance(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const { staffId, date, status, notes } = req.body;
      const staff = await Staff.findById(staffId);
      if (!staff || isDeletedStaff(staff)) {
        res
          .status(404)
          .json({ success: false, error: "Staff member not found" });
        return;
      }

      let record = await Attendance.findOne({ staffId, date });
      if (!record) {
        record = await Attendance.create({
          staffId,
          date,
          status,
          dailyWageAmount: staff.dailyWage,
          notes,
          recordedBy: req.user!._id,
        });
      } else {
        record.status = status;
        record.notes = notes || record.notes;
        await record.save();
      }

      res.status(200).json({ success: true, data: record });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getAttendance(req: AuthRequest, res: Response): Promise<void> {
    try {
      const query: any = {};
      if (req.query.date) query.date = req.query.date;
      if (req.query.staffId) query.staffId = req.query.staffId;

      const records = await Attendance.find(query)
        .populate("staffId", "name role dailyWage")
        .sort({ date: -1 });

      res.json({ success: true, data: records });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createAdvance(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { staffId, date, amount, reason } = req.body;
      const staff = await Staff.findById(staffId);
      if (!staff || isDeletedStaff(staff)) {
        res
          .status(404)
          .json({ success: false, error: "Staff member not found" });
        return;
      }

      const advance = await StaffAdvance.create({
        staffId,
        date,
        amount,
        reason,
        status: "pending",
      });

      // Record labour expense
      await Expense.create({
        category: "labour",
        amount,
        date,
        description: `Staff wage advance paid to ${staff.name}: ${reason || "N/A"}`,
        paymentMethod: "cash",
        paidTo: staff.name,
        createdBy: req.user!._id,
      });

      res.status(201).json({ success: true, data: advance });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async deleteStaff(req: AuthRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id || "");
      const staff: any = await Staff.findById(id);
      // Idempotent: deleting an already-deleted / unknown labour is a
      // success no-op, so a double tap or retry never errors.
      if (!staff || isDeletedStaff(staff)) {
        res.json({
          success: true,
          data: { staffId: id, deleted: false, alreadyDeleted: true },
        });
        return;
      }
      const plan = labourDeletePlan(staff);
      const previousState =
        typeof staff.toObject === "function" ? staff.toObject() : { ...staff };
      // Cascade only this labour's own records, by staffId (never name:
      // duplicate names exist). Expense ledger rows for advances already
      // paid stay as accounting history.
      const [advances, attendance] = await Promise.all([
        StaffAdvance.deleteMany({ staffId: id }),
        Attendance.deleteMany({ staffId: id }),
      ]);
      // Tombstone, not hard delete: a linked login worker's account and
      // shed assignment stay untouched, and ensureWorkerLabourRecords
      // claims this row instead of recreating the labour on next load.
      staff.isDeleted = true;
      staff.deletedAt = new Date().toISOString();
      staff.status = "inactive";
      staff.monthlySalary = 0;
      staff.dailyWage = 0;
      await staff.save();
      await logAuditEvent({
        entityType: "Staff",
        entityId: id,
        action: "DELETE",
        performedBy: req.user!._id,
        previousState,
        newState: {
          deleted: true,
          deletedAdvances: advances?.deletedCount ?? 0,
          deletedAttendance: attendance?.deletedCount ?? 0,
          keepLoginUser: plan.keepLoginUser,
          keepShedAssignment: plan.keepShedAssignment,
        },
      });
      res.json({
        success: true,
        data: {
          staffId: id,
          deleted: true,
          alreadyDeleted: false,
          deletedAdvances: advances?.deletedCount ?? 0,
          deletedAttendance: attendance?.deletedCount ?? 0,
          loginUserKept: plan.keepLoginUser,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getStaffHistory(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const id = String(req.params.id || "");
      let staff: any = null;
      try {
        staff = await Staff.findById(id);
      } catch {
        staff = null;
      }
      if (!staff || isDeletedStaff(staff)) {
        res
          .status(404)
          .json({ success: false, error: "Staff member not found" });
        return;
      }
      const monthRaw = String(req.query.month || "");
      const month = /^\d{4}-\d{2}$/.test(monthRaw)
        ? monthRaw
        : new Date().toISOString().substring(0, 7);
      // Only this labour's own records, by staffId (duplicate names
      // exist — never match history by name).
      const [advances, attendance] = await Promise.all([
        StaffAdvance.find({ staffId: id }),
        Attendance.find({ staffId: id }),
      ]);
      const data = buildLabourHistory(
        typeof staff.toObject === "function" ? staff.toObject() : staff,
        advances as any[],
        attendance as any[],
        month,
      );
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getWageSummary(req: AuthRequest, res: Response): Promise<void> {
    try {
      const monthStr =
        (req.query.month as string) || new Date().toISOString().substring(0, 7);
      // Workers are labour: link login workers onto the staff table first.
      try {
        await ensureWorkerLabourRecords();
      } catch (syncErr) {
        console.warn("[Labour] worker sync skipped:", syncErr);
      }
      // Include left labour too — UI shows Status / leaving date
      const staffList = ((await Staff.find({}).sort({ name: 1 })) as any[]).filter(
        (s) => !isDeletedStaff(s),
      );

      const summaries = await Promise.all(
        staffList.map(async (staff) => {
          const attendance = await Attendance.find({
            staffId: staff._id,
            date: { $regex: `^${monthStr}` },
          });

          const presentCount = attendance.filter(
            (a) => a.status === "present",
          ).length;
          const halfDayCount = attendance.filter(
            (a) => a.status === "half_day",
          ).length;
          const absentCount = attendance.filter(
            (a) => a.status === "absent",
          ).length;
          const leaveCount = attendance.filter(
            (a) => a.status === "leave",
          ).length;

          const advances = await StaffAdvance.find({
            staffId: staff._id,
            date: { $regex: `^${monthStr}` },
          });
          const totalAdvances = advances.reduce((sum, a) => sum + a.amount, 0);

          const dailyWage = Math.round(Number(staff.dailyWage) || 0);
          // Exact stored monthly salary wins — dailyWage is floor(monthly/30),
          // so dailyWage * 30 loses the remainder (50000 -> 1666*30 = 49980).
          const storedMonthly = Math.round(
            Number((staff as any).monthlySalary) || 0,
          );
          const monthlySalary =
            storedMonthly > 0 ? storedMonthly : dailyWage * 30;
          const advancesRounded = Math.round(totalAdvances);
          const wageCalc = calculateStaffWage(
            dailyWage,
            presentCount,
            halfDayCount,
            advancesRounded,
          );
          const grossWage = wageCalc.grossWage;
          const netPayable = wageCalc.netPayable;
          const leaveDeduction = Math.max(
            0,
            Math.round(
              (absentCount + leaveCount) * dailyWage +
                halfDayCount * dailyWage * 0.5,
            ),
          );

          return {
            staffId: staff._id,
            userId: (staff as any).userId || null,
            staffName: staff.name,
            phone: staff.phone,
            role: staff.role,
            status: staff.status || "active",
            joiningDate: staff.joiningDate || "",
            leavingDate: (staff as any).leavingDate || "",
            dailyWage,
            monthlySalary,
            presentDays: presentCount,
            halfDays: halfDayCount,
            absentDays: absentCount,
            leaveDays: leaveCount,
            leaveDeduction,
            grossWage,
            advancesDeducted: advancesRounded,
            netPayable,
            advances: advances.map((a) => ({
              id: a._id,
              date: a.date,
              amount: a.amount,
              reason: a.reason || "",
            })),
          };
        }),
      );

      res.json({ success: true, month: monthStr, data: summaries });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
