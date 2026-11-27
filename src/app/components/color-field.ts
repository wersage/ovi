import { Component, EventEmitter, Input, OnChanges, Output, signal } from '@angular/core';

function normalizeHex(value: string): string | null {
  const hex = value.trim().replace(/^#/, '');
  if (!/^(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex)) return null;
  return (
    '#' +
    (hex.length === 3
      ? hex
          .split('')
          .map(char => char + char)
          .join('')
      : hex
    ).toLowerCase()
  );
}

@Component({
  selector: 'cms-color-field',
  template: `
    <div class="hex-color-row">
      <span class="hex-color-swatch" aria-hidden="true" [class.hex-color-swatch--none]="showsNone()" [style.background-color]="showsNone() ? null : color()"></span>
      <div class="hex-color-code"
        ><span aria-hidden="true">HEX</span
        ><input
          type="text"
          [attr.aria-label]="label + ' HEX'"
          [value]="draft()"
          [disabled]="disabled"
          [attr.aria-invalid]="invalid()"
          spellcheck="false"
          autocomplete="off"
          [attr.placeholder]="emptyLabel || '#F1F1F5'"
          (focus)="focused = true"
          (input)="type($event)"
          (paste)="paste($event)"
          (blur)="commit()"
          (keydown.enter)="$event.preventDefault(); commit()"
      /></div>
    </div>
    @if (invalid()) {
      <span class="hex-color-error" role="status">Укажите HEX: #1A3A48 или 1A3A48.</span>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        flex: 1;
        min-width: 0;
      }
      .hex-color-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .hex-color-swatch {
        width: 32px;
        height: 32px;
        flex: none;
        padding: 2px;
        border: 1px solid var(--e-border);
        border-radius: 5px;
        background: white;
      }
      .hex-color-swatch--none {
        background: conic-gradient(#d0d5dd 25%, #fff 0 50%, #d0d5dd 0 75%, #fff 0) 0 0 / 10px 10px;
      }
      .hex-color-code {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        flex: 1;
        height: 32px;
        padding: 0 8px;
        border: 1px solid var(--e-border);
        border-radius: 5px;
        background: var(--e-surface);
      }
      .hex-color-code:focus-within {
        border-color: var(--e-accent);
        box-shadow: 0 0 0 2px #6c9ddc25;
      }
      .hex-color-code > span {
        font:
          10px/16px Inter,
          Arial,
          sans-serif;
        color: var(--e-text-3);
      }
      .hex-color-code > input {
        width: 100%;
        min-width: 0;
        height: 28px;
        padding: 0;
        border: 0;
        outline: none;
        background: transparent;
        color: var(--e-accent-text);
        font:
          12px/20px Consolas,
          monospace;
      }
      .hex-color-code:has(input[aria-invalid='true']) {
        border-color: var(--e-border-strong);
      }
      .hex-color-error {
        display: block;
        margin-top: 5px;
        color: var(--e-danger-text);
        font:
          11px/16px Inter,
          Arial,
          sans-serif;
      }
      input:disabled {
        opacity: 0.5;
        cursor: default;
      }
    `
  ]
})
export class ColorField implements OnChanges {
  @Input() value = '';
  @Input() label = 'Цвет фона';
  @Input() disabled = false;
  @Input() fallback = '#f1f1f5';
  @Input() allowEmpty = true;
  // when set, an empty value shows this text and a checkered swatch instead of the fallback colour
  @Input() emptyLabel = '';
  @Output() valueChange = new EventEmitter<string>();
  readonly draft = signal('#F1F1F5');
  readonly invalid = signal(false);
  focused = false;
  showsNone() {
    return !!this.emptyLabel && !normalizeHex(this.value);
  }
  color() {
    return normalizeHex(this.value) || normalizeHex(this.fallback) || '#f1f1f5';
  }
  ngOnChanges() {
    if (!this.focused) {
      this.draft.set(this.showsNone() ? '' : this.color().toUpperCase());
      this.invalid.set(false);
    }
  }
  type(event: Event) {
    const raw = (event.target as HTMLInputElement).value;
    this.draft.set(raw);
    this.invalid.set(false);
    const value = normalizeHex(raw);
    if (value && raw.trim().replace(/^#/, '').length === 6) this.valueChange.emit(value);
  }
  paste(event: ClipboardEvent) {
    const value = normalizeHex(event.clipboardData?.getData('text/plain') || '');
    if (!value || this.disabled) return;
    event.preventDefault();
    this.apply(value);
  }
  commit() {
    this.focused = false;
    const raw = this.draft().trim();
    if (!raw && this.allowEmpty) {
      this.valueChange.emit('');
      this.draft.set(this.emptyLabel ? '' : this.fallback.toUpperCase());
      this.invalid.set(false);
      return;
    }
    const value = normalizeHex(raw);
    if (value) this.apply(value);
    else this.invalid.set(true);
  }
  private apply(value: string) {
    this.draft.set(value.toUpperCase());
    this.invalid.set(false);
    this.valueChange.emit(value);
  }
}
