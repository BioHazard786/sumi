import type { Page } from "./nh-schema";

/** Groups pages into reader slides. `double` pairs them, keeping the cover alone and wide pages whole. */
export function spreads(pages: readonly Page[], double: boolean, coverAlone = true): Page[][] {
  if (!double) return pages.map((p) => [p]);
  const out: Page[][] = [];
  let row: Page[] = [];
  const flush = () => {
    if (row.length) out.push(row);
    row = [];
  };
  pages.forEach((p, i) => {
    const wide = p.width > p.height;
    if (wide || (coverAlone && i === 0)) {
      flush();
      out.push([p]);
    } else {
      row.push(p);
      if (row.length === 2) flush();
    }
  });
  flush();
  return out;
}

/** Index of the slide that holds page number `n` (1-based). */
export const slideOf = (slides: Page[][], n: number) =>
  Math.max(
    0,
    slides.findIndex((s) => s.some((p) => p.number === n)),
  );

type Size = { width: number; height: number };

/** How large a slide's pages are side by side, all at one height, before zoom. */
export function spreadSize(
  pages: readonly Size[],
  view: Size,
  fit: "width" | "height" | "original",
): Size {
  const ratio = pages.reduce((sum, p) => sum + p.width / p.height, 0);
  const height =
    fit === "original"
      ? Math.max(...pages.map((p) => p.height))
      : fit === "width"
        ? view.width / ratio
        : Math.min(view.height, view.width / ratio);
  return { width: height * ratio, height };
}

/**
 * Vertical strip: index of the page being read, the first one reaching past the top of the screen.
 * Once the strip's end is on screen that is the last page, however short it is: on a phone a page
 * is often shorter than the screen, so it would never get to the top.
 */
export function rowInView(
  rows: readonly { index: number; end: number }[],
  offset: number,
  viewport: number,
  total: number,
) {
  if (!rows.length) return 0;
  if (viewport > 0 && offset + viewport >= total - 2) return rows.at(-1)!.index;
  return (rows.find((r) => r.end > offset + 120) ?? rows[0]!).index;
}

export type Row = { index: number; start: number; end: number };

/** The vertical strip's rows, exact before any image loads. `ratios` are height / width. */
export function stripRows(ratios: readonly number[], width: number, gap: number): Row[] {
  let y = 0;
  return ratios.map((r, index) => ({ index, start: y, end: (y += r * width + gap) }));
}

/** A height on the strip as a row and how far into it, which outlives a change of row sizes. */
export function anchorAt(rows: readonly Row[], y: number) {
  const r = rows.find((q) => q.end > y) ?? rows.at(-1)!;
  return { row: r.index, part: (y - r.start) / (r.end - r.start) };
}
export const anchorY = (rows: readonly Row[], a: ReturnType<typeof anchorAt>) => {
  const r = rows[a.row]!;
  return r.start + a.part * (r.end - r.start);
};

/** What a tap at `x` (0 to 1 across the screen) asks for: 1 forward, -1 back, 0 the toolbar. */
export function tapSide(x: number, dir: "ltr" | "rtl", zones: boolean) {
  if (!zones || (x >= 0.3 && x <= 0.7)) return 0;
  return x > 0.7 === (dir === "ltr") ? 1 : -1;
}
