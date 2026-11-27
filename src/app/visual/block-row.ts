import { NgTemplateOutlet } from '@angular/common';
import {
  afterEveryRender,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  input,
  signal
} from '@angular/core';
import { spacerScreenForWidth } from '../breakpoints';
import { spacerHeightFor } from '../spacer';
import { Block } from '../content';
import { BlockContent } from './block-content';
import { BLOCK_TYPES } from '../block-schema';
import {
  containerDirection,
  containerEntries,
  groupColumns,
  isContainer,
  isInlineElement,
  rowChildren,
  rowElements
} from '../inline-elements';
// What a cell shows: the frame of a selected cell is drawn around these, not around the whole column.
const CONTENT_SELECTOR =
  '.standalone-image, .standalone-image-empty, .standalone-text, .link-block, .project-note-card, .feature__copy, .project-spacer';

@Component({
  selector: 'project-block-row',
  imports: [BlockContent, NgTemplateOutlet],
  template: `
    @if (isContainer(block().type)) {
      <project-block-content [block]="block()" [editable]="editable()" [empty]="!children().length">
        @if (children().length) {
          <section class="inline-row-frame" [class.inline-row-frame--nested]="isNested()"
            ><ng-container [ngTemplateOutlet]="cells"></ng-container
          ></section>
        }
      </project-block-content>
    } @else if (children().length) {
      @if (!isInlineElement(block().type)) {
        <project-block-content [block]="block()" [editable]="editable()"></project-block-content>
      }
      <div [style.background-color]="block().fields['background-color'] || null"
        ><section
          class="inline-row-frame"
          [class.inline-row-frame--after]="!isInlineElement(block().type)"
          [style.background-color]="block().fields['background-color'] || null"
        >
          <ng-container [ngTemplateOutlet]="cells"></ng-container> </section
      ></div>
    } @else {
      <project-block-content [block]="block()" [editable]="editable()"></project-block-content>
    }
    <ng-template #cells>
      <div
        class="inline-row"
        [class.inline-row--stack]="isContainer(block().type) && direction() === 'vertical'"
        [class.inline-row--flex]="isContainer(block().type) && direction() === 'row'"
        [style.--row-gap.px]="gap()"
        [attr.data-row-host]="block().id"
        [style.gap.px]="gap()"
        [style.--row-count]="elements().length"
      >
        @if (grouped()) {
          @for (entry of entries(); track entry[0].id) {
            @if (entry.length > 1) {
              <div
                class="inline-row-group"
                [class.inline-row-group--equal]="equalHeights()"
                [class.inline-row-group--wrap]="!!perRow()"
                [style.--group-per-row]="perRow() || null"
                [style.gap.px]="groupGap()"
                [attr.data-row-group]="entry[0].fields['row-group']"
              >
                @for (column of columnsOf(entry); track column[0].id) {
                  @if (column.length > 1) {
                    <div class="inline-row-col" [style.gap.px]="groupGap()">
                      @for (item of column; track item.id) {
                        <ng-container
                          [ngTemplateOutlet]="cell"
                          [ngTemplateOutletContext]="{ $implicit: item }"
                        ></ng-container>
                      }
                    </div>
                  } @else {
                    <ng-container
                      [ngTemplateOutlet]="cell"
                      [ngTemplateOutletContext]="{ $implicit: column[0] }"
                    ></ng-container>
                  }
                }
              </div>
            } @else {
              <ng-container
                [ngTemplateOutlet]="cell"
                [ngTemplateOutletContext]="{ $implicit: entry[0] }"
              ></ng-container>
            }
          }
        } @else {
          @for (item of elements(); track item.id) {
            <ng-container
              [ngTemplateOutlet]="cell"
              [ngTemplateOutletContext]="{ $implicit: item }"
            ></ng-container>
          }
        }
      </div>
    </ng-template>
    <ng-template #cell let-item>
      <article
        class="inline-row-cell"
        [class.inline-row-cell--spacer]="item.type === 'spacer' && direction() === 'row'"
        [style.--spacer-size.px]="spacerSize(item)"
        [class.canvas-block]="editable() && item.id !== block().id"
        [class.inline-row-cell--selected]="editable() && selectedId() === item.id"
        [class.inline-row-cell--outlined]="
          editable() && selectedId() === item.id && elementBlockId() !== item.id
        "
        [attr.data-block-id]="editable() ? item.id : null"
        [attr.data-row-item]="item.id"
      >
        @if (editable()) {
          <div class="inline-row-tools" [attr.data-row-block]="item.id">
            <button type="button" data-row-action="select">{{ typeLabel(item.type) }}</button>
            <button
              type="button"
              data-row-action="left"
              [disabled]="busy() || elements().indexOf(item) === 0"
              aria-label="Переместить элемент влево"
              >←</button
            >
            <button
              type="button"
              data-row-action="right"
              [disabled]="busy() || elements().indexOf(item) === elements().length - 1"
              aria-label="Переместить элемент вправо"
              >→</button
            >
            <button
              type="button"
              data-row-action="duplicate"
              [disabled]="busy()"
              aria-label="Копировать элемент"
              title="Копировать элемент"
              >⧉</button
            >
            <button
              type="button"
              data-row-action="delete"
              [disabled]="busy()"
              aria-label="Удалить элемент из блока"
              >×</button
            >
          </div>
        }
        @if (item.type === 'container') {
          <project-block-row
            [block]="item"
            [blocks]="blocks()"
            [editable]="editable()"
            [selectedId]="selectedId()"
            [elementBlockId]="elementBlockId()"
            [busy]="busy()"
          ></project-block-row>
        } @else {
          <project-block-content [block]="item" [editable]="editable()"></project-block-content>
        }
      </article>
    </ng-template>
  `,
  styles: [
    `
      :host {
        display: contents;
      }
      .inline-row-frame {
        width: calc(100% - 160px);
        max-width: 1280px;
        margin: 0 auto;
        box-sizing: border-box;
      }
      /* An inner block fills its cell: the margins of the page belong to the outer block. */
      .inline-row-frame.inline-row-frame--nested {
        width: 100%;
        max-width: none;
        margin: 0;
      }
      .inline-row-frame--after {
        padding-top: 24px;
      }
      .inline-row {
        display: grid;
        grid-template-columns: repeat(var(--row-count), minmax(0, 1fr));
        align-items: start;
      }
      .inline-row--stack {
        display: flex;
        flex-direction: column;
        align-items: stretch;
      }
      /* From 992px (the ladder of src/app/breakpoints.ts) the elements of a block stand on the page's twelve columns. */
      @media (min-width: 992px) {
        .inline-row--stack {
          display: grid;
          grid-template-columns: repeat(12, minmax(0, 1fr));
          column-gap: 24px !important;
          align-content: start;
        }
        .inline-row--stack > * {
          grid-column: 1 / -1;
          min-width: 0;
        }
      }
      .inline-row--flex {
        display: flex;
        flex-direction: row;
        align-items: flex-start;
      }
      .inline-row--flex > .inline-row-cell {
        flex: 1 1 0;
      }
      .inline-row--flex > .inline-row-cell--spacer {
        flex: 0 0 var(--spacer-size, 24px);
      }
      .inline-row-group {
        display: flex;
        align-items: flex-start;
        width: 100%;
      }
      /* "N in a row": the elements fill rows of N equal columns, the last row keeps the same column width. */
      @media (min-width: 992px) {
        .inline-row-group--wrap {
          display: grid;
          grid-template-columns: repeat(var(--group-per-row), minmax(0, 1fr));
        }
      }
      .inline-row-group > .inline-row-cell,
      .inline-row-group > .inline-row-col {
        flex: 1 1 0;
        min-width: 0;
      }
      .inline-row-col {
        display: flex;
        flex-direction: column;
      }
      .inline-row-cell {
        position: relative;
        min-width: 0;
      }
      /* The frame of a selected cell hugs its visible content (set in fitOutline); a selected element draws its own. */
      .inline-row-cell--outlined::after {
        content: '';
        position: absolute;
        z-index: 1;
        left: var(--outline-left, 0);
        top: var(--outline-top, 0);
        width: var(--outline-width, 100%);
        height: var(--outline-height, 100%);
        outline: 1px solid #4d82de;
        outline-offset: 2px;
        pointer-events: none;
      }
      .inline-row-tools {
        position: absolute;
        top: -26px;
        left: 0;
        z-index: 260;
        display: flex;
        background: #244c70;
        color: #fff;
        border-radius: 5px;
        opacity: 0;
      }
      .inline-row-cell:hover > .inline-row-tools,
      .inline-row-cell--selected > .inline-row-tools {
        opacity: 1;
      }
      .inline-row-tools button {
        padding: 4px 6px;
        border: 0;
        border-right: 1px solid #ffffff25;
        background: transparent;
        color: inherit;
        font:
          11px/18px Inter,
          sans-serif;
        cursor: pointer;
      }
      .inline-row-tools button:disabled {
        opacity: 0.35;
      }
      /* Widths are steps of the ladder in src/app/breakpoints.ts (Angular needs the numbers written out here). */
      @media (min-width: 992px) and (max-width: 1199.98px) {
        .inline-row-frame {
          width: calc(100% - 80px);
        }
      }
      @media (min-width: 768px) and (max-width: 991.98px) {
        .inline-row-frame {
          width: calc(100% - 80px);
        }
      }
      @media (max-width: 767.98px) {
        .inline-row-frame {
          width: calc(100% - 40px);
        }
      }
      /* Below the desktop width pictures and elements of a row stand one under another. */
      @media (max-width: 991.98px) {
        .inline-row--flex > .inline-row-cell:not(.inline-row-cell--spacer) {
          flex: 0 0 auto;
        }
        /* Pictures of a row keep the gap they have side by side when they stand one under another. */
        .inline-row-group {
          flex-direction: column;
        }
        .inline-row {
          display: flex;
          flex-direction: column;
          gap: var(--row-gap, 24px) !important;
        }
        .inline-row-cell {
          width: 100%;
        }
      }
    `
  ]
})
export class BlockRow {
  readonly block = input.required<Block>();
  readonly blocks = input<Block[]>([]);
  readonly editable = input(false);
  readonly selectedId = input<string | null>(null);
  readonly elementBlockId = input<string | null>(null);
  readonly busy = input(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterEveryRender(() => this.fitOutline());
  }

  @HostListener('window:resize') fitOutline() {
    const cell = this.host.querySelector<HTMLElement>('.inline-row-cell--outlined');
    if (!cell) return;
    const box = cell.getBoundingClientRect();
    const rects = [...cell.querySelectorAll<HTMLElement>(CONTENT_SELECTOR)]
      .map(element => element.getBoundingClientRect())
      .filter(rect => rect.width > 0 && rect.height > 0);
    if (!rects.length) return;
    const left = Math.min(...rects.map(r => r.left)),
      top = Math.min(...rects.map(r => r.top));
    const right = Math.max(...rects.map(r => r.right)),
      bottom = Math.max(...rects.map(r => r.bottom));
    const set = (name: string, value: number) =>
      cell.style.setProperty(name, Math.round(value * 10) / 10 + 'px');
    set('--outline-left', left - box.left);
    set('--outline-top', top - box.top);
    set('--outline-width', right - left);
    set('--outline-height', bottom - top);
  }
  readonly isInlineElement = isInlineElement;
  readonly isNested = computed(() => !!this.block().fields['row-parent']);
  readonly children = computed(() => rowChildren(this.blocks(), this.block().id));
  readonly elements = computed(() => rowElements(this.blocks(), this.block()));
  readonly isContainer = isContainer;
  readonly equalHeights = computed(() => this.block().fields['container-equal-heights'] === 'true');
  readonly perRow = computed(() => {
    const count = Number(this.block().fields['container-per-row']);
    return count >= 2 && count <= 6 ? count : 0;
  });
  readonly columnsOf = groupColumns;
  readonly grouped = computed(
    () => isContainer(this.block().type) && containerDirection(this.block()) === 'vertical'
  );
  readonly entries = computed(() => containerEntries(this.blocks(), this.block()));
  readonly groupGap = computed(() => (this.block().fields['row-gap'] !== undefined ? this.gap() : 24));
  readonly direction = computed(() => containerDirection(this.block()));
  readonly gap = computed(() =>
    Math.max(
      0,
      Math.min(240, Number(this.block().fields['row-gap'] ?? (isContainer(this.block().type) ? 0 : 24)) || 0)
    )
  );
  readonly typeLabel = (type: string) =>
    type === 'text-block' ? 'Текст' : BLOCK_TYPES.find(item => item.type === type)?.label || 'Элемент';
  private readonly width = signal(window.innerWidth);
  @HostListener('window:resize') resized() {
    this.width.set(window.innerWidth);
  }
  // the gap a spacer makes between the elements of a row, on this screen
  readonly spacerSize = (item: Block) =>
    item.type === 'spacer' ? spacerHeightFor(item.fields, spacerScreenForWidth(this.width())) : null;
}
