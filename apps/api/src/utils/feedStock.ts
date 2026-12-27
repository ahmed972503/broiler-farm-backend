import { Batch, DailyRecord, FeedIssue, FeedStock } from "../models";
import {
  feedStockForDate,
  birdCountsForDate,
  bagsToKg,
  overlayFeedStock,
  farmTodayStr,
  recordDateKey,
  type FeedStockDay,
  type FlockRecordWindow,
} from "@broiler/shared";

/**
 * Authentic feed opening/closing stock (owner rule 2026-12-26):
 * opening stock for every shed comes ONLY from server records —
 * admin feed issues (dispatch) + daily records — through the shared
 * summarizeShedFeed ledger. A client-sent opening/closing (mobile
 * AsyncStorage/local numbers) is never trusted: write paths derive
 * it here and ignore the payload value, read paths overlay it so
 * already-stored wrong rows (Shed 3 opening 0 vs 20 issued) read
 * correctly everywhere without a bulk data rewrite.
 */

const idOf = (v: any): string =>
  String(v?.id || v?._id || v || "").trim();

const plain = (r: any): any =>
  r && typeof r.toObject === "function" ? r.toObject() : { ...r };

function windowFor(batch: any, shedId: string): FlockRecordWindow {
  return {
    batchId: idOf(batch) || undefined,
    shedId: shedId || undefined,
    placementDate: batch?.placementDate,
    chicksPlaced: batch?.chicksPlaced,
    todayStr: farmTodayStr(),
  };
}

/** Full flock chain inputs: batch-tagged + shed-tagged rows/issues. */
async function flockChain(batch: any, shedId: string) {
  const batchId = idOf(batch);
  const [batchRecs, shedRecs, issues] = await Promise.all([
    batchId
      ? DailyRecord.find({ batchId })
      : Promise.resolve([] as any[]),
    shedId
      ? DailyRecord.find({ shedId })
      : Promise.resolve([] as any[]),
    shedId ? FeedIssue.find({ shedId }) : Promise.resolve([] as any[]),
  ]);
  return {
    records: [...(batchRecs as any[]), ...(shedRecs as any[])],
    issues: issues as any[],
  };
}

/**
 * Derive opening/closing for one flock day being written.
 * `candidate` carries the day's used/received/transferred values;
 * any opening/closing inside it is ignored by the shared formula.
 */
export async function deriveFeedStockDay(args: {
  batch: any;
  shedId?: string;
  date: string;
  candidate: any;
}): Promise<FeedStockDay> {
  const shedId = String(args.shedId || idOf(args.batch?.shedId) || "");
  const { records, issues } = await flockChain(args.batch, shedId);
  return feedStockForDate(
    issues,
    records,
    windowFor(args.batch, shedId),
    recordDateKey(args.date),
    {
      ...args.candidate,
      batchId: idOf(args.batch),
      shedId,
      date: recordDateKey(args.date),
    },
  );
}

/**
 * Overlay authentic opening/closing onto records being read.
 * Groups by flock so each chain is derived once, shed-isolated and
 * flock-scoped; the full chain (not just the page being returned)
 * feeds the ledger so a single-day query still opens correctly.
 */
export async function overlayRecordsFeedStock(
  records: any[] = [],
): Promise<any[]> {
  const rows = (records || []).map(plain);
  if (rows.length === 0) return rows;

  const groups = new Map<string, any[]>();
  for (const r of rows) {
    const key = idOf(r.batchId) || `shed:${idOf(r.shedId)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }

  const derivedById = new Map<string, any>();
  const derivedByBatchDate = new Map<string, any>();

  for (const [key, group] of groups) {
    const batchId = key.startsWith("shed:") ? "" : key;
    const batch: any = batchId
      ? await Batch.findById(batchId).catch(() => null)
      : null;
    const shedId =
      idOf(group.find((r) => idOf(r.shedId))?.shedId) ||
      idOf(batch?.shedId);
    const { records: chain, issues } = await flockChain(
      batch || { _id: batchId || undefined },
      shedId,
    );
    const overlaid = overlayFeedStock(
      chain.length ? chain : group,
      issues,
      windowFor(batch || { _id: batchId || undefined }, shedId),
    );
    for (const r of overlaid) {
      if (idOf(r)) derivedById.set(idOf(r), r);
      derivedByBatchDate.set(
        `${idOf(r.batchId)}|${recordDateKey(r.date)}`,
        r,
      );
    }
  }

  return rows.map((r) => {
    const derived =
      derivedById.get(idOf(r)) ||
      derivedByBatchDate.get(`${idOf(r.batchId)}|${recordDateKey(r.date)}`);
    if (!derived) return r;
    return {
      ...r,
      openingFeedStockBags: derived.openingFeedStockBags,
      closingFeedStockBags: derived.closingFeedStockBags,
      sfOpen: derived.sfOpen,
      sfClose: derived.sfClose,
      feedStockInBags: derived.feedStockInBags,
    };
  });
}

/**
 * Server-derived opening birds for one flock day: placed minus
 * prior records' mortality/lifted (culls never deducted), via
 * shared birdCountsForDate. Client/stored openingBirds ignored —
 * worker edit sent live-after-mortality as opening, double-minus.
 * Scoped to this flock's own records (batchId match, or untagged
 * shed row on/after placement); old-flock rows never count.
 */
export async function deriveOpeningBirds(args: {
  batch: any;
  shedId?: string;
  date: string;
}): Promise<number> {
  const shedId = String(args.shedId || idOf(args.batch?.shedId) || "");
  const { records } = await flockChain(args.batch, shedId);
  const batchId = idOf(args.batch);
  const placement = recordDateKey(args.batch?.placementDate);
  const scoped = records.filter((r: any) => {
    const rb = idOf(r.batchId);
    if (rb) return rb === batchId;
    return !placement || recordDateKey(r.date) >= placement;
  });
  return birdCountsForDate(scoped, args.batch?.chicksPlaced, args.date)
    .openingBirds;
}

/**
 * THE warehouse stock adjustment: currentBags moves by delta and
 * dormant currentKg is re-derived as bags x 50 in the same write
 * (bags-only rule: kg never shown, but stored 20,000 vs 300 bags
 * x 50 = 15,000 misled DB checks). Self-heals stale currentKg on
 * every purchase/issue/transfer, REST and sync alike.
 */
export async function adjustFeedStock(deltaBags: number): Promise<any> {
  const stock: any = await FeedStock.findOneAndUpdate(
    { feedType: "feed" },
    { $inc: { currentBags: deltaBags }, $set: { lastUpdated: new Date() } },
    { upsert: true, new: true },
  );
  if (stock) {
    stock.currentKg = bagsToKg(Number(stock.currentBags) || 0);
    await stock.save();
  }
  return stock;
}
