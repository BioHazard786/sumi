import { TAG_TYPES, type TagType } from "./nh-schema";

/** One piece of an nhentai search query, https://nhentai.net/api/v2/openapi.json (GET /search). */
export type Token =
  | { kind: "tag"; type: TagType; name: string; neg: boolean }
  /** `text` is already in query form (`foo`, `"two words"`), so odd input round-trips untouched. */
  | { kind: "word"; text: string; neg: boolean }
  | { kind: "filter"; field: FilterField; op: string; value: string };

export const FILTER_FIELDS = ["pages", "favorites", "uploaded"] as const;
export type FilterField = (typeof FILTER_FIELDS)[number];

export const ALIASES: Record<string, TagType> = {
  ...Object.fromEntries(TAG_TYPES.map((t) => [t, t])),
  a: "artist",
  g: "group",
  p: "parody",
  c: "character",
  l: "language",
  cat: "category",
  t: "tag",
};

// Own keys only: a plain object lookup would turn `constructor:x` into a "tag".
const aliasOf = (f: string): TagType | undefined =>
  Object.hasOwn(ALIASES, f.toLowerCase()) ? ALIASES[f.toLowerCase()] : undefined;

const isField = (f: string): f is FilterField => (FILTER_FIELDS as readonly string[]).includes(f);

// -?  field:  "quoted" | bare
const PART = /(-?)(?:([a-z]+):)?(?:"([^"]*)"|(\S+))/gi;

export function parse(q: string): Token[] {
  const out: Token[] = [];
  for (const m of q.matchAll(PART)) {
    const [raw, dash, field = "", quoted, bare] = m;
    const neg = dash === "-";
    // A stray quote (`tag:"big`) would otherwise end up inside the name and break the query.
    const value = (quoted ?? bare).replace(/"/g, "").trim();
    if (!value || value === "-") continue;
    const type = aliasOf(field);
    if (type) {
      out.push({ kind: "tag", type, name: value, neg });
      continue;
    }
    const f = field.toLowerCase();
    const cmp = /^([<>]=?)?(\w+)$/.exec(value);
    if (isField(f) && bare !== undefined && !neg) {
      // An unfinished filter (`pages:>`) is dropped rather than sent as a word.
      if (cmp) out.push({ kind: "filter", field: f, op: cmp[1] ?? "", value: cmp[2]! });
      continue;
    }
    const text = neg ? raw.slice(1) : raw;
    out.push({ kind: "word", text: quoted === undefined ? text.replace(/"/g, "") : text, neg });
  }
  return out;
}

export function serialize(tokens: Token[]): string {
  return tokens
    .map((t) =>
      t.kind === "filter"
        ? `${t.field}:${t.op}${t.value}`
        : `${t.neg ? "-" : ""}${t.kind === "tag" ? `${t.type}:"${t.name}"` : t.text}`,
    )
    .join(" ");
}

/** Identity ignoring `neg`, so adding the opposite of an existing chip replaces it. */
export const tokenKey = (t: Token) =>
  t.kind === "tag"
    ? `${t.type}:${t.name.toLowerCase()}`
    : t.kind === "word"
      ? `w:${t.text.toLowerCase()}`
      : `f:${t.field}`;

/** Adds tokens; the same chip (either polarity) or the same filter field is replaced, not doubled. */
export function addTokens(cur: Token[], add: Token[]): Token[] {
  const keys = new Set(add.map(tokenKey));
  return [...cur.filter((t) => !keys.has(tokenKey(t))), ...add];
}

/** Splits what's being typed into the tag lookup: `-a:foo` → exclude, artists only, "foo". */
export function splitInput(raw: string): { neg: boolean; type?: TagType; text: string } {
  const s = raw.trim();
  const neg = s.startsWith("-");
  const m = /^([a-z]+):(.*)$/i.exec(neg ? s.slice(1) : s);
  const type = m ? aliasOf(m[1]!) : undefined;
  const text = (type ? m![2]! : neg ? s.slice(1) : s).replace(/"/g, "").trim();
  return { neg, type, text };
}

export function describe(t: Token): string {
  if (t.kind === "filter") return `${t.field} ${t.op || "="} ${t.value}`;
  if (t.kind === "word") return t.text;
  return t.type === "tag" ? t.name : `${t.type}: ${t.name}`;
}

const f = (field: FilterField, op: string, value: string): Token => ({
  kind: "filter",
  field,
  op,
  value,
});
export const FILTER_PRESETS: { label: string; token: Token }[] = [
  { label: "Over 20 pages", token: f("pages", ">", "20") },
  { label: "Over 50 pages", token: f("pages", ">", "50") },
  { label: "Under 20 pages", token: f("pages", "<", "20") },
  { label: "100+ favorites", token: f("favorites", ">=", "100") },
  { label: "1000+ favorites", token: f("favorites", ">=", "1000") },
  { label: "Uploaded today", token: f("uploaded", "<", "1d") },
  { label: "Uploaded this week", token: f("uploaded", "<", "7d") },
  { label: "Uploaded this month", token: f("uploaded", "<", "1m") },
];
