import { defineHandler } from "nitro";
import { upstreamUrl } from "@/lib/img";
import { USER_AGENT, cdnServers } from "./nh-core";

// For what has to read pixels: PDF export (lib/export.ts) and page scans (lib/scan.ts). Browsing loads images straight from the CDN.
// A Nitro route, not a TanStack one: in dev Nitro hands image requests (by extension or
// sec-fetch-dest) to Vite's static files unless a real Nitro route claims the path.
// shortcut: Vercel caps a function response at 4.5 MB, so a rare huge page could fail there; use the edge runtime if that happens.
export default defineHandler(async (event) => {
  const [kind, ...rest] = event.url.pathname.replace(/^\/img\//, "").split("/");
  const servers = await cdnServers();
  const path = rest.join("/");
  if (!upstreamUrl(servers, kind, path)) return new Response("Not found", { status: 404 });
  // One server being down is common, and the others hold the same files.
  let up: Response | undefined;
  for (let i = 0; i < servers[kind as "i" | "t"].length && !up?.ok; i++)
    up = await fetch(upstreamUrl(servers, kind, path, i)!, {
      headers: { "user-agent": USER_AGENT },
    }).catch(() => up);
  if (!up?.ok || !up.body)
    return new Response("Upstream error", { status: up?.status === 404 ? 404 : 502 });
  return new Response(up.body, {
    headers: {
      "content-type": up.headers.get("content-type") ?? "application/octet-stream",
      // Immutable per path, so browsers and the host's edge cache keep each image after its first request.
      "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable",
    },
  });
});
