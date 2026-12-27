import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { StorageConfig } from "./config";

/** The private bucket that holds the database copies. It is not the photo bucket, and the site has no key for it. */
export type BackupBucket = {
  put(name: string, body: Uint8Array): Promise<void>;
  get(name: string): Promise<Uint8Array>;
  /** Bytes stored under `name`. */
  size(name: string): Promise<number>;
  /** Every name under `prefix`. */
  list(prefix: string): Promise<string[]>;
  remove(name: string): Promise<void>;
};

export function createBackupBucket({ endpoint, region, bucket: Bucket, accessKeyId, secretAccessKey }: StorageConfig): BackupBucket {
  const client = new S3Client({
    endpoint,
    region,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return {
    put: async (Key, Body) => void (await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType: "application/octet-stream" }))),
    get: async (Key) => (await client.send(new GetObjectCommand({ Bucket, Key }))).Body!.transformToByteArray(),
    size: async (Key) => (await client.send(new HeadObjectCommand({ Bucket, Key }))).ContentLength ?? 0,
    async list(Prefix) {
      const names: string[] = [];
      let ContinuationToken: string | undefined;
      do {
        const page = await client.send(new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }));
        names.push(...(page.Contents ?? []).flatMap(({ Key }) => Key ?? []));
        ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (ContinuationToken);
      return names;
    },
    remove: async (Key) => void (await client.send(new DeleteObjectCommand({ Bucket, Key }))),
  };
}
