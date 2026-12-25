import { createFileRoute } from "@tanstack/react-router";
import { fetchFearGreed, type FearGreedReading } from "@/lib/fear-greed";

/** The reading updates once daily — a 30 minute cache is generous. */
const CACHE_TTL_MS = 30 * 60 * 1000;

type CacheState = { expiresAt: number; data: FearGreedReading };
const globalRef = globalThis as typeof globalThis & {
  __fearGreedCache__?: CacheState;
};

export const Route = createFileRoute("/api/fear-greed")({
  server: {
    handlers: {
      GET: async () => {
        const now = Date.now();
        const cached = globalRef.__fearGreedCache__;
        if (cached && cached.expiresAt > now) {
          return Response.json({ data: cached.data, cached: true, source: "alternative.me" });
        }
        try {
          const data = await fetchFearGreed();
          globalRef.__fearGreedCache__ = { data, expiresAt: now + CACHE_TTL_MS };
          return Response.json({ data, cached: false, source: "alternative.me" });
        } catch (error) {
          console.error("[fear-greed]", error instanceof Error ? error.message : error);
          if (cached) {
            // Serve the stale reading rather than nothing.
            return Response.json({ data: cached.data, cached: true, stale: true, source: "alternative.me" });
          }
          return Response.json({ error: "Sentiment gauge is temporarily unavailable" }, { status: 503 });
        }
      },
    },
  },
});
