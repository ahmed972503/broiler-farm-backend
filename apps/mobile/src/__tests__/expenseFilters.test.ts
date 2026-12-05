import {
  currentYearMonth,
  expenseDateValue,
  expenseYearMonth,
  formatCompactAmount,
} from "../utils/expenseFilters";

describe("expenseFilters helpers", () => {
  it("extracts YYYY-MM from ISO, date-only and short date strings", () => {
    expect(expenseYearMonth({ date: "2026-11-23T17:00:00.000Z" })).toBe("2026-11");
    expect(expenseYearMonth({ date: "2026-09-01" })).toBe("2026-09");
    expect(expenseYearMonth({ date: "23-Nov-2026" })).toBe("2026-11");
  });

  it("returns null for missing or invalid dates", () => {
    expect(expenseYearMonth({})).toBeNull();
    expect(expenseYearMonth({ date: "not-a-date" })).toBeNull();
  });

  it("produces a currentYearMonth key that can be split into year and month", () => {
    const key = currentYearMonth();
    expect(key).toMatch(/^\d{4}-\d{2}$/);
    expect(Number(key.slice(5, 7))).toBeGreaterThanOrEqual(1);
    expect(Number(key.slice(5, 7))).toBeLessThanOrEqual(12);
  });

  it("sorts expenses newest first using the date value", () => {
    const items = [
      { date: "2026-08-11" },
      { date: "2026-11-23T17:00:00.000Z" },
      { date: "2026-10-06" },
    ];
    const sorted = [...items].sort((a, b) => expenseDateValue(b) - expenseDateValue(a));
    expect(sorted.map((item) => expenseYearMonth(item))).toEqual([
      "2026-11",
      "2026-10",
      "2026-08",
    ]);
  });

  it("formats compact amounts for the month matrix", () => {
    expect(formatCompactAmount(0)).toBe("-");
    expect(formatCompactAmount(950)).toBe("950");
    expect(formatCompactAmount(12500)).toBe("12.5k");
  });
});
