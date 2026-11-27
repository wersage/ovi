// The one place that says at which screen widths the page changes. Every width used by the page's scripts comes
// from here. Style sheets, and the styles inside components (block-row.ts, standalone-blocks.ts), cannot read it,
// so server/breakpoints.test.cjs checks that every width they use is on this ladder.

// The smallest width, in px, of each step of the ladder.
export const BREAKPOINT = {
  // a very small phone
  tiny: 375,
  // a compact phone
  compact: 577,
  // a tablet
  tablet: 768,
  // a computer; narrower screens stack columns and rows one under another
  desktop: 992,
  // the page gets wider side margins
  wide: 1200,
  large: 1280,
  xlarge: 1400
} as const;

export type Device = 'desktop' | 'tablet' | 'phone';

export const deviceForWidth = (width: number): Device =>
  width >= BREAKPOINT.desktop ? 'desktop' : width >= BREAKPOINT.tablet ? 'tablet' : 'phone';

// A spacer has a height for a small computer (992–1199) too, so its steps are one more than the devices.
export type SpacerScreen = Device | 'laptop';
export const spacerScreenForWidth = (width: number): SpacerScreen =>
  width >= BREAKPOINT.desktop && width < BREAKPOINT.wide ? 'laptop' : deviceForWidth(width);

// The widths the editor shows the page at: the first width of each step of conceptcom.ru (its style sheet changes at
// 374/375, 576/577, 767/768, 991/992, 1200 and 1400). Only the widths are taken from the site.
export const EDITOR_SCREENS = [
  { width: BREAKPOINT.tiny, hint: 'Телефон · 375–576 px' },
  { width: BREAKPOINT.compact, hint: 'Телефон · 577–767 px (как 375)' },
  { width: BREAKPOINT.tablet, hint: 'Планшет · 768–991 px' },
  { width: BREAKPOINT.desktop, hint: 'Компьютер · 992–1199 px' },
  { width: BREAKPOINT.wide, hint: 'Компьютер · 1200–1399 px' },
  // 1440 and not 1400: from 1440 px the content frame is its widest, 1280 px (below it, the width less the margins)
  { width: 1440, hint: 'Компьютер · от 1400 px (в редакторе 1440)' }
] as const;

// Below this width columns and rows of the page stand one under another.
export const isStacked = (width: number) => width < BREAKPOINT.desktop;

// The widest the page content gets.
export const CONTENT_MAX_WIDTH = 1280;
