import { BREAKPOINT, CONTENT_MAX_WIDTH } from '../breakpoints';
import { ElementPosition, elementPosition, ELEMENT_POSITIONS } from './element-position';
import { GridDevice } from './editor-grid';
import type { PositionDevice } from './element-position';
// the layout of a small computer is the one of a computer; only what was set by hand is kept apart
const flat = (device: PositionDevice): GridDevice => (device === 'laptop' ? 'desktop' : device);
import { COLUMN_LAYOUTS, columnEdgesOnPage, mapGridCoordinate, readColumnLayouts } from '../column-layout';

interface LayoutFrame {
  left: number;
  width: number;
}
type ContainerKind = 'brief' | 'results';
const DESKTOP_EDITOR_FRAME: LayoutFrame = { left: 80, width: 1105 };

export function mapBriefGridCoordinate(value: number, target: LayoutFrame): number {
  return mapGridCoordinate(value, DESKTOP_EDITOR_FRAME, target);
}

// Older drafts store pixels from the editor's fixed device previews.
// Use that column width as the reference until a new edit records it explicitly.
function referenceColumn(
  kind: ContainerKind,
  fields: Record<string, string>,
  device: GridDevice,
  key: string
): LayoutFrame {
  if (device === 'phone') return { left: 20, width: 335 };
  const container = device === 'desktop' ? 1062 : 705;
  const divider = Number(fields['divider-columns']),
    custom =
      Number.isFinite(divider) &&
      (divider >= 4 || (kind === 'brief' && fields['divider-columns'] === '0')) &&
      divider <= 600;
  const right = kind === 'brief' ? key.startsWith('task') : key !== 'title';
  const layout = readColumnLayouts(fields[COLUMN_LAYOUTS])[device]?.['columns'];
  if (layout?.edges.length === 2) {
    const left = device === 'desktop' ? 101.5 : 24,
      frame = device === 'desktop' ? DESKTOP_EDITOR_FRAME : { left: 40, width: 673 };
    const edges = columnEdgesOnPage(layout, frame);
    return right
      ? { left: edges[1], width: Math.max(1, left + container - edges[1]) }
      : { left, width: Math.max(1, edges[0] - left) };
  }
  let first: number, second: number, gap: number;
  if (custom) {
    gap = divider;
    first = ((container - gap) * (kind === 'brief' ? 519 : 470)) / (kind === 'brief' ? 930 : 880);
    second = ((container - gap) * (kind === 'brief' ? 411 : 410)) / (kind === 'brief' ? 930 : 880);
  } else if (device === 'desktop') {
    first = kind === 'brief' ? 519 : 470;
    second = kind === 'brief' ? 411 : 410;
    gap = container - first - second;
  } else {
    gap = 64;
    second = kind === 'brief' ? (container - gap) / 2 : Math.max(280, ((container - gap) * 0.75) / 1.75);
    first = container - gap - second;
  }
  const left = device === 'desktop' ? 101.5 : 24;
  return { left: left + (right ? first + gap : 0), width: right ? second : first };
}
export function briefReferenceWidth(fields: Record<string, string>, device: GridDevice, key: string): number {
  return referenceColumn('brief', fields, device, key).width;
}
export function resultsReferenceWidth(
  fields: Record<string, string>,
  device: GridDevice,
  key: string
): number {
  return referenceColumn('results', fields, device, key).width;
}

function scalePosition(
  position: ElementPosition,
  referenceWidth: number,
  columnWidth: number
): ElementPosition {
  const reference = position.referenceWidth || referenceWidth;
  const scale = columnWidth / reference;
  return {
    ...position,
    x: position.x * scale,
    y: 0,
    ...(position.width === undefined ? {} : { width: position.width * scale }),
    referenceWidth: columnWidth
  };
}
export function scaleBriefPosition(
  position: ElementPosition,
  fields: Record<string, string>,
  device: GridDevice,
  key: string,
  columnWidth: number
): ElementPosition {
  return scalePosition(position, briefReferenceWidth(fields, device, key), columnWidth);
}

function positionOnPage(
  kind: ContainerKind,
  position: ElementPosition,
  fields: Record<string, string>,
  key: string,
  column: LayoutFrame,
  pageFrame: LayoutFrame
): ElementPosition {
  const reference = referenceColumn(kind, fields, 'desktop', key);
  const source = scalePosition(position, reference.width, reference.width);
  const sourceLeft = reference.left + source.x;
  const left = mapBriefGridCoordinate(sourceLeft, pageFrame);
  const width =
    source.width === undefined
      ? undefined
      : mapBriefGridCoordinate(sourceLeft + source.width, pageFrame) - left;
  return {
    ...source,
    x: left - column.left,
    ...(width === undefined ? {} : { width: Math.max(1, width) }),
    referenceWidth: column.width
  };
}
export function briefPositionOnPage(
  position: ElementPosition,
  fields: Record<string, string>,
  key: string,
  column: LayoutFrame,
  pageFrame: LayoutFrame
): ElementPosition {
  return positionOnPage('brief', position, fields, key, column, pageFrame);
}
export function resultsPositionOnPage(
  position: ElementPosition,
  fields: Record<string, string>,
  key: string,
  column: LayoutFrame,
  pageFrame: LayoutFrame
): ElementPosition {
  return positionOnPage('results', position, fields, key, column, pageFrame);
}

function positionFromPage(
  kind: ContainerKind,
  position: ElementPosition,
  fields: Record<string, string>,
  key: string,
  column: LayoutFrame,
  pageFrame: LayoutFrame
): ElementPosition {
  const reference = referenceColumn(kind, fields, 'desktop', key),
    referenceWidth = reference.width;
  const left = mapGridCoordinate(column.left + position.x, pageFrame, DESKTOP_EDITOR_FRAME);
  const width =
    position.width === undefined
      ? undefined
      : mapGridCoordinate(column.left + position.x + position.width, pageFrame, DESKTOP_EDITOR_FRAME) - left;
  return {
    ...position,
    x: left - reference.left,
    ...(width === undefined ? {} : { width: Math.max(1, width) }),
    referenceWidth
  };
}
export function briefPositionFromPage(
  position: ElementPosition,
  fields: Record<string, string>,
  key: string,
  column: LayoutFrame,
  pageFrame: LayoutFrame
): ElementPosition {
  return positionFromPage('brief', position, fields, key, column, pageFrame);
}
export function resultsPositionFromPage(
  position: ElementPosition,
  fields: Record<string, string>,
  key: string,
  column: LayoutFrame,
  pageFrame: LayoutFrame
): ElementPosition {
  return positionFromPage('results', position, fields, key, column, pageFrame);
}

function pageLayoutFrame(element: HTMLElement): LayoutFrame {
  const document = element.ownerDocument,
    view = document.defaultView!,
    width = document.documentElement.clientWidth;
  const cover = document.querySelector<HTMLElement>('.hero');
  if (cover) {
    const bounds = cover.getBoundingClientRect();
    return { left: bounds.left, width: bounds.width };
  }
  const content = Math.min(CONTENT_MAX_WIDTH, width - (view.innerWidth < BREAKPOINT.wide ? 80 : 160));
  return { left: (width - content) / 2, width: content };
}

function elementColumn(
  element: HTMLElement,
  key: string
): { kind: ContainerKind; column: LayoutFrame } | null {
  const article = element.closest('article');
  if (article?.parentElement?.classList.contains('brief')) {
    const bounds = article.getBoundingClientRect();
    return { kind: 'brief', column: { left: bounds.left, width: bounds.width } };
  }
  const results = element.closest<HTMLElement>('.results');
  if (!results) return null;
  const content = results.querySelector<HTMLElement>('.results__content');
  if (key !== 'title' && content) {
    const bounds = content.getBoundingClientRect();
    return { kind: 'results', column: { left: bounds.left, width: bounds.width } };
  }
  const bounds = results.getBoundingClientRect(),
    style = results.ownerDocument.defaultView!.getComputedStyle(results);
  const first = style.display === 'grid' ? parseFloat(style.gridTemplateColumns) : bounds.width;
  return {
    kind: 'results',
    column: { left: bounds.left, width: Number.isFinite(first) ? first : bounds.width }
  };
}

export function positionForElement(
  fields: Record<string, string>,
  device: PositionDevice,
  key: string,
  element: HTMLElement
): ElementPosition {
  const position = elementPosition(fields[ELEMENT_POSITIONS], device, key),
    context = elementColumn(element, key);
  const cell = element.closest<HTMLElement>('.inline-row-cell');
  if (cell) {
    const width = cell.getBoundingClientRect().width;
    return position.referenceWidth ? scalePosition(position, position.referenceWidth, width) : position;
  }
  if (!context) return position;
  const { kind, column } = context;
  if (flat(device) === 'desktop' && (position.x || position.width !== undefined))
    return positionOnPage(kind, position, fields, key, column, pageLayoutFrame(element));
  return scalePosition(position, referenceColumn(kind, fields, flat(device), key).width, column.width);
}

export function positionToStore(
  position: ElementPosition,
  fields: Record<string, string>,
  device: PositionDevice,
  key: string,
  element: HTMLElement
): ElementPosition {
  const cell = element.closest<HTMLElement>('.inline-row-cell');
  if (cell) return { ...position, referenceWidth: cell.getBoundingClientRect().width };
  const context = elementColumn(element, key);
  if (flat(device) !== 'desktop' || !context) return position;
  return positionFromPage(context.kind, position, fields, key, context.column, pageLayoutFrame(element));
}
