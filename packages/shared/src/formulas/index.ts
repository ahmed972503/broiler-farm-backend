import {
  TARGET_WEIGHTS_BY_DAY,
  DEFAULT_FEED_BAG_WEIGHT_KG,
} from "../constants";
import { WeeklyFlockSummaryRow, FeedPartyLedger } from "../types";

/**
 * Utility to round numbers cleanly to specified decimal places
 */
export function roundTo(value: number, decimals: number = 2): number {
  if (isNaN(value) || !isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Calculates current remaining birds in a flock
 * Birds remaining = placed - cumulative mortality - birds sold
 * Culls are recorded for reporting only and are NOT deducted
 * (owner decision 2026-12-18: worker and admin use the same formula).
 */
export function calculateBirdsRemaining(
  placed: number,
  cumulativeMortality: number = 0,
  culls: number = 0,
  birdsSold: number = 0,
): number {
  const safePlaced = Math.max(0, Math.floor(placed || 0));
  const safeMortality = Math.max(0, Math.floor(cumulativeMortality || 0));
  // culls intentionally not deducted (see above); parameter kept for
  // call-site compatibility.
  void culls;
  const safeSold = Math.max(0, Math.floor(birdsSold || 0));

  const remaining = safePlaced - safeMortality - safeSold;
  return Math.max(0, remaining);
}

/**
 * Mortality % = (placed - birds remaining) / placed * 100
 * Or: (cumulativeMortality / placed) * 100
 */
export function calculateMortalityPercent(
  placed: number,
  cumulativeMortalityOrRemaining: number,
  isRemainingBirdCount: boolean = true,
): number {
  if (!placed || placed <= 0) return 0;

  let deadCount = 0;
  if (isRemainingBirdCount) {
    deadCount = Math.max(0, placed - cumulativeMortalityOrRemaining);
  } else {
    deadCount = Math.max(0, cumulativeMortalityOrRemaining);
  }

  const percent = (deadCount / placed) * 100;
  return roundTo(Math.min(100, Math.max(0, percent)), 2);
}

/**
 * Single day mortality percentage relative to flock count at start of day
 */
export function calculateDailyMortalityPercent(
  dayMortality: number,
  birdsStartOfDay: number,
): number {
  if (
    !birdsStartOfDay ||
    birdsStartOfDay <= 0 ||
    !dayMortality ||
    dayMortality <= 0
  ) {
    return 0;
  }
  const percent = (dayMortality / birdsStartOfDay) * 100;
  return roundTo(percent, 2);
}

/**
 * FCR (Feed Conversion Ratio) = total feed consumed (kg) / total live weight (kg)
 */
export function calculateFCR(
  totalFeedConsumedKg: number,
  totalLiveWeightKg: number,
): number {
  if (
    !totalFeedConsumedKg ||
    totalFeedConsumedKg <= 0 ||
    !totalLiveWeightKg ||
    totalLiveWeightKg <= 0
  ) {
    return 0;
  }
  const fcr = totalFeedConsumedKg / totalLiveWeightKg;
  return roundTo(fcr, 3);
}

/**
 * Cost per kg = total batch cost / total live weight sold (kg)
 */
export function calculateCostPerKg(
  totalBatchCost: number,
  totalLiveWeightSoldKg: number,
): number {
  if (
    !totalBatchCost ||
    totalBatchCost <= 0 ||
    !totalLiveWeightSoldKg ||
    totalLiveWeightSoldKg <= 0
  ) {
    return 0;
  }
  const costPerKg = totalBatchCost / totalLiveWeightSoldKg;
  return roundTo(costPerKg, 2);
}

/**
 * Net Profit = total sales revenue - total batch expenses
 */
export function calculateBatchProfit(
  totalSalesRevenue: number,
  totalBatchCost: number,
): number {
  const rev = Number(totalSalesRevenue) || 0;
  const cost = Number(totalBatchCost) || 0;
  return roundTo(rev - cost, 2);
}

/**
 * Average Daily Gain (ADG) in grams/day
 * ADG = (currentWeightGrams - initialWeightGrams) / ageInDays
 */
export function calculateAverageDailyGain(
  currentWeightGrams: number,
  initialWeightGrams: number = 42,
  ageInDays: number,
): number {
  if (!ageInDays || ageInDays <= 0 || currentWeightGrams <= 0) {
    return 0;
  }
  const gain = (currentWeightGrams - initialWeightGrams) / ageInDays;
  return roundTo(Math.max(0, gain), 2);
}

/**
 * Livability % = (birds remaining + birds sold) / placed * 100
 */
export function calculateLivabilityPercent(
  placed: number,
  birdsRemaining: number,
  birdsSold: number = 0,
): number {
  if (!placed || placed <= 0) return 0;
  const surviving = Math.max(0, (birdsRemaining || 0) + (birdsSold || 0));
  const percent = (surviving / placed) * 100;
  return roundTo(Math.min(100, Math.max(0, percent)), 2);
}

/**
 * European Production Efficiency Factor (EPEF / EEF):
 * EPEF = (Livability % * Average Weight in kg) / (Age in Days * FCR) * 100
 */
export function calculateEPEF(
  livabilityPercent: number,
  averageLiveWeightKg: number,
  ageInDays: number,
  fcr: number,
): number {
  if (
    !ageInDays ||
    ageInDays <= 0 ||
    !fcr ||
    fcr <= 0 ||
    averageLiveWeightKg <= 0 ||
    livabilityPercent <= 0
  ) {
    return 0;
  }
  const numerator = livabilityPercent * averageLiveWeightKg;
  const denominator = ageInDays * fcr;
  const epef = (numerator / denominator) * 100;
  return roundTo(Math.max(0, epef), 1);
}

/**
 * Convert feed bags to kilograms
 */
export function bagsToKg(
  bags: number,
  bagWeightKg: number = DEFAULT_FEED_BAG_WEIGHT_KG,
): number {
  const safeBags = Math.max(0, Number(bags) || 0);
  const safeWeight = Math.max(
    0.1,
    Number(bagWeightKg) || DEFAULT_FEED_BAG_WEIGHT_KG,
  );
  return roundTo(safeBags * safeWeight, 2);
}

/**
 * Convert kilograms to feed bags
 */
export function kgToBags(
  kg: number,
  bagWeightKg: number = DEFAULT_FEED_BAG_WEIGHT_KG,
): number {
  const safeKg = Math.max(0, Number(kg) || 0);
  const safeWeight = Math.max(
    0.1,
    Number(bagWeightKg) || DEFAULT_FEED_BAG_WEIGHT_KG,
  );
  return roundTo(safeKg / safeWeight, 2);
}

/**
 * Estimate live biomass (kg) of remaining flock
 */
export function calculateEstimatedLiveWeightKg(
  birdsCount: number,
  averageWeightGrams: number,
): number {
  if (
    !birdsCount ||
    birdsCount <= 0 ||
    !averageWeightGrams ||
    averageWeightGrams <= 0
  ) {
    return 0;
  }
  return roundTo((birdsCount * averageWeightGrams) / 1000, 2);
}

/**
 * Compares actual sample weight with Cobb/Ross target growth curve
 */
export function compareWithTargetWeight(
  ageInDays: number,
  actualWeightGrams: number,
): {
  targetGrams: number;
  deviationGrams: number;
  deviationPercent: number;
  performanceStatus: "above_target" | "on_target" | "below_target";
} {
  const clampedAge = Math.min(42, Math.max(0, Math.floor(ageInDays || 0)));
  const targetGrams = TARGET_WEIGHTS_BY_DAY[clampedAge] || 42;
  const deviationGrams = roundTo(actualWeightGrams - targetGrams, 1);
  const deviationPercent =
    targetGrams > 0 ? roundTo((deviationGrams / targetGrams) * 100, 1) : 0;

  let performanceStatus: "above_target" | "on_target" | "below_target" =
    "on_target";
  if (deviationPercent > 5.0) {
    performanceStatus = "above_target";
  } else if (deviationPercent < -5.0) {
    performanceStatus = "below_target";
  }

  return {
    targetGrams,
    deviationGrams,
    deviationPercent,
    performanceStatus,
  };
}

/**
 * Calculates buyer ledger balance
 */
export function calculateBuyerBalance(
  totalSaleAmount: number,
  totalPaymentsReceived: number,
): {
  totalSaleAmount: number;
  totalPaymentsReceived: number;
  balanceAmount: number;
} {
  const billed = Math.max(0, Number(totalSaleAmount) || 0);
  const paid = Math.max(0, Number(totalPaymentsReceived) || 0);
  const balance = roundTo(billed - paid, 2);
  return {
    totalSaleAmount: billed,
    totalPaymentsReceived: paid,
    balanceAmount: balance,
  };
}

/** Excel-style buyer khata row (Credit=sale, Debit=payment). */
export interface BuyerKhataSourceRow {
  id: string;
  date: string;
  kind: "sale" | "payment";
  batchId?: string;
  createdAt?: string | Date;
  description?: string;
  weight?: number;
  rate?: number;
  debit?: number;
  credit?: number;
}

/**
 * Running balance: sale (credit) decreases balance; payment (debit) increases.
 * Negative (paren) = party owes farm — matches sample Excel khata.
 */
export function buildBuyerKhataRows(
  rows: BuyerKhataSourceRow[],
  openingBalance: number = 0,
): Array<BuyerKhataSourceRow & { balance: number }> {
  const sorted = [...rows].sort((a, b) => {
    const d = String(a.date).localeCompare(String(b.date));
    if (d !== 0) return d;
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (ta && tb && ta !== tb) return ta - tb;
    return 0;
  });
  let balance = Number(openingBalance) || 0;
  return sorted.map((row) => {
    const debit = Number(row.debit) || 0;
    const credit = Number(row.credit) || 0;
    balance = roundTo(balance + debit - credit, 2);
    return { ...row, balance };
  });
}

/** Running + grand total for blank daily kharcha sheet. */
export function buildKharchaRunningTotals(
  entries: Array<{ amount: number; date?: string }>,
): { rows: Array<{ amount: number; runningTotal: number }>; grandTotal: number } {
  const sorted = [...entries].sort((a, b) =>
    String(a.date || "").localeCompare(String(b.date || "")),
  );
  let running = 0;
  const rows = sorted.map((e) => {
    running = roundTo(running + (Number(e.amount) || 0), 2);
    return { amount: Number(e.amount) || 0, runningTotal: running };
  });
  return { rows, grandTotal: running };
}

/**
 * Medicine stock = received − out, keyed by name|unit (both trimmed /
 * lowercased): the same medicine in litres and in bottles is two
 * stocks and must never merge into one balance.
 */
export function calculateMedicineSheetStock(
  receives: Array<{ medicineName: string; quantity: number; unit?: string }>,
  outs: Array<{ medicineName: string; quantity: number; unit?: string }>,
): Array<{
  medicineName: string;
  unit: string;
  received: number;
  out: number;
  balance: number;
}> {
  const map = new Map<
    string,
    { medicineName: string; unit: string; received: number; out: number }
  >();
  const keyOf = (n: string, u?: string) =>
    `${String(n || "").trim().toLowerCase()}|${String(u || "").trim().toLowerCase()}`;
  for (const r of receives || []) {
    const name = String(r.medicineName || "").trim();
    if (!name) continue;
    const k = keyOf(name, r.unit);
    const cur = map.get(k) || {
      medicineName: name,
      unit: String(r.unit || "").trim(),
      received: 0,
      out: 0,
    };
    cur.received += Number(r.quantity) || 0;
    map.set(k, cur);
  }
  for (const o of outs || []) {
    const name = String(o.medicineName || "").trim();
    if (!name) continue;
    const k = keyOf(name, o.unit);
    const cur = map.get(k) || {
      medicineName: name,
      unit: String(o.unit || "").trim(),
      received: 0,
      out: 0,
    };
    cur.out += Number(o.quantity) || 0;
    map.set(k, cur);
  }
  return Array.from(map.values()).map((v) => ({
    medicineName: v.medicineName,
    unit: v.unit,
    received: roundTo(v.received, 3),
    out: roundTo(v.out, 3),
    balance: roundTo(v.received - v.out, 3),
  }));
}

/** Canonical buyer identity key: trim, collapse inner spaces, lowercase. */
export function normalizeBuyerName(name: any): string {
  return String(name || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export interface BuyerBalanceRow {
  id?: string;
  buyerName: string;
  buyerPhone: string;
  totalBilled: number;
  totalPaid: number;
  /** billed − paid: what the buyer still owes the farm. */
  balanceDue: number;
  /** paid − billed (khata sign: negative = buyer owes farm). */
  balance: number;
  owedToFarm: number;
  lotsCount: number;
}

/**
 * THE buyer balances: union of the buyers list (zero-row buyers with
 * no sale/payment yet still appear), sales (billed) and payments
 * (paid), merged by normalized name so "Ali  Raza" / "ali raza" are
 * one buyer on every screen.
 */
export function summarizeBuyers(
  buyers: any[] = [],
  sales: any[] = [],
  payments: any[] = [],
): BuyerBalanceRow[] {
  const map = new Map<
    string,
    {
      id?: string;
      buyerName: string;
      buyerPhone: string;
      totalBilled: number;
      totalPaid: number;
      lotsCount: number;
    }
  >();
  const ensure = (nameRaw: any, phoneRaw?: any, idRaw?: any) => {
    const key = normalizeBuyerName(nameRaw);
    if (!key) return null;
    let cur = map.get(key);
    if (!cur) {
      cur = {
        buyerName: String(nameRaw || "").trim().replace(/\s+/g, " "),
        buyerPhone: String(phoneRaw || "").trim(),
        totalBilled: 0,
        totalPaid: 0,
        lotsCount: 0,
      };
      const id = String(idRaw?._id || idRaw?.id || idRaw || "").trim();
      if (id) cur.id = id;
      map.set(key, cur);
    } else {
      if (!cur.id) {
        const id = String(idRaw?._id || idRaw?.id || idRaw || "").trim();
        if (id) cur.id = id;
      }
      if (!cur.buyerPhone && phoneRaw) {
        cur.buyerPhone = String(phoneRaw).trim();
      }
    }
    return cur;
  };
  for (const b of buyers || []) {
    ensure(b?.buyerName ?? b?.name, b?.buyerPhone ?? b?.phone, b);
  }
  for (const s of sales || []) {
    const cur = ensure(s?.buyerName, s?.buyerPhone);
    if (!cur) continue;
    cur.totalBilled += Number(s?.totalAmount) || 0;
    cur.lotsCount += 1;
  }
  for (const p of payments || []) {
    const cur = ensure(p?.buyerName, p?.buyerPhone);
    if (!cur) continue;
    cur.totalPaid += Number(p?.amount) || 0;
  }
  return Array.from(map.values())
    .map((b) => {
      const totalBilled = roundTo(b.totalBilled, 2);
      const totalPaid = roundTo(b.totalPaid, 2);
      const balanceDue = roundTo(totalBilled - totalPaid, 2);
      return {
        ...(b.id ? { id: b.id } : {}),
        buyerName: b.buyerName,
        buyerPhone: b.buyerPhone,
        totalBilled,
        totalPaid,
        balanceDue,
        balance: roundTo(totalPaid - totalBilled, 2),
        owedToFarm: balanceDue,
        lotsCount: b.lotsCount,
      };
    })
    .sort((a, b) => a.buyerName.localeCompare(b.buyerName));
}

/**
 * THE flock P&L cost split. Chick cost is already an auto Expense
 * (category chicks) inside categorizedExpenses, so only the part not
 * present as a chick expense (chickMissing, legacy flocks) is added —
 * adding full chickCost again double-counts. A closed flock's stored
 * close total wins when present. otherExpenses is the remainder
 * after blank kharcha + chick cost, deliberately unclamped so a
 * negative remainder stays visible instead of hiding as 0.
 */
export function calculateFlockPnLCost(params: {
  blankKharcha?: number | null;
  categorizedExpenses?: number | null;
  chickExpense?: number | null;
  chickCost?: number | null;
  closeTotalCost?: number | null;
}): { chickMissing: number; otherExpenses: number; totalCost: number } {
  const blankKharcha = Number(params?.blankKharcha) || 0;
  const categorizedExpenses = Number(params?.categorizedExpenses) || 0;
  const chickExpense = Number(params?.chickExpense) || 0;
  const chickCost = Number(params?.chickCost) || 0;
  const chickMissing = Math.max(0, chickCost - chickExpense);
  const totalCost =
    params?.closeTotalCost != null
      ? Number(params.closeTotalCost) || 0
      : blankKharcha + categorizedExpenses + chickMissing;
  return {
    chickMissing: roundTo(chickMissing, 2),
    otherExpenses: roundTo(totalCost - blankKharcha - chickCost, 2),
    totalCost: roundTo(totalCost, 2),
  };
}

/**
 * ONE salary formula for every surface (staff wages API, labour
 * history, wages report, staff screen via backend fields).
 *
 *   available  = earnedSalary - previousCarry - advance
 *   netPayable = max(0, available)    // THIS month only
 *   totalOwed  = netPayable + previousUnpaid  // separate line, owner
 *                // choice 2026-12-29: baqi balance alag line mein
 *   balanceDue = max(0, totalOwed - paidThisMonth)
 *   carryNext  = max(0, -available) + max(0, paid - totalOwed)
 *                // excess advance / overpayment owed to farm
 *   unpaidNext = balanceDue           // still owed TO the labour,
 *                // added to next month's payable, never lost
 *
 * Salary history: each entry applies from its effectiveMonth onward;
 * earlier months never change when a later salary is added. With no
 * history, the current monthlySalary is treated as effective from
 * the joining month (owner decision 2026-12-27).
 *
 * Joining/leaving months are pro-rated by calendar days worked
 * (inclusive): round(monthlyRate * workedDays / daysInMonth).
 * No salary before joining or after leaving; final carryNext stays
 * receivable after leaving (waive is admin-only, no UI yet).
 *
 * Carry is NEVER stored. salaryLedger() recomputes it month by month
 * from the joining month through the target month, from advances
 * grouped by month, so editing an old advance recalculates later
 * months on read. Advances before the joining month are excluded.
 * No joiningDate (legacy): ledger starts at earliest advance month,
 * else target month, and that month earns full salary.
 */
export interface SalaryHistoryEntry {
  effectiveMonth: string; // YYYY-MM
  monthlySalary: number;
}

export interface SalaryMonthRow {
  month: string; // YYYY-MM
  /** Earned salary this month (pro-rated joining/leaving month). */
  salary: number;
  /** Full monthly rate effective this month. */
  monthlyRate: number;
  workedDays: number;
  daysInMonth: number;
  previousCarry: number;
  /** Unpaid balance from earlier months, owed TO the labour. */
  previousUnpaid: number;
  advance: number;
  /** This month only: salary - previousCarry - advance, floored. */
  netPayable: number;
  /** netPayable + previousUnpaid: kul dena before payments. */
  totalOwed: number;
  /** Salary payments recorded against this month. */
  paid: number;
  /** totalOwed - paid, floored at 0. */
  balanceDue: number;
  carryNext: number;
}

export interface SalaryLedgerInput {
  monthlySalary?: number | null;
  /** Fallback only when monthlySalary is missing/0: dailyWage * 30. */
  dailyWage?: number | null;
  salaryHistory?: SalaryHistoryEntry[] | null;
  joiningDate?: string | null; // YYYY-MM-DD
  leavingDate?: string | null; // YYYY-MM-DD
  status?: string | null;
  advances?:
    | Array<{ date?: string | null; month?: string | null; amount?: number | null }>
    | Record<string, number>
    | null;
  /** Salary payments, grouped by the salary month they pay for
   *  (month field wins over payment date). */
  payments?:
    | Array<{ date?: string | null; month?: string | null; amount?: number | null }>
    | Record<string, number>
    | null;
  targetMonth: string; // YYYY-MM
}

function salaryMonthKey(value: any): string {
  const raw = String(value || "");
  return /^\d{4}-\d{2}/.test(raw) ? raw.slice(0, 7) : "";
}

function salaryDayOfMonth(value: any): number {
  const raw = String(value || "");
  const day = /^\d{4}-\d{2}-(\d{2})/.test(raw) ? Number(raw.slice(8, 10)) : 0;
  return Number.isFinite(day) ? day : 0;
}

function daysInSalaryMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function addSalaryMonths(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + delta;
  const yy = Math.floor(total / 12);
  const mm = (total % 12) + 1;
  return `${String(yy).padStart(4, "0")}-${String(mm).padStart(2, "0")}`;
}

/** Normalized history: valid months, sorted, same month last wins. */
export function normalizeSalaryHistory(
  history: SalaryHistoryEntry[] | null | undefined,
  fallbackMonthly: number,
  joiningMonth: string,
): SalaryHistoryEntry[] {
  const byMonth = new Map<string, number>();
  for (const entry of history || []) {
    const month = salaryMonthKey(entry?.effectiveMonth);
    const amount = Math.round(Number(entry?.monthlySalary) || 0);
    if (month && amount > 0) byMonth.set(month, amount);
  }
  const rows = [...byMonth.entries()]
    .map(([effectiveMonth, monthlySalary]) => ({ effectiveMonth, monthlySalary }))
    .sort((a, b) => a.effectiveMonth.localeCompare(b.effectiveMonth));
  // Existing salary is effective from joining month when no history
  // (or history starts later, e.g. only a future raise was recorded).
  if (fallbackMonthly > 0 && joiningMonth &&
      (!rows.length || rows[0].effectiveMonth > joiningMonth)) {
    rows.unshift({ effectiveMonth: joiningMonth, monthlySalary: fallbackMonthly });
  }
  return rows;
}

export function salaryLedger(input: SalaryLedgerInput): SalaryMonthRow[] {
  const targetMonth = salaryMonthKey(input?.targetMonth);
  if (!targetMonth) return [];
  const storedMonthly = Math.round(Number(input?.monthlySalary) || 0);
  const fallbackMonthly =
    storedMonthly > 0
      ? storedMonthly
      : Math.max(0, Math.round(Number(input?.dailyWage) || 0)) * 30;

  const advanceByMonth = new Map<string, number>();
  const addAdvance = (month: string, amount: any) => {
    if (!month) return;
    advanceByMonth.set(
      month,
      (advanceByMonth.get(month) || 0) + Math.round(Number(amount) || 0),
    );
  };
  if (Array.isArray(input?.advances)) {
    for (const row of input.advances) {
      addAdvance(salaryMonthKey(row?.month || row?.date), row?.amount);
    }
  } else if (input?.advances && typeof input.advances === "object") {
    for (const [month, amount] of Object.entries(input.advances)) {
      addAdvance(salaryMonthKey(month), amount);
    }
  }

  const paidByMonth = new Map<string, number>();
  const addPaid = (month: string, amount: any) => {
    if (!month) return;
    paidByMonth.set(
      month,
      (paidByMonth.get(month) || 0) + Math.round(Number(amount) || 0),
    );
  };
  if (Array.isArray(input?.payments)) {
    for (const row of input.payments) {
      addPaid(salaryMonthKey(row?.month || row?.date), row?.amount);
    }
  } else if (input?.payments && typeof input.payments === "object") {
    for (const [month, amount] of Object.entries(input.payments)) {
      addPaid(salaryMonthKey(month), amount);
    }
  }

  const joiningMonth = salaryMonthKey(input?.joiningDate);
  const leavingMonth = salaryMonthKey(input?.leavingDate);
  if (joiningMonth && targetMonth < joiningMonth) return [];
  const earliestAdvanceMonth = [...advanceByMonth.keys()].sort()[0] || "";
  const startMonth =
    joiningMonth ||
    (earliestAdvanceMonth && earliestAdvanceMonth < targetMonth
      ? earliestAdvanceMonth
      : targetMonth);
  const history = normalizeSalaryHistory(
    input?.salaryHistory, fallbackMonthly, joiningMonth || startMonth,
  );
  const rateFor = (month: string): number => {
    let rate = 0;
    for (const entry of history) {
      if (entry.effectiveMonth <= month) rate = entry.monthlySalary;
      else break;
    }
    return rate || fallbackMonthly;
  };

  const earliestPaidMonth = [...paidByMonth.keys()].sort()[0] || "";
  const rows: SalaryMonthRow[] = [];
  let previousCarry = 0;
  let previousUnpaid = 0;
  for (let i = 0; i < 2400; i += 1) {
    const month = addSalaryMonths(startMonth, i);
    if (month > targetMonth) break;
    const dim = daysInSalaryMonth(month);
    const earns =
      (!joiningMonth || month >= joiningMonth) &&
      (!leavingMonth || month <= leavingMonth);
    let workedDays = 0;
    if (earns) {
      const fromDay = month === joiningMonth
        ? Math.min(dim, Math.max(1, salaryDayOfMonth(input?.joiningDate) || 1))
        : 1;
      const toDay = month === leavingMonth
        ? Math.min(dim, Math.max(fromDay, salaryDayOfMonth(input?.leavingDate) || dim))
        : dim;
      workedDays = Math.max(0, toDay - fromDay + 1);
    }
    const monthlyRate = earns ? rateFor(month) : 0;
    const salary = workedDays > 0
      ? Math.round((monthlyRate * workedDays) / dim)
      : 0;
    const advance = Math.max(0, advanceByMonth.get(month) || 0);
    const paid = Math.max(0, paidByMonth.get(month) || 0);
    const available = salary - previousCarry - advance;
    const netPayable = Math.max(0, available);
    const totalOwed = netPayable + previousUnpaid;
    const balanceDue = Math.max(0, totalOwed - paid);
    const row: SalaryMonthRow = {
      month, salary, monthlyRate, workedDays, daysInMonth: dim,
      previousCarry, previousUnpaid, advance,
      netPayable, totalOwed, paid, balanceDue,
      // Overpaying (paid > totalOwed) is owed back to the farm,
      // exactly like excess advance: it joins carryNext and is
      // deducted next month. Unpaid balanceDue is owed TO the
      // labour and is added to next month. The two never coexist.
      carryNext: Math.max(0, -available) + Math.max(0, paid - totalOwed),
    };
    rows.push(row);
    previousCarry = row.carryNext;
    // Unpaid tracking starts at the first recorded payment month:
    // salary paid in cash before payment records existed must not
    // suddenly reappear as a huge owed balance. From that month
    // on, a partial payment's balanceDue is owed next month.
    previousUnpaid =
      earliestPaidMonth && month >= earliestPaidMonth ? balanceDue : 0;
  }
  return rows;
}

/** Target-month row of salaryLedger() (zero row before joining). */
export function calculateSalaryMonth(
  input: SalaryLedgerInput,
): SalaryMonthRow {
  const rows = salaryLedger(input);
  const last = rows[rows.length - 1];
  if (last) return last;
  const month = salaryMonthKey(input?.targetMonth);
  return {
    month, salary: 0, monthlyRate: 0, workedDays: 0,
    daysInMonth: month ? daysInSalaryMonth(month) : 0,
    previousCarry: 0, previousUnpaid: 0, advance: 0,
    netPayable: 0, totalOwed: 0, paid: 0, balanceDue: 0, carryNext: 0,
  };
}

/**
 * Computes 24h feed, cumulative feed, closing stock, stock reconciliation,
 * and 24h mortality, cumulative mortality, and closing birds.
 */
export function calculateDailyRecordSummary(params: {
  openingFeedStockBags: number;
  feedUsedDayShiftBags: number;
  feedUsedNightShiftBags: number;
  feedReceivedBags?: number;
  feedTransferredOutBags?: number;
  previousCumulativeFeedBags?: number;
  reportedClosingFeedStockBags?: number;
  openingBirds: number;
  mortalityDayShift: number;
  mortalityNightShift: number;
  previousCumulativeMortality?: number;
  culls?: number;
  liftedBirds?: number;
}): {
  feedUsed24hBags: number;
  cumulativeFeedBags: number;
  expectedClosingFeedStockBags: number;
  closingFeedStockBags: number;
  feedStockDiscrepancyBags: number;
  hasFeedStockShortage: boolean;
  mortality24h: number;
  cumulativeMortality: number;
  closingBirds: number;
} {
  const feedDay = Math.max(0, Number(params.feedUsedDayShiftBags) || 0);
  const feedNight = Math.max(0, Number(params.feedUsedNightShiftBags) || 0);
  const feedUsed24hBags = roundTo(feedDay + feedNight, 2);

  const prevFeed = Math.max(0, Number(params.previousCumulativeFeedBags) || 0);
  const cumulativeFeedBags = roundTo(prevFeed + feedUsed24hBags, 2);

  const openingStock = Math.max(0, Number(params.openingFeedStockBags) || 0);
  const received = Math.max(0, Number(params.feedReceivedBags) || 0);
  const transferredOut = Math.max(
    0,
    Number(params.feedTransferredOutBags) || 0,
  );

  const rawExpectedClosingFeedStockBags =
    openingStock - feedUsed24hBags + received - transferredOut;

  const expectedClosingFeedStockBags = roundTo(
    Math.max(0, rawExpectedClosingFeedStockBags),
    2,
  );

  const closingFeedStockBags =
    params.reportedClosingFeedStockBags !== undefined &&
    params.reportedClosingFeedStockBags !== null
      ? roundTo(Math.max(0, Number(params.reportedClosingFeedStockBags)), 2)
      : expectedClosingFeedStockBags;

  const feedStockDiscrepancyBags = roundTo(
    closingFeedStockBags - expectedClosingFeedStockBags,
    2,
  );
  // Shortage: reported below expected, or feed used exceeds available stock
  const hasFeedStockShortage =
    feedStockDiscrepancyBags < -0.01 ||
    rawExpectedClosingFeedStockBags < -0.01;

  // Mortality
  const mortDay = Math.max(0, Math.floor(params.mortalityDayShift || 0));
  const mortNight = Math.max(0, Math.floor(params.mortalityNightShift || 0));
  const mortality24h = mortDay + mortNight;

  const prevMort = Math.max(
    0,
    Math.floor(params.previousCumulativeMortality || 0),
  );
  const cumulativeMortality = prevMort + mortality24h;

  const openingBirds = Math.max(0, Math.floor(params.openingBirds || 0));
  // Culls are recorded only; they do not reduce closing birds.
  void params.culls;
  const lifted = Math.max(0, Math.floor(params.liftedBirds || 0));

  const closingBirds = Math.max(0, openingBirds - mortality24h - lifted);

  return {
    feedUsed24hBags,
    cumulativeFeedBags,
    expectedClosingFeedStockBags,
    closingFeedStockBags,
    feedStockDiscrepancyBags,
    hasFeedStockShortage,
    mortality24h,
    cumulativeMortality,
    closingBirds,
  };
}

/**
 * Calculates bird count from total live weight (kg) and average weight (kg)
 * Bird count = total weight (kg) / average bird weight (kg)
 * e.g. 3475 kg / 2.25 kg = 1544.44 -> 1544 birds
 * Supports optional manual override with reason
 */
export function calculateLiftingBirds(
  totalWeightKg: number,
  averageWeightKg: number,
  manualOverride?: number | null,
  overrideReason?: string,
): {
  birds: number;
  calculatedBirds: number;
  isOverridden: boolean;
  overrideReason?: string;
} {
  const safeTotalWeight = Math.max(0, Number(totalWeightKg) || 0);
  const safeAvgWeight = Math.max(0, Number(averageWeightKg) || 0);

  const calculatedBirds =
    safeAvgWeight > 0 ? Math.round(safeTotalWeight / safeAvgWeight) : 0;

  const isOverridden =
    manualOverride !== undefined &&
    manualOverride !== null &&
    manualOverride !== calculatedBirds;

  const birds = isOverridden
    ? Math.max(0, Math.floor(Number(manualOverride) || 0))
    : calculatedBirds;

  return {
    birds,
    calculatedBirds,
    isOverridden,
    overrideReason: isOverridden ? overrideReason || "" : undefined,
  };
}

/**
 * Consistency check for flock lifting:
 * Placed - cumulative mortality - lifted must equal birds remaining (within tolerance)
 */
export function reconcileLiftingConsistency(
  placed: number,
  cumulativeMortality: number,
  totalLiftedBirds: number,
  reportedRemainingBirds: number,
  tolerance: number = 10,
): {
  isConsistent: boolean;
  expectedRemaining: number;
  discrepancy: number;
  warning?: string;
} {
  const safePlaced = Math.max(0, Math.floor(placed || 0));
  const safeMortality = Math.max(0, Math.floor(cumulativeMortality || 0));
  const safeLifted = Math.max(0, Math.floor(totalLiftedBirds || 0));
  const safeReported = Math.max(0, Math.floor(reportedRemainingBirds || 0));

  const expectedRemaining = Math.max(
    0,
    safePlaced - safeMortality - safeLifted,
  );
  const discrepancy = safeReported - expectedRemaining;
  const isConsistent = Math.abs(discrepancy) <= tolerance;

  let warning: string | undefined;
  if (!isConsistent) {
    warning = `Lifting discrepancy detected: Placed (${safePlaced}) - Mortality (${safeMortality}) - Lifted (${safeLifted}) = ${expectedRemaining} expected birds, but reported remaining is ${safeReported} (discrepancy of ${discrepancy > 0 ? "+" : ""}${discrepancy} birds, exceeds ${tolerance} tolerance).`;
  }

  return {
    isConsistent,
    expectedRemaining,
    discrepancy,
    warning,
  };
}

/**
 * True FCR = total feed consumed (kg) / total live weight (kg)
 * bagWeightKg defaults to 50 kg
 */
export function calculateTrueFCR(
  totalFeedBagsOrKg: number,
  totalLiveWeightKg: number,
  isBags: boolean = true,
  bagWeightKg: number = DEFAULT_FEED_BAG_WEIGHT_KG,
): number {
  const totalFeedKgInternal = isBags
    ? bagsToKg(totalFeedBagsOrKg, bagWeightKg)
    : Number(totalFeedBagsOrKg) || 0;

  if (
    !totalFeedKgInternal ||
    totalFeedKgInternal <= 0 ||
    !totalLiveWeightKg ||
    totalLiveWeightKg <= 0
  ) {
    return 0;
  }
  return roundTo(totalFeedKgInternal / totalLiveWeightKg, 2);
}

/**
 * Farm's Legacy Metric ("Farm method") = total live weight (kg) / total feed (bags)
 * e.g. 3948.8 kg / 63 bags = 62.68 kg/bag
 * Clearly distinguished from True FCR.
 */
export function calculateFarmMethodMetric(
  totalLiveWeightKg: number,
  totalFeedBags: number,
): number {
  const safeWeight = Number(totalLiveWeightKg) || 0;
  const safeBags = Number(totalFeedBags) || 0;

  if (safeWeight <= 0 || safeBags <= 0) {
    return 0;
  }
  return roundTo(safeWeight / safeBags, 2);
}

/**
 * Calculates a single row for the Farm's Weekly Flock Summary (weeks 1 to 6)
 * Weekly feed = total feed (current week) - total feed (previous week)
 * Weekly mortality = total mortality (current week) - total mortality (previous week)
 * Total weight = remaining chicks * average weight (grams) / 1000
 * TRUE FCR = total feed (kg) / total weight (kg)
 * Farm method = total weight (kg) / total feed (bags)
 */
export function calculateWeeklyFlockSummaryRow(params: {
  weekNumber: number;
  ageDays: number;
  totalChicksPlaced: number;
  currentCumulativeFeedBags: number;
  previousCumulativeFeedBags: number;
  currentCumulativeMortality: number;
  previousCumulativeMortality: number;
  averageWeightGrams: number;
  totalLiftedBirds?: number;
  bagWeightKg?: number;
  placementDate?: string | Date | null;
  weekEndCapDate?: string | Date | null;
}): WeeklyFlockSummaryRow {
  const bagWeight = params.bagWeightKg || DEFAULT_FEED_BAG_WEIGHT_KG;
  const totalChicks = Math.max(0, Math.floor(params.totalChicksPlaced || 0));
  const lifted = Math.max(0, Math.floor(params.totalLiftedBirds || 0));
  const totalMortality = Math.max(
    0,
    Math.floor(params.currentCumulativeMortality || 0),
  );
  const prevMortality = Math.max(
    0,
    Math.floor(params.previousCumulativeMortality || 0),
  );

  const remainingChicks = Math.max(0, totalChicks - totalMortality - lifted);
  const weeklyMortality = Math.max(0, totalMortality - prevMortality);

  const totalFeedBags = roundTo(
    Math.max(0, Number(params.currentCumulativeFeedBags) || 0),
    2,
  );
  const prevFeedBags = roundTo(
    Math.max(0, Number(params.previousCumulativeFeedBags) || 0),
    2,
  );
  // Important: weekly feed is ALWAYS the difference of cumulative totals
  const weeklyFeedBags = roundTo(Math.max(0, totalFeedBags - prevFeedBags), 2);

  const avgWeightGrams = Math.max(0, Number(params.averageWeightGrams) || 0);
  const totalWeightKg = roundTo((remainingChicks * avgWeightGrams) / 1000, 2);

  const trueFcr = calculateTrueFCR(
    totalFeedBags,
    totalWeightKg,
    true,
    bagWeight,
  );
  const farmMethodFcr = calculateFarmMethodMetric(totalWeightKg, totalFeedBags);

  const range = weekDateRange(
    params.placementDate,
    params.weekNumber,
    params.weekEndCapDate,
  );
  return {
    weekNumber: params.weekNumber,
    startDate: range?.startDate,
    endDate: range?.endDate,
    dateRangeLabel: range?.label,
    ageDays: params.ageDays,
    totalChicks,
    remainingChicks,
    weeklyFeedBags,
    totalFeedBags,
    weeklyMortality,
    totalMortality,
    averageWeightGrams: avgWeightGrams,
    totalWeightKg,
    trueFcr,
    farmMethodFcr,
  };
}

/**
 * Calculates running Feed Party Ledger in bags (who owes whom)
 */
export function calculateFeedPartyLedger(
  transfers: Array<{
    partyName: string;
    type: "transfer_in" | "transfer_out";
    bags: number;
  }>,
): FeedPartyLedger[] {
  const partyMap: Record<string, { totalIn: number; totalOut: number }> = {};

  for (const t of transfers) {
    const party = t.partyName?.trim() || "Unknown Party";
    if (!partyMap[party]) {
      partyMap[party] = { totalIn: 0, totalOut: 0 };
    }
    const bags = Math.max(0, Number(t.bags) || 0);
    if (t.type === "transfer_in") {
      partyMap[party].totalIn += bags;
    } else {
      partyMap[party].totalOut += bags;
    }
  }

  const result: FeedPartyLedger[] = [];

  for (const [partyName, data] of Object.entries(partyMap)) {
    const totalBagsIn = roundTo(data.totalIn, 2);
    const totalBagsOut = roundTo(data.totalOut, 2);
    // netBalanceBags = out - in.
    // If out > in (we lent more to them), they owe us.
    // If in > out (we borrowed more from them), we owe them.
    const netBalanceBags = roundTo(totalBagsOut - totalBagsIn, 2);

    let status: "they_owe_us" | "we_owe_them" | "settled" = "settled";
    let summaryText = `All feed accounts settled (0 bags)`;

    if (netBalanceBags > 0) {
      status = "they_owe_us";
      summaryText = `${partyName} owes us ${netBalanceBags} bags`;
    } else if (netBalanceBags < 0) {
      status = "we_owe_them";
      summaryText = `We owe ${partyName} ${Math.abs(netBalanceBags)} bags`;
    }

    result.push({
      partyName,
      totalBagsIn,
      totalBagsOut,
      netBalanceBags,
      status,
      summaryText,
    });
  }

  return result.sort((a, b) => a.partyName.localeCompare(b.partyName));
}

/* =====================================================================
 * STRICT GUARDRAILS — one formula, one place (owner decision 2026-12-25)
 * Every screen (admin, worker, dashboard, reports) MUST derive birds,
 * mortality, expenses, sales and feed stock through these functions.
 * Do not re-derive inline: that is how admin showed 4,940 while the
 * worker showed 4,960, and dashboard expenses showed Rs 0.
 * ===================================================================== */

export interface FlockRecordWindow {
  /** Strict flock identity: records carrying a different batchId never count. */
  batchId?: string | null;
  shedId?: string | null;
  placementDate?: string | Date | null;
  chicksPlaced?: number | null;
  ageInDays?: number | null;
  todayStr?: string;
  /** Birds lifted via Sales (one lifted source: max with daily lifted). */
  salesLiftedBirds?: number | null;
}

const idOf = (v: any): string =>
  String(v?.id || v?._id || v || "").trim();

/**
 * THE calendar-date key for a daily record, whatever format the row
 * was saved in ("2026-12-26", ISO datetime, "26-Dec-2026",
 * "26/12/2026"). One entry per flock day only holds if every screen
 * dedupes/compares by THIS key: slice(0,10) made "26-Dec-2026" a
 * different day from "2026-12-26", so Daily Register counted a 4th
 * row (mortality 80, close 4,920) that Today deduped away (60 /
 * 4,940) for the same flock.
 */
export function recordDateKey(value: any): string {
  const raw = String(value || "").trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const months: Record<string, string> = {
    jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
    jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
  };
  const fmt = raw.match(/^(\d{1,2})[- ]([A-Za-z]{3,})[- ](\d{4})/);
  if (fmt && months[fmt[2].slice(0, 3).toLowerCase()]) {
    return `${fmt[3]}-${months[fmt[2].slice(0, 3).toLowerCase()]}-${fmt[1].padStart(2, "0")}`;
  }
  const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
}

/**
 * Which daily records belong to a flock. Identity first: a record with
 * a batchId different from the flock's batchId is an old/other flock's
 * entry and NEVER counts, whatever its date. Legacy records without a
 * batchId fall back to placement-date / age / opening-birds checks
 * (an openingBirds above this flock's placed count is an old flock row).
 */
export function isFlockRecord(r: any, w: FlockRecordWindow): boolean {
  if (!r) return false;
  const recBatch = idOf(r.batchId);
  if (w.batchId && recBatch && recBatch !== String(w.batchId)) {
    // A different batchId is an old/other flock UNLESS it is a legacy
    // stale-id entry of THIS flock: dated on/after placement with an
    // opening count this flock could actually have. (Sync now repoints
    // entries to the active batch, so new entries are strict; the
    // 25-Dec entry carried a stale id yet belongs to this flock,
    // while the 20-Dec old-flock row opens above placed and is out.)
    const dateKey0 = recordDateKey(r.date);
    const placeKey0 = recordDateKey(w.placementDate);
    const placed0 = Number(w.chicksPlaced) || 0;
    const opening0 = Number(r.openingBirds);
    // Opening above placed excludes only on/before placement day
    // (old flock's placement-day row, e.g. 20-Dec opening 6000 on a
    // 5000 flock). After placement it is a stale opening chain
    // (5980/5960...) carried from the old flock; the row itself is
    // this flock's and live birds are recomputed from placed.
    const staleIdCurrentFlock =
      (!placeKey0 || !dateKey0 || dateKey0 >= placeKey0) &&
      !(placed0 > 0 && Number.isFinite(opening0) && opening0 > placed0 &&
        (!placeKey0 || !dateKey0 || dateKey0 <= placeKey0));
    if (!staleIdCurrentFlock) return false;
  }
  const recShed = idOf(r.shedId);
  if (w.shedId && recShed && recShed !== String(w.shedId)) return false;
  const dateKey = recordDateKey(r.date);
  const placeKey = recordDateKey(w.placementDate);
  if (placeKey && dateKey && dateKey < placeKey) return false;
  if (w.todayStr && dateKey && dateKey > recordDateKey(w.todayStr)) return false;
  // No ageInDays exclusion: stored age labels drift (placement
  // corrected a day later, stale batch age) and screens passed
  // different ages, so Daily Register dropped a row Today kept.
  // The placement..today date window above is the one scope.
  const placed = Number(w.chicksPlaced) || 0;
  const opening = Number(r.openingBirds);
  if (
    placed > 0 && Number.isFinite(opening) && opening > placed &&
    (!placeKey || !dateKey || dateKey <= placeKey)
  ) {
    return false;
  }
  return true;
}

export function filterFlockRecords<T>(records: T[], w: FlockRecordWindow): T[] {
  return (records || []).filter((r) => isFlockRecord(r, w));
}

/**
 * One day's mortality. mortalityCount and mortality24h are the SAME
 * day+night total (sync/controller set both) — never add them, and
 * never add day+night on top of a stored total.
 */
export function recordMortality(r: any): number {
  const total = Number(r?.mortalityCount) || Number(r?.mortality24h) || 0;
  if (total > 0) return total;
  return (
    (Number(r?.mortalityDayShift) || 0) +
    (Number(r?.mortalityNightShift) || 0)
  );
}

/** One day's feed bags: day+night shifts are canonical; stored
 * 24h/total bags are aliases of the same feed, never added on top. */
export function recordFeedBags(r: any): number {
  const shifts =
    (Number(r?.feedUsedDayShiftBags) || 0) +
    (Number(r?.feedUsedNightShiftBags) || 0);
  if (shifts > 0) return shifts;
  const bags = Number(r?.feedUsed24hBags) || Number(r?.feedUsedBags) || 0;
  if (bags > 0) return bags;
  // Legacy rows written before bags-only counting may carry only the
  // old stored kg figure; derive bags internally, never show kg.
  const legacyKg = Number(r?.feedUsedKg) || 0;
  return legacyKg > 0 ? legacyKg / DEFAULT_FEED_BAG_WEIGHT_KG : 0;
}

export interface FlockSummary {
  records: any[];
  totalMortality: number;
  totalCulls: number;
  totalLifted: number;
  totalFeedBags: number;
  liveBirds: number;
}

/**
 * THE flock summary. One row per calendar day (duplicates merged by
 * keeping the most complete row), old-flock rows excluded, live birds
 * = placed - mortality - lifted (culls NOT deducted).
 */
export function summarizeFlock(
  records: any[],
  w: FlockRecordWindow,
): FlockSummary {
  const byDate = new Map<string, any>();
  for (const r of filterFlockRecords(records || [], w)) {
    const k = recordDateKey(r.date) || idOf(r);
    const prev = byDate.get(k);
    if (!prev) {
      byDate.set(k, r);
      continue;
    }
    const score = (x: any) =>
      recordMortality(x) +
      recordFeedBags(x) +
      (Number(x.liftedBirds) || 0);
    const newer =
      String(r.updatedAt || "") >= String(prev.updatedAt || "");
    if (score(r) > score(prev) || (score(r) === score(prev) && newer)) {
      byDate.set(k, r);
    }
  }
  const rows = [...byDate.values()].sort((a, b) =>
    recordDateKey(a.date).localeCompare(recordDateKey(b.date)),
  );
  const totalMortality = rows.reduce((s, r) => s + recordMortality(r), 0);
  const totalCulls = rows.reduce((s, r) => s + (Number(r.culls) || 0), 0);
  const dailyLifted = rows.reduce(
    (s, r) => s + (Number(r.liftedBirds) || 0),
    0,
  );
  // Sale lifting never writes daily liftedBirds; max() unifies both
  // sources without double-counting when both record same lifting.
  const totalLifted = Math.max(dailyLifted, Number(w.salesLiftedBirds) || 0);
  const totalFeedBags = roundTo(
    rows.reduce((s, r) => s + recordFeedBags(r), 0),
    2,
  );
  return {
    records: rows,
    totalMortality,
    totalCulls,
    totalLifted,
    totalFeedBags,
    liveBirds: calculateBirdsRemaining(
      Number(w.chicksPlaced) || 0,
      totalMortality,
      totalCulls,
      totalLifted,
    ),
  };
}

/**
 * THE expenses total. Expenses live in two stores (admin Expense +
 * daily kharcha entries); every total MUST go through here so no
 * screen counts only one store again. Dedupes by store+id.
 */
export function sumExpenses(
  adminExpenses: any[] = [],
  kharchaEntries: any[] = [],
): number {
  const seen = new Set<string>();
  let total = 0;
  const add = (rows: any[], store: string) => {
    for (const e of rows || []) {
      const id = idOf(e);
      const key = id ? `${store}:${id}` : "";
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      const amt = Number(e?.amount);
      if (Number.isFinite(amt)) total += amt;
    }
  };
  add(adminExpenses, "expense");
  add(kharchaEntries, "kharcha");
  return roundTo(total, 2);
}

/** THE sales summary: revenue, cash received, receivables. */
export function summarizeSales(sales: any[] = []) {
  let revenue = 0;
  let cashReceived = 0;
  let receivables = 0;
  for (const s of sales || []) {
    const total = Number(s?.totalAmount) || 0;
    const paid = Number(s?.amountPaid) || 0;
    revenue += total;
    cashReceived += paid;
    receivables +=
      s?.balanceAmount != null
        ? Number(s.balanceAmount) || 0
        : Math.max(0, total - paid);
  }
  return {
    revenue: roundTo(revenue, 2),
    cashReceived: roundTo(cashReceived, 2),
    receivables: roundTo(receivables, 2),
  };
}

/** THE feed stock: one single stock, counted in bags only. */
export function summarizeFeedStock(stocks: any[] = []) {
  return {
    currentBags: roundTo(
      (stocks || []).reduce((s, st) => s + (Number(st?.currentBags) || 0), 0),
      2,
    ),
  };
}

/**
 * THE shed feed remaining. Admin-issued bags are shed stock the moment
 * they are issued: remaining = opening + inbound - used - transferred
 * out. Inbound is max(issued, daily stock-in), never their sum: the
 * worker's daily "stock in" usually records the same bags admin
 * issued, so adding both double-counts. Reading the latest daily
 * closing alone showed 0 while 20 issued bags sat in the shed.
 */
export function summarizeShedFeed(
  issues: any[] = [],
  records: any[] = [],
  w: FlockRecordWindow = {},
  openingBags = 0,
) {
  const placeKey = recordDateKey(w.placementDate);
  // One dispatch row counts ONCE, however many queries returned it.
  // Reports fetched issues by shedId AND by batchId and concatenated
  // both lists: every dispatch (tagged with both) arrived twice and
  // the register showed Op 40 / Cls 36 vs Dashboard 16 (2026-12-26).
  // Dedupe by row id here so no caller can double-count again; rows
  // without an id cannot be proven identical and are kept.
  const seenIssueIds = new Set<string>();
  const issueRows = (issues || []).filter((i: any) => {
    if (!i) return false;
    const issueId = String(i.id || i._id || "").trim();
    if (issueId) {
      if (seenIssueIds.has(issueId)) return false;
      seenIssueIds.add(issueId);
    }
    const ib = idOf(i.batchId);
    if (w.batchId && ib && ib !== String(w.batchId)) return false;
    const is = idOf(i.shedId);
    if (w.shedId && is && is !== String(w.shedId)) return false;
    const d = recordDateKey(i.date);
    if (w.todayStr && d && d > recordDateKey(w.todayStr)) return false;
    if (!ib && placeKey && d && d < placeKey) return false;
    return true;
  });
  const rows = summarizeFlock(records || [], w).records;
  // Canonical day feed: day+night shifts win (recordFeedBags). The
  // stored 24h/total alias must never override the shifts — a stale
  // feedUsedBags once hid the real shift usage from remaining stock.
  const usedOf = (r: any) => recordFeedBags(r);
  const issuedBags = issueRows.reduce((s, i) => s + (Number(i.bags) || 0), 0);
  const receivedBags = rows.reduce(
    (s, r) => s + (Number(r.feedReceivedBags) || 0),
    0,
  );
  const usedBags = rows.reduce((s, r) => s + usedOf(r), 0);
  const transferredOutBags = rows.reduce(
    (s, r) => s + (Number(r.feedTransferredOutBags) || 0),
    0,
  );
  const inboundBags = Math.max(issuedBags, receivedBags);
  const remainingBags = Math.max(
    0,
    (Number(openingBags) || 0) + inboundBags - usedBags - transferredOutBags,
  );
  // Ledger chain: stock-in lands on the date it was issued/recorded.
  const dates = [
    ...new Set([
      ...issueRows.map((i: any) => recordDateKey(i.date)),
      ...rows.map((r: any) => recordDateKey(r.date)),
    ]),
  ]
    .filter(Boolean)
    .sort();
  let cumIssued = 0;
  let cumReceived = 0;
  let prevInbound = 0;
  let close = Number(openingBags) || 0;
  const ledger = dates.map((date) => {
    cumIssued += issueRows
      .filter((i: any) => recordDateKey(i.date) === date)
      .reduce((s: number, i: any) => s + (Number(i.bags) || 0), 0);
    const rec = rows.find((r: any) => recordDateKey(r.date) === date);
    cumReceived += Number(rec?.feedReceivedBags) || 0;
    const inbound = Math.max(cumIssued, cumReceived);
    const stockInBags = inbound - prevInbound;
    prevInbound = inbound;
    const sfOpen = close;
    const used = rec ? usedOf(rec) : 0;
    const out = Number(rec?.feedTransferredOutBags) || 0;
    close = Math.max(0, sfOpen + stockInBags - used - out);
    return {
      date,
      sfOpen: roundTo(sfOpen, 2),
      stockInBags: roundTo(stockInBags, 2),
      usedBags: roundTo(used, 2),
      transferredOutBags: roundTo(out, 2),
      sfClose: roundTo(close, 2),
    };
  });
  return {
    // Ledger card totals: Available = IN - OUT, always. IN includes
    // opening so the identity holds; OUT is used + transferred out.
    // This is the same remainingBags Today/admin show.
    totalInBags: roundTo((Number(openingBags) || 0) + inboundBags, 2),
    totalOutBags: roundTo(usedBags + transferredOutBags, 2),
    availableBags: roundTo(remainingBags, 2),
    openingBags: roundTo(Number(openingBags) || 0, 2),
    issuedBags: roundTo(issuedBags, 2),
    receivedBags: roundTo(receivedBags, 2),
    inboundBags: roundTo(inboundBags, 2),
    usedBags: roundTo(usedBags, 2),
    transferredOutBags: roundTo(transferredOutBags, 2),
    remainingBags: roundTo(remainingBags, 2),
    ledger,
  };
}

export interface FeedReconciliationScope {
  shedId: string;
  shedName?: string;
  batchId: string;
  batchNumber?: string | null;
  placementDate?: string;
  chicksPlaced?: number;
}

/**
 * THE Feed Stock reconciliation card totals (2026-12-27). Issued /
 * consumed / remaining are CURRENT-FLOCK scope only: each shed's
 * current batch through summarizeShedFeed, so old-flock dispatch
 * (Shed 1's 50+100) never inflates issued and consumed is day+night
 * shifts. Remaining therefore equals the sum of shed remaining on
 * Dashboard / shed-feed sheet. Warehouse balance is the one
 * all-time figure: purchased - every dispatch ever (deduped by
 * issue id) - manual transfer-out to parties.
 */
export function summarizeFeedReconciliation(
  scopes: FeedReconciliationScope[] = [],
  issues: any[] = [],
  records: any[] = [],
  opts: {
    todayStr?: string;
    purchasedBags?: number;
    manualTransferOutBags?: number;
  } = {},
) {
  const byShed = (scopes || []).map((scope) => {
    const summary = summarizeShedFeed(issues || [], records || [], {
      batchId: scope.batchId,
      shedId: scope.shedId,
      placementDate: scope.placementDate,
      chicksPlaced: scope.chicksPlaced,
      todayStr: opts.todayStr,
    });
    return {
      shedId: scope.shedId,
      shedName: scope.shedName || "Shed",
      batchId: scope.batchId,
      batchNumber: scope.batchNumber || null,
      openingBags: summary.openingBags,
      issuedBags: summary.issuedBags,
      receivedBags: summary.inboundBags,
      workerReceivedBags: summary.receivedBags,
      consumedBags: summary.usedBags,
      usedBags: summary.usedBags,
      transferredOutBags: summary.transferredOutBags,
      remainingBags: summary.remainingBags,
    };
  });
  const sum = (key: string) =>
    roundTo(
      byShed.reduce((acc, r: any) => acc + (Number(r[key]) || 0), 0),
      2,
    );
  // All-time issued for the warehouse figure: one dispatch row
  // counts once, however many queries returned it.
  const seenIssueIds = new Set<string>();
  let allTimeIssuedBags = 0;
  for (const i of issues || []) {
    if (!i) continue;
    const issueId = String(i.id || i._id || "").trim();
    if (issueId) {
      if (seenIssueIds.has(issueId)) continue;
      seenIssueIds.add(issueId);
    }
    allTimeIssuedBags += Number(i.bags) || 0;
  }
  allTimeIssuedBags = roundTo(allTimeIssuedBags, 2);
  const purchasedBags = roundTo(Number(opts.purchasedBags) || 0, 2);
  const manualTransferOutBags = roundTo(
    Number(opts.manualTransferOutBags) || 0,
    2,
  );
  const remainingInShedsBags = sum("remainingBags");
  return {
    byShed,
    totalIssuedBags: sum("issuedBags"),
    totalConsumedBags: sum("consumedBags"),
    totalTransferredOutBags: sum("transferredOutBags"),
    remainingInShedsBags,
    purchasedBags,
    allTimeIssuedBags,
    manualTransferOutBags,
    warehouseBalanceBags: roundTo(
      purchasedBags - allTimeIssuedBags - manualTransferOutBags,
      2,
    ),
  };
}

export interface FeedStockDay {
  date: string;
  sfOpen: number;
  stockInBags: number;
  usedBags: number;
  transferredOutBags: number;
  sfClose: number;
}

/**
 * THE opening/closing feed stock for one flock day (owner rule
 * 2026-12-26): derived ONLY from authentic server records — admin
 * feed issues (dispatch) + daily records — through the same
 * summarizeShedFeed ledger Dashboard/Today use. A client-sent
 * opening/closing (e.g. a phone's local AsyncStorage number) is
 * NEVER an input here: the Daily Entry form once sent opening 0
 * from an empty local log while 20 issued bags sat in the shed, and
 * the stored 0 then disagreed with Dashboard remaining on every
 * register/report surface.
 *
 * `candidate` is the record being created/updated for `date`
 * (its used/received/transferred values count; its opening/closing
 * do not). It replaces any stored row for that date. Same-day
 * dispatch lands as that day's stockIn, so opening stays the
 * previous close — identical to the Dashboard ledger. Worker
 * Stock IN duplicating a dispatch does not double-count
 * (inbound = max(issued, received) inside summarizeShedFeed).
 */
export function feedStockForDate(
  issues: any[] = [],
  records: any[] = [],
  w: FlockRecordWindow = {},
  date?: string | Date | null,
  candidate?: any,
): FeedStockDay {
  const dateKey = recordDateKey(date);
  const merged = (records || []).filter(
    (r) => !candidate || recordDateKey(r?.date) !== dateKey,
  );
  if (candidate) {
    merged.push({
      ...candidate,
      date: dateKey || candidate.date,
      batchId: candidate.batchId ?? w.batchId,
      shedId: candidate.shedId ?? w.shedId,
    });
  }
  // Cap the window at the target date: future issues/records must
  // never change a past day's opening/closing.
  const ledger = summarizeShedFeed(issues, merged, {
    ...w,
    todayStr: dateKey || w.todayStr,
  }).ledger;
  const entry = ledger.find((l) => l.date === dateKey);
  if (entry) return entry;
  // No issue/record lands on this date (e.g. opening for a day with
  // no entry yet): opening is the last ledger close before it.
  const prev = [...ledger].reverse().find((l) => l.date < dateKey);
  const sfOpen = prev ? prev.sfClose : 0;
  const usedBags = candidate ? recordFeedBags(candidate) : 0;
  const transferredOutBags = Number(candidate?.feedTransferredOutBags) || 0;
  return {
    date: dateKey,
    sfOpen: roundTo(sfOpen, 2),
    stockInBags: 0,
    usedBags: roundTo(usedBags, 2),
    transferredOutBags: roundTo(transferredOutBags, 2),
    sfClose: roundTo(Math.max(0, sfOpen - usedBags - transferredOutBags), 2),
  };
}

/**
 * Overlay authentic opening/closing onto daily records for display:
 * stored openingFeedStockBags/closingFeedStockBags may be a stale
 * client-sent number (the 0 above), so every read surface replaces
 * them from the shared ledger chain instead of trusting the row.
 * Records must already be scoped to ONE flock (window w); shed and
 * flock isolation come from summarizeShedFeed's own filtering.
 */
export function overlayFeedStock<T extends Record<string, any>>(
  records: T[] = [],
  issues: any[] = [],
  w: FlockRecordWindow = {},
): Array<
  T & {
    openingFeedStockBags: number;
    closingFeedStockBags: number;
    sfOpen: number;
    sfClose: number;
    feedStockInBags: number;
  }
> {
  const ledger = summarizeShedFeed(issues, records as any[], w).ledger;
  const byDate = new Map(ledger.map((l) => [l.date, l]));
  return (records || []).map((r) => {
    const dateKey = recordDateKey(r?.date);
    const day =
      byDate.get(dateKey) ||
      feedStockForDate(issues, records as any[], w, dateKey, r);
    return {
      ...r,
      openingFeedStockBags: day.sfOpen,
      closingFeedStockBags: day.sfClose,
      sfOpen: day.sfOpen,
      sfClose: day.sfClose,
      feedStockInBags: day.stockInBags,
    };
  });
}

/**
 * THE flock day number: placement day = Day 1, derived from the
 * placement date on every screen (never stored age/label, never
 * creation date). Returns null when placement is unknown.
 */
export function flockDayNumber(
  placementDate?: string | Date | null,
  onDate?: string | Date | null,
): number | null {
  const place = recordDateKey(placementDate);
  const on = recordDateKey(onDate);
  const parse = (k: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
  };
  const a = parse(on), b = parse(place);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  // Before placement there is no flock day: never present a clamped
  // Day 1 (or a negative day) as authentic for an old-flock row.
  if (a < b) return null;
  return Math.round((a - b) / 86400000) + 1;
}

/**
 * Read-overlay for stored day labels, same pattern as
 * overlayFeedStock: ageInDays/dayNumber are ALWAYS derived from the
 * record's own flock placement date + record date, never trusted
 * from the stored/client-sent label (COBB-02 placement corrected
 * 20->21 Dec, its 25-Dec row kept showing stored D6 instead of
 * Day 5). Stored rows are not bulk-rewritten; the next write
 * persists the derived value. A record dated before its flock's
 * placement gets null labels + beforePlacement, never a fake Day 1.
 * placementFor resolves each record's OWN flock placement (closed
 * flocks derive from theirs, never relinked to the current flock).
 */
export function overlayDayNumbers<T extends Record<string, any>>(
  records: T[],
  placementFor: (record: T) => string | Date | null | undefined,
): T[] {
  return (records || []).map((r) => {
    const obj: any = r && typeof (r as any).toObject === "function" ? (r as any).toObject() : r;
    const placement = placementFor(obj);
    const day = flockDayNumber(placement, obj?.date);
    if (day != null) {
      return { ...obj, placementDate: placement, ageInDays: day, dayNumber: day };
    }
    if (placement && recordDateKey(obj?.date) && recordDateKey(obj.date) < recordDateKey(placement)) {
      return { ...obj, placementDate: placement, ageInDays: null, dayNumber: null, beforePlacement: true };
    }
    return obj;
  });
}

/**
 * THE opening/closing bird count for one flock day (owner rules:
 * remaining = placed - mortality - lifted/sold, culls NEVER
 * deducted). Derived ONLY from placed + prior daily records;
 * a client-sent openingBirds/closingBirds is never an input.
 * Worker edit re-saved opening=live-after-mortality, so stored
 * opening 9 / closing 7 for 10 placed, mortality 2 (double minus)
 * while reports recomputed 10/8. Candidate replaces stored row
 * for its date, so edit 0->1->2 stays opening 10, closing 8.
 */
export function birdCountsForDate(
  records: any[] = [],
  chicksPlaced?: number | null,
  date?: string | Date | null,
  candidate?: any,
): { openingBirds: number; closingBirds: number } {
  const placed = Math.max(0, Number(chicksPlaced) || 0);
  const dateKey = recordDateKey(date);
  const byDate = new Map<string, any>();
  for (const r of records || []) {
    const k = recordDateKey(r?.date);
    if (k) byDate.set(k, r);
  }
  if (candidate && dateKey) byDate.set(dateKey, candidate);
  let opening = placed;
  for (const [k, r] of [...byDate.entries()].sort()) {
    if (dateKey && k >= dateKey) break;
    opening -= recordMortality(r) + (Number(r?.liftedBirds) || 0);
  }
  opening = Math.max(0, opening);
  const today = dateKey ? byDate.get(dateKey) : candidate;
  const closing = Math.max(
    0,
    opening - (today ? recordMortality(today) : 0) -
      (Number(today?.liftedBirds) || 0),
  );
  return { openingBirds: opening, closingBirds: closing };
}

/** Read-overlay: stored opening/closing may be client-poisoned. */
export function overlayBirdCounts<T extends Record<string, any>>(
  records: T[] = [],
  chicksPlaced?: number | null,
): T[] {
  return (records || []).map((r) => {
    const obj: any = r && typeof (r as any).toObject === "function" ? (r as any).toObject() : r;
    const counts = birdCountsForDate(records as any[], chicksPlaced, obj?.date, obj);
    return { ...obj, ...counts, remainingBirds: counts.closingBirds };
  });
}

/**
 * THE weekly-summary date range: placement = Day 1, so Week w runs
 * placement+(w-1)*7 .. placement+w*7-1. The current (unfinished)
 * week is capped at capDate (today, or the close date for a closed
 * flock) and labelled "(so far)" so screen, CSV and print agree.
 */
export function weekDateRange(
  placementDate?: string | Date | null,
  weekNumber?: number | null,
  capDate?: string | Date | null,
): { startDate: string; endDate: string; label: string; capped: boolean } | null {
  const place = recordDateKey(placementDate);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(place);
  const w = Math.floor(Number(weekNumber) || 0);
  if (!m || w < 1) return null;
  const startMs = Date.UTC(+m[1], +m[2] - 1, +m[3]) + (w - 1) * 7 * 86400000;
  const fullEndMs = startMs + 6 * 86400000;
  const capKey = recordDateKey(capDate);
  const cm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(capKey);
  const capMs = cm ? Date.UTC(+cm[1], +cm[2] - 1, +cm[3]) : NaN;
  const capped = Number.isFinite(capMs) && capMs >= startMs && capMs < fullEndMs;
  const endMs = capped ? capMs : fullEndMs;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const fmt = (ms: number) => {
    const d = new Date(ms);
    const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  };
  return {
    startDate: iso(startMs),
    endDate: iso(endMs),
    label: `${fmt(startMs)} - ${fmt(endMs)}${capped ? " (so far)" : ""}`,
    capped,
  };
}

/**
 * Closed flocks never appear in flock pickers/lists for current work
 * (owner rule 2026-12-25). Every picker filters through this on the
 * app side as well as fetching status=active, so a stale cache that
 * still holds a closed flock cannot resurrect it in a selector.
 * Explicit history views (Flocks list, Flock P&L) do not use this.
 */
export function filterActiveFlocks<T extends { status?: any }>(
  list: T[] | null | undefined,
): T[] {
  return (Array.isArray(list) ? list : []).filter(
    (b) => String(b?.status || "").toLowerCase() === "active",
  );
}

/**
 * THE vaccination due date: inverse of flockDayNumber. Placement
 * day = Day 1, so a Day-N vaccine is due placement + (N - 1) days
 * (Day 1 vaccine on placement day itself, Day 5 on placement+4).
 * Never placement + ageInDays — that made every vaccine a day late.
 */
export function vaccinationDueDate(
  placementDate?: string | Date | null,
  ageInDays?: number | null,
): string | null {
  const place = placementDate ? String(placementDate).slice(0, 10) : "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(place);
  const age = Number(ageInDays);
  if (!m || !Number.isFinite(age) || age < 1) return null;
  const due = Date.UTC(+m[1], +m[2] - 1, +m[3]) + (Math.floor(age) - 1) * 86400000;
  return new Date(due).toISOString().slice(0, 10);
}

/** Farm calendar today (Asia/Karachi), YYYY-MM-DD. UTC today lags PKT. */
export function farmTodayStr(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

/**
 * THE feed-purchase payment math (supplier khata). One formula for
 * Feed Stock, supplier ledger, expenses and dashboard so Paid /
 * Balance / status can never disagree between pages.
 * Balance is ALWAYS total - paid (never a stale stored balanceAmount),
 * paid is clamped to [0, total], status derives from the amounts:
 * balance 0 -> paid/PAID, paid > 0 -> partial/PARTIAL, else pending.
 * The purchase expense is logged once at purchase time for the FULL
 * total, so recording a later payment must NOT create another
 * expense — that would double-count in expenses/dashboard.
 */
export function summarizeFeedPurchase(p: any) {
  const totalAmount = roundTo(Math.max(0, Number(p?.totalAmount) || 0), 2);
  const rawPaid = Number(p?.amountPaid ?? p?.paidAmount) || 0;
  const amountPaid = roundTo(Math.min(totalAmount, Math.max(0, rawPaid)), 2);
  const balanceAmount = roundTo(Math.max(0, totalAmount - amountPaid), 2);
  const paymentStatus: "paid" | "partial" | "pending" =
    balanceAmount <= 0 ? "paid" : amountPaid > 0 ? "partial" : "pending";
  return {
    totalAmount,
    amountPaid,
    paidAmount: amountPaid,
    balanceAmount,
    balance: balanceAmount,
    paymentStatus,
    status: paymentStatus.toUpperCase() as "PAID" | "PARTIAL" | "PENDING",
  };
}

/** Validate + apply one supplier payment; never exceeds the balance. */
export function applyFeedPurchasePayment(purchase: any, paymentAmount: any) {
  const before = summarizeFeedPurchase(purchase);
  const amount = roundTo(Number(paymentAmount) || 0, 2);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false as const, error: "Payment amount must be greater than 0", ...before };
  }
  if (before.balanceAmount <= 0) {
    return { ok: false as const, error: "This feed purchase is already fully paid (PAID)", ...before };
  }
  if (amount > before.balanceAmount) {
    return {
      ok: false as const,
      error: `Payment Rs. ${amount.toLocaleString()} balance Rs. ${before.balanceAmount.toLocaleString()} se zyada hai`,
      ...before,
    };
  }
  const after = summarizeFeedPurchase({
    totalAmount: before.totalAmount,
    amountPaid: before.amountPaid + amount,
  });
  return { ok: true as const, paymentAmount: amount, ...after };
}

/** Supplier khata read-model: per-supplier + grand Paid / Balance. */
export function summarizeFeedSupplierLedger(purchases: any[] = []) {
  const bySupplier = new Map<string, any>();
  let totalAmount = 0, amountPaid = 0, balanceAmount = 0;
  for (const p of purchases || []) {
    const s = summarizeFeedPurchase(p);
    const supplier = String(p?.supplier || "Feed Mill").trim() || "Feed Mill";
    const row = bySupplier.get(supplier) || {
      supplier, purchases: 0, totalAmount: 0, amountPaid: 0, paidAmount: 0, balanceAmount: 0,
    };
    row.purchases += 1;
    row.totalAmount = roundTo(row.totalAmount + s.totalAmount, 2);
    row.amountPaid = roundTo(row.amountPaid + s.amountPaid, 2);
    row.paidAmount = row.amountPaid;
    row.balanceAmount = roundTo(row.balanceAmount + s.balanceAmount, 2);
    bySupplier.set(supplier, row);
    totalAmount = roundTo(totalAmount + s.totalAmount, 2);
    amountPaid = roundTo(amountPaid + s.amountPaid, 2);
    balanceAmount = roundTo(balanceAmount + s.balanceAmount, 2);
  }
  return {
    suppliers: Array.from(bySupplier.values()).sort((a, b) =>
      a.supplier.localeCompare(b.supplier),
    ),
    totalAmount,
    amountPaid,
    paidAmount: amountPaid,
    balanceAmount,
    payableAmount: balanceAmount,
  };
}
