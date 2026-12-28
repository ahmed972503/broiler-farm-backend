/**
 * PowerSync pilot (Daily Records only) — mirror dual-write.
 *
 * `daily_records` (JSONB) stays the source of truth. Every create /
 * update / delete of a daily record also writes the normalized
 * `daily_records_sync` mirror row in the SAME Postgres transaction
 * (see config/neonModel.ts), so the mirror can never drift from the
 * source and a delete reaches PowerSync phones via replication.
 *
 * Rules carried over from the app (owner-settled):
 * - Feed is bags only. No feed-kg value is ever written to the mirror.
 * - Culls are stored but NOT deducted from bird counts:
 *   closing = opening - mortality - lifted/sold.
 * - Derived opening/closing values come from the server-side shared
 *   formulas already applied by the controllers/sync service before
 *   the document reaches the model layer; this module only maps them.
 *   The one fallback computed here (closing birds when the document
 *   has no stored closing value) uses the same culls rule.
 * - Duplicate batch+date: the mirror keeps exactly one row. A write
 *   for a batch+date that already has a mirror row under a different
 *   id replaces that row (legacy duplicate source rows are merged by
 *   the sync service, which deletes the duplicate source row; the
 *   mirror delete for that id then no-ops).
 *
 * Failure policy: a mirror write failure rolls back the whole
 * transaction and the error propagates to the caller. We never
 * silently swallow it — a swallowed error is exactly how the mirror
 * would drift and deleted/stale data would stay on phones. The
 * client keeps the entry pending and retries. Emergency off-switch:
 * set POWERSYNC_DAILY_DUAL_WRITE=false (then only the JSONB source
 * is written, exactly like before the pilot).
 */

export interface MirrorClient {
  query: (sql: string, params?: any[]) => Promise<any>;
}

export function isDailyDualWriteEnabled(): boolean {
  return process.env.POWERSYNC_DAILY_DUAL_WRITE !== "false";
}

function idString(value: any): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "object") {
    const inner = value.id || value._id;
    return inner ? String(inner) : null;
  }
  return String(value);
}

function num(value: any): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function numOrZero(value: any): number {
  return num(value) ?? 0;
}

function textOrNull(value: any): string | null {
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function dateString(value: any): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }
  const s = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

export interface DailyRecordMirrorRow {
  id: string;
  batch_id: string;
  shed_id: string;
  date: string;
  feed_used_day_bags: number;
  feed_used_night_bags: number;
  mortality_day: number;
  mortality_night: number;
  mortality_day_cause: string | null;
  mortality_night_cause: string | null;
  death_reason: string | null;
  culls: number;
  lifted_birds: number;
  feed_received_bags: number;
  feed_transferred_out_bags: number;
  feed_remarks: string | null;
  litter_condition: string | null;
  notes: string | null;
  shift: string | null;
  age_days: number | null;
  opening_birds: number | null;
  closing_birds: number | null;
  opening_feed_bags: number | null;
  closing_feed_bags: number | null;
  cumulative_mortality: number | null;
  cumulative_feed_bags: number | null;
  created_by: string | null;
  updated_by: string | null;
}

/**
 * Map a daily-record document (as stored in the JSONB `data` blob)
 * to a mirror row. Returns null when the document lacks the identity
 * fields the mirror requires (id/batch/shed/date) — callers must
 * treat that as an error inside the transaction, not skip silently,
 * unless the source row itself is a legacy row without identity.
 */
export function mapDailyRecordToMirror(doc: any): DailyRecordMirrorRow | null {
  if (!doc) return null;
  const id = idString(doc.id || doc._id);
  const batchId = idString(doc.batchId);
  const shedId = idString(doc.shedId);
  const date = dateString(doc.date);
  if (!id || !batchId || !shedId || !date) return null;

  const hasShiftMortality =
    doc.mortalityDayShift !== undefined || doc.mortalityNightShift !== undefined;
  const mortalityDay = hasShiftMortality
    ? numOrZero(doc.mortalityDayShift)
    : numOrZero(doc.mortalityCount);
  const mortalityNight = hasShiftMortality
    ? numOrZero(doc.mortalityNightShift)
    : 0;

  const hasShiftFeed =
    doc.feedUsedDayShiftBags !== undefined ||
    doc.feedUsedNightShiftBags !== undefined;
  const feedDay = hasShiftFeed
    ? numOrZero(doc.feedUsedDayShiftBags)
    : numOrZero(doc.feedUsedBags);
  const feedNight = hasShiftFeed ? numOrZero(doc.feedUsedNightShiftBags) : 0;

  const openingBirds = num(doc.openingBirds);
  const liftedBirds = numOrZero(doc.liftedBirds);
  let closingBirds = num(doc.closingBirds);
  if (closingBirds === null && openingBirds !== null) {
    // Culls are NOT deducted (owner rule): remaining birds only drop
    // by mortality and lifted/sold.
    closingBirds = Math.max(
      0,
      openingBirds - mortalityDay - mortalityNight - liftedBirds,
    );
  }

  return {
    id,
    batch_id: batchId,
    shed_id: shedId,
    date,
    feed_used_day_bags: feedDay,
    feed_used_night_bags: feedNight,
    mortality_day: mortalityDay,
    mortality_night: mortalityNight,
    mortality_day_cause: textOrNull(doc.mortalityDayCause),
    mortality_night_cause: textOrNull(doc.mortalityNightCause),
    death_reason: textOrNull(doc.deathReason),
    culls: numOrZero(doc.culls),
    lifted_birds: liftedBirds,
    feed_received_bags: numOrZero(doc.feedReceivedBags),
    feed_transferred_out_bags: numOrZero(doc.feedTransferredOutBags),
    feed_remarks: textOrNull(doc.feedRemarks),
    litter_condition: textOrNull(doc.litterCondition),
    notes: textOrNull(doc.notes),
    shift: textOrNull(doc.shift),
    age_days: num(doc.ageInDays ?? doc.dayNumber),
    opening_birds: openingBirds,
    closing_birds: closingBirds,
    opening_feed_bags: num(doc.openingFeedStockBags),
    closing_feed_bags: num(doc.closingFeedStockBags),
    cumulative_mortality: num(doc.cumulativeMortality),
    cumulative_feed_bags: num(doc.cumulativeFeedBags),
    created_by: idString(doc.createdBy),
    updated_by: idString(doc.updatedBy),
  };
}

const MIRROR_COLUMNS: Array<keyof DailyRecordMirrorRow> = [
  "id",
  "batch_id",
  "shed_id",
  "date",
  "feed_used_day_bags",
  "feed_used_night_bags",
  "mortality_day",
  "mortality_night",
  "mortality_day_cause",
  "mortality_night_cause",
  "death_reason",
  "culls",
  "lifted_birds",
  "feed_received_bags",
  "feed_transferred_out_bags",
  "feed_remarks",
  "litter_condition",
  "notes",
  "shift",
  "age_days",
  "opening_birds",
  "closing_birds",
  "opening_feed_bags",
  "closing_feed_bags",
  "cumulative_mortality",
  "cumulative_feed_bags",
  "created_by",
  "updated_by",
];

/**
 * Upsert one mirror row inside the caller's transaction and refresh
 * the batch cumulative columns (an edit to an earlier day changes
 * every later day's cumulative, so the whole batch is recomputed
 * from mirror rows in date order).
 */
export async function upsertDailyRecordMirror(
  client: MirrorClient,
  doc: any,
): Promise<void> {
  const row = mapDailyRecordToMirror(doc);
  if (!row) {
    throw new Error(
      "Daily record is missing id/batchId/shedId/date; refusing to dual-write a mirror row without identity",
    );
  }

  // One mirror row per batch+date even if a legacy duplicate source
  // row wrote one under a different id.
  await client.query(
    `DELETE FROM daily_records_sync
      WHERE batch_id = $1 AND date = $2 AND id <> $3`,
    [row.batch_id, row.date, row.id],
  );

  const placeholders = MIRROR_COLUMNS.map((_, i) => `$${i + 1}`).join(", ");
  const updates = MIRROR_COLUMNS.filter((c) => c !== "id")
    .map((c) => `${c} = EXCLUDED.${c}`)
    .join(", ");
  await client.query(
    `INSERT INTO daily_records_sync (${MIRROR_COLUMNS.join(", ")}, version, created_at, updated_at)
     VALUES (${placeholders}, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT (id) DO UPDATE SET ${updates},
       version = daily_records_sync.version + 1,
       updated_at = CURRENT_TIMESTAMP`,
    MIRROR_COLUMNS.map((c) => row[c]),
  );

  await recomputeMirrorCumulative(client, row.batch_id);
}

export async function deleteDailyRecordMirror(
  client: MirrorClient,
  id: any,
  batchId?: any,
): Promise<void> {
  const cleanId = idString(id);
  if (!cleanId) return;
  await client.query(`DELETE FROM daily_records_sync WHERE id = $1`, [
    cleanId,
  ]);
  const cleanBatch = idString(batchId);
  if (cleanBatch) await recomputeMirrorCumulative(client, cleanBatch);
}

export async function recomputeMirrorCumulative(
  client: MirrorClient,
  batchId: string,
): Promise<void> {
  await client.query(
    `UPDATE daily_records_sync m
        SET cumulative_mortality = agg.cum_mortality,
            cumulative_feed_bags = agg.cum_feed_bags
       FROM (
         SELECT id,
                SUM(mortality_day + mortality_night)
                  OVER (ORDER BY date, id) AS cum_mortality,
                SUM(feed_used_day_bags + feed_used_night_bags)
                  OVER (ORDER BY date, id) AS cum_feed_bags
           FROM daily_records_sync
          WHERE batch_id = $1
       ) agg
      WHERE m.id = agg.id`,
    [batchId],
  );
}
