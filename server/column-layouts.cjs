function validColumnLayouts(value) {
  if (value === '') return true;
  let raw;
  try {
    raw = JSON.parse(value);
  } catch {
    return false;
  }
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!record(raw)) return false;
  for (const [device, slots] of Object.entries(raw)) {
    if (!['desktop', 'tablet'].includes(device) || !record(slots)) return false;
    for (const [slot, layout] of Object.entries(slots)) {
      if (
        !['columns', 'copy-columns', 'images', 'notes', 'paragraphs', 'image-note'].includes(slot) ||
        !record(layout) ||
        Object.keys(layout).some(key => !['frameWidth', 'edges'].includes(key))
      )
        return false;
      const { frameWidth, edges } = layout;
      if (
        typeof frameWidth !== 'number' ||
        !Number.isFinite(frameWidth) ||
        frameWidth < 1 ||
        frameWidth > 8192 ||
        !Array.isArray(edges) ||
        edges.length < 2 ||
        edges.length > 46 ||
        edges.length % 2 ||
        edges.some(
          (edge, index) =>
            typeof edge !== 'number' ||
            !Number.isFinite(edge) ||
            Math.abs(edge) > 8192 ||
            (index > 0 && edge < edges[index - 1])
        )
      )
        return false;
    }
  }
  return true;
}
module.exports = { validColumnLayouts };
