import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// `.env` lives at the repo root, but Next only reads the app's own folder. Load the root one too.
// Variables already in the process (CI, a deploy) win over the file.
loadEnvConfig(resolve(import.meta.dirname, "../.."), process.env.NODE_ENV !== "production", undefined, true);

const builtEngine = () => `/engine/${readdirSync(resolve(import.meta.dirname, "public/engine"))[0]}/`;
const ENGINE_BASE = process.env.NODE_ENV === "production" ? builtEngine() : "/play/";

const config: NextConfig = {
  env: { ENGINE_BASE },
  // The engine (public/play) loads its scripts by relative path, so it must be served at
  // `/play/` with the slash. Next would redirect that to `/play`; turn that redirect off. `proxy.ts` redirects the other way.
  skipTrailingSlashRedirect: true,
  // @hbm/spec, @hbm/db and @hbm/storage are TypeScript source in workspace packages.
  transpilePackages: ["@hbm/spec", "@hbm/db", "@hbm/storage"],
  // Workspace packages live above apps/web.
  turbopack: { root: resolve(import.meta.dirname, "../..") },
  async rewrites() {
    return {
      beforeFiles: [{ source: "/play/", destination: `${ENGINE_BASE}index.html` }],
      afterFiles: [],
      fallback: [{ source: "/engine/:replacedVersion/:path*", destination: `${ENGINE_BASE}:path*` }],
    };
  },
  async headers() {
    if (ENGINE_BASE === "/play/") return [];
    return [{ source: `${ENGINE_BASE}:path*`, headers: [{ key: "cache-control", value: "public, max-age=31536000, immutable" }] }];
  },
};

export default config;
