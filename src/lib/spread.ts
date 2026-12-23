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
