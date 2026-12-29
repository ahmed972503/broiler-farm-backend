import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { apiFetch, API_BASE_URL } from "../api/client";
import {
  notifyPdfDownload,
  dismissPdfDownloadNotification,
  ensurePdfNotificationPermission,
} from "../services/nativeNotifications";
import { showDialog } from "../components/ui/AppDialog";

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

const DOWNLOADS_DIR_KEY = "@broiler_farm_downloads_dir_uri_v1";

/** Unique, filesystem-safe PDF filename (chooza-pdf-20261228-0648.pdf). */
export function pdfDownloadFilename(filename: string, now = new Date()): string {
  const base = (filename || "report.pdf").replace(/\.pdf$/i, "").replace(/[^a-zA-Z0-9-_]+/g, "-");
  const p = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  return `${base}-${stamp}.pdf`;
}

/**
 * Save the downloaded PDF into the phone Downloads folder on Android via
 * the Storage Access Framework. The folder permission is asked once and
 * remembered; afterwards every PDF lands in Downloads directly, like an
 * email attachment. Returns false when the user declines, so the caller
 * can fall back to the share sheet.
 */
export function folderLabelFromSafUri(dirUri: string): string {
  try {
    const decoded = decodeURIComponent(dirUri);
    const tree = decoded.split("/tree/")[1] || decoded;
    const path = tree.replace(/^primary:/i, "").replace(/:$/, "");
    return path ? `Phone storage / ${path}` : "Downloads folder";
  } catch {
    return "Downloads folder";
  }
}

async function saveToAndroidDownloads(
  localUri: string,
  filename: string,
): Promise<{ saved: boolean; folderLabel?: string }> {
  const SAF = FileSystem.StorageAccessFramework;
  let dirUri = await AsyncStorage.getItem(DOWNLOADS_DIR_KEY).catch(() => null);
  if (dirUri) {
    try {
      await SAF.readDirectoryAsync(dirUri);
    } catch {
      dirUri = null;
    }
  }
  if (!dirUri) {
    const perm = await SAF.requestDirectoryPermissionsAsync();
    if (!perm.granted) return { saved: false };
    dirUri = perm.directoryUri;
    await AsyncStorage.setItem(DOWNLOADS_DIR_KEY, dirUri).catch(() => {});
  }
  const fileUri = await SAF.createFileAsync(dirUri, filename, "application/pdf");
  const base64 = await FileSystem.readAsStringAsync(localUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return { saved: true, folderLabel: folderLabelFromSafUri(dirUri) };
}

export interface PdfExportResult {
  filename: string;
  locationLabel: string;
  savedToDownloads: boolean;
  localUri?: string;
  notificationGranted: boolean;
  web: boolean;
}

export async function sharePdfFile(localUri: string, title: string): Promise<void> {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(localUri, {
      mimeType: "application/pdf",
      dialogTitle: title,
      UTI: "com.adobe.pdf",
    });
  }
}

/**
 * Real PDF export on every platform (Issues 12-14). Web opens the print
 * view. Native downloads the designed PDF inside the app — no Chrome —
 * with progress + completion in the notification bar, saves it to the
 * Downloads folder on Android (share sheet on iOS / when folder access is
 * declined). Throws on failure — callers must not show a success dialog
 * unless this resolves.
 */
export async function exportPdf(opts: {
  title: string;
  filename: string;
  html: string;
}): Promise<PdfExportResult> {
  if (Platform.OS === "web") {
    const printWin = window.open("", "_blank");
    if (!printWin) throw new Error("Print window blocked. Allow pop-ups and try again.");
    printWin.document.write(opts.html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => printWin.print(), 300);
    return {
      filename: opts.filename,
      locationLabel: "Browser print",
      savedToDownloads: false,
      notificationGranted: false,
      web: true,
    };
  }
  // Ask for notification permission up front so download progress and
  // completion can show in the notification bar; if denied we still
  // download and tell the user exactly where the file went.
  const notifPerm = await ensurePdfNotificationPermission();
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

  const filename = pdfDownloadFilename(opts.filename);
  const localUri = `${FileSystem.cacheDirectory}${filename}`;
  const notifId = `pdf-download-${filename}`;
  await notifyPdfDownload({
    identifier: notifId,
    title: `${opts.title} download ho rahi hai`,
    body: filename,
    sticky: true,
  });
  let lastPct = -1;
  try {
    const download = FileSystem.createDownloadResumable(
      `${API_BASE_URL}${path}`,
      localUri,
      {},
      ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
        if (!totalBytesExpectedToWrite) return;
        const pct = Math.floor((totalBytesWritten / totalBytesExpectedToWrite) * 100);
        if (pct >= lastPct + 25 && pct < 100) {
          lastPct = pct;
          void notifyPdfDownload({
            identifier: notifId,
            title: `${opts.title} download ho rahi hai — ${pct}%`,
            body: filename,
            sticky: true,
          });
        }
      },
    );
    const result = await download.downloadAsync();
    if (!result || result.status !== 200) {
      throw new Error(`PDF download failed (status ${result?.status ?? "unknown"}). Please try again.`);
    }
    const info = await FileSystem.getInfoAsync(result.uri);
    if (!info.exists || !info.size) throw new Error("PDF file khaali download hui. Dobara try karein.");

    let savedToDownloads = false;
    let folderLabel = "";
    if (Platform.OS === "android") {
      const saved = await saveToAndroidDownloads(result.uri, filename).catch(
        () => ({ saved: false } as { saved: boolean; folderLabel?: string }),
      );
      savedToDownloads = saved.saved;
      folderLabel = saved.folderLabel || "";
    }
    let shared = false;
    if (!savedToDownloads) {
      if (await Sharing.isAvailableAsync()) {
        await sharePdfFile(result.uri, opts.title);
        shared = true;
      } else if (Platform.OS === "android") {
        throw new Error("Downloads folder ki permission nahi mili. PDF save nahi hui, dobara try karein.");
      }
    }
    const locationLabel = savedToDownloads
      ? folderLabel || "Downloads folder"
      : shared
        ? "Share sheet se save ki gayi jagah"
        : "App storage";
    await dismissPdfDownloadNotification(notifId);
    const doneNotified = await notifyPdfDownload({
      identifier: `${notifId}-done-${Date.now()}`,
      title: `${opts.title} download ho gayi`,
      body: `${filename} — ${locationLabel} mein save hai`,
    });
    // In-app confirmation with the exact filename and location, plus an
    // Open/Share button — shown even when notification permission is
    // denied, so the user always knows where the PDF went.
    showDialog(
      `${opts.title} download ho gayi`,
      `File: ${filename}\nJagah: ${locationLabel}` +
        (!notifPerm.granted
          ? "\n\nNotification permission band hai, is liye notification bar mein download nahi dikha. Phone Settings > Apps > Broiler Farm > Notifications on kar dein."
          : doneNotified.ok
            ? ""
            : `\n\nNotification bar mein alert nahi bhej saka (${doneNotified.reason || "unknown"}), lekin PDF save ho gayi hai.`),
      [
        {
          text: "PDF Open / Share karein",
          onPress: () => void sharePdfFile(result.uri, opts.title),
        },
        { text: "OK", style: "cancel" },
      ],
    );
    return {
      filename,
      locationLabel,
      savedToDownloads,
      localUri: result.uri,
      notificationGranted: notifPerm.granted,
      web: false,
    };
  } catch (e) {
    await dismissPdfDownloadNotification(notifId);
    await notifyPdfDownload({
      identifier: `${notifId}-failed`,
      title: `${opts.title} download nahi hui`,
      body: "Dobara try karein.",
    });
    throw e;
  }
}
