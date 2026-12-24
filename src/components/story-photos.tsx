import { useRef, useState, type SyntheticEvent } from "react";

type StoryPhotosProps = { id: number; hasPhoto: boolean; hasPhoto2?: boolean };

// Median colour of a strip of pixels, so a few letters on the edge do not tint it.
function median(data: Uint8ClampedArray) {
  const channel = (c: number) => {
    const values: number[] = [];
    for (let i = c; i < data.length; i += 4) values.push(data[i]);
    return values.sort((a, b) => a - b)[values.length >> 1];
  };
  return `rgb(${channel(0)},${channel(1)},${channel(2)})`;
}

// Continues the photo's own edge colours into the rest of the square. Solid colour, no blur.
function edgeFill(img: HTMLImageElement) {
  const n = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, n, n);
  ctx.drawImage(img, 0, 0, n, n);
  const wide = img.naturalWidth >= img.naturalHeight;
  // Wide photo: top and bottom bands, each split left/right (two-colour banners).
  // Tall photo: one colour for the left side and one for the right side.
  const strips = wide
    ? [[0, 0, n / 2, 2], [n / 2, 0, n / 2, 2], [0, n - 2, n / 2, 2], [n / 2, n - 2, n / 2, 2]]
    : [[0, 0, 2, n], [n - 2, 0, 2, n]];
  const c = strips.map(([x, y, w, h]) => median(ctx.getImageData(x, y, w, h).data));
  if (!wide) return `linear-gradient(to right, ${c[0]} 50%, ${c[1]} 50%)`;
  const half = (a: string, b: string, at: string) =>
    `linear-gradient(to right, ${a} 50%, ${b} 50%) ${at} / 100% 50% no-repeat`;
  return `${half(c[0], c[1], "top")}, ${half(c[2], c[3], "bottom")}`;
}

function Slide({ src, onFail }: { src: string; onFail: () => void }) {
  const [fill, setFill] = useState<string>();
  const paint = (img: HTMLImageElement) => setFill(edgeFill(img));
  return (
    <a
      href={src}
      target="_blank"
      rel="noreferrer"
      aria-label="Open full photo"
      className="block aspect-square w-full shrink-0 snap-center bg-elevated"
      style={{ background: fill }}
    >
      <img
        src={src}
        alt=""
        // Covers images that loaded or failed before React attached its handlers.
        ref={(img) => {
          if (!img?.complete || fill) return;
          if (img.naturalWidth) paint(img);
          else onFail();
        }}
        onLoad={(e: SyntheticEvent<HTMLImageElement>) => paint(e.currentTarget)}
        onError={onFail}
        className="h-full w-full object-contain"
      />
    </a>
  );
}

export function StoryPhotos({ id, hasPhoto, hasPhoto2 = false }: StoryPhotosProps) {
  const [failed, setFailed] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const photos = (hasPhoto2 ? [1, 2] : [1]).filter((n) => hasPhoto && !failed.includes(n));
  if (photos.length === 0) return null;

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
