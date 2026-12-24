import { offlineUrl } from "./img";
import type { Page } from "./nh-schema";

/** Part of a page, in fractions of its width and height. */
export type Rect = { x: number; y: number; w: number; h: number };
export const WHOLE: Rect = { x: 0, y: 0, w: 1, h: 1 };

// Strict: a pale sky at the edge is art, not margin.
const LIGHT = 235;
const DARK = 20;

/** The page without its blank margins, from its grey values; null when none are worth trimming. */
export function scan(gray: Uint8Array, w: number, h: number): Rect | null {
  let [t, b, l, r] = [0, h, 0, w];
  /** Whether every pixel from `from` to `to` is light, or every one dark. */
  const blank = (from: number, to: number, step: number) => {
    let light = true;
    let dark = true;
    for (let i = from; i < to && (light || dark); i += step) {
      light &&= gray[i]! >= LIGHT;
      dark &&= gray[i]! <= DARK;
    }
    return light || dark;
  };
  const row = (y: number) => blank(y * w, (y + 1) * w, 1);
  const col = (x: number) => blank(t * w + x, b * w + x, w);
  while (t < b && row(t)) t++;
  while (t < b && row(b - 1)) b--;
  if (t >= b) return null;
  while (l < r && col(l)) l++;
  while (l < r && col(r - 1)) r--;
  if (l >= r) return null;
  const side = (px: number, of: number) => (px < of * 0.02 ? 0 : Math.min(px / of, 0.2));
  const [left, top, right, bottom] = [side(l, w), side(t, h), side(w - r, w), side(h - b, h)];
  if (!left && !top && !right && !bottom) return null;
  return { x: left, y: top, w: 1 - left - right, h: 1 - top - bottom };
}

/**
 * Scans a page's thumbnail: 400px wide is enough to see margins, at a tenth of the page's size.
 * It comes through the /img proxy, since the CDN's own images can't be read. Null when it can't be.
 */
export async function scanPage(page: Page): Promise<Rect | null> {
  try {
    const res = await fetch(offlineUrl("t", page.thumbnail));
    if (!res.ok) return null;
    const bmp = await createImageBitmap(await res.blob());
    const { width, height } = bmp;
    const ctx = new OffscreenCanvas(width, height).getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    const { data } = ctx.getImageData(0, 0, width, height);
    const gray = new Uint8Array(width * height);
    for (let i = 0; i < gray.length; i++)
      gray[i] = 0.3 * data[i * 4]! + 0.59 * data[i * 4 + 1]! + 0.11 * data[i * 4 + 2]!;
    return scan(gray, width, height);
  } catch {
    return null;
  }
}
