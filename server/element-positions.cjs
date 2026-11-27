function validElementPositions(value) {
  if (value === '') return true;
  let positions;
  try {
    positions = JSON.parse(value);
  } catch {
    return false;
  }
  const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
  if (!record(positions)) return false;
  for (const [device, entries] of Object.entries(positions)) {
    if (
      !['desktop', 'laptop', 'tablet', 'phone'].includes(device) ||
      !record(entries) ||
      Object.keys(entries).length > 120
    )
      return false;
    for (const [key, position] of Object.entries(entries)) {
      if (
        key.length > 80 ||
        !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key) ||
        !record(position) ||
        Object.keys(position).some(key => !['x', 'y', 'width', 'height', 'referenceWidth'].includes(key))
      )
        return false;
      if (
        !Number.isInteger(position.x) ||
        !Number.isInteger(position.y) ||
        Math.abs(position.x) > 4096 ||
        Math.abs(position.y) > 4096
      )
        return false;
      if (
        position.width !== undefined &&
        (!Number.isInteger(position.width) || position.width < 48 || position.width > 4096)
      )
        return false;
      if (
        position.height !== undefined &&
        (!Number.isInteger(position.height) || position.height < 48 || position.height > 4096)
      )
        return false;
      if (
        position.referenceWidth !== undefined &&
        (typeof position.referenceWidth !== 'number' ||
          !Number.isFinite(position.referenceWidth) ||
          position.referenceWidth <= 0 ||
          position.referenceWidth > 4096)
      )
        return false;
    }
  }
  return true;
}
module.exports = { validElementPositions };
