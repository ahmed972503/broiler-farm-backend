import { pdfDownloadFilename } from "../utils/pdfExport";

describe("Issue 14 native PDF download filename", () => {
  it("stamps a unique filesystem-safe .pdf name", () => {
    const d = new Date(2026, 11, 28, 6, 48, 5);
    expect(pdfDownloadFilename("chooza-pdf.pdf", d)).toBe("chooza-pdf-20261228-064805.pdf");
    expect(pdfDownloadFilename("My Report!.pdf", d)).toBe("My-Report--20261228-064805.pdf");
  });
});

import { folderLabelFromSafUri } from "../utils/pdfExport";

describe("PDF saved-location label", () => {
  it("names the exact SAF folder the user picked", () => {
    expect(
      folderLabelFromSafUri(
        "content://com.android.externalstorage.documents/tree/primary%3ADownload",
      ),
    ).toBe("Phone storage / Download");
    expect(
      folderLabelFromSafUri(
        "content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FFarm",
      ),
    ).toBe("Phone storage / Documents/Farm");
  });
});
