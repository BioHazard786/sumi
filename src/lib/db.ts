import Dexie from "dexie";
import type { DBCore, EntityTable, Table } from "dexie";
import type { Gallery, ListItem, Tag } from "./nh-schema";
import type { Layout } from "./settings";

export type Fav = { id: number; item: ListItem; addedAt: number };
export type Later = {
  id: number;
  item: ListItem;
  gallery?: Gallery;
  offline: 0 | 1;
  addedAt: number;
};
export type Progress = {
  id: number;
  item: ListItem;
  page: number;
  numPages: number;
  updatedAt: number;
  /** First time the last page was reached; stays when the gallery is opened again. */
  finishedAt?: number;
  /** How this gallery is read, where that differs from the defaults. */
  layout?: Partial<Layout>;
};
/** Rows from before `finishedAt` count as finished when they stopped on the last page. */
export const isFinished = (p: Progress | undefined) =>
  !!p && (p.finishedAt !== undefined || p.page >= p.numPages);
export type Setting = { key: string; value: unknown };
/** A followed artist, group, parody or tag; `id` is the tag id. */
export type Follow = { id: number; tag: Tag; addedAt: number };
/** One saved page; the image fields are copied so /saved renders without the gallery. */
export type Bookmark = {
  id: number;
  page: number;
  path: string;
  width: number;
  height: number;
  item: ListItem;
  addedAt: number;
};
/** Personal marks on a gallery: a 1–5 rating and the shelves it sits on. */
export type Mark = {
  id: number;
  item: ListItem;
  rating: number;
  shelves: string[];
  /** Shelves this gallery was picked to be the cover of, and when: the newest pick wins. */
  covers?: Record<string, number>;
  updatedAt: number;
};

/** "Not interested" on a recommendation. */
export type Dismissed = { id: number; item: ListItem; addedAt: number };

/** What a gallery is to the others in a collection. */
export type Role = "main" | "prequel" | "sequel" | "side" | "alternate";
export type Entry = { item: ListItem; role: Role };
/** Galleries linked by hand; the entries are in reading order. */
export type Collection = {
  id: string;
  name: string;
  entries: Entry[];
  /** The gallery picked as its cover; the first one if that isn't in it (any more). */
  cover?: number;
  updatedAt: number;
};

/** A changed row that other devices haven't got yet; `id` is JSON [table, key]. */
export type Change = { id: string; at: number };
/** This device's link to the others. The one row's id is "main"; no row means sync is off. */
export type SyncState = {
  id: string;
  code: string;
  /** Everything on the server up to here is already in this browser. */
  seq: number;
  lastAt?: number;
  error?: string;
};

/** Your data: what backups hold and what syncs between devices. */
export const TABLES = [
  "favorites",
  "later",
  "progress",
  "settings",
  "follows",
  "bookmarks",
  "marks",
  "dismissed",
  "collections",
] as const;
export type TableName = (typeof TABLES)[number];

/** The other settings, the API key above all, stay on the device they were made on. */
const SHARED_SETTINGS: unknown[] = [
  "blacklist",
  "blacklistMode",
  "titleLang",
  "preferLang",
  "feedLang",
  "feedSeenId",
];
export const isSynced = (table: string, key: unknown) =>
  (TABLES as readonly string[]).includes(table) &&
  (table !== "settings" || SHARED_SETTINGS.includes(key));

/** Notes every changed key in the outbox, in the same transaction, whoever makes the change. */
const recordChanges = (core: DBCore): DBCore => ({
  ...core,
  transaction: (stores, mode, options) =>
    core.transaction(
      mode === "readwrite" && stores.some((s) => (TABLES as readonly string[]).includes(s))
        ? [...new Set([...stores, "outbox"])]
        : stores,
      mode,
      options,
    ),
  table: (name) => {
    const table = core.table(name);
    if (!(TABLES as readonly string[]).includes(name)) return table;
    const { primaryKey } = table.schema;
    return {
      ...table,
      mutate: async (req) => {
        const keys: unknown[] =
          req.type === "delete"
            ? req.keys
            : req.type === "deleteRange" // clear(): the keys are gone afterwards
              ? (
                  await table.query({
                    trans: req.trans,
                    values: false,
                    limit: Infinity,
                    query: { index: primaryKey, range: req.range },
                  })
                ).result
              : (req.keys ?? req.values.map((v) => primaryKey.extractKey!(v)));
        const res = await table.mutate(req);
        const at = Date.now();
        const values = keys
          .filter((k) => isSynced(name, k))
          .map((k): Change => ({ id: JSON.stringify([name, k]), at }));
        if (values.length)
          await core.table("outbox").mutate({ type: "put", trans: req.trans, values });
        return res;
      },
    };
  },
});

class SumiDB extends Dexie {
  favorites!: EntityTable<Fav, "id">;
  later!: EntityTable<Later, "id">;
  progress!: EntityTable<Progress, "id">;
  settings!: EntityTable<Setting, "key">;
  follows!: EntityTable<Follow, "id">;
  /** Keyed by [gallery id, page]. */
  bookmarks!: Table<Bookmark, [number, number]>;
  marks!: EntityTable<Mark, "id">;
  dismissed!: EntityTable<Dismissed, "id">;
  collections!: EntityTable<Collection, "id">;
  /** Names for the tag ids that list items carry. A cache, so it isn't in backups. */
  tags!: EntityTable<Tag, "id">;
  /** This and `sync` belong to one device, so they aren't in backups. */
  outbox!: EntityTable<Change, "id">;
  sync!: EntityTable<SyncState, "id">;

  constructor() {
    super("sumi");
    this.version(1).stores({
      favorites: "id, addedAt",
      later: "id, addedAt, offline",
      progress: "id, updatedAt",
      settings: "key",
    });
    this.version(2).stores({
      follows: "id, addedAt",
      bookmarks: "[id+page], id, addedAt",
      marks: "id, rating, *shelves, updatedAt",
    });
    this.version(3).stores({ dismissed: "id, addedAt", tags: "id" });
    this.version(4).stores({ collections: "id, updatedAt" });
    this.version(5).stores({ outbox: "id", sync: "id" });
    this.use({ stack: "dbcore", name: "outbox", create: recordChanges });
  }
}

export const db = new SumiDB();

/** Union by id; a gallery saved in both keeps the earlier `addedAt`. */
export function mergeFavs(have: Fav[], incoming: Fav[]) {
  const byId = new Map(have.map((f) => [f.id, f]));
  for (const f of incoming) {
    const cur = byId.get(f.id);
    if (!cur || f.addedAt < cur.addedAt) byId.set(f.id, f);
  }
  return [...byId.values()];
}

/** Backup as JSON. Downloaded page images live in Cache Storage and are not part of it. */
export async function exportAll() {
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) out[t] = await db.table(t).toArray();
  // Downloaded galleries keep their snapshot but must be re-downloaded on the new device.
  out.later = (out.later as Later[]).map((l) => ({ ...l, offline: 0 }));
  return JSON.stringify({ app: "sumi", version: 1, ...out });
}

export async function importAll(json: string) {
  const data = JSON.parse(json) as Record<string, unknown>;
  if (data.app !== "sumi") throw new Error("Not a Sumi backup");
  for (const t of TABLES) {
    const rows = data[t];
    if (Array.isArray(rows)) await db.table(t).bulkPut(rows);
  }
}
