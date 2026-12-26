import { parseRsAmount } from "../utils/parseRsAmount";

describe("parseRsAmount", () => {
  it("reads plain, decimal, comma, and spaced amounts", () => {
    expect(parseRsAmount("500")).toBe(500);
    expect(parseRsAmount("12.5")).toBe(12.5);
    expect(parseRsAmount("1,000")).toBe(1000);
    expect(parseRsAmount("1,00,000")).toBe(100000);
    expect(parseRsAmount(" 20 ")).toBe(20);
  });

  it("rejects empty, letters, and incomplete numbers", () => {
    expect(parseRsAmount("")).toBeNaN();
    expect(parseRsAmount("abc")).toBeNaN();
    expect(parseRsAmount("12.")).toBeNaN();
    expect(parseRsAmount("1,00a")).toBeNaN();
  });
});
