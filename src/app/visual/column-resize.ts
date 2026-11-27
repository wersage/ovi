import { isStacked } from '../breakpoints';
import { ColumnLayout, LayoutFrame } from '../column-layout';
import { DividerEdge, gridGeometry, GridSettings } from './editor-grid';

export interface ColumnResize {
  layout: ColumnLayout;
  frame: LayoutFrame;
  container: LayoutFrame;
  index: number;
  device: 'desktop' | 'tablet';
  slot: string;
}
export function columnPageFrame(element: HTMLElement): LayoutFrame {
  const cover = element.ownerDocument.querySelector<HTMLElement>('.hero'),
    bounds = (cover || element).getBoundingClientRect();
  return { left: bounds.left + (element.ownerDocument.defaultView?.scrollX || 0), width: bounds.width };
}
export function captureColumnResize(element: HTMLElement | null | undefined): ColumnResize | null {
  const parent = element?.parentElement,
    view = element?.ownerDocument.defaultView;
  if (!element || !parent || !view || isStacked(view.innerWidth) || !parent.hasAttribute('internalColumns'))
    return null;
  const bounds = parent.getBoundingClientRect(),
    divider = element.getBoundingClientRect(),
    style = view.getComputedStyle(parent);
  let widths: number[] = [];
  if (style.display === 'grid')
    widths = style.gridTemplateColumns.split(/\s+/).map(value => parseFloat(value));
  else if (style.display === 'flex' && style.flexDirection === 'row')
    widths = [...parent.children].map(child => child.getBoundingClientRect().width);
  if (
    widths.length < 3 ||
    widths.some(width => !Number.isFinite(width)) ||
    Math.abs(widths.reduce((a, b) => a + b, 0) - bounds.width) > 2
  )
    return null;
  const frame = columnPageFrame(parent),
    container = { left: bounds.left + view.scrollX, width: bounds.width };
  let position = container.left;
  const edges = widths.slice(0, -1).map(width => (position += width) - frame.left);
  const index = edges.findIndex(edge => Math.abs(edge + frame.left - divider.left - view.scrollX) < 1);
  if (index < 0 || index + 1 >= edges.length || Math.abs(edges[index + 1] - edges[index] - divider.width) > 1)
    return null;
  return {
    layout: { frameWidth: frame.width, edges },
    frame,
    container,
    index,
    device: 'desktop',
    slot: element.dataset['dividerSlot']!
  };
}
function edgeBounds(resize: ColumnResize, edge: DividerEdge) {
  const { edges } = resize.layout,
    index = resize.index,
    left = edges[index] + resize.frame.left,
    right = edges[index + 1] + resize.frame.left;
  const previous = index > 0 ? edges[index - 1] + resize.frame.left : resize.container.left;
  const next =
    index + 2 < edges.length
      ? edges[index + 2] + resize.frame.left
      : resize.container.left + resize.container.width;
  return edge === 'start'
    ? { min: Math.max(previous + 8, right - 600), max: right - 4, current: left }
    : { min: left + 4, max: Math.min(next - 8, left + 600), current: right };
}
export function resizeColumnEdge(
  resize: ColumnResize,
  edge: DividerEdge,
  coordinate: number,
  grid: GridSettings,
  width: number,
  bypass = false
) {
  const bounds = edgeBounds(resize, edge),
    raw = Math.max(bounds.min, Math.min(bounds.max, coordinate));
  const lines =
    !bypass && grid.enabled && grid.snap && grid.showColumns
      ? gridGeometry(grid, width).lines.filter(line => line >= bounds.min && line <= bounds.max)
      : [];
  const line = lines.length
    ? lines.reduce((best, next) => (Math.abs(next - raw) < Math.abs(best - raw) ? next : best))
    : null;
  const edges = [...resize.layout.edges];
  edges[resize.index + (edge === 'end' ? 1 : 0)] = (line ?? raw) - resize.frame.left;
  return {
    layout: { ...resize.layout, edges },
    size: Math.round(edges[resize.index + 1] - edges[resize.index]),
    line
  };
}
export function dragColumnEdge(
  resize: ColumnResize,
  edge: DividerEdge,
  delta: number,
  grid: GridSettings,
  width: number,
  bypass = false
) {
  return resizeColumnEdge(resize, edge, edgeBounds(resize, edge).current + delta, grid, width, bypass);
}
export function stepColumnEdge(
  resize: ColumnResize,
  edge: DividerEdge,
  direction: 1 | -1,
  grid: GridSettings,
  width: number,
  large = false,
  bypass = false
) {
  const bounds = edgeBounds(resize, edge);
  if (bypass || !grid.enabled || !grid.snap || !grid.showColumns)
    return dragColumnEdge(resize, edge, direction * (large ? 32 : 8), grid, width, true);
  const lines = gridGeometry(grid, width)
    .lines.filter(
      line => line >= bounds.min && line <= bounds.max && (line - bounds.current) * direction > 0.5
    )
    .sort((a, b) => (a - b) * direction);
  return resizeColumnEdge(
    resize,
    edge,
    lines[Math.min(large ? 3 : 0, lines.length - 1)] ?? bounds.current,
    grid,
    width
  );
}
