import { BREAKPOINT, deviceForWidth } from '../breakpoints';
import { gridGeometry, GridDevice, GridSettings } from './editor-grid';

export const ELEMENT_POSITIONS = 'element-positions';
export const ELEMENT_MIN_WIDTH = 48;
export const ELEMENT_MAX_WIDTH = 4096;
export interface ElementPosition {
  x: number;
  y: number;
  width?: number;
  height?: number;
  referenceWidth?: number;
}
// What was shifted or sized by hand is kept for each kind of screen. A small computer (992-1199) has a set of its own: until
// something is set there it uses what was set for a computer, and editing it never touches the computer.
export type PositionDevice = GridDevice | 'laptop';
type ElementPositions = Partial<Record<PositionDevice, Record<string, ElementPosition>>>;
export const positionDevice = (width: number): PositionDevice =>
  width >= BREAKPOINT.desktop && width < BREAKPOINT.wide ? 'laptop' : deviceForWidth(width);
const validPositionKey = (key: string) => key.length <= 80 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key);
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
export function readElementPositions(value: string | undefined): ElementPositions {
  let raw: unknown;
  try {
    raw = JSON.parse(value || '{}');
  } catch {
    return {};
  }
  if (!record(raw)) return {};
  const next: ElementPositions = {};
  for (const device of ['desktop', 'laptop', 'tablet', 'phone'] as const) {
    const entries = raw[device];
    if (!record(entries)) continue;
    const clean: Record<string, ElementPosition> = {};
    for (const [key, position] of Object.entries(entries).slice(0, 120)) {
      if (!validPositionKey(key) || !record(position)) continue;
      const { x, y, width, height, referenceWidth } = position;
      if (
        typeof x !== 'number' ||
        typeof y !== 'number' ||
        !Number.isInteger(x) ||
        !Number.isInteger(y) ||
        Math.abs(x) > 4096 ||
        Math.abs(y) > 4096
      )
        continue;
      if (
        width !== undefined &&
        (typeof width !== 'number' ||
          !Number.isInteger(width) ||
          width < ELEMENT_MIN_WIDTH ||
          width > ELEMENT_MAX_WIDTH)
      )
        continue;
      if (
        height !== undefined &&
        (typeof height !== 'number' ||
          !Number.isInteger(height) ||
          height < ELEMENT_MIN_WIDTH ||
          height > ELEMENT_MAX_WIDTH)
      )
        continue;
      if (
        referenceWidth !== undefined &&
        (typeof referenceWidth !== 'number' ||
          !Number.isFinite(referenceWidth) ||
          referenceWidth <= 0 ||
          referenceWidth > ELEMENT_MAX_WIDTH)
      )
        continue;
      if (x || width !== undefined || height !== undefined)
        clean[key] = {
          x,
          y: 0,
          ...(width === undefined ? {} : { width: width as number }),
          ...(height === undefined ? {} : { height: height as number }),
          ...(referenceWidth === undefined ? {} : { referenceWidth: referenceWidth as number })
        };
    }
    if (Object.keys(clean).length) next[device] = clean;
  }
  return next;
}
export function elementPosition(value: string | undefined, device: PositionDevice, key: string): ElementPosition {
  const all = readElementPositions(value);
  return all[device]?.[key] || (device === 'laptop' ? all.desktop?.[key] : undefined) || { x: 0, y: 0 };
}
export function writeElementPosition(
  value: string | undefined,
  device: PositionDevice,
  key: string,
  position: ElementPosition
): string {
  if (!validPositionKey(key)) return value || '';
  const next = readElementPositions(value),
    entries = { ...next[device] },
    x = Math.round(Math.max(-4096, Math.min(4096, position.x)));
  if (!Number.isFinite(x)) return value || '';
  const width =
    position.width === undefined
      ? undefined
      : Math.round(Math.max(ELEMENT_MIN_WIDTH, Math.min(ELEMENT_MAX_WIDTH, position.width)));
  if (width !== undefined && !Number.isFinite(width)) return value || '';
  const height =
    position.height === undefined
      ? undefined
      : Math.round(Math.max(ELEMENT_MIN_WIDTH, Math.min(ELEMENT_MAX_WIDTH, position.height)));
  if (height !== undefined && !Number.isFinite(height)) return value || '';
  const referenceWidth = position.referenceWidth;
  if (
    referenceWidth !== undefined &&
    (!Number.isFinite(referenceWidth) || referenceWidth <= 0 || referenceWidth > ELEMENT_MAX_WIDTH)
  )
    return value || '';
  if (x || width !== undefined || height !== undefined)
    entries[key] = {
      x,
      y: 0,
      ...(width === undefined ? {} : { width }),
      ...(height === undefined ? {} : { height }),
      ...(referenceWidth === undefined ? {} : { referenceWidth })
    };
  else delete entries[key];
  if (Object.keys(entries).length) next[device] = entries;
  else delete next[device];
  return Object.keys(next).length ? JSON.stringify(next) : '';
}
// snaps: extra edges (the cell, the image above) that an element can be aligned to besides grid lines.
export interface MoveBounds {
  left: number;
  right: number;
  snaps?: number[];
}
export function moveElementHorizontally(
  left: number,
  width: number,
  bounds: MoveBounds,
  grid: GridSettings,
  canvasWidth: number,
  bypass = false
) {
  const minX = bounds.left,
    maxX = Math.max(minX, bounds.right - width);
  let x = Math.max(minX, Math.min(maxX, left)),
    guideX: number | null = null;
  if (grid.enabled && grid.snap && grid.showColumns && !bypass) {
    const aligned = (bounds.snaps || []).flatMap(edge => [edge, edge - width]);
    const candidates = [...gridGeometry(grid, canvasWidth).lines, ...aligned].filter(
      line => line >= minX && line <= maxX
    );
    if (candidates.length) {
      x = candidates.reduce((best, line) => (Math.abs(line - x) < Math.abs(best - x) ? line : best));
      guideX = x;
    }
  }
  return { left: x, guideX };
}

export type ResizeEdge = 'left' | 'right';
export function resizeElementHeight(bottom: number, top: number, grid: GridSettings, bypass = false) {
  const min = top + ELEMENT_MIN_WIDTH,
    max = top + ELEMENT_MAX_WIDTH;
  let edge = Math.max(min, Math.min(max, bottom)),
    guideY: number | null = null;
  if (grid.enabled && grid.snap && grid.showRows && !bypass) {
    const first = Math.ceil(min / grid.rowStep) * grid.rowStep,
      last = Math.floor(max / grid.rowStep) * grid.rowStep;
    if (first <= last) {
      edge = Math.max(first, Math.min(last, Math.round(edge / grid.rowStep) * grid.rowStep));
      guideY = edge;
    }
  }
  return { height: Math.round(edge - top), guideY };
}
export function resizeElementHorizontally(
  edge: ResizeEdge,
  value: number,
  rect: { left: number; width: number },
  bounds: MoveBounds,
  grid: GridSettings,
  canvasWidth: number,
  bypass = false
) {
  const minimum = Math.min(ELEMENT_MIN_WIDTH, Math.max(1, bounds.right - bounds.left));
  const fixed =
    edge === 'left'
      ? Math.max(bounds.left + minimum, Math.min(bounds.right, rect.left + rect.width))
      : Math.max(bounds.left, Math.min(bounds.right - minimum, rect.left));
  const min = edge === 'left' ? Math.max(bounds.left, fixed - ELEMENT_MAX_WIDTH) : fixed + minimum;
  const max = edge === 'left' ? fixed - minimum : Math.min(bounds.right, fixed + ELEMENT_MAX_WIDTH);
  let next = Math.max(min, Math.min(max, value)),
    guideX: number | null = null;
  if (grid.enabled && grid.snap && grid.showColumns && !bypass) {
    // The content frame is narrower than the grid on wide screens, so its own edges are snap targets too.
    const lines = [
      ...gridGeometry(grid, canvasWidth).lines,
      bounds.left,
      bounds.right,
      ...(bounds.snaps || [])
    ].filter(line => line >= min && line <= max);
    if (lines.length) {
      next = lines.reduce((best, line) => (Math.abs(line - next) < Math.abs(best - next) ? line : best));
      guideX = next;
    }
  }
  return { left: edge === 'left' ? next : fixed, width: Math.round(Math.abs(next - fixed)), guideX };
}
