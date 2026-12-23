# Sumi

**墨 · a self-hosted reader for nhentai.** Browse, search, favorite, save for later and read, with a PWA that works offline.

- **Reader:** vertical scroll, single page, or double-page spread. LTR or RTL, three fit modes, pinch zoom, swipe, tap zones, resume where you left off.
- **Clean titles:** `(C102) [Circle (Artist)] Original | Translated [English]` shows as the title, with circle and artist under it.
- **Versions and series:** translations of one work share a card, and sequels are found from their titles. nhentai links neither.
- **Collections:** link prequels, sequels, side stories and alternates by hand, in reading order. A share link carries the whole list, so nothing is stored on a server.
- **For you:** ranked in your browser from what you rate, favorite, finish and turn down.
- **New:** the latest uploads from artists, groups and tags you follow, in the language you pick. They stay new until you read them or mark them seen.
- **Up next:** after the last page comes the next part, then read later, then a pick for you.
- **Library:** search everything you've kept as you type, offline too. Favorites, read later and history live in your browser (IndexedDB via Dexie). With an API key, favorites also sync to your nhentai account and can be imported from it.
- **Offline:** "Download" on a gallery caches its pages, so it opens with no network.
- **Keyboard:** `⌘K` / `Ctrl+K` command menu (type a gallery number to open it), TanStack Hotkeys everywhere, `?` for the cheat sheet.

Data comes from the nhentai v2 API. Sumi is not affiliated with nhentai.

## Run

Requires [Bun](https://bun.sh) 1.5+ (its built-in linter, formatter, type checker and test runner replace oxlint, oxfmt, tsc and vitest).

```bash
bun install
bun run dev              # http://localhost:3000
bun run build            # production build (Nitro, .output/)
bun run start
bun lint && bun fmt --check && bun check
bun test
```

## API key (optional)

Anonymous access works. For account favorites, set a key one of two ways:

- **Server:** `NHENTAI_API_KEY=...` in the environment. The key never reaches the browser, and the Settings field is greyed out.
- **Browser:** paste it in Settings. It is stored in this browser and sent with each request.

## Hosting

One codebase, four targets. Nitro picks the preset on Vercel, Netlify and Cloudflare CI; elsewhere set `NITRO_PRESET`.

| Target             | How                                                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| VPS / Docker       | `docker compose up --build` (port 3000), or `NITRO_PRESET=bun bun run build && bun run start`. Put it behind HTTPS (Caddy, nginx). |
| Cloudflare Workers | `NITRO_PRESET=cloudflare_module bun run build && bunx wrangler deploy`, then `bunx wrangler secret put NHENTAI_API_KEY`.           |
| Netlify            | Connect the repo (build command `bun run build`). Set `NHENTAI_API_KEY` in the dashboard.                                          |
| Vercel             | Import the repo. Set `NHENTAI_API_KEY` in the dashboard.                                                                           |

Installing as an app and the service worker need HTTPS (localhost is fine).

## How it fits together

```
src/server/nh.ts        server functions: every nhentai call, validated with zod
src/server/img.ts       image proxy for PDF export only (browsing and offline load from nhentai's CDN)
src/lib/db.ts           Dexie: favorites, later, progress, settings
src/lib/title.ts        takes nhentai titles apart; works.ts matches versions and series with it
src/lib/foryou.ts       taste profile and ranking for For you and Up next
src/lib/offline.ts      offline copies in Cache Storage (sumi-offline-*, never trimmed)
src/lib/export.ts       PDF (built in the browser, src/lib/pdf.ts) and CBZ (nhentai's own archive)
src/lib/save.ts         streams a file to disk through the service worker, like StreamSaver
sw/sw.js                service worker template; vite.config.ts bakes in the precache list
src/components/reader/  vertical (TanStack Virtual) and paged (Embla + zoom) readers, panels
```

Styling follows Koma: Bebas Neue / Space Mono, hard-edged boxes, halftone, with hot pink as the one accent.

## Known limits

- Versions and series are matched by title among the artist's newest 100 uploads. A sequel with an unrelated title, or a gallery with no artist or group tag, can't be linked.
- `src/lib/nh-schema.ts` follows the [official OpenAPI spec](https://nhentai.net/api/v2/openapi.json) and fails loudly if responses drift from it.
- Offline copies are fetched straight from the CDN, which sends no CORS headers, so they are opaque: browsers count each image as several MB of storage, and Settings shows counts rather than bytes.
- Save as CBZ uses nhentai's archive endpoint, which needs an API key.
- PDF export reads pages through the `/img` proxy. Vercel caps a function response at 4.5 MB, so a rare huge page image can fail there.
- PDFs stream to disk only once the service worker controls the page (production, after the first load). Before that, and in Safari, the PDF is assembled in memory first.
- IndexedDB can be evicted by the browser. Use Settings → Export now and then.
