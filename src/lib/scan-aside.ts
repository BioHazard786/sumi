import type { Page } from "./nh-schema";
import { scanPage, type Rect } from "./scan";

let worker: Worker | null | undefined;
let last = 0;
const waiting = new Map<
  number,
  { page: Page; done: (s: Rect | null | Promise<Rect | null>) => void }
>();

function start() {
  const w = new Worker(new URL("./scan.worker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<{ id: number; scan: Rect | null }>) => {
    waiting.get(e.data.id)?.done(e.data.scan);
    waiting.delete(e.data.id);
  };
  // It couldn't load: scan here instead, a little less smoothly.
  w.onerror = () => {
    worker = null;
    for (const { page, done } of waiting.values()) done(scanPage(page));
    waiting.clear();
  };
  return w;
}

/** `scanPage` off the main thread: a busy page can take long enough to make a phone stutter. */
export function scanAside(page: Page) {
  if (worker === undefined) worker = start();
  if (!worker) return scanPage(page);
  const id = ++last;
  return new Promise<Rect | null>((done) => {
    waiting.set(id, { page, done });
    worker!.postMessage({ id, page });
  });
}
