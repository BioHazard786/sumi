import type { Page } from "./nh-schema";
import { scanPage } from "./scan";

self.onmessage = async (e: MessageEvent<{ id: number; page: Page }>) =>
  self.postMessage({ id: e.data.id, scan: await scanPage(e.data.page) });
