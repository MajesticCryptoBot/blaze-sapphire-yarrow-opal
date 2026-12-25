import { useEffect, useRef, useState, type RefObject } from "react";
import { ShareBar } from "@/components/share-bar";
import { cn } from "@/lib/utils";

/**
 * Story reading bar — slides under the sticky site header once the story
 * headline scrolls out of view, showing the headline, a reading-progress
 * line, and share actions. Legacy issues fixed:
 *   - Header height measured with a ResizeObserver instead of a 1s poll.
 *   - Left offset matches the real desk rail (w-12 = 48px) plus the menu
 *     button width, measured from the DOM rather than hardcoded.
 *   - Hides again near the end of the story so it never duplicates the
 *     in-page share bar sitting on the source card.
 */
export function StoryStickyBar({
  title,
  path,
  sentinelRef,
  articleRef,
}: {
  title: string;
  path: string;
  /** Element to observe — the bar shows after this scrolls out of view (the story headline). */
  sentinelRef: RefObject<HTMLElement | null>;
  /** The story <article> — used for the reading-progress line and end detection. */
  articleRef: RefObject<HTMLElement | null>;
}) {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const [offsets, setOffsets] = useState({ top: 0, left: 0 });
  const rafRef = useRef(0);

  // Track the sticky header height and the desk-rail left inset. Both are
  // measured once and re-measured on real size changes only.
  useEffect(() => {
    const measure = () => {
      const header = document.querySelector("header.glass-header") as HTMLElement | null;
      const rail = document.querySelector("aside.glass-rail") as HTMLElement | null;
      setOffsets({
        top: header ? header.getBoundingClientRect().height : 0,
        left: rail ? rail.getBoundingClientRect().width : 0,
      });
    };
    measure();

    const observers: ResizeObserver[] = [];
    for (const el of ["header.glass-header", "aside.glass-rail"]) {
      const target = document.querySelector(el);
      if (!target || typeof ResizeObserver === "undefined") continue;
      const obs = new ResizeObserver(measure);
      obs.observe(target);
      observers.push(obs);
    }
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      for (const obs of observers) obs.disconnect();
    };
  }, []);

  // Visibility + reading progress, driven by one rAF-throttled scroll handler.
  useEffect(() => {
    const update = () => {
      rafRef.current = 0;
      const sentinel = sentinelRef.current;
      const article = articleRef.current;
      if (!sentinel || !article) return;

      const top = offsets.top;
      const sentinelBottom = sentinel.getBoundingClientRect().bottom;
      const past = sentinelBottom < top;
      if (!past) {
        setVisible(false);
        setProgress(0);
        return;
      }

      // Reading progress across the whole article.
      const start = top;
      const end = Math.max(article.offsetTop + article.offsetHeight - window.innerHeight * 0.75, start + 1);
      const scrolled = window.scrollY;
      const pct = Math.min(1, Math.max(0, (scrolled - start) / (end - start)));
      setProgress(pct);

      // Keep the bar up until its own share row is reached at the story end.
      const articleBottom = article.getBoundingClientRect().bottom;
      setVisible(articleBottom > top + 56);
    };

    const onScroll = () => {
      if (rafRef.current) return;
      rafRef.current = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [sentinelRef, articleRef, offsets]);

  return (
    <div
      aria-hidden={!visible}
      style={{ top: offsets.top, left: offsets.left }}
      className={cn(
        "fixed inset-x-0 z-30 border-b border-border bg-bg/95 shadow-sm backdrop-blur-md transition-[transform,opacity] duration-[var(--motion-fast)] ease-[var(--ease-out)]",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-full opacity-0",
      )}
    >
      {/* Reading-progress hairline */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-[-1px] h-[2px] origin-left bg-azure transition-transform duration-100 ease-linear"
        style={{ transform: `scaleX(${progress})` }}
      />
      <div className="mx-auto flex h-12 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <p className="min-w-0 flex-1 truncate font-display text-sm font-medium text-foreground">
          {title}
        </p>
        <div className="shrink-0">
          <ShareBar title={title} path={path} align="right" />
        </div>
      </div>
    </div>
  );
}
