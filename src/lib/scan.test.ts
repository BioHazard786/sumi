import { expect, test } from "bun:test";
import { scan } from "./scan";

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
test("full-bleed and blank pages are whole and untrimmed", () => {
  for (const g of [draw(255, [0, 0, W, H]), draw(255), draw(0)]) expect(scan(g, W, H)).toBeNull();
});

test("margins are trimmed, but slivers are left and no side loses over a fifth", () => {
  expect(scan(draw(255, [40, 60, 356, 480]), W, H)).toEqual({
    x: 0.1,
    y: 0.1,
    w: 0.9,
    h: 0.8,
  });
  expect(scan(draw(255, [0, 300, W, 300]), W, H)).toEqual({ x: 0, y: 0.2, w: 1, h: 0.8 });
});
