import { expect, test } from "bun:test";
import {
  anchorAt,
  anchorY,
  rowInView,
  slideOf,
  spreads,
  spreadSize,
  stripRows,
  tapSide,
} from "./spread";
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

test("a last page shorter than the screen still counts as reached", () => {
  // A phone: 800 tall, four pages of 550.
  const rows = [0, 1, 2, 3].map((index) => ({ index, end: (index + 1) * 550 }));
  expect(rowInView(rows, 0, 800, 2200)).toBe(0);
  expect(rowInView(rows, 1000, 800, 2200)).toBe(2);
  expect(rowInView(rows, 1400, 800, 2200)).toBe(3);
  expect(rowInView([], 0, 800, 0)).toBe(0);
});

test("a point on the strip stays put through zoom and trimmed pages", () => {
  const before = stripRows([1.5, 1.5, 1.5], 100, 0);
  const a = anchorAt(before, 225); // halfway down page 2
  expect(a).toEqual({ row: 1, part: 0.5 });
  expect(anchorY(stripRows([1.5, 1.5, 1.5], 200, 0), a)).toBe(450);
  expect(anchorY(stripRows([1.2, 1, 1.5], 100, 0), a)).toBe(170);
});

test("tap zones follow the reading direction", () => {
  expect([0.1, 0.5, 0.9].map((x) => tapSide(x, "ltr", true))).toEqual([-1, 0, 1]);
  expect([0.1, 0.5, 0.9].map((x) => tapSide(x, "rtl", true))).toEqual([1, 0, -1]);
  expect(tapSide(0.9, "ltr", false)).toBe(0);
});

test("a slide's pages share one height that suits the fit", () => {
  const phone = { width: 300, height: 600 };
  const one = [{ width: 1000, height: 2000 }];
  const two = [...one, { width: 500, height: 1000 }];
  expect(spreadSize(one, phone, "height")).toEqual({ width: 300, height: 600 });
  expect(spreadSize(one, { width: 900, height: 600 }, "height")).toEqual({
    width: 300,
    height: 600,
  });
  expect(spreadSize(one, { width: 900, height: 600 }, "width")).toEqual({
    width: 900,
    height: 1800,
  });
  expect(spreadSize(two, phone, "height")).toEqual({ width: 300, height: 300 });
  expect(spreadSize(two, phone, "original")).toEqual({ width: 2000, height: 2000 });
});
