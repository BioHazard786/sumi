/** One page: JPEG bytes the PDF embeds as they are (DCTDecode), plus what its SOF marker says. */
export type PdfImage = { jpeg: Uint8Array; width: number; height: number; components: number };

/** Width, height and colour components from a JPEG's frame header, or null if it isn't a JPEG. */
export function jpegInfo(b: Uint8Array) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) {
      i++; // fill byte
      continue;
    }
    // SOF0..SOF15, minus DHT (C4), JPG (C8) and DAC (CC), which share the range.
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return {
        height: (b[i + 5] << 8) | b[i + 6],
        width: (b[i + 7] << 8) | b[i + 8],
        components: b[i + 9],
      };
    }
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}

const enc = new TextEncoder();
const pt = (px: number) => +(px * 0.75).toFixed(2); // 96 dpi pixels to PDF points

/**
 * Streams a PDF with one image per page, in order, so a whole gallery never sits in memory.
 * Objects: 1 catalog, 2 page tree (written last, once the page count is known), then for each
 * page its image, its content stream and the page itself.
 */
export function pdfStream(pages: AsyncIterable<PdfImage>): ReadableStream<Uint8Array> {
  async function* chunks() {
    const offsets: number[] = [];
    let pos = 0;
    const out = (s: string | Uint8Array) => {
      const b = typeof s === "string" ? enc.encode(s) : s;
      pos += b.length;
      return b;
    };
    yield out("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
    offsets[1] = pos;
    yield out("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    const kids: string[] = [];
    for await (const p of pages) {
      const img = 3 + kids.length * 3;
      const [w, h] = [pt(p.width), pt(p.height)];
      // Adobe writes CMYK JPEGs inverted, hence the Decode array.
      const cs =
        p.components === 1
          ? "/DeviceGray"
          : p.components === 4
            ? "/DeviceCMYK /Decode [1 0 1 0 1 0 1 0]"
            : "/DeviceRGB";
      offsets[img] = pos;
      yield out(
        `${img} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} ` +
          `/ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
      );
      yield out(p.jpeg);
      yield out("\nendstream\nendobj\n");
      const draw = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
      offsets[img + 1] = pos;
      yield out(
        `${img + 1} 0 obj\n<< /Length ${draw.length} >>\nstream\n${draw}\nendstream\nendobj\n`,
      );
      offsets[img + 2] = pos;
      yield out(
        `${img + 2} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] ` +
          `/Resources << /XObject << /I ${img} 0 R >> >> /Contents ${img + 1} 0 R >>\nendobj\n`,
      );
      kids.push(`${img + 2} 0 R`);
    }
    offsets[2] = pos;
    yield out(
      `2 0 obj\n<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>\nendobj\n`,
    );
    const xref = pos;
    const size = 3 + kids.length * 3;
    let table = `xref\n0 ${size}\n0000000000 65535 f \n`;
    for (let i = 1; i < size; i++) table += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    yield out(`${table}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  }
  const it = chunks();
  return new ReadableStream({
    async pull(c) {
      const r = await it.next();
      if (r.done) c.close();
      else c.enqueue(r.value);
    },
    cancel: (reason) => void it.throw(reason).catch(() => {}),
  });
}
