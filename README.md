# Sumi

**墨 · a self-hosted reader for nhentai.** Browse, search, favorite, save for later and read, with a PWA that works offline.

- **Reader:** vertical scroll, single page, or double-page spread. LTR or RTL, three fit modes, pinch and double-tap zoom, swipe, tap zones, resume where you left off. Each gallery keeps its own layout, and the screen stays on while you read. Lights off hides every control and leaves the page, its number and a progress line.
- **Trimmed margins:** blank edges are cut off, so the art is larger.
- **Clean titles:** `(C102) [Circle (Artist)] Original | Translated [English]` shows as the title, with circle and artist under it.
- **Versions and series:** translations of one work share a card, and sequels are found from their titles. nhentai links neither.
- **Collections:** link prequels, sequels, side stories and alternates by hand, in reading order. A share link carries the whole list, so nothing is stored on a server.
- **For you:** ranked in your browser from what you rate, favorite, finish and turn down.
- **New:** the latest uploads from artists, groups and tags you follow, in the language you pick. They stay new until you read them or mark them seen.
- **Up next:** after the last page comes the next part, then read later, then a pick for you.
- **Library:** search everything you've kept as you type, offline too. Favorites, read later and history live in your browser (IndexedDB via Dexie). With an API key, favorites also sync to your nhentai account and can be imported from it.
- **Sync:** with a [password](#password-optional) on the server, every device that enters it shares one library. Without one, "Add a device" in Settings shows a short code to type on the other. Lists, progress, blacklist and languages follow you; how you read stays on each device. There are no accounts.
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

## Password (optional)

Set `SUMI_PASSWORD` on the server and everyone has to enter it, once per device: each visit renews the login. Leave it unset and Sumi is open to anyone with the link.

| Target             | How                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------- |
| VPS / Docker       | `SUMI_PASSWORD=...` in `.env` next to `docker-compose.yml`, then `docker compose up -d`. |
| Cloudflare Workers | `bunx wrangler secret put SUMI_PASSWORD`                                                 |
| Vercel / Netlify   | Set `SUMI_PASSWORD` in the dashboard, then redeploy.                                     |

Login attempts aren't limited, so use a long one (`openssl rand -base64 18`). It is shared: to shut one person out, change it, which logs everyone out. **Everyone who has it shares one library**, because [device sync](#device-sync) links them by itself. "Stop on this device" in Settings opts one out; what was already merged stays merged. The password protects the server only. A browser that used Sumi before keeps its own library, readable offline.

## Hosting

One codebase, four targets. Nitro picks the preset on Vercel and Netlify, and `build:cf` sets Cloudflare's; elsewhere set `NITRO_PRESET`.

| Target             | How                                                                                                                                                                                                                                                       |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VPS / Docker       | `docker compose up -d` (port 3000) runs the ready-made image, `ghcr.io/biohazard786/sumi`; update with `docker compose pull && docker compose up -d`. From source: `NITRO_PRESET=bun bun run build && bun run start`. Put it behind HTTPS (Caddy, nginx). |
| Cloudflare Workers | `bun run build:cf && bunx wrangler deploy`, then `bunx wrangler secret put NHENTAI_API_KEY`. The build needs Node (Wrangler can't prerender under Bun). In Cloudflare's CI, set the build command to `bun run build:cf`.                                  |
| Netlify            | Connect the repo (build command `bun run build`). Set `NHENTAI_API_KEY` in the dashboard.                                                                                                                                                                 |
| Vercel             | Import the repo. Set `NHENTAI_API_KEY` in the dashboard.                                                                                                                                                                                                  |

Installing as an app, the service worker and device sync need HTTPS (localhost is fine).

### Device sync

Sync needs a small database on the server. Everything else works without one.

| Target           | Database                                                                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VPS / Docker     | A SQLite file at `.data/db.sqlite`. Compose keeps it in the `sumi-data` volume.                                                                                                                     |
| Cloudflare       | D1, bound as `DB` in `wrangler.jsonc`. `wrangler deploy` creates it the first time.                                                                                                                 |
| Vercel / Netlify | Neither keeps files, so use a hosted libSQL database such as [Turso](https://turso.tech). Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` before the build; they go into the private server bundle. |

How devices find each other:

- **With `SUMI_PASSWORD`:** entering the password is all it takes. The server keeps the key that locks the library, next to the library, so whoever runs the server can read it. Changing the password shuts people out without splitting your devices.
- **Without:** press "Add a device" and type the code on the other device. It works once, for ten minutes. Only your devices hold the key, so the server can't read anything, and nobody can recover the synced copy once every linked device is gone. Keep a JSON export.

## How it fits together

```
src/server/nh.ts        server functions: every nhentai call, validated with zod
src/server/sync.ts      device sync: stores encrypted rows (sync-core.ts has the SQL)
src/server/sync-link.ts how a device joins: the shared code, or a one-time offer
src/server/gate.ts      the optional password, in front of everything but static files
src/server/img.ts       image proxy for PDF export and page scans (pages themselves load from nhentai's CDN)
src/lib/db.ts           Dexie: favorites, later, progress, settings
src/lib/sync.ts         encrypts changes, sends them and pulls the other devices'
src/lib/title.ts        takes nhentai titles apart; works.ts matches versions and series with it
src/lib/foryou.ts       taste profile and ranking for For you and Up next
src/lib/scan.ts         finds the margins on a page's thumbnail
src/lib/offline.ts      offline copies in Cache Storage (sumi-offline-*, never trimmed)
src/lib/export.ts       PDF (built in the browser, src/lib/pdf.ts) and CBZ (nhentai's own archive)
src/lib/save.ts         streams a file to disk through the service worker, like StreamSaver
sw/sw.js                service worker template; vite.config.ts bakes in the precache list
src/components/reader/  vertical and paged (Embla) readers, shared zoom, side panels
```

Styling follows Koma: Bebas Neue / Space Mono, hard-edged boxes, halftone, with hot pink as the one accent.

## Known limits

- Versions and series are matched by title among the artist's newest 100 uploads. A sequel with an unrelated title, or a gallery with no artist or group tag, can't be linked.
- `src/lib/nh-schema.ts` follows the [official OpenAPI spec](https://nhentai.net/api/v2/openapi.json) and fails loudly if responses drift from it.
- Offline copies are fetched straight from the CDN, which sends no CORS headers, so they are opaque: browsers count each image as several MB of storage, and Settings shows counts rather than bytes.
- Galleries downloaded before trimming existed have none offline until downloaded again.
- Trimming fetches each page's thumbnail (about 20 KB) through your server. Turn off "Trim margins" to avoid it.
- Save as CBZ uses nhentai's archive endpoint, which needs an API key.
- PDF export reads pages through the `/img` proxy. Vercel caps a function response at 4.5 MB, so a rare huge page image can fail there.
- PDFs stream to disk only once the service worker controls the page (production, after the first load). Before that, and in Safari, the PDF is assembled in memory first.
- Sync keeps the newest change to each row. Rate a gallery on one offline device and shelve it on another, and only the later change survives. Downloads, reader layout, the API key and the other settings stay on each device.
- Anyone who can reach your server can store sync data on it. Set a [password](#password-optional) on a public one.
- IndexedDB can be evicted by the browser. Use Settings → Export now and then.
