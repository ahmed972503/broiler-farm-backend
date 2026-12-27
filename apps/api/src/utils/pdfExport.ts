/** Minimal dependency-free PDF builder (text lines, multi-page). */
function esc(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7E]/g, "?");
}
function wrap(line: string, max = 118): string[] {
  const out: string[] = [];
  let rest = line;
  while (rest.length > max) {
    let cut = rest.lastIndexOf(" ", max);
    if (cut < 40) cut = max;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  out.push(rest);
  return out;
}
export function buildPdf(title: string, lines: string[]): Buffer {
  const all: { text: string; size: number }[] = [
    { text: title, size: 15 },
    { text: "", size: 9 },
    ...lines.flatMap((l) => wrap(l).map((text) => ({ text, size: 9 }))),
  ];
  const perPage = 52;
  const pages: { text: string; size: number }[][] = [];
  for (let i = 0; i < all.length; i += perPage) pages.push(all.slice(i, i + perPage));
  if (!pages.length) pages.push([]);
  const objects: string[] = [];
  const pageIds: number[] = [];
  // 1 catalog, 2 pages, 3 font; then per page: page obj + content obj
  pages.forEach((page, pi) => {
    const contentId = 4 + pi * 2 + 1;
    pageIds.push(4 + pi * 2);
    let y = 800;
    const cmds = page.map(({ text, size }) => {
      const c = `BT /F1 ${size} Tf 36 ${y} Td (${esc(text)}) Tj ET`;
      y -= size + 5;
      return c;
    }).join("\n");
    objects[4 + pi * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`;
    objects[contentId] = `<< /Length ${Buffer.byteLength(cmds)} >>\nstream\n${cmds}\nendstream`;
  });
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`;
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  const maxId = 3 + pages.length * 2;
  for (let i = 1; i <= maxId; i++) {
    offsets[i] = Buffer.byteLength(pdf);
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= maxId; i++) pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "utf8");
}
