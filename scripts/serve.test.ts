// The static server must answer a hostile path with a status code, never a crash or a 500.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "./serve";

let dir: string;
let server: ReturnType<typeof serve>;
const get = (path: string) => fetch(`http://127.0.0.1:${server.port}${path}`, { redirect: "manual" });

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "hbm-serve-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "hello.txt"), "hi");
  writeFileSync(join(dir, "assets", "pic.txt"), "pic");
  server = serve(dir, 0, { "/assets": join(dir, "assets") });
});
afterAll(() => {
  server.stop(true);
  rmSync(dir, { recursive: true, force: true });
});

describe("serve", () => {
  test("serves a file, a mounted file and a 404", async () => {
    expect(await (await get("/hello.txt")).text()).toBe("hi");
    expect(await (await get("/assets/pic.txt")).text()).toBe("pic");
    expect((await get("/nope.txt")).status).toBe(404);
  });

  // A NUL byte in a path makes the filesystem call throw, which used to surface as a 500.
  test.each(["/%00", "/assets/%00", "/hello.txt%00", "/%00.txt", "/assets/pic.txt%00.png", "/a%00/b"])("%s is a 400", async (path) => {
    expect((await get(path)).status).toBe(400);
  });

  // Bytes that are not valid UTF-8 or a bad escape cannot be decoded.
  test.each(["/%", "/%zz", "/%E0%A4%A", "/%C0%AF"])("%s is a 400", async (path) => {
    expect((await get(path)).status).toBe(400);
  });
});
