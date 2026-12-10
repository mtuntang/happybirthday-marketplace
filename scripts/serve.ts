// Static file server for any directory.
//   bun scripts/serve.ts [root] [port] [/prefix=dir ...]     (or SERVE_ROOT / PORT env vars)
import { extname, join, normalize, resolve, sep } from "node:path";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
};

/**
 * Serve `dir` on 127.0.0.1:`port` (0 picks a free port). `mounts` maps a URL prefix to another directory,
 * like `{ "/assets": "fixtures/assets" }`, so a path that the real app serves from a route can resolve here.
 */
export function serve(dir: string, port: number, mounts: Record<string, string> = {}) {
  const defaultRoot = resolve(dir);
  const mountList = Object.entries(mounts).map(([prefix, d]) => [prefix.replace(/\/+$/, ""), resolve(d)] as const);
  return Bun.serve({
    port,
    hostname: "127.0.0.1",
    async fetch(req) {
      let path: string;
      try {
        path = decodeURIComponent(new URL(req.url).pathname);
      } catch {
        return new Response("Bad request", { status: 400 });
      }
      // `%00` decodes to a NUL byte, which no file path can hold: the filesystem call below would throw a 500.
      if (path.includes("\0")) return new Response("Bad request", { status: 400 });
      let root = defaultRoot;
      let rel = path;
      for (const [prefix, d] of mountList) {
        if (path.startsWith(`${prefix}/`)) {
          root = d;
          rel = path.slice(prefix.length);
          break;
        }
      }
      let file = resolve(join(root, normalize(rel)));
      if (file !== root && !file.startsWith(root + sep)) return new Response("Forbidden", { status: 403 });

      // A directory serves its index.html; `/play` redirects to `/play/` so relative URLs resolve.
      if (await Bun.file(join(file, "index.html")).exists()) {
        if (!path.endsWith("/")) return Response.redirect(new URL(`${path}/`, req.url).toString(), 301);
        file = join(file, "index.html");
      }
      const f = Bun.file(file);
      if (!(await f.exists())) return new Response("Not found", { status: 404 });
      return new Response(f, {
        headers: {
          "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
          "cache-control": "no-store",
        },
      });
    },
  });
}

if (import.meta.main) {
  const dir = process.argv[2] ?? process.env.SERVE_ROOT ?? ".";
  // Any further argument is a mount, `/url-prefix=directory`.
  const mounts = Object.fromEntries(process.argv.slice(4).map((a) => a.split("=") as [string, string]));
  const server = serve(dir, Number(process.argv[3] ?? process.env.PORT ?? 4173), mounts);
  console.log(`serving ${resolve(dir)} at http://127.0.0.1:${server.port}/`);
}
