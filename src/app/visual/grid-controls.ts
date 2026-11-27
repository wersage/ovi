import { Component, ElementRef, HostListener, inject, input, output, signal } from '@angular/core';
import { UiIcon } from '../ui/primitives';
import { GridSettings } from './editor-grid';
import { ColorField } from '../components/color-field';

@Component({
  selector: 'cms-grid-controls',
  imports: [UiIcon, ColorField],
  template: `
    <div class="grid-buttons" role="group" aria-label="Сетка редактора">
      <button
        type="button"
        [class.active]="settings().enabled"
        [attr.aria-pressed]="settings().enabled"
        (click)="change.emit({ enabled: !settings().enabled })"
        title="Показать или скрыть сетку"
        ><ui-icon name="grid" />Сетка</button
      >
      <button
        type="button"
        aria-label="Настройки сетки"
        [attr.aria-expanded]="open()"
        aria-controls="editor-grid-settings"
        (click)="open.set(!open())"
        >⌄</button
      >
      <button
        type="button"
        aria-label="Примагничивание к сетке"
        [class.active]="settings().enabled && settings().snap"
        [attr.aria-pressed]="settings().enabled && settings().snap"
        [disabled]="!settings().enabled"
        title="Примагничивание к сетке · Alt временно отключает привязку"
        (click)="change.emit({ snap: !settings().snap })"
        ><svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 3h4v9a3 3 0 0 0 6 0V3h4v9a7 7 0 0 1-14 0V3Zm0 4h4m6 0h4" /></svg
      ></button>
    </div>
    @if (open()) {
      <section class="grid-settings" id="editor-grid-settings" aria-label="Настройки сетки">
        <div class="grid-settings-title"
          ><strong>Сетка редактора</strong
          ><button type="button" aria-label="Закрыть настройки сетки" (click)="open.set(false)"
            >×</button
          ></div
        >
        <label class="grid-check"
          ><input
            type="checkbox"
            [checked]="settings().enabled"
            (change)="change.emit({ enabled: $any($event.target).checked })"
          />Показывать сетку</label
        >
        <div class="grid-checks"
          ><label class="grid-check"
            ><input
              type="checkbox"
              [checked]="settings().showColumns"
              (change)="change.emit({ showColumns: $any($event.target).checked })"
            />Колонки</label
          ><label class="grid-check"
            ><input
              type="checkbox"
              [checked]="settings().showRows"
              (change)="change.emit({ showRows: $any($event.target).checked })"
            />Горизонтальные линии</label
          ></div
        >
        <div class="grid-numbers">
          <label
            >Колонки<input
              type="number"
              min="1"
              max="24"
              step="1"
              [value]="settings().columns"
              (input)="number('columns', $event, 1, 24)"
              (change)="commit('columns', $event, 1, 24)"
          /></label>
          <label
            >Между колонками, px<input
              type="number"
              min="0"
              max="96"
              step="1"
              [value]="settings().gutter"
              (input)="number('gutter', $event, 0, 96)"
              (change)="commit('gutter', $event, 0, 96)"
          /></label>
          <label
            >Поля по краям, px<input
              type="number"
              min="0"
              max="240"
              step="1"
              [value]="settings().margin"
              (input)="number('margin', $event, 0, 240)"
              (change)="commit('margin', $event, 0, 240)"
          /></label>
          <label
            >Шаг по вертикали, px<input
              type="number"
              min="4"
              max="128"
              step="1"
              [value]="settings().rowStep"
              (input)="number('rowStep', $event, 4, 128)"
              (change)="commit('rowStep', $event, 4, 128)"
          /></label>
        </div>
        <div class="grid-color"
          ><div class="grid-color-field"
            ><span>Цвет</span
            ><cms-color-field
              label="Цвет сетки"
              [value]="settings().color"
              [allowEmpty]="false"
              (valueChange)="change.emit({ color: $event })"
            ></cms-color-field></div
          ><label
            >Непрозрачность, {{ settings().opacity }}%<input
              type="range"
              min="3"
              max="40"
              step="1"
              aria-label="Непрозрачность сетки"
              [value]="settings().opacity"
              (input)="number('opacity', $event, 3, 40)" /></label
        ></div>
        <label class="grid-check"
          ><input
            type="checkbox"
            [checked]="settings().snap"
            (change)="change.emit({ snap: $any($event.target).checked })"
          />Примагничивание к сетке</label
        >
        <p
          >Разделители и отступы привязываются к видимым линиям. Alt при перетягивании временно отключает
          привязку.</p
        >
        <div class="grid-settings-bottom"
          ><span>Размеры отдельно для компьютера, планшета и телефона. Сетка видна только в CMS.</span
          ><button type="button" (click)="reset.emit()">Сбросить</button></div
        >
      </section>
    }
  `,
  styles: [
    `
      :host {
        position: relative;
        display: block;
        flex-shrink: 0;
        font:
          11px/17px Inter,
          Arial,
          sans-serif;
        color: var(--e-accent-text);
      }
      .grid-buttons {
        display: flex;
        gap: 2px;
      }
      .grid-buttons button {
        display: flex;
        align-items: center;
        gap: 5px;
        min-height: 28px;
        padding: 5px 6px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--e-text-3);
        font: inherit;
        cursor: pointer;
      }
      .grid-buttons button.active {
        background: var(--e-surface-2);
        color: var(--e-accent-text);
      }
      .grid-buttons button:disabled {
        opacity: 0.35;
        cursor: default;
      }
      .grid-buttons svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.6;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .grid-settings {
        position: absolute;
        right: 0;
        top: 36px;
        z-index: 600;
        width: 312px;
        padding: 16px;
        display: grid;
        gap: 14px;
        background: var(--e-surface);
        border: 1px solid var(--e-border);
        border-radius: 10px;
        box-shadow: 0 10px 35px #244c7030;
      }
      .grid-settings-title {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 13px;
      }
      .grid-settings-title button {
        border: 0;
        background: none;
        color: var(--e-text-3);
        font-size: 20px;
        cursor: pointer;
      }
      .grid-settings label {
        display: grid;
        gap: 6px;
        font-size: 10px;
      }
      .grid-settings .grid-check {
        display: flex;
        align-items: center;
        gap: 7px;
        font-size: 11px;
      }
      .grid-check input {
        margin: 0;
        accent-color: var(--e-accent);
      }
      .grid-checks {
        display: flex;
        gap: 14px;
      }
      .grid-numbers {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }
      .grid-numbers input {
        width: 100%;
        min-width: 0;
        height: 32px;
        padding: 6px 8px;
        border: 1px solid var(--e-border);
        border-radius: 6px;
        color: var(--e-accent-text);
        background: var(--e-surface);
        font:
          11px/17px Inter,
          Arial,
          sans-serif;
      }
      .grid-color {
        display: grid;
        grid-template-columns: 1fr;
        gap: 12px;
      }
      .grid-color-field {
        display: grid;
        gap: 6px;
        font-size: 10px;
      }
      .grid-color input[type='range'] {
        width: 100%;
        accent-color: var(--e-accent);
      }
      .grid-settings p,
      .grid-settings-bottom span {
        margin: 0;
        color: var(--e-text-3);
        font-size: 10px;
        line-height: 16px;
      }
      .grid-settings-bottom {
        display: flex;
        align-items: center;
        gap: 12px;
        border-top: 1px solid var(--e-canvas);
        padding-top: 12px;
      }
      .grid-settings-bottom button {
        padding: 6px 8px;
        border: 1px solid var(--e-border);
        border-radius: 5px;
        color: var(--e-accent-text);
        background: var(--e-surface);
        font:
          10px/16px Inter,
          Arial,
          sans-serif;
        cursor: pointer;
      }
      button:focus-visible,
      input:focus-visible {
        outline: 2px solid var(--e-accent);
        outline-offset: 2px;
      }
    `
  ]
})
export class GridControls {
  readonly settings = input.required<GridSettings>();
  readonly change = output<Partial<GridSettings>>();
  readonly reset = output<void>();
  readonly open = signal(false);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  number(
    key: 'columns' | 'gutter' | 'margin' | 'rowStep' | 'opacity',
    event: Event,
    min: number,
    max: number
  ) {
    const raw = (event.target as HTMLInputElement).value,
      value = Number(raw);
    if (raw !== '' && Number.isFinite(value) && value >= min && value <= max)
      this.change.emit({ [key]: Math.round(value) });
  }
  commit(key: 'columns' | 'gutter' | 'margin' | 'rowStep', event: Event, min: number, max: number) {
    const input = event.target as HTMLInputElement,
      value = Number(input.value),
      next =
        input.value === ''
          ? this.settings()[key]
          : Math.max(min, Math.min(max, Number.isFinite(value) ? Math.round(value) : this.settings()[key]));
    input.value = String(next);
    this.change.emit({ [key]: next });
  }
  @HostListener('document:click', ['$event']) outside(event: MouseEvent) {
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }
  @HostListener('window:message', ['$event']) canvasAction(event: MessageEvent) {
    const frame = this.host.nativeElement.closest('cms-visual-editor')?.querySelector('iframe');
    if (
      event.origin === location.origin &&
      event.source === frame?.contentWindow &&
      event.data?.type === 'cms:select'
    )
      this.open.set(false);
  }
  @HostListener('window:keydown.escape') escape() {
    this.open.set(false);
  }
}
