import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type StoryPhotosProps = {
  id: number;
  hasPhoto: boolean;
  hasPhoto2?: boolean;
  onEmpty?: () => void;
  /**
   * "story" (default) shows the whole photo: natural aspect ratio, contained
   * between 3:4 and 2.5:1. "card" keeps the feed grid tidy: ratio contained
   * between 1:1 and 16:9 with a centre cover-crop, the standard teaser crop.
   */
  variant?: "story" | "card";
  /** Extra classes on the media block (width / radius per context). */
  className?: string;
};

/** Displayed aspect-ratio clamps (width / height) per variant. */
const RATIO_BOUNDS = {
  // Story: keep the photo's own shape — panoramas render edge-to-edge up to
  // 4:1; only extreme portraits (<3:4) letterbox on the elevated background.
  story: { min: 3 / 4, max: 4 },
  // Card: tidy feed teasers between square and 16:9, centre cover-cropped.
  card: { min: 1, max: 16 / 9 },
} as const;
/** Skeleton ratio while the natural size is still unknown. */
const DEFAULT_RATIO = 4 / 3;

const clampRatio = (variant: "story" | "card", ratio: number) => {
  const { min, max } = RATIO_BOUNDS[variant];
  return Math.min(max, Math.max(min, ratio));
};

const photoSrc = (id: number, n: number) => `/api/telegram-photo?id=${id}&photo=${n}`;

function Photo({
  src,
  fit,
  onFail,
  onNaturalRatio,
}: {
  src: string;
  fit: "contain" | "cover";
  onFail: () => void;
  onNaturalRatio?: (ratio: number) => void;
}) {
  const [ready, setReady] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // SSR safety: the browser can finish loading the server-rendered <img>
  // before hydration attaches onLoad, so the load event is never seen. Sync
  // from the element itself on mount (and whenever src changes) so cached or
  // already-decoded images don't sit behind the skeleton forever.
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      onNaturalRatio?.(img.naturalWidth / img.naturalHeight);
      setReady(true);
    }
    // onNaturalRatio identity is unstable; src covers the reload case.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const markReady = (img: HTMLImageElement) => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      onNaturalRatio?.(img.naturalWidth / img.naturalHeight);
    }
    setReady(true);
  };

  return (
    <a
      href={src}
      target="_blank"
      rel="noreferrer"
      aria-label="Open original photo"
      className="group absolute inset-0 block"
    >
      {!ready ? <span aria-hidden className="absolute inset-0 animate-pulse bg-elevated" /> : null}
      <img
        ref={imgRef}
        src={src}
        alt="Attached news photo"
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={(event) => markReady(event.currentTarget)}
        onError={onFail}
        className={cn(
          "h-full w-full bg-elevated",
          fit === "contain" ? "object-contain" : "object-cover",
          "transition-[opacity,transform] duration-300",
          ready ? "opacity-100" : "opacity-0",
          "motion-safe:group-hover:scale-[1.02]",
        )}
      />
    </a>
  );
}

export function StoryPhotos({
  id,
  hasPhoto,
  hasPhoto2 = false,
  onEmpty,
  variant = "story",
  className,
}: StoryPhotosProps) {
  const [failed, setFailed] = useState<number[]>([]);
  const [naturalRatio, setNaturalRatio] = useState<number | null>(null);
  const photos = (hasPhoto2 ? [1, 2] : [1]).filter((n) => hasPhoto && !failed.includes(n));
  const empty = photos.length === 0;

  useEffect(() => {
    if (empty) onEmpty?.();
  }, [empty, onEmpty]);

  if (empty) return null;

  const fail = (n: number) => setFailed((list) => (list.includes(n) ? list : [...list, n]));

  // Two photos: side-by-side square grid, hairline gutter — both visible at
  // once, no carousel. Same pattern Binance Square uses for image pairs.
  if (photos.length > 1) {
    return (
      <div
        className={cn("grid grid-cols-2 gap-0.5 overflow-hidden rounded-xl bg-elevated", className)}
      >
        {photos.map((n) => (
          <div key={n} className="relative aspect-square overflow-hidden bg-elevated">
            <Photo src={photoSrc(id, n)} fit="cover" onFail={() => fail(n)} />
          </div>
        ))}
      </div>
    );
  }

  const shownRatio =
    naturalRatio === null ? DEFAULT_RATIO : clampRatio(variant, naturalRatio);
  return (
    <div
      className={cn("relative overflow-hidden rounded-xl bg-elevated", className)}
      style={{ aspectRatio: shownRatio }}
    >
      <Photo
        src={photoSrc(id, photos[0])}
        fit={variant === "card" ? "cover" : "contain"}
        onNaturalRatio={setNaturalRatio}
        onFail={() => fail(photos[0])}
      />
    </div>
  );
}
