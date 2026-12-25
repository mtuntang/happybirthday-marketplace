import { CreateBucketCommand, HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import type { StorageConfig } from "../src";

/** Make the test bucket if it is missing. CI starts a bare MinIO. The compose file's init container makes the bucket locally. */
export async function ensureBucket({ endpoint, region, bucket: Bucket, accessKeyId, secretAccessKey }: StorageConfig): Promise<void> {
  const s3 = new S3Client({ endpoint, region, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } });
  try {
    await s3.send(new HeadBucketCommand({ Bucket }));
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket }));
  }
}
