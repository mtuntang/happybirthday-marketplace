import { db } from "../../../../../lib/db";
import { userFromHeaders } from "../../../../../lib/session";
import { getStorage } from "../../../../../lib/storage";
import { READ_REDIRECT_SECONDS, cardDownload } from "../../../../../lib/uploads";
import { zipStream } from "../../../../../lib/zip";
import { isCardId } from "@hbm/spec";

// Same rules as `/assets/<key>`: no cache, no referrer, and one 404 for every reason. The zip is built as it is sent,
// one file after another, so memory holds one chunk and not the card.
const HEADERS = { "cache-control": "private, no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" };

/** `/assets/cards/<card id>/all.zip`: every photo and clip of the card's collage, named `01.jpg`, `02.mp4`... in collage order. */
export async function GET(request: Request, { params }: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await params;
  const user = await userFromHeaders(request.headers);
  const storage = getStorage();
  const download = isCardId(cardId) ? await cardDownload({ db }, user?.id ?? null, cardId) : null;
  if (download === null) return new Response("Not found", { status: 404, headers: HEADERS });

  const body = zipStream(
    download.files.map(({ name, key }) => ({
      name,
      open: async () => {
        const res = await fetch(await storage.presignRead(key, { expiresIn: READ_REDIRECT_SECONDS }), { signal: request.signal }); // signed as it opens, so a slow client never meets an expired URL
        return res.ok ? res.body : null;
      },
    })),
  );
  return new Response(body, { headers: { ...HEADERS, "content-type": "application/zip", "content-disposition": `attachment; filename="${download.fileName}"` } });
}
