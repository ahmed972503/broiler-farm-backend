import { NextFunction, Response } from "express";
import { Staff, Attendance, StaffAdvance, StaffSalaryPayment, Expense } from "../models";
import { AuthRequest } from "../middleware/auth";
import { logAuditEvent } from "../services/auditService";
import { calculateSalaryMonth, normalizeSalaryHistory } from "@broiler/shared";
import {
  ensureWorkerLabourRecords,
  isDeletedStaff,
  labourDeletePlan,
  prepareStaffTombstone,
} from "../services/labourSync";
import { buildLabourHistory } from "../services/labourHistory";

function monthKeyOf(value: any): string {
  const raw = String(value || "");
  return /^\d{4}-\d{2}/.test(raw) ? raw.slice(0, 7) : "";
}

/** History with existing salary assumed from joining month. */
function staffSalaryHistory(staff: any, monthly: number) {
  return normalizeSalaryHistory(
    Array.isArray(staff?.salaryHistory) ? staff.salaryHistory : [],
    monthly,
    monthKeyOf(staff?.joiningDate),
  );
}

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
      if (body.status === "inactive" && !monthKeyOf(body.leavingDate)) {
        res.status(400).json({
          success: false,
          error: "Leaving date is required when labour is inactive. / Inactive karte waqt leaving date zaroori hai.",
        });
        return;
      }
      body.salaryHistory = staffSalaryHistory(body, monthly);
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
      const nextStatus = body.status ?? staff.status;
      const nextLeaving = body.leavingDate ?? (staff as any).leavingDate;
      if (nextStatus === "inactive" && !monthKeyOf(nextLeaving)) {
        res.status(400).json({
          success: false,
          error: "Leaving date is required when labour is inactive. / Inactive karte waqt leaving date zaroori hai.",
        });
        return;
      }
      // Salary change = new history entry from its effective month
      // (body.salaryEffectiveMonth, default current month); earlier
      // months keep their old rate. Same-month entry is replaced.
      const oldMonthly = Math.round(Number((staff as any).monthlySalary) || 0);
      const newMonthly = Math.round(Number(body.monthlySalary) || 0);
      if (newMonthly > 0 && newMonthly !== oldMonthly) {
        const effectiveMonth =
          monthKeyOf(body.salaryEffectiveMonth) ||
          new Date().toISOString().substring(0, 7);
        const history = staffSalaryHistory(
          { ...staff.toObject(), joiningDate: body.joiningDate || staff.joiningDate },
          oldMonthly,
        ).filter((e) => e.effectiveMonth !== effectiveMonth);
        history.push({ effectiveMonth, monthlySalary: newMonthly });
        history.sort((a, b) => a.effectiveMonth.localeCompare(b.effectiveMonth));
        body.salaryHistory = history;
      } else if (!Array.isArray((staff as any).salaryHistory) ||
                 !(staff as any).salaryHistory.length) {
        body.salaryHistory = staffSalaryHistory(
          { ...staff.toObject(), joiningDate: body.joiningDate || staff.joiningDate },
          oldMonthly || newMonthly,
        );
      }
      delete body.salaryEffectiveMonth;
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

  static async createSalaryPayment(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const { staffId, date, amount, note } = req.body;
      const staff = await Staff.findById(staffId);
      if (!staff || isDeletedStaff(staff)) {
        res
          .status(404)
          .json({ success: false, error: "Staff member not found" });
        return;
      }
      const payAmount = Math.round(Number(amount) || 0);
      if (!(payAmount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) {
        res.status(400).json({
          success: false,
          error: "Amount and date are required. / Raqam aur date zaroori hain.",
        });
        return;
      }
      const month = monthKeyOf(req.body.month) || String(date).slice(0, 7);
      const payment = await StaffSalaryPayment.create({
        staffId,
        date,
        month,
        amount: payAmount,
        note: String(note || ""),
        createdBy: String(req.user!._id),
      });
      // Labour expense for the cash actually paid. Advances already
      // counted as expense when given; this is the remaining salary
      // cash, so no double count (shared formula deducts both).
      await Expense.create({
        category: "labour",
        amount: payAmount,
        date,
        description: `Salary paid to ${staff.name} (${month})${note ? `: ${note}` : ""}`,
        paymentMethod: "cash",
        paidTo: staff.name,
        createdBy: req.user!._id,
      });
      await logAuditEvent({
        entityType: "StaffSalaryPayment",
        entityId: String((payment as any)._id || (payment as any).id || ""),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: { staffId, date, month, amount: payAmount },
      });
      res.status(201).json({ success: true, data: payment });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async deleteSalaryPayment(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const id = String(req.params.id || "");
      const payment: any = await StaffSalaryPayment.findById(id);
      if (!payment) {
        res.json({ success: true, data: { id, deleted: false } });
        return;
      }
      await StaffSalaryPayment.findByIdAndDelete(id);
      await logAuditEvent({
        entityType: "StaffSalaryPayment",
        entityId: id,
        action: "DELETE",
        performedBy: req.user!._id,
        previousState: {
          staffId: payment.staffId,
          date: payment.date,
          month: payment.month,
          amount: payment.amount,
        },
      });
      // Note: the labour Expense row created with the payment stays
      // as accounting history, same as advance expenses on staff
      // delete; balance/carry recompute from payments on read.
      res.json({ success: true, data: { id, deleted: true } });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async deleteStaff(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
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
      const [advances, attendance, payments] = await Promise.all([
        StaffAdvance.deleteMany({ staffId: id }),
        Attendance.deleteMany({ staffId: id }),
        StaffSalaryPayment.deleteMany({ staffId: id }),
      ]);
      // Tombstone, not hard delete: a linked login worker's account and
      // its shed assignment stay untouched, and ensureWorkerLabourRecords
      // claims this row instead of recreating the labour on next load.
      // prepareStaffTombstone unlinks the staff row's own assignedShedId
      // first: if that shed was already deleted, rewriting the dangling
      // id on save violates staff_assigned_shed_id_fkey and the row can
      // never be deleted.
      prepareStaffTombstone(staff, new Date().toISOString());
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
          deletedPayments: payments?.deletedCount ?? 0,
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
      // Through the central error handler: FK/constraint failures get
      // the clean bilingual message, never the raw DB error text.
      next(err);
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
      const [advances, attendance, payments] = await Promise.all([
        StaffAdvance.find({ staffId: id }),
        Attendance.find({ staffId: id }),
        StaffSalaryPayment.find({ staffId: id }),
      ]);
      const data = buildLabourHistory(
        typeof staff.toObject === "function" ? staff.toObject() : staff,
        advances as any[],
        attendance as any[],
        month,
        payments as any[],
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
          // Attendance/leave no longer affects salary (owner: leave
          // commented out). The attendance table + POST/GET
          // /staff/attendance endpoints stay untouched; only the
          // salary calculation stopped reading them.
          // const attendance = await Attendance.find({
          //   staffId: staff._id,
          //   date: { $regex: `^${monthStr}` },
          // });
          // present/half/absent/leave counts + leaveDeduction removed
          // from the wage calculation (see salaryLedger in shared).

          // ALL advances (not just this month): previousCarry is
          // derived from joining month through this month, never
          // stored, so an edited old advance recalculates on read.
          const allAdvances = await StaffAdvance.find({
            staffId: staff._id,
          });
          const monthAdvances = (allAdvances as any[]).filter((a) =>
            String(a.date || "").startsWith(monthStr),
          );
          const allPayments = await StaffSalaryPayment.find({
            staffId: staff._id,
          });

          const dailyWage = Math.round(Number(staff.dailyWage) || 0);
          // Exact stored monthly salary wins — dailyWage is
          // floor(monthly/30), so dailyWage * 30 loses the remainder
          // (50000 -> 1666*30 = 49980). Fallback lives in shared.
          const storedMonthly = Math.round(
            Number((staff as any).monthlySalary) || 0,
          );
          const monthlySalary =
            storedMonthly > 0 ? storedMonthly : dailyWage * 30;
          const wage = calculateSalaryMonth({
            monthlySalary: storedMonthly,
            dailyWage,
            salaryHistory: (staff as any).salaryHistory || [],
            joiningDate: staff.joiningDate || "",
            leavingDate: (staff as any).leavingDate || "",
            status: staff.status || "active",
            advances: (allAdvances as any[]).map((a) => ({
              date: a.date,
              amount: a.amount,
            })),
            payments: (allPayments as any[]).map((pay) => ({
              date: pay.date,
              month: pay.month,
              amount: pay.amount,
            })),
            targetMonth: monthStr,
          });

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
            // Stored rate (edit form); `salary` is this month's
            // salary (0 before joining / after leaving month).
            monthlySalary,
            salary: wage.salary,
            monthlyRate: wage.monthlyRate,
            workedDays: wage.workedDays,
            daysInMonth: wage.daysInMonth,
            salaryHistory: staffSalaryHistory(staff, monthlySalary),
            isLeft: staff.status === "inactive" || Boolean((staff as any).leavingDate),
            previousCarry: wage.previousCarry,
            previousUnpaid: wage.previousUnpaid,
            advance: wage.advance,
            netPayable: wage.netPayable,
            totalOwed: wage.totalOwed,
            paid: wage.paid,
            balanceDue: wage.balanceDue,
            carryNext: wage.carryNext,
            payments: (allPayments as any[])
              .filter(
                (pay) =>
                  String(pay.month || String(pay.date || "").slice(0, 7)) ===
                  monthStr,
              )
              .map((pay) => ({
                id: pay._id,
                date: pay.date,
                month: pay.month,
                amount: pay.amount,
                note: pay.note || "",
              })),
            // Compat aliases for older app builds; same values.
            grossWage: wage.salary,
            advancesDeducted: wage.advance,
            advances: monthAdvances.map((a) => ({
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
