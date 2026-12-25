/**
 * One rule for "which daily records belong to the active flock",
 * shared by admin dashboard, shed cards/details and reports so live
 * birds agree with the worker Today ledger everywhere.
 *
 * Worker ledger (usePersistence) drops rows dated before placement
 * and wrong-flock rows whose openingBirds exceed this flock's
 * chicksPlaced (e.g. an old flock's Day-1 entry left in the shed
 * register). Admin aggregation previously included that old-flock
 * row, so admin mortality was higher and birds lower than worker.
 */
export interface FlockRecordWindow {
  placementDate?: string | Date | null;
  chicksPlaced?: number | null;
  ageInDays?: number | null;
  todayStr?: string;
}

export function isFlockRecord(r: any, w: FlockRecordWindow): boolean {
  const dateKey = String(r?.date || "").slice(0, 10);
  const placeKey = w.placementDate
    ? String(w.placementDate).slice(0, 10)
    : "";
  if (placeKey && dateKey && dateKey < placeKey) return false;
  if (w.todayStr && dateKey && dateKey > w.todayStr) return false;
  if (
    w.ageInDays != null &&
    r?.ageInDays != null &&
    Number(r.ageInDays) > Number(w.ageInDays)
  ) {
    return false;
  }
  const placed = Number(w.chicksPlaced) || 0;
  const opening = Number(r?.openingBirds);
  if (placed > 0 && Number.isFinite(opening) && opening > placed) {
    return false;
  }
  return true;
}

export function filterFlockRecords<T>(records: T[], w: FlockRecordWindow): T[] {
  return (records || []).filter((r) => isFlockRecord(r, w));
}

/** Daily mortality total: mortalityCount and mortality24h are the
 * same day+night total (sync/controller set both), never add both. */
export function recordMortality(r: any): number {
  return Number(r?.mortalityCount) || Number(r?.mortality24h) || 0;
}
