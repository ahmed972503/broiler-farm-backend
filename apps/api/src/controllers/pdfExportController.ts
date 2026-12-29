import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { buildDesignedPdf, PdfDoc } from "../utils/pdfExport";
import { getFarmDisplayName } from "./settingsController";

const str = (v: unknown, max = 300) => String(v ?? "").slice(0, max);

/** Sanitize the structured report document sent by the app. */
function sanitizeDoc(raw: any): PdfDoc {
  const sections = Array.isArray(raw?.sections)
    ? raw.sections.slice(0, 8).map((s: any) => ({
        heading: str(s?.heading, 160) || undefined,
        headers: (Array.isArray(s?.headers) ? s.headers : []).slice(0, 16).map((h: unknown) => str(h, 80)),
        rows: (Array.isArray(s?.rows) ? s.rows : []).slice(0, 400).map((r: unknown) =>
          (Array.isArray(r) ? r : []).slice(0, 16).map((c) => str(c, 200))),
        footer: Array.isArray(s?.footer)
          ? s.footer.slice(0, 16).map((c: any) => ({
              text: str(c?.text, 200),
              ...(Number(c?.colspan) > 1 ? { colspan: Math.min(16, Number(c.colspan)) } : {}),
            }))
          : undefined,
      })).filter((s: any) => s.headers.length)
    : [];
  return {
    farm: str(raw?.farm, 120) || undefined,
    subtitle: str(raw?.subtitle, 200) || undefined,
    meta: str(raw?.meta, 400) || undefined,
    sections,
    signatures: (Array.isArray(raw?.signatures) ? raw.signatures : []).slice(0, 4).map((s: unknown) => str(s, 80)),
    lines: (Array.isArray(raw?.lines) ? raw.lines : []).slice(0, 600).map((l: unknown) => str(l)),
  };
}

/**
 * Real designed PDF download for the native app (no expo-print in the
 * installed binary): the app POSTs the structured report, gets a
 * short-lived signed download URL, and opens it so the phone browser
 * downloads an actual PDF file with a download notification.
 */
export class PdfExportController {
  static async create(req: Request, res: Response): Promise<void> {
    const title = str(req.body?.title || "Report", 120);
    const filename = str(req.body?.filename || "report.pdf", 80)
      .replace(/[^A-Za-z0-9._-]+/g, "-");
    const doc = sanitizeDoc(req.body?.doc);
    // Older app builds send plain lines only.
    if (!doc.sections?.length && Array.isArray(req.body?.lines)) {
      doc.lines = req.body.lines.slice(0, 600).map((l: unknown) => str(l));
    }
    const size = JSON.stringify(doc).length;
    if ((!doc.sections?.length && !doc.lines?.length) || size > 90000) {
      res.status(400).json({ success: false, error: "Report data missing or too large" });
      return;
    }
    const token = jwt.sign(
      { purpose: "pdf-export", title, filename: filename.endsWith(".pdf") ? filename : `${filename}.pdf`, doc },
      config.jwtSecret,
      { expiresIn: "10m" },
    );
    res.json({ success: true, data: { path: `/api/pdf-export/download?token=${encodeURIComponent(token)}` } });
  }

  static async download(req: Request, res: Response): Promise<void> {
    try {
      const decoded = jwt.verify(String(req.query.token || ""), config.jwtSecret) as any;
      if (decoded.purpose !== "pdf-export") throw new Error("bad purpose");
      const doc: PdfDoc = decoded.doc || { lines: decoded.lines || [] };
      // Settings farm name is authoritative (older app builds may send
      // the old hardcoded header); builder fallback stays the default.
      doc.farm = await getFarmDisplayName();
      const pdf = buildDesignedPdf(str(decoded.title || "Report", 120), doc);
      const filename = str(decoded.filename || "report.pdf", 80).replace(/"/g, "");
      res.setHeader("Content-Type", "application/pdf");
      // attachment (not inline) so Chrome downloads the file and shows
      // the download notification in the notification bar.
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      );
      res.setHeader("Content-Length", String(pdf.length));
      res.setHeader("Cache-Control", "no-store");
      res.send(pdf);
    } catch {
      res.status(401).json({ success: false, error: "Download link expired. Please export again." });
    }
  }
}
