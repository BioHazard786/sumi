import { expect, test } from "bun:test";
import { imgUrl, nextServer, offlineUrl, setServers, thumbUrl, upstreamUrl } from "./img";

const s = { i: ["https://i1.x", "https://i2.x"], t: ["https://t1.x"] };

test("maps i and t to their own server lists, the same server for the same path", () => {
  expect(upstreamUrl(s, "i", "galleries/9/1.jpg")).toMatch(
    /^https:\/\/i[12]\.x\/galleries\/9\/1\.jpg$/,
  );
  expect(upstreamUrl(s, "i", "galleries/9/1.jpg")).toBe(upstreamUrl(s, "i", "galleries/9/1.jpg"));
  expect(upstreamUrl(s, "t", "galleries/9/1t.jpg")).toBe("https://t1.x/galleries/9/1t.jpg");
});

test("rejects other kinds, traversal and non-gallery paths", () => {
  expect(upstreamUrl(s, "x", "galleries/9/1.jpg")).toBeNull();
  expect(upstreamUrl(s, "i", "galleries/../etc/passwd")).toBeNull();
  expect(upstreamUrl(s, "i", "galleries/9/1.jpg?x=1")).toBeNull();
  expect(upstreamUrl(s, "i", "//evil.com/a")).toBeNull();
  expect(upstreamUrl(s, "i", "avatars/1.jpg")).toBeNull();
});

test("the browser and the proxy pick the same server for a path", () => {
  setServers(s);
  const [, , kind, ...rest] = offlineUrl("i", "galleries/9/1.jpg").split("/");
  expect(upstreamUrl(s, kind, rest.join("/"))).toBe(imgUrl("galleries/9/1.jpg"));
  expect(thumbUrl("galleries/9/1t.jpg")).toBe("https://t1.x/galleries/9/1t.jpg");
});

test("a retry moves on to the next server and comes back around", () => {
  setServers(s);
  const at = (n: number) => imgUrl("galleries/9/1.jpg", n);
  expect(at(1)).not.toBe(at(0));
  expect(at(2)).toBe(at(0));
});

test("a failed image moves to the next server of its own kind", () => {
  setServers({ i: ["https://i1.x"], t: ["https://t1.x", "https://t2.x"] });
  expect(nextServer("https://t1.x/galleries/9/1t.jpg")).toBe("https://t2.x/galleries/9/1t.jpg");
  expect(nextServer("https://t2.x/galleries/9/1t.jpg")).toBe("https://t1.x/galleries/9/1t.jpg");
  expect(nextServer("https://elsewhere.x/a.jpg")).toBeNull();
  setServers(s);
});
