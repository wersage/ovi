export const SPACER_MIN_HEIGHT = 4;
export const SPACER_MAX_HEIGHT = 600;
const SPACER_DEFAULT_HEIGHT = 48;
export const SPACER_PRESETS = [4, 8, 16, 24, 32, 48, 64, 96, 128] as const;

export function spacerPreset(value: unknown): number | null {
  const size = Number(value);
  return SPACER_PRESETS.some(preset => preset === size) ? size : null;
}

// A spacer may have a height of its own on a small computer, a tablet and a phone; without one it keeps the main height.
type SpacerDevice = 'desktop' | 'laptop' | 'tablet' | 'phone';
export const SPACER_HEIGHT_FIELD = {
  desktop: 'height',
  laptop: 'height-laptop',
  tablet: 'height-tablet',
  phone: 'height-phone'
} as const;
export const spacerField = (device: SpacerDevice) => SPACER_HEIGHT_FIELD[device];
// A spacer of 96 is 64 and 48 is 32 on a phone unless the phone has a height of its own.
const SPACER_PHONE_SIZE: Record<number, number> = { 96: 64, 48: 32 };
export function spacerHeightFor(fields: Record<string, string>, device: SpacerDevice): number {
  const own = device === 'desktop' ? '' : fields[SPACER_HEIGHT_FIELD[device]];
  const height = spacerHeight(own ? own : fields['height']);
  return device === 'phone' && !own ? (SPACER_PHONE_SIZE[height] ?? height) : height;
}

export function spacerHeight(value: unknown): number {
  if (value === undefined || value === null || value === '') return SPACER_DEFAULT_HEIGHT;
  const height = Number(value);
  return Number.isFinite(height)
    ? Math.max(SPACER_MIN_HEIGHT, Math.min(SPACER_MAX_HEIGHT, Math.round(height)))
    : SPACER_DEFAULT_HEIGHT;
}
