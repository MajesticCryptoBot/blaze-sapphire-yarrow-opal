import { getTelegramPhoto } from "../../src/lib/telegram-feed";

export default async function handler(event: { url: URL }) {
  const messageId = Number(event.url.searchParams.get("id"));
  const photoNumber = Number(event.url.searchParams.get("photo") || "1");
  if (!Number.isSafeInteger(messageId) || messageId <= 0 || ![1, 2].includes(photoNumber)) {
    return new Response("Bad request", { status: 400 });
  }

  const row = await getTelegramPhoto(messageId, photoNumber);
  if (!row?.photo_data) return new Response("Photo not found", { status: 404 });

  const bytes = row.photo_data instanceof Uint8Array
    ? row.photo_data
    : new Uint8Array(row.photo_data as unknown as ArrayBuffer);
  // Copy into a plain ArrayBuffer: TS rejects Uint8Array<ArrayBufferLike> as a
  // Response body, and request bodies may not be a view on a shared buffer.
  const body = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;

  const headers = new Headers();
  headers.set("Content-Type", row.photo_mime_type || "image/jpeg");
  headers.set("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(body, { status: 200, headers });
}
