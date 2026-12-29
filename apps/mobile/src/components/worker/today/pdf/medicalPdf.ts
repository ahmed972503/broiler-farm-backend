import { DoctorContactItem, MedicalGuideItem } from "../types";
import { brandColors } from "../../../../theme";
import { getFarmName, escapeHtmlText } from "../../../../services/farmName";

export function exportMedicalPdfHtml(
  doctorsList: DoctorContactItem[],
  medicalList: MedicalGuideItem[],
  user: any,
  farmName: string = getFarmName()
): string {
  const doctorsHtml = doctorsList
    .map(
      (d, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${d.name}</strong></td>
        <td>${d.specialization}</td>
        <td style="font-weight:bold; color:${brandColors.primary};">${d.phone}</td>
        <td>${d.availableHours}</td>
      </tr>`
    )
    .join("");

  const medicalHtml = medicalList
    .map(
      (m, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${m.diseaseName}</strong></td>
        <td style="color:#7c3aed; font-weight:bold;">${m.medicineSolution}</td>
        <td>${m.instructions}</td>
        <td><strong>${m.doctorName}</strong> (${m.doctorPhone})</td>
      </tr>`
    )
    .join("");

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${escapeHtmlText(farmName)} • Doctor & Medicine Directory</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 20px; color: #0f172a; font-size: 11px; }
          .header-box { text-align: center; border-bottom: 3px double #7c3aed; padding-bottom: 8px; margin-bottom: 15px; }
          .farm-title { font-size: 20px; font-weight: 900; color: #7c3aed; margin: 0; text-transform: uppercase; }
          .subtitle { font-size: 13px; font-weight: 700; color: #334155; margin-top: 4px; }
          .section-title { font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 18px; margin-bottom: 6px; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 4px; }
          table { width: 100%; border-collapse: collapse; text-align: left; font-size: 11px; margin-bottom: 15px; }
          table th { background-color: #7c3aed; color: #ffffff; padding: 7px 6px; border: 1px solid #6d28d9; font-size: 10.5px; }
          table td { padding: 6px 6px; border: 1px solid #cbd5e1; }
        </style>
      </head>
      <body>
        <div class="header-box">
          <h1 class="farm-title">${escapeHtmlText(farmName.toUpperCase())}</h1>
          <div class="subtitle">Veterinary Doctors Directory & Chooza Medicine Guide</div>
          <div style="font-size:11px; color:#64748b; margin-top:4px;">
            <strong>Shed:</strong> Shed 1 &bull; <strong>Worker:</strong> ${user?.name || "Bashir Ahmed"} &bull; <strong>Printed On:</strong> ${new Date().toLocaleString()}
          </div>
        </div>

        <div class="section-title">1. Registered On-Call Veterinary Doctors</div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Doctor Name</th>
              <th>Specialization</th>
              <th>Phone Number</th>
              <th>Available Hours</th>
            </tr>
          </thead>
          <tbody>
            ${doctorsHtml}
          </tbody>
        </table>

        <div class="section-title">2. Chooza Disease Treatment & Medicine Guide</div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Disease Name</th>
              <th>Prescribed Medicine / Solution</th>
              <th>Dosage & Instructions</th>
              <th>Consultant Doctor</th>
            </tr>
          </thead>
          <tbody>
            ${medicalHtml}
          </tbody>
        </table>
      </body>
    </html>
  `;
}
