import { expect, test } from "bun:test";
import { frame, panels, scan, WHOLE } from "./scan";

const W = 400;
const H = 600;
/** A page of `bg` with noisy boxes [x, y, w, h] drawn on it. */
function draw(bg: number, ...boxes: [number, number, number, number][]) {
  const g = new Uint8Array(W * H).fill(bg);
  for (const [x, y, w, h] of boxes)
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) g[j * W + i] = (i * 7 + j * 13) % 2 ? 90 : 160;
  return g;
}
const grid = [
  [20, 20, 175, 275],
  [205, 20, 175, 275],
  [20, 305, 360, 275],
] as [number, number, number, number][];
const at = (g: Uint8Array, dir: "ltr" | "rtl") =>
  panels(scan(g, W, H).cuts, dir).map((r) => [
    Math.round(r.x * W),
    Math.round(r.y * H),
    Math.round(r.w * W),
    Math.round(r.h * H),
  ]);

test("panels come in reading order, right to left within a row", () => {
  expect(at(draw(255, ...grid), "ltr")).toEqual(grid);
  expect(at(draw(255, ...grid), "rtl")).toEqual([grid[1]!, grid[0]!, grid[2]!]);
});

test("black gutters cut too", () => {
  expect(at(draw(0, ...grid), "ltr")).toEqual(grid);
});

test("a tall panel beside a stack is read as a column", () => {
  const boxes: typeof grid = [
    [20, 20, 175, 560],
    [205, 20, 175, 275],
    [205, 305, 175, 275],
  ];
  expect(at(draw(255, ...boxes), "rtl")).toEqual([boxes[1]!, boxes[2]!, boxes[0]!]);
});

test("a bordered panel that is blank inside stays in one piece", () => {
  const g = draw(255, [20, 20, 360, 275], [20, 305, 360, 275]);
  for (let y = 23; y < 292; y++) g.fill(255, y * W + 23, y * W + 377);
  expect(at(g, "ltr")).toHaveLength(2);
});

test("art lying over a gutter doesn't hide it, but a frame's own sides are no gutter", () => {
  const boxes: typeof grid = [
    [0, 0, W, 290],
    [0, 300, W, 300],
  ];
  expect(at(draw(255, ...boxes, [200, 285, 12, 20]), "ltr")).toHaveLength(2);
  // Nearly all white inside, so only its two thin sides cross each row.
  const g = draw(255, [20, 20, 360, 560]);
  for (let y = 23; y < 577; y++) g.fill(255, y * W + 23, y * W + 377);
  expect(at(g, "ltr")).toEqual([]);
});

test("slanted gutters cut, across and down", () => {
  const across = draw(255, [0, 0, W, H]);
  for (let x = 0; x < W; x++)
    for (let y = 0; y < 10; y++) across[(270 + y + Math.round(x * 0.15)) * W + x] = 255;
  const rows = at(across, "rtl");
  expect(rows).toHaveLength(2);
  expect(rows[0]![1]).toBeLessThan(rows[1]![1]);
  const down = draw(255, [0, 0, W, H]);
  for (let y = 0; y < H; y++)
    down.fill(255, y * W + 170 + Math.round(y * 0.1), y * W + 180 + Math.round(y * 0.1));
  const cols = at(down, "rtl");
  expect(cols).toHaveLength(2);
  expect(cols[0]![0]).toBeGreaterThan(cols[1]![0]); // the right one first
});

test("a small piece joins its nearest neighbour instead of going missing", () => {
  const out = at(draw(255, [20, 20, 360, 250], [20, 290, 360, 260], [190, 560, 20, 10]), "ltr");
  expect(out).toEqual([
    [20, 20, 360, 250],
    [20, 290, 360, 280],
  ]);
});

test("full-bleed and blank pages are whole and untrimmed", () => {
  for (const g of [draw(255, [0, 0, W, H]), draw(255), draw(0)]) {
    expect(scan(g, W, H).crop).toBeNull();
    expect(at(g, "ltr")).toEqual([]);
  }
});

test("margins are trimmed, but slivers are left and no side loses over a fifth", () => {
  expect(scan(draw(255, [40, 60, 356, 480]), W, H).crop).toEqual({
    x: 0.1,
    y: 0.1,
    w: 0.9,
    h: 0.8,
  });
  expect(scan(draw(255, [0, 300, W, 300]), W, H).crop).toEqual({ x: 0, y: 0.2, w: 1, h: 0.8 });
});

test("a framed panel is centred and never blown up past 3x", () => {
  const page = { width: 1000, height: 1000 };
  const view = { width: 500, height: 500 };
  expect(frame(WHOLE, page, view)).toEqual({ scale: 0.5, x: 0, y: 0 });
  expect(frame({ x: 0.5, y: 0, w: 0.5, h: 0.5 }, page, view)).toEqual({ scale: 1, x: -500, y: 0 });
  expect(frame({ x: 0, y: 0, w: 0.1, h: 0.1 }, page, view).scale).toBe(1.5);
});
