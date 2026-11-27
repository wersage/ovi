const IMAGE_APPEARANCE_DEFAULTS = { radius: 16, borderWidth: 1, borderColor: '#b8ccd1' };
export const IMAGE_CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;
export type ImageCorner = (typeof IMAGE_CORNERS)[number];
export const IMAGE_SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type ImageSide = (typeof IMAGE_SIDES)[number];
type ImageAppearanceProperty =
  | 'radius'
  | 'border-width'
  | 'border-color'
  | `radius-${ImageCorner}`
  | `border-width-${ImageSide}`;
export function imageAppearanceKey(imageKey: string, property: ImageAppearanceProperty): string | null {
  return /^image(?:-[1-9]\d*)?-src$/.test(imageKey) ? imageKey.replace(/-src$/, '-') + property : null;
}
export function readImageAppearance(fields: Record<string, string>, imageKey: string) {
  const number = (property: ImageAppearanceProperty, fallback: number, max: number) => {
    const key = imageAppearanceKey(imageKey, property),
      raw = key ? fields[key] : undefined;
    return raw !== undefined && /^\d+$/.test(raw) && Number(raw) <= max ? Number(raw) : fallback;
  };
  const key = imageAppearanceKey(imageKey, 'border-color'),
    color = key ? fields[key] || '' : '';
  return {
    radius: number('radius', 16, 240),
    borderWidth: number('border-width', 1, 20),
    borderColor: /^#[\da-f]{6}$/i.test(color) ? color.toLowerCase() : IMAGE_APPEARANCE_DEFAULTS.borderColor
  };
}

export const imageCornerKey = (imageKey: string, corner: ImageCorner) =>
  imageAppearanceKey(imageKey, `radius-${corner}`);

// A corner is its own value once any corner has been set; the others follow the uniform radius until set.
export function readImageCorners(fields: Record<string, string>, imageKey: string) {
  const uniform = readImageAppearance(fields, imageKey).radius;
  const set = (corner: ImageCorner) => {
    const key = imageCornerKey(imageKey, corner),
      raw = key ? fields[key] : undefined;
    return raw !== undefined && /^\d+$/.test(raw) && Number(raw) <= 240 ? Number(raw) : null;
  };
  const values = IMAGE_CORNERS.map(corner => set(corner));
  const [topLeft, topRight, bottomRight, bottomLeft] = values.map(value => value ?? uniform);
  return { independent: values.some(value => value !== null), topLeft, topRight, bottomRight, bottomLeft };
}

// The CSS border-radius for an image: one value, or four when the corners differ.
export function imageRadiusCss(fields: Record<string, string>, imageKey: string): string {
  const corners = readImageCorners(fields, imageKey);
  return corners.independent
    ? [corners.topLeft, corners.topRight, corners.bottomRight, corners.bottomLeft]
        .map(v => v + 'px')
        .join(' ')
    : readImageAppearance(fields, imageKey).radius + 'px';
}

export const imageSideKey = (imageKey: string, side: ImageSide) =>
  imageAppearanceKey(imageKey, `border-width-${side}`);

// A side has its own width once any side has been set; the others follow the uniform width until set.
export function readImageSides(fields: Record<string, string>, imageKey: string) {
  const uniform = readImageAppearance(fields, imageKey).borderWidth;
  const set = (side: ImageSide) => {
    const key = imageSideKey(imageKey, side),
      raw = key ? fields[key] : undefined;
    return raw !== undefined && /^\d+$/.test(raw) && Number(raw) <= 20 ? Number(raw) : null;
  };
  const values = IMAGE_SIDES.map(side => set(side));
  const [top, right, bottom, left] = values.map(value => value ?? uniform);
  return { independent: values.some(value => value !== null), top, right, bottom, left };
}

// The CSS border-width for an image: one value, or four (top right bottom left) when the sides differ.
export function imageBorderWidthCss(fields: Record<string, string>, imageKey: string): string {
  const sides = readImageSides(fields, imageKey);
  return sides.independent
    ? [sides.top, sides.right, sides.bottom, sides.left].map(v => v + 'px').join(' ')
    : readImageAppearance(fields, imageKey).borderWidth + 'px';
}
