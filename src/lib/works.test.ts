import { expect, test } from "bun:test";
import type { ListItem } from "./nh-schema";
import { groupWorks, nextPart, relatives, sameWork, workIndex } from "./works";

const EN = 12227;
const JA = 6346;
const g = (id: number, english_title: string, num_pages = 30, tag_ids = [JA]): ListItem => ({
  id,
  media_id: "1",
  english_title,
  thumbnail: "t",
  num_pages,
  num_favorites: 0,
  tag_ids,
});

test("translations are one work; parts, editions and other makers are not", () => {
  const a = g(1, "(C1) [Circle (Ann)] Mori");
  expect(sameWork(a, g(2, "[Circle (Ann)] Mori | Forest [English]", 31))).toBe(true);
  expect(sameWork(a, g(3, "[Circle (Ann)] Mori 2"))).toBe(false);
  expect(sameWork(a, g(4, "[Circle (Ann)] Mori", 90))).toBe(false);
  expect(sameWork(a, g(5, "[Other (Bob)] Mori"))).toBe(false);
  expect(sameWork(g(6, "[C] Mori (Zenpen)"), g(7, "[C] Mori (Kouhen)"))).toBe(false);
  expect(
    sameWork(
      { ...a, japanese_title: "[C] 森" },
      { ...g(8, "[Ann] Mori"), japanese_title: "[C] 杜" },
    ),
  ).toBe(false);
});

test("grouping keeps the order and leads with the preferred language", () => {
  const items = [g(1, "[C] Mori"), g(2, "[C] Umi"), g(3, "[C] Mori [English]", 30, [EN])];
  const by = (lang: "" | "english") =>
    groupWorks(items, lang).map((w) => [w.item.id, w.versions.length]);
  expect(by("english")).toEqual([
    [3, 2],
    [2, 1],
  ]);
  expect(by("")).toEqual([
    [1, 2],
    [2, 1],
  ]);
  expect(workIndex(items.map((item) => ({ item })))(items[0]!).map((r) => r.item.id)).toEqual([
    1, 3,
  ]);
});

test("a gallery's relatives: versions, series in order, and the rest", () => {
  const self = g(10, "[C] Mori 2");
  const uploads = [
    g(20, "[C] Umi"),
    g(14, "[C] Mori 4"),
    g(13, "[C] Mori 3 [English]", 30, [EN]),
    g(12, "[C] Mori 3"),
    g(11, "[C] Mori 2 [English]", 30, [EN]),
    self,
    g(9, "[C] Mori"),
  ];
  const r = relatives(self, uploads, "english");
  expect(r.versions.map((i) => i.id)).toEqual([11]);
  // The gallery you're on stands for its own part, even when a preferred version exists.
  expect(r.series.map((i) => i.id)).toEqual([9, 10, 13, 14]);
  expect(r.more.map((i) => i.id)).toEqual([20]);
  expect(nextPart(self, r.series)?.id).toBe(13);
  expect(nextPart(uploads[1]!, r.series)).toBeUndefined();
  expect(relatives(uploads[0]!, uploads, "").series).toEqual([]);
});

test("after a bundle comes the first part it doesn't hold", () => {
  const self = g(1, "[C] Mori 1-3");
  const r = relatives(self, [g(2, "[C] Mori 2"), g(4, "[C] Mori 4")], "");
  expect(nextPart(self, r.series)?.id).toBe(4);
  // The other way round: a bundle continues part 1, but part 2 itself is the better match.
  const one = g(5, "[C] Mori");
  expect(nextPart(one, [one, self, g(4, "[C] Mori 4")])?.id).toBe(1);
  expect(nextPart(one, [one, self, g(2, "[C] Mori 2")])?.id).toBe(2);
});
