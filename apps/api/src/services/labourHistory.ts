/**
 * Per-labour history, built only from that labour's own server records
 * (staff_advances + attendance/leave, matched by staffId — never by
 * name, duplicate names exist). Pure function so the numbers can be
 * tested against the Labour table exactly.
 *
 * Summary math is the ONE shared salary formula (salaryLedger /
 * calculateSalaryMonth in @broiler/shared), same as the wages API,
 * the wages report and the staff screen's backend fields:
 * available = salary - previousCarry - advance, net = max(0, ...),
 * carryNext = max(0, -available), recomputed from joining month.
 * Leave/attendance does not affect salary. Leave rows are still
 * returned in the payload (data preserved) but the staff screen's
 * leave section is commented out.
 */
import { calculateSalaryMonth } from "@broiler/shared";

function idOf(value: any): string {
  if (!value) return "";
  if (typeof value === "object") return String(value.id || value._id || "");
  return String(value);
}

function ymd(value: any): string {
  const raw = String(value || "");
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const dt = new Date(value);
  return Number.isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const dt = new Date(`${iso}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function buildLabourHistory(
  staff: any,
  advancesIn: any[],
  attendanceIn: any[],
  month: string,
  paymentsIn: any[] = [],
) {
  const staffId = idOf(staff?.id || staff?._id);
  const own = (row: any) => {
    const rowStaffId = idOf(row?.staffId);
    // Rows fetched by staffId carry it; a mismatched id never belongs
    // to this labour (duplicate-name safety).
    return !rowStaffId || rowStaffId === staffId;
  };

  const dailyWage = Math.round(Number(staff?.dailyWage) || 0);
  const storedMonthly = Math.round(Number(staff?.monthlySalary) || 0);
  const salary = storedMonthly > 0 ? storedMonthly : dailyWage * 30;

  // Advances: chronological running total, presented newest first.
  const advancesAsc = (advancesIn || [])
    .filter(own)
    .map((a) => ({
      id: idOf(a?.id || a?._id),
      date: ymd(a?.date),
      amount: Math.round(Number(a?.amount) || 0),
      reason: String(a?.reason || ""),
      status: String(a?.status || ""),
    }))
    .filter((a) => a.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  let running = 0;
  const advances = advancesAsc
    .map((a) => {
      running += a.amount;
      return { ...a, runningTotal: running };
    })
    .reverse();

  const advanceMonthSubtotals = monthSubtotals(
    advancesAsc.map((a) => ({ date: a.date, value: a.amount })),
  );

  // Leave/absent: consecutive same-status days grouped into one range.
  const leaveRows = (attendanceIn || [])
    .filter(own)
    .map((r) => ({
      id: idOf(r?.id || r?._id),
      date: ymd(r?.date),
      status: String(r?.status || ""),
      notes: String(r?.notes || ""),
    }))
    .filter(
      (r) => r.date && (r.status === "leave" || r.status === "absent"),
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  const leaveRanges: any[] = [];
  for (const row of leaveRows) {
    const last = leaveRanges[leaveRanges.length - 1];
    if (
      last &&
      last.status === row.status &&
      addDays(last.toDate, 1) === row.date
    ) {
      last.toDate = row.date;
      last.days += 1;
      if (row.notes && !last.reason.includes(row.notes)) {
        last.reason = last.reason
          ? `${last.reason}; ${row.notes}`
          : row.notes;
      }
    } else {
      leaveRanges.push({
        id: row.id,
        fromDate: row.date,
        toDate: row.date,
        days: 1,
        status: row.status,
        reason: row.notes,
      });
    }
  }
  const leave = [...leaveRanges].reverse();
  const leaveMonthSubtotals = monthSubtotals(
    leaveRows.map((r) => ({ date: r.date, value: 1 })),
  );

  // Salary payments: chronological, presented newest first.
  const paymentsAsc = (paymentsIn || [])
    .filter(own)
    .map((pay) => ({
      id: idOf(pay?.id || pay?._id),
      date: ymd(pay?.date),
      month: String(pay?.month || ymd(pay?.date).slice(0, 7)),
      amount: Math.round(Number(pay?.amount) || 0),
      note: String(pay?.note || ""),
    }))
    .filter((pay) => pay.date && pay.amount > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const payments = [...paymentsAsc].reverse();
  const paymentsThisMonth = paymentsAsc.filter((pay) => pay.month === month);

  const wage = calculateSalaryMonth({
    monthlySalary: storedMonthly,
    dailyWage,
    salaryHistory: Array.isArray(staff?.salaryHistory) ? staff.salaryHistory : [],
    joiningDate: ymd(staff?.joiningDate),
    leavingDate: ymd(staff?.leavingDate),
    status: String(staff?.status || "active"),
    advances: advancesAsc.map((a) => ({ date: a.date, amount: a.amount })),
    payments: paymentsAsc.map((pay) => ({
      date: pay.date,
      month: pay.month,
      amount: pay.amount,
    })),
    targetMonth: month,
  });

  return {
    staff: {
      staffId,
      name: String(staff?.name || ""),
      phone: String(staff?.phone || ""),
      joiningDate: ymd(staff?.joiningDate),
      leavingDate: ymd(staff?.leavingDate),
      status: String(staff?.status || "active"),
      monthlySalary: salary,
      dailyWage,
      userId: staff?.userId || null,
    },
    month,
    summary: {
      salary: wage.salary,
      monthlyRate: wage.monthlyRate,
      workedDays: wage.workedDays,
      daysInMonth: wage.daysInMonth,
      previousCarry: wage.previousCarry,
      advance: wage.advance,
      // Compat alias; same value as `advance`.
      advances: wage.advance,
      netPayable: wage.netPayable,
      totalOwed: wage.totalOwed,
      previousUnpaid: wage.previousUnpaid,
      paid: wage.paid,
      balanceDue: wage.balanceDue,
      carryNext: wage.carryNext,
    },
    advances,
    payments,
    paymentsThisMonth,
    advanceMonthSubtotals,
    leave,
    leaveMonthSubtotals,
    totals: {
      advancesAllTime: running,
      advanceCount: advancesAsc.length,
      paymentsAllTime: paymentsAsc.reduce((sum, pay) => sum + pay.amount, 0),
      paymentCount: paymentsAsc.length,
      leaveDaysAllTime: leaveRows.length,
    },
  };
}

function monthSubtotals(rows: { date: string; value: number }[]) {
  const byMonth = new Map<string, { month: string; total: number; count: number }>();
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    const entry = byMonth.get(month) || { month, total: 0, count: 0 };
    entry.total += row.value;
    entry.count += 1;
    byMonth.set(month, entry);
  }
  return [...byMonth.values()].sort((a, b) =>
    b.month.localeCompare(a.month),
  );
}
