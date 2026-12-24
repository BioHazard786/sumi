import { defineHandler } from "nitro";
import { useDatabase } from "nitro/database";
import { exchange, SyncBody } from "./sync-core";

// Device sync (lib/sync.ts). Whoever knows a space id may use it: it comes from the sync code, which
// the server never sees, and the rows are encrypted with that code.
// shortcut: anyone who can reach the server can open a space; set SUMI_PASSWORD (gate.ts) before running it in public.
export default defineHandler(async (event) => {
  const body = SyncBody.safeParse(await event.req.json().catch(() => null));
  if (!body.success) return new Response("Bad request", { status: 400 });
  try {
    return Response.json(await exchange(useDatabase(), body.data));
  } catch (e) {
    console.error("sync:", e);
    return new Response("No sync database", { status: 503 });
  }
});
