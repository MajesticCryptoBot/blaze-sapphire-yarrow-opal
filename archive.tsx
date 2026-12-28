import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronDown, ChevronRight, Loader2, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { TagBadge } from "@/components/tag-badge";
import { CATEGORIES, type Article } from "@/lib/news";
import { filterAndRankArticles } from "@/lib/search";
import {
  categoryFromText,
  getArchiveStats,
  listTelegramPosts,
  splitHeadline,
  tagFromText,
  type ArchiveStats,
  type TelegramPost,
} from "@/lib/telegram-feed";
import { storyPath } from "@/lib/story-url";
import { cn } from "@/lib/utils";

const ARCHIVE_PAGE_SIZE = 60;

type ArchiveItem = Article & { _telegramId: number };

function toArchiveItem(post: TelegramPost): ArchiveItem {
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
  };
}

const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});

function formatDay(iso: string) {
  return dayMonth.format(new Date(iso));
}

function formatMonthYear(iso: string) {
  return monthYear.format(new Date(iso));
}

function byNewestFirst(a: TelegramPost, b: TelegramPost) {
  if (a.publishedAt < b.publishedAt) return 1;
  if (a.publishedAt > b.publishedAt) return -1;
  return 0;
}

export const Route = createFileRoute("/archive")({
  loader: async () => {
    try {
      const [posts, stats] = await Promise.all([
        listTelegramPosts(ARCHIVE_PAGE_SIZE),
        getArchiveStats(),
      ]);
      return { posts, stats };
    } catch (error) {
      console.error("[archive]", error instanceof Error ? error.message : error);
      return {
        posts: [] as TelegramPost[],
        stats: { total: 0, oldest: null, newest: null } satisfies ArchiveStats,
      };
    }
  },
  head: () => ({
    meta: [
      { title: "Archive — ASP News" },
      {
        name: "description",
        content:
          "Every brief ever published on the ASP News wire — browse the full run by month and desk, or search all stories since the first post.",
      },
    ],
  }),
  component: ArchivePage,
});

function ArchiveRow({ item }: { item: ArchiveItem }) {
  // Same plain-anchor pattern as ArticleCard — story links are stable URLs
  // that must survive route-tree typing changes and load at full speed.
  return (
    <a
      href={storyPath(item._telegramId)}
      className="group grid grid-cols-[4.25rem_minmax(0,1fr)] items-start gap-x-4 border-b border-border/60 py-3.5 pl-2 pr-2 transition-colors duration-[var(--motion-quick)] hover:bg-azure/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azure sm:grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:gap-x-5"
    >
      <time
        dateTime={item.publishedAt}
        className="mt-0.5 font-mono text-[11px] tabular-nums text-subtle"
      >
        {formatDay(item.publishedAt)}
      </time>
      <span className="flex min-w-0 items-start gap-2.5 sm:gap-3">
        {/* Fixed tag column from sm up keeps every headline on one shared
            left edge; on phones the badge keeps its natural width to save space. */}
        <span className="mt-0.5 shrink-0 sm:w-[4.5rem]">
          <TagBadge tag={item.tag} />
        </span>
        <span className="font-news text-[15px] leading-[1.5] text-foreground transition-colors duration-[var(--motion-quick)] group-hover:text-azure">
          {item.headline}
        </span>
      </span>
      <span className="hidden items-center gap-2 sm:flex">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">
          {item.category}
        </span>
        <ChevronRight className="size-3.5 text-azure opacity-0 transition-opacity duration-[var(--motion-quick)] group-hover:opacity-100" />
      </span>
    </a>
  );
}

function ArchivePage() {
  const loaderData = Route.useLoaderData();
  const [posts, setPosts] = useState<TelegramPost[]>(loaderData.posts);
  const [stats, setStats] = useState<ArchiveStats>(loaderData.stats);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>("All");
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const [reachedEnd, setReachedEnd] = useState(false);

  // Fresh mirrors of state for async loops — a ref updated on every render is
  // the only way an await-chain can read the latest posts without races.
  const postsRef = useRef(posts);
  postsRef.current = posts;
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const loadingAllRef = useRef(false);

  const fetchPage = async (offset: number): Promise<TelegramPost[]> => {
    const response = await fetch(`/api/news?limit=${ARCHIVE_PAGE_SIZE}&offset=${offset}`);
    if (!response.ok) throw new Error("news request failed");
    const payload = (await response.json()) as { posts?: TelegramPost[]; total?: number };
    if (typeof payload.total === "number" && payload.total !== statsRef.current.total) {
      setStats((previous) => ({ ...previous, total: payload.total as number }));
      statsRef.current = { ...statsRef.current, total: payload.total as number };
    }
    return payload.posts ?? [];
  };

  const mergePosts = (fresh: TelegramPost[]): number => {
    const current = postsRef.current;
    const seen = new Set(current.map((post) => post.id));
    const incoming = fresh.filter((post) => !seen.has(post.id));
    if (incoming.length === 0) return 0;
    const merged = [...current, ...incoming].sort(byNewestFirst);
    postsRef.current = merged;
    setPosts(merged);
    return incoming.length;
  };

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const fresh = await fetchPage(postsRef.current.length);
      if (mergePosts(fresh) === 0) setReachedEnd(true);
    } catch {
      // Transient error — keep the button armed so the reader can retry.
    } finally {
      setLoadingMore(false);
    }
  };

  // Search must cover the WHOLE archive, not just the loaded page. The first
  // keystroke pulls the remaining pages once (idempotent, guarded); every
  // search after that runs against every brief on file, locally and instantly.
  const ensureAllLoaded = async () => {
    if (loadingAllRef.current) return;
    loadingAllRef.current = true;
    setLoadingAll(true);
    try {
      let offset = postsRef.current.length;
      let guard = 0;
      while (guard < 40) {
        const total = statsRef.current.total;
        if (total > 0 && offset >= total) break;
        const fresh = await fetchPage(offset);
        const added = mergePosts(fresh);
        if (added === 0) break;
        offset += added;
        guard += 1;
      }
    } catch {
      // Offline or server hiccup — search falls back to the loaded pages.
    } finally {
      loadingAllRef.current = false;
      setLoadingAll(false);
    }
  };

  useEffect(() => {
    if (!q.trim()) return;
    const total = statsRef.current.total;
    if (total > 0 && postsRef.current.length >= total) return;
    void ensureAllLoaded();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  // If the server render could not read the archive (cold database, etc.),
  // try one client-side recovery fetch so the page is never left empty.
  const recoveredRef = useRef(false);
  useEffect(() => {
    if (recoveredRef.current || postsRef.current.length > 0) return;
    recoveredRef.current = true;
    void (async () => {
      try {
        const fresh = await fetchPage(0);
        mergePosts(fresh);
      } catch {
        // leave the empty state
      }
    })();
  }, []);

  const articles = useMemo(() => posts.map(toArchiveItem), [posts]);

  const filtered = useMemo(() => {
    const inCategory = cat === "All" ? articles : articles.filter((a) => a.category === cat);
    return filterAndRankArticles(inCategory, q);
  }, [q, cat, articles]);

  const searching = Boolean(q.trim());
  const hasServerMore =
    !reachedEnd && (stats.total > 0 ? posts.length < stats.total : true);
  const canLoadMore = !searching && filtered.length > 0 && hasServerMore;

  // Browsing: group the (chronological) list by month. Searching: a flat,
  // relevance-ranked list — grouping ranked results by month would scatter.
  const months = useMemo(() => {
    if (searching) return [];
    const groups: { key: string; label: string; items: ArchiveItem[] }[] = [];
    for (const item of filtered) {
      const date = new Date(item.publishedAt);
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      const last = groups[groups.length - 1];
      if (last && last.key === key) {
        last.items.push(item);
      } else {
        groups.push({ key, label: formatMonthYear(item.publishedAt), items: [item] });
      }
    }
    return groups;
  }, [filtered, searching]);

  const coverage =
    stats.oldest && stats.newest
      ? `${formatMonthYear(stats.oldest)} → ${formatMonthYear(stats.newest)}`
      : null;

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="max-w-3xl border-b border-border pb-9">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-subtle">The archive</p>
        <h1 className="mt-3 font-display text-4xl font-medium tracking-[-0.025em] sm:text-5xl">
          Every brief, ever filed.
        </h1>
        <p className="mt-4 max-w-2xl font-news text-lg leading-[1.6] text-muted">
          The full ASP News run — no story rolls off the wire. Browse by month and desk, or search every brief since the first post.
        </p>
        <p className="mt-5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">
          {stats.total > 0 ? (
            <>
              <span>
                <span className="text-foreground">{stats.total}</span>{" "}
                {stats.total === 1 ? "brief" : "briefs"} on file
              </span>
              {coverage ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">{coverage}</span>
                </>
              ) : null}
            </>
          ) : null}
        </p>
      </header>

      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search every brief since day one…"
            className="h-12 rounded-xl pl-10"
            aria-label="Search the archive"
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

      {loadingAll ? (
        <p className="mt-5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">
          <Loader2 className="size-3.5 animate-spin" />
          Loading the full archive for search…
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <p className="mt-12 font-news text-base text-muted">
          {posts.length === 0
            ? "The archive is being filed. Check back shortly."
            : searching
              ? `No briefs match “${q.trim()}”.`
              : "No briefs on this desk yet."}
        </p>
      ) : searching ? (
        <section className="mt-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-subtle">
            Matching briefs · {filtered.length}
          </p>
          <div className="mt-4">
            {filtered.map((item) => (
              <ArchiveRow key={item.slug} item={item} />
            ))}
          </div>
        </section>
      ) : (
        <>
          {months.map((month) => (
            <section key={month.key} className="mt-10 first:mt-8">
              <div className="flex items-baseline justify-between border-b border-border pb-2">
                <h2 className="font-display text-[1.35rem] font-medium tracking-[-0.015em]">
                  {month.label}
                </h2>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">
                  {month.items.length} {month.items.length === 1 ? "brief" : "briefs"}
                </span>
              </div>
              <div>
                {month.items.map((item) => (
                  <ArchiveRow key={item.slug} item={item} />
                ))}
              </div>
            </section>
          ))}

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
                  {loadingMore ? "Loading earlier stories…" : "Load earlier stories"}
                </button>
                {stats.total > posts.length ? (
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">
                    Showing {posts.length} of {stats.total} briefs
                  </p>
                ) : null}
              </>
            ) : (
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">
                End of the archive · {stats.total > 0 ? `${stats.total} briefs on file` : "fully loaded"}
              </p>
            )}
          </div>
        </>
      )}

      <div className="mt-14 border-t border-border pt-5">
        <Link
          to="/"
          search={{ q: "" }}
          className="inline-flex items-center gap-2 text-sm text-muted transition-colors hover:text-azure"
        >
          <ArrowLeft className="size-4" />
          Back to the Wire
        </Link>
      </div>
    </main>
  );
}
