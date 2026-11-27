// Uploaded PNGs have scaled copies on the server (/media/<file>?w=<pixels>); everything else is shown as it is.
const SCALABLE = /^\/media\/[a-f0-9-]+\.png$/;
const MIN_WIDTH = 64;
const MAX_WIDTH = 4096;

export const isScalable = (src: string | null | undefined): src is string => !!src && SCALABLE.test(src);

// How many pixels wide the picture has to be so the browser can show it 1:1 on this screen.
export function neededImageWidth(
  box: { width: number; height: number },
  natural: { width: number; height: number },
  fit: string,
  pixelRatio: number
): number {
  let width = box.width;
  // a covering image is scaled to fill the box and cropped, so the picture itself is wider than the box
  if (fit === 'cover' && natural.width && natural.height && box.height)
    width = Math.max(box.width, (box.height * natural.width) / natural.height);
  return Math.round(width * pixelRatio);
}

// The srcset naming exactly one candidate of the given width, or null when no copy should be asked for.
export function imageSrcset(src: string | null | undefined, width: number): string | null {
  if (!isScalable(src) || !Number.isInteger(width) || width < MIN_WIDTH || width > MAX_WIDTH) return null;
  return `${src}?w=${width} ${width}w`;
}
