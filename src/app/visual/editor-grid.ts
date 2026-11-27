export type GridDevice = 'desktop' | 'tablet' | 'phone';
// What the editor shows the page at. A small computer (1024) has a grid of its own, but is a computer for positions.
export type GridView = GridDevice | 'laptop';
interface GridProfile {
  columns: number;
  gutter: number;
  margin: number;
  rowStep: number;
}
export interface GridSettings extends GridProfile {
  enabled: boolean;
  snap: boolean;
  showColumns: boolean;
  showRows: boolean;
  color: string;
  opacity: number;
}
export interface GridPreferences {
  enabled: boolean;
  snap: boolean;
  showColumns: boolean;
  showRows: boolean;
  color: string;
  opacity: number;
  profiles: Record<GridView, GridProfile>;
}
export const GRID_STORAGE_KEY = 'portfolio.cms.visual-grid.v1';
export const GRID_DEFAULTS: GridPreferences = {
  enabled: false,
  snap: false,
  showColumns: true,
  showRows: true,
  color: '#4d82de',
  opacity: 12,
  profiles: {
    // The page stands on these: the margins of the content, the columns of its text, the gap between them.
    desktop: { columns: 12, gutter: 24, margin: 80, rowStep: 8 },
    laptop: { columns: 12, gutter: 24, margin: 40, rowStep: 8 },
    tablet: { columns: 8, gutter: 24, margin: 40, rowStep: 8 },
    phone: { columns: 4, gutter: 16, margin: 20, rowStep: 8 }
  }
};
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const number = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.round(value)))
    : fallback;
const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
export function normalizeGrid(value: unknown, device: GridView = 'desktop'): GridSettings {
  const raw = object(value),
    defaults = GRID_DEFAULTS.profiles[device];
  return {
    enabled: bool(raw['enabled'], false),
    snap: bool(raw['snap'], false),
    showColumns: bool(raw['showColumns'], true),
    showRows: bool(raw['showRows'], true),
    color:
      typeof raw['color'] === 'string' && /^#[\da-f]{6}$/i.test(raw['color'])
        ? raw['color']
        : GRID_DEFAULTS.color,
    opacity: number(raw['opacity'], 12, 3, 40),
    columns: number(raw['columns'], defaults.columns, 1, 24),
    gutter: number(raw['gutter'], defaults.gutter, 0, 96),
    margin: number(raw['margin'], defaults.margin, 0, 240),
    rowStep: number(raw['rowStep'], 8, 4, 128)
  };
}
export function normalizeGridPreferences(value: unknown): GridPreferences {
  const raw = object(value),
    profiles = object(raw['profiles']),
    common = normalizeGrid(raw);
  const profile = (device: GridView): GridProfile => {
    // 992-1199 stands on 40px margins. For a while its default was 80: a margin of 80 saved for it in the browser is
    // that default, not a choice
    const saved = object(profiles[device]);
    const kept = device === 'laptop' && saved['margin'] === 80 ? { ...saved, margin: undefined } : saved;
    const { columns, gutter, margin, rowStep } = normalizeGrid(kept, device);
    return { columns, gutter, margin, rowStep };
  };
  return {
    enabled: common.enabled,
    snap: common.snap,
    showColumns: common.showColumns,
    showRows: common.showRows,
    color: common.color,
    opacity: common.opacity,
    profiles: {
      desktop: profile('desktop'),
      laptop: profile('laptop'),
      tablet: profile('tablet'),
      phone: profile('phone')
    }
  };
}
export function gridForDevice(preferences: GridPreferences, device: GridView): GridSettings {
  return { ...preferences, ...preferences.profiles[device] };
}
export function updateGrid(
  preferences: GridPreferences,
  device: GridView,
  change: Partial<GridSettings>
): GridPreferences {
  const next = normalizeGrid({ ...gridForDevice(preferences, device), ...change }, device),
    { columns, gutter, margin, rowStep, ...common } = next;
  return { ...common, profiles: { ...preferences.profiles, [device]: { columns, gutter, margin, rowStep } } };
}
export function gridGeometry(settings: GridSettings, width: number) {
  const safeWidth = Math.max(1, Number.isFinite(width) ? width : 1),
    margin = Math.min(settings.margin, Math.max(0, (safeWidth - settings.columns * 8) / 2));
  const contentWidth = safeWidth - 2 * margin,
    gutter =
      settings.columns === 1
        ? 0
        : Math.min(
            settings.gutter,
            Math.max(0, (contentWidth - settings.columns * 8) / (settings.columns - 1))
          );
  const columnWidth = (contentWidth - (settings.columns - 1) * gutter) / settings.columns,
    pitch = columnWidth + gutter;
  const lines = Array.from({ length: settings.columns }, (_, index) => [
    margin + index * pitch,
    margin + index * pitch + columnWidth
  ]).flat();
  return { margin, contentWidth, gutter, columnWidth, pitch, lines };
}
export type DividerEdge = 'start' | 'end';
function gridLengthFactor(axis: 'horizontal' | 'vertical', slope: number, edge: DividerEdge) {
  const factor = axis === 'vertical' && edge === 'start' ? slope : 1 + slope;
  return Number.isFinite(factor) && Math.abs(factor) > 0.001 ? factor : 1;
}
export function snapGridLength(
  value: number,
  settings: GridSettings,
  width: number,
  axis: 'horizontal' | 'vertical',
  origin = 0,
  min = 4,
  max = 600,
  bypass = false,
  slope = 0,
  edge: DividerEdge = 'end'
): { value: number; line: number | null } {
  const raw = Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
  if (
    bypass ||
    !settings.enabled ||
    !settings.snap ||
    !(axis === 'vertical' ? settings.showColumns : settings.showRows)
  )
    return { value: Math.round(raw), line: null };
  const factor = gridLengthFactor(axis, slope, edge),
    target = origin + raw * factor;
  const lines =
    axis === 'vertical'
      ? gridGeometry(settings, width).lines
      : Array.from(
          {
            length: Math.max(
              0,
              Math.floor((origin + max) / settings.rowStep) - Math.ceil((origin + min) / settings.rowStep) + 1
            )
          },
          (_, index) => (Math.ceil((origin + min) / settings.rowStep) + index) * settings.rowStep
        );
  const candidates = lines.filter(
    line => Math.round((line - origin) / factor) >= min && Math.round((line - origin) / factor) <= max
  );
  if (!candidates.length) return { value: Math.round(raw), line: null };
  const line = candidates.reduce((best, next) =>
    Math.abs(next - target) < Math.abs(best - target) ? next : best
  );
  return { value: Math.round((line - origin) / factor), line };
}
// Flexible neighbouring columns move both gap boundaries as its width changes.
// Convert pointer travel using the selected boundary's direction and speed.
export function dragGridLength(
  startSize: number,
  delta: number,
  settings: GridSettings,
  width: number,
  axis: 'horizontal' | 'vertical',
  origin = 0,
  min = 4,
  max = 600,
  bypass = false,
  slope = 0,
  edge: DividerEdge = 'end'
): { value: number; line: number | null } {
  const factor = axis === 'vertical' ? gridLengthFactor(axis, slope, edge) : edge === 'start' ? -1 : 1;
  const value = startSize + delta / factor;
  return snapGridLength(value, settings, width, axis, origin, min, max, bypass, slope, edge);
}
export function stepGridLength(
  value: number,
  direction: 1 | -1,
  settings: GridSettings,
  width: number,
  axis: 'horizontal' | 'vertical',
  origin = 0,
  large = false,
  bypass = false,
  slope = 0,
  edge: DividerEdge = 'end'
): number {
  if (
    bypass ||
    !settings.enabled ||
    !settings.snap ||
    !(axis === 'vertical' ? settings.showColumns : settings.showRows)
  )
    return Math.max(4, Math.min(600, value + direction * (large ? 32 : 8)));
  const values =
    axis === 'vertical'
      ? gridGeometry(settings, width).lines.map(line =>
          Math.round((line - origin) / gridLengthFactor(axis, slope, edge))
        )
      : Array.from({ length: Math.ceil(600 / settings.rowStep) + 1 }, (_, index) =>
          Math.round((Math.ceil((origin + 4) / settings.rowStep) + index) * settings.rowStep - origin)
        );
  const candidates = [...new Set(values)]
    .filter(next => next >= 4 && next <= 600 && (next - value) * direction > 0)
    .sort((a, b) => (a - b) * direction);
  return candidates[Math.min(large ? 3 : 0, candidates.length - 1)] ?? value;
}
