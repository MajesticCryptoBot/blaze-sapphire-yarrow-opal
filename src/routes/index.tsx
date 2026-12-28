import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ChevronDown, Loader2, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ArticleCard } from "@/components/article-card";
import { EventCountdownCard } from "@/components/event-countdown";
import { FearGreedCard } from "@/components/fear-greed-card";
import { LiveChart } from "@/components/live-chart";
import { LiveWire } from "@/components/live-wire";
import { WatchListBar } from "@/components/watch-list-bar";
import { Input } from "@/components/ui/input";
import { CATEGORIES, type Article } from "@/lib/news";
import { filterAndRankArticles } from "@/lib/search";
import { TELEGRAM_URL, categoryFromText, splitHeadline, tagFromText, type TelegramPost } from "@/lib/telegram-feed";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;
const FETCH_LIMIT = 80;

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q : "",
  }),
  component: Home,
});

function toArticle(post: TelegramPost): Article & {
  _telegramId: number;
  _hasPhoto: boolean;
  _hasPhoto2: boolean;
  _hasVideo: boolean;
  _videoMimeType: string | null;
  _videoUrl: string | null;
  _messageUrl: string | null;
} {
  const { headline, dek } = splitHeadline(post.text);
  return {
    slug: `telegram-${post.id}`,
    tag: tagFromText(post.text),
    headline,
    dek: dek || headline,
    body: dek ? [dek] : [headline],
    tickers: [],
    category: categoryFromText(post.text),
    publishedAt: post.publishedAt,
    related: [],
    keyFacts: [],
    _telegramId: post.id,
    _hasPhoto: post.hasPhoto,
    _hasPhoto2: post.hasPhoto2,
    _hasVideo: post.hasVideo,
    _videoMimeType: post.videoMimeType,
    _videoUrl: post.videoUrl,
    _messageUrl: post.messageUrl,
  };
}

function Home() {
  const { q: searchQuery } = Route.useSearch();
  const [q, setQ] = useState(searchQuery);
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>("All");
  const [posts, setPosts] = useState<TelegramPost[]>([]);
  // Older pages fetched on demand by "Load more" — kept separate so the 30s
  // live poll can keep refreshing the top of the wire without dropping them.
  const [older, setOlder] = useState<TelegramPost[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reachedEnd, setReachedEnd] = useState(false);

  useEffect(() => {
    setQ(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/news");
        if (!response.ok) throw new Error("news request failed");
        const payload = (await response.json()) as { posts?: TelegramPost[]; total?: number };
        if (active) {
          setPosts(payload.posts ?? []);
          if (typeof payload.total === "number" && payload.total > 0) setTotal(payload.total);
        }
      } catch {
        if (active) setPosts([]);
      } finally {
        if (active) setLoaded(true);
      }
    };
    void load();
    const timer = window.setInterval(load, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const allPosts = useMemo(() => {
    const seen = new Set<number>();
    const merged: TelegramPost[] = [];
    for (const post of [...older, ...posts]) {
      if (seen.has(post.id)) continue;
      seen.add(post.id);
      merged.push(post);
    }
    merged.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0));
    return merged;
  }, [posts, older]);

  const allArticles = useMemo(() => allPosts.map(toArticle), [allPosts]);

  const filtered = useMemo(() => {
    const inCategory =
      cat === "All" ? allArticles : allArticles.filter((a) => a.category === cat);
    return filterAndRankArticles(inCategory, q);
  }, [q, cat, allArticles]);

  const shown = filtered.slice(0, visible);
  const hasLocalMore = shown.length < filtered.length;
  const hasServerMore = !reachedEnd && (total === null ? true : allPosts.length < total);
  const canLoadMore = hasLocalMore || hasServerMore;
  const showCounter = cat === "All" && !q.trim() && total !== null && total > 0;

  const loadMore = async () => {
    if (loadingMore) return;
    if (hasLocalMore) {
      setVisible((value) => value + PAGE_SIZE);
      return;
    }
    if (!hasServerMore) return;
    setLoadingMore(true);
    try {
      const response = await fetch(`/api/news?limit=${FETCH_LIMIT}&offset=${allPosts.length}`);
      if (!response.ok) throw new Error("news request failed");
      const payload = (await response.json()) as { posts?: TelegramPost[]; total?: number };
      if (typeof payload.total === "number") setTotal(payload.total);
      const fresh = payload.posts ?? [];
      const known = new Set(allPosts.map((post) => post.id));
      const newCount = fresh.filter((post) => !known.has(post.id)).length;
      if (newCount === 0) {
        // The server has no further history — never offer the button again.
        setReachedEnd(true);
      } else {
        setOlder((previous) => {
          const seen = new Set(previous.map((post) => post.id));
          const merged = [...previous];
          for (const post of fresh) {
            if (seen.has(post.id)) continue;
            seen.add(post.id);
            merged.push(post);
          }
          merged.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0));
          return merged;
        });
        setVisible((value) => value + PAGE_SIZE);
      }
    } catch {
      // Transient network error — leave the button armed so the reader can retry.
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <section className="border-b border-border/70 pb-10 sm:pb-12">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-subtle">Live market intelligence</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-[-0.035em] sm:text-6xl">The brief behind the headline.</h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg">Alpha Signals Pro covers crypto, macro, and AI as it hits the tape. Headlines move first on Telegram. This desk holds the full brief.</p>
      </section>

      <WatchListBar />
      <LiveWire latest={posts[0]} />

      {/* Market pulse: live chart beside the sentiment gauge + macro print.
          Same 1.5fr/1fr rhythm as the wire section above. */}
      <section aria-label="Market pulse" className="mt-6 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <LiveChart />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
          <FearGreedCard />
          <EventCountdownCard />
        </div>
      </section>

      <div id="feed" className="mt-12 flex scroll-mt-24 flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search the wire"
            className="h-11 rounded-xl pl-10"
            aria-label="Search the wire"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={cn(
                "h-11 shrink-0 rounded-full border px-4 text-xs font-semibold transition-[background-color,border-color,color] duration-[var(--motion-quick)]",
                cat === c
                  ? "border-azure bg-azure text-white"
                  : "border-border text-muted hover:border-azure hover:bg-azure/10 hover:text-azure",
              )}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {filtered.length > 0 ? (
        <>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>

          {/* Load more: reveal another page instantly, or page deeper into the
              archive over the API until every story on file is reachable. */}
          <div className="mt-10 flex flex-col items-center gap-3">
            {canLoadMore ? (
              <>
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-surface px-6 text-sm font-medium text-muted shadow-[var(--shadow-border)] transition-[background-color,border-color,color,transform] duration-[var(--motion-quick)] hover:border-azure hover:bg-azure/10 hover:text-azure active:scale-[0.98] disabled:cursor-default disabled:opacity-60"
                >
                  {loadingMore ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ChevronDown className="size-4" />
                  )}
                  {loadingMore ? "Loading more stories…" : "Load more stories"}
                </button>
                {showCounter ? (
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">
                    Showing {shown.length} of {total} briefs
                  </p>
                ) : null}
              </>
            ) : (
              <>
                <p className="text-sm text-muted">You’ve reached the end of the wire.</p>
                <Link
                  to="/archive"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-azure transition-colors hover:underline"
                >
                  Browse the full archive
                  <ArrowRight className="size-4" />
                </Link>
              </>
            )}
          </div>
        </>
      ) : (
        <p className="mt-12 text-sm text-muted">
          {loaded ? "No stories match that filter." : "Loading the wire…"}
        </p>
      )}

      <section id="about" className="mt-20 rounded-2xl bg-surface p-7 shadow-[var(--shadow-border)] sm:p-9">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-subtle">The desk</p>
        <h2 className="mt-3 text-2xl font-semibold tracking-[-0.02em]">Built for the open tape</h2>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted">
          Every story on this site is the same copy that hits the Alpha Signals Pro channel — expanded so you can read,
          share, and keep a permanent link. Nothing here is a trade recommendation.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-[transform,opacity] duration-[var(--motion-quick)] hover:opacity-90 active:scale-[0.98]"
          >
            Open Telegram
          </a>
          <Link
            to="/markets"
            className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm font-medium text-muted transition-[background-color,border-color,color] duration-[var(--motion-quick)] hover:border-azure hover:bg-azure/10 hover:text-azure"
          >
            View markets
          </Link>
        </div>
      </section>
    </main>
  );
}
