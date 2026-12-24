import { liveQuery } from "dexie";
import type { SyncBody, SyncReply } from "@/server/sync-core";
import { newId } from "./collections";
import { db, isSynced, TABLES, type Change, type TableName } from "./db";
import type { Gallery } from "./nh-schema";

// Device sync. Changes go to the outbox (lib/db.ts), from there encrypted to the server
// (server/sync.ts), and the other devices pull them. For each row, the newest change wins.

const PAGE = 200; // as in server/sync-core.ts
const MAX_CHARS = 1_000_000; // of one push: hosts cap the request body

/** Encryption is only available over HTTPS or on localhost. */
export const syncAvailable = () => typeof crypto !== "undefined" && Boolean(crypto.subtle);

/** Reads a sync link or a bare code. */
export const parseCode = (text: string) =>
  /(?:^|#sync=)([0-9a-f]{32})$/i.exec(text.trim())?.[1]!.toLowerCase() ?? null;

/** `r` missing means the row was deleted. */
type Payload = { t: TableName; k: unknown; r?: Record<string, unknown> };

const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b, 0, 16)].map((x) => x.toString(16).padStart(2, "0")).join("");
const utf8 = (s: string) => new TextEncoder().encode(s);

/** Everything the code stands for: where the rows are, and what locks them. */
async function open(code: string) {
  const { subtle } = crypto;
  const base = await subtle.importKey("raw", utf8(code), "HKDF", false, ["deriveBits"]);
  const derive = (info: string) =>
    subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: utf8(`sumi-sync ${info}`) },
      base,
      256,
    );
  const aes = await subtle.importKey("raw", await derive("data"), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  const mac = await subtle.importKey(
    "raw",
    await derive("ids"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return {
    space: hex(await derive("space")),
    /** A plain gallery id would tell the server what is read. */
    hide: async (id: string) => hex(await subtle.sign("HMAC", mac, utf8(id))),
    async lock(p: Payload) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await subtle.encrypt({ name: "AES-GCM", iv }, aes, utf8(JSON.stringify(p)));
      let s = "";
      for (const x of [iv, new Uint8Array(data)]) for (const b of x) s += String.fromCharCode(b);
      return btoa(s);
    },
    async unlock(v: string): Promise<Payload> {
      const b = Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
      const data = await subtle.decrypt(
        { name: "AES-GCM", iv: b.subarray(0, 12) },
        aes,
        b.subarray(12),
      );
      return JSON.parse(new TextDecoder().decode(data));
    },
  };
}
type Vault = Awaited<ReturnType<typeof open>>;

async function post(body: SyncBody): Promise<SyncReply> {
  const res = await fetch("/sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => {
    throw new Error("Couldn't reach the server");
  });
  if (res.status === 401) throw new Error(await res.text()); // server/gate.ts
  if (res.status === 503) throw new Error("Sync isn't set up on this server (see the README)");
  if (!res.ok) throw new Error(`Sync failed: the server answered ${res.status}`);
  return res.json();
}

/** Downloads and the reader layout suit one device, so they stay on it. */
function outgoing(t: TableName, row: Record<string, unknown>) {
  const { gallery: _g, offline: _o, layout: _l, ...rest } = row;
  return t === "later" || t === "progress" ? rest : row;
}
function incoming(t: TableName, row: Record<string, unknown>, have?: Record<string, unknown>) {
  if (t === "later") return { ...row, offline: have?.offline ?? 0, gallery: have?.gallery };
  if (t === "progress" && have?.layout) return { ...row, layout: have.layout };
  return row;
}

/** A local time on the server's clock. 0 is "older than anything" and stays so. */
const onServer = (at: number, skew: number) => (at ? Math.max(0, at + skew) : 0);

/** Writes a page of the server's rows. False when this device was unlinked meanwhile. */
async function apply(vault: Vault, code: string, reply: SyncReply, skew: number, own: Set<string>) {
  const last = reply.rows.at(-1);
  if (!last) return true;
  // Decrypted up front: an IndexedDB transaction closes while it waits for anything else.
  const rows = await Promise.all(
    reply.rows
      .filter((r) => !own.has(r.v))
      .map(async (r) => ({ at: r.at, p: await vault.unlock(r.v).catch(() => null) })),
  );
  const dropped: Gallery[] = [];
  const linked = await db.transaction("rw", [...TABLES, "outbox", "sync"], async () => {
    if ((await db.sync.get("main"))?.code !== code) return false;
    for (const { at, p } of rows) {
      if (!p || !isSynced(p.t, p.k)) continue;
      const id = JSON.stringify([p.t, p.k]);
      const mine = await db.outbox.get(id);
      if (mine && onServer(mine.at, skew) > at) continue;
      const table = db.table(p.t);
      const have = await table.get(p.k as string);
      if (p.r) await table.put(incoming(p.t, p.r, have));
      else if (have) {
        await table.delete(p.k as string);
        if (p.t === "later" && have.gallery) dropped.push(have.gallery);
      }
      // The write above noted itself as a local change; without this it would go straight back.
      await db.outbox.delete(id);
    }
    await db.sync.update("main", { seq: last.seq });
    return true;
  });
  if (dropped.length) {
    const { dropFiles } = await import("./offline");
    for (const g of dropped) await dropFiles(g);
  }
  return linked;
}

/** The oldest waiting changes with their rows, encrypted, up to the size of one push. */
async function nextPush(vault: Vault, skew: number) {
  const waiting = await db.transaction("r", [...TABLES, "outbox"], async () =>
    Promise.all(
      (await db.outbox.limit(PAGE).toArray()).map(async (change) => {
        const [t, k] = JSON.parse(change.id) as [TableName, string];
        const row = await db.table(t).get(k);
        return { change, p: { t, k, ...(row && { r: outgoing(t, row) }) } as Payload };
      }),
    ),
  );
  const changes: Change[] = [];
  const rows: SyncBody["rows"] = [];
  let size = 0;
  for (const { change, p } of waiting) {
    const v = await vault.lock(p);
    size += v.length;
    if (rows.length && size > MAX_CHARS) break;
    changes.push(change);
    rows.push({ k: await vault.hide(change.id), at: onServer(change.at, skew), v });
  }
  return { changes, rows };
}

async function run(code: string) {
  const vault = await open(code);
  const own = new Set<string>();
  let skew = 0;
  /** One request; then every page the server still has for us. */
  const trade = async (rows: SyncBody["rows"], changes: Change[]) => {
    let send = rows;
    for (;;) {
      const state = await db.sync.get("main");
      if (state?.code !== code) return false;
      const reply = await post({ space: vault.space, since: state.seq, rows: send });
      skew = reply.now - Date.now();
      if (send.length) {
        for (const r of send) own.add(r.v);
        // One that changed again while it was on its way stays, and goes out next.
        await db.transaction("rw", db.outbox, async () => {
          for (const c of changes)
            if ((await db.outbox.get(c.id))?.at === c.at) await db.outbox.delete(c.id);
        });
        send = [];
      }
      if (!(await apply(vault, code, reply, skew, own))) return false;
      if (reply.rows.length < PAGE) return true;
    }
  };
  // Pull first: what is newer elsewhere replaces what waits here, instead of being sent over.
  if (!(await trade([], []))) return;
  for (;;) {
    const { changes, rows } = await nextPush(vault, skew);
    if (!rows.length || !(await trade(rows, changes))) break;
  }
  await db.sync.update("main", { lastAt: Date.now(), error: undefined });
}

/** Sends and fetches everything new; does nothing when sync is off. Failures end up in `db.sync`. */
export async function syncNow() {
  if (!syncAvailable()) return;
  // One tab at a time, or two would send the same outbox.
  await navigator.locks.request("sumi-sync", async () => {
    const state = await db.sync.get("main");
    if (!state) return;
    try {
      await run(state.code);
    } catch (e) {
      await db.sync.update("main", { error: e instanceof Error ? e.message : String(e) });
    }
  });
}

/** Turns sync on, with a new code or another device's. What both have is merged, newest first. */
export async function link(code = newId(16)) {
  await post({ space: (await open(code)).space, since: 0, rows: [] }); // fails before anything is saved
  await db.transaction("rw", [...TABLES, "outbox", "sync"], async () => {
    await db.outbox.clear();
    for (const t of TABLES) {
      const changes: Change[] = [];
      await db.table(t).each((row, { primaryKey }) => {
        // Settings carry no time, so those already synced win over this device's.
        if (isSynced(t, primaryKey))
          changes.push({
            id: JSON.stringify([t, primaryKey]),
            at: row.updatedAt ?? row.addedAt ?? 0,
          });
      });
      await db.outbox.bulkPut(changes);
    }
    await db.sync.put({ id: "main", code, seq: 0 });
  });
  await syncNow();
}

/** This device keeps its data and stops sharing it. */
export const unlink = () => db.sync.delete("main");

/** Syncs when the app opens, comes back or goes away, and shortly after a change. */
export function startSync() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const now = () => void syncNow();
  // At most every 5 s, counted from the first change: turning pages steadily must not hold it up.
  const sub = liveQuery(() => db.outbox.count()).subscribe((n) => {
    if (n)
      timer ??= setTimeout(() => {
        timer = undefined;
        now();
      }, 5000);
  });
  now();
  document.addEventListener("visibilitychange", now);
  addEventListener("online", now);
  return () => {
    clearTimeout(timer);
    sub.unsubscribe();
    document.removeEventListener("visibilitychange", now);
    removeEventListener("online", now);
  };
}
