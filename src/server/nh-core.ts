import { z, type ZodType } from "zod";
import type { Servers } from "@/lib/img";

const BASE = "https://nhentai.net/api/v2";

/** nhentai asks API clients for "AppName/version (contact or project URL)". */
export const USER_AGENT = "Sumi/0.1 (self-hosted nhentai reader)";

/** The server's key always wins; a browser-supplied key is only a fallback. */
export function authHeaders(
  clientKey?: string,
  envKey = process.env.NHENTAI_API_KEY,
): Record<string, string> {
  const key = envKey || clientKey;
  return key ? { authorization: `Key ${key}` } : {};
}

/** Fetches one v2 endpoint and validates the body, so API drift fails here and not in a component. */
export async function nhFetch<T>(
  path: string,
  schema: ZodType<T>,
  opts: { key?: string; method?: "GET" | "POST" | "DELETE"; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(BASE + path, {
    method: opts.method ?? "GET",
    headers: {
      accept: "application/json",
      "user-agent": USER_AGENT,
      ...(opts.body === undefined ? {} : { "content-type": "application/json" }),
      ...authHeaders(opts.key),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  if (res.status === 429) {
    throw new Error(`nhentai rate limit hit, retry in ${res.headers.get("retry-after") ?? 60}s`);
  }
  if (!res.ok) throw new Error(`nhentai answered ${res.status}`);
  return schema.parse(await res.json());
}

const CdnConfig = z.object({
  image_servers: z.array(z.string()),
  thumb_servers: z.array(z.string()),
});
let cdn: { at: number; servers: Promise<Servers> } | undefined;

/** GET /cdn, kept for an hour per server instance; a failed fetch is retried on the next call. */
export function cdnServers() {
  if (!cdn || Date.now() - cdn.at > 3_600_000) {
    const trim = (l: string[]) => l.map((u) => u.replace(/\/+$/, ""));
    const servers = nhFetch("/cdn", CdnConfig).then((c) => ({
      i: trim(c.image_servers),
      t: trim(c.thumb_servers),
    }));
    const entry = { at: Date.now(), servers };
    cdn = entry;
    servers.catch(() => cdn === entry && (cdn = undefined));
  }
  return cdn.servers;
}
