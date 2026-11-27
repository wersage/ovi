import { DividerAxis } from '../internal-dividers';

// Changing a column gap also changes the widths of its neighbouring columns.
// Express its origin as base + slope * size so its final edge can hit a guide.
export function dividerGridAnchor(element: HTMLElement | undefined | null, axis: DividerAxis) {
  if (!element) return { origin: 0, slope: 0 };
  const bounds = element.getBoundingClientRect(),
    view = element.ownerDocument.defaultView;
  const position =
    axis === 'vertical' ? bounds.left + (view?.scrollX || 0) : bounds.top + (view?.scrollY || 0);
  let slope = 0;
  if (axis === 'vertical') {
    const parent = element.parentElement;
    if (parent?.classList.contains('feature__copy'))
      slope = parent.closest('text-image-section,heading-description') ? -5 / 9 : -6 / 11;
    else if (
      parent?.classList.contains('text-image__row') ||
      parent?.classList.contains('structure-showcase__notes') ||
      parent?.classList.contains('lead--horizontal') ||
      parent?.classList.contains('edge-content--horizontal')
    )
      slope = -0.5;
    else if (parent?.classList.contains('brief')) slope = -519 / 930;
    else if (parent?.classList.contains('results')) slope = -470 / 880;
    // The first resize replaces the brief/results default tracks with flexible
    // tracks. Use their final layout origin, including before a custom size exists.
    if (parent && (parent.classList.contains('brief') || parent.classList.contains('results'))) {
      const frame = parent.getBoundingClientRect();
      return { origin: frame.left + (view?.scrollX || 0) - frame.width * slope, slope };
    }
  }
  return { origin: position - bounds.width * slope, slope };
}
