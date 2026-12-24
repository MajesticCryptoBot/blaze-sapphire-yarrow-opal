import { useState } from "react";

type StoryPhotosProps = {
  id: number;
  hasPhoto: boolean;
  hasPhoto2?: boolean;
};

/** Side of every photo square, everywhere on the site. Change it here only. */
const TILE = "w-[148px]";

/** "contain" shows the whole photo. "cover" fills the square and trims the edges. */
const FIT = "object-contain";

function PhotoTile({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;

  return (
    <a
      href={src}
      target="_blank"
      rel="noreferrer"
      aria-label="Open full photo"
      className={`block aspect-square min-w-0 overflow-hidden rounded-md bg-elevated ${TILE}`}
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        // Also catches an image that failed before React attached onError.
        ref={(img) => {
          if (img?.complete && img.naturalWidth === 0) setFailed(true);
        }}
        onError={() => setFailed(true)}
        className={`h-full w-full ${FIT}`}
      />
    </a>
  );
}

export function StoryPhotos({ id, hasPhoto, hasPhoto2 = false }: StoryPhotosProps) {
  if (!hasPhoto) return null;

  return (
    <div className="flex gap-1.5">
      <PhotoTile key={`${id}-1`} src={`/api/telegram-photo?id=${id}&photo=1`} />
      {hasPhoto2 ? <PhotoTile key={`${id}-2`} src={`/api/telegram-photo?id=${id}&photo=2`} /> : null}
    </div>
  );
}
