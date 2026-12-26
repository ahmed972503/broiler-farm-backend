/**
 * Parse a rupee amount typed by farm staff.
 * Accepts commas and spaces ("1,000", "1,00,000", " 12.5 ") and rejects
 * letters, empty input, and non-positive values at the call site.
 */
export function parseRsAmount(raw: string | number | null | undefined): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : NaN;
  }
  const cleaned = String(raw ?? "")
    .replace(/,/g, "")
    .replace(/\s/g, "")
    .trim();
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return NaN;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : NaN;
}
