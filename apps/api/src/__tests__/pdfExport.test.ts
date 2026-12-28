import { buildPdf, buildDesignedPdf, legacyLinesToDoc } from "../utils/pdfExport";

// Exact cell-per-line payload behind the 2026-12-28 phone screenshot:
// green header band but plain lines, no table (old app build).
const SCREENSHOT_LINES = [
  "Al-Barakah Broiler Farm • Chooza Calculation Report",
  "AL-BARAKAH BROILER FARM",
  "Official Daily Chooza & Mortality Calculation Report",
  "Shed: Shed 1 •",
  "Worker / Uploaded By: Bashir Ahmed •",
  "Flock Breed: Cobb 500 •",
  "Initial Placed: 1,000 •",
  "Printed On: 12/28/2026",
  "#", "DATE", "DAY", "STARTING BIRDS", "DAY MORT", "NIGHT MORT",
  "24H MORTALITY", "CULLS / DISCARDS", "MORTALITY REASON", "SURVIVING LIVE BIRDS",
  "1", "28-Dec-2026", "Day 1", "1,000", "10", "10", "20", "10", "Normal", "980 Birds",
  "TOTALS (KUL HISAB):", "1,000 Placed", "10", "10", "20 Dead", "-", "-", "980 Live",
  "Worker Signature", "Manager / Admin",
];
describe("pdfExport", () => {
  it("builds a valid multi-page PDF", () => {
    const pdf = buildPdf("Chooza PDF", Array.from({length: 120}, (_, i) => `Day ${i+1} Mort 1 Live 980`));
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
    expect(s).toContain("TOTALS \\(KUL HISAB\\):");
    expect(s).toContain("Worker Signature");
    expect(s).not.toContain("&bull;");
    expect(s).not.toContain("Shed 1 ?");
  });
  it("reconstructs a designed table from legacy cell-per-line payload (screenshot)", () => {
    const doc = legacyLinesToDoc("Chooza PDF", SCREENSHOT_LINES);
    expect(doc.farm).toBe("AL-BARAKAH BROILER FARM");
    expect(doc.subtitle).toBe("Official Daily Chooza & Mortality Calculation Report");
    expect(doc.meta).toContain("Worker / Uploaded By: Bashir Ahmed");
    expect(doc.sections).toHaveLength(1);
    expect(doc.sections?.[0].headers).toHaveLength(10);
    expect(doc.sections?.[0].rows).toEqual([
      ["1", "28-Dec-2026", "Day 1", "1,000", "10", "10", "20", "10", "Normal", "980 Birds"],
    ]);
    expect(doc.sections?.[0].footer?.[0]).toEqual({ text: "TOTALS (KUL HISAB):", colspan: 3 });
    expect(doc.signatures).toEqual(["Worker Signature", "Manager / Admin"]);

    const pdf = buildDesignedPdf("Chooza PDF", { lines: SCREENSHOT_LINES });
    const s = pdf.toString("latin1");
    expect(s).toContain("/MediaBox [0 0 842 595]"); // landscape table, not portrait lines
    expect(s).toContain("SURVIVING LIVE BIRDS");
    expect(s).toContain("TOTALS \\(KUL HISAB\\):");
    expect((s.match(/ re S/g) || []).length).toBeGreaterThan(20); // bordered table cells
  });
  it("reconstructs pipe-joined legacy rows and medical two-table lines", () => {
    const pipe = legacyLinesToDoc("Chooza PDF", [
      "AL-BARAKAH BROILER FARM",
      "Official Daily Chooza & Mortality Calculation Report",
      "# | DATE | DAY | STARTING BIRDS",
      "1 | 28-Dec-2026 | Day 1 | 1,000",
      "TOTALS (KUL HISAB): | 1,000 Placed",
    ]);
    expect(pipe.sections?.[0].rows).toEqual([["1", "28-Dec-2026", "Day 1", "1,000"]]);
    expect(pipe.sections?.[0].footer?.[0].colspan).toBe(3);

    const medical = legacyLinesToDoc("Medical PDF", [
      "AL-BARAKAH BROILER FARM",
      "Veterinary Doctors Directory & Chooza Medicine Guide",
      "Shed: Shed 1 • Worker: Bashir Ahmed",
      "1. Registered On-Call Veterinary Doctors",
      "#", "Doctor Name", "Specialization", "Phone Number", "Available Hours",
      "1", "Dr. Ahsan", "Poultry", "0300-5551234", "24 Hours",
      "2. Chooza Disease Treatment & Medicine Guide",
      "#", "Disease Name", "Prescribed Medicine / Solution", "Dosage & Instructions", "Consultant Doctor",
      "1", "CRD", "Tylosin", "1g/L", "Dr. Ahsan",
    ]);
    expect(medical.sections).toHaveLength(2);
    expect(medical.sections?.[0].heading).toContain("Registered On-Call");
    expect(medical.sections?.[1].rows[0][1]).toBe("CRD");
  });
});
