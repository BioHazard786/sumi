import { offlineUrl } from "./img";
import { runJob } from "./jobs";
import { canSync } from "./lists";
import type { Gallery } from "./nh-schema";
import { jpegInfo, pdfStream, type PdfImage } from "./pdf";
import { saveStream } from "./save";
import { getApiKey } from "./settings";
import { archiveFn } from "@/server/nh";

const fileName = (g: Gallery, ext: string) =>
  // The full title: a file on disk has no page around it to say who made it.
  `${g.id} - ${g.title.english ?? g.title.pretty ?? g.title.japanese ?? ""}`
    .replace(/[\\/:*?"<>|]+/g, "_")
    .slice(0, 150) + ext;

/** A page as a JPEG the PDF embeds untouched; PNG, WebP and GIF are re-encoded once, on white. */
async function asJpeg(blob: Blob): Promise<PdfImage> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const info = jpegInfo(bytes);
  if (info) return { jpeg: bytes, ...info };
  const bmp = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, bmp.width, bmp.height);
  ctx.drawImage(bmp, 0, 0);
  const out = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 });
  return {
    jpeg: new Uint8Array(await out.arrayBuffer()),
    width: bmp.width,
    height: bmp.height,
    components: 3,
  };
}

/** Pages in order through the /img proxy (the CDN sends no CORS headers), four in flight. */
async function* fromProxy(g: Gallery): AsyncGenerator<PdfImage> {
  const load = async (i: number) => {
    const res = await fetch(offlineUrl("i", g.pages[i].path));
    if (!res.ok) throw new Error(`Page ${i + 1}: ${res.status}`);
    return asJpeg(await res.blob());
  };
  const ahead = new Map<number, Promise<PdfImage>>();
  for (let i = 0; i < g.pages.length; i++) {
    for (let j = i; j < Math.min(i + 4, g.pages.length); j++) {
      if (ahead.has(j)) continue;
      const p = load(j);
      p.catch(() => {}); // surfaced when its turn comes
      ahead.set(j, p);
    }
    yield await ahead.get(i)!;
    ahead.delete(i);
  }
}

/**
 * Builds the PDF in the browser and streams it to disk as pages arrive. Page by page beats
 * nhentai's CBZ here: the archive comes over one slow connection (36 s vs 18 s on a 12 MB gallery).
 */
export const exportPdf = (g: Gallery) =>
  runJob(`pdf:${g.id}`, async (progress) => {
    let finish!: () => void;
    let fail!: (e: unknown) => void;
    const done = new Promise<void>((res, rej) => ((finish = res), (fail = rej)));
    const source = fromProxy(g);
    async function* pages() {
      try {
        let i = 0;
        for await (const page of source) {
          yield page;
          progress(++i, g.pages.length);
        }
        finish();
      } catch (e) {
        fail(e); // also when the download is cancelled
        throw e;
      } finally {
        await source.return(undefined);
      }
    }
    progress(0, g.pages.length);
    await saveStream(fileName(g, ".pdf"), pdfStream(pages()), done);
    await done;
  });

/** nhentai's own CBZ: a signed link the browser downloads natively, straight to disk. */
export async function exportCbz(id: number) {
  if (!(await canSync()))
    throw new Error("CBZ downloads need an nhentai API key. Add one in Settings.");
  const { url } = await archiveFn({ data: { id, key: await getApiKey() } });
  // An attachment response: the browser starts the download and the page stays put.
  location.assign(url);
}
