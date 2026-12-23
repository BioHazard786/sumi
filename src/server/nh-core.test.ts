import { afterEach, expect, test, vi } from "bun:test";
import { z } from "zod";
import { authHeaders, nhFetch } from "./nh-core";

afterEach(() => vi.unstubAllGlobals());

test("server key wins over the browser key", () => {
  expect(authHeaders("browser", "server")).toEqual({ authorization: "Key server" });
  expect(authHeaders("browser", "")).toEqual({ authorization: "Key browser" });
  expect(authHeaders(undefined, "")).toEqual({});
});

test("schema drift throws instead of leaking into the UI", async () => {
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ nope: 1 })));
  await expect(nhFetch("/x", z.object({ id: z.number() }))).rejects.toThrow();
});

test("429 reports the retry delay", async () => {
  vi.stubGlobal(
    "fetch",
    async () => new Response("", { status: 429, headers: { "retry-after": "30" } }),
  );
  await expect(nhFetch("/x", z.unknown())).rejects.toThrow(/30s/);
});
