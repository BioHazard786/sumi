import { expect, test } from "bun:test";
import { slideOf, spreads } from "./spread";
import type { Page } from "./nh-schema";

const pg = (number: number, w = 100, h = 150): Page => ({
  number,
  path: `galleries/1/${number}.jpg`,
  width: w,
  height: h,
  thumbnail: `galleries/1/${number}t.jpg`,
});

test("single mode is one page per slide", () => {
  expect(spreads([pg(1), pg(2)], false).map((s) => s.length)).toEqual([1, 1]);
});

test("double mode keeps the cover alone and pairs the rest", () => {
  const s = spreads(
    [1, 2, 3, 4, 5].map((n) => pg(n)),
    true,
  );
  expect(s.map((r) => r.map((p) => p.number))).toEqual([[1], [2, 3], [4, 5]]);
});

test("double mode without cover-alone pairs from page 1", () => {
  const s = spreads(
    [1, 2, 3].map((n) => pg(n)),
    true,
    false,
  );
  expect(s.map((r) => r.map((p) => p.number))).toEqual([[1, 2], [3]]);
});

test("a wide page takes its own spread and splits the pairing", () => {
  const s = spreads([pg(1), pg(2), pg(3, 300, 150), pg(4), pg(5)], true);
  expect(s.map((r) => r.map((p) => p.number))).toEqual([[1], [2], [3], [4, 5]]);
});

test("slideOf finds the slide holding a page", () => {
  const s = spreads(
    [1, 2, 3, 4].map((n) => pg(n)),
    true,
  );
  expect(slideOf(s, 3)).toBe(1);
  expect(slideOf(s, 99)).toBe(0);
});
