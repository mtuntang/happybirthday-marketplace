import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NotFound,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { isCardPrefix, parseAssetKey, type AssetKey } from "@hbm/spec";
import type { StorageConfig } from "./config";

export type AssetHead = { bytes: number; contentType: string };

export type Storage = {
  /**
   * A PUT URL for `key`. The client must send exactly this `Content-Type` and `Content-Length`: both
   * are signed headers, so the bucket refuses anything else with 403. `expiresIn` is seconds (default 10 minutes).
   */
  presignUpload(key: AssetKey, opts: { contentType: string; contentLength: number; expiresIn?: number }): Promise<string>;
  /**
   * A GET URL for `key`, valid for 5 minutes by default. The bucket stays private. With `downloadAs` the bucket
   * answers with `Content-Disposition: attachment`, which makes the browser save the file under that name.
   * (`<a download>` is ignored on a cross-origin URL, so the header is the only way.) `downloadAs` must be plain ASCII.
   */
  presignRead(key: AssetKey, opts?: { expiresIn?: number; downloadAs?: string }): Promise<string>;
  /** Size and type of the stored object, or null when there is none. */
  headAsset(key: AssetKey): Promise<AssetHead | null>;
  /** Deletes one object. Deleting a key that is not there is not an error. Refuses anything that is not an exact `AssetKey`. */
  deleteAsset(key: AssetKey): Promise<void>;
  /** Deletes every object under a card's prefix (`cards/<uuid>/`) and returns how many. Refuses any wider prefix. */
  deleteAssets(prefix: string): Promise<number>;
};

export const UPLOAD_URL_SECONDS = 10 * 60;
export const READ_URL_SECONDS = 5 * 60;
/** How long one call to the bucket may take, retries included. Presigning makes no call. */
export const BUCKET_MS = 10_000;
const DELETE_BATCH = 1000; // S3's DeleteObjects limit

export function createStorage(config: StorageConfig): Storage {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    forcePathStyle: true, // MinIO and R2 both accept path-style, and it needs no wildcard DNS locally
    // Newer SDKs add a CRC32 to every PUT, which would make the presigned URL demand a checksum header.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const Bucket = config.bucket;
  const limit = () => ({ abortSignal: AbortSignal.timeout(BUCKET_MS) });

  return {
    presignUpload(key, { contentType, contentLength, expiresIn = UPLOAD_URL_SECONDS }) {
      return getSignedUrl(
        client,
        new PutObjectCommand({ Bucket, Key: key, ContentType: contentType, ContentLength: contentLength }),
        { expiresIn, signableHeaders: new Set(["content-type", "content-length"]) },
      );
    },

    presignRead(key, { expiresIn = READ_URL_SECONDS, downloadAs } = {}) {
      const ResponseContentDisposition = downloadAs === undefined ? undefined : `attachment; filename="${downloadAs.replace(/[^A-Za-z0-9._ -]/g, "_")}"`;
      return getSignedUrl(client, new GetObjectCommand({ Bucket, Key: key, ResponseContentDisposition }), { expiresIn });
    },

    async headAsset(key) {
      try {
        const head = await client.send(new HeadObjectCommand({ Bucket, Key: key }), limit());
        return { bytes: head.ContentLength ?? 0, contentType: head.ContentType ?? "application/octet-stream" };
      } catch (e) {
        if (e instanceof NotFound) return null;
        throw e;
      }
    },

    async deleteAsset(key) {
      // The type is a brand and not a check, so a cast cannot be told apart from a key. Look at the string.
      if (parseAssetKey(key) === null) throw new Error(`refusing to delete a key that is not an asset key: ${key}`);
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }), limit());
    },

    async deleteAssets(prefix) {
      if (!isCardPrefix(prefix)) throw new Error(`refusing to delete outside one card's prefix: ${prefix}`);
      let deleted = 0;
      let ContinuationToken: string | undefined;
      do {
        const page = await client.send(
          new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken, MaxKeys: DELETE_BATCH }),
          limit(),
        );
        const Objects = (page.Contents ?? []).map(({ Key }) => ({ Key }));
        if (Objects.length) {
          const res = await client.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects, Quiet: true } }), limit());
          if (res.Errors?.length) throw new Error(`delete failed for ${res.Errors.length} objects: ${res.Errors[0].Message}`);
          deleted += Objects.length;
        }
        ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (ContinuationToken);
      return deleted;
    },
  };
}
