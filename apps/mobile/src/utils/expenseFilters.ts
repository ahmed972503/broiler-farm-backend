/**
 * Pure helpers for the Roz-Marra Kharcha history filters.
 *
 * Everything works off the existing expense `date` field and does not alter
 * the stored data schema. Date-only strings are parsed without `new Date()`
 * where possible so a timezone offset cannot shift an entry into a different
 * month.
 */

export const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export const MONTH_LABELS_UR = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** Returns `YYYY-MM` for an expense, or null when no valid date exists. */
export function expenseYearMonth(item: any): string | null {
  const raw = item?.date;
  if (!raw) return null;
  if (typeof raw === "string") {
    const match = raw.match(/^(\d{4})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}`;
  }
  const d = new Date(raw);
  if (isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** `YYYY-MM` for the current device date. */
export function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** Numeric timestamp used only for sorting the table, never persisted. */
export function expenseDateValue(item: any): number {
  const raw = item?.date;
  if (!raw) return 0;
  const value = Date.parse(raw);
  return isNaN(value) ? 0 : value;
}

/** Small number formatter for the month matrix, e.g. 12500 -> "12.5k". */
export function formatCompactAmount(value: number): string {
  if (!value) return "-";
  if (Math.abs(value) >= 1000000) return `${(value / 1000000).toFixed(1)}m`;
  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return `${Math.round(value)}`;
}
