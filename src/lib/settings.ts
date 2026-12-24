import { useLiveQuery } from "dexie-react-hooks";
import { db } from "./db";
import type { Sort, Tag, TitleLang } from "./nh-schema";

export const DEFAULTS = {
  apiKey: "",
  titleLang: "english" as TitleLang,
  /** Leads a work that exists in several languages, and narrows For you. "" is no preference. */
  preferLang: "english" as "" | "english" | "japanese" | "chinese",
  mode: "vertical" as "vertical" | "single" | "double",
  dir: "ltr" as "ltr" | "rtl",
  /** Cuts blank margins off pages. */
  trim: true,
  fit: "width" as "width" | "height" | "original",
  coverAlone: true,
  /** Reader backdrop. */
  bg: "black" as "black" | "gray" | "white",
  /** Reader: black, and no controls until it is turned off again. */
  lightsOff: false,
  /** Vertical: a gap between pages instead of one seamless strip. */
  gap: false,
  /** Paged: the outer thirds of the screen turn pages; off, any tap shows the toolbar. */
  tapZones: true,
  /** Autoplay: seconds per page when paged, pixels per second when vertical. */
  autoSeconds: 6,
  autoSpeed: 60,
  /** Recent /search queries, newest first. */
  recent: [] as string[],
  /** Galleries carrying any of these tags are hidden or blurred outside your own lists. */
  blacklist: [] as Tag[],
  blacklistMode: "hide" as "hide" | "blur",
  /** Search: leave out galleries you've finished. */
  hideRead: false,
  /** Reader: darkens the pages (0 to 0.75), and a warm sepia tone. */
  dim: 0,
  sepia: false,
  /** Privacy: blur gallery covers and page thumbnails, either until hovered or always. */
  coverBlur: "off" as "off" | "hover" | "always",
  /** Join the library of a server with a password. "Stop on this device" turns it off. */
  autoSync: true,
  /** Incognito records no history or searches. */
  incognito: false,
  /** Where the panic key (Shift+Esc) sends the tab; empty means a search engine. */
  panicUrl: "",
  /** Home "Browse" filters: sort, language and category ("" means any). */
  browseSort: "popular-today" as Sort,
  browseLang: "" as "" | "english" | "japanese" | "chinese",
  browseCat: "" as "" | "doujinshi" | "manga",
  /** /new: only uploads in this language; "" is all of them. */
  feedLang: "" as "" | "english" | "japanese" | "chinese",
  /** /new: uploads above this id are new. "Mark all seen" moves it; 0 is never visited. */
  feedSeenId: 0,
};
export type Prefs = typeof DEFAULTS;

/** What the reader remembers for each gallery; the prefs are where a new one starts. */
export type Layout = Pick<Prefs, "mode" | "dir" | "fit" | "coverAlone">;

/** Stored prefs this version knows. "guided" was a reading mode once; old data and backups still say it. */
export const known = (entries: [string, unknown][]) =>
  Object.fromEntries(
    entries
      .filter(([k]) => k in DEFAULTS)
      .map(([k, v]) => [k, k === "mode" && v === "guided" ? "single" : v]),
  ) as Partial<Prefs>;

/** Live prefs from Dexie. `ready` is false until the first read lands (defaults are returned meanwhile). */
export function usePrefsState(): { prefs: Prefs; ready: boolean } {
  const rows = useLiveQuery(() => db.settings.toArray(), []);
  const prefs = { ...DEFAULTS, ...known((rows ?? []).map((r) => [r.key, r.value])) };
  return { prefs, ready: rows !== undefined };
}

export const usePrefs = () => usePrefsState().prefs;

/** Tailwind classes for a blurred cover or thumbnail; `hover` clears on hover or focus in its `group`. */
export const blurClass = (mode: Prefs["coverBlur"]) =>
  mode === "always"
    ? "blur-xl"
    : mode === "hover"
      ? "blur-xl transition-[filter] group-hover:blur-none group-focus-within:blur-none"
      : "";

export const setPref = <K extends keyof Prefs>(key: K, value: Prefs[K]) =>
  db.settings.put({ key, value });

/** Read straight from Dexie so query functions never need a hook. */
export const getApiKey = async () => {
  const v = (await db.settings.get("apiKey"))?.value;
  return typeof v === "string" && v ? v : undefined;
};

/** Keeps the last 10 queries; one that extends or trims the newest (chips added one by one) replaces it. */
export const pushRecent = async (q: string) => {
  if ((await db.settings.get("incognito"))?.value) return;
  const cur = ((await db.settings.get("recent"))?.value as string[] | undefined) ?? [];
  const [head, ...rest] = cur;
  const same = head !== undefined && (q.startsWith(head) || head.startsWith(q));
  const next = [q, ...(same ? rest : cur).filter((r) => r !== q)].slice(0, 10);
  await setPref("recent", next);
};

/** Panic: leave for a harmless page, replacing this history entry so Back doesn't return. */
export async function panic() {
  const u = (await db.settings.get("panicUrl"))?.value;
  // http(s) only: a `javascript:` URL here would run code.
  location.replace(typeof u === "string" && /^https?:\/\//i.test(u) ? u : "https://www.google.com");
}
