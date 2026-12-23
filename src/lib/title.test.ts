import { expect, test } from "bun:test";
import { parseTitle, partLabel } from "./title";

test("a full title comes apart", () => {
  const t = parseTitle(
    "(C102) [Niku Ringo (Kakugari Kyoudai)] Yoru no Mori (Zenpen) | The night forest, Part 1 [English] [someone]",
  );
  expect(t).toMatchObject({
    event: "C102",
    circle: "Niku Ringo",
    artist: "Kakugari Kyoudai",
    orig: "Yoru no Mori (Zenpen)",
    translated: "The night forest, Part 1",
    notes: ["English", "someone"],
    base: "yorunomori",
  });
  expect(t.part).toMatchObject({ from: 1, to: 1 });
  // The number is already in the translated title, but not in the original one.
  expect(partLabel(t, t.translated!)).toBeUndefined();
  expect(partLabel(t, t.orig)).toBe("Part 1");
});

test("untranslated, Japanese-only and parody titles", () => {
  expect(parseTitle("[Circle] Plain Title (Some Show) [Digital]").orig).toBe("Plain Title");
  const ja = parseTitle("(C99) [サークル (作者)] 夜の森 後編 (作品) [英訳]");
  expect(ja).toMatchObject({ orig: "夜の森 後編", base: "夜の森", artist: "作者" });
  expect(ja.part?.from).toBe(2);
});

test("never empty, and stray or nested brackets don't leak", () => {
  for (const raw of ["[Only a circle]", "(C1)", "[]", "12", "[a] [b]", "[x"])
    expect(parseTitle(raw).orig).not.toBe("");
  expect(parseTitle("[A [B] (C)] Title [English").orig).toBe("Title English");
  expect(parseTitle("12").part).toBeUndefined();
});

test("parts share a base and keep their order", () => {
  const p = (s: string) => {
    const t = parseTitle(s);
    return [t.base, t.part?.from, t.part?.to];
  };
  expect(p("[C] Mori")).toEqual(["mori", undefined, undefined]);
  expect(p("[C] Mori 2")).toEqual(["mori", 2, 2]);
  expect(p("[C] Mori II")).toEqual(["mori", 2, 2]);
  expect(p("[C] Mori #3 [English]")).toEqual(["mori", 3, 3]);
  expect(p("[C] Mori Ch. 1-3")).toEqual(["mori", 1, 3]);
  expect(p("[C] Mori Vol.4")).toEqual(["mori", 4, 4]);
  expect(p("[C] Mori Kouhen")).toEqual(["mori", 2, 2]);
  expect(p("[C] 森 第5話")).toEqual(["森", 5, 5]);
  // A year is not a part.
  expect(p("[C] Mori 2023")).toEqual(["mori2023", undefined, undefined]);
});
