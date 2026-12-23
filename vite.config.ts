import { defineConfig } from "vite";
import { devtools } from "@tanstack/devtools-vite";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

// Emits sw.js into the client bundle with the list of built assets baked in. Doing it in the bundle
// (rather than after the build) means every Nitro preset ships it from its own client output dir.
// Not vite-plugin-pwa (2.0): it ignores Vite's per-environment builds, so it globs the top-level
// build.outDir (empty) instead of the client's, fails with "Couldn't find configuration for
// precaching", and runs once per environment. Nitro's client dir differs per preset, so no fixed
// outDir works either.
function precacheSw(): Plugin {
  return {
    name: "sumi-precache-sw",
    applyToEnvironment: (env) => env.name === "client",
    generateBundle(_, bundle) {
      const urls = Object.keys(bundle)
        .filter((f) => /\.(js|css|woff2)$/.test(f))
        .map((f) => `/${f}`)
        .sort();
      const template = readFileSync("sw/sw.js", "utf-8");
      const version = createHash("sha1")
        .update(template)
        .update(urls.join())
        .digest("hex")
        .slice(0, 10);
      const source = template
        .replace("/*PRECACHE*/ []", JSON.stringify(urls))
        .replace("/*VERSION*/", version);
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    devtools(),
    // One build, four hosts: Nitro picks the preset on Vercel, Netlify and Cloudflare CI.
    // Elsewhere set NITRO_PRESET (node-server is the default, for a VPS or Docker).
    nitro({
      handlers: [{ route: "/img/**", handler: "./src/server/img.ts" }],
    }),
    tailwindcss(),
    // Lists, progress and downloads live in IndexedDB, so every route renders on the client
    // and only the shell is prerendered. Server fns and the /img proxy still run on the server.
    tanstackStart({ spa: { enabled: true } }),
    viteReact(),
    babel({ presets: [reactCompilerPreset()] }),
    precacheSw(),
  ],
});

export default config;
