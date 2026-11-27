import { DividerAxis, dividerSize, dividerSlots } from '../internal-dividers';
import { deviceForWidth, isStacked, spacerScreenForWidth } from '../breakpoints';
import {
  Component,
  computed,
  signal,
  HostListener,
  afterEveryRender,
  afterNextRender,
  DestroyRef,
  inject,
  viewChild
} from '@angular/core';
import { CdkDrag, CdkDragHandle, CdkDragPreview, CdkDropList, CdkDragDrop } from '@angular/cdk/drag-drop';
import { Block, Project } from '../content';
import { BlockRow } from './block-row';
import {
  CONTAINER_CHILD_TYPES,
  GROUP_LIMIT,
  containerDirection,
  containerEntries,
  groupColumns,
  isContainer,
  isInlineElement,
  rowChildren,
  rowElements,
  rowRoots
} from '../inline-elements';
import { HeadingEditor } from '../components/heading-editor';
import { ColorField } from '../components/color-field';
import {
  IMAGE_CORNERS,
  IMAGE_SIDES,
  ImageCorner,
  ImageSide,
  imageAppearanceKey,
  imageCornerKey,
  imageSideKey,
  imageRadiusCss,
  readImageAppearance,
  readImageCorners,
  readImageSides
} from '../image-appearance';
import { HeadingEdit } from '../rich-heading';
import { BLOCK_TYPES } from '../block-schema';
import { PALETTE_MIME, PaletteDrag, palettePlacement } from './palette-drag';
import { dividerDropBounds } from './divider-drop';
import { spacerHeight, spacerHeightFor, spacerField, SPACER_MIN_HEIGHT, SPACER_MAX_HEIGHT } from '../spacer';
import { DividerEdge, normalizeGrid, snapGridLength, dragGridLength, stepGridLength } from './editor-grid';
import { GridOverlay } from './grid-overlay';
import { dividerGridAnchor } from './grid-anchor';
import { ElementMover } from './element-mover';
import { ELEMENT_POSITIONS } from './element-position';
import { COLUMN_LAYOUTS, writeColumnLayout } from '../column-layout';
import { ThemeService } from '../ui/theme';
import {
  captureColumnResize,
  ColumnResize,
  dragColumnEdge,
  resizeColumnEdge,
  stepColumnEdge
} from './column-resize';

function fieldStyleKey(key: string): string | null {
  if (key === 'goal-title') return 'goal-heading-style';
  if (key === 'task-title') return 'task-heading-style';
  if (key === 'title' || key === 'title-second-line') return 'heading-style';
  return key === 'body' || key === 'note' || key.endsWith('-note') ? key + '-style' : null;
}
interface InlineField {
  blockId: string;
  key: string;
  label: string;
  styleKey: string | null;
}
interface InlineBox {
  top: number;
  left: number;
  width: number;
  fontFamily: string;
  fontSize: string;
  lineHeight: string;
  fontWeight: string;
  color: string;
  background: string;
}
interface SelectedImage {
  blockId: string;
  key: string;
}
interface ImageBox {
  top: number;
  left: number;
  width: number;
  height: number;
  toolbarTop: number;
  toolbarLeft: number;
}
interface DividerSelection {
  blockId: string;
  field: string;
  index: number;
}
interface DividerBox {
  top: number;
  left: number;
  width: number;
  height: number;
  axis: DividerAxis;
  size: number;
}

@Component({
  selector: 'cms-canvas',
  imports: [
    ColorField,
    ElementMover,
    GridOverlay,
    BlockRow,
    HeadingEditor,
    CdkDrag,
    CdkDragHandle,
    CdkDragPreview,
    CdkDropList
  ],
  templateUrl: './canvas.html',
  styleUrl: './canvas.css'
})
export class Canvas {
  readonly project = signal<Project | null>(null);
  readonly selectedId = signal<string | null>(null);
  readonly busy = signal(false);
  readonly positionSelection = signal<{ blockId: string; key: string } | null>(null);
  readonly positionBlock = computed(() =>
    this.project()?.blocks.find(block => block.id === this.positionSelection()?.blockId)
  );
  readonly positionDragging = signal(false);
  readonly inline = signal<InlineField | null>(null);
  readonly box = signal<InlineBox | null>(null);
  readonly image = signal<SelectedImage | null>(null);
  readonly imageBox = signal<ImageBox | null>(null);
  readonly imageUploading = signal(false);
  readonly imageError = signal('');
  readonly imageAppearanceOpen = signal(false);
  readonly imageAppearance = computed(() => {
    const image = this.image();
    return readImageAppearance(
      this.project()?.blocks.find(block => block.id === image?.blockId)?.fields || {},
      image?.key || 'image-src'
    );
  });
  readonly imageFields = computed(
    () => this.project()?.blocks.find(block => block.id === this.image()?.blockId)?.fields || {}
  );
  private readonly mover = viewChild(ElementMover);
  // Size of the selected picture as shown now; only a picture block can be sized from the settings.
  readonly imageSize = computed(() => {
    const mover = this.mover(),
      box = mover?.box();
    if (!mover || !box || !mover.resizeHeight()) return null;
    return {
      width: Math.round(box.width),
      height: Math.round(box.height),
      customWidth: box.customWidth,
      customHeight: box.customHeight
    };
  });
  readonly imageFit = computed(() => (this.imageFields()['image-fit'] === 'contain' ? 'contain' : 'cover'));
  readonly imageCorners = computed(() =>
    readImageCorners(this.imageFields(), this.image()?.key || 'image-src')
  );
  readonly imageSides = computed(() => readImageSides(this.imageFields(), this.image()?.key || 'image-src'));
  readonly imageRadius = computed(() =>
    this.image()?.key.endsWith('-icon')
      ? '0'
      : imageRadiusCss(this.imageFields(), this.image()?.key || 'image-src')
  );
  readonly spacerHeight = spacerHeight;
  readonly spacerHeightFor = spacerHeightFor;
  // the screen the page is shown at: a spacer has a height for each
  readonly device = computed(() => deviceForWidth(this.canvasWidth()));
  // the screen a spacer's height is for: the computer, a small computer, a tablet or a phone
  readonly spacerScreen = computed(() => spacerScreenForWidth(this.canvasWidth()));
  // the field a height is stored in: the main one, or the one of a tablet or a phone
  private storedField(field: string, fields: Record<string, string> = {}) {
    const screen = this.spacerScreen();
    if (field === 'height') return spacerField(screen);
    return screen !== 'desktop' && field.startsWith('divider-') && dividerSize(fields[field + '-' + screen]) !== null
      ? field + '-' + screen
      : field;
  }
  readonly dividerSelection = signal<DividerSelection | null>(null);
  readonly dividerBox = signal<DividerBox | null>(null);
  readonly dividerEdges: DividerEdge[] = ['start', 'end'];
  readonly spacerResize = signal<{
    blockId: string;
    pointerId: number;
    startY: number;
    height: number;
    field: string;
    axis: DividerAxis;
    origin: number;
    slope: number;
    edge: DividerEdge;
    original: string;
    originalLayout: string;
    column: ColumnResize | null;
  } | null>(null);
  readonly grid = signal(normalizeGrid(null));
  readonly canvasWidth = signal(document.documentElement.clientWidth);
  readonly scrollPosition = signal(scrollY);
  readonly snapGuide = signal<{ axis: DividerAxis; line: number; size: number } | null>(null);
  private spacerHandle: HTMLElement | null = null;
  readonly rowRoots = rowRoots;
  readonly paletteDrag = signal<PaletteDrag | null>(null);
  readonly paletteLabel = computed(
    () => BLOCK_TYPES.find(block => block.type === this.paletteDrag()?.type)?.label || 'компонент'
  );
  readonly paletteDrop = signal<{
    beforeId: string | null;
    top: number;
    left: number;
    width: number;
    height?: number;
    innerBlockId?: string;
    slot?: string;
    rowParentId?: string;
    beforeRowId?: string | null;
    container?: boolean;
    line?: boolean;
    groupWith?: string;
    stackWith?: string;
  } | null>(null);
  private palettePointer: { x: number; y: number } | null = null;
  private paletteScrollFrame = 0;
  readonly inlineBlock = computed(() =>
    this.project()?.blocks.find(block => block.id === this.inline()?.blockId)
  );
  private hidden: HTMLElement | null = null;
  private frame = 0;
  private renderedScroll: string | null = null;
  private viewportSent = '';
  private observedImage: HTMLImageElement | null = null;
  private imageObserver = new ResizeObserver(() => this.refreshImageBox());
  // the page of the canvas wears the theme of the editor (the toolbar of the text editor uses its tokens)
  private readonly themes = inject(ThemeService);
  constructor() {
    // The page of the editor is as wide as the screen that was chosen (a scroll bar would take 15px of it, and the content
    // frame of a 1440px screen would be 1225px instead of 1280px). It scrolls with the wheel as before.
    document.documentElement.style.scrollbarWidth = 'none';
    afterNextRender(() => this.ready());
    afterEveryRender(() => {
      if (this.canvasWidth() !== document.documentElement.clientWidth)
        this.canvasWidth.set(document.documentElement.clientWidth);
      this.sendViewport();
      this.refreshBox();
      if (this.renderedScroll) {
        const element = this.blockElement(this.renderedScroll);
        if (element) {
          this.renderedScroll = null;
          element.scrollIntoView({ block: 'start', behavior: 'instant' });
        }
      }
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frame);
      this.endSpacerResize();
      this.stopPaletteDrag();
      this.imageObserver.disconnect();
      this.hidden?.classList.remove('canvas-target-hidden');
    });
  }
  label(block: Block) {
    if (block.type === 'container' && !rowChildren(this.project()?.blocks || [], block.id).length)
      return 'Пустой блок';
    return BLOCK_TYPES.find(type => type.type === block.type)?.label || block.type;
  }
  private blockElement(id: string) {
    return [...document.querySelectorAll<HTMLElement>('.canvas-block')].find(
      el => el.dataset['blockId'] === id
    );
  }
  private send(value: Record<string, unknown>) {
    if (parent !== window) parent.postMessage(value, location.origin);
  }
  ready() {
    this.send({ type: 'cms:ready' });
  }
  private sendViewport() {
    const viewport = {
        width: innerWidth,
        layoutWidth: document.documentElement.clientWidth,
        height: innerHeight
      },
      key = JSON.stringify(viewport);
    if (key !== this.viewportSent) {
      this.viewportSent = key;
      this.send({ type: 'cms:viewport', ...viewport });
    }
  }
  @HostListener('window:message', ['$event']) receive(event: MessageEvent) {
    if (event.origin !== location.origin || event.source !== parent) return;
    const data = event.data;
    if (data?.type === 'cms:render' && data.project && Array.isArray(data.project.blocks)) {
      this.grid.set(normalizeGrid(data.grid));
      if (!this.grid().enabled || !this.grid().snap) this.snapGuide.set(null);
      this.project.set(data.project);
      this.busy.set(!!data.busy);
      this.selectedId.set(data.selectedId || null);
      if (this.inline() && !data.project.blocks.some((block: Block) => block.id === this.inline()?.blockId))
        this.finish();
      const image = this.image();
      if (
        image &&
        (data.selectedId !== image.blockId ||
          !data.project.blocks.some((block: Block) => block.id === image.blockId && block.fields[image.key]))
      )
        this.finish();
      if (this.busy()) this.stopPaletteDrag();
      if (
        this.spacerResize() &&
        (this.busy() ||
          !data.project.blocks.some((block: Block) => block.id === this.spacerResize()?.blockId))
      )
        this.endSpacerResize();
      const divider = this.dividerSelection();
      if (divider && data.selectedId !== divider.blockId) this.finish();
    }
    if (data?.type === 'cms:select') {
      if (this.positionSelection()?.blockId !== data.blockId)
        this.positionSelection.set(!data.fieldKey && !data.imageKey ? this.blockPosition(data.blockId) : null);
      if (this.inline()?.blockId !== data.blockId) this.finish();
      this.selectedId.set(data.blockId || null);
      if (data.scroll) this.renderedScroll = data.blockId;
    }
    if (data?.type === 'cms:finish') this.finish();
    if (
      data?.type === 'cms:palette-start' &&
      typeof data.drag?.token === 'string' &&
      BLOCK_TYPES.some(block => block.type === data.drag?.type) &&
      !this.busy()
    ) {
      this.finish();
      this.paletteDrag.set(data.drag);
    }
    if (data?.type === 'cms:palette-end') this.stopPaletteDrag();
    if (data?.type === 'cms:palette-leave') this.clearPaletteTarget();
    if (data?.type === 'cms:image-uploaded') {
      this.imageUploading.set(false);
      if (this.image()?.blockId === data.blockId && this.image()?.key === data.imageKey)
        this.imageError.set(data.error || '');
    }
  }
  @HostListener('document:dragenter', ['$event'])
  @HostListener('document:dragover', ['$event'])
  paletteOver(event: DragEvent) {
    if (!this.acceptsPaletteDrag(event)) return;
    event.preventDefault();
    event.dataTransfer!.dropEffect = 'copy';
    this.palettePointer = { x: event.clientX, y: event.clientY };
    this.refreshPaletteTarget();
    if (!this.paletteScrollFrame) this.paletteScrollFrame = requestAnimationFrame(() => this.scrollPalette());
  }
  @HostListener('document:drop', ['$event']) insertPalette(event: DragEvent) {
    if (!this.acceptsPaletteDrag(event)) return;
    event.preventDefault();
    // A fast native drop can arrive before the parent's start message.
    // The parent also checks this unique token before accepting the insertion.
    let drag: PaletteDrag;
    try {
      drag = JSON.parse(event.dataTransfer!.getData(PALETTE_MIME));
    } catch {
      this.stopPaletteDrag();
      return;
    }
    if (typeof drag?.token !== 'string' || !BLOCK_TYPES.some(block => block.type === drag.type)) {
      this.stopPaletteDrag();
      return;
    }
    this.paletteDrag.set(drag);
    this.palettePointer = { x: event.clientX, y: event.clientY };
    this.refreshPaletteTarget();
    const target = this.paletteDrop();
    this.stopPaletteDrag();
    if (target)
      this.send({
        type: 'cms:palette-drop',
        componentType: drag.type,
        token: drag.token,
        beforeId: target.beforeId,
        innerBlockId: target.innerBlockId,
        slot: target.slot,
        rowParentId: target.rowParentId,
        beforeRowId: target.beforeRowId,
        groupWith: target.groupWith,
        stackWith: target.stackWith
      });
  }
  @HostListener('document:dragleave', ['$event']) paletteLeave(event: DragEvent) {
    if (
      event.clientX <= 0 ||
      event.clientX >= innerWidth ||
      event.clientY <= 0 ||
      event.clientY >= innerHeight
    )
      this.clearPaletteTarget();
  }
  private acceptsPaletteDrag(event: DragEvent) {
    return (
      !this.busy() &&
      !!this.project() &&
      this.project()!.blocks.length < 300 &&
      !!event.dataTransfer?.types.includes(PALETTE_MIME)
    );
  }
  private refreshPaletteTarget() {
    const point = this.palettePointer,
      page = document.querySelector<HTMLElement>('.canvas-page');
    if (!point || !page) return;
    const dragType = this.paletteDrag()?.type || '';
    if (CONTAINER_CHILD_TYPES.includes(dragType)) {
      // over an inner block: the element goes into it (a block cannot hold a block there)
      const innerCell =
        dragType === 'container'
          ? undefined
          : [...page.querySelectorAll<HTMLElement>('.inline-row-cell[data-row-item]')].find(cell => {
              const inner = this.project()?.blocks.find(block => block.id === cell.dataset['rowItem']);
              if (!inner || inner.type !== 'container') return false;
              const r = cell.getBoundingClientRect(),
                edge = Math.min(12, r.height * 0.15);
              return (
                point.x >= r.left && point.x <= r.right && point.y > r.top + edge && point.y < r.bottom - edge
              );
            });
      const innerHost = this.project()?.blocks.find(block => block.id === innerCell?.dataset['rowItem']);
      const innerTarget = innerCell && innerHost ? this.containerDropTarget(innerCell, innerHost, point) : null;
      if (innerTarget) {
        if (JSON.stringify(innerTarget) !== JSON.stringify(this.paletteDrop())) this.paletteDrop.set(innerTarget);
        return;
      }
      const root = [...page.querySelectorAll<HTMLElement>(':scope > .canvas-block')].find(element => {
        const r = element.getBoundingClientRect(),
          edge = Math.min(12, r.height * 0.15);
        return point.x >= r.left && point.x <= r.right && point.y > r.top + edge && point.y < r.bottom - edge;
      });
      const host = this.project()?.blocks.find(block => block.id === root?.dataset['blockId']);
      const target =
        root && host && isContainer(host.type) ? this.containerDropTarget(root, host, point) : null;
      if (target) {
        if (JSON.stringify(target) !== JSON.stringify(this.paletteDrop())) this.paletteDrop.set(target);
        return;
      }
    }
    if (isInlineElement(dragType)) {
      const root = [...page.querySelectorAll<HTMLElement>(':scope > .canvas-block')].find(element => {
        const r = element.getBoundingClientRect(),
          edge = Math.min(12, r.height * 0.15);
        return point.x >= r.left && point.x <= r.right && point.y > r.top + edge && point.y < r.bottom - edge;
      });
      const host = this.project()?.blocks.find(block => block.id === root?.dataset['blockId']);
      if (root && host && host.type !== 'spacer' && !isContainer(host.type)) {
        const row = root.querySelector<HTMLElement>('.inline-row'),
          frame = row || root.querySelector<HTMLElement>('.standalone-frame,.container') || root;
        const rect = frame.getBoundingClientRect(),
          cells = row
            ? [...row.querySelectorAll<HTMLElement>(':scope > .inline-row-cell')]
            : isInlineElement(host.type)
              ? [frame]
              : [];
        const before = cells.find(cell => point.x < this.cellCentre(cell, true));
        const beforeRowId = before?.dataset['rowItem'] || (before ? host.id : null),
          count = cells.length + 1,
          width = rect.width / count;
        const index = before ? cells.indexOf(before) : cells.length;
        this.paletteDrop.set({
          beforeId: null,
          rowParentId: host.id,
          beforeRowId,
          top: rect.top + scrollY,
          left: rect.left + scrollX + index * width,
          width,
          height: Math.max(48, rect.height)
        });
        return;
      }
    }
    if (this.paletteDrag()?.type === 'spacer') {
      const internal = this.internalDropTarget(point);
      if (internal) {
        this.paletteDrop.set(internal);
        return;
      }
    }
    const bounds = page.getBoundingClientRect();
    const blocks = [...page.querySelectorAll<HTMLElement>(':scope > .canvas-block')].map(element => {
      const rect = element.getBoundingClientRect();
      return { id: element.dataset['blockId']!, top: rect.top, bottom: rect.bottom };
    });
    const target = palettePlacement(blocks, point.y, bounds.top + 24);
    const value = {
      ...target,
      top: target.top + scrollY,
      left: bounds.left + scrollX + 12,
      width: Math.max(0, bounds.width - 24)
    };
    if (JSON.stringify(value) !== JSON.stringify(this.paletteDrop())) this.paletteDrop.set(value);
  }
  // A row cell can be wider than what it shows (a 600 px image in a full-width cell), so the
  // insertion side is decided by the visible content rather than by the cell box.
  private cellContent(cell: HTMLElement) {
    return (
      cell.querySelector<HTMLElement>(
        '.standalone-image,.standalone-image-empty,.standalone-text,.link-block,.project-note-card'
      ) || cell
    );
  }
  private cellCentre(cell: HTMLElement, horizontal: boolean) {
    const r = this.cellContent(cell).getBoundingClientRect();
    return horizontal ? (r.left + r.right) / 2 : (r.top + r.bottom) / 2;
  }
  // Drop position inside a block.
  // Empty: its whole area. Vertical block: beside an image or text a vertical line (a new column in that row),
  // above or below an element of a row a line inside its column, along the top or bottom edge of a row or
  // between rows a line for a whole new row. Row block: a line between cells.
  private containerDropTarget(root: HTMLElement, host: Block, point: { x: number; y: number }) {
    const row = root.querySelector<HTMLElement>('.inline-row'),
      area = (row || root).getBoundingClientRect();
    // the cells of this block, not those of an inner block
    const cells = row
      ? [...row.querySelectorAll<HTMLElement>('.inline-row-cell')].filter(cell => cell.closest('[data-row-host]') === row)
      : [];
    const base = { beforeId: null, rowParentId: host.id, container: true };
    if (!cells.length)
      return {
        ...base,
        beforeRowId: null,
        top: area.top + scrollY,
        left: area.left + scrollX,
        width: area.width,
        height: Math.max(48, area.height)
      };
    if (containerDirection(host) === 'vertical' && !isStacked(innerWidth)) {
      const blocks = this.project()?.blocks || [],
        order = rowElements(blocks, host).map(block => block.id),
        entries = containerEntries(blocks, host);
      const cellOf = (block: Block) => cells.find(cell => cell.dataset['rowItem'] === block.id)!;
      const boxOf = (items: Block[]) => {
        const rects = items.map(block => cellOf(block).getBoundingClientRect());
        return {
          left: Math.min(...rects.map(r => r.left)),
          right: Math.max(...rects.map(r => r.right)),
          top: Math.min(...rects.map(r => r.top)),
          bottom: Math.max(...rects.map(r => r.bottom))
        };
      };
      const after = (id: string) => order[order.indexOf(id) + 1] ?? null;
      const under = cells.find(cell => {
        const r = cell.getBoundingClientRect();
        return point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom;
      });
      const item = blocks.find(block => block.id === under?.dataset['rowItem']);
      if (under && item) {
        const group = entries.find(entry => entry.some(block => block.id === item.id))!,
          column = groupColumns(group).find(col => col.some(block => block.id === item.id))!,
          cell = under.getBoundingClientRect(),
          columnBox = boxOf(column),
          groupBox = boxOf(group);
        const strip = Math.min(12, (groupBox.bottom - groupBox.top) * 0.1),
          onRowEdge =
            group.length > 1 && (point.y < groupBox.top + strip || point.y > groupBox.bottom - strip);
        const content = this.cellContent(under).getBoundingClientRect(),
          across = (point.x - content.left) / Math.max(1, content.width);
        const sideDrop = item.type !== 'heading-description' && item.type !== 'advantages-section' && item.type !== 'spacer';
        if (!onRowEdge && sideDrop && (across < 0.25 || across > 0.75) && group.length < GROUP_LIMIT) {
          const first = across < 0.5;
          return {
            ...base,
            beforeRowId: first ? column[0].id : after(column[column.length - 1].id),
            groupWith: item.id,
            line: true,
            top: columnBox.top + scrollY,
            left: (first ? columnBox.left : columnBox.right) + scrollX - 1.5,
            width: 3,
            height: columnBox.bottom - columnBox.top
          };
        }
        if (!onRowEdge && group.length > 1) {
          const first = point.y < (cell.top + cell.bottom) / 2;
          return {
            ...base,
            beforeRowId: first ? item.id : after(item.id),
            stackWith: item.id,
            line: true,
            top: (first ? cell.top : cell.bottom) + scrollY - 1.5,
            left: cell.left + scrollX,
            width: cell.width,
            height: 3
          };
        }
      }
      const before = entries.find(entry => point.y < this.cellCentre(cellOf(entry[0]), false));
      const edge = before ? boxOf(before).top : boxOf(entries[entries.length - 1]).bottom;
      return {
        ...base,
        beforeRowId: before ? before[0].id : null,
        line: true,
        top: edge + scrollY - 1.5,
        left: area.left + scrollX,
        width: area.width,
        height: 3
      };
    }
    const horizontal = containerDirection(host) === 'row' && !isStacked(innerWidth);
    const before = cells.find(cell =>
      horizontal ? point.x < this.cellCentre(cell, true) : point.y < this.cellCentre(cell, false)
    );
    const ref = (before || cells[cells.length - 1]).getBoundingClientRect(),
      beforeRowId = before?.dataset['rowItem'] ?? null;
    if (horizontal)
      return {
        ...base,
        beforeRowId,
        line: true,
        top: area.top + scrollY,
        left: (before ? ref.left : ref.right) + scrollX - 1.5,
        width: 3,
        height: area.height
      };
    return {
      ...base,
      beforeRowId,
      line: true,
      top: (before ? ref.top : ref.bottom) + scrollY - 1.5,
      left: area.left + scrollX,
      width: area.width,
      height: 3
    };
  }
  private internalDropTarget(point: { x: number; y: number }) {
    const rect = (element: Element | null): DOMRect | null => {
      if (!element) return null;
      if (getComputedStyle(element).display === 'contents')
        element = element.querySelector('h1,h2,h3,.project-note-card') || element;
      const bounds = element.getBoundingClientRect();
      return bounds.width > 0 && bounds.height > 0 ? bounds : null;
    };
    for (const element of document.querySelectorAll<HTMLElement>('internal-divider[data-divider-slot]')) {
      const blockId = element.closest<HTMLElement>('[data-block-id]')?.dataset['blockId'];
      const block = this.project()?.blocks.find(block => block.id === blockId),
        slot = element.dataset['dividerSlot'];
      if (!block || !dividerSlots(block.type, block.fields).some(item => item.key === slot)) continue;
      let bounds: { left: number; top: number; width: number; height: number } | null = rect(element);
      const vertical = getComputedStyle(element).getPropertyValue('--divider-axis').trim() === 'vertical';
      if (!bounds || (vertical ? bounds.width : bounds.height) < 24) {
        const node = element.closest('.results__divider') || element,
          previous = rect(node.previousElementSibling),
          next = rect(node.nextElementSibling);
        if (previous && next)
          bounds = dividerDropBounds(previous, next, vertical ? 'vertical' : 'horizontal') || bounds;
      }
      if (
        !bounds ||
        bounds.width < 4 ||
        bounds.height < 4 ||
        point.x < bounds.left ||
        point.x > bounds.left + bounds.width ||
        point.y < bounds.top ||
        point.y > bounds.top + bounds.height
      )
        continue;
      return {
        beforeId: null,
        innerBlockId: block.id,
        slot,
        top: bounds.top + scrollY,
        left: bounds.left + scrollX,
        width: bounds.width,
        height: bounds.height
      };
    }
    return null;
  }
  private scrollPalette() {
    this.paletteScrollFrame = 0;
    const point = this.palettePointer;
    if (!point || !this.paletteDrag()) return;
    const edge = 72,
      delta =
        point.y < edge
          ? (-24 * (edge - point.y)) / edge
          : point.y > innerHeight - edge
            ? (24 * (point.y - innerHeight + edge)) / edge
            : 0;
    if (!delta) return;
    const previous = scrollY;
    window.scrollBy(0, delta);
    this.refreshPaletteTarget();
    if (scrollY !== previous) this.paletteScrollFrame = requestAnimationFrame(() => this.scrollPalette());
  }
  private clearPaletteTarget() {
    this.palettePointer = null;
    this.paletteDrop.set(null);
    cancelAnimationFrame(this.paletteScrollFrame);
    this.paletteScrollFrame = 0;
  }
  private stopPaletteDrag() {
    this.clearPaletteTarget();
    this.paletteDrag.set(null);
  }
  @HostListener('document:click', ['$event']) click(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (target.closest('a')) event.preventDefault();
    const rowAction = target.closest<HTMLElement>('[data-row-action]');
    if (rowAction && !this.busy()) {
      const id = rowAction.closest<HTMLElement>('[data-row-block]')?.dataset['rowBlock'];
      if (id) {
        this.finish();
        this.select(id);
        if (rowAction.dataset['rowAction'] !== 'select')
          this.send({ type: 'cms:row-action', blockId: id, action: rowAction.dataset['rowAction'] });
      }
      return;
    }
    if (
      this.busy() ||
      target.closest(
        'cms-element-mover,.canvas-inline,.canvas-image-toolbar,.canvas-divider-selection,.canvas-block-tools,.cdk-drag-preview'
      )
    )
      return;
    const root = target.closest<HTMLElement>('.canvas-block');
    if (!root) {
      this.positionSelection.set(null);
      this.finish();
      return;
    }
    const blockId = root.dataset['blockId']!,
      image = target.closest<HTMLElement>('[data-cms-image]');
    this.selectedId.set(blockId);
    if (target.closest('[data-cms-image-add]')) {
      this.positionSelection.set(null);
      this.finish();
      this.send({ type: 'cms:select', blockId, imageKey: 'image-src', settings: true });
      return;
    }
    const divider = target.closest<HTMLElement>('internal-divider.internal-divider--active');
    if (divider) {
      const field = 'divider-' + divider.dataset['dividerSlot'],
        matches = [...root.querySelectorAll<HTMLElement>('internal-divider.internal-divider--active')].filter(
          element => 'divider-' + element.dataset['dividerSlot'] === field
        );
      this.selectDivider(blockId, field, matches.indexOf(divider));
      return;
    }
    if (target.closest('.project-spacer')) {
      this.selectDivider(blockId, 'height');
      return;
    }
    if (image) {
      this.finish();
      this.positionSelection.set({ blockId, key: image.dataset['cmsImage']! });
      this.image.set({ blockId, key: image.dataset['cmsImage']! });
      this.refreshBox();
      this.send({ type: 'cms:select', blockId, imageKey: image.dataset['cmsImage'] });
      return;
    }
    const field = target.closest<HTMLElement>('[data-cms-field]');
    if (field) {
      const key = field.dataset['cmsField']!;
      this.positionSelection.set({ blockId, key });
      if (this.inline()?.blockId !== blockId || this.inline()?.key !== key) {
        this.finish();
        this.inline.set({ blockId, key, label: this.fieldLabel(blockId, key), styleKey: fieldStyleKey(key) });
        this.refreshBox();
      }
      this.send({ type: 'cms:select', blockId, fieldKey: key });
      return;
    }
    this.positionSelection.set(this.blockPosition(blockId));
    this.finish();
    this.send({ type: 'cms:select', blockId });
  }
  // what is moved when the block itself is selected: an inner block (the box) or a link (its text)
  private blockPosition(blockId: string | null | undefined): { blockId: string; key: string } | null {
    const block = this.project()?.blocks.find(item => item.id === blockId);
    if (!block || !blockId) return null;
    if (block.type === 'link-block') return { blockId, key: 'link-text' };
    return this.isInnerBlock(blockId) ? { blockId, key: 'box' } : null;
  }
  // a block inside a block: it is sized and moved like a picture
  private isInnerBlock(blockId: string | null | undefined) {
    const block = this.project()?.blocks.find(item => item.id === blockId);
    return !!block && block.type === 'container' && !!block.fields['row-parent'];
  }
  fieldLabel(blockId: string, key: string) {
    const block = this.project()?.blocks.find(block => block.id === blockId);
    if (!block) return key;
    return (
      BLOCK_TYPES.find(type => type.type === block.type)?.fields.find(field => field.key === key)?.label ||
      (key.startsWith('item-')
        ? 'Текст результата'
        : key.includes('note')
          ? 'Заметка под изображением'
          : 'Текст')
    );
  }
  select(blockId: string) {
    if (this.project()?.blocks.find(block => block.id === blockId)?.type === 'spacer') {
      this.selectDivider(blockId, 'height');
      return;
    }
    this.positionSelection.set(this.blockPosition(blockId));
    this.finish();
    this.selectedId.set(blockId);
    this.send({ type: 'cms:select', blockId });
  }
  action(action: string, blockId: string) {
    this.positionSelection.set(null);
    this.finish();
    this.send({ type: 'cms:action', action, blockId });
  }
  positionTransaction(active: boolean) {
    this.positionDragging.set(active);
    const selection = this.positionSelection();
    if (!selection) return;
    if (active) {
      if (!this.sizingFromPanel) this.finish();
      this.send({ type: 'cms:resize-start', blockId: selection.blockId, field: ELEMENT_POSITIONS });
    } else this.send({ type: 'cms:resize-end', blockId: selection.blockId });
  }
  positionCommit(value: string) {
    const selection = this.positionSelection();
    if (selection && this.positionBlock()?.fields[ELEMENT_POSITIONS] !== value)
      this.update(selection.blockId, { [ELEMENT_POSITIONS]: value });
  }
  drop(event: CdkDragDrop<Block[]>) {
    if (event.previousIndex !== event.currentIndex)
      this.send({ type: 'cms:reorder', scope: 'roots', from: event.previousIndex, to: event.currentIndex });
  }
  edit(edit: HeadingEdit) {
    const active = this.inline();
    if (!active) return;
    this.update(active.blockId, { [active.key]: edit.text, [active.key + '-rich']: edit.document });
  }
  style(style: string) {
    const active = this.inline();
    if (active?.styleKey) this.update(active.blockId, { [active.styleKey]: style });
  }
  private update(blockId: string, fields: Record<string, string>) {
    this.project.update(project =>
      project
        ? {
            ...project,
            blocks: project.blocks.map(block =>
              block.id === blockId ? { ...block, fields: { ...block.fields, ...fields } } : block
            )
          }
        : null
    );
    this.send({ type: 'cms:edit', blockId, fields });
  }
  replaceImage(event: Event) {
    const input = event.target as HTMLInputElement,
      file = input.files?.[0],
      image = this.image();
    input.value = '';
    if (!file || !image || this.busy() || this.imageUploading()) return;
    this.imageError.set('');
    this.imageUploading.set(true);
    this.send({ type: 'cms:image-upload', blockId: image.blockId, imageKey: image.key, file });
  }
  imageSettings() {
    const image = this.image();
    if (!image) return;
    if (imageAppearanceKey(image.key, 'radius')) this.imageAppearanceOpen.update(open => !open);
    else this.send({ type: 'cms:select', blockId: image.blockId, imageKey: image.key, settings: true });
  }
  // Sizing from the settings panel must not close it, as starting a drag on the page does.
  private sizingFromPanel = false;
  private sizeFromPanel(change: () => void) {
    this.sizingFromPanel = true;
    try {
      change();
    } finally {
      this.sizingFromPanel = false;
    }
  }
  imageDimension(axis: 'width' | 'height', event: Event) {
    const input = event.target as HTMLInputElement;
    let value: number | null | undefined;
    this.sizeFromPanel(() => (value = this.mover()?.applySize(axis, input.value)));
    input.value = String(value ?? this.imageSize()?.[axis] ?? '');
  }
  resetImageSize() {
    this.sizeFromPanel(() => this.mover()?.resetSize());
  }
  // "Fill" crops the picture to the block, "Fit" shows all of it.
  imageFitChange(event: Event) {
    const image = this.image(),
      value = (event.target as HTMLSelectElement).value === 'contain' ? 'contain' : 'cover';
    if (image && !this.busy() && this.imageFields()['image-fit'] !== value)
      this.update(image.blockId, { 'image-fit': value });
  }
  imageNumber(property: 'radius' | 'border-width', event: Event, commit = false) {
    const input = event.target as HTMLInputElement,
      max = property === 'radius' ? 240 : 20,
      number = Number(input.value);
    if (!commit && (input.value === '' || !Number.isInteger(number) || number < 0 || number > max)) return;
    const value = Math.max(0, Math.min(max, Number.isFinite(number) ? Math.round(number) : 0));
    if (commit) input.value = String(value);
    this.imageAppearanceField(property, String(value));
  }
  // Switches between one radius for all corners and four separate ones.
  toggleImageCorners() {
    const image = this.image();
    if (!image || this.busy()) return;
    const corners = this.imageCorners(),
      radiusKey = imageAppearanceKey(image.key, 'radius')!;
    const patch: Record<string, string> = {};
    for (const corner of IMAGE_CORNERS) {
      const key = imageCornerKey(image.key, corner)!;
      patch[key] = corners.independent ? '' : String(this.imageAppearance().radius);
    }
    if (corners.independent) patch[radiusKey] = String(corners.topLeft);
    this.update(image.blockId, patch);
  }
  // Switches between one border width for all sides and four separate ones.
  toggleImageSides() {
    const image = this.image();
    if (!image || this.busy()) return;
    const sides = this.imageSides(),
      widthKey = imageAppearanceKey(image.key, 'border-width')!;
    const patch: Record<string, string> = {};
    for (const side of IMAGE_SIDES) {
      const key = imageSideKey(image.key, side)!;
      patch[key] = sides.independent ? '' : String(this.imageAppearance().borderWidth);
    }
    if (sides.independent) patch[widthKey] = String(sides.top);
    this.update(image.blockId, patch);
  }
  imageSide(side: ImageSide, event: Event, commit = false) {
    const image = this.image(),
      key = image ? imageSideKey(image.key, side) : null,
      input = event.target as HTMLInputElement,
      number = Number(input.value);
    if (!image || !key || this.busy()) return;
    if (!commit && (input.value === '' || !Number.isInteger(number) || number < 0 || number > 20)) return;
    const value = Math.max(0, Math.min(20, Number.isFinite(number) ? Math.round(number) : 0));
    if (commit) input.value = String(value);
    if (this.imageFields()[key] !== String(value)) this.update(image.blockId, { [key]: String(value) });
  }
  imageCorner(corner: ImageCorner, event: Event, commit = false) {
    const image = this.image(),
      key = image ? imageCornerKey(image.key, corner) : null,
      input = event.target as HTMLInputElement,
      number = Number(input.value);
    if (!image || !key || this.busy()) return;
    if (!commit && (input.value === '' || !Number.isInteger(number) || number < 0 || number > 240)) return;
    const value = Math.max(0, Math.min(240, Number.isFinite(number) ? Math.round(number) : 0));
    if (commit) input.value = String(value);
    if (this.imageFields()[key] !== String(value)) this.update(image.blockId, { [key]: String(value) });
  }
  imageAppearanceField(property: 'radius' | 'border-width' | 'border-color', value: string) {
    const image = this.image(),
      key = image ? imageAppearanceKey(image.key, property) : null;
    if (!image || !key || this.busy()) return;
    if (property === 'border-color' && value !== '' && !/^#[\da-f]{6}$/i.test(value)) return;
    const block = this.project()?.blocks.find(block => block.id === image.blockId);
    if (block?.fields[key] === value) return;
    this.update(image.blockId, { [key]: value });
  }
  resetImageAppearance() {
    const image = this.image();
    if (image)
      this.update(image.blockId, {
        [imageAppearanceKey(image.key, 'radius')!]: '',
        [imageAppearanceKey(image.key, 'border-width')!]: '',
        [imageAppearanceKey(image.key, 'border-color')!]: '',
        ...Object.fromEntries(IMAGE_CORNERS.map(corner => [imageCornerKey(image.key, corner)!, ''])),
        ...Object.fromEntries(IMAGE_SIDES.map(side => [imageSideKey(image.key, side)!, '']))
      });
  }
  private dividerElement(selection: DividerSelection) {
    const root = this.blockElement(selection.blockId);
    return selection.field === 'height'
      ? root?.querySelector<HTMLElement>('.project-spacer')
      : [...(root?.querySelectorAll<HTMLElement>('internal-divider.internal-divider--active') || [])].filter(
          element => 'divider-' + element.dataset['dividerSlot'] === selection.field
        )[selection.index];
  }
  selectDivider(blockId: string, field: string, index = 0) {
    this.positionSelection.set(null);
    this.finish();
    this.selectedId.set(blockId);
    this.dividerSelection.set({ blockId, field, index });
    this.refreshDividerBox();
    // Keep the canvas at the same scale when properties are collapsed.
    this.send({
      type: 'cms:select',
      blockId,
      settings: false,
      ...(field === 'height' ? {} : { dividerSlot: field.slice(8) })
    });
  }
  private refreshDividerBox() {
    const selected = this.dividerSelection(),
      element = selected ? this.dividerElement(selected) : null;
    if (!element) {
      if (this.dividerBox()) this.dividerBox.set(null);
      return;
    }
    const bounds = element.getBoundingClientRect();
    if (!bounds.width || !bounds.height) {
      this.dividerBox.set(null);
      return;
    }
    const axis =
      getComputedStyle(element).getPropertyValue('--divider-axis').trim() === 'vertical'
        ? 'vertical'
        : 'horizontal';
    const box = {
      top: bounds.top + scrollY,
      left: bounds.left + scrollX,
      width: bounds.width,
      height: bounds.height,
      axis: axis as DividerAxis,
      size: Math.round(axis === 'vertical' ? bounds.width : bounds.height)
    };
    if (JSON.stringify(box) !== JSON.stringify(this.dividerBox())) this.dividerBox.set(box);
  }
  startSpacerResize(event: PointerEvent, edge: DividerEdge) {
    const selected = this.dividerSelection(),
      box = this.dividerBox(),
      block = this.project()?.blocks.find(block => block.id === selected?.blockId);
    if (this.busy() || event.button !== 0 || !selected || !box || !block) return;
    event.preventDefault();
    event.stopPropagation();
    this.endSpacerResize();
    const field = this.storedField(selected.field, block.fields),
      spacer = selected.field === 'height',
      axis = box.axis,
      handle = event.currentTarget as HTMLElement,
      element = this.dividerElement(selected);
    const { origin, slope } = dividerGridAnchor(element, axis);
    const bounds = element?.getBoundingClientRect(),
      height =
        spacer
          ? spacerHeightFor(block.fields, this.spacerScreen())
          : bounds
            ? axis === 'vertical'
              ? bounds.width
              : bounds.height
            : spacerHeight(block.fields[field]);
    this.spacerResize.set({
      blockId: block.id,
      pointerId: event.pointerId,
      startY: axis === 'vertical' ? event.clientX + scrollX : event.clientY + scrollY,
      height,
      field,
      axis,
      origin,
      slope,
      edge,
      original: block.fields[field] || '',
      originalLayout: block.fields[COLUMN_LAYOUTS] || '',
      column: axis === 'vertical' ? captureColumnResize(element) : null
    });
    this.spacerHandle = handle;
    this.spacerHandle.focus({ preventScroll: true });
    this.spacerHandle.setPointerCapture(event.pointerId);
    this.send({ type: 'cms:resize-start', blockId: block.id, field });
  }
  @HostListener('document:pointermove', ['$event']) moveSpacerResize(event: PointerEvent) {
    const resize = this.spacerResize();
    if (!resize || resize.pointerId !== event.pointerId) return;
    event.preventDefault();
    const delta =
      (resize.axis === 'vertical' ? event.clientX + scrollX : event.clientY + scrollY) - resize.startY;
    if (Math.abs(delta) < 1) return;
    if (resize.column) {
      const next = dragColumnEdge(
        resize.column,
        resize.edge,
        delta,
        this.grid(),
        this.canvasWidth(),
        event.altKey
      );
      this.snapGuide.set(next.line === null ? null : { axis: 'vertical', line: next.line, size: next.size });
      const fields = {
        [resize.field]: String(next.size),
        [COLUMN_LAYOUTS]: writeColumnLayout(
          resize.originalLayout,
          resize.column.device,
          resize.column.slot,
          next.layout
        )
      };
      const block = this.project()?.blocks.find(block => block.id === resize.blockId);
      if (Object.entries(fields).some(([key, value]) => block?.fields[key] !== value))
        this.update(resize.blockId, fields);
      return;
    }
    const snapped = dragGridLength(
        resize.height,
        delta,
        this.grid(),
        this.canvasWidth(),
        resize.axis,
        resize.origin,
        4,
        600,
        event.altKey,
        resize.slope,
        resize.edge
      ),
      height = snapped.value;
    this.snapGuide.set(
      snapped.line === null ? null : { axis: resize.axis, line: snapped.line, size: height }
    );
    if (
      this.project()?.blocks.find(block => block.id === resize.blockId)?.fields[resize.field] !==
      String(height)
    )
      this.update(resize.blockId, { [resize.field]: String(height) });
  }
  @HostListener('document:pointerup', ['$event']) stopSpacerResize(event: PointerEvent) {
    if (this.spacerResize()?.pointerId === event.pointerId) this.endSpacerResize();
  }
  @HostListener('document:pointercancel', ['$event']) cancelSpacerResize(event: PointerEvent) {
    if (this.spacerResize()?.pointerId === event.pointerId) this.endSpacerResize(false);
  }
  private endSpacerResize(save = true) {
    const resize = this.spacerResize();
    if (!resize) return;
    if (!save) {
      const fields = {
        [resize.field]: resize.original,
        ...(resize.column ? { [COLUMN_LAYOUTS]: resize.originalLayout } : {})
      };
      const block = this.project()?.blocks.find(block => block.id === resize.blockId);
      if (Object.entries(fields).some(([key, value]) => block?.fields[key] !== value))
        this.update(resize.blockId, fields);
    }
    this.spacerResize.set(null);
    this.snapGuide.set(null);
    if (this.spacerHandle?.hasPointerCapture(resize.pointerId))
      this.spacerHandle.releasePointerCapture(resize.pointerId);
    this.spacerHandle = null;
    this.send({ type: 'cms:resize-end', blockId: resize.blockId });
  }
  resizeSpacerKey(event: KeyboardEvent, edge: DividerEdge) {
    const selection = this.dividerSelection(),
      block = this.project()?.blocks.find(block => block.id === selection?.blockId);
    if (!selection || !block) return;
    const field = this.storedField(selection.field, block.fields),
      spacer = selection.field === 'height',
      element = this.dividerElement(selection);
    const axis =
      element && getComputedStyle(element).getPropertyValue('--divider-axis').trim() === 'vertical'
        ? 'vertical'
        : 'horizontal';
    const bounds = element?.getBoundingClientRect(),
      height =
        spacer
          ? spacerHeightFor(block.fields, this.spacerScreen())
          : bounds
            ? axis === 'vertical'
              ? bounds.width
              : bounds.height
            : spacerHeight(block.fields[field]);
    const { origin, slope } = dividerGridAnchor(element, axis);
    let direction: 1 | -1 | null =
      axis === 'vertical'
        ? event.key === 'ArrowRight'
          ? 1
          : event.key === 'ArrowLeft'
            ? -1
            : null
        : event.key === 'ArrowDown'
          ? 1
          : event.key === 'ArrowUp'
            ? -1
            : null;
    const column = axis === 'vertical' ? captureColumnResize(element) : null;
    if (column) {
      const next = direction
        ? stepColumnEdge(
            column,
            edge,
            direction,
            this.grid(),
            this.canvasWidth(),
            event.shiftKey,
            event.altKey
          )
        : event.key === 'Home'
          ? resizeColumnEdge(
              column,
              edge,
              edge === 'start' ? Infinity : -Infinity,
              this.grid(),
              this.canvasWidth(),
              event.altKey
            )
          : event.key === 'End'
            ? resizeColumnEdge(
                column,
                edge,
                edge === 'start' ? -Infinity : Infinity,
                this.grid(),
                this.canvasWidth(),
                event.altKey
              )
            : null;
      if (!next || this.busy()) return;
      event.preventDefault();
      event.stopPropagation();
      this.update(block.id, {
        [field]: String(next.size),
        [COLUMN_LAYOUTS]: writeColumnLayout(
          block.fields[COLUMN_LAYOUTS],
          column.device,
          column.slot,
          next.layout
        )
      });
      return;
    }
    if (direction && edge === 'start') direction = direction === 1 ? -1 : 1;
    const next = direction
      ? stepGridLength(
          height,
          direction,
          this.grid(),
          this.canvasWidth(),
          axis,
          origin,
          event.shiftKey,
          event.altKey,
          slope,
          edge
        )
      : event.key === 'Home'
        ? snapGridLength(
            SPACER_MIN_HEIGHT,
            this.grid(),
            this.canvasWidth(),
            axis,
            origin,
            4,
            600,
            event.altKey,
            slope,
            edge
          ).value
        : event.key === 'End'
          ? snapGridLength(
              SPACER_MAX_HEIGHT,
              this.grid(),
              this.canvasWidth(),
              axis,
              origin,
              4,
              600,
              event.altKey,
              slope,
              edge
            ).value
          : null;
    if (next === null || this.busy()) return;
    event.preventDefault();
    event.stopPropagation();
    this.update(block.id, { [field]: String(spacerHeight(next)) });
  }
  finish() {
    this.imageAppearanceOpen.set(false);
    this.endSpacerResize();
    this.dividerSelection.set(null);
    this.dividerBox.set(null);
    this.hidden?.classList.remove('canvas-target-hidden');
    this.hidden = null;
    this.inline.set(null);
    this.box.set(null);
    this.image.set(null);
    this.imageBox.set(null);
    this.imageError.set('');
    this.imageObserver.disconnect();
    this.observedImage = null;
  }
  @HostListener('window:keydown', ['$event']) key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      this.endSpacerResize(false);
      this.finish();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      this.send({ type: 'cms:save' });
      return;
    }
    if (
      (event.ctrlKey || event.metaKey) &&
      !this.inline() &&
      !(event.target instanceof HTMLInputElement) &&
      event.key.toLowerCase() === 'z'
    ) {
      event.preventDefault();
      this.send({ type: 'cms:history', action: event.shiftKey ? 'redo' : 'undo' });
    }
  }
  @HostListener('window:scroll') scroll() {
    this.scrollPosition.set(scrollY);
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      this.refreshBox();
      this.refreshPaletteTarget();
    });
  }
  @HostListener('window:resize') resize() {
    this.endSpacerResize(false);
    this.canvasWidth.set(document.documentElement.clientWidth);
    this.sendViewport();
    this.refreshBox();
  }
  private refreshBox() {
    this.refreshDividerBox();
    this.refreshImageBox();
    const active = this.inline();
    if (!active) return;
    const root = this.blockElement(active.blockId);
    const marked = [...(root?.querySelectorAll<HTMLElement>('[data-cms-field]') || [])].find(
      el => el.dataset['cmsField'] === active.key
    );
    if (!marked) return;
    let element = marked,
      hidden = marked,
      inset = false;
    if (
      marked.tagName === 'PROJECT-HEADING' ||
      (active.styleKey && marked.querySelector('project-heading'))
    ) {
      element = marked.querySelector<HTMLElement>('h1,h2,h3') || marked;
      hidden = element;
    } else if (marked.tagName === 'PROJECT-NOTE-CARD') {
      element = marked.querySelector<HTMLElement>('.project-note-card') || marked;
      hidden = element.querySelector<HTMLElement>('rich-heading-content') || element;
      inset = true;
    } else if (getComputedStyle(marked).display === 'contents') element = marked.parentElement!;
    if (element.getBoundingClientRect().width < 1)
      element =
        marked.querySelector<HTMLElement>('.rich-line') || element.closest<HTMLElement>('p,li') || element;
    if (this.hidden !== hidden) {
      this.hidden?.classList.remove('canvas-target-hidden');
      this.hidden = hidden;
      hidden.classList.add('canvas-target-hidden');
    }
    const rect = element.getBoundingClientRect(),
      style = getComputedStyle(element);
    if (rect.width < 1) return;
    let background = 'rgb(241, 241, 245)',
      ancestor: HTMLElement | null = element;
    while (ancestor) {
      const value = getComputedStyle(ancestor).backgroundColor;
      if (value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent') {
        background = value;
        break;
      }
      ancestor = ancestor.parentElement;
    }
    const left = rect.left + (inset ? parseFloat(style.paddingLeft) : 0),
      top = rect.top + (inset ? parseFloat(style.paddingTop) : 0);
    const width = rect.width - (inset ? parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) : 0);
    const box = {
      top: top + scrollY,
      left: Math.max(4, left),
      width: Math.min(width, innerWidth - left - 8),
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      fontWeight: style.fontWeight,
      color: style.color,
      background
    };
    if (JSON.stringify(box) !== JSON.stringify(this.box())) this.box.set(box);
  }
  private refreshImageBox() {
    const active = this.image();
    if (!active) return;
    const root = this.blockElement(active.blockId);
    const element = [...(root?.querySelectorAll<HTMLImageElement>('img[data-cms-image]') || [])].find(
      el => el.dataset['cmsImage'] === active.key
    );
    if (!element) {
      this.imageBox.set(null);
      return;
    }
    if (this.observedImage !== element) {
      this.imageObserver.disconnect();
      this.imageObserver.observe(element);
      this.observedImage = element;
    }
    const rect = element.getBoundingClientRect();
    let left = rect.left,
      right = rect.right,
      top = rect.top,
      bottom = rect.bottom,
      ancestor = element.parentElement;
    // Some showcase images extend beyond a clipped figure. Select its visible area.
    while (ancestor && ancestor !== document.body) {
      const style = getComputedStyle(ancestor),
        bounds = ancestor.getBoundingClientRect();
      if (/hidden|clip|auto|scroll/.test(style.overflowX)) {
        left = Math.max(left, bounds.left);
        right = Math.min(right, bounds.right);
      }
      if (/hidden|clip|auto|scroll/.test(style.overflowY)) {
        top = Math.max(top, bounds.top);
        bottom = Math.min(bottom, bounds.bottom);
      }
      ancestor = ancestor.parentElement;
    }
    if (right <= left || bottom <= top || bottom <= 0 || top >= innerHeight) {
      if (this.imageBox()) this.imageBox.set(null);
      return;
    }
    const toolbarHalf = Math.min(148, (innerWidth - 16) / 2);
    const box = {
      top: top + scrollY,
      left: left + scrollX,
      width: right - left,
      height: bottom - top,
      toolbarTop: Math.max(8, top - 54),
      toolbarLeft: Math.max(toolbarHalf + 8, Math.min(innerWidth - toolbarHalf - 8, (left + right) / 2))
    };
    if (JSON.stringify(box) !== JSON.stringify(this.imageBox())) this.imageBox.set(box);
  }
}
