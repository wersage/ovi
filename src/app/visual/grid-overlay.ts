import { Component, computed, input } from '@angular/core';
import { gridGeometry, GridSettings } from './editor-grid';

@Component({
  selector: 'cms-grid-overlay',
  template: `
    @if (settings().enabled) {
      <div
        class="editor-grid-overlay"
        data-editor-grid
        aria-hidden="true"
        [style.opacity]="settings().opacity / 100"
      >
        @if (settings().showColumns) {
          <div
            class="editor-grid-columns"
            [style.left.px]="geometry().margin"
            [style.width.px]="geometry().contentWidth"
            [style.background-image]="columns()"
            [style.background-size]="geometry().pitch + 'px 100%'"
          ></div>
        }
        @if (settings().showRows) {
          <div
            class="editor-grid-rows"
            [style.background-image]="rows()"
            [style.background-size]="'100% ' + settings().rowStep + 'px'"
            [style.background-position-y.px]="-scrollTop()"
          ></div>
        }
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: contents;
      }
      .editor-grid-overlay {
        position: fixed;
        inset: 0;
        z-index: 150;
        pointer-events: none;
        overflow: hidden;
      }
      .editor-grid-columns {
        position: absolute;
        top: 0;
        bottom: 0;
        background-repeat: repeat-x;
      }
      .editor-grid-rows {
        position: absolute;
        inset: 0;
        background-repeat: repeat-y;
        opacity: 0.65;
      }
    `
  ]
})
export class GridOverlay {
  readonly settings = input.required<GridSettings>();
  readonly width = input.required<number>();
  readonly scrollTop = input(0);
  readonly geometry = computed(() => gridGeometry(this.settings(), this.width()));
  readonly columns = computed(
    () =>
      `linear-gradient(to right,${this.settings().color} 0,${this.settings().color} ${this.geometry().columnWidth}px,transparent ${this.geometry().columnWidth}px,transparent 100%)`
  );
  readonly rows = computed(() => `linear-gradient(to bottom,${this.settings().color} 1px,transparent 1px)`);
}
