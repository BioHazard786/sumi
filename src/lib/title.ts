/** A part of a series: 1 to 1 for "Part 1", 1 to 3 for a "1-3" bundle. */
export type Part = { from: number; to: number; label: string };

/** `(Event) [Circle (Artist)] Original | Translated (Parody) [Language] [Translator]`, taken apart. */
export type Title = {
  event?: string;
  circle?: string;
  artist?: string;
  /** The original title, romanised when it comes from the English field. */
  orig: string;
  translated?: string;
  /** Trailing brackets: language, translator, "Digital"… */
  notes: string[];
  part?: Part;
  /** The original title without its part, as a comparison key; parts of one series share it. */
  base: string;
};

const WORDS: [RegExp, number, string][] = [
  [/\bzenpen\b|前[編篇]|\(上\)/gi, 1, "Part 1"],
  [/\bchuu?hen\b|中[編篇]|\(中\)/gi, 1.5, "Middle part"],
  [/\bkanketsu-?hen\b|完結[編篇]/gi, 3, "Final part"],
  [/\bkouhen\b|後[編篇]|\(下\)/gi, 2, "Part 2"],
];
const RANGE = String.raw`(\d{1,3}(?:\.5)?)(?:\s*[-~+]\s*(\d{1,3}))?`;
const MARKED = new RegExp(
  String.raw`(?:\b(?:chapters?|ch|volume|vol|part|pt|episode|ep|act|sono|dai)\b\.?\s*|[#第])${RANGE}(?!\d)(?:\s*(?:wa\b|kan\b|[話巻回]))?`,
  "i",
);
const TRAILING = /(?<![\d.,])(\d{1,2}(?:\.5)?)(?:\s*[-~+]\s*(\d{1,2}))?\s*[話巻]?[\s)!?~]*$/;
const ROMAN: Record<string, number> = { ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8 };
const TRAILING_ROMAN = /\s(ii|iii|iv|vi|vii|viii)[\s)!?~]*$/i;

const numbered = (from: number, to: number): Part =>
  to > from
    ? { from, to, label: `Parts ${from}–${to}` }
    : { from, to: from, label: `Part ${from}` };

/** The part a title names, and the title without it. */
function takePart(raw: string): { part?: Part; rest: string } {
  const s = raw.normalize("NFKC");
  for (const [re, n, label] of WORDS)
    if (s.search(re) >= 0) return { part: { from: n, to: n, label }, rest: s.replace(re, " ") };
  const m = MARKED.exec(s) ?? TRAILING.exec(s);
  if (m) {
    const from = Number(m[1]);
    return { part: numbered(from, Number(m[2] ?? from)), rest: s.replace(m[0], " ") };
  }
  const r = TRAILING_ROMAN.exec(s);
  if (r) {
    const n = ROMAN[r[1]!.toLowerCase()]!;
    return { part: numbered(n, n), rest: s.slice(0, r.index) };
  }
  return { rest: s };
}

/** Letters and digits only, so case, spacing and punctuation never decide a match. */
export const plain = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

const PAIRS: Record<string, string> = { "[": "]", "(": ")", "{": "}", "【": "】" };
const OPENS: Record<string, string> = Object.fromEntries(
  Object.entries(PAIRS).map(([a, b]) => [b, a]),
);

/** The bracket group `s` starts with (nesting respected), or null. */
function leading(s: string): { inner: string; rest: string } | null {
  const close = PAIRS[s[0]!];
  if (!close) return null;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === s[0]) depth++;
    else if (s[i] === close && --depth === 0)
      return { inner: s.slice(1, i).trim(), rest: s.slice(i + 1).trim() };
  }
  return null;
}

/** The bracket group `s` ends with, or null. Never the whole string: something must be left to show. */
function trailing(s: string): { open: string; inner: string; rest: string } | null {
  const close = s.at(-1)!;
  const open = OPENS[close];
  if (!open) return null;
  let depth = 0;
  for (let i = s.length - 1; i > 0; i--) {
    if (s[i] === close) depth++;
    else if (s[i] === open && --depth === 0) {
      const rest = s.slice(0, i).trim();
      return rest ? { open, inner: s.slice(i + 1, -1).trim(), rest } : null;
    }
  }
  return null;
}

/** Drops trailing notes and one "(Parody)"; a "(Zenpen)" is part of the title and stays. */
function trimEnd(s: string, notes: string[]) {
  let parody = false;
  for (let t = trailing(s); t; t = trailing(s)) {
    if (t.open === "(") {
      if (parody || takePart(`(${t.inner})`).part) break;
      parody = true;
    } else if (t.inner) notes.unshift(t.inner);
    s = t.rest;
  }
  return s;
}

function parse(raw: string): Title {
  let s = raw.replace(/\s+/g, " ").trim();
  const out: Title = { orig: s, notes: [], base: "" };
  const event = s[0] === "(" ? leading(s) : null;
  // "(C102) [Circle] …" is an event; "(Something) else" is just how the title starts.
  if (event?.rest[0] === "[") {
    out.event = event.inner;
    s = event.rest;
  }
  const by = s[0] === "[" ? leading(s) : null;
  if (by?.rest) {
    const a = trailing(by.inner);
    out.circle = a?.open === "(" ? a.rest : by.inner;
    if (a?.open === "(") out.artist = a.inner;
    s = by.rest;
  }
  s = trimEnd(s, out.notes);
  // A leftover bracket had no partner: noise.
  const tidy = (x: string) =>
    trimEnd(x, out.notes)
      .replace(/[[\]{}【】]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const [first = "", ...more] = s.split(/\s*[|｜]\s*/);
  const translated = tidy(more.join(" | "));
  out.orig = tidy(first) || translated || raw.trim();
  if (translated && translated !== out.orig) out.translated = translated;
  const { part, rest } = takePart(out.orig);
  const base = plain(rest);
  // A title that is only a number ("12") is not part 12 of nothing.
  out.base = base || plain(out.orig);
  if (base) out.part = part ?? (out.translated ? takePart(out.translated).part : undefined);
  return out;
}

// Cards, search and matching all ask for the same titles over and over.
const cache = new Map<string, Title>();
export function parseTitle(raw: string): Title {
  let t = cache.get(raw);
  if (!t) {
    if (cache.size > 20_000) cache.clear();
    cache.set(raw, (t = parse(raw)));
  }
  return t;
}

/** The part's label, unless the shown title already says it with a number. */
export const partLabel = (t: Title, shown: string) =>
  t.part && !(/\d/.test(shown) && takePart(shown).part) ? t.part.label : undefined;
