import { Component, input, output } from '@angular/core';
import { SPACER_PRESETS, spacerPreset } from '../spacer';

@Component({
  selector: 'cms-spacer-presets',
  template: `
    <label class="spacer-presets"
      >{{ label() }}
      <select [attr.aria-label]="label()" [value]="value() ?? ''" [disabled]="disabled()" (change)="choose($event)">
        @if (emptyLabel()) {
          <option value="" [selected]="value() === null">{{ emptyLabel() }}</option>
        }
        @if (value() !== null && !isPreset(value()!) && !(allowZero() && value() === 0)) {
          <option [value]="value()" selected disabled>Свой размер — {{ value() }} px</option>
        }
        @if (allowZero()) {
          <option value="0" [selected]="value() === 0">0 px</option>
        }
        @for (size of presets; track size) {
          <option [value]="size" [selected]="value() === size">{{ size }} px</option>
        }
      </select>
    </label>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .spacer-presets {
        display: grid;
        gap: 6px;
        margin: 0 0 12px;
        color: inherit;
        font: inherit;
      }
      .spacer-presets select {
        display: block;
        width: 100%;
        min-width: 0;
        padding: 7px 9px;
        border: 1px solid var(--e-border);
        border-radius: 6px;
        background: var(--e-surface);
        color: var(--e-accent-text);
        font: inherit;
        cursor: pointer;
      }
      .spacer-presets select:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .spacer-presets select:focus-visible {
        outline: 2px solid var(--e-accent);
        outline-offset: 2px;
      }
    `
  ]
})
export class SpacerPresets {
  readonly value = input<number | null>(48);
  // With a label, the list also has an empty choice: the size of the wider screen applies.
  readonly emptyLabel = input('');
  readonly label = input('Предустановленный размер');
  readonly disabled = input(false);
  // adds "0 px": no space
  readonly allowZero = input(false, { transform: (value: unknown) => value === '' || value === true || value === 'true' });
  readonly sizeChange = output<number>();
  readonly cleared = output<void>();
  readonly presets = SPACER_PRESETS;
  isPreset(value: number) {
    return spacerPreset(value) !== null;
  }
  choose(event: Event) {
    const raw = (event.target as HTMLSelectElement).value;
    if (this.disabled()) return;
    if (raw === '') {
      this.cleared.emit();
      return;
    }
    if (raw === '0' && this.allowZero()) {
      this.sizeChange.emit(0);
      return;
    }
    const size = spacerPreset(raw);
    if (size !== null) this.sizeChange.emit(size);
  }
}
