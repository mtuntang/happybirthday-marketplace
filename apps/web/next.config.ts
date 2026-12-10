import { resolve } from "node:path";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// `.env` lives at the repo root, but Next only reads the app's own folder. Load the root one too.
// Variables already in the process (CI, a deploy) win over the file.
loadEnvConfig(resolve(import.meta.dirname, "../.."), process.env.NODE_ENV !== "production", undefined, true);

const config: NextConfig = {
  // The engine (public/play) loads its scripts by relative path, so it must be served at
  // `/play/` with the slash. Next would redirect that to `/play`; turn that redirect off. `proxy.ts` redirects the other way.
  skipTrailingSlashRedirect: true,
  // @hbm/spec, @hbm/db and @hbm/storage are TypeScript source in workspace packages.
  transpilePackages: ["@hbm/spec", "@hbm/db", "@hbm/storage"],
  // Workspace packages live above apps/web.
  turbopack: { root: resolve(import.meta.dirname, "../..") },
  async rewrites() {
    return [{ source: "/play/", destination: "/play/index.html" }];
  },
};

export default config;
