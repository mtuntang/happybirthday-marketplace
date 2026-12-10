// Static file server for any directory.
//   bun scripts/serve.ts [root] [port]     (or SERVE_ROOT / PORT env vars)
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

const root = resolve(process.argv[2] ?? process.env.SERVE_ROOT ?? ".");
const port = Number(process.argv[3] ?? process.env.PORT ?? 4173);

const server = Bun.serve({
  port,
  hostname: "127.0.0.1",
  async fetch(req) {
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url).pathname);
    } catch {
      return new Response("Bad request", { status: 400 });
    }
    let file = resolve(join(root, normalize(path)));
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

console.log(`serving ${root} at http://127.0.0.1:${server.port}/`);
