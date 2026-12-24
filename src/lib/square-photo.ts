// Turns any news photo into one finished square. Browser only.
type Box = { x: number; y: number; w: number; h: number };
const SIZE = 800;
const far = (d: Uint8ClampedArray, a: number, b: number) =>
  Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]) > 60;

/** Finds the join of a side-by-side picture: a vertical edge running down the full height. */
function findSeam(d: Uint8ClampedArray, w: number, h: number) {
  let best = 0;
  let at = 0;
  for (let x = Math.round(w * 0.35); x < w * 0.65; x++) {
    let hits = 0;
    for (let y = 0; y < h; y++) if (far(d, (y * w + x - 2) * 4, (y * w + x + 2) * 4)) hits++;
    if (hits > best) [best, at] = [hits, x];
  }
  return best / h > 0.92 ? at : null;
}

/** Draws one part of the source into one panel of the square. */
function place(out: CanvasRenderingContext2D, src: CanvasRenderingContext2D, part: Box, panel: Box) {
  const { data: d } = src.getImageData(part.x, part.y, part.w, part.h);
  const { w, h } = part;
  const px = (x: number, y: number) => (y * w + x) * 4;
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(px(x, 0), px(x, h - 1));
  for (let y = 0; y < h; y++) edge.push(px(0, y), px(w - 1, y));
  const mid = (c: number) => edge.map((i) => d[i + c]).sort((a, b) => a - b)[edge.length >> 1];
  const rgb = [mid(0), mid(1), mid(2)];
  const bg = new Uint8ClampedArray([...rgb, ...rgb]);
  const flat = edge.filter((i) => !far(new Uint8ClampedArray([d[i], d[i + 1], d[i + 2], 0, ...rgb]), 0, 4)).length / edge.length > 0.95;

  // On a plain background (logos), trim the empty margin so the logo is large and centred.
  let crop: Box = { x: 0, y: 0, w, h };
  if (flat) {
    let [l, t, r, b] = [w, h, 0, 0];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = px(x, y);
        bg.set([d[i], d[i + 1], d[i + 2]], 3);
        if (far(bg, 0, 3)) [l, t, r, b] = [Math.min(l, x), Math.min(t, y), Math.max(r, x), Math.max(b, y)];
      }
    if (r > l && b > t) crop = { x: l, y: t, w: r - l + 1, h: b - t + 1 };
  }
  const pad = flat ? 0.12 : 0;
  const scale = Math.min((panel.w * (1 - 2 * pad)) / crop.w, (panel.h * (1 - 2 * pad)) / crop.h);
  const dw = crop.w * scale;
  const dh = crop.h * scale;
  out.fillStyle = `rgb(${rgb.join(",")})`;
  out.fillRect(panel.x, panel.y, panel.w, panel.h);
  out.drawImage(src.canvas, part.x + crop.x, part.y + crop.y, crop.w, crop.h,
    panel.x + (panel.w - dw) / 2, panel.y + (panel.h - dh) / 2, dw, dh);
}

export function squarePhoto(img: HTMLImageElement) {
  const k = Math.min(1, SIZE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * k);
  const h = Math.round(img.naturalHeight * k);
  const source = document.createElement("canvas");
  const target = document.createElement("canvas");
  source.width = w;
  source.height = h;
  target.width = target.height = SIZE;
  const src = source.getContext("2d", { willReadFrequently: true })!;
  const out = target.getContext("2d")!;
  src.fillStyle = "#fff";
  src.fillRect(0, 0, w, h);
  src.drawImage(img, 0, 0, w, h);

  const seam = w / h >= 1.3 ? findSeam(src.getImageData(0, 0, w, h).data, w, h) : null;
  if (seam === null) {
    place(out, src, { x: 0, y: 0, w, h }, { x: 0, y: 0, w: SIZE, h: SIZE });
  } else {
    // Side by side in the source: separate the halves and stack them.
    const half = SIZE / 2;
    place(out, src, { x: 0, y: 0, w: seam - 6, h }, { x: 0, y: 0, w: SIZE, h: half });
    place(out, src, { x: seam + 6, y: 0, w: w - seam - 6, h }, { x: 0, y: half, w: SIZE, h: half });
  }
  return target.toDataURL("image/jpeg", 0.92);
}
