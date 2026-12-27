// Pure pagination math, shared by the Pagination component and
// its tests. Page numbers are 1-based everywhere.

export const DEFAULT_PAGE_SIZE = 10;

export function pageCountFor(totalItems: number, pageSize = DEFAULT_PAGE_SIZE): number {
  if (!Number.isFinite(totalItems) || totalItems <= 0) return 1;
  return Math.max(1, Math.ceil(totalItems / Math.max(1, pageSize)));
}

/** Clamp a page into [1, pageCount] so a shrinking list (delete /
 * edit / refresh) never leaves the user on a page that no longer
 * exists. */
export function clampPage(
  page: number,
  totalItems: number,
  pageSize = DEFAULT_PAGE_SIZE,
): number {
  const last = pageCountFor(totalItems, pageSize);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.floor(page), last);
}

export interface PageSlice<T> {
  page: number;
  pageCount: number;
  startIndex: number; // 0-based, inclusive
  endIndex: number; // 0-based, exclusive
  items: T[];
}

export function paginate<T>(
  items: readonly T[],
  page: number,
  pageSize = DEFAULT_PAGE_SIZE,
): PageSlice<T> {
  const size = Math.max(1, pageSize);
  const clamped = clampPage(page, items.length, size);
  const startIndex = (clamped - 1) * size;
  const endIndex = Math.min(items.length, startIndex + size);
  return {
    page: clamped,
    pageCount: pageCountFor(items.length, size),
    startIndex,
    endIndex,
    items: items.slice(startIndex, endIndex),
  };
}

/** Compact page-number tokens: always first, last and current
 * +/- 1, with "…" where pages are skipped.
 * e.g. current 6 of 12 -> [1, "…", 5, 6, 7, "…", 12] */
export function pageNumberTokens(
  currentPage: number,
  pageCount: number,
): Array<number | "…"> {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, i) => i + 1);
  }
  const current = Math.min(Math.max(1, currentPage), pageCount);
  const wanted = new Set<number>([
    1,
    pageCount,
    current - 1,
    current,
    current + 1,
  ]);
  const pages = [...wanted]
    .filter((p) => p >= 1 && p <= pageCount)
    .sort((a, b) => a - b);
  const tokens: Array<number | "…"> = [];
  let prev = 0;
  for (const p of pages) {
    if (prev && p - prev > 1) tokens.push("…");
    tokens.push(p);
    prev = p;
  }
  return tokens;
}
