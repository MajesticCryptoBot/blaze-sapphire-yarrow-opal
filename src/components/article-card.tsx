import { useCallback, useState } from "react";
import { StoryPhotos } from "@/components/story-photos";
import { StoryVideo } from "@/components/story-video";
import { ShareBar } from "@/components/share-bar";
import { TagBadge } from "@/components/tag-badge";
import { formatTime, type Article } from "@/lib/news";
import { storyPath } from "@/lib/story-url";

type ArticleWithTelegram = Article & {
  _telegramId?: number;
  _hasPhoto?: boolean;
  _hasPhoto2?: boolean;
  _hasVideo?: boolean;
  _videoMimeType?: string | null;
  _videoUrl?: string | null;
  _messageUrl?: string | null;
};

export function ArticleCard({
  article,
  featured = false,
  from = "",
}: {
  article: ArticleWithTelegram;
  featured?: boolean;
  from?: string;
}) {
  const slug = article._telegramId ? `telegram-${article._telegramId}` : article.slug;
  const path = storyPath(article._telegramId ?? slug);
  const storyHref = from ? `${path}?from=${encodeURIComponent(from)}` : path;
  const hasVideo = Boolean(article._telegramId && article._hasVideo);
  // Set when the website has no picture to show although the story says it has one.
  const [photoMissing, setPhotoMissing] = useState(false);
  const dropPhoto = useCallback(() => setPhotoMissing(true), []);
  const hasPhotos = Boolean(article._telegramId && article._hasPhoto) && !photoMissing;
  const hasMedia = hasVideo || hasPhotos;

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-border)] transition-[box-shadow,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:-translate-y-px hover:shadow-[var(--shadow-border-hover)]">
      {/* Media sits at the photo's own aspect ratio; no forced square. */}
      {hasMedia ? (
        hasVideo ? (
          <div className="w-full bg-elevated">
            <StoryVideo
              id={article._telegramId!}
              mimeType={article._videoMimeType}
              videoUrl={article._videoUrl}
              size="square"
            />
          </div>
        ) : (
          <StoryPhotos
            id={article._telegramId!}
            hasPhoto
            hasPhoto2={article._hasPhoto2}
            onEmpty={dropPhoto}
            variant="card"
            className="rounded-none"
          />
        )
      ) : null}

      <a
        href={storyHref}
        className={`group flex flex-col p-5 pb-3 sm:p-6 sm:pb-3 ${hasMedia ? "" : "flex-1"}`}
      >
        <div className="flex items-center justify-between gap-3">
          <TagBadge tag={article.tag} />
          <time className="text-[11px] font-medium tabular-nums text-subtle">
            {formatTime(article.publishedAt)}
          </time>
        </div>

        <h2
          className={`font-semibold leading-snug ${hasMedia ? "mt-3 line-clamp-3 text-lg" : "mt-6 text-2xl"} tracking-[-0.015em] text-foreground transition-colors duration-[var(--motion-quick)] group-hover:text-azure`}
        >
          {article.headline}
        </h2>

        <p
          className={`font-news leading-[1.7] text-muted ${hasMedia ? "mt-3 line-clamp-3 text-[15px]" : "mt-5 line-clamp-[12] text-[17px]"}`}
        >
          {article.dek}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-subtle">
            {article.category}
          </span>
          {article.tickers.slice(0, 4).map((t) => (
            <span
              key={t}
              className="rounded-full border border-border/80 px-2 py-0.5 text-[10px] font-medium text-muted"
            >
              {t}
            </span>
          ))}
        </div>
      </a>
      <div className="mt-auto px-5 pb-4 sm:px-6">
        <ShareBar title={article.headline} path={path} />
      </div>
    </article>
  );
}
