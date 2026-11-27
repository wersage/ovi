import {
  afterEveryRender,
  Component,
  computed,
  DestroyRef,
  HostListener,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { Block } from '../content';
import { gridGeometry, GridSettings } from './editor-grid';
import {
  ELEMENT_MAX_WIDTH,
  ELEMENT_MIN_WIDTH,
  ELEMENT_POSITIONS,
  elementPosition,
  ElementPosition,
  readElementPositions,
  MoveBounds,
  moveElementHorizontally,
  positionDevice,
  ResizeEdge,
  resizeElementHeight,
  resizeElementHorizontally,
  writeElementPosition
} from './element-position';
import { applyElementPosition, layoutTargets } from './position-renderer';
import { positionForElement, positionToStore } from './brief-layout';

interface SelectionBox {
  left: number;
  top: number;
  width: number;
  height: number;
  handleLeft: number;
  x: number;
  customWidth: boolean;
  customHeight: boolean;
  // a small computer (992-1199) whose element has a position or a width of its own
  ownLaptop: boolean;
  ignored: boolean;
}
interface Gesture {
  pointerId: number;
  startX: number;
  startY: number;
  left: number;
  top: number;
  width: number;
  height: number;
  edge: ResizeEdge | 'bottom' | null;
  position: ElementPosition;
  bounds: MoveBounds;
  device: ReturnType<typeof positionDevice>;
  raw: string;
}
@Component({
  selector: 'cms-element-mover',
  template: `
    @if (box(); as box) {
      <div
        class="element-move-outline"
        [style.left.px]="box.left"
        [style.top.px]="box.top"
        [style.width.px]="box.width"
        [style.height.px]="box.height"
      >
        <button
          type="button"
          class="element-width-handle element-width-handle--left"
          role="slider"
          aria-label="Изменить ширину слева"
          aria-orientation="horizontal"
          aria-valuemin="48"
          aria-valuemax="4096"
          [attr.aria-valuenow]="rounded(box.width)"
          [attr.aria-valuetext]="rounded(box.width) + ' px'"
          title="Тяните для изменения ширины · Alt — без привязки к сетке"
          [disabled]="busy() || box.ignored"
          (pointerdown)="start($event, 'left')"
          (keydown)="resizeKey($event, 'left')"
          ><span aria-hidden="true"></span
        ></button>
        <button
          type="button"
          class="element-width-handle element-width-handle--right"
          role="slider"
          aria-label="Изменить ширину справа"
          aria-orientation="horizontal"
          aria-valuemin="48"
          aria-valuemax="4096"
          [attr.aria-valuenow]="rounded(box.width)"
          [attr.aria-valuetext]="rounded(box.width) + ' px'"
          title="Тяните для изменения ширины · Alt — без привязки к сетке"
          [disabled]="busy() || box.ignored"
          (pointerdown)="start($event, 'right')"
          (keydown)="resizeKey($event, 'right')"
          ><span aria-hidden="true"></span
        ></button>
        @if (resizeHeight()) {
          <button
            type="button"
            class="element-height-handle"
            role="slider"
            aria-label="Изменить высоту"
            aria-orientation="vertical"
            aria-valuemin="48"
            aria-valuemax="4096"
            [attr.aria-valuenow]="rounded(box.height)"
            [attr.aria-valuetext]="rounded(box.height) + ' px'"
            title="Тяните для изменения высоты · Alt — без привязки к сетке"
            [disabled]="busy() || box.ignored"
            (pointerdown)="start($event, 'bottom')"
            (keydown)="heightKey($event)"
            ><span aria-hidden="true"></span
          ></button>
        }
      </div>
      <div class="element-move-tools" [style.left.px]="box.handleLeft" [style.top.px]="box.top">
        <button
          type="button"
          class="element-move-handle"
          aria-label="Переместить элемент по сетке"
          title="Перемещение только по горизонтали · Alt — без привязки. Вертикальные отступы задаются разделителями."
          [disabled]="busy() || box.ignored"
          (pointerdown)="start($event)"
          (keydown)="key($event)"
          ><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h20M5 9l-3 3 3 3M19 9l3 3-3 3" /></svg
        ></button>
        <button
          type="button"
          aria-label="Сбросить позицию элемента"
          title="Вернуть исходную позицию для этого размера экрана"
          [disabled]="busy() || (!box.x && !box.ownLaptop)"
          (click)="reset()"
          >↺</button
        >
        @if (box.ownLaptop) {
          <button
            type="button"
            class="element-width-reset"
            aria-label="Как на компьютере"
            title="Убрать своё положение и ширину на 992–1199: элемент встанет, как на компьютере"
            [disabled]="busy()"
            (click)="inheritFromComputer()"
            >Как на компьютере</button
          >
        }
        @if (box.customWidth) {
          <button
            type="button"
            class="element-width-reset"
            aria-label="Сбросить ширину элемента"
            title="Вернуть исходную ширину для этого размера экрана"
            [disabled]="busy()"
            (click)="resetWidth()"
            >Авто</button
          >
        }
        @if (resizeHeight() && box.customHeight) {
          <button
            type="button"
            class="element-width-reset"
            aria-label="Сбросить высоту"
            title="Вернуть естественную высоту"
            [disabled]="busy()"
            (click)="resetHeight()"
            >↕ Авто</button
          >
        }
      </div>
      <div
        class="element-move-position"
        [style.left.px]="box.left"
        [style.top.px]="box.top + box.height + 12"
        role="status"
        >@if (box.ignored) {
          Положение этого элемента задаёт сетка страницы: ручное положение здесь не действует.
        } @else {
        X {{ box.x }} ·
        <label
          >Ширина
          <input
            type="number"
            class="element-size-input"
            min="48"
            max="4096"
            step="1"
            inputmode="numeric"
            aria-label="Ширина элемента, px"
            [value]="rounded(box.width)"
            [disabled]="busy()"
            (change)="setSize('width', $event)"
            (keydown.enter)="setSize('width', $event)"
          />
          px</label
        >
        @if (resizeHeight()) {
          ·
          <label
            >Высота
            <input
              type="number"
              class="element-size-input"
              min="48"
              max="4096"
              step="1"
              inputmode="numeric"
              aria-label="Высота, px"
              [value]="rounded(box.height)"
              [disabled]="busy()"
              (change)="setSize('height', $event)"
              (keydown.enter)="setSize('height', $event)"
            />
            px</label
          >
        }
        }
      </div>
    }
    @if (guide() !== null) {
      <div
        class="element-move-guide element-move-guide--x"
        [style.left.px]="guide()"
        aria-hidden="true"
      ></div>
    }
    @if (guideY() !== null) {
      <div
        class="element-move-guide element-move-guide--y"
        [style.top.px]="guideY()! - scrollTop()"
        aria-hidden="true"
      ></div>
    }
  `,
  styles: [
    `
      :host {
        display: contents;
      }
      .element-move-outline {
        position: absolute;
        z-index: 950;
        outline: 1px solid #4d91f5;
        pointer-events: none;
      }
      .element-move-tools {
        position: absolute;
        z-index: 1150;
        display: grid;
        gap: 3px;
      }
      .element-move-tools button {
        display: grid;
        place-items: center;
        width: 28px;
        height: 28px;
        padding: 5px;
        border: 1px solid #fff;
        border-radius: 6px;
        background: #244c70;
        color: #e6f2ff;
        font:
          18px/1 Arial,
          sans-serif;
        cursor: pointer;
        box-shadow: 0 2px 6px #18314930;
      }
      .element-move-tools .element-move-handle {
        cursor: grab;
        touch-action: none;
        user-select: none;
        background: #2c6fc4;
      }
      .element-move-handle:active {
        cursor: grabbing;
      }
      .element-move-tools svg {
        width: 18px;
        height: 18px;
        stroke: currentColor;
        stroke-width: 1.6;
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .element-move-tools button:disabled {
        opacity: 0.4;
        cursor: default;
      }
      .element-move-tools button:focus-visible {
        outline: 2px solid #88baff;
        outline-offset: 2px;
      }
      .element-move-tools .element-width-reset {
        font:
          9px/1 Arial,
          sans-serif;
        padding: 0;
      }
      .element-move-position {
        position: absolute;
        z-index: 1100;
        padding: 2px 6px;
        border-radius: 4px;
        background: #eaf2ff;
        color: #315e93;
        font:
          11px/16px Inter,
          Arial,
          sans-serif;
        pointer-events: none;
        white-space: nowrap;
      }
      .element-move-position label {
        pointer-events: auto;
      }
      .element-size-input {
        width: 58px;
        height: 18px;
        padding: 0 4px;
        border: 1px solid #9cbbe3;
        border-radius: 3px;
        background: #fff;
        color: #22344b;
        font:
          11px/16px Inter,
          Arial,
          sans-serif;
        pointer-events: auto;
      }
      .element-move-guide {
        position: fixed;
        z-index: 1200;
        pointer-events: none;
        background: #d353b9;
      }
      .element-move-guide--x {
        top: 0;
        bottom: 0;
        width: 1px;
      }
      .element-width-handle {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        display: grid;
        place-items: center;
        width: 14px;
        height: 28px;
        padding: 0;
        border: 2px solid #fff;
        border-radius: 5px;
        background: #2c6fc4;
        box-shadow: 0 1px 4px #18314940;
        cursor: ew-resize;
        touch-action: none;
        pointer-events: auto;
        user-select: none;
      }
      .element-width-handle--left {
        left: -7px;
      }
      .element-width-handle--right {
        right: -7px;
      }
      .element-width-handle span {
        width: 2px;
        height: 12px;
        background: #fff;
        border-radius: 1px;
      }
      .element-width-handle:focus-visible {
        outline: 2px solid #88baff;
        outline-offset: 2px;
      }
      .element-width-handle:disabled {
        opacity: 0.4;
        pointer-events: none;
      }
      .element-height-handle {
        position: absolute;
        left: 50%;
        bottom: -7px;
        transform: translateX(-50%);
        display: grid;
        place-items: center;
        width: 28px;
        height: 14px;
        padding: 0;
        border: 2px solid #fff;
        border-radius: 5px;
        background: #2c6fc4;
        box-shadow: 0 1px 4px #18314940;
        cursor: ns-resize;
        touch-action: none;
        pointer-events: auto;
        user-select: none;
      }
      .element-height-handle span {
        width: 12px;
        height: 2px;
        background: #fff;
        border-radius: 1px;
      }
      .element-height-handle:focus-visible {
        outline: 2px solid #88baff;
        outline-offset: 2px;
      }
      .element-height-handle:disabled {
        opacity: 0.4;
        pointer-events: none;
      }
      .element-move-guide--y {
        left: 0;
        right: 0;
        height: 1px;
      }
    `
  ]
})
export class ElementMover {
  readonly block = input.required<Block>();
  readonly elementKey = input.required<string>();
  readonly grid = input.required<GridSettings>();
  readonly busy = input(false);
  readonly resizeHeight = computed(
    () =>
      (this.block().type === 'image-block' && this.elementKey() === 'image-src') || this.elementKey() === 'box'
  );
  readonly commit = output<string>();
  readonly transaction = output<boolean>();
  readonly box = signal<SelectionBox | null>(null);
  readonly gesture = signal<Gesture | null>(null);
  readonly guide = signal<number | null>(null);
  readonly guideY = signal<number | null>(null);
  readonly scrollTop = signal(scrollY);
  readonly rounded = Math.round;
  private element: HTMLElement | null = null;
  private handle: HTMLElement | null = null;
  private preview: ElementPosition | null = null;
  private pending: ElementPosition | null = null;
  private pendingValue: string | null = null;
  private identity = '';
  constructor() {
    afterEveryRender(() => this.refresh());
    inject(DestroyRef).onDestroy(() => {
      this.end(false);
      this.element?.removeAttribute('data-layout-moving');
    });
  }
  private root() {
    return [...document.querySelectorAll<HTMLElement>('.canvas-block')].find(
      element => element.dataset['blockId'] === this.block().id
    );
  }
  refresh() {
    const identity = this.block().id + ':' + this.elementKey();
    if (this.identity !== identity) {
      this.identity = identity;
      this.end(false);
      this.element?.removeAttribute('data-layout-moving');
      this.pending = null;
      this.pendingValue = null;
      this.preview = null;
    }
    const root = this.root(),
      element = root ? layoutTargets(root).get(this.elementKey()) : null;
    if (!element) {
      this.box.set(null);
      return;
    }
    this.element = element;
    const stored = positionForElement(
      this.block().fields,
      positionDevice(innerWidth),
      this.elementKey(),
      element
    );
    if (this.pending && this.pendingValue === (this.block().fields[ELEMENT_POSITIONS] || '')) {
      element.removeAttribute('data-layout-moving');
      this.pending = null;
      this.pendingValue = null;
      this.preview = null;
    }
    if (this.busy() && this.gesture()) this.end(false);
    const rect = element.getBoundingClientRect(),
      position = this.preview || stored;
    if (!rect.width || !rect.height) {
      this.box.set(null);
      return;
    }
    const box = {
      left: rect.left + scrollX,
      top: rect.top + scrollY,
      width: rect.width,
      height: rect.height,
      handleLeft: Math.max(2, rect.left + scrollX - 34),
      x: Math.round(position.x),
      customWidth: position.width !== undefined,
      customHeight: position.height !== undefined,
      ownLaptop:
        positionDevice(innerWidth) === 'laptop' &&
        !!readElementPositions(this.block().fields[ELEMENT_POSITIONS]).laptop?.[this.elementKey()],
      ignored: element.hasAttribute('data-layout-ignored')
    };
    if (JSON.stringify(box) !== JSON.stringify(this.box())) this.box.set(box);
  }
  private serialize(
    position: ElementPosition,
    raw = this.block().fields[ELEMENT_POSITIONS] || '',
    device = positionDevice(innerWidth)
  ) {
    return writeElementPosition(
      raw,
      device,
      this.elementKey(),
      positionToStore(position, this.block().fields, device, this.elementKey(), this.element!)
    );
  }
  private bounds(element: HTMLElement, root: HTMLElement): MoveBounds {
    const rect = (element.closest('.inline-row') || root).getBoundingClientRect();
    let left = Math.max(0, rect.left),
      right = Math.min(document.documentElement.clientWidth, rect.right);
    let ancestor = element.parentElement;
    while (ancestor && ancestor !== root) {
      const style = getComputedStyle(ancestor),
        bounds = ancestor.getBoundingClientRect();
      if (/hidden|clip/.test(style.overflowX)) {
        left = Math.max(left, bounds.left);
        right = Math.min(right, bounds.right);
      }
      ancestor = ancestor.parentElement;
    }
    // Edges of the cell and of the image or note next to the element, so it can line up with them.
    const cell = element.closest<HTMLElement>('.inline-row-cell') || root,
      cellRect = cell.getBoundingClientRect();
    const snaps = [cellRect.left, cellRect.right];
    for (const other of cell.querySelectorAll<HTMLElement>(
      'img,.standalone-image-empty,.project-note-card'
    )) {
      if (other === element || element.contains(other) || other.contains(element)) continue;
      const rect = other.getBoundingClientRect();
      if (rect.width > 0) snaps.push(rect.left, rect.right);
    }
    return { left, right, snaps: snaps.map(edge => Math.round(edge)) };
  }
  start(event: PointerEvent, edge: ResizeEdge | 'bottom' | null = null) {
    if (this.busy() || event.button !== 0 || !this.element) return;
    const root = this.root();
    if (!root) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = this.element.getBoundingClientRect(),
      device = positionDevice(innerWidth),
      position = positionForElement(this.block().fields, device, this.elementKey(), this.element);
    this.element.dataset['layoutMoving'] = 'true';
    this.preview = position;
    this.gesture.set({
      pointerId: event.pointerId,
      startX: event.clientX + scrollX,
      startY: event.clientY + scrollY,
      left: rect.left + scrollX,
      top: rect.top + scrollY,
      width: rect.width,
      height: rect.height,
      edge,
      position,
      bounds: this.bounds(this.element, root),
      device,
      raw: this.block().fields[ELEMENT_POSITIONS] || ''
    });
    this.handle = event.currentTarget as HTMLElement;
    this.handle.focus({ preventScroll: true });
    this.handle.setPointerCapture(event.pointerId);
    this.transaction.emit(true);
  }
  @HostListener('document:pointermove', ['$event']) move(event: PointerEvent) {
    const gesture = this.gesture();
    if (!gesture || gesture.pointerId !== event.pointerId || !this.element) return;
    event.preventDefault();
    if (gesture.edge === 'bottom') {
      const dy = event.clientY + scrollY - gesture.startY;
      if (Math.abs(dy) < 1) return;
      const next = resizeElementHeight(
        gesture.top + gesture.height + dy,
        gesture.top,
        this.grid(),
        event.altKey
      );
      this.preview = { ...gesture.position, height: next.height };
      applyElementPosition(this.element, this.preview);
      this.guideY.set(next.guideY);
      this.refresh();
      return;
    }
    const dx = event.clientX + scrollX - gesture.startX;
    if (Math.abs(dx) < 1) return;
    if (gesture.edge) {
      const edge = gesture.left + (gesture.edge === 'right' ? gesture.width : 0) + dx;
      const next = resizeElementHorizontally(
        gesture.edge,
        edge,
        gesture,
        gesture.bounds,
        this.grid(),
        document.documentElement.clientWidth,
        event.altKey
      );
      this.previewResize(next, gesture.position);
      return;
    }
    const next = moveElementHorizontally(
      gesture.left + dx,
      gesture.width,
      gesture.bounds,
      this.grid(),
      document.documentElement.clientWidth,
      event.altKey
    );
    const position = {
      ...gesture.position,
      x: Math.round(gesture.position.x + next.left - gesture.left),
      y: 0
    };
    this.preview = position;
    applyElementPosition(this.element, position);
    this.guide.set(next.guideX);
    this.refresh();
  }
  private resizePosition(next: { left: number; width: number }, stored: ElementPosition): ElementPosition {
    const position = { ...stored, width: next.width, y: 0 };
    applyElementPosition(this.element!, position);
    // Width changes may also move auto-centred or right-aligned elements.
    position.x = Math.round(stored.x + next.left - this.element!.getBoundingClientRect().left - scrollX);
    applyElementPosition(this.element!, position);
    return position;
  }
  private previewResize(
    next: { left: number; width: number; guideX: number | null },
    stored: ElementPosition
  ) {
    this.preview = this.resizePosition(next, stored);
    this.guide.set(next.guideX);
    this.refresh();
  }
  @HostListener('document:pointerup', ['$event']) up(event: PointerEvent) {
    if (this.gesture()?.pointerId === event.pointerId) this.end(true);
  }
  @HostListener('document:pointercancel', ['$event']) cancel(event: PointerEvent) {
    if (this.gesture()?.pointerId === event.pointerId) this.end(false);
  }
  @HostListener('document:keydown', ['$event']) escape(event: KeyboardEvent) {
    if (event.key === 'Escape' && this.gesture()) {
      event.preventDefault();
      event.stopPropagation();
      this.end(false);
    }
  }
  @HostListener('window:resize') resize() {
    this.end(false);
    this.refresh();
  }
  @HostListener('window:scroll') scroll() {
    this.scrollTop.set(scrollY);
    this.refresh();
  }
  private end(save: boolean) {
    const gesture = this.gesture();
    if (!gesture) return;
    const position = this.preview || gesture.position;
    this.gesture.set(null);
    this.guide.set(null);
    this.guideY.set(null);
    if (this.handle?.hasPointerCapture(gesture.pointerId))
      this.handle.releasePointerCapture(gesture.pointerId);
    this.handle = null;
    if (
      save &&
      (position.x !== gesture.position.x ||
        position.width !== gesture.position.width ||
        position.height !== gesture.position.height)
    ) {
      this.pending = position;
      this.pendingValue = this.serialize(position, gesture.raw, gesture.device);
      this.commit.emit(this.pendingValue);
    } else {
      if (this.element) {
        this.element.removeAttribute('data-layout-moving');
        applyElementPosition(this.element, gesture.position);
      }
      this.preview = null;
    }
    this.transaction.emit(false);
    this.refresh();
  }
  reset() {
    if (this.busy() || !this.element) return;
    // The original position of a text that is shifted to the second column on a computer is that column too: on
    // 992-1199 "back" means "as on a computer", not "x = 0" (the first column).
    if (positionDevice(innerWidth) === 'laptop') return this.inheritFromComputer();
    const device = positionDevice(innerWidth),
      stored = elementPosition(this.block().fields[ELEMENT_POSITIONS], device, this.elementKey());
    this.transaction.emit(true);
    this.commit.emit(
      writeElementPosition(this.block().fields[ELEMENT_POSITIONS], device, this.elementKey(), {
        ...stored,
        x: 0,
        y: 0
      })
    );
    this.transaction.emit(false);
  }
  // Drops what was set by hand for 992-1199: the element stands as it does on a computer again.
  inheritFromComputer() {
    if (this.busy() || !this.element) return;
    this.transaction.emit(true);
    this.commit.emit(
      writeElementPosition(this.block().fields[ELEMENT_POSITIONS], 'laptop', this.elementKey(), { x: 0, y: 0 })
    );
    this.transaction.emit(false);
  }
  resetSize() {
    if (this.busy() || !this.element) return;
    const device = positionDevice(innerWidth),
      { width, height, ...position } = elementPosition(
        this.block().fields[ELEMENT_POSITIONS],
        device,
        this.elementKey()
      );
    this.transaction.emit(true);
    this.commit.emit(
      writeElementPosition(this.block().fields[ELEMENT_POSITIONS], device, this.elementKey(), position)
    );
    this.transaction.emit(false);
  }
  resetWidth() {
    if (this.busy() || !this.element) return;
    const device = positionDevice(innerWidth),
      stored = elementPosition(this.block().fields[ELEMENT_POSITIONS], device, this.elementKey()),
      { width, ...position } = stored;
    this.transaction.emit(true);
    this.commit.emit(
      writeElementPosition(this.block().fields[ELEMENT_POSITIONS], device, this.elementKey(), position)
    );
    this.transaction.emit(false);
  }
  resetHeight() {
    if (this.busy() || !this.element) return;
    const device = positionDevice(innerWidth),
      stored = elementPosition(this.block().fields[ELEMENT_POSITIONS], device, this.elementKey()),
      { height, ...position } = stored;
    this.transaction.emit(true);
    this.commit.emit(
      writeElementPosition(this.block().fields[ELEMENT_POSITIONS], device, this.elementKey(), position)
    );
    this.transaction.emit(false);
  }
  // Applies a typed size in pixels to the selected element for the current screen size.
  setSize(axis: 'width' | 'height', event: Event) {
    const input = event.target as HTMLInputElement;
    const value = this.applySize(axis, input.value);
    input.value = String(value ?? Math.round(this.box()?.[axis] ?? 0));
  }
  // Sets the width or height typed in a field; returns the size that was applied, null when it was not usable.
  applySize(axis: 'width' | 'height', text: string): number | null {
    const raw = text.trim(),
      typed = Math.round(Number(raw));
    if (
      this.busy() ||
      !this.element ||
      !raw ||
      !Number.isFinite(typed) ||
      (axis === 'height' && !this.resizeHeight())
    ) {
      this.refresh();
      return null;
    }
    const value = Math.max(ELEMENT_MIN_WIDTH, Math.min(ELEMENT_MAX_WIDTH, typed));
    const rect = this.element.getBoundingClientRect(),
      device = positionDevice(innerWidth),
      stored = positionForElement(this.block().fields, device, this.elementKey(), this.element);
    this.transaction.emit(true);
    this.element.dataset['layoutMoving'] = 'true';
    if (axis === 'width') this.preview = this.resizePosition({ left: rect.left, width: value }, stored);
    else {
      this.preview = { ...stored, height: value };
      applyElementPosition(this.element, this.preview);
    }
    this.pending = this.preview;
    this.pendingValue = this.serialize(this.preview);
    this.commit.emit(this.pendingValue);
    this.transaction.emit(false);
    this.refresh();
    return value;
  }
  heightKey(event: KeyboardEvent) {
    const direction = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!direction || this.busy() || !this.element || !this.resizeHeight()) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = this.element.getBoundingClientRect(),
      top = rect.top + scrollY,
      grid = this.grid(),
      active = grid.enabled && grid.snap && grid.showRows && !event.altKey;
    const next = resizeElementHeight(
      top + rect.height + direction * (active ? grid.rowStep : 8) * (event.shiftKey ? 4 : 1),
      top,
      grid,
      event.altKey
    );
    const device = positionDevice(innerWidth),
      stored = positionForElement(this.block().fields, device, this.elementKey(), this.element);
    this.transaction.emit(true);
    this.element.dataset['layoutMoving'] = 'true';
    this.pending = this.preview = { ...stored, height: next.height };
    applyElementPosition(this.element, this.preview);
    this.pendingValue = this.serialize(this.preview);
    this.commit.emit(this.pendingValue);
    this.transaction.emit(false);
    this.refresh();
  }
  key(event: KeyboardEvent) {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!direction || this.busy() || !this.element) return;
    const root = this.root();
    if (!root) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = this.element.getBoundingClientRect(),
      grid = this.grid(),
      active = grid.enabled && grid.snap && !event.altKey,
      factor = event.shiftKey ? 4 : 1;
    const xStep =
      active && grid.showColumns ? gridGeometry(grid, document.documentElement.clientWidth).pitch : 8;
    const next = moveElementHorizontally(
        rect.left + direction * xStep * factor,
        rect.width,
        this.bounds(this.element, root),
        grid,
        document.documentElement.clientWidth,
        event.altKey
      ),
      device = positionDevice(innerWidth),
      stored = positionForElement(this.block().fields, device, this.elementKey(), this.element);
    const position = { ...stored, x: Math.round(stored.x + next.left - rect.left), y: 0 };
    this.transaction.emit(true);
    this.commit.emit(this.serialize(position));
    this.transaction.emit(false);
  }
  resizeKey(event: KeyboardEvent, edge: ResizeEdge) {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!direction || this.busy() || !this.element) return;
    const root = this.root();
    if (!root) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = this.element.getBoundingClientRect(),
      grid = this.grid(),
      active = grid.enabled && grid.snap && grid.showColumns && !event.altKey;
    const step =
      (active ? gridGeometry(grid, document.documentElement.clientWidth).pitch : 8) *
      (event.shiftKey ? 4 : 1);
    const next = resizeElementHorizontally(
      edge,
      (edge === 'left' ? rect.left : rect.right) + direction * step,
      { left: rect.left, width: rect.width },
      this.bounds(this.element, root),
      grid,
      document.documentElement.clientWidth,
      event.altKey
    );
    const device = positionDevice(innerWidth),
      stored = positionForElement(this.block().fields, device, this.elementKey(), this.element);
    this.transaction.emit(true);
    this.element.dataset['layoutMoving'] = 'true';
    this.pending = this.preview = this.resizePosition(next, stored);
    this.pendingValue = this.serialize(this.preview);
    this.commit.emit(this.pendingValue);
    this.transaction.emit(false);
    this.refresh();
  }
}
