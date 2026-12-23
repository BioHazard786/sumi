import { expect, test } from "bun:test";
import { addTokens, parse, serialize, splitInput } from "./query";

const round = (q: string) => serialize(parse(q));

test("round-trips what the gallery page links to", () => {
  expect(round('tag:"big breasts"')).toBe('tag:"big breasts"');
  expect(round('artist:"foo bar" -language:"chinese"')).toBe(
    'artist:"foo bar" -language:"chinese"',
  );
});

test("words, phrases, filters and negation", () => {
  expect(round('hello -world "exact phrase" -"not this"')).toBe(
    'hello -world "exact phrase" -"not this"',
  );
  expect(round("pages:>20 favorites:>=100 uploaded:<7d")).toBe(
    "pages:>20 favorites:>=100 uploaded:<7d",
  );
  expect(parse("pages:>20")[0]).toEqual({ kind: "filter", field: "pages", op: ">", value: "20" });
});

test("aliases expand, unknown fields stay words", () => {
  expect(round("a:foo -c:bar")).toBe('artist:"foo" -character:"bar"');
  expect(parse("foo:bar")).toEqual([{ kind: "word", text: "foo:bar", neg: false }]);
});

test("splitInput", () => {
  expect(splitInput("-a:foo")).toEqual({ neg: true, type: "artist", text: "foo" });
  expect(splitInput("big b")).toEqual({ neg: false, type: undefined, text: "big b" });
  expect(splitInput('tag:"big')).toEqual({ neg: false, type: "tag", text: "big" });
});

test("addTokens replaces the same chip and the same filter field", () => {
  const cur = parse('tag:"x" pages:>20');
  expect(serialize(addTokens(cur, parse('-tag:"x" pages:<5')))).toBe('-tag:"x" pages:<5');
});

test("junk and prototype keys do not become tags", () => {
  expect(round("constructor:foo")).toBe("constructor:foo");
  expect(splitInput("toString:x").type).toBeUndefined();
  expect(round('tag:"big')).toBe('tag:"big"');
  expect(parse('- tag:"" pages:>')).toEqual([]);
  expect(round('"foo bar')).toBe("foo bar");
  expect(round('"foo -bar""')).toBe('"foo -bar"');
});
