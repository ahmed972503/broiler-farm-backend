/**
 * Guardrail: flock-record rules live ONCE in @broiler/shared
 * (formulas). This file only re-exports them for existing imports —
 * do not add local derivations here.
 */
export {
  isFlockRecord,
  filterFlockRecords,
  recordMortality,
  recordDateKey,
  recordFeedBags,
  recordFeedKg,
  summarizeFlock,
  summarizeShedFeed,
  feedStockForDate,
  overlayFeedStock,
  flockDayNumber,
  overlayDayNumbers,
  vaccinationDueDate,
  farmTodayStr,
} from "@broiler/shared";
export type { FlockRecordWindow, FlockSummary, FeedStockDay } from "@broiler/shared";
