import { FeedEntry } from "../types";
import { WORKER_SHIFT_TIME_ENABLED } from "../../../../features/flags";
import { brandColors } from "../../../../theme";
import { getFarmName, escapeHtmlText } from "../../../../services/farmName";

export function exportFeedPdfHtml(
  feedLog: FeedEntry[],
  user: any,
  totalFeedDayAll: number,
  totalFeedNightAll: number,
  totalFeed24hAll: number,
  currentFeedStock: number,
  farmName: string = getFarmName()
): string {
  const showTime = WORKER_SHIFT_TIME_ENABLED;
  const rowsHtml = feedLog
    .map(
      (f, idx) => `
      <tr style="background-color:${idx % 2 === 0 ? "#ffffff" : "#f8fafc"};">
        <td>${idx + 1}</td>
        <td><strong>${f.date}</strong></td>
        <td style="font-weight:bold;">Day ${f.dayNumber}</td>
        ${showTime ? `<td>${f.timeRange}</td>` : ""}
        <td style="font-weight:bold;">${f.sfOpen}</td>
        <td style="color:${brandColors.primary}; font-weight:bold;">${f.receivedBags > 0 ? `+${f.receivedBags} Bags` : "-"}</td>
        <td style="color:#2563eb;">${f.feedDay}</td>
        <td style="color:#2563eb;">${f.feedNight}</td>
        <td style="color:#dc2626; font-weight:bold;">${f.usedBags}</td>
        <td style="color:${brandColors.primary}; font-weight:bold;">${f.remainingBags} Bags</td>
        <td style="font-size:10px; color:#475569;">${f.remarks || f.receivedBrand || "-"}</td>
      </tr>`
    )
    .join("");

  const totalsColspan = showTime ? 4 : 3;

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${escapeHtmlText(farmName)} • Feed Calculation Report</title>
        <style>
          @page { size: landscape; margin: 10mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 15px; color: #0f172a; font-size: 11px; }
          .header-box { text-align: center; border-bottom: 3px double ${brandColors.primaryDarker}; padding-bottom: 8px; margin-bottom: 12px; }
          .farm-title { font-size: 20px; font-weight: 900; color: ${brandColors.primaryDarker}; margin: 0; text-transform: uppercase; letter-spacing: 1px; }
          .subtitle { font-size: 13px; font-weight: 700; color: #334155; margin-top: 4px; }
          .meta-line { font-size: 11px; color: #64748b; margin-top: 4px; }
          table.flock-table { width: 100%; border-collapse: collapse; text-align: center; font-size: 10.5px; }
          table.flock-table th { background-color: ${brandColors.primaryDarker}; color: #ffffff; padding: 7px 4px; border: 1px solid ${brandColors.primaryDark}; font-weight: 800; font-size: 10px; }
          table.flock-table td { padding: 6px 4px; border: 1px solid #cbd5e1; }
          table.flock-table tfoot td { background-color: #e2e8f0; font-weight: 800; padding: 7px 4px; border: 1px solid #94a3b8; }
          .signatures { margin-top: 30px; display: flex; justify-content: space-between; }
          .sign-box { text-align: center; border-top: 1px solid #000000; width: 40%; padding-top: 5px; font-weight: bold; font-size: 11px; }
        </style>
      </head>
      <body>
        <div class="header-box">
          <h1 class="farm-title">${escapeHtmlText(farmName.toUpperCase())}</h1>
          <div class="subtitle">Official Daily Feed Calculation & Stock Ledger Report</div>
          <div class="meta-line">
            <strong>Shed:</strong> Shed 1 &bull; 
            <strong>Worker / Uploaded By:</strong> ${user?.name || "Bashir Ahmed"} &bull; 
            <strong>Flock Breed:</strong> Cobb 500 &bull; 
            <strong>Printed On:</strong> ${new Date().toLocaleDateString()}
          </div>
        </div>

        <table class="flock-table">
          <thead>
            <tr>
              <th>#</th>
              <th>DATE</th>
              <th>DAY</th>
              ${showTime ? "<th>TIME RANGE</th>" : ""}
              <th>SF OPEN (BAGS)</th>
              <th>STOCK IN (AAMAD)</th>
              <th>DAY FEED</th>
              <th>NIGHT FEED</th>
              <th>24H TOTAL USED</th>
              <th>SF CLOSE (BALANCE)</th>
              <th>FEED BRAND / REMARKS</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="${totalsColspan}" style="text-align:right;">TOTALS (KUL HISAB):</td>
              <td>-</td>
              <td style="color:${brandColors.primary};">${feedLog.reduce((acc, f) => acc + f.receivedBags, 0)} Bags In</td>
              <td style="color:#2563eb;">${totalFeedDayAll} Bags</td>
              <td style="color:#2563eb;">${totalFeedNightAll} Bags</td>
              <td style="color:#dc2626;">${totalFeed24hAll} Bags</td>
              <td style="color:${brandColors.primary};">${currentFeedStock} Bags</td>
              <td>-</td>
            </tr>
          </tfoot>
        </table>

        <div class="signatures">
          <div class="sign-box">Worker Signature</div>
          <div class="sign-box">Manager / Admin</div>
        </div>
      </body>
    </html>
  `;
}
