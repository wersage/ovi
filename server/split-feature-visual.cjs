const parse = value => {
  try {
    return JSON.parse(value || '{}');
  } catch {
    return {};
  }
};
function positions(value, mapping) {
  const result = {};
  for (const [device, entries] of Object.entries(parse(value))) {
    const next = {};
    for (const [from, to] of Object.entries(mapping)) if (entries?.[from]) next[to] = entries[from];
    if (Object.keys(next).length) result[device] = next;
  }
  return Object.keys(result).length ? JSON.stringify(result) : undefined;
}
function columns(value, slot) {
  const result = {};
  for (const [device, entries] of Object.entries(parse(value)))
    if (entries?.[slot]) result[device] = { [slot]: entries[slot] };
  return Object.keys(result).length ? JSON.stringify(result) : undefined;
}
const clean = fields => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
function splitFeatureVisual(project) {
  if (!project?.blocks?.some(block => block.type === 'feature-visual')) return project;
  const used = new Set(project.blocks.map(block => block.id)),
    children = new Set(),
    output = [];
  const id = base => {
    let key = base,
      index = 1;
    while (used.has(key)) key = base + '-' + index++;
    used.add(key);
    return key;
  };
  for (const block of project.blocks) {
    if (block.type !== 'feature-visual') {
      output.push(block);
      continue;
    }
    const f = block.fields,
      keys = Object.keys(f)
        .filter(key => /^image(?:-[1-9]\d*)?-src$/.test(key) && f[key]?.trim())
        .sort(
          (a, b) =>
            (a === 'image-src' ? 0 : Number(a.split('-')[1])) -
            (b === 'image-src' ? 0 : Number(b.split('-')[1]))
        );
    const background = f['background-color'] || (f.white === 'true' ? '#ffffff' : undefined),
      gap = key => f['divider-' + key];
    const header = {};
    for (const key of [
      'title',
      'title-rich',
      'title-second-line',
      'title-second-line-rich',
      'description',
      'description-rich',
      'heading-style',
      'white',
      'heading-id'
    ])
      if (f[key] !== undefined) header[key] = f[key];
    Object.assign(
      header,
      clean({
        'background-color': background,
        'divider-before': gap('before') ?? (f['padding-top'] || '96'),
        'divider-after': keys.length ? (gap('content') ?? '48') : '0',
        'divider-copy-columns': gap('copy-columns'),
        'divider-before-white': f['divider-before-white'],
        'divider-after-white': f['divider-content-white'],
        'divider-copy-columns-white': f['divider-copy-columns-white'],
        'legacy-copy-gap': 'true',
        'element-positions': positions(f['element-positions'], {
          title: 'title',
          description: 'description'
        }),
        'column-layouts': columns(f['column-layouts'], 'copy-columns')
      })
    );
    output.push({ id: block.id, type: 'heading-description', fields: header });
    const images = keys.map((key, index) => {
      const prefix = key.replace(/-src$/, ''),
        fields = clean({
          'image-src': f[key],
          'image-alt': f[prefix + '-alt'] || '',
          note: f[prefix + '-note'] || '',
          'note-rich': f[prefix + '-note-rich'] || '',
          'note-style': f[prefix + '-note-style'] || '',
          'image-fit': 'contain',
          'full-width': 'true',
          'note-inset': keys.length === 1 || f['image-layout'] !== 'horizontal' ? 'true' : undefined,
          white: f.white,
          'background-color': background,
          'divider-image-note': gap('image-note') ?? '24',
          'divider-image-note-white': f['divider-image-note-white'],
          'divider-after':
            f['image-layout'] !== 'horizontal' && index < keys.length - 1 ? (gap('images') ?? '48') : '0',
          'divider-after-white': f['divider-images-white'],
          'element-positions': positions(f['element-positions'], {
            [key]: 'image-src',
            [prefix + '-note']: 'note'
          }),
          'image-radius': f[prefix + '-radius'],
          'image-border-width': f[prefix + '-border-width'],
          'image-border-color': f[prefix + '-border-color']
        });
      return { id: id(block.id + '-image-' + (index + 1)), type: 'image-block', fields };
    });
    if (f['image-layout'] === 'horizontal' && images.length > 1) {
      images[0].fields['row-gap'] = gap('images') ?? '24';
      images[0].fields['row-main-order'] = '0';
      for (let index = 1; index < images.length; index++)
        Object.assign(images[index].fields, { 'row-parent': images[0].id, 'row-order': String(index) });
    }
    output.push(...images);
    const after = gap('after') ?? (f['padding-bottom'] || '0');
    if (f.note?.trim())
      output.push({
        id: id(block.id + '-note'),
        type: 'text-block',
        fields: clean({
          body: f.note,
          'body-rich': f['note-rich'] || '',
          'body-style': f['note-style'] || '',
          'note-card': 'true',
          'background-color': background,
          'padding-top': gap('gallery-note') ?? '24',
          'padding-bottom': after,
          'element-positions': positions(f['element-positions'], { note: 'body' })
        })
      });
    else if (Number(after) > 0)
      output.push({
        id: id(block.id + '-after'),
        type: 'spacer',
        fields: clean({ height: after, white: f.white, 'background-color': background })
      });
    const attached = project.blocks
      .filter(item => item.fields['row-parent'] === block.id)
      .sort((a, b) => Number(a.fields['row-order'] || 0) - Number(b.fields['row-order'] || 0));
    for (const [index, item] of attached.entries()) {
      children.add(item);
      const fields = { ...item.fields };
      delete fields['row-parent'];
      delete fields['row-order'];
      if (index === 0) Object.assign(fields, { 'row-main-order': '0', 'row-gap': f['row-gap'] || '24' });
      else Object.assign(fields, { 'row-parent': attached[0].id, 'row-order': String(index) });
      output.push({ ...item, fields });
    }
  }
  return { ...project, blocks: output.filter(block => !children.has(block)) };
}
module.exports = { splitFeatureVisual };
