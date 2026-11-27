import { Component, computed, input, output, signal } from '@angular/core';
import { Block } from '../content';
import {
  changeDivider,
  DividerChange,
  DividerScreen,
  dividerSize,
  dividerSlots,
  resolvedDividerSize,
  managedDividers
} from '../internal-dividers';
import { UiButton, UiIcon, UiInput } from '../ui/primitives';
import { SpacerPresets } from './spacer-presets';

@Component({
  selector: 'cms-internal-dividers',
  imports: [SpacerPresets, UiButton, UiIcon, UiInput],
  template: `
    @if (slots().length) {
      <section class="divider-editor" aria-label="Внутренние разделители">
        <h3>Внутренние разделители</h3>
        <p
          >Горизонтальный разделитель задаёт высоту между элементами, вертикальный — ширину между
          колонками.</p
        >
        @for (slot of added(); track slot.key) {
          <div class="divider-editor-card" [attr.data-divider-settings]="slot.key">
            <div class="divider-editor-heading"
              ><strong>{{ slot.label }}</strong
              ><button
                uiButton
                variant="ghost"
                type="button"
                [disabled]="disabled()"
                [attr.aria-label]="'Удалить разделитель: ' + slot.label"
                (click)="emit(slot.key, null)"
                ><ui-icon name="trash" /></button
            ></div>
            <span class="divider-editor-axis">{{
              slot.axis === 'vertical' ? 'Вертикальный' : 'Горизонтальный'
            }}</span>
            <cms-spacer-presets
              [value]="mainSize(slot.key)"
              [disabled]="disabled()"
              allowZero="true"
              (sizeChange)="emit(slot.key, $event || null)"
            ></cms-spacer-presets>
            <cms-spacer-presets
              label="На 1024 (992–1199 px)"
              emptyLabel="Как на компьютере"
              allowZero="true"
              [value]="ownSize(slot.key, 'laptop')"
              [disabled]="disabled()"
              (sizeChange)="emitScreen(slot.key, 'laptop', $event)"
              (cleared)="emitScreen(slot.key, 'laptop', null)"
            ></cms-spacer-presets>
            <cms-spacer-presets
              label="На планшете (768–991 px)"
              emptyLabel="Как на компьютере"
              allowZero="true"
              [value]="ownSize(slot.key, 'tablet')"
              [disabled]="disabled()"
              (sizeChange)="emitScreen(slot.key, 'tablet', $event)"
              (cleared)="emitScreen(slot.key, 'tablet', null)"
            ></cms-spacer-presets>
            <cms-spacer-presets
              label="На телефоне (до 767 px)"
              emptyLabel="Как на компьютере"
              allowZero="true"
              [value]="ownSize(slot.key, 'phone')"
              [disabled]="disabled()"
              (sizeChange)="emitScreen(slot.key, 'phone', $event)"
              (cleared)="emitScreen(slot.key, 'phone', null)"
            ></cms-spacer-presets>
            <label class="divider-editor-white"
              ><input
                type="checkbox"
                [disabled]="disabled()"
                [checked]="white(slot.key)"
                (change)="emit(slot.key, mainSize(slot.key), $any($event.target).checked)"
              />Белая подложка</label
            >
          </div>
        }
        @if (available().length) {
          <label
            >Направление<select
              uiInput
              [disabled]="disabled()"
              [value]="axis()"
              (change)="axis.set($any($event.target).value); selected.set('')"
              ><option value="horizontal">Горизонтальный</option
              ><option value="vertical">Вертикальный</option></select
            ></label
          >
          @if (choices().length) {
            <label
              >Место внутри компонента<select
                uiInput
                [disabled]="disabled()"
                [value]="choice()"
                (change)="selected.set($any($event.target).value)"
              >
                @for (slot of choices(); track slot.key) {
                  <option [value]="slot.key">{{ slot.label }}</option>
                }
              </select></label
            >
            <cms-spacer-presets
              label="Размер нового внутреннего разделителя"
              [value]="newSize()"
              [disabled]="disabled()"
              (sizeChange)="newSize.set($event)"
            ></cms-spacer-presets>
            <button uiButton type="button" [disabled]="disabled()" (click)="emit(choice(), newSize(), false)"
              ><ui-icon name="plus" />Добавить разделитель</button
            >
          } @else {
            <p>Для этого направления все доступные разделители уже добавлены.</p>
          }
        }
        @if (added().length) {
          <p
            >{{
              managedDividers(block().type)
                ? 'Удаление разделителя убирает промежуток.'
                : 'Удаление разделителя возвращает исходный отступ.'
            }}
            В мобильной версии компоненты сохраняют адаптивные отступы.</p
          >
        }
      </section>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .divider-editor {
        display: grid;
        gap: 12px;
        padding: 20px 16px;
        border-top: 1px solid var(--e-border);
        font:
          12px/1.5 Inter,
          Arial,
          sans-serif;
        color: var(--e-accent-text);
      }
      .divider-editor h3 {
        margin: 0;
        font-size: 14px;
      }
      .divider-editor p {
        margin: 0;
        color: var(--e-text-3);
        font-size: 11px;
      }
      .divider-editor label {
        display: grid;
        gap: 6px;
      }
      .divider-editor input[type='range'] {
        width: 100%;
        accent-color: var(--e-accent);
      }
      .divider-editor-card {
        display: grid;
        gap: 10px;
        padding: 12px;
        border: 1px solid var(--e-border);
        border-radius: 8px;
        background: var(--e-surface-1);
      }
      .divider-editor-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .divider-editor-heading strong {
        font-size: 12px;
      }
      .divider-editor-heading button {
        flex-shrink: 0;
        padding: 5px;
        color: var(--e-danger-text);
      }
      .divider-editor-axis {
        color: var(--e-text-3);
        font-size: 11px;
      }
      .divider-editor .divider-editor-white {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .divider-editor-white input {
        accent-color: var(--e-accent);
      }
      .ui-input {
        width: 100%;
        min-width: 0;
        min-height: 34px;
        padding: 8px 10px;
        border: 1px solid var(--e-border);
        border-radius: 6px;
        background: var(--e-surface);
        color: var(--e-accent-text);
        font:
          11px/17px Inter,
          Arial,
          sans-serif;
      }
      .ui-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-height: 32px;
        padding: 7px 10px;
        border: 1px solid var(--e-border);
        border-radius: 6px;
        background: var(--e-surface);
        color: var(--e-accent-text);
        font:
          11px/17px Inter,
          Arial,
          sans-serif;
        cursor: pointer;
      }
      .ui-button[data-variant='ghost'] {
        border-color: transparent;
        background: transparent;
      }
      .ui-button:hover:not(:disabled) {
        background: var(--e-surface-2);
      }
      .ui-button:disabled,
      .ui-input:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .ui-button:focus-visible,
      .ui-input:focus-visible {
        outline: 2px solid var(--e-accent);
        outline-offset: 2px;
      }
      .divider-editor-heading .ui-button {
        min-height: 28px;
      }
    `
  ]
})
export class InternalDividersEditor {
  readonly block = input.required<Block>();
  readonly disabled = input(false);
  readonly viewportWidth = input(1280);
  readonly viewportHeight = input(Infinity);
  readonly layoutWidth = input(1280);
  readonly managedDividers = managedDividers;
  readonly dividerChange = output<DividerChange>();
  readonly axis = signal<'horizontal' | 'vertical'>('horizontal');
  readonly selected = signal('');
  readonly newSize = signal(48);
  readonly slots = computed(() => dividerSlots(this.block().type, this.block().fields));
  readonly added = computed(() => this.slots().filter(slot => this.size(slot.key) !== null));
  readonly available = computed(() => this.slots().filter(slot => this.size(slot.key) === null));
  readonly choices = computed(() => this.available().filter(slot => slot.axis === this.axis()));
  readonly choice = computed(
    () => this.choices().find(slot => slot.key === this.selected())?.key || this.choices()[0]?.key || ''
  );
  size(slot: string) {
    return resolvedDividerSize(
      this.block().type,
      this.block().fields,
      slot,
      this.viewportWidth(),
      this.viewportHeight(),
      this.layoutWidth()
    );
  }
  // the main size of a divider, the one of a computer, whichever screen is shown
  mainSize(slot: string) {
    const own = Object.fromEntries(
      Object.entries(this.block().fields).filter(([key]) => !/-(?:laptop|tablet|phone)$/.test(key))
    );
    return (
      resolvedDividerSize(this.block().type, own, slot, 1440, this.viewportHeight(), this.layoutWidth()) || 48
    );
  }
  ownSize(slot: string, screen: DividerScreen) {
    const value = this.block().fields['divider-' + slot + '-' + screen];
    return value === '0' ? 0 : dividerSize(value);
  }
  emitScreen(slot: string, screen: DividerScreen, size: number | null) {
    if (!this.disabled()) this.dividerChange.emit({ slot, size, white: this.white(slot), screen });
  }
  white(slot: string) {
    return this.block().fields['divider-' + slot + '-white'] === 'true';
  }
  emit(slot: string, size: number | null, white = this.white(slot), commit = false) {
    if (
      !this.disabled() &&
      (commit ||
        changeDivider(this.block().type, this.block().fields, { slot, size, white }) !== this.block().fields)
    )
      this.dividerChange.emit({ slot, size, white, commit });
  }
}
