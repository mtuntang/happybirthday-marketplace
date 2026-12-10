import { resolve } from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  // The engine (public/play) loads its scripts by relative path, so it must be served at
  // `/play/` with the slash. Next would redirect that to `/play`; turn that redirect off. `proxy.ts` redirects the other way.
  skipTrailingSlashRedirect: true,
  // @hbm/spec is TypeScript source in a workspace package.
  transpilePackages: ["@hbm/spec"],
  // Workspace packages live above apps/web.
  turbopack: { root: resolve(import.meta.dirname, "../..") },
  async rewrites() {
    return [{ source: "/play/", destination: "/play/index.html" }];
  },
};

export default config;
