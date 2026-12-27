import { buildPdf } from "../utils/pdfExport";
describe("pdfExport", () => {
  it("builds a valid multi-page PDF", () => {
    const pdf = buildPdf("Chooza PDF", Array.from({length: 120}, (_, i) => `Day ${i+1} | Mort 1 | Live 980`));
    expect(pdf.subarray(0, 8).toString()).toBe("%PDF-1.4");
    expect(pdf.toString()).toContain("Chooza PDF");
    expect(pdf.toString()).toContain("/Count 3");
    expect(pdf.toString().trimEnd().endsWith("%%EOF")).toBe(true);
  });
});
