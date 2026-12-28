import { buildPdf, buildDesignedPdf } from "../utils/pdfExport";
describe("pdfExport", () => {
  it("builds a valid multi-page PDF", () => {
    const pdf = buildPdf("Chooza PDF", Array.from({length: 120}, (_, i) => `Day ${i+1} | Mort 1 | Live 980`));
    expect(pdf.subarray(0, 8).toString()).toBe("%PDF-1.4");
    expect(pdf.toString("latin1")).toContain("Chooza PDF");
    expect(pdf.toString("latin1")).toContain("/Count 3");
    expect(pdf.toString("latin1").trimEnd().endsWith("%%EOF")).toBe(true);
  });
  it("renders a designed landscape table, entities decoded (Issue 13)", () => {
    const pdf = buildDesignedPdf("Chooza PDF", {
      farm: "AL-BARAKAH BROILER FARM",
      subtitle: "Official Daily Chooza & Mortality Calculation Report",
      meta: "Shed: Shed 1 &bull; Worker: Bashir Ahmed &bull; Printed On: 12/28/2026",
      sections: [{
        headers: ["#", "DATE", "DAY", "STARTING BIRDS", "DAY MORT", "NIGHT MORT", "24H MORTALITY", "CULLS", "REASON", "SURVIVING LIVE BIRDS"],
        rows: [["1", "28-Dec-2026", "Day 1", "1,000", "10", "10", "20", "10", "Normal", "980 Birds"]],
        footer: [{ text: "TOTALS (KUL HISAB):", colspan: 3 }, { text: "1,000 Placed" }, { text: "10" }, { text: "10" }, { text: "20 Dead" }, { text: "-" }, { text: "-" }, { text: "980 Live" }],
      }],
      signatures: ["Worker Signature", "Manager / Admin"],
    });
    const s = pdf.toString("latin1");
    expect(s).toContain("/MediaBox [0 0 842 595]"); // landscape, wide table
    expect(s).toContain("AL-BARAKAH BROILER FARM");
    expect(s).toContain("SURVIVING LIVE BIRDS");
    expect(s).toContain("TOTALS (KUL HISAB):");
    expect(s).toContain("Worker Signature");
    expect(s).not.toContain("&bull;");
    expect(s).not.toContain("Shed 1 ?");
  });
});
