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
