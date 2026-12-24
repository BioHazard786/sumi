import { expect, test } from "bun:test";
import { known } from "./settings";

test("guided, once a reading mode, reads as single, and its own prefs are gone", () => {
  expect(
    known([
      ["mode", "guided"],
      ["guidedDir", "rtl"],
      ["fit", "height"],
    ]),
  ).toEqual({
    mode: "single",
    fit: "height",
  });
  expect(known([["mode", "double"]])).toEqual({ mode: "double" });
});
