import { createStorage, storageConfigFromEnv, type Storage } from "@hbm/storage";

// Built on first use, not at import: `next build` loads every route, and a build has no bucket to reach.
let storage: Storage | undefined;
export const getStorage = (): Storage => (storage ??= createStorage(storageConfigFromEnv()));
