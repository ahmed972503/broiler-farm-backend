/**
 * Guardrail: flock-record rules live ONCE in @broiler/shared
 * (formulas). This file only re-exports them for existing imports —
 * do not add local derivations here.
 */
export {
  isFlockRecord,
  filterFlockRecords,
  recordMortality,
  summarizeFlock,
  summarizeShedFeed,
} from "@broiler/shared";
export type { FlockRecordWindow, FlockSummary } from "@broiler/shared";
