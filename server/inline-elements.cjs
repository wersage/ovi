function validInlineElements(blocks) {
  const byId = new Map(blocks.map(block => [block.id, block]));
  for (const block of blocks) {
    const f = block.fields;
    for (const key of ['row-order', 'row-main-order', 'row-gap'])
      if (f[key] !== undefined && (!/^\d+$/.test(f[key]) || Number(f[key]) > (key === 'row-gap' ? 240 : 100)))
        return false;
    if (
      f['container-equal-heights'] !== undefined &&
      (block.type !== 'container' || !['true', 'false'].includes(f['container-equal-heights']))
    )
      return false;
    if (
      f['container-per-row'] !== undefined &&
      (block.type !== 'container' || !['', '2', '3', '4', '5', '6'].includes(f['container-per-row']))
    )
      return false;
    if (
      f['container-direction'] !== undefined &&
      (block.type !== 'container' || !['vertical', 'row'].includes(f['container-direction']))
    )
      return false;
    if (
      f['row-group'] !== undefined &&
      (!/^[a-z0-9-]{1,40}$/.test(f['row-group']) || byId.get(f['row-parent'])?.type !== 'container')
    )
      return false;
    if (
      f['row-col'] !== undefined &&
      (!/^[a-z0-9-]{1,40}$/.test(f['row-col']) || f['row-group'] === undefined)
    )
      return false;
    if (f['row-parent']) {
      const parent = byId.get(f['row-parent']),
        container = parent?.type === 'container';
      const allowed = container
        ? ['text-block', 'note-card', 'bullet-list', 'link-block', 'image-block', 'heading-description', 'advantages-section', 'spacer', 'container']
        : ['image-block', 'text-block', 'note-card', 'bullet-list'];
      if (
        !allowed.includes(block.type) ||
        !parent ||
        parent.id === block.id ||
        parent.type === 'spacer' ||
        !validDepth(byId, parent, block) ||
        blocks.filter(b => b.fields['row-parent'] === parent.id).length > (container ? 24 : 11)
      )
        return false;
    }
  }
  return true;
}
// A block of the page holds elements and one more level of blocks: an inner block (a container inside a container)
// holds elements, but no block.
function validDepth(byId, parent, block) {
  const grand = byId.get(parent.fields['row-parent']);
  if (!parent.fields['row-parent']) return true;
  return parent.type === 'container' && block.type !== 'container' && !!grand && !grand.fields['row-parent'];
}
const removeRow = (blocks, id) => {
  const gone = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const block of blocks)
      if (!gone.has(block.id) && gone.has(block.fields['row-parent'])) gone.add(block.id), (grew = true);
  }
  return blocks.filter(block => !gone.has(block.id));
};
module.exports = { validInlineElements, removeRow };
