// PRES-061, CPRS-031: one landscape page per slide, each carrying its slide's image edge to edge.
// The images are JPEGs, which a PDF embeds as they are (DCTDecode), so no PDF library is needed.

const enc = new TextEncoder();

/** A PDF string literal, escaped; non-ASCII titles go as UTF-16BE hex. */
function pdfString(s: string): string {
  if (/^[\x20-\x7e]*$/.test(s)) return `(${s.replace(/[\\()]/g, (c) => `\\${c}`)})`;
  let hex = "FEFF";
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, "0");
  return `<${hex}>`;
}

export function jpegsToPdf(jpegs: readonly Uint8Array[], image: { w: number; h: number }, page: { w: number; h: number }, title: string): Blob {
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (b: Uint8Array | string) => {
    const bytes = typeof b === "string" ? enc.encode(b) : b;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (n: number, body: () => void) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
    body();
    push("\nendobj\n");
  };

  // 1 catalog, 2 pages, 3 info; then per slide: page, image, content.
  const pageNo = (i: number) => 4 + i * 3;
  push("%PDF-1.4\n%\xff\xff\xff\xff\n");
  object(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  object(2, () => push(`<< /Type /Pages /Count ${jpegs.length} /Kids [${jpegs.map((_, i) => `${pageNo(i)} 0 R`).join(" ")}] >>`));
  object(3, () => push(`<< /Title ${pdfString(title)} /Producer (Thought Map) >>`));
  jpegs.forEach((jpeg, i) => {
    const p = pageNo(i);
    object(p, () =>
      push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.w} ${page.h}] /Resources << /XObject << /Im0 ${p + 1} 0 R >> >> /Contents ${p + 2} 0 R >>`),
    );
    object(p + 1, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${image.w} /Height ${image.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
      push(jpeg);
      push("\nendstream");
    });
    const content = `q ${page.w} 0 0 ${page.h} 0 0 cm /Im0 Do Q`;
    object(p + 2, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  });
  const count = pageNo(jpegs.length);
  const xref = length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) push(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}
