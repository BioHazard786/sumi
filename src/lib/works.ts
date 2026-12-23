import { itemLanguage, titleInfo, type ListItem } from "./nh-schema";
import { parseTitle, plain, type Title } from "./title";

/** Preferred language, as `itemLanguage` names it in lower case; "" is no preference. */
export type Lang = "" | "english" | "japanese" | "chinese";

/** One work: the version to show first, and every version including it. */
export type Work = { item: ListItem; versions: ListItem[] };

const names = (t: Title) =>
  [t.circle, ...(t.artist?.split(/[,、]/) ?? [])].flatMap((n) => (n && plain(n)) || []);

/** Same base title by the same people: versions of one work, or parts of one series. */
function sameSeries(a: ListItem, b: ListItem) {
  const [x, y] = [titleInfo(a), titleInfo(b)];
  if (x.base.length < 2 || x.base !== y.base) return false;
  const [n, m] = [names(x), names(y)];
  // Titles are short and get reused, so two known makers must have someone in common.
  return !n.length || !m.length || n.some((v) => m.includes(v));
}

const span = (t: Title) => t.part ?? { from: 1, to: 1 };

/** The same book in another language or upload: never another part, never a much longer edition. */
export function sameWork(a: ListItem, b: ListItem) {
  if (a.id === b.id) return true;
  if (!sameSeries(a, b)) return false;
  const [p, q] = [span(titleInfo(a)), span(titleInfo(b))];
  if (p.from !== q.from || p.to !== q.to) return false;
  const longest = Math.max(a.num_pages, b.num_pages);
  // Translations add a credits page or two, which is a lot of a short book.
  if (Math.abs(a.num_pages - b.num_pages) > Math.max(2, longest * 0.1)) return false;
  return (
    !a.japanese_title ||
    !b.japanese_title ||
    parseTitle(a.japanese_title).base === parseTitle(b.japanese_title).base
  );
}

const isLang = (i: ListItem, lang: Lang) => itemLanguage(i)?.name.toLowerCase() === lang;

/** One entry per work, in the order its first version came in, led by the preferred language. */
export function groupWorks(items: readonly ListItem[], lang: Lang): Work[] {
  const out: Work[] = [];
  const byBase = new Map<string, Work[]>();
  for (const item of items) {
    const base = titleInfo(item).base;
    const near = byBase.get(base) ?? [];
    const hit = near.find((w) => sameWork(w.versions[0]!, item));
    if (hit) hit.versions.push(item);
    else {
      const w = { item, versions: [item] };
      out.push(w);
      byBase.set(base, [...near, w]);
    }
  }
  if (lang) for (const w of out) w.item = w.versions.find((v) => isLang(v, lang)) ?? w.item;
  return out;
}

/** Looks up everything in `rows` that is a version of an item, without scanning them all each time. */
export function workIndex<T extends { item: ListItem }>(rows: readonly T[]) {
  const byBase = new Map<string, T[]>();
  for (const r of rows) {
    const base = titleInfo(r.item).base;
    const l = byBase.get(base);
    if (l) l.push(r);
    else byBase.set(base, [r]);
  }
  return (item: ListItem) =>
    (byBase.get(titleInfo(item).base) ?? []).filter((r) => sameWork(r.item, item));
}

/** Splits an artist's uploads around one gallery: other versions, its series in order, the rest. */
export function relatives(self: ListItem, uploads: readonly ListItem[], lang: Lang) {
  const all = [self, ...uploads.filter((i) => i.id !== self.id)];
  const versions = all.filter((i) => i.id !== self.id && sameWork(self, i));
  const parts = new Map<string, ListItem>();
  const kin = new Set([self.id, ...versions.map((v) => v.id)]);
  for (const w of groupWorks(
    all.filter((i) => sameSeries(self, i)),
    lang,
  )) {
    const p = span(titleInfo(w.item));
    const key = `${p.from}-${p.to}`;
    const mine = w.versions.some((v) => v.id === self.id);
    // Two different editions of one part: the first (this gallery's own, or the newest) stands in.
    if (!parts.has(key)) parts.set(key, mine ? self : w.item);
    for (const v of w.versions) kin.add(v.id);
  }
  const series = [...parts.values()].sort((a, b) => {
    const [p, q] = [span(titleInfo(a)), span(titleInfo(b))];
    return p.from - q.from || p.to - q.to;
  });
  return {
    versions,
    series: series.length > 1 ? series : [],
    more: groupWorks(
      all.filter((i) => !kin.has(i.id)),
      lang,
    ).map((w) => w.item),
  };
}

/**
 * What follows this one: the nearest later part, and the smallest book that holds it. After a
 * "1-3" bundle that is 4; after part 1 it is part 2, or that bundle when 2 isn't out on its own.
 */
export function nextPart(self: ListItem, series: readonly ListItem[]) {
  const end = span(titleInfo(self)).to;
  const starts = (i: ListItem) => Math.max(span(titleInfo(i)).from, end + 1);
  return series
    .filter((i) => span(titleInfo(i)).to > end)
    .sort((a, b) => starts(a) - starts(b) || span(titleInfo(a)).to - span(titleInfo(b)).to)[0];
}
