import {
  Batch,
  Shed,
  DailyRecord,
  Expense,
  Sale,
  FeedPurchase,
  FeedIssue,
  FeedTransfer,
  Staff,
  // Attendance, // leave/attendance out of salary calc; table untouched
  StaffAdvance,
  WeightRecord,
  FarmSettings,
  DailyKharchaEntry,
} from "../models";
import {
  calculateBirdsRemaining,
  calculateMortalityPercent,
  calculateFCR,
  calculateTrueFCR,
  calculateFarmMethodMetric,
  calculateWeeklyFlockSummaryRow,
  calculateFeedPartyLedger,
  calculateDailyRecordSummary,
  calculateCostPerKg,
  calculateBatchProfit,
  calculateLivabilityPercent,
  calculateEPEF,
  roundTo,
  sumExpenses,
  summarizeSales,
  calculateSalaryMonth,
  TARGET_WEIGHTS_BY_DAY,
  WeeklyFlockSummaryRow,
  recordDateKey,
} from "@broiler/shared";
import { isDeletedStaff } from "./labourSync";
import { getFarmDisplayName } from "../controllers/settingsController";
import { filterFlockRecords, recordMortality, summarizeFlock, flockDayNumber, overlayDayNumbers, farmTodayStr, overlayFeedStock } from "../utils/flockRecords";


/** Invalid/unknown report id: controllers map this to 404 JSON, never 500. */

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export class ReportNotFoundError extends Error {
  statusCode = 404;
  constructor(message = "Batch not found") {
    super(message);
    this.name = "ReportNotFoundError";
  }
}

const idOf = (v: any): string => String(v?.id || v?._id || v || "").trim();

/**
 * Strict batchId scope for money/weight rows (P&L ledger, sales,
 * kharcha): a row carrying another flock's batchId NEVER belongs to
 * this flock's report, and a row with no batchId is not silently
 * adopted either. (Daily records are different: legacy/stale-id rows
 * go through shared summarizeFlock/filterFlockRecords below.)
 */
export function strictBatchRows<T>(
  rows: T[],
  batchId: string | string[],
): T[] {
  const allowed = new Set(
    (Array.isArray(batchId) ? batchId : [batchId])
      .map((v) => String(v || "").trim())
      .filter(Boolean),
  );
  return (rows || []).filter((r: any) => allowed.has(idOf(r?.batchId)));
}

const uniqIds = (vals: any[]): string[] => [
  ...new Set(vals.map((v) => String(v ?? "").trim()).filter(Boolean)),
];

export interface FlockAliasScope {
  batchId: string;
  /** Same flock under another tag: batchNumber, duplicate batch row id. */
  batchAliases: string[];
  shedId: string;
  /** Same shed under another tag: name, "Shed 1", shed number. */
  shedAliases: string[];
  /** Ids/batchNumbers of OTHER known batches: never this flock. */
  knownOtherBatchIds?: string[];
  /** Closed other flocks: their tag on a current-shed row dated in
   * this flock's window is a stale tag, not that flock's entry. */
  knownOtherClosedBatchIds?: string[];
  placementDate?: any;
  chicksPlaced?: number;
  endDateStr?: string;
  closed?: boolean;
}

/**
 * Alias-normalize candidate daily rows BEFORE summarizeFlock, whose
 * identity checks are exact-string: live COBB-02 rows carried a
 * batchNumber/stale batch tag and/or a shed tag that did not equal
 * batch.shedId (stale), so the exact batchId/shedId report queries
 * missed rows the worker/dashboard (shed.currentBatchId + shed rows)
 * counted — reports showed mort 0 / remaining 5000 vs worker
 * 4940 / 60. Only KNOWN aliases of THIS flock/shed are rewritten:
 * a known other batch is dropped outright, a closed flock accepts
 * only its own aliases (or legacy no-id), and unknown stale ids are
 * left for summarizeFlock's date/opening-birds scope (before
 * placement or opening > placed still excluded there).
 */
export function normalizeFlockRecords(
  records: any[],
  scope: FlockAliasScope,
): any[] {
  const batchAliases = new Set(uniqIds([scope.batchId, ...scope.batchAliases]));
  const shedAliases = new Set(uniqIds([scope.shedId, ...scope.shedAliases]));
  const knownOther = new Set(uniqIds(scope.knownOtherBatchIds || []));
  const out: any[] = [];
  for (const r of records || []) {
    if (!r) continue;
    const rb = idOf(r.batchId);
    const rs = idOf(r.shedId);
    const batchAlias = !!rb && batchAliases.has(rb);
    const shedAlias = !!rs && shedAliases.has(rs);
    const dateKey = recordDateKey(r.date);
    const placeKey = recordDateKey(scope.placementDate);
    const endKey = recordDateKey(scope.endDateStr);
    const placed = Number(scope.chicksPlaced) || 0;
    const opening = Number(r.openingBirds);
    const openingAbovePlaced =
      placed > 0 && Number.isFinite(opening) && opening > placed;
    // Stale opening/closing chain: sync cascades openingBirds from
    // the prior row's closing, so current-flock rows saved after an
    // old-flock row can carry opening 5980/5960/5940 on a 5000 flock.
    // Worker Today counts them (pending payload opening is capped,
    // chain recomputed); summarizeFlock drops opening>placed, so
    // reports showed mort 0 / 5000. A row in THIS shed dated AFTER
    // placement is a current-flock entry whatever its stored chain
    // says: cap opening at placed (reports recompute the chain).
    // The old-flock row itself is dated on/before placement with
    // opening above placed and stays excluded.
    const staleChainCurrentRow =
      !scope.closed &&
      shedAlias &&
      !!dateKey &&
      !!placeKey &&
      dateKey > placeKey &&
      (!endKey || dateKey <= endKey);
    if (rb && knownOther.has(rb) && !batchAlias) {
      // Live COBB-02 rows carry a stale other-flock batch tag (sync
      // kept it): worker summarizeFlock counts them (shed match,
      // date in window) while reports dropped them outright ->
      // mort 0 / 5000 vs worker 60 / 4940. Adopt that exact shape
      // for a closed OR active other tag: active flock, this shed,
      // date in [placement, end], and not the old flock's own
      // placement-day above-placed row. A row in another shed, or
      // before placement, never adopts.
      const adoptStaleTag =
        !scope.closed &&
        shedAlias &&
        !!dateKey &&
        (!placeKey || dateKey >= placeKey) &&
        (!endKey || dateKey <= endKey) &&
        !(openingAbovePlaced && !!placeKey && dateKey <= placeKey);
      if (!adoptStaleTag) continue;
      out.push({
        ...r,
        batchId: scope.batchId,
        shedId: scope.shedId || r.shedId,
        openingBirds:
          openingAbovePlaced && staleChainCurrentRow ? placed : r.openingBirds,
      });
      continue;
    }
    if (scope.closed && rb && !batchAlias) continue;
    out.push({
      ...r,
      // Exact flock identity wins over a stale shed tag, and vice versa.
      batchId: batchAlias ? scope.batchId : r.batchId,
      shedId:
        (batchAlias || shedAlias) && scope.shedId ? scope.shedId : r.shedId,
      openingBirds:
        openingAbovePlaced && (batchAlias || staleChainCurrentRow) &&
        !!dateKey && !!placeKey && dateKey > placeKey
          ? placed
          : r.openingBirds,
    });
  }
  return out;
}

/** One day's feed in bags, whatever fields the row was saved with. */
export function recordFeedBags(r: any): number {
  const direct =
    Number(r?.feedUsed24hBags) ||
    Number(r?.feedUsedBags) ||
    (Number(r?.feedUsedDayShiftBags) || 0) +
      (Number(r?.feedUsedNightShiftBags) || 0);
  if (direct > 0) return direct;
  // Legacy kg-only rows: derive bags internally, never show kg.
  const legacyKg = Number(r?.feedUsedKg) || 0;
  return legacyKg > 0 ? legacyKg / 50 : 0;
}

interface FlockReportContext {
  batch: any;
  batchId: string;
  batchAliases: string[];
  shedId: string;
  shedName: string;
  shedNumber: number;
  summary: ReturnType<typeof summarizeFlock>;
  records: any[];
  sales: any[];
  totalBirdsSold: number;
  /** Placement = Day 1; closed flocks stop at closedAt, active at farm today. */
  elapsedDays: number;
  endDateStr: string;
}

export class ReportService {

  /**
   * THE report flock scope, shared by batch P&L / daily register /
   * weekly summary / shed comparison / HTML / CSV so they can never
   * disagree. Resolution mirrors dashboard/shed screens, which count
   * the live rows reports used to miss: the shed is resolved via
   * Shed.currentBatchId first (batch.shedId can be stale), candidate
   * rows are fetched by batch aliases (id + batchNumber + duplicate
   * batch row) and shed aliases, and if that scoped fetch scopes to
   * nothing, all daily records are fetched and scoped in memory.
   * normalizeFlockRecords rewrites only known aliases; a known
   * other batch never counts, and summarizeFlock still excludes
   * before-placement / opening-above-placed old-flock rows. A CLOSED
   * flock is stricter: only its own aliases (or legacy no-id) and
   * nothing after closedAt. Sales are strict by batch alias only —
   * a legacy/wrong-tagged sale is not adopted, and an alias-tagged
   * sale above placed-mortality floors live at 0 while
   * totalBirdsSold exposes the raw sold count (no invented cap).
   */
  private static async flockContext(
    batchId: string,
  ): Promise<FlockReportContext> {
    if (!batchId || !String(batchId).trim()) throw new ReportNotFoundError();
    let batch: any = await Batch.findById(batchId).populate("shedId");
    if (!batch) {
      // Caller may hold the batchNumber tag instead of the row id.
      const byNumber: any[] =
        (await Batch.find({ batchNumber: String(batchId) }).populate(
          "shedId",
        )) || [];
      batch = byNumber[0] || null;
    }
    if (!batch) throw new ReportNotFoundError();
    const bid = String(batch._id || batch.id || batchId);
    const closed = String(batch.status || "") === "closed";
    const endDateStr = closed
      ? recordDateKey(batch.closedAt || batch.closeSummary?.closedAt) ||
        farmTodayStr()
      : farmTodayStr();

    // Batch aliases + known-other batches (best effort: batches are
    // few). A duplicate batch row with the same batchNumber is the
    // same flock under a stale id; every other batch id/number is a
    // known other flock whose rows must never leak in.
    let batchAliases = uniqIds([bid, batch.id, batch._id, batch.batchNumber, batchId]);
    const knownOtherBatchIds: string[] = [];
    const knownOtherClosedBatchIds: string[] = [];
    // Independent reads in parallel (was ~6 sequential round trips:
    // all batches, shed-by-current, all sheds, scoped daily x2, then
    // the full daily set). The full daily set is required (scoped $in
    // queries miss rows whose batchId/shedId JSONB tag is an
    // object/alias, and a partial scoped hit must not hide the
    // remaining days), so the scoped daily queries were pure
    // duplicates of rows already in allRecs and are dropped.
    const [allBatches, allSheds, allRecs] = await Promise.all([
      Batch.find({}).catch(() => [] as any[]),
      Shed.find({}).catch(() => [] as any[]),
      DailyRecord.find({}).sort({ date: 1 }).catch(() => [] as any[]),
    ]);
    for (const b of (allBatches as any[]) || []) {
      const bIds = uniqIds([b?._id, b?.id]);
      if (bIds.includes(bid)) continue;
      if (
        batch.batchNumber &&
        String(b?.batchNumber || "") === String(batch.batchNumber)
      ) {
        batchAliases = uniqIds([...batchAliases, ...bIds]);
      } else {
        const otherIds = [...bIds, ...uniqIds([b?.batchNumber])];
        knownOtherBatchIds.push(...otherIds);
        if (String(b?.status || "") === "closed")
          knownOtherClosedBatchIds.push(...otherIds);
      }
    }

    // Shed resolution: Shed.currentBatchId (dashboard/worker source
    // of truth) beats a stale batch.shedId; populated batch.shedId,
    // then the all-sheds lookup, are fallbacks (closed flocks: the
    // shed's currentBatchId points at the NEXT flock, so no match
    // there).
    const batchShedObj =
      batch.shedId && typeof batch.shedId === "object" ? batch.shedId : null;
    const batchShedId = idOf(batch.shedId);
    let shed: any =
      ((allSheds as any[]) || []).find((sh) =>
        batchAliases.includes(idOf(sh?.currentBatchId)),
      ) || null;
    const shedViaCurrent = !!shed;
    if (!shed && batchShedObj) shed = batchShedObj;
    if (!shed && batchShedId) {
      shed =
        ((allSheds as any[]) || []).find(
          (sh) => idOf(sh) === batchShedId,
        ) || null;
    }
    const shedId = idOf(shed) || batchShedId;
    const shedNumber = Number(shed?.shedNumber) || 0;
    // Every shed pointing at this flock is an alias source: if
    // batch.shedId is stale (shed recreated) the resolved shed can
    // be the wrong row while the worker's assigned shed id is the
    // one daily rows actually carry.
    const shedAliasExtra: string[] = [];
    for (const sh of (allSheds as any[]) || []) {
      if (batchAliases.includes(idOf(sh?.currentBatchId))) {
        shedAliasExtra.push(
          idOf(sh),
          sh?.name,
          sh?.shedNumber ? `Shed ${sh.shedNumber}` : "",
          sh?.shedNumber ? String(sh.shedNumber) : "",
        );
      }
    }
    const shedAliases = uniqIds([
      ...shedAliasExtra,
      shedId,
      shed?.id,
      shed?._id,
      shed?.name,
      shedNumber ? `Shed ${shedNumber}` : "",
      shedNumber ? String(shedNumber) : "",
      // A stale batch.shedId is only an alias when nothing better
      // resolved; when currentBatchId named a different shed, rows
      // tagged with the stale shed stay other-shed rows.
      shedViaCurrent ? "" : batchShedId,
      shedViaCurrent ? "" : batchShedObj?.name,
    ]);

    const salesRaw = await Sale.find({
      batchId: { $in: batchAliases },
    }).sort({ date: 1 });
    const sales = strictBatchRows(salesRaw as any[], batchAliases).map(
      (sale: any) => ({ ...sale, batchId: bid }),
    );
    const totalBirdsSold = sales.reduce(
      (sum, sale) => sum + (Number(sale.birdsSold) || 0),
      0,
    );
    // A row carrying THIS flock's batch tag proves its shedId is
    // this flock's shed, even when shed resolution landed on a
    // stale shed row: widen aliases with those shed ids so the
    // stale-tagged sibling rows in the same shed can adopt.
    const provenShedIds = uniqIds(
      allRecs
        .filter((r: any) => batchAliases.includes(idOf(r?.batchId)))
        .map((r: any) => idOf(r?.shedId)),
    );
    const scope: FlockAliasScope = {
      batchId: bid,
      batchAliases,
      shedId,
      shedAliases: uniqIds([...shedAliases, ...provenShedIds]),
      knownOtherBatchIds,
      knownOtherClosedBatchIds,
      placementDate: batch.placementDate,
      chicksPlaced: Number(batch.chicksPlaced) || 0,
      endDateStr,
      closed,
    };
    const summarize = (recs: any[]) =>
      summarizeFlock(normalizeFlockRecords(recs, scope), {
        batchId: bid,
        shedId: shedId || undefined,
        placementDate: batch.placementDate,
        chicksPlaced: batch.chicksPlaced,
        todayStr: endDateStr,
        salesLiftedBirds: totalBirdsSold,
      });
    const summary = summarize([...((allRecs as any[]) || [])]);
    if (summary.records.length === 0 && allRecs.length > 0) {
      // Debug-safe: counts only, so a live zero report is traceable
      // in runtime logs instead of guessed at.
      console.warn(
        `[reports] flock ${batch.batchNumber || bid} scoped 0 of ${allRecs.length} daily records ` +
          `(batchAliases=${batchAliases.length} shedAliases=${scope.shedAliases.length} ` +
          `placement=${recordDateKey(batch.placementDate)} end=${endDateStr})`,
      );
    }
    const elapsedDays =
      flockDayNumber(batch.placementDate, endDateStr) ??
      Math.max(1, summary.records.length);
    return {
      batch,
      batchId: bid,
      batchAliases,
      shedId,
      shedName: shed?.name || batchShedObj?.name || "Shed",
      shedNumber: shedNumber || Number(batchShedObj?.shedNumber) || 1,
      summary,
      records: summary.records,
      sales,
      totalBirdsSold,
      elapsedDays,
      endDateStr,
    };
  }

  /**
   * Generates comprehensive Batch Performance Report
   */
  static async getBatchReport(batchId: string) {
    const ctx = await this.flockContext(batchId);
    const { batch, summary: flockSummary } = ctx;
    const bid = ctx.batchId;
    const [weightRaw, expensesRaw, kharchaRaw] = await Promise.all([
      WeightRecord.find({ batchId: { $in: ctx.batchAliases } }).sort({
        ageInDays: 1,
      }),
      Expense.find({ batchId: { $in: ctx.batchAliases } }).sort({ date: 1 }),
      DailyKharchaEntry.find({ batchId: { $in: ctx.batchAliases } }).sort({
        date: 1,
      }),
    ]);
    // Strict batch-alias scope: other flock rows never enter this P&L.
    const weightRecords = strictBatchRows(weightRaw as any[], ctx.batchAliases);
    const expenseRows = strictBatchRows(expensesRaw as any[], ctx.batchAliases);
    const kharchaRows = strictBatchRows(kharchaRaw as any[], ctx.batchAliases);
    const sales = ctx.sales;
    const totalBirdsSold = ctx.totalBirdsSold;
    // Day labels derived from placement on read (stored label stale
    // after a placement correction); CSV/PDF/screen all read this.
    const dailyRecords = overlayDayNumbers(
      flockSummary.records as any[],
      () => batch.placementDate,
    );
    const totalMortality = flockSummary.totalMortality;
    const totalCulls = flockSummary.totalCulls;
    const totalFeedBags = roundTo(
      dailyRecords.reduce((s, r) => s + recordFeedBags(r), 0),
      2,
    );
    // FCR internal math only; feed counted/shown in bags.
    const totalFeedKgInternal = roundTo(totalFeedBags * 50, 2);
    const totalLiveWeightSoldKg = sales.reduce(
      (sum, s) => sum + (Number(s.totalLiveWeightKg) || 0),
      0,
    );
    const totalSalesRevenue = summarizeSales(sales as any[]).revenue;

    // P&L expense ledger = admin expenses + daily kharcha (+ chick
    // cost only for the part not already an expense row, same rule
    // as sheets flock P&L). totalBatchCost IS the ledger sum, so the
    // ledger on screen always adds up to the total.
    const chickCost =
      Number(batch.initialCost) ||
      roundTo(
        Number(batch.chicksPlaced || 0) * Number(batch.chickRate || 0),
        2,
      );
    const chickExpenseTotal = expenseRows
      .filter((e: any) => String(e.category || "").toLowerCase() === "chicks")
      .reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0);
    const chickMissing = roundTo(Math.max(0, chickCost - chickExpenseTotal), 2);
    const expenseLedger: any[] = [
      ...expenseRows.map((e: any) => ({
        ...e,
        id: idOf(e),
        _id: idOf(e),
        batchId: bid,
        amount: Number(e.amount) || 0,
        source: "expense",
      })),
      ...kharchaRows.map((k: any) => ({
        ...k,
        id: idOf(k),
        _id: idOf(k),
        batchId: bid,
        category: k.category || "kharcha",
        description: k.description || k.notes || "Daily kharcha",
        amount: Number(k.amount) || 0,
        source: "kharcha",
      })),
      ...(chickMissing > 0
        ? [
            {
              id: `chick-cost-${bid}`,
              _id: `chick-cost-${bid}`,
              batchId: bid,
              date: recordDateKey(batch.placementDate),
              category: "chicks",
              description: "Chick purchase cost",
              amount: chickMissing,
              source: "batch",
            },
          ]
        : []),
    ].sort((a, b) =>
      String(a.date || "").localeCompare(String(b.date || "")),
    );
    const totalBatchCost = roundTo(
      expenseLedger.reduce((s, e) => s + (Number(e.amount) || 0), 0),
      2,
    );
    const kharchaTotal = roundTo(
      kharchaRows.reduce((s: number, k: any) => s + (Number(k.amount) || 0), 0),
      2,
    );

    const birdsRemaining = flockSummary.liveBirds;
    const mortalityRate = calculateMortalityPercent(
      batch.chicksPlaced,
      totalMortality,
      false,
    );
    const livability = calculateLivabilityPercent(
      batch.chicksPlaced,
      birdsRemaining,
      totalBirdsSold,
    );
    // One FCR definition everywhere: fcr === trueFcr (feed kg / live
    // kg); farmMethodFcr is the separate legacy kg-per-bag metric.
    const trueFcr = calculateTrueFCR(totalFeedKgInternal, totalLiveWeightSoldKg, false);
    const farmMethodFcr = calculateFarmMethodMetric(
      totalLiveWeightSoldKg,
      totalFeedBags,
    );
    const fcr = trueFcr;
    const costPerKg = calculateCostPerKg(totalBatchCost, totalLiveWeightSoldKg);
    const netProfit = calculateBatchProfit(totalSalesRevenue, totalBatchCost);

    return {
      batch: {
        id: batch._id || batch.id,
        batchNumber: batch.batchNumber,
        shedName: ctx.shedName,
        shedNumber: ctx.shedNumber,
        chicksPlaced: batch.chicksPlaced,
        placementDate: batch.placementDate,
        expectedCloseDate: batch.expectedCloseDate,
        supplier: batch.supplier,
        breed: batch.breed,
        chickRate: batch.chickRate,
        initialCost: chickCost,
        status: batch.status,
        closedAt: batch.closedAt,
        closeSummary: batch.closeSummary
          ? (() => {
              const { totalFeedConsumedKg: _legacyKg, ...rest } =
                batch.closeSummary as any;
              return {
                ...rest,
                totalFeedConsumedBags:
                  rest.totalFeedConsumedBags ??
                  (_legacyKg ? roundTo(_legacyKg / 50, 2) : undefined),
              };
            })()
          : null,
      },
      metrics: {
        birdsRemaining,
        totalMortality,
        mortalityRate,
        totalCulls,
        totalFeedBags,
        totalBirdsSold,
        totalLiveWeightSoldKg: roundTo(totalLiveWeightSoldKg, 2),
        averageLiveWeightSoldKg:
          totalBirdsSold > 0
            ? roundTo(totalLiveWeightSoldKg / totalBirdsSold, 3)
            : 0,
        fcr,
        trueFcr,
        farmMethodFcr,
        chickCost,
        kharchaTotal,
        expenseLedgerTotal: totalBatchCost,
        totalBatchCost,
        costPerKg,
        totalSalesRevenue: roundTo(totalSalesRevenue, 2),
        netProfit,
        livability,
      },
      dailyRecords,
      weightRecords,
      sales,
      // Ledger shown in P&L: expenses + kharcha (+ chick cost row).
      expenses: expenseLedger,
      expenseLedger,
      kharcha: kharchaRows,
    };
  }

  /**
   * Comparative Report across all sheds. Every row goes through the
   * SAME flockContext as batch/daily/weekly reports (alias-robust,
   * shed resolved via currentBatchId), so comparison live birds =
   * placed - mortality - lifted can never disagree with the flock's
   * own report. Flocks are the union of active batches and sheds'
   * currentBatchId (a stale batch status must not hide a live shed
   * flock); closed flocks are excluded. totalBirdsSold is exposed
   * raw: if alias-tagged sales exceed placed - mortality, live
   * floors at 0 and salesExceedPlaced flags it instead of silently
   * capping the sold count.
   */
  static async getShedComparisonReport() {
    const [activeBatches, sheds] = await Promise.all([
      Batch.find({ status: "active" }).populate("shedId"),
      (async () => {
        try {
          return (await Shed.find({})) || [];
        } catch {
          return [];
        }
      })(),
    ]);
    const currentByShed = new Map<string, string>();
    for (const sh of sheds as any[]) {
      const cb = idOf(sh?.currentBatchId);
      if (cb) currentByShed.set(idOf(sh), cb);
    }
    const candidateIds = uniqIds([
      ...((activeBatches as any[]) || []).map((b) => b?._id || b?.id),
      ...currentByShed.values(),
    ]);

    const byShed = new Map<string, any>();
    const seenBatch = new Set<string>();
    for (const candidateId of candidateIds) {
      let ctx: FlockReportContext;
      try {
        ctx = await this.flockContext(candidateId);
      } catch {
        continue; // stale currentBatchId with no batch row
      }
      if (seenBatch.has(ctx.batchId)) continue;
      seenBatch.add(ctx.batchId);
      if (String(ctx.batch.status || "") === "closed") continue;
      const weights = strictBatchRows(
        (await WeightRecord.find({
          batchId: { $in: ctx.batchAliases },
        }).sort({ ageInDays: -1 })) as any[],
        ctx.batchAliases,
      );
      const latestAvgWeightGrams =
        Number(weights[weights.length - 1]?.averageWeightGrams) || 0;
      const remaining = ctx.summary.liveBirds;
      const mortality = ctx.summary.totalMortality;
      const placed = Number(ctx.batch.chicksPlaced) || 0;
      const row = {
        shedId: ctx.shedId,
        shedNumber: ctx.shedNumber,
        shedName: ctx.shedName,
        batchId: ctx.batchId,
        batchNumber: ctx.batch.batchNumber,
        ageInDays: ctx.elapsedDays,
        chicksPlaced: ctx.batch.chicksPlaced,
        birdsRemaining: remaining,
        cumulativeMortality: mortality,
        mortalityPercent: calculateMortalityPercent(placed, mortality, false),
        // Sold shown must explain live: live deducts
        // max(sales, daily lifted), so expose that same lifted
        // total (a daily liftedBirds row with no Sale row showed
        // Live 0 / Sold 0, which cannot both be true).
        totalBirdsSold: Math.max(ctx.totalBirdsSold, ctx.summary.totalLifted),
        totalLifted: ctx.summary.totalLifted,
        salesExceedPlaced:
          Math.max(ctx.totalBirdsSold, ctx.summary.totalLifted) >
          Math.max(0, placed - mortality),
        feedConsumedBags: roundTo(ctx.summary.totalFeedBags, 2),
        latestAvgWeightGrams,
        estimatedFcr: calculateFCR(
          ctx.summary.totalFeedBags * 50,
          (remaining * latestAvgWeightGrams) / 1000,
        ),
      };
      // One row per shed: the shed's current batch wins over a
      // duplicate/stale active batch row for the same shed.
      const key = ctx.shedId || ctx.batchId;
      const prev = byShed.get(key);
      if (!prev || currentByShed.get(ctx.shedId) === ctx.batchId) {
        byShed.set(key, row);
      }
    }
    return [...byShed.values()].sort(
      (a, b) => (a.shedNumber ?? 999) - (b.shedNumber ?? 999),
    );
  }

  /**
   * Feed Reconciliation Report (Purchases, Issues, and Consumed)
   */
  static async getFeedReport(startDate?: string, endDate?: string) {
    const dateQuery: any = {};
    if (startDate && endDate) {
      dateQuery.date = { $gte: startDate, $lte: endDate };
    }

    const [purchases, issues, consumedRecords] = await Promise.all([
      FeedPurchase.find(dateQuery).sort({ date: -1 }),
      FeedIssue.find(dateQuery).populate("shedId").sort({ date: -1 }),
      DailyRecord.find(dateQuery),
    ]);

    const totalPurchasedBags = purchases.reduce(
      (sum, p) => sum + (Number(p.bags) || 0),
      0,
    );
    const totalPurchasedAmount = purchases.reduce(
      (sum, p) => sum + p.totalAmount,
      0,
    );
    const totalIssuedBags = issues.reduce(
      (sum, i) => sum + (Number(i.bags) || 0),
      0,
    );
    const totalConsumedBags = consumedRecords.reduce(
      (sum, r) => sum + recordFeedBags(r),
      0,
    );
    const stripFeedKg = (doc: any) => {
      const raw =
        typeof doc?.toObject === "function" ? doc.toObject() : { ...doc };
      delete raw.bagWeightKg;
      delete raw.totalKg;
      return raw;
    };

    return {
      totalPurchasedBags: roundTo(totalPurchasedBags, 2),
      totalPurchasedAmount: roundTo(totalPurchasedAmount, 2),
      totalIssuedBags: roundTo(totalIssuedBags, 2),
      totalConsumedBags: roundTo(totalConsumedBags, 2),
      reconciliationDifferenceBags: roundTo(
        totalIssuedBags - totalConsumedBags,
        2,
      ),
      purchases: purchases.map(stripFeedKg),
      issues: issues.map(stripFeedKg),
    };
  }

  /**
   * Expense Report categorized by Cost Center
   */
  static async getExpenseReport(
    batchId?: string,
    startDate?: string,
    endDate?: string,
  ) {
    const query: any = {};
    if (batchId) query.batchId = batchId;
    if (startDate && endDate) query.date = { $gte: startDate, $lte: endDate };

    const expensesRaw = await Expense.find(query).sort({ date: -1 });
    const expenses = batchId
      ? strictBatchRows(expensesRaw as any[], String(batchId))
      : expensesRaw;

    const byCategory: Record<string, number> = {};
    let totalExpense = 0;

    for (const exp of expenses) {
      byCategory[exp.category] = (byCategory[exp.category] || 0) + exp.amount;
      totalExpense += exp.amount;
    }

    return {
      totalExpense: roundTo(totalExpense, 2),
      byCategory,
      expenses,
    };
  }

  /**
   * Sales & Buyer Ledger Report
   */
  static async getSalesLedgerReport() {
    const sales = await Sale.find().sort({ date: -1 });

    const buyerMap: Record<
      string,
      {
        totalBilled: number;
        totalPaid: number;
        balance: number;
        salesCount: number;
      }
    > = {};

    let grandTotalBilled = 0;
    let grandTotalPaid = 0;

    for (const sale of sales) {
      if (!buyerMap[sale.buyerName]) {
        buyerMap[sale.buyerName] = {
          totalBilled: 0,
          totalPaid: 0,
          balance: 0,
          salesCount: 0,
        };
      }
      buyerMap[sale.buyerName].totalBilled += sale.totalAmount;
      buyerMap[sale.buyerName].totalPaid += sale.amountPaid;
      buyerMap[sale.buyerName].balance += sale.balanceAmount;
      buyerMap[sale.buyerName].salesCount += 1;

      grandTotalBilled += sale.totalAmount;
      grandTotalPaid += sale.amountPaid;
    }

    return {
      grandTotalBilled: roundTo(grandTotalBilled, 2),
      grandTotalPaid: roundTo(grandTotalPaid, 2),
      grandTotalOutstanding: roundTo(grandTotalBilled - grandTotalPaid, 2),
      buyers: Object.entries(buyerMap).map(([buyerName, stats]) => ({
        buyerName,
        totalBilled: roundTo(stats.totalBilled, 2),
        totalPaid: roundTo(stats.totalPaid, 2),
        balance: roundTo(stats.balance, 2),
        salesCount: stats.salesCount,
      })),
      sales,
    };
  }

  /**
   * Staff Wages Report — same shared salaryLedger formula and same
   * fields as GET /staff/wages (salary / previousCarry / advance /
   * netPayable / carryNext). Attendance/leave does not affect
   * salary. Left labour is included (not only active) so a final
   * carryNext receivable stays visible; deleted tombstones excluded.
   */
  static async getStaffWagesReport(monthStr: string) {
    // monthStr format: "YYYY-MM"
    const staffList = ((await Staff.find({}).sort({ name: 1 })) as any[]).filter(
      (staff) => !isDeletedStaff(staff),
    );
    const reports = [];

    for (const staff of staffList) {
      // Attendance read commented out of the salary calculation;
      // attendance table/data and /staff/attendance stay untouched.
      // const attendance = await Attendance.find({
      //   staffId: staff._id,
      //   date: { $regex: `^${monthStr}` },
      // });
      // present/half/absent/leave counts no longer computed here.

      // ALL advances: carry is derived from joining month, never stored.
      const advances = await StaffAdvance.find({ staffId: staff._id });
      const wage = calculateSalaryMonth({
        monthlySalary: Number((staff as any).monthlySalary) || 0,
        dailyWage: Number(staff.dailyWage) || 0,
        salaryHistory: Array.isArray((staff as any).salaryHistory)
          ? (staff as any).salaryHistory
          : [],
        joiningDate: staff.joiningDate || "",
        leavingDate: (staff as any).leavingDate || "",
        status: staff.status || "active",
        advances: (advances as any[]).map((a) => ({
          date: a.date,
          amount: a.amount,
        })),
        targetMonth: monthStr,
      });

      reports.push({
        staffId: staff._id,
        name: staff.name,
        role: staff.role,
        status: staff.status || "active",
        joiningDate: staff.joiningDate || "",
        leavingDate: (staff as any).leavingDate || "",
        dailyWage: staff.dailyWage,
        monthlySalary:
          Math.round(Number((staff as any).monthlySalary) || 0) ||
          Math.round(Number(staff.dailyWage) || 0) * 30,
        salary: wage.salary,
        monthlyRate: wage.monthlyRate,
        workedDays: wage.workedDays,
        daysInMonth: wage.daysInMonth,
        isLeft: staff.status === "inactive" || Boolean((staff as any).leavingDate),
        previousCarry: wage.previousCarry,
        advance: wage.advance,
        netPayable: wage.netPayable,
        carryNext: wage.carryNext,
        // Compat aliases; same values.
        grossWage: wage.salary,
        advancesDeducted: wage.advance,
      });
    }

    // Left labour stays listed; its total is a separate line so the
    // active wage bill and final receivable are never mixed.
    const sumRows = (rows: any[]) =>
      rows.reduce(
        (acc, r) => ({
          salary: acc.salary + r.salary,
          previousCarry: acc.previousCarry + r.previousCarry,
          advance: acc.advance + r.advance,
          netPayable: acc.netPayable + r.netPayable,
          carryNext: acc.carryNext + r.carryNext,
        }),
        { salary: 0, previousCarry: 0, advance: 0, netPayable: 0, carryNext: 0 },
      );
    // Return an object: a totals property on an array is lost in JSON.
    return {
      month: monthStr,
      rows: reports,
      totals: {
        active: sumRows(reports.filter((r: any) => !r.isLeft)),
        left: sumRows(reports.filter((r: any) => r.isLeft)),
        all: sumRows(reports),
      },
    } as any;
  }

  /**
   * Generates Weekly Flock Summary (weeks 1 to 6) in the farm's exact paper register layout
   */
  static async getWeeklySummaryReport(batchId: string): Promise<{
    batch: any;
    weeks: WeeklyFlockSummaryRow[];
  }> {
    const ctx = await this.flockContext(batchId);
    const { batch } = ctx;
    const [settings, weightRaw] = await Promise.all([
      FarmSettings.findOne(),
      WeightRecord.find({ batchId: { $in: ctx.batchAliases } }).sort({
        ageInDays: 1,
      }),
    ]);
    const bagWeightKg = 50.0; // internal FCR conversion only
    const dailyRecords = ctx.records;
    const weightRecords = strictBatchRows(
      weightRaw as any[],
      ctx.batchAliases,
    );
    const sales = ctx.sales;
    const dayOf = (r: any): number =>
      // Derived only: before-placement rows are day 0 (excluded from
      // every week), stored label never resurrects them.
      flockDayNumber(batch.placementDate, r.date) ?? 0;

    // Elapsed weeks only: a Day-5 flock has Week 1, never Weeks 2-6
    // fabricated from the same first records. Closed flocks stop at
    // their closing week.
    const elapsedWeeks = Math.min(6, Math.max(0, Math.ceil(ctx.elapsedDays / 7)));
    const weeks: WeeklyFlockSummaryRow[] = [];
    let prevCumFeed = 0;
    let prevCumMort = 0;

    for (let w = 1; w <= elapsedWeeks; w++) {
      const endAge = w * 7;
      const recordsUpToWeek = dailyRecords.filter((r) => dayOf(r) <= endAge);
      const currentCumFeed = recordsUpToWeek.reduce(
        (sum, r) => sum + recordFeedBags(r),
        0,
      );
      const currentCumMort = recordsUpToWeek.reduce(
        (sum, r) => sum + recordMortality(r),
        0,
      );
      const sampleWeight = weightRecords
        .filter((wr: any) => {
          const d =
            flockDayNumber(batch.placementDate, wr.date) ??
            Number(wr.ageInDays) ??
            0;
          return d <= endAge && d >= endAge - 6;
        })
        .pop();
      const ageDays = Math.min(endAge, ctx.elapsedDays);
      const avgWeightGrams =
        sampleWeight?.averageWeightGrams ||
        TARGET_WEIGHTS_BY_DAY[ageDays] ||
        TARGET_WEIGHTS_BY_DAY[endAge] ||
        200;
      // Birds lifted up to this week's end (not only in week 6).
      const liftedUpToWeek = sales
        .filter((s: any) => {
          const d = flockDayNumber(batch.placementDate, s.date);
          return d == null ? w === elapsedWeeks : d <= endAge;
        })
        .reduce((sum: number, s: any) => sum + (Number(s.birdsSold) || 0), 0);

      const row = calculateWeeklyFlockSummaryRow({
        weekNumber: w,
        ageDays,
        totalChicksPlaced: batch.chicksPlaced,
        currentCumulativeFeedBags: currentCumFeed,
        previousCumulativeFeedBags: prevCumFeed,
        currentCumulativeMortality: currentCumMort,
        previousCumulativeMortality: prevCumMort,
        averageWeightGrams: avgWeightGrams,
        totalLiftedBirds: liftedUpToWeek,
        bagWeightKg,
        placementDate: batch.placementDate,
        // Current week capped at today (closed flock: close date).
        weekEndCapDate: ctx.endDateStr,
      });
      weeks.push(row);
      prevCumFeed = currentCumFeed;
      prevCumMort = currentCumMort;
    }

    return {
      batch: {
        id: batch._id || batch.id,
        batchNumber: batch.batchNumber,
        shedName: ctx.shedName,
        shedNumber: ctx.shedNumber,
        chicksPlaced: batch.chicksPlaced,
        placementDate: batch.placementDate,
        expectedCloseDate: batch.expectedCloseDate,
        status: batch.status,
        closedAt: batch.closedAt,
      },
      weeks,
    };
  }

  /**
   * JSON Daily Register for admin Reports UI (paper-register column order).
   */
  static async getDailyRegisterReport(batchId: string) {
    const ctx = await this.flockContext(batchId);
    const { batch } = ctx;
    // Authentic opening/closing from the shared ledger (dispatch +
    // daily records), never stored client-sent opening (owner rule
    // 2026-12-26: Shed 3 stored 0 vs 20 issued). CSV/PDF export use
    // this same report, so all three agree.
    const [issuesByShed, issuesByBatch] = await Promise.all([
      ctx.shedId
        ? FeedIssue.find({ shedId: ctx.shedId })
        : Promise.resolve([] as any[]),
      ctx.batchAliases?.length
        ? FeedIssue.find({ batchId: { $in: ctx.batchAliases } })
        : Promise.resolve([] as any[]),
    ]);
    // The two queries overlap: a dispatch tagged with both shedId
    // and batchId returns in BOTH lists, so concatenating them
    // counted every bag twice (register Op 40 / Cls 36 vs Edit
    // SF Open 20 / Dashboard 16, 2026-12-26). Merge by row id —
    // one dispatch counts once — and normalize this flock's batch
    // aliases to the canonical id so an alias-tagged dispatch is
    // counted (once) instead of filtered out by the ledger window.
    // Other-flock shed issues keep their batchId and stay excluded.
    const batchAliasSet = new Set(
      uniqIds([ctx.batchId, ...(ctx.batchAliases || [])]),
    );
    const seenIssueIds = new Set<string>();
    const mergedIssues: any[] = [];
    for (const issue of [
      ...(issuesByShed as any[]),
      ...(issuesByBatch as any[]),
    ]) {
      const issueId = String(issue?.id || issue?._id || "").trim();
      if (issueId) {
        if (seenIssueIds.has(issueId)) continue;
        seenIssueIds.add(issueId);
      }
      const issueBatchId = idOf(issue?.batchId);
      mergedIssues.push(
        issueBatchId && batchAliasSet.has(issueBatchId)
          ? {
              ...issue,
              batchId: ctx.batchId,
              shedId: ctx.shedId || issue.shedId,
            }
          : issue,
      );
    }
    const authenticRecords = overlayFeedStock(
      ctx.records,
      mergedIssues,
      {
        batchId: ctx.batchId,
        shedId: ctx.shedId || undefined,
        placementDate: batch.placementDate,
        chicksPlaced: batch.chicksPlaced,
        todayStr: ctx.endDateStr,
      },
    );
    // Cumulative columns are RECOMPUTED from the flock rows, never
    // read from stored cumulativeMortality/cumulativeFeedBags (those
    // were never maintained, so Cum. Mort showed 0). Opening/closing
    // birds chain from placed - mortality - lifted (culls not
    // deducted), agreeing with summarizeFlock totals.
    let cumMort = 0;
    let cumFeed = 0;
    let cumLifted = 0;
    const placed = Number(batch.chicksPlaced) || 0;
    const rows = authenticRecords.map((r: any) => {
      const mort = recordMortality(r);
      const feedBags = recordFeedBags(r);
      const lifted = Number(r.liftedBirds) || 0;
      const openingBirds = Math.max(0, placed - cumMort - cumLifted);
      cumMort += mort;
      cumFeed = roundTo(cumFeed + feedBags, 2);
      cumLifted += lifted;
      const closingBirds = Math.max(0, placed - cumMort - cumLifted);
      const openingFeedStockBags = Number(r.openingFeedStockBags) || 0;
      const closingFeedStockBags = Number(r.closingFeedStockBags) || 0;
      return {
        date: recordDateKey(r.date) || r.date,
        dayNumber: flockDayNumber(batch.placementDate, r.date) ?? 0,
        openingFeedStockBags,
        feedUsedDayBags: r.feedUsedDayShiftBags ?? 0,
        feedUsedNightBags: r.feedUsedNightShiftBags ?? 0,
        totalFeed24hBags: roundTo(feedBags, 2),
        cumulativeFeedBags: cumFeed,
        closingFeedStockBags,
        openingBirds,
        mortalityDay: r.mortalityDayShift ?? 0,
        mortalityNight: r.mortalityNightShift ?? 0,
        totalMortality24h: mort,
        cumulativeMortality: cumMort,
        closingBirds,
        liftedBirds: lifted,
        culls: Number(r.culls) || 0,
        feedRemarks: r.feedRemarks || "",
      };
    });

    const chickCost =
      Number(batch.initialCost) ||
      roundTo(
        Number(batch.chicksPlaced || 0) * Number(batch.chickRate || 0),
        2,
      );

    return {
      batchId: ctx.batchId,
      batchNumber: batch.batchNumber,
      chicksPlaced: batch.chicksPlaced,
      chickRate: batch.chickRate,
      chickCost,
      supplier: batch.supplier,
      breed: batch.breed,
      placementDate: batch.placementDate,
      shedName: ctx.shedName,
      totalMortality: ctx.summary.totalMortality,
      birdsRemaining: ctx.summary.liveBirds,
      rows,
    };
  }

  /**
   * Exports Daily Register in the EXACT column order of the farm's paper register:
   * Date, Day number, opening feed stock (bags), feed used DAY shift, feed used NIGHT shift,
   * 24h feed total, cumulative feed, closing feed stock, opening birds, mortality DAY shift,
   * mortality NIGHT shift, 24h mortality, cumulative mortality, closing birds, Feed In/Out remarks
   */
  static async exportDailyRegisterCSV(batchId: string): Promise<string> {
    const report = await this.getDailyRegisterReport(batchId);
    const rows = report.rows.map((r) => ({
      Date: r.date,
      "Day number": r.dayNumber,
      "Opening feed stock (bags)": r.openingFeedStockBags,
      "Feed used DAY shift": r.feedUsedDayBags,
      "Feed used NIGHT shift": r.feedUsedNightBags,
      "24h feed total": r.totalFeed24hBags,
      "Cumulative feed": r.cumulativeFeedBags,
      "Closing feed stock": r.closingFeedStockBags,
      "Opening birds": r.openingBirds,
      "Mortality DAY shift": r.mortalityDay,
      "Mortality NIGHT shift": r.mortalityNight,
      "24h mortality": r.totalMortality24h,
      "Cumulative mortality": r.cumulativeMortality,
      "Closing birds": r.closingBirds,
      "Feed In/Out remarks": r.feedRemarks || "",
    }));

    return this.convertToCSV(rows, [
      "Date", "Day number", "Opening feed stock (bags)", "Feed used DAY shift",
      "Feed used NIGHT shift", "24h feed total", "Cumulative feed",
      "Closing feed stock", "Opening birds", "Mortality DAY shift",
      "Mortality NIGHT shift", "24h mortality", "Cumulative mortality",
      "Closing birds", "Feed In/Out remarks",
    ]);
  }

  /**
   * Exports Weekly Flock Summary in the EXACT column order of the farm's paper register:
   * Week, Total chicks, Remaining chicks, Weekly feed (bags), Total feed (bags),
   * Weekly mortality, Total mortality, Average weight (grams), Total weight (kg), TRUE FCR, Farm method (kg/bag)
   */
  static async exportWeeklySummaryCSV(batchId: string): Promise<string> {
    const report = await this.getWeeklySummaryReport(batchId);
    const rows = report.weeks.map((w) => ({
      Week: `Week ${w.weekNumber}`,
      "Week dates": w.dateRangeLabel || "",
      "Total chicks": w.totalChicks,
      "Remaining chicks": w.remainingChicks,
      "Weekly feed (bags)": w.weeklyFeedBags,
      "Total feed (bags)": w.totalFeedBags,
      "Weekly mortality": w.weeklyMortality,
      "Total mortality": w.totalMortality,
      "Average weight (grams)": w.averageWeightGrams,
      "Total weight (kg)": w.totalWeightKg,
      // No feed yet => FCR is undefined, blank in CSV (never 0).
      "TRUE FCR": w.totalFeedBags > 0 ? w.trueFcr : "",
      "Farm method (kg/bag)": w.totalFeedBags > 0 ? w.farmMethodFcr : "",
    }));

    return this.convertToCSV(rows, [
      "Week", "Week dates", "Total chicks", "Remaining chicks", "Weekly feed (bags)",
      "Total feed (bags)", "Weekly mortality", "Total mortality",
      "Average weight (grams)", "Total weight (kg)", "TRUE FCR",
      "Farm method (kg/bag)",
    ]);
  }

  /**
   * Feed Party Ledger Report in bags (who owes whom)
   */
  static async getFeedPartyLedgerReport() {
    const transfers = await FeedTransfer.find().sort({ date: -1 });
    const ledger = calculateFeedPartyLedger(
      transfers.map((t) => ({
        partyName: t.partyName,
        type: t.type,
        bags: t.bags,
      })),
    );
    return {
      transfers,
      ledger,
    };
  }

  /**
   * Generates printable HTML representation for Daily Register in paper register layout
   */
  static async generateDailyRegisterHTML(batchId: string): Promise<string> {
    const [report, farmName] = await Promise.all([
      this.getDailyRegisterReport(batchId),
      getFarmDisplayName(),
    ]);
    const records = report.rows;

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Daily Register - ${report.batchNumber || "Flock"}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 20px; font-size: 11px; }
    h2, h4 { margin: 4px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border: 1px solid #333; padding: 4px 6px; text-align: right; }
    th { background: #eee; font-weight: bold; }
    .text-left { text-align: left; }
    .text-center { text-align: center; }
  </style>
</head>
<body>
  <h2>${escapeHtmlText(farmName)} - Daily Flock Register</h2>
  <h4>Flock: ${report.batchNumber || ""} | Shed: ${report.shedName || "Shed"} | Placed: ${report.chicksPlaced || 0} chicks</h4>
  <table>
    <thead>
      <tr>
        <th class="text-left">Date</th>
        <th>Day #</th>
        <th>Opening Feed (bags)</th>
        <th>Feed Day</th>
        <th>Feed Night</th>
        <th>24h Feed Total</th>
        <th>Cum. Feed</th>
        <th>Closing Feed</th>
        <th>Opening Birds</th>
        <th>Mort Day</th>
        <th>Mort Night</th>
        <th>24h Mort</th>
        <th>Cum. Mort</th>
        <th>Closing Birds</th>
        <th class="text-left">Feed Remarks</th>
      </tr>
    </thead>
    <tbody>
      ${records
        .map(
          (r) => `<tr>
        <td class="text-left">${r.date}</td>
        <td class="text-center">${r.dayNumber}</td>
        <td>${r.openingFeedStockBags ?? 0}</td>
        <td>${r.feedUsedDayBags ?? 0}</td>
        <td>${r.feedUsedNightBags ?? 0}</td>
        <td><strong>${r.totalFeed24hBags || 0}</strong></td>
        <td>${r.cumulativeFeedBags ?? 0}</td>
        <td>${r.closingFeedStockBags ?? 0}</td>
        <td>${r.openingBirds ?? ""}</td>
        <td>${r.mortalityDay ?? 0}</td>
        <td>${r.mortalityNight ?? 0}</td>
        <td><strong>${r.totalMortality24h || 0}</strong></td>
        <td>${r.cumulativeMortality ?? 0}</td>
        <td><strong>${r.closingBirds ?? ""}</strong></td>
        <td class="text-left">${r.feedRemarks || ""}</td>
      </tr>`,
        )
        .join("")}
    </tbody>
  </table>
</body>
</html>`;
  }

  /**
   * Generates printable HTML representation for Weekly Summary in paper register layout
   */
  static async generateWeeklySummaryHTML(batchId: string): Promise<string> {
    const [report, farmName] = await Promise.all([
      this.getWeeklySummaryReport(batchId),
      getFarmDisplayName(),
    ]);

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Weekly Flock Summary - ${report.batch.batchNumber}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 25px; font-size: 13px; }
    h2, h4 { margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 15px; }
    th, td { border: 1px solid #222; padding: 6px 10px; text-align: right; }
    th { background: #e0e0e0; font-weight: bold; }
    .text-left { text-align: left; }
    .text-center { text-align: center; }
  </style>
</head>
<body>
  <h2>${escapeHtmlText(farmName)} - Weekly Flock Summary</h2>
  <h4>Flock: ${report.batch.batchNumber} | Shed: ${report.batch.shedName} | Placed: ${report.batch.chicksPlaced} chicks</h4>
  <table>
    <thead>
      <tr>
        <th class="text-left">Week</th>
        <th class="text-left">Week Dates</th>
        <th>Total Chicks</th>
        <th>Remaining Chicks</th>
        <th>Weekly Feed (bags)</th>
        <th>Total Feed (bags)</th>
        <th>Weekly Mortality</th>
        <th>Total Mortality</th>
        <th>Avg Weight (g)</th>
        <th>Total Weight (kg)</th>
        <th>TRUE FCR</th>
        <th>Farm Method (kg/bag)</th>
      </tr>
    </thead>
    <tbody>
      ${report.weeks
        .map(
          (w) => `<tr>
        <td class="text-left">Week ${w.weekNumber} (Day ${w.ageDays})</td>
        <td class="text-left">${w.dateRangeLabel || ""}</td>
        <td>${w.totalChicks}</td>
        <td><strong>${w.remainingChicks}</strong></td>
        <td>${w.weeklyFeedBags}</td>
        <td><strong>${w.totalFeedBags}</strong></td>
        <td>${w.weeklyMortality}</td>
        <td>${w.totalMortality}</td>
        <td>${w.averageWeightGrams}</td>
        <td>${w.totalWeightKg}</td>
        <td><strong>${w.totalFeedBags > 0 ? w.trueFcr : ""}</strong></td>
        <td><em>${w.totalFeedBags > 0 ? w.farmMethodFcr : ""}</em></td>
      </tr>`,
        )
        .join("")}
    </tbody>
  </table>
  <p style="margin-top:20px; font-size:11px; color:#555;">
    * Note: <strong>TRUE FCR</strong> = total feed / total live weight (kg). <em>Farm method</em> = total live weight (kg) / total feed (bags).
  </p>
</body>
</html>`;
  }

  /** Shed comparison CSV (header row even when no active flock). */
  static async exportShedComparisonCSV(): Promise<string> {
    const rows = (await this.getShedComparisonReport()).map((r) => ({
      Shed: r.shedName || "",
      "Shed number": r.shedNumber ?? "",
      Flock: r.batchNumber || "",
      "Age (days)": r.ageInDays,
      "Chicks placed": r.chicksPlaced,
      "Birds remaining": r.birdsRemaining,
      "Cumulative mortality": r.cumulativeMortality,
      "Mortality %": r.mortalityPercent,
      "Birds sold": r.totalBirdsSold,
      "Feed consumed (bags)": r.feedConsumedBags,
      "Latest avg weight (g)": r.latestAvgWeightGrams,
      "Estimated FCR": r.estimatedFcr,
    }));
    return this.convertToCSV(rows, [
      "Shed", "Shed number", "Flock", "Age (days)", "Chicks placed",
      "Birds remaining", "Cumulative mortality", "Mortality %",
      "Birds sold", "Feed consumed (bags)", "Latest avg weight (g)",
      "Estimated FCR",
    ]);
  }

  /** Feed party ledger CSV: who owes whom, in bags. */
  static async exportFeedPartyLedgerCSV(): Promise<string> {
    const { ledger } = await this.getFeedPartyLedgerReport();
    const rows = (ledger || []).map((l: any) => ({
      Party: l.partyName || "",
      "Bags in": l.totalBagsIn ?? 0,
      "Bags out": l.totalBagsOut ?? 0,
      "Net balance (bags)": l.netBalanceBags ?? 0,
      Status: l.status || "",
      Summary: l.summaryText || "",
    }));
    return this.convertToCSV(rows, [
      "Party", "Bags in", "Bags out", "Net balance (bags)", "Status",
      "Summary",
    ]);
  }

  /** Feed report CSV: purchases and shed issues in one sheet. */
  static async exportFeedReportCSV(
    startDate?: string,
    endDate?: string,
  ): Promise<string> {
    const report = await this.getFeedReport(startDate, endDate);
    const num = (v: any) => Number(v) || 0;
    const rows = [
      ...(report.purchases || []).map((p: any) => ({
        Date: recordDateKey(p.date) || p.date || "",
        Type: "Purchase",
        "Supplier / Shed": p.supplier || "",
        "Feed type": p.feedType || "",
        Bags: num(p.bags),
        "Rate per bag": num(p.ratePerBag),
        "Total amount": num(p.totalAmount),
        "Payment status": p.paymentStatus || "",
        "Amount paid": num(p.amountPaid),
        Balance: num(p.balanceAmount),
        Notes: p.notes || "",
      })),
      ...(report.issues || []).map((i: any) => ({
        Date: recordDateKey(i.date) || i.date || "",
        Type: "Issue",
        "Supplier / Shed":
          (i.shedId as any)?.name || idOf(i.shedId) || "",
        "Feed type": i.feedType || "",
        Bags: num(i.bags),
        "Rate per bag": "",
        "Total amount": "",
        "Payment status": "",
        "Amount paid": "",
        Balance: "",
        Notes: i.notes || "",
      })),
    ].sort((a, b) => String(a.Date).localeCompare(String(b.Date)));
    return this.convertToCSV(rows, [
      "Date", "Type", "Supplier / Shed", "Feed type", "Bags",
      "Rate per bag", "Total amount",
      "Payment status", "Amount paid", "Balance", "Notes",
    ]);
  }

  /** Sales & buyer ledger CSV: one row per lifting/sale. */
  static async exportSalesLedgerCSV(): Promise<string> {
    const report = await this.getSalesLedgerReport();
    const num = (v: any) => Number(v) || 0;
    const rows = (report.sales || []).map((sale: any) => ({
      Date: recordDateKey(sale.date) || sale.date || "",
      Buyer: sale.buyerName || "",
      "Buyer phone": sale.buyerPhone || "",
      "Batch ID": idOf(sale.batchId),
      "Shed ID": idOf(sale.shedId),
      Lot: sale.lotNumber ?? "",
      "Birds sold": num(sale.birdsSold),
      "Total live weight (kg)": num(sale.totalLiveWeightKg),
      "Average weight (kg)": num(sale.averageWeightKg),
      "Rate per kg": num(sale.ratePerKg),
      "Extra amount": num(sale.extraAmount),
      "Total amount": num(sale.totalAmount),
      "Amount paid": num(sale.amountPaid),
      Balance: num(sale.balanceAmount),
    }));
    return this.convertToCSV(rows, [
      "Date", "Buyer", "Buyer phone", "Batch ID", "Shed ID", "Lot",
      "Birds sold", "Total live weight (kg)", "Average weight (kg)",
      "Rate per kg", "Extra amount", "Total amount", "Amount paid",
      "Balance",
    ]);
  }

  /**
   * Formats array of objects to CSV string
   */
  static convertToCSV(data: any[], headersOverride?: string[]): string {
    // With explicit headers an empty report still downloads a valid
    // header-only CSV instead of a 0-byte file. Without them the
    // legacy empty-string behaviour is kept.
    if (!data || data.length === 0)
      return headersOverride?.length ? headersOverride.join(",") : "";
    const headers = headersOverride?.length
      ? headersOverride
      : Object.keys(data[0]);
    const rows = data.map((row) =>
      headers
        .map((header) => {
          const val = row[header];
          if (val === null || val === undefined) return '""';
          if (typeof val === "object")
            return `"${JSON.stringify(val).replace(/"/g, '""')}"`;
          return `"${String(val).replace(/"/g, '""')}"`;
        })
        .join(","),
    );
    return [headers.join(","), ...rows].join("\n");
  }
}
