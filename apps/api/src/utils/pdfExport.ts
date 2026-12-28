/**
 * Dependency-free designed PDF builder (Issue 13).
 * Renders a structured report document — farm header band, title, meta,
 * bordered tables with shaded header/totals rows, signatures and page
 * numbers — instead of a plain line dump. Landscape when a table is wide.
 */
export interface PdfCell { text: string; colspan?: number }
export interface PdfSection {
  heading?: string;
  headers: string[];
  rows: string[][];
  footer?: PdfCell[];
}
export interface PdfDoc {
  farm?: string;
  subtitle?: string;
  meta?: string;
  sections?: PdfSection[];
  signatures?: string[];
  lines?: string[];
}

/** WinAnsi-safe text: map common punctuation, drop the rest to '?'. */
function clean(s: unknown): string {
  return String(s ?? "")
    .replace(/&bull;|&middot;/gi, "•")
    .replace(/&mdash;/gi, "—").replace(/&ndash;/gi, "–")
    .replace(/&hellip;/gi, "…").replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ").trim();
}
const WINANSI: Record<string, number> = {
  "•": 0x95, "—": 0x97, "–": 0x96, "…": 0x85,
  "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94,
};
function esc(s: string): string {
  let out = "";
  for (const ch of clean(s)) {
    if (ch === "\\" || ch === "(" || ch === ")") out += "\\" + ch;
    else if (ch >= " " && ch <= "~") out += ch;
    else if (WINANSI[ch]) out += "\\" + WINANSI[ch].toString(8).padStart(3, "0");
    else out += "?";
  }
  return out;
}
/** Approx Helvetica text width. */
function textW(s: string, size: number, bold = false): number {
  return clean(s).length * size * (bold ? 0.56 : 0.52);
}
function wrapCell(s: string, width: number, size: number, bold = false): string[] {
  const max = Math.max(4, Math.floor(width / (size * (bold ? 0.56 : 0.52))));
  const words = clean(s).split(" ").filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (w.length > max) {
      if (cur) lines.push(cur);
      for (let i = 0; i < w.length; i += max) lines.push(w.slice(i, i + max));
      cur = "";
    } else if (!cur) cur = w;
    else if ((cur + " " + w).length <= max) cur += " " + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

const GREEN = "0.024 0.396 0.275";   // #065f46
const DARK = "0.059 0.090 0.165";    // #0f172a
const GREY = "0.392 0.455 0.545";    // #64748b
const ZEBRA = "0.973 0.980 0.988";   // #f8fafc
const TOTALS = "0.886 0.910 0.941";  // #e2e8f0
const BORDER = "0.796 0.835 0.882";  // #cbd5e1

export function buildDesignedPdf(title: string, doc: PdfDoc): Buffer {
  const sections = (doc.sections || []).filter((s) => s && Array.isArray(s.headers));
  const maxCols = Math.max(1, ...sections.map((s) => s.headers.length));
  const landscape = maxCols >= 7;
  const W = landscape ? 842 : 595;
  const H = landscape ? 595 : 842;
  const M = 36;
  const usable = W - M * 2;
  const farm = clean(doc.farm) || "AL-BARAKAH BROILER FARM";
  const subtitle = clean(doc.subtitle) || clean(title);
  const meta = clean(doc.meta);

  const pages: string[][] = [];
  let cmds: string[] = [];
  let y = 0;
  const newPage = () => { pages.push(cmds); cmds = []; y = H - M; };
  const text = (s: string, x: number, yy: number, size: number, bold = false, color = DARK) =>
    cmds.push(`BT ${color} rg /${bold ? "F2" : "F1"} ${size} Tf ${x.toFixed(1)} ${yy.toFixed(1)} Td (${esc(s)}) Tj ET`);
  const centered = (s: string, yy: number, size: number, bold = false, color = DARK) =>
    text(s, Math.max(M, (W - textW(s, size, bold)) / 2), yy, size, bold, color);
  const rect = (x: number, yy: number, w: number, h: number, fill?: string) => {
    if (fill) cmds.push(`${fill} rg ${x.toFixed(1)} ${yy.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
    cmds.push(`${BORDER} RG 0.6 w ${x.toFixed(1)} ${yy.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re S`);
  };

  // ---- header band (first page) ----
  y = H - M;
  const bandH = meta ? 74 : 60;
  cmds.push(`${GREEN} rg ${M} ${y - bandH} ${usable} ${bandH} re f`);
  centered(farm.toUpperCase(), y - 26, 17, true, "1 1 1");
  centered(subtitle, y - 44, 11.5, true, "0.82 0.95 0.88");
  if (meta) centered(meta, y - 60, 8.5, false, "0.82 0.95 0.88");
  y -= bandH + 14;

  const ensure = (need: number) => { if (y - need < M + 18) newPage(); };

  const drawRow = (
    cells: PdfCell[], widths: number[], size: number,
    opts: { bold?: boolean; fill?: string; color?: string; alignRightFirst?: boolean } = {},
  ) => {
    const spans: number[] = [];
    let ci = 0;
    const cellWidths = cells.map((c) => {
      const span = Math.max(1, Math.min(c.colspan || 1, widths.length - ci));
      const w = widths.slice(ci, ci + span).reduce((a, b) => a + b, 0);
      spans.push(span); ci += span;
      return w;
    });
    const wrapped = cells.map((c, i) => wrapCell(c.text, cellWidths[i] - 8, size, opts.bold));
    const rowH = Math.max(...wrapped.map((l) => l.length)) * (size + 3) + 7;
    ensure(rowH);
    let x = M;
    cells.forEach((c, i) => {
      rect(x, y - rowH, cellWidths[i], rowH, opts.fill);
      wrapped[i].forEach((line, li) => {
        const right = opts.alignRightFirst && i === 0;
        const tx = right
          ? x + cellWidths[i] - 5 - textW(line, size, opts.bold)
          : x + Math.max(4, (cellWidths[i] - textW(line, size, opts.bold)) / 2);
        text(line, tx, y - 12 - li * (size + 3), size, opts.bold, opts.color);
      });
      x += cellWidths[i];
    });
    y -= rowH;
  };

  for (const section of sections) {
    if (section.heading) {
      ensure(26);
      text(clean(section.heading), M, y - 12, 11, true, GREEN);
      y -= 22;
    }
    const cols = Math.max(1, section.headers.length);
    const size = cols >= 9 ? 7.5 : cols >= 7 ? 8.5 : 9.5;
    // Column widths weighted by longest content, capped.
    const weights = section.headers.map((h, i) => {
      const longest = Math.max(
        clean(h).length,
        ...section.rows.slice(0, 60).map((r) => clean(r[i] ?? "").length),
      );
      return Math.min(30, Math.max(4, longest));
    });
    const totalW = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (w / totalW) * usable);
    const headerCells = section.headers.map((h) => ({ text: h }));
    const drawHeader = () => drawRow(headerCells, widths, size, { bold: true, fill: GREEN, color: "1 1 1" });
    drawHeader();
    section.rows.forEach((row, ri) => {
      const cells = section.headers.map((_, i) => ({ text: String(row[i] ?? "-") }));
      const need = Math.max(...cells.map((c, i) => wrapCell(c.text, widths[i] - 8, size).length)) * (size + 3) + 7;
      if (y - need < M + 18) { newPage(); drawHeader(); }
      drawRow(cells, widths, size, { fill: ri % 2 ? ZEBRA : undefined });
    });
    if (section.footer?.length) {
      drawRow(section.footer, widths, size, { bold: true, fill: TOTALS, alignRightFirst: true });
    }
    y -= 14;
  }

  if (!sections.length && doc.lines?.length) {
    for (const line of doc.lines) {
      for (const part of wrapCell(line, usable, 9.5)) {
        ensure(16);
        text(part, M, y - 11, 9.5);
        y -= 15;
      }
    }
    y -= 10;
  }

  const sigs = (doc.signatures || []).map(clean).filter(Boolean);
  if (sigs.length) {
    ensure(64);
    y -= 34;
    const boxW = Math.min(200, usable / sigs.length - 30);
    sigs.forEach((s, i) => {
      const x = sigs.length === 1 ? M : M + (i * (usable - boxW)) / (sigs.length - 1);
      cmds.push(`${DARK} RG 0.8 w ${x.toFixed(1)} ${y.toFixed(1)} m ${(x + boxW).toFixed(1)} ${y.toFixed(1)} l S`);
      text(s, x + Math.max(0, (boxW - textW(s, 9.5, true)) / 2), y - 14, 9.5, true);
    });
    y -= 24;
  }
  pages.push(cmds);

  // ---- assemble with page footers ----
  const objects: string[] = [];
  const pageIds: number[] = [];
  pages.forEach((pageCmds, pi) => {
    const contentId = 5 + pi * 2 + 1;
    pageIds.push(5 + pi * 2);
    const footer = `BT ${GREY} rg /F1 8 Tf ${M} 22 Td (${esc(farm)} \\225 Page ${pi + 1} of ${pages.length}) Tj ET`;
    const content = [...pageCmds, footer].join("\n");
    objects[5 + pi * 2] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${contentId} 0 R ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`;
    objects[contentId] = `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`;
  });
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`;
  objects[4] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`;
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  const maxId = 4 + pages.length * 2;
  for (let i = 1; i <= maxId; i++) {
    offsets[i] = Buffer.byteLength(pdf, "latin1");
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= maxId; i++) pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

/** Legacy plain-lines entry point, now rendered with the same design. */
export function buildPdf(title: string, lines: string[]): Buffer {
  return buildDesignedPdf(title, { subtitle: title, lines });
}
