import { expect, test } from "bun:test";
import { entries, matcher, sortEntries } from "./library";
import type { ListItem } from "./nh-schema";

const g = (id: number, english_title: string, num_pages: number, tag_ids: number[]): ListItem => ({
  id,
  media_id: "1",
  english_title,
  japanese_title: "[作者] 夜の森",
  thumbnail: "t",
  num_pages,
  num_favorites: 10,
  tag_ids,
});
const a = g(1, "[Circle (Ann Lee)] Yoru no Mori | Night Forest [English]", 60, [10]);
const b = g(2, "[Bob] Umi", 12, [11]);
const tags = new Map([
  [10, { id: 10, type: "tag", name: "full color", count: 1 }],
  [11, { id: 11, type: "artist", name: "bob", count: 1 }],
]);
const find = (q: string) => [a, b].filter(matcher(q, tags)).map((i) => i.id);

test("words match titles, makers and tag names, in any case", () => {
  expect(find("")).toEqual([1, 2]);
  expect(find("night")).toEqual([1]);
  expect(find("yoru FOREST")).toEqual([1]);
  expect(find('"ann lee"')).toEqual([1]);
  expect(find("color")).toEqual([1]);
  expect(find("夜の森 umi")).toEqual([2]);
});

test("the search grammar works: tags, makers, exclusions, filters", () => {
  expect(find('tag:"full color"')).toEqual([1]);
  expect(find("a:bob")).toEqual([2]);
  expect(find("a:ann")).toEqual([1]); // from the title: no tag name is known for it
  expect(find("-a:bob")).toEqual([1]);
  expect(find("-night")).toEqual([2]);
  expect(find("pages:>50")).toEqual([1]);
  expect(find("pages:<=12 favorites:>=10")).toEqual([2]);
  expect(find("uploaded:<7d")).toEqual([1, 2]);
});

test("one entry per gallery, with where it is and how far you got", () => {
  const list = entries({
    favorites: [{ item: a, addedAt: 1 }],
    later: [{ item: b, addedAt: 2 }],
    progress: [{ id: 1, item: a, page: 60, numPages: 60, updatedAt: 9 }],
    marks: [{ item: b, updatedAt: 3, rating: 4 }],
  });
  expect(list).toHaveLength(2);
  expect(list[0]).toMatchObject({ status: "finished", at: 9, rating: 0 });
  expect([...list[1]!.in]).toEqual(["later", "shelves"]);
  expect(sortEntries(list, "recent").map((e) => e.item.id)).toEqual([1, 2]);
  expect(sortEntries(list, "rating").map((e) => e.item.id)).toEqual([2, 1]);
  expect(sortEntries(list, "shortest").map((e) => e.item.id)).toEqual([2, 1]);
});
