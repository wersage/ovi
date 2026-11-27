export const COLUMN_LAYOUTS = 'column-layouts';
export interface LayoutFrame {
  left: number;
  width: number;
}
export interface ColumnLayout {
  frameWidth: number;
  edges: number[];
}
type ColumnLayouts = Partial<Record<'desktop' | 'tablet', Record<string, ColumnLayout>>>;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

export function readColumnLayouts(value: string | undefined): ColumnLayouts {
  let raw: unknown;
  try {
    raw = JSON.parse(value || '{}');
  } catch {
    return {};
  }
  if (!record(raw)) return {};
  const next: ColumnLayouts = {};
  for (const [device, slots] of Object.entries(raw)) {
    if (!['desktop', 'tablet'].includes(device) || !record(slots)) return {};
    const clean: Record<string, ColumnLayout> = {};
    for (const [slot, layout] of Object.entries(slots)) {
      if (
        !['columns', 'copy-columns', 'images', 'notes', 'paragraphs', 'image-note'].includes(slot) ||
        !record(layout)
      )
        return {};
      const { frameWidth, edges } = layout;
      if (
        typeof frameWidth !== 'number' ||
        !Number.isFinite(frameWidth) ||
        frameWidth < 1 ||
        frameWidth > 8192 ||
        !Array.isArray(edges) ||
        edges.length < 2 ||
        edges.length > 46 ||
        edges.length % 2 ||
        edges.some(
          (edge, index) =>
            typeof edge !== 'number' ||
            !Number.isFinite(edge) ||
            Math.abs(edge) > 8192 ||
            (index > 0 && edge < edges[index - 1])
        )
      )
        return {};
      clean[slot] = { frameWidth, edges: [...edges] };
    }
    next[device as 'desktop' | 'tablet'] = clean;
  }
  return next;
}
export function writeColumnLayout(
  value: string | undefined,
  device: 'desktop' | 'tablet',
  slot: string,
  layout: ColumnLayout
): string {
  const next = readColumnLayouts(value);
  next[device] = { ...next[device], [slot]: layout };
  return JSON.stringify(next);
}
export function clearColumnLayout(value: string | undefined, slot: string): string {
  const next = readColumnLayouts(value);
  for (const device of ['desktop', 'tablet'] as const) {
    if (next[device]) {
      delete next[device]![slot];
      if (!Object.keys(next[device]!).length) delete next[device];
    }
  }
  return Object.keys(next).length ? JSON.stringify(next) : '';
}
function gridLines(frame: LayoutFrame): number[] {
  const column = (frame.width - 11 * 24) / 12,
    pitch = column + 24;
  return Array.from({ length: 12 }, (_, index) => [
    frame.left + index * pitch,
    frame.left + index * pitch + column
  ]).flat();
}
// Map both edges through the same columns as the cover, keeping gutters at 24px.
export function mapGridCoordinate(value: number, source: LayoutFrame, target: LayoutFrame): number {
  if (source.width === target.width) return value + target.left - source.left;
  const from = gridLines(source),
    to = gridLines(target);
  const nearest = from.reduce(
    (best, line, index) => (Math.abs(line - value) < Math.abs(from[best] - value) ? index : best),
    0
  );
  if (Math.abs(from[nearest] - value) <= 1.1) return to[nearest];
  let index = from.findIndex(line => line >= value) - 1;
  if (index < 0) index = value < from[0] ? 0 : from.length - 2;
  return to[index] + ((value - from[index]) / (from[index + 1] - from[index])) * (to[index + 1] - to[index]);
}
export function columnEdgesOnPage(layout: ColumnLayout, frame: LayoutFrame): number[] {
  return layout.edges.map(edge => mapGridCoordinate(edge, { left: 0, width: layout.frameWidth }, frame));
}
export function columnTemplate(layout: ColumnLayout, container: LayoutFrame, frame: LayoutFrame): string {
  const edges = [container.left, ...columnEdgesOnPage(layout, frame), container.left + container.width];
  let previous = container.left;
  return edges
    .slice(1)
    .map(edge => {
      const next = Math.max(previous, Math.min(container.left + container.width, edge)),
        width = next - previous;
      previous = next;
      return `minmax(0,${width}px)`;
    })
    .join(' ');
}
