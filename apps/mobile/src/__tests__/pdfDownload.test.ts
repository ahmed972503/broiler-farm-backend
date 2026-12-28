import { pdfDownloadFilename } from "../utils/pdfExport";

describe("Issue 14 native PDF download filename", () => {
  it("stamps a unique filesystem-safe .pdf name", () => {
    const d = new Date(2026, 11, 28, 6, 48, 5);
    expect(pdfDownloadFilename("chooza-pdf.pdf", d)).toBe("chooza-pdf-20261228-064805.pdf");
    expect(pdfDownloadFilename("My Report!.pdf", d)).toBe("My-Report--20261228-064805.pdf");
  });
});
