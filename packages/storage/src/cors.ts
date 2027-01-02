import { PutBucketCorsCommand, S3Client, type CORSRule } from "@aws-sdk/client-s3";
import type { StorageConfig } from "./config";
import { BUCKET_MS } from "./storage";

const METHODS = ["GET", "PUT"] as const; // PUT uploads a photo or clip, and GET reads the photos back for "Save" on the reward

/** What the bucket must allow so that pages of the site at `siteUrl` can use it from a browser. */
export const siteRule = (siteUrl: string): CORSRule => ({
  AllowedOrigins: [new URL(siteUrl).origin], // an origin with a path or a trailing slash never matches
  AllowedMethods: [...METHODS],
  AllowedHeaders: ["content-type"],
  MaxAgeSeconds: 3600,
});

/** Let the site use the bucket from a browser. This replaces every CORS rule that the bucket has. */
export async function allowSite({ endpoint, region, bucket, accessKeyId, secretAccessKey }: StorageConfig, siteUrl: string): Promise<void> {
  const client = new S3Client({ endpoint, region, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } });
  await client.send(new PutBucketCorsCommand({ Bucket: bucket, CORSConfiguration: { CORSRules: [siteRule(siteUrl)] } }), { abortSignal: AbortSignal.timeout(BUCKET_MS) });
}

/** The methods the bucket would refuse to a page of the site. It asks the way a browser does before an upload, so it needs no key. */
export async function refusedMethods({ endpoint, bucket }: Pick<StorageConfig, "endpoint" | "bucket">, siteUrl: string): Promise<string[]> {
  const origin = new URL(siteUrl).origin;
  const list = (value: string | null) => (value ?? "").toLowerCase().split(",").map((s) => s.trim());
  const refused: string[] = [];
  for (const method of METHODS) {
    const { ok, headers } = await fetch(`${endpoint.replace(/\/$/, "")}/${bucket}/cors-check`, {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": method, "Access-Control-Request-Headers": "content-type" },
      signal: AbortSignal.timeout(BUCKET_MS),
    });
    const allowed =
      ok &&
      [origin, "*"].includes(headers.get("access-control-allow-origin") ?? "") &&
      list(headers.get("access-control-allow-methods")).some((m) => m === method.toLowerCase() || m === "*") &&
      list(headers.get("access-control-allow-headers")).some((h) => h === "content-type" || h === "*");
    if (!allowed) refused.push(method);
  }
  return refused;
}
