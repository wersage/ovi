import { BREAKPOINT } from '../breakpoints';
import { ElementPosition, positionDevice } from './element-position';
import { positionForElement } from './brief-layout';
import { offsetIgnored, positionIgnored, shiftIntoPage } from './position-safety';

export function layoutTargets(root: HTMLElement): Map<string, HTMLElement> {
  const targets = new Map<string, HTMLElement>();
  // An inner block is one element of its own, the key "box": its width, height and shift are saved in its own block.
  const box =
    root.tagName === 'PROJECT-BLOCK-CONTENT'
      ? root.hasAttribute('data-cms-box')
        ? root
        : null
      : root.querySelector<HTMLElement>('project-block-content[data-cms-box]');
  if (box && (box === root || box.closest<HTMLElement>('[data-block-id]') === root)) targets.set('box', box);
  for (const marker of root.querySelectorAll<HTMLElement>('[data-cms-field],[data-cms-image]')) {
    if (
      root.dataset['blockId'] &&
      marker.closest<HTMLElement>('[data-block-id]')?.dataset['blockId'] !== root.dataset['blockId']
    )
      continue;
    // A block that wraps other blocks (an empty block) must not take over its children's elements.
    if (root.tagName === 'PROJECT-BLOCK-CONTENT' && marker.closest('project-block-content') !== root)
      continue;
    const key = marker.dataset['cmsField'] || marker.dataset['cmsImage'];
    if (!key || targets.has(key) || key.endsWith('-icon')) continue;
    let element = marker;
    if (marker.dataset['cmsImage']) element = marker.closest('figure') || marker;
    else if (marker.tagName === 'PROJECT-HEADING')
      element = marker.querySelector<HTMLElement>('h1,h2,h3') || marker;
    else if (marker.tagName === 'PROJECT-NOTE-CARD')
      element = marker.querySelector<HTMLElement>('.project-note-card') || marker;
    else if (marker.tagName === 'RICH-HEADING-CONTENT') element = marker.parentElement || marker;
    else if (marker.tagName === 'SPAN' && /^item-\d+$/.test(key)) element = marker.closest('li') || marker;
    targets.set(key, element);
  }
  return targets;
}
// Offsets and sizes are scaled to the current column, which gives fractions. A fractional translate makes the
// browser resample the element, and thin borders turn blurry, so everything is applied in whole pixels.
export function applyElementPosition(element: HTMLElement, position: ElementPosition) {
  // pixels first: the columns are worked out from them (see placeOnColumns)
  element.classList.remove('cms-gridded', 'cms-gridded--width');
  element.style.removeProperty('--cms-col-start');
  element.style.removeProperty('--cms-col-span');
  const x = Math.round(position.x);
  element.classList.toggle('cms-positioned', x !== 0);
  element.classList.toggle('cms-sized', position.width !== undefined);
  element.classList.toggle('cms-height', position.height !== undefined);
  if (x !== 0) element.style.setProperty('--cms-position-x', x + 'px');
  else element.style.removeProperty('--cms-position-x');
  if (position.width !== undefined)
    element.style.setProperty('--cms-element-width', Math.round(position.width) + 'px');
  else element.style.removeProperty('--cms-element-width');
  if (position.height !== undefined)
    element.style.setProperty('--cms-element-height', Math.round(position.height) + 'px');
  else element.style.removeProperty('--cms-element-height');
  element.style.removeProperty('--cms-position-y');
}

// From 992px the elements of a block (one under another) stand on the twelve columns of that block: the column an element
// starts at and the number of columns it takes are written as --cms-col-start and --cms-col-span, and the style sheet
// (.cms-gridded in styles.css) turns them into exact edges. What was shifted or sized by hand is saved in pixels for a
// width (and scaled); here it is rounded to the nearest columns.
const GUTTER = 24;
function placeOnColumns(element: HTMLElement, position: ElementPosition) {
  const cell = element.closest<HTMLElement>('.inline-row--stack > .inline-row-cell'),
    parent = element.parentElement;
  if (!cell || !parent) return;
  const box = cell.getBoundingClientRect(),
    frame = parent.getBoundingClientRect();
  // the percentages of the style sheet are of the parent: it has to be as wide as the block
  if (Math.abs(frame.width - box.width) > 1 || Math.abs(frame.left - box.left) > 1) return;
  const column = (box.width - 11 * GUTTER) / 12;
  if (column < 8) return;
  const pitch = column + GUTTER,
    rect = element.getBoundingClientRect();
  const index = (value: number, offset: number) => Math.max(0, Math.min(11, Math.round((value - offset) / pitch)));
  const start = index(rect.left - box.left, 0);
  let span: number | null = null;
  if (position.width !== undefined) {
    const end = Math.max(start, index(rect.right - box.left, column));
    span = end - start + 1;
    // A width typed in pixels (an icon of 48 in a card whose columns are 10px) is kept as it is. One column scales
    // exactly, and in a narrow cell (columns thinner than the gutter) the grid says nothing about sizes, so a width
    // that is not the columns themselves was set by hand.
    const snapped = span * column + (span - 1) * GUTTER;
    if ((span === 1 || column < GUTTER) && Math.abs(rect.width - snapped) > 1) span = null;
  }
  element.style.setProperty('--cms-col-start', String(start));
  element.classList.add('cms-gridded');
  if (span !== null) {
    element.style.setProperty('--cms-col-span', String(span));
    element.classList.add('cms-gridded--width');
  }
}

export class PositionRenderer {
  private targets = new Set<HTMLElement>();
  private observer: ResizeObserver;
  constructor(
    private root: HTMLElement,
    private fields: () => Record<string, string>
  ) {
    this.observer = new ResizeObserver(() => this.refresh());
    this.observer.observe(root);
    // The width of the window changes the size of a saved width at once, not a frame later: a picture that was
    // wide for a big screen must not hold the page wider than the window while it is narrowed.
    this.view = root.ownerDocument.defaultView;
    this.view?.addEventListener('resize', this.onResize);
  }
  private view: Window | null;
  private readonly onResize = () => this.refresh();
  refresh() {
    const targets = layoutTargets(this.root),
      device = positionDevice(this.root.ownerDocument.defaultView?.innerWidth || 1280),
      next = new Set(targets.values());
    for (const element of this.targets)
      if (!next.has(element)) {
        this.observer.unobserve(element);
        element.removeAttribute('data-layout-key');
        if (!element.hasAttribute('data-layout-moving')) applyElementPosition(element, { x: 0, y: 0 });
      }
    for (const [key, element] of targets) {
      element.dataset['layoutKey'] = key;
      if (!element.hasAttribute('data-layout-moving')) {
        const view = this.root.ownerDocument.defaultView,
          viewport = view?.innerWidth || 1280;
        const saved = positionForElement(this.fields(), device, key, element);
        // What was saved for another layout must not break this one (see position-safety.ts).
        const ignored = positionIgnored(viewport, element, key);
        const sideways = !ignored && saved.x !== 0 && offsetIgnored(viewport, element);
        element.toggleAttribute('data-layout-ignored', ignored || sideways);
        const position = ignored
          ? { x: 0, y: 0, ...(saved.height === undefined ? {} : { height: saved.height }) }
          : sideways
            ? { ...saved, x: 0 }
            : saved;
        applyElementPosition(element, position);
        // A shift never takes an element out of the page.
        if (position.x !== 0) {
          const x = shiftIntoPage(Math.round(position.x), element.getBoundingClientRect(), {
            left: 0,
            right: this.root.ownerDocument.documentElement.clientWidth
          });
          if (x !== Math.round(position.x)) applyElementPosition(element, { ...position, x });
        }
        if (!ignored && viewport >= BREAKPOINT.desktop && (position.width !== undefined || position.x !== 0))
          placeOnColumns(element, position);
        // Keep a saved desktop width inside the page when the viewport becomes narrower.
        if (position.width !== undefined) {
          const rect = element.getBoundingClientRect(),
            page = this.root.getBoundingClientRect();
          // the width stays inside the frame the element stands in (the columns of the page: 80px margins), not just
          // inside the window, so a picture stretched over the 12 columns of a computer ends at the last column on a
          // smaller screen too
          const frame = element.parentElement?.getBoundingClientRect(),
            limit = Math.min(
              page.right,
              this.root.ownerDocument.documentElement.clientWidth,
              frame && frame.width > 0 ? frame.right : Infinity
            );
          const available = Math.max(1, limit - Math.max(0, rect.left));
          if (rect.width > available)
            element.style.setProperty('--cms-element-width', Math.floor(available) + 'px');
        }
      }
      if (!this.targets.has(element)) this.observer.observe(element);
    }
    this.targets = next;
  }
  destroy() {
    this.view?.removeEventListener('resize', this.onResize);
    this.observer.disconnect();
  }
}
