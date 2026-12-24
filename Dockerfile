# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM oven/bun:1.5-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
# Bun preset here only: on Vercel, Netlify and Cloudflare Nitro still picks its own preset.
RUN NITRO_PRESET=bun bun run build && mkdir .data

# The build is self-contained (Nitro bundles its dependencies), so the runtime is just Bun.
FROM oven/bun:1.5-alpine
WORKDIR /app
COPY --from=build /app/.output ./.output
# Device sync keeps its SQLite file here; a new volume takes over this owner. Copied, not made with
# RUN, so building for another CPU needs no emulation.
COPY --from=build --chown=bun:bun /app/.data ./.data
USER bun
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s CMD ["bun", "-e", "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))"]
CMD ["bun", ".output/server/index.mjs"]
