import { BREAKPOINT, isStacked } from '../breakpoints';

// A position is saved for one screen size. These rules keep an old one from breaking the page on a screen
// where the layout is different now.

// Components whose columns stand one under another below the desktop width (see breakpoints.css).
const STACKING_COMPONENTS =
  'heading-description, project-brief, text-image-section, results-section, advantages-section, project-lead, edge-visual, project-structure-showcase';

// Below the desktop width the elements of such a component fill the column, so a shift and a width saved for
// the columns are not used for them (a height still is). The heading and the description of "Заголовок и
// описание" always stand on the columns of the page, on any screen, so a position saved for them is not used.
export function positionIgnored(width: number, element: Element, key = ''): boolean {
  if ((key === 'title' || key === 'description') && element.closest('heading-description')) return true;
  // the heading of the cover is as wide as the columns of the page give it
  if (key === 'title' && element.closest('hero-banner')) return true;
  // "Цель и задача" and "Результат" stand on the columns of the page too
  if (element.closest('project-brief, results-section, advantages-section')) return true;
  return isStacked(width) && !!element.closest(STACKING_COMPONENTS);
}

// Below the desktop width the elements of a row stand one under another, so a shift sideways has no meaning. On a
// tablet and phone (below 992) the content starts at the first column of the grid, and a shift saved for the
// second column of a 1440 page would push it off that column. Their width and height still apply.
export function offsetIgnored(width: number, element: Element): boolean {
  return width < BREAKPOINT.desktop && !!element.closest('.inline-row, .inline-row-group');
}

// The shift (x) that keeps a box inside the page: `rect` is the box as it is drawn with the shift x already
// applied. When the box is wider than the page its left edge wins.
export function shiftIntoPage(
  x: number,
  rect: { left: number; right: number },
  page: { left: number; right: number }
): number {
  const left = rect.left - x,
    right = rect.right - x;
  return Math.round(Math.max(Math.min(x, page.right - right), page.left - left));
}
