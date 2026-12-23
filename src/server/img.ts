import { defineHandler } from "nitro";
import { upstreamUrl } from "@/lib/img";
import { USER_AGENT, cdnServers } from "./nh-core";

// Used only by PDF export (lib/export.ts); browsing loads images straight from the CDN.
// A Nitro route, not a TanStack one: in dev Nitro hands image requests (by extension or
// sec-fetch-dest) to Vite's static files unless a real Nitro route claims the path.
// shortcut: Vercel caps a function response at 4.5 MB, so a rare huge page could fail there; use the edge runtime if that happens.
export default defineHandler(async (event) => {
  const [kind, ...rest] = event.url.pathname.replace(/^\/img\//, "").split("/");
  const url = upstreamUrl(await cdnServers(), kind, rest.join("/"));
  if (!url) return new Response("Not found", { status: 404 });
  const up = await fetch(url, { headers: { "user-agent": USER_AGENT } });
  if (!up.ok || !up.body)
    return new Response("Upstream error", { status: up.status === 404 ? 404 : 502 });
  return new Response(up.body, {
    headers: {
      "content-type": up.headers.get("content-type") ?? "application/octet-stream",
      // Immutable per path, so browsers and the host's edge cache keep each image after its first request.
      "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable",
    },
  });
});
