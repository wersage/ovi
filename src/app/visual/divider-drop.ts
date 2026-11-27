interface DividerBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

// Keep a small drop target even when adjacent elements have no gap yet.
export function dividerDropBounds(
  previous: DividerBounds,
  next: DividerBounds,
  axis: 'horizontal' | 'vertical'
) {
  if (axis === 'vertical') {
    const gap = next.left - previous.right;
    if (gap < -1) return null;
    const middle = (previous.right + next.left) / 2;
    const left = gap < 24 ? middle - 12 : previous.right,
      right = gap < 24 ? middle + 12 : next.left;
    const top = Math.min(previous.top, next.top),
      bottom = Math.max(previous.bottom, next.bottom);
    return { left, top, width: right - left, height: bottom - top };
  }
  const gap = next.top - previous.bottom;
  if (gap < -1) return null;
  const middle = (previous.bottom + next.top) / 2;
  const top = gap < 24 ? middle - 12 : previous.bottom,
    bottom = gap < 24 ? middle + 12 : next.top;
  const left = Math.min(previous.left, next.left),
    right = Math.max(previous.right, next.right);
  return { left, top, width: right - left, height: bottom - top };
}
