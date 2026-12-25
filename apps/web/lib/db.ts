import { createDb, withQueryTimeout } from "@hbm/db";

// One client per server process. In `next dev`, hot reload re-runs this module, so the client
// lives on `globalThis` to avoid opening a new connection pool on every edit.
const globalForDb = globalThis as unknown as { hbmDb?: ReturnType<typeof createDb> };

export const db = (globalForDb.hbmDb ??= createDb(process.env.DATABASE_URL && withQueryTimeout(process.env.DATABASE_URL))); // `next build` has no DATABASE_URL and makes no query
