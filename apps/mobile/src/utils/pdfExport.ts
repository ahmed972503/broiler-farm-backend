import { Linking, Platform } from "react-native";
import { apiFetch, API_BASE_URL } from "../api/client";

/** Decode HTML entities (&bull; •, &mdash; —, numeric, ...) to plain text. */
export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&bull;|&middot;/gi, "•")
    .replace(/&mdash;/gi, "—").replace(/&ndash;/gi, "–")
    .replace(/&hellip;/gi, "…").replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&");
}
function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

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
  sections: PdfSection[];
  signatures: string[];
  lines: string[];
}

function parseCells(rowHtml: string, tag: string): PdfCell[] {
  const cells: PdfCell[] = [];
  const re = new RegExp(`<${tag}([^>]*)>([\\s\\S]*?)</${tag}>`, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(rowHtml))) {
    const span = /colspan\s*=\s*"?(\d+)"?/i.exec(m[1]);
    cells.push({ text: stripTags(m[2]), ...(span ? { colspan: Number(span[1]) } : {}) });
  }
  return cells;
}
function parseRows(sectionHtml: string, tag: string): PdfCell[][] {
  const rows: PdfCell[][] = [];
  const re = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sectionHtml))) {
    const cells = parseCells(m[1], tag);
    if (cells.length) rows.push(cells);
  }
  return rows;
}

/**
 * Structured report document from the printable HTML: farm header,
 * subtitle, meta line, every table (headers/rows/totals footer),
 * section headings and signatures — so the backend renders a designed
 * PDF table instead of flattened text lines (Issue 13).
 */
export function htmlToPdfDoc(html: string): PdfDoc {
  const body = html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ");
  const farm = stripTags(/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(body)?.[1] || "");
  const subtitle = stripTags(
    /class="subtitle"[^>]*>([\s\S]*?)<\/div>/i.exec(body)?.[1] || "",
  );
  const meta = stripTags(
    /class="meta-line"[^>]*>([\s\S]*?)<\/div>/i.exec(body)?.[1] ||
      /<div style="font-size:11px[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(body)?.[1] ||
      "",
  );
  const signatures: string[] = [];
  const sigRe = /class="sign-box"[^>]*>([\s\S]*?)<\/div>/gi;
  let sm: RegExpExecArray | null;
  while ((sm = sigRe.exec(body))) signatures.push(stripTags(sm[1]));

  const sections: PdfSection[] = [];
  const tokenRe =
    /class="section-title"[^>]*>([\s\S]*?)<\/div>|<table[^>]*>([\s\S]*?)<\/table>/gi;
  let pendingHeading = "";
  let tm: RegExpExecArray | null;
  while ((tm = tokenRe.exec(body))) {
    if (tm[1] !== undefined) { pendingHeading = stripTags(tm[1]); continue; }
    const table = tm[2];
    const thead = /<thead[^>]*>([\s\S]*?)<\/thead>/i.exec(table)?.[1] || "";
    const tbody = /<tbody[^>]*>([\s\S]*?)<\/tbody>/i.exec(table)?.[1] || table;
    const tfoot = /<tfoot[^>]*>([\s\S]*?)<\/tfoot>/i.exec(table)?.[1] || "";
    const headers = (parseRows(thead, "th")[0] || []).map((c) => c.text);
    const rows = parseRows(tbody, "td").map((r) => r.map((c) => c.text));
    const footer = parseRows(tfoot, "td")[0];
    if (headers.length) {
      sections.push({
        ...(pendingHeading ? { heading: pendingHeading } : {}),
        headers, rows, ...(footer ? { footer } : {}),
      });
    }
    pendingHeading = "";
  }
  return { farm, subtitle, meta, sections, signatures, lines: htmlToLines(html) };
}

/** Plain-text lines from the printable HTML report (fallback). */
export function htmlToLines(html: string): string[] {
  return decodeEntities(
    html
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<\/(tr|p|h1|h2|h3|div|li)>/gi, "\n")
      .replace(/<\/(td|th)>/gi, " | ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").replace(/(\|\s*)+$/g, "").trim())
    .filter(Boolean);
}

/**
 * Real PDF export on every platform. Web opens the print view; native
 * asks the backend for a signed PDF download URL and opens it, so the
 * phone browser downloads an actual designed PDF file (attachment
 * disposition, so Chrome shows the download notification). Throws on
 * failure — callers must not show a "ready" dialog unless this resolves.
 */
export async function exportPdf(opts: {
  title: string;
  filename: string;
  html: string;
}): Promise<void> {
  if (Platform.OS === "web") {
    const printWin = window.open("", "_blank");
    if (!printWin) throw new Error("Print window blocked. Allow pop-ups and try again.");
    printWin.document.write(opts.html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => printWin.print(), 300);
    return;
  }
  const res = await apiFetch<{ path: string }>("/api/pdf-export", {
    method: "POST",
    body: JSON.stringify({
      title: opts.title,
      filename: opts.filename,
      doc: htmlToPdfDoc(opts.html),
    }),
  });
  const path = (res as any)?.data?.path;
  if (!res.success || !path) {
    throw new Error((res as any)?.error || "PDF export failed. Please try again.");
  }
  await Linking.openURL(`${API_BASE_URL}${path}`);
}
