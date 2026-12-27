import {
  clampPage,
  pageCountFor,
  pageNumberTokens,
  paginate,
} from "../components/paginationLogic";

describe("pagination logic (Feed Stock lists, 10 per page)", () => {
  const items = Array.from({ length: 25 }, (_, i) => i + 1);

  it("slices 10 rows per page with correct showing range", () => {
    const p1 = paginate(items, 1, 10);
    expect(p1.items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect([p1.startIndex + 1, p1.endIndex]).toEqual([1, 10]);

    const p3 = paginate(items, 3, 10);
    expect(p3.items).toEqual([21, 22, 23, 24, 25]);
    expect([p3.startIndex + 1, p3.endIndex]).toEqual([21, 25]);
    expect(p3.pageCount).toBe(3);
  });

  it("clamps page when data shrinks after delete/edit", () => {
    expect(clampPage(5, 25, 10)).toBe(3);
    expect(clampPage(3, 8, 10)).toBe(1);
    expect(clampPage(0, 25, 10)).toBe(1);
    expect(paginate(items.slice(0, 8), 3, 10).page).toBe(1);
  });

  it("empty and single-page lists stay on page 1", () => {
    expect(pageCountFor(0, 10)).toBe(1);
    expect(paginate([], 4, 10).items).toEqual([]);
    expect(pageCountFor(10, 10)).toBe(1);
    expect(pageCountFor(11, 10)).toBe(2);
  });

  it("page number tokens use ellipsis for many pages", () => {
    expect(pageNumberTokens(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumberTokens(6, 12)).toEqual([1, "…", 5, 6, 7, "…", 12]);
    expect(pageNumberTokens(1, 12)).toEqual([1, 2, "…", 12]);
    expect(pageNumberTokens(12, 12)).toEqual([1, "…", 11, 12]);
  });

  it("full-list total is independent of the visible page", () => {
    // Totals cards must sum the full list, never the page slice.
    const fullTotal = items.reduce((s, n) => s + n, 0);
    const pageTotal = paginate(items, 2, 10).items.reduce(
      (s, n) => s + n,
      0,
    );
    expect(fullTotal).toBe(325);
    expect(pageTotal).not.toBe(fullTotal);
  });
});
