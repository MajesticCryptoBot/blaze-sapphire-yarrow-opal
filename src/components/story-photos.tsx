import { useEffect, useRef, useState } from "react";
import { squarePhoto } from "@/lib/square-photo";

type StoryPhotosProps = { id: number; hasPhoto: boolean; hasPhoto2?: boolean; onEmpty?: () => void };

function Slide({ src, onFail }: { src: string; onFail: () => void }) {
  const [square, setSquare] = useState<string>();
  useEffect(() => {
    const img = new Image();
    img.onload = () => setSquare(squarePhoto(img));
    img.onerror = onFail;
    img.src = src;
    return () => {
      img.onload = img.onerror = null;
    };
    // onFail is recreated on each render; reload only when the photo changes.
  }, [src]);
  return (
    <a href={src} target="_blank" rel="noreferrer" aria-label="Open original photo"
      className="block aspect-square w-full shrink-0 snap-center bg-elevated">
      {square ? <img src={square} alt="" className="h-full w-full" /> : null}
    </a>
  );
}

export function StoryPhotos({ id, hasPhoto, hasPhoto2 = false, onEmpty }: StoryPhotosProps) {
  const [failed, setFailed] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const photos = (hasPhoto2 ? [1, 2] : [1]).filter((n) => hasPhoto && !failed.includes(n));
  const empty = photos.length === 0;
  useEffect(() => {
    if (empty) onEmpty?.();
  }, [empty, onEmpty]);
  if (empty) return null;

  const show = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="relative overflow-hidden">
      <div
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
      >
        {photos.map((n) => (
          <Slide
            key={`${id}-${n}`}
            src={`/api/telegram-photo?id=${id}&photo=${n}`}
            onFail={() => setFailed((list) => (list.includes(n) ? list : [...list, n]))}
          />
        ))}
      </div>
      {photos.length > 1 ? (
        <button
          type="button"
          onClick={() => show((index + 1) % photos.length)}
          aria-label="Show the other photo"
          className="absolute bottom-3 right-3 rounded-full bg-black/75 px-3 py-1.5 text-xs font-semibold tabular-nums text-white"
        >
          {index + 1} / {photos.length} ›
        </button>
      ) : null}
    </div>
  );
}
