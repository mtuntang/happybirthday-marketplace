export type StorageConfig = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

const VARS = {
  endpoint: "S3_ENDPOINT",
  region: "S3_REGION",
  bucket: "S3_BUCKET",
  accessKeyId: "S3_ACCESS_KEY_ID",
  secretAccessKey: "S3_SECRET_ACCESS_KEY",
} as const satisfies Record<keyof StorageConfig, string>;

/** Reads the `S3_*` variables. Throws once, naming every one that is missing. */
export function storageConfigFromEnv(env: Record<string, string | undefined> = process.env): StorageConfig {
  const missing = Object.values(VARS).filter((name) => !env[name]);
  if (missing.length) throw new Error(`missing env: ${missing.join(", ")}`);
  const get = (k: keyof StorageConfig) => env[VARS[k]] as string;
  return {
    endpoint: get("endpoint"),
    region: get("region"),
    bucket: get("bucket"),
    accessKeyId: get("accessKeyId"),
    secretAccessKey: get("secretAccessKey"),
  };
}
