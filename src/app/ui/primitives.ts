import { Component, Directive, input } from '@angular/core';

// Angular adaptations of the public shadcn/ui component variants.
@Directive({
  selector: 'button[uiButton],a[uiButton]',
  host: { class: 'ui-button', '[attr.data-variant]': 'variant()' }
})
export class UiButton {
  readonly variant = input<'default' | 'outline' | 'ghost' | 'destructive'>('outline');
}
@Directive({ selector: 'input[uiInput],textarea[uiInput],select[uiInput]', host: { class: 'ui-input' } })
export class UiInput {}
@Directive({ selector: '[uiBadge]', host: { class: 'ui-badge' } })
export class UiBadge {}
@Directive({ selector: '[uiCard]', host: { class: 'ui-card' } })
export class UiCard {}

const paths: Record<string, string> = {
  backup: 'M4 4h16v5H4z M6 9v11h12V9 M10 13h4',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4',
  frame: 'M4 4h16v16H4Z M12 9v6 M9 12h6',
  spacer: 'M3 3h18 M3 21h18 M12 6v12 M9 9l3-3 3 3 M9 15l3 3 3-3',
  calendar: 'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 14h2 M14 14h2 M8 17h2',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  arrow: 'M7 17 17 7 M7 7h10v10',
  plus: 'M11.9922 4.00012V20.0001M19.9922 12.0001H3.99222',
  image:
    'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z M3 16l5-5 4 4 4-6 5 7 M7 7h.01',
  layers: 'm12 3 10 5-10 5L2 8l10-5Z M2 12l10 5 10-5 M2 16l10 5 10-5',
  upload: 'M12 16V3 M7 8l5-5 5 5 M3 15v5a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-5',
  file: 'M14 2H5a1 1 0 0 0-1 1v18a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V8l-6-6Z M14 2v6h6 M8 13h8 M8 17h6',
  up: 'm6 14 6-6 6 6',
  down: 'm6 10 6 6 6-6',
  trash: 'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
  check: 'm5 12 4 4L19 6',
  chevron: 'm9 5 7 7-7 7',
  text: 'M5 7V5h14v2 M12 5v14 M9 19h6',
  refresh: 'M20 7a9 9 0 0 0-15-2L2 8 M2 3v5h5 M4 17a9 9 0 0 0 15 2l3-3 M22 21v-5h-5',
  save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z M7 3v6h10V3 M7 21v-8h10v8'
};
@Component({
  selector: 'ui-icon',
  host: { 'aria-hidden': 'true', '[class.icon-plus]': 'name() === "plus"' },
  template:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" [attr.stroke-width]="name() === &quot;plus&quot; ? 2 : 1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path [attr.d]="path()"/></svg>',
  styles:
    ':host{display:inline-flex;width:16px;height:16px;flex-shrink:0;vertical-align:middle}:host(.icon-plus){width:24px;height:24px}svg{width:100%;height:100%}'
})
export class UiIcon {
  readonly name = input('file');
  path() {
    return paths[this.name()] || paths['file'];
  }
}
