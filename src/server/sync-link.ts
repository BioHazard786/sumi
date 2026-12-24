import { defineHandler } from "nitro";
import { useDatabase } from "nitro/database";
import { LinkBody, linkUp } from "./sync-core";

/** How a device joins the others (lib/sync.ts): the shared code, or a one-time offer. */
export default defineHandler(async (event) => {
  const body = LinkBody.safeParse(await event.req.json().catch(() => null));
  if (!body.success) return new Response("Bad request", { status: 400 });
  try {
    const reply = await linkUp(useDatabase(), body.data, Boolean(process.env.SUMI_PASSWORD));
    return Response.json(reply, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("sync link:", e);
    return new Response("No sync database", { status: 503 });
  }
});
