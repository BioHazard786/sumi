import { expect, test } from "bun:test";
import { jpegInfo, pdfStream, type PdfImage } from "./pdf";

// SOI, an APP0 segment to skip, then SOF2 (progressive): 300 high, 200 wide, 3 components.
const header = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00];
const sof = [0xff, 0xc2, 0x00, 0x11, 0x08, 0x01, 0x2c, 0x00, 0xc8, 0x03, 0, 0, 0, 0, 0, 0];

test("reads size and components from the frame header, skipping other segments", () => {
  expect(jpegInfo(new Uint8Array([...header, ...sof]))).toEqual({
    width: 200,
    height: 300,
    components: 3,
  });
  expect(jpegInfo(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull(); // PNG
});

test("every xref entry and startxref point at the object they name", async () => {
  async function* pages(): AsyncGenerator<PdfImage> {
    for (const n of [1, 2]) {
      yield { jpeg: new Uint8Array(n * 10).fill(0xab), width: 200, height: 300, components: 3 };
    }
  }
  const bytes = new Uint8Array(await new Response(pdfStream(pages())).arrayBuffer());
  const text = new TextDecoder("latin1").decode(bytes);
  const startxref = Number(/startxref\n(\d+)/.exec(text)![1]);
  expect(text.slice(startxref, startxref + 4)).toBe("xref");
  const offsets = [...text.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) =>
    Number(m[1]),
  );
  expect(offsets).toHaveLength(8); // catalog, page tree, 2 pages x (image, content, page)
  offsets.forEach((o, i) => expect(text.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
  expect(text).toContain("/Count 2");
});
