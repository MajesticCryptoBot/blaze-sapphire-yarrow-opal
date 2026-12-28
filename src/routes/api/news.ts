import { createFileRoute } from "@tanstack/react-router";
import { getArchiveStats, listTelegramPosts } from "@/lib/telegram-feed";

const DEFAULT_LIMIT = 80;
const MAX_LIMIT = 200;

function clampInt(value: string | null, fallback: number, min: number, max: number) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

export const Route = createFileRoute("/api/news")({
  server: {
    handlers: {
      // ?limit=N (≤200) and ?offset=M page back through the full story
      // history for the homepage "Load more" button and the /archive page.
      // Without parameters this behaves exactly like the classic feed: the
      // latest 80 posts, so every existing caller keeps working untouched.
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const limit = clampInt(params.get("limit"), DEFAULT_LIMIT, 1, MAX_LIMIT);
        const offset = clampInt(params.get("offset"), 0, 0, Number.MAX_SAFE_INTEGER);

        const [posts, stats] = await Promise.all([
          listTelegramPosts(limit, offset),
          getArchiveStats(),
        ]);

        return Response.json(
          { posts, total: stats.total },
          {
            headers: {
              "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
            },
          },
        );
      },
    },
  },
});
