import { Component, Injectable, inject, signal } from '@angular/core';

export type EditorTheme = 'light' | 'dark';
const STORAGE_KEY = 'cms-editor-theme';

// The theme of the editor: the data-theme attribute of <html> carries the tokens of editor-theme.css. The choice is
// remembered in the browser; the first time it follows the system theme.
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<EditorTheme>(this.initial());
  constructor() {
    this.apply(this.theme());
    // the canvas of the visual editor is a page of its own: when the theme is switched in the editor it follows
    window.addEventListener('storage', event => {
      if (event.key === STORAGE_KEY && (event.newValue === 'light' || event.newValue === 'dark')) {
        this.theme.set(event.newValue);
        this.apply(event.newValue);
      }
    });
  }
  toggle() {
    this.set(this.theme() === 'dark' ? 'light' : 'dark');
  }
  set(theme: EditorTheme) {
    this.theme.set(theme);
    this.apply(theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // private window: the choice only lives until the page is closed
    }
  }
  private initial(): EditorTheme {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // storage is blocked: follow the system
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  private apply(theme: EditorTheme) {
    document.documentElement.dataset['theme'] = theme;
  }
}

@Component({
  selector: 'cms-theme-toggle',
  template: `
    <button
      type="button"
      class="theme-toggle"
      role="switch"
      [attr.aria-checked]="dark()"
      [attr.aria-label]="dark() ? 'Включить светлую тему' : 'Включить тёмную тему'"
      [title]="dark() ? 'Светлая тема' : 'Тёмная тема'"
      (click)="themes.toggle()"
    >
      <span class="theme-toggle__option" [class.theme-toggle__option--on]="!dark()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      </span>
      <span class="theme-toggle__option" [class.theme-toggle__option--on]="dark()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />
        </svg>
      </span>
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .theme-toggle {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 3px;
      border: 1px solid var(--e-border);
      border-radius: 999px;
      background: var(--e-surface-2);
      cursor: pointer;
    }
    .theme-toggle:focus-visible {
      outline: 2px solid var(--e-accent);
      outline-offset: 2px;
    }
    .theme-toggle__option {
      display: grid;
      place-items: center;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      color: var(--e-text-3);
      transition:
        background 0.2s,
        color 0.2s;
    }
    .theme-toggle__option--on {
      background: var(--e-primary);
      color: var(--e-on-primary);
    }
    svg {
      width: 15px;
      height: 15px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    @media (prefers-reduced-motion: reduce) {
      .theme-toggle__option {
        transition: none;
      }
    }
  `
})
export class ThemeToggle {
  readonly themes = inject(ThemeService);
  dark() {
    return this.themes.theme() === 'dark';
  }
}
