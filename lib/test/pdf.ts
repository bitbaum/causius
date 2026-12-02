/**
 * Minimal PDF writer for tests and the eval fixtures: just enough to produce a
 * file pdf.js can read. `text` pages carry a text layer (Helvetica); `image`
 * pages carry only a raster picture and so have none, like a scan.
 */
export type PdfPage = { kind: "text"; lines: string[] } | { kind: "image" };

const esc = (s: string) => s.replace(/[\\()]/g, "\\$&").replace(/[^\x20-\xff]/g, "?");

export function makePdf(pages: PdfPage[]): Uint8Array {
  const objs: string[] = [];
  const add = (body: string) => objs.push(body) && objs.length;
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  // 8x8 grey image, uncompressed: stands in for a scanned page.
  const px = Array.from({ length: 64 }, (_, i) => ((i * 37) % 256).toString(16).padStart(2, "0")).join("");
  const image = add(
    `<< /Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${px.length + 1} >>\nstream\n${px}>\nendstream`,
  );
  const pagesId = objs.length + pages.length * 2 + 1;
  const pageIds: number[] = [];
  for (const p of pages) {
    const content =
      p.kind === "text"
        ? `BT /F1 11 Tf 14 TL 56 780 Td ${p.lines.map((l) => `(${esc(l)}) Tj T*`).join(" ")} ET`
        : "q 500 0 0 700 50 60 cm /Im1 Do Q";
    const c = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    pageIds.push(
      add(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Contents ${c} 0 R /Resources << /Font << /F1 ${font} 0 R >> /XObject << /Im1 ${image} 0 R >> >> >>`,
      ),
    );
  }
  add(`<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Latin-1 on purpose: WinAnsi text (ä, é, ü) is one byte per character.
  return Uint8Array.from(out, (c) => c.charCodeAt(0));
}
