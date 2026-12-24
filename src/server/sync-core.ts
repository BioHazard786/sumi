import type { Database } from "db0";
import { z } from "zod";

/** Rows in one push, and in one page of a pull. */
export const PAGE = 200;

// All the server ever learns: which devices belong together, when a row changed, and its size.
export const SyncBody = z.object({
  space: z.string().regex(/^[0-9a-f]{32}$/),
  since: z.number().int().min(0),
  rows: z
    .array(
      z.object({
        k: z.string().regex(/^[0-9a-f]{32}$/),
        at: z.number().int().min(0),
        v: z.string().max(500_000),
      }),
    )
    .max(PAGE),
});
export type SyncBody = z.infer<typeof SyncBody>;
export type SyncReply = { now: number; rows: { at: number; seq: number; v: string }[] };

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS sync (space TEXT NOT NULL, k TEXT NOT NULL, at INTEGER NOT NULL, seq INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY (space, k)) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS sync_seq ON sync (space, seq)",
];

// The batch is one JSON parameter because D1 allows 100 per query. Being one statement, it can't
// interleave with another device's push. `at` is capped so a fast clock can't win forever.
const PUSH = `INSERT INTO sync (space, k, at, seq, v)
SELECT ?1, j.value ->> '$.k', min(j.value ->> '$.at', ?3),
  (SELECT coalesce(max(seq), 0) FROM sync WHERE space = ?1) + 1 + j.key, j.value ->> '$.v'
FROM json_each(?2) AS j WHERE true
ON CONFLICT (space, k) DO UPDATE SET at = excluded.at, seq = excluded.seq, v = excluded.v
WHERE excluded.at > sync.at`;

const PULL = `SELECT at, seq, v FROM sync WHERE space = ? AND seq > ? ORDER BY seq LIMIT ${PAGE}`;

/** Stores the rows that are newer than what is there, then returns the next page after `since`. */
export async function exchange(
  db: Pick<Database, "exec" | "prepare">,
  { space, since, rows }: SyncBody,
): Promise<SyncReply> {
  for (const sql of SCHEMA) await db.exec(sql);
  const now = Date.now();
  if (rows.length) await db.prepare(PUSH).run(space, JSON.stringify(rows), now);
  const page = (await db.prepare(PULL).all(space, since)) as SyncReply["rows"];
  return { now, rows: page.map(({ at, seq, v }) => ({ at, seq, v })) };
}

// Linking devices. Either the server hands out one code for everybody behind its password, or a
// device leaves its own here for another to pick up, locked with the short code people type.
export const LinkBody = z.discriminatedUnion("do", [
  z.object({ do: z.literal("shared") }),
  z.object({
    do: z.literal("offer"),
    k: z.string().regex(/^[0-9a-f]{32}$/),
    v: z.string().max(1000),
  }),
  z.object({ do: z.literal("take"), k: z.string().regex(/^[0-9a-f]{32}$/) }),
]);
export type LinkBody = z.infer<typeof LinkBody>;
/** `shared`: the sync code. `take`: the locked offer. Null when there is none. */
export type LinkReply = { v: string | null };

export const OFFER_MS = 10 * 60_000;

/** `locked`: this server has a password, so whoever gets here may share one library. */
export async function linkUp(
  db: Pick<Database, "exec" | "prepare">,
  body: LinkBody,
  locked: boolean,
): Promise<LinkReply> {
  // Without a password anyone could read the shared library.
  if (body.do === "shared" && !locked) return { v: null };
  await db.exec(
    "CREATE TABLE IF NOT EXISTS sync_link (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)",
  );
  const now = Date.now();
  const read = async (sql: string, ...params: (string | number)[]) => {
    const [row] = (await db.prepare(sql).all(...params)) as { v: string }[];
    return { v: row?.v ?? null };
  };
  if (body.do === "shared") {
    // "shared" is no hex id, so `take` can't reach it.
    await db
      .prepare("INSERT OR IGNORE INTO sync_link (k, v, at) VALUES ('shared', ?, ?)")
      .run(crypto.randomUUID().replaceAll("-", ""), now);
    return read("SELECT v FROM sync_link WHERE k = 'shared'");
  }
  await db.prepare("DELETE FROM sync_link WHERE k <> 'shared' AND at <= ?").run(now - OFFER_MS);
  if (body.do === "take") return read("DELETE FROM sync_link WHERE k = ? RETURNING v", body.k);
  await db
    .prepare("INSERT OR REPLACE INTO sync_link (k, v, at) VALUES (?, ?, ?)")
    .run(body.k, body.v, now);
  return { v: null };
}
