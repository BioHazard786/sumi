import { offlineUrl } from "./img";
import type { Page } from "./nh-schema";

/** Part of a page, in fractions of its width and height. */
export type Rect = { x: number; y: number; w: number; h: number };
export const WHOLE: Rect = { x: 0, y: 0, w: 1, h: 1 };

/** Panels as they were cut apart: rows are stacked, cols sit side by side. */
export type Cut = Rect | { split: "rows" | "cols"; parts: Cut[] };
/** `crop` leaves out blank margins; null when there are none worth trimming. */
export type Scan = { crop: Rect | null; cuts: Cut };

/** A line across the page: its position at one edge and at the other. Slanted when they differ. */
type Line = readonly [number, number];
/** The space between four lines: top and bottom run across, left and right run down. */
type Region = { t: Line; b: Line; l: Line; r: Line };
type Tones = { light: number; dark: number };

const GUTTER: Tones = { light: 200, dark: 50 };
// Stricter: a pale sky at the edge is art, not margin.
const MARGIN: Tones = { light: 235, dark: 20 };

const shift = ([a, b]: Line, by: number): Line => [a + by, b + by];

/**
 * How gutters are looked for, surest first; a later way only cuts what the earlier ones left whole,
 * and only while that is at least `from` of the page: smaller pieces fill a screen well enough.
 */
const SLANTS = Array.from({ length: 20 }, (_, i) => (i + 1) / 100).flatMap((s) => [s, -s]);
const WAYS = [
  { slants: [0], miss: 0, thick: 0.005, least: 0.05, from: 0 },
  // Art or a speech bubble reaches over the gutter.
  { slants: [0], miss: 0.04, thick: 0.01, least: 0.12, from: 0.3 },
  { slants: SLANTS, miss: 0.03, thick: 0.01, least: 0.12, from: 0.3 },
];

/**
 * Finds a page's margins and panels from its grey values. Panels are cut along gutters that cross
 * the whole region, again and again. Gutters may slant, or have a little art lying over them.
 */
export function scan(gray: Uint8Array, w: number, h: number): Scan {
  /**
   * Whether a line within a region is blank: +1 light, -1 dark, 0 neither. Up to `miss` of it may
   * be covered, but not at its ends: something there is the frame of a panel that is empty inside.
   */
  const probe = (g: Region, row: boolean, [p, q]: Line, tones: Tones, miss = 0, inside = false) => {
    const [len, across] = row ? [w, h] : [h, w];
    const [from, to, near, far] = row ? [g.l, g.r, g.t, g.b] : [g.t, g.b, g.l, g.r];
    const allowed = miss * len;
    const edge = len * 0.02;
    let notLight = 0;
    let notDark = 0;
    const first = Math.max(0, Math.floor(Math.min(from[0], from[1])));
    const last = Math.min(len, Math.ceil(Math.max(to[0], to[1])));
    for (let i = first; i < last; i++) {
      const at = Math.round(p + ((q - p) * i) / len);
      const start = from[0] + ((from[1] - from[0]) * at) / across;
      const end = to[0] + ((to[1] - to[0]) * at) / across;
      if (i < start || i >= end) continue;
      if (
        at < 0 ||
        at >= across ||
        at < Math.round(near[0] + ((near[1] - near[0]) * i) / len) ||
        at >= Math.round(far[0] + ((far[1] - far[0]) * i) / len)
      ) {
        if (inside) return 0;
        continue;
      }
      const v = gray[row ? at * w + i : i * w + at]!;
      const cost = i - start < edge || end - i <= edge ? Infinity : 1;
      if (v < tones.light) notLight += cost;
      if (v > tones.dark) notDark += cost;
      if (notLight > allowed && notDark > allowed) return 0;
    }
    return notLight <= allowed ? 1 : -1;
  };

  /** The region without the blank lines around it, or null when nothing is left. */
  const tighten = (region: Region, tones: Tones): Region | null => {
    const g = { ...region };
    const blank = (row: boolean, line: Line) => probe(g, row, line, tones) !== 0;
    const open = (a: Line, b: Line) => a[0] < b[0] || a[1] < b[1];
    while (open(g.t, g.b) && blank(true, g.t)) g.t = shift(g.t, 1);
    while (open(g.t, g.b) && blank(true, shift(g.b, -1))) g.b = shift(g.b, -1);
    if (!open(g.t, g.b)) return null;
    while (open(g.l, g.r) && blank(false, g.l)) g.l = shift(g.l, 1);
    while (open(g.l, g.r) && blank(false, shift(g.r, -1))) g.r = shift(g.r, -1);
    return open(g.l, g.r) ? g : null;
  };

  /** The upright box around a region, in fractions of the page. */
  const box = ({ t, b, l, r }: Region): Rect => {
    const [left, right] = [Math.max(0, Math.min(...l)), Math.min(w, Math.max(...r))];
    const y = (e: Line, x: number) => e[0] + ((e[1] - e[0]) * x) / w;
    const top = Math.max(0, Math.min(y(t, left), y(t, right)));
    const bottom = Math.min(h, Math.max(y(b, left), y(b, right)));
    return { x: left / w, y: top / h, w: (right - left) / w, h: (bottom - top) / h };
  };

  // Too small to be a panel of its own: a page number, a caption, a stray bubble.
  const small = (g: Region | null, least: number) => {
    if (!g) return true;
    const r = box(g);
    return r.w < Math.max(least, 0.08) || r.h < least || r.w * r.h < 0.015;
  };

  /** Splits a region along its gutters into pieces that hold a panel each; small ones join a neighbour. */
  const pieces = (g: Region, row: boolean, slant: number, way: (typeof WAYS)[number]) => {
    const lean = slant * (row ? h : w);
    const line = (c: number): Line => [c - lean / 2, c + lean / 2];
    const [near, far] = row ? [g.t, g.b] : [g.l, g.r];
    const from = Math.floor(Math.min(...near));
    const to = Math.ceil(Math.max(...far));
    const part = (s: number, e: number) => {
      const a = s === from ? near : line(s);
      const b = e === to ? far : line(e);
      return tighten(row ? { ...g, t: a, b } : { ...g, l: a, r: b }, GUTTER);
    };
    const kindAt = (c: number) => probe(g, row, line(c), GUTTER, way.miss, true);
    // Most slants cut nothing. A gutter this wide can't hide between lines a few pixels apart.
    const stride = Math.max(1, Math.floor(w * way.thick) - 1);
    let any = false;
    for (let c = from; c < to && !any; c += stride) any = kindAt(c) !== 0;
    if (!any) return { parts: [], gutter: 0 };

    const spans: [number, number][] = [];
    let gutter = 0;
    let start = from;
    for (let i = from; i < to;) {
      const kind = kindAt(i);
      let end = i + 1;
      while (kind && end < to && kindAt(end) === kind) end++;
      // A dark line this thin is a panel's border, not a gutter.
      if (kind && end - i >= w * (kind > 0 ? way.thick : 0.012)) {
        if (i > start) spans.push([start, i]);
        start = end;
        gutter += end - i;
      }
      i = end;
    }
    if (start < to) spans.push([start, to]);
    for (let i = 0; spans.length > 1 && i < spans.length;) {
      if (!small(part(...spans[i]!), way.least)) {
        i++;
        continue;
      }
      const before = i > 0 ? spans[i]![0] - spans[i - 1]![1] : Infinity;
      const next = i < spans.length - 1 ? spans[i + 1]![0] - spans[i]![1] : Infinity;
      const j = before <= next ? i - 1 : i;
      spans.splice(j, 2, [spans[j]![0], spans[j + 1]![1]]);
      i = j;
    }
    const parts = spans.length > 1 ? spans.map((s) => part(...s)).filter((p) => p !== null) : [];
    return { parts, gutter };
  };

  const cut = (g: Region, ways = WAYS, depth = 0): Cut => {
    const whole = box(g);
    if (depth < 6)
      for (const way of ways) {
        if (whole.w * whole.h < way.from) break;
        for (const row of [true, false]) {
          // Of all slants that cut, the one that runs along the gutter finds it widest.
          let best = { parts: [] as Region[], gutter: 0 };
          for (const slant of way.slants) {
            const p = pieces(g, row, slant, way);
            if (p.parts.length > 1 && p.gutter > best.gutter) best = p;
          }
          if (best.parts.length)
            return {
              split: row ? "rows" : "cols",
              parts: best.parts.map((p) => cut(p, ways, depth + 1)),
            };
        }
      }
    return whole;
  };

  const page: Region = { t: [0, 0], b: [h, h], l: [0, 0], r: [w, w] };
  const inner = tighten(page, MARGIN);
  let crop: Rect | null = null;
  if (inner) {
    const side = (px: number, of: number) => (px < of * 0.02 ? 0 : Math.min(px / of, 0.2));
    const [l, t] = [side(inner.l[0], w), side(inner.t[0], h)];
    const [r, b] = [side(w - inner.r[0], w), side(h - inner.b[0], h)];
    if (l || t || r || b) crop = { x: l, y: t, w: 1 - l - r, h: 1 - t - b };
  }
  const content = tighten(page, GUTTER);
  if (!content) return { crop, cuts: WHOLE };
  const cuts = cut(content);
  // Looser ways can shred a busy page; what the sure one found is better than nothing.
  return { crop, cuts: panels(cuts, "ltr").length ? cuts : cut(content, WAYS.slice(0, 1)) };
}

/** Panels in reading order. Empty when the page is better read whole. */
export function panels(cuts: Cut, dir: "ltr" | "rtl"): Rect[] {
  const flat = (c: Cut): Rect[] => {
    if (!("split" in c)) return [c];
    const parts = c.split === "cols" && dir === "rtl" ? [...c.parts].reverse() : c.parts;
    return parts.flatMap(flat);
  };
  const out = flat(cuts);
  // Many pieces, or pieces that leave most of the page out, are a page of text and not panels.
  const covered = out.reduce((sum, r) => sum + r.w * r.h, 0);
  return out.length > 1 && out.length <= 12 && covered >= 0.4 ? out : [];
}

/**
 * Scans a page's thumbnail: 400px wide is enough to see gutters, at a tenth of the page's size.
 * It comes through the /img proxy, since the CDN's own images can't be read. Null when it can't be.
 */
export async function scanPage(page: Page): Promise<Scan | null> {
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

/** Where to put a page of `page` px so that `r` fills the view: at most 3x the whole-page size. */
export function frame(
  r: Rect,
  page: { width: number; height: number },
  view: { width: number; height: number },
) {
  const fit = (q: Rect) =>
    Math.min(view.width / (q.w * page.width), view.height / (q.h * page.height));
  const scale = Math.min(fit(r), 3 * fit(WHOLE));
  return {
    scale,
    x: view.width / 2 - (r.x + r.w / 2) * page.width * scale,
    y: view.height / 2 - (r.y + r.h / 2) * page.height * scale,
  };
}
