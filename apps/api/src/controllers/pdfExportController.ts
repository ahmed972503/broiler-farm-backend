import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { buildPdf } from "../utils/pdfExport";

/**
 * Real PDF download for the native app (no expo-print in the installed
 * binary): the app POSTs report lines, gets a short-lived signed download
 * URL, and opens it so the phone browser downloads an actual PDF file.
 */
export class PdfExportController {
  static async create(req: Request, res: Response): Promise<void> {
    const title = String(req.body?.title || "Report").slice(0, 120);
    const filename = String(req.body?.filename || "report.pdf")
      .replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 80);
    const lines = Array.isArray(req.body?.lines)
      ? req.body.lines.map((l: unknown) => String(l).slice(0, 300)).slice(0, 600)
      : [];
    if (!lines.length || lines.join("").length > 60000) {
      res.status(400).json({ success: false, error: "Report lines missing or too large" });
      return;
    }
    const token = jwt.sign(
      { purpose: "pdf-export", title, filename: filename.endsWith(".pdf") ? filename : `${filename}.pdf`, lines },
      config.jwtSecret,
      { expiresIn: "10m" },
    );
    res.json({ success: true, data: { path: `/api/pdf-export/download?token=${encodeURIComponent(token)}` } });
  }

  static async download(req: Request, res: Response): Promise<void> {
    try {
      const decoded = jwt.verify(String(req.query.token || ""), config.jwtSecret) as any;
      if (decoded.purpose !== "pdf-export") throw new Error("bad purpose");
      const pdf = buildPdf(String(decoded.title || "Report"), decoded.lines || []);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${decoded.filename || "report.pdf"}"`);
      res.send(pdf);
    } catch {
      res.status(401).json({ success: false, error: "Download link expired. Please export again." });
    }
  }
}
