import { getArchiveStats, listTelegramPosts } from "../../src/lib/telegram-feed";

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 200;

function clampInt(value: string | null, fallback: number, min: number, max: number) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

// Nitro sibling of src/routes/api/news.ts — same contract, same parameters:
// ?limit=N (≤200) and ?offset=M page back through the full story history for
// the homepage "Load more" button and the /archive page. Without parameters it
// returns the latest 100 posts, matching the classic behaviour of this file.
export default async function handler(event: { url: URL }) {
  const params = event.url.searchParams;
  const limit = clampInt(params.get("limit"), DEFAULT_LIMIT, 1, MAX_LIMIT);
  const offset = clampInt(params.get("offset"), 0, 0, Number.MAX_SAFE_INTEGER);

  const [posts, stats] = await Promise.all([
    listTelegramPosts(limit, offset),
    getArchiveStats(),
  ]);

  return Response.json({
    channel: "alphasignalspro",
    posts,
    total: stats.total,
    limit,
    offset,
    fetchedAt: new Date().toISOString(),
  });
}
