import { expect, test } from "bun:test";
import { onlineManager } from "@tanstack/react-query";
import { getContext } from "@/integrations/tanstack-query/root-provider";
import { db } from "./db";
import { galleryQuery } from "./queries";

test("a downloaded gallery opens while the browser is offline", async () => {
  const gallery = { id: 42, pages: [] } as never;
  await db.later.put({ id: 42, item: {} as never, gallery, offline: 1, addedAt: 1 });
  onlineManager.setOnline(false);
  try {
    const { queryClient } = getContext();
    const opened = queryClient.fetchQuery(galleryQuery(42));
    // A paused query never settles.
    expect(await Promise.race([opened, Bun.sleep(500)])).toEqual(gallery);
  } finally {
    onlineManager.setOnline(true);
    await db.later.clear();
  }
});
