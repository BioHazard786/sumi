import { Database } from "bun:sqlite";
import { beforeEach, expect, test } from "bun:test";
import { liveQuery } from "dexie";
import { exchange, LinkBody, linkUp, OFFER_MS, SyncBody } from "@/server/sync-core";
import { db, exportAll, TABLES } from "./db";
import { setCollectionCover } from "./collections";
import { saveProgress, setShelfCover } from "./lists";
import { isCode, join, link, offerCode, sharedCode, syncNow, takeCode, unlink } from "./sync";

const CODE = "0123456789abcdef0123456789abcdef";
const item = (id: number) => ({
  id,
  media_id: "987654",
  english_title: "Secret title",
  thumbnail: "galleries/9/thumb.jpg",
  num_pages: 30,
  num_favorites: 0,
  tag_ids: [],
});
const fav = (id: number, addedAt: number) => ({ id, item: item(id), addedAt });

// The real SQL on an in-memory database, in place of the network.
let sent = "";
let server: Database;
let locked = false;
let beforeReply: (() => Promise<unknown>) | undefined;
globalThis.fetch = (async (url: string, init: RequestInit) => {
  sent += init.body;
  const hook = beforeReply;
  beforeReply = undefined;
  await hook?.();
  const sql = {
    exec: async (q: string) => server.exec(q),
    prepare: (q: string) => {
      const s = server.prepare(q);
      return {
        all: async (...p: string[]) => s.all(...p),
        run: async (...p: string[]) => s.run(...p),
      };
    },
  };
  const conn = sql as unknown as Parameters<typeof exchange>[0];
  if (url === "/sync/link")
    return Response.json(
      await linkUp(conn, LinkBody.parse(JSON.parse(init.body as string)), locked),
    );
  return Response.json(await exchange(conn, SyncBody.parse(JSON.parse(init.body as string))));
}) as unknown as typeof fetch;
Object.defineProperty(navigator, "locks", {
  value: { request: (_: string, f: () => unknown) => f() },
  configurable: true,
});

/** Runs `f` as another device: its own data, the same server. This device's data comes back after. */
const LOCAL = [...TABLES, "outbox", "sync"];
async function wipe() {
  for (const t of TABLES) await db.table(t).clear();
  await db.outbox.clear();
  await db.sync.clear();
}
async function elsewhere(f: () => Promise<unknown>) {
  const mine = await Promise.all(LOCAL.map((t) => db.table(t).toArray()));
  await wipe();
  await link(CODE);
  await f();
  await syncNow();
  expect((await db.sync.get("main"))?.error).toBeUndefined();
  await wipe();
  for (const [i, t] of LOCAL.entries()) {
    if (t === "outbox") await db.outbox.clear(); // the restore above noted itself
    await db.table(t).bulkPut(mine[i]!);
  }
}
const outbox = async () => (await db.outbox.toArray()).map((c) => c.id).sort();

beforeEach(async () => {
  server = new Database(":memory:");
  sent = "";
  locked = false;
  await wipe();
});

test("every kind of write is noted, and private settings never are", async () => {
  await db.favorites.bulkPut([fav(1, 1), fav(2, 1)]);
  await db.favorites.where("id").equals(1).modify({ addedAt: 2 });
  await saveProgress(item(3), 2); // in a transaction that names only `progress`
  await db.settings.bulkPut([
    { key: "apiKey", value: "nhk_x" },
    { key: "mode", value: "single" },
    { key: "titleLang", value: "japanese" },
  ]);
  expect(await outbox()).toEqual([
    '["favorites",1]',
    '["favorites",2]',
    '["progress",3]',
    '["settings","titleLang"]',
  ]);
  await db.outbox.clear();
  await db.favorites.delete(2);
  await db.progress.clear();
  expect(await outbox()).toEqual(['["favorites",2]', '["progress",3]']);
});

test("lists on screen still update after every write", async () => {
  let shown: number | undefined;
  const sub = liveQuery(() => db.favorites.count()).subscribe((n) => void (shown = n));
  await db.favorites.bulkPut([fav(1, 1), fav(2, 1)]);
  await Bun.sleep(50);
  expect(shown).toBe(2);
  await db.favorites.clear();
  await Bun.sleep(50);
  expect(shown).toBe(0);
  sub.unsubscribe();
});

test("linking merges two libraries, and applied rows are not sent back", async () => {
  await db.favorites.put(fav(1, 10));
  await db.settings.put({ key: "titleLang", value: "japanese" });
  await link(CODE);
  await elsewhere(async () => {
    expect((await db.favorites.get(1))?.addedAt).toBe(10);
    await db.favorites.put(fav(2, 20));
  });
  await syncNow();
  expect(await db.favorites.toCollection().primaryKeys()).toEqual([1, 2]);
  expect(await outbox()).toEqual([]);
  // A device that joins with its own setting takes the one already synced.
  await wipe();
  await db.settings.put({ key: "titleLang", value: "english" });
  await link(CODE);
  expect((await db.settings.get("titleLang"))?.value).toBe("japanese");
});

test("nothing readable or device-only leaves", async () => {
  await db.settings.put({ key: "apiKey", value: "nhk_secret" });
  await db.favorites.put(fav(123456, 1));
  await link(CODE);
  expect(sent).not.toMatch(/123456|987654|Secret|favorites|nhk_secret/);
  expect(sent).not.toContain(CODE);
  expect(await exportAll()).not.toContain(CODE);
});

test("downloads and reader layout stay on their device", async () => {
  const gallery = { id: 1 } as never;
  await link(CODE);
  await db.later.put({ id: 1, item: item(1), gallery, offline: 1, addedAt: 1 });
  await saveProgress(item(1), 5, { mode: "single" });
  await syncNow();
  await elsewhere(async () => {
    expect(await db.later.get(1)).toMatchObject({ offline: 0 });
    expect((await db.later.get(1))?.gallery).toBeUndefined();
    expect((await db.progress.get(1))?.layout).toBeUndefined();
    await Bun.sleep(2);
    await saveProgress(item(1), 9);
    await db.later.update(1, { addedAt: 7 });
  });
  await syncNow();
  expect(await db.progress.get(1)).toMatchObject({ page: 9, layout: { mode: "single" } });
  expect(await db.later.get(1)).toMatchObject({ addedAt: 7, offline: 1, gallery });
});

test("the newest change wins on both sides, deletes included", async () => {
  await db.favorites.bulkPut([fav(1, 1), fav(2, 1)]);
  await link(CODE);
  await db.favorites.update(1, { addedAt: 100 }); // older than the other device's delete
  await Bun.sleep(2);
  await elsewhere(async () => {
    await db.favorites.bulkDelete([1, 2]);
  });
  await Bun.sleep(2);
  await db.favorites.update(2, { addedAt: 200 }); // newer than it
  await syncNow();
  expect(await db.favorites.get(1)).toBeUndefined();
  expect((await db.favorites.get(2))?.addedAt).toBe(200);
  await elsewhere(async () => {
    expect(await db.favorites.get(1)).toBeUndefined();
    expect((await db.favorites.get(2))?.addedAt).toBe(200);
  });
});

test("an edit made while its row is being sent goes out too", async () => {
  await link(CODE);
  await db.favorites.put(fav(1, 1));
  beforeReply = async () => {
    // During the pull; the next request is the push.
    beforeReply = async () => {
      await Bun.sleep(2);
      await db.favorites.update(1, { addedAt: 2 });
    };
  };
  await syncNow();
  expect(await outbox()).toEqual([]);
  await elsewhere(async () => expect((await db.favorites.get(1))?.addedAt).toBe(2));
});

test("libraries larger than one page arrive whole", async () => {
  await db.favorites.bulkPut(Array.from({ length: 450 }, (_, i) => fav(i + 1, i + 1)));
  await link(CODE);
  await elsewhere(async () => expect(await db.favorites.count()).toBe(450));
});

test("a failed sync keeps the changes; an unlinked device sends nothing", async () => {
  await link(CODE);
  await db.favorites.put(fav(1, 1));
  beforeReply = () => Promise.reject(new Error("offline"));
  await syncNow();
  expect((await db.sync.get("main"))?.error).toBeTruthy();
  expect(await outbox()).toEqual(['["favorites",1]']);
  await syncNow();
  expect((await db.sync.get("main"))?.error).toBeUndefined();
  await unlink();
  sent = "";
  await db.favorites.put(fav(2, 1));
  await syncNow();
  expect(sent).toBe("");
});

test("a short code links one device, once, and the server can't read it", async () => {
  await db.favorites.put(fav(1, 1));
  const short = await offerCode(); // starts syncing too
  const code = (await db.sync.get("main"))!.code;
  expect(isCode(short)).toBe(true);
  expect(sent).not.toContain(code);
  expect(sent).not.toContain(short);
  expect(sent).not.toContain(short.replace("-", ""));
  await wipe();
  await expect(takeCode("ZZZZ-ZZZZ")).rejects.toThrow("wrong");
  await takeCode(` ${short.toLowerCase().replace("-", " ").replaceAll("0", "o")} `);
  expect((await db.sync.get("main"))?.code).toBe(code);
  expect(await db.favorites.count()).toBe(1);
  await expect(takeCode(short)).rejects.toThrow("used");
});

test("a short code runs out", async () => {
  const short = await offerCode();
  server.run("UPDATE sync_link SET at = at - ?", [OFFER_MS]);
  await expect(takeCode(short)).rejects.toThrow("older");
});

test("only a server with a password shares a code, always the same one", async () => {
  expect(await sharedCode()).toBeNull();
  await join();
  expect(await db.sync.get("main")).toBeUndefined();
  locked = true;
  const code = await sharedCode();
  expect(code).toMatch(/^[0-9a-f]{32}$/);
  expect(await sharedCode()).toBe(code);
});

test("behind a password devices join by themselves, until told to stop", async () => {
  const tag = (id: number) => ({ id, type: "tag", name: `t${id}` });
  const ids = async () =>
    ((await db.settings.get("blacklist"))!.value as { id: number }[]).map((t) => t.id).sort();
  locked = true;
  await db.favorites.put(fav(1, 1));
  await db.settings.bulkPut([
    { key: "blacklist", value: [tag(1), tag(2)] },
    { key: "mode", value: "double" },
  ]);
  await join();
  await wipe(); // the next device
  await db.favorites.put(fav(2, 1));
  await db.settings.bulkPut([
    { key: "blacklist", value: [tag(2), tag(3)] },
    { key: "mode", value: "single" },
  ]);
  await link(CODE); // an old link of its own
  await join();
  expect((await db.sync.get("main"))?.code).toBe((await sharedCode())!);
  expect(await db.favorites.count()).toBe(2);
  expect(await ids()).toEqual([1, 2, 3]);
  expect((await db.settings.get("mode"))?.value).toBe("single");
  await unlink();
  await join(); // the next launch
  expect(await db.sync.get("main")).toBeUndefined();
  await wipe(); // the merged blacklist went out
  await join();
  expect(await ids()).toEqual([1, 2, 3]);
  expect(await db.settings.get("mode")).toBeUndefined();
});

test("picked covers reach the other devices", async () => {
  await db.marks.put({ id: 1, item: item(1), rating: 0, shelves: ["a"], updatedAt: 1 });
  await db.collections.put({ id: "c", name: "C", entries: [], updatedAt: 1 });
  await link(CODE);
  await setShelfCover(1, "a");
  await setCollectionCover("c", 7);
  await syncNow();
  await elsewhere(async () => {
    expect((await db.marks.get(1))?.covers?.a).toBeGreaterThan(0);
    expect((await db.collections.get("c"))?.cover).toBe(7);
  });
});
