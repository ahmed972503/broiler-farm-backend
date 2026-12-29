import { ChoozaEntry } from "../types";
import { WORKER_SHIFT_TIME_ENABLED } from "../../../../features/flags";
import { brandColors } from "../../../../theme";
import { getFarmName, escapeHtmlText } from "../../../../services/farmName";

export function exportChoozaPdfHtml(
  choozaLog: ChoozaEntry[],
  user: any,
  totalChoozaMortDayAll: number,
  totalChoozaMortNightAll: number,
  totalChoozaMort24hAll: number,
  currentLiveBirds: number,
  initialPlaced = 0,
  flockBreed = "Cobb 500",
  shedName = "Shed 1",
  farmName: string = getFarmName(),
): string {
  const showTime = WORKER_SHIFT_TIME_ENABLED;
  // Same placed count as the screen table: batch placed, else the
  // earliest flock row's starting birds (never max over rows).
  const placedCount =
    initialPlaced > 0
      ? initialPlaced
      : choozaLog.length > 0
        ? Number(
            [...choozaLog].sort((a, b) => a.dayNumber - b.dayNumber)[0]
              ?.chicksPlaced || 0,
          )
        : 0;
  const placedLabel =
    placedCount > 0 ? placedCount.toLocaleString() : "—";
  const rowsHtml = choozaLog
    .map(
      (c, idx) => `
      <tr style="background-color:${idx % 2 === 0 ? "#ffffff" : "#f8fafc"};">
        <td>${idx + 1}</td>
        <td><strong>${c.date}</strong></td>
        <td style="font-weight:bold;">Day ${c.dayNumber}</td>
        ${showTime ? `<td>${c.timeRange}</td>` : ""}
        <td style="font-weight:bold;">${c.chicksPlaced.toLocaleString()}</td>
        <td style="color:#dc2626;">${c.mortDay}</td>
        <td style="color:#dc2626;">${c.mortNight}</td>
        <td style="color:#b91c1c; font-weight:bold;">${c.totalMort24h}</td>
        <td>${c.culls || "-"}</td>
        <td style="font-size:10px; color:#475569;">${c.deathReason || "Normal"}</td>
        <td style="color:${brandColors.primary}; font-weight:bold;">${c.remainingBirds.toLocaleString()} Birds</td>
      </tr>`
    )
    .join("");

  const totalsColspan = showTime ? 4 : 3;

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${escapeHtmlText(farmName)} • Chooza Calculation Report</title>
        <style>
          @page { size: landscape; margin: 10mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 15px; color: #0f172a; font-size: 11px; }
          .header-box { text-align: center; border-bottom: 3px double #1e40af; padding-bottom: 8px; margin-bottom: 12px; }
          .farm-title { font-size: 20px; font-weight: 900; color: #1e40af; margin: 0; text-transform: uppercase; letter-spacing: 1px; }
          .subtitle { font-size: 13px; font-weight: 700; color: #334155; margin-top: 4px; }
          .meta-line { font-size: 11px; color: #64748b; margin-top: 4px; }
          table.flock-table { width: 100%; border-collapse: collapse; text-align: center; font-size: 10.5px; }
          table.flock-table th { background-color: #1e40af; color: #ffffff; padding: 7px 4px; border: 1px solid #1d4ed8; font-weight: 800; font-size: 10px; }
          table.flock-table td { padding: 6px 4px; border: 1px solid #cbd5e1; }
          table.flock-table tfoot td { background-color: #e2e8f0; font-weight: 800; padding: 7px 4px; border: 1px solid #94a3b8; }
          .signatures { margin-top: 30px; display: flex; justify-content: space-between; }
          .sign-box { text-align: center; border-top: 1px solid #000000; width: 40%; padding-top: 5px; font-weight: bold; font-size: 11px; }
        </style>
      </head>
      <body>
        <div class="header-box">
          <h1 class="farm-title">${escapeHtmlText(farmName.toUpperCase())}</h1>
          <div class="subtitle">Official Daily Chooza & Mortality Calculation Report</div>
          <div class="meta-line">
            <strong>Shed:</strong> ${shedName} &bull; 
            <strong>Worker / Uploaded By:</strong> ${user?.name || "Bashir Ahmed"} &bull; 
            <strong>Flock Breed:</strong> ${flockBreed} &bull; 
            <strong>Initial Placed:</strong> ${placedLabel} &bull; 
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
              <th>STARTING BIRDS</th>
              <th>DAY MORT</th>
              <th>NIGHT MORT</th>
              <th>24H MORTALITY</th>
              <th>CULLS / DISCARDS</th>
              <th>MORTALITY REASON</th>
              <th>SURVIVING LIVE BIRDS</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="${totalsColspan}" style="text-align:right;">TOTALS (KUL HISAB):</td>
              <td>${placedLabel} Placed</td>
              <td style="color:#dc2626;">${totalChoozaMortDayAll}</td>
              <td style="color:#dc2626;">${totalChoozaMortNightAll}</td>
              <td style="color:#b91c1c;">${totalChoozaMort24hAll} Dead</td>
              <td>-</td>
              <td>-</td>
              <td style="color:${brandColors.primary};">${currentLiveBirds.toLocaleString()} Live</td>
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
