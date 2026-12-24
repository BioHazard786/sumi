import { toast } from "@/components/ui/toast";
import { db, type Collection, type Entry, type Role } from "./db";
import type { ListItem } from "./nh-schema";

export const ROLES: Record<Role, string> = {
  main: "Main story",
  prequel: "Prequel",
  sequel: "Sequel",
  side: "Side story",
  alternate: "Alternate",
};
export const ROLE_LIST = Object.keys(ROLES) as Role[];
/** Keeps a share link short enough for chat apps, and opening one within nhentai's rate limit. */
export const MAX_ENTRIES = 100;
export const MAX_NAME = 60;

/** Adds a gallery where it is read: a prequel goes first, anything else last. */
export function place(entries: readonly Entry[], add: Entry): Entry[] {
  const rest = entries.filter((e) => e.item.id !== add.item.id);
  return add.role === "prequel" ? [add, ...rest] : [...rest, add];
}

export function move(entries: readonly Entry[], from: number, by: -1 | 1): Entry[] {
  const out = [...entries];
  const to = from + by;
  if (to < 0 || to >= out.length) return out;
  [out[from], out[to]] = [out[to]!, out[from]!];
  return out;
}

/** What to read after a gallery: the entries below it, without other versions of the same story. */
export const following = (c: Collection, id: number): ListItem[] => {
  const at = c.entries.findIndex((e) => e.item.id === id);
  return at < 0
    ? []
    : c.entries
        .slice(at + 1)
        .filter((e) => e.role !== "alternate")
        .map((e) => e.item);
};

// --- Sharing. The collection is the link: `1.<name>.<id><role>-<id><role>`, after the #, which
// browsers never send to a server. Ids only, so whoever opens it loads the rest from nhentai.

const LETTER: Record<Role, string> = {
  main: "m",
  prequel: "p",
  sequel: "s",
  side: "x",
  alternate: "a",
};
const FROM_LETTER = new Map(ROLE_LIST.map((r) => [LETTER[r], r]));

export type Shared = { name: string; entries: { id: number; role: Role }[] };

export function encode(c: { name: string; entries: readonly Entry[] }) {
  // Chat apps end a link at some of the characters encodeURIComponent leaves alone.
  const name = encodeURIComponent(c.name).replace(
    /[.!'()*~]/g,
    (x) => `%${x.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `1.${name}.${c.entries.map((e) => e.item.id + LETTER[e.role]).join("-")}`;
}

/** Reads a share link or bare code. Anyone can write one, so anything off gives null. */
export function decode(text: string): Shared | null {
  const m = /^1\.(.*)\.([\da-z-]+)$/s.exec(text.trim().replace(/^(?!1\.)[^#]*#/, ""));
  if (!m) return null;
  let name = m[1]!;
  try {
    name = decodeURIComponent(name);
  } catch {} // already decoded on the way here
  const entries = new Map<number, Role>();
  for (const part of m[2]!.split("-")) {
    const e = /^([1-9]\d{0,8})([a-z])$/.exec(part);
    const role = e && FROM_LETTER.get(e[2]!);
    if (!role) return null;
    entries.set(Number(e[1]), role);
  }
  if (entries.size > MAX_ENTRIES) return null;
  return {
    name: name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) || "Shared collection",
    entries: [...entries].map(([id, role]) => ({ id, role })),
  };
}

/** A gallery number, on its own or inside an nhentai or Sumi link. */
export function galleryRef(text: string): number | null {
  const m = /^#?(\d{1,9})$|\/g\/(\d{1,9})(?!\d)/.exec(text.trim());
  return m ? Number(m[1] ?? m[2]) || null : null;
}

// --- Dexie

/** `randomUUID` needs HTTPS, and Sumi may well run on plain http at home. */
export const newId = (bytes = 12) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

export async function createCollection(name: string, entries: readonly Entry[]) {
  const id = newId();
  await db.collections.add({
    id,
    name: name.trim().slice(0, MAX_NAME) || "Untitled",
    entries: entries.slice(0, MAX_ENTRIES),
    updatedAt: Date.now(),
  });
  return id;
}

/** Edits the stored entries, not a copy on screen, so two quick taps both count. */
export async function editEntries(id: string, f: (e: Entry[]) => Entry[]) {
  let full = false;
  await db.collections
    .where("id")
    .equals(id)
    .modify((c) => {
      const next = f(c.entries);
      if (next.length > MAX_ENTRIES && next.length > c.entries.length) return void (full = true);
      c.entries = next;
      c.updatedAt = Date.now();
    });
  if (full)
    toast.add({ type: "error", title: `A collection holds up to ${MAX_ENTRIES} galleries` });
  return !full;
}

/** Not an edit of the list, so the collection keeps its place among the others. */
export const setCollectionCover = (id: string, cover: number) =>
  db.collections.update(id, { cover });

export const collectionCover = (c: Collection) =>
  (c.entries.find((e) => e.item.id === c.cover) ?? c.entries[0])?.item;

export async function deleteCollection(c: Collection) {
  await db.collections.delete(c.id);
  toast.add({
    title: "Collection deleted",
    description: c.name,
    actionProps: { children: "Undo", onClick: () => void db.collections.put(c) },
  });
}
