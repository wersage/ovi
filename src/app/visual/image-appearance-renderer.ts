import {
  readImageAppearance,
  imageAppearanceKey,
  imageBorderWidthCss,
  imageRadiusCss
} from '../image-appearance';
import { imageSrcset, isScalable, neededImageWidth } from '../responsive-images';

export function renderImageAppearance(root: HTMLElement, fields: Record<string, string>) {
  for (const image of root.querySelectorAll<HTMLImageElement>('img[data-cms-image]')) {
    // a block that wraps other blocks must not restyle the pictures of its children
    if (root.tagName === 'PROJECT-BLOCK-CONTENT' && image.closest('project-block-content') !== root) continue;
    const key = image.dataset['cmsImage'] || '';
    if (!imageAppearanceKey(key, 'radius')) continue;
    const appearance = readImageAppearance(fields, key);
    image.style.borderRadius = imageRadiusCss(fields, key);
    image.style.borderStyle = 'solid';
    image.style.borderColor = appearance.borderColor;
    image.style.borderWidth = imageBorderWidthCss(fields, key);
    image.style.boxSizing = 'border-box';
    useScaledCopy(image);
  }
}

const SETTLE_MS = 200;
const pending = new WeakMap<HTMLImageElement, number>();

function apply(image: HTMLImageElement, src: string | null, srcset: string) {
  if (image.getAttribute('src') !== src) return;
  image.dataset['scaledFor'] = src || '';
  image.setAttribute('srcset', srcset);
}

// Ask for the copy that is exactly as wide as the image is shown, so the browser never has to scale it.
function useScaledCopy(image: HTMLImageElement) {
  if (!isScalable(image.getAttribute('src'))) {
    // a copy asked for the previous picture must not outlive it
    image.removeAttribute('srcset');
    image.removeAttribute('sizes');
    return;
  }
  const style = getComputedStyle(image),
    rect = image.getBoundingClientRect();
  const border = (a: string, b: string) => parseFloat(a) + parseFloat(b);
  const box = {
    width: rect.width - border(style.borderLeftWidth, style.borderRightWidth),
    height: rect.height - border(style.borderTopWidth, style.borderBottomWidth)
  };
  if (box.width <= 0) return;
  const width = neededImageWidth(
    box,
    { width: image.naturalWidth, height: image.naturalHeight },
    style.objectFit,
    window.devicePixelRatio || 1
  );
  const src = image.getAttribute('src'),
    srcset = imageSrcset(src, width);
  if (!srcset) return;
  const sizes = Math.round(box.width * 10) / 10 + 'px';
  if (image.getAttribute('sizes') !== sizes) image.setAttribute('sizes', sizes);
  if (image.getAttribute('srcset') === srcset) return;
  // A new picture is applied at once. While a page is being resized the width changes all the time, and asking
  // for a new copy at every step makes the picture flicker, so only the width it settles on is requested.
  clearTimeout(pending.get(image));
  if (image.dataset['scaledFor'] !== src || !image.hasAttribute('srcset')) apply(image, src, srcset);
  else pending.set(image, window.setTimeout(() => apply(image, src, srcset), SETTLE_MS));
  // the picture's proportions are only known once it has loaded, which can change how wide a covering image must be
  if (!image.dataset['scaledCopy']) {
    image.dataset['scaledCopy'] = 'true';
    image.addEventListener('load', () => useScaledCopy(image));
  }
}
