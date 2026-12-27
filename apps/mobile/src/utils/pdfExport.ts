import { Linking, Platform } from "react-native";
import { apiFetch, API_BASE_URL } from "../api/client";

/** Plain-text lines from the printable HTML report. */
export function htmlToLines(html: string): string[] {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\/(tr|p|h1|h2|h3|div|li)>/gi, "\n")
    .replace(/<\/(td|th)>/gi, " | ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").replace(/(\|\s*)+$/g, "").trim())
    .filter(Boolean);
}

/**
 * Real PDF export on every platform. Web opens the print view; native
 * asks the backend for a signed PDF download URL and opens it, so the
 * phone browser downloads an actual PDF. Throws on failure — callers
 * must not show a "ready" dialog unless this resolves.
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
      lines: htmlToLines(opts.html),
    }),
  });
  const path = (res as any)?.data?.path;
  if (!res.success || !path) {
    throw new Error((res as any)?.error || "PDF export failed. Please try again.");
  }
  await Linking.openURL(`${API_BASE_URL}${path}`);
}
