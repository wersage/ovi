import type { Block } from './content';
export const isInlineElement = (type: string) =>
  type === 'text-block' || type === 'image-block' || type === 'note-card' || type === 'bullet-list';
export const isContainer = (type: string) => type === 'container';
// Empty block (container): its children are stacked or placed in a row; spacers act as gaps. A block of the page may
// hold one more block (two levels at most), and that inner block holds text, spacers and the other elements.
export const CONTAINER_CHILD_TYPES = [
  'text-block',
  'note-card',
  'bullet-list',
  'link-block',
  'image-block',
  'heading-description',
  'advantages-section',
  'spacer',
  'container'
];
// An inner block holds elements but no block; the elements of a row are never parents themselves.
export const canNestIn = (parent: Block, childType: string) =>
  isContainer(parent.type)
    ? CONTAINER_CHILD_TYPES.includes(childType) && (childType !== 'container' || !parent.fields['row-parent'])
    : isInlineElement(childType) && parent.type !== 'spacer' && !parent.fields['row-parent'];
export const rowLimit = (parent: Block) => (isContainer(parent.type) ? 24 : 11);
export const GROUP_LIMIT = 6;
// In a vertical block, consecutive children that share a row-group sit side by side in one row.
export function containerEntries(blocks: Block[], parent: Block): Block[][] {
  const entries: Block[][] = [];
  for (const item of rowElements(blocks, parent)) {
    const group = item.fields['row-group'],
      last = entries[entries.length - 1];
    if (group && last && last[0].fields['row-group'] === group) last.push(item);
    else entries.push([item]);
  }
  return entries;
}
// Inside a row, consecutive members that share a row-col are stacked on top of each other as one column.
export function groupColumns(group: Block[]): Block[][] {
  const columns: Block[][] = [];
  for (const item of group) {
    const key = item.fields['row-col'],
      last = columns[columns.length - 1];
    if (key && last && last[0].fields['row-col'] === key) last.push(item);
    else columns.push([item]);
  }
  return columns;
}
export const containerDirection = (block: Block) =>
  block.fields['container-direction'] === 'row' ? 'row' : 'vertical';
export const rowChildren = (blocks: Block[], id: string) =>
  blocks.filter(block => block.fields['row-parent'] === id);
export const rowRoots = (blocks: Block[]) =>
  blocks.filter(block => !blocks.some(parent => parent.id === block.fields['row-parent']));
export function rowElements(blocks: Block[], parent: Block): Block[] {
  return [...(isInlineElement(parent.type) ? [parent] : []), ...rowChildren(blocks, parent.id)].sort(
    (a, b) =>
      Number(a.id === parent.id ? a.fields['row-main-order'] || 0 : a.fields['row-order'] || 0) -
      Number(b.id === parent.id ? b.fields['row-main-order'] || 0 : b.fields['row-order'] || 0)
  );
}
export function insertIntoRow(
  blocks: Block[],
  child: Block,
  parentId: string,
  beforeId: string | null
): Block[] {
  const parent = blocks.find(block => block.id === parentId);
  if (
    !parent ||
    !canNestIn(parent, child.type) ||
    blocks.length >= 300 ||
    rowChildren(blocks, parentId).length >= rowLimit(parent)
  )
    return blocks;
  const items = rowElements(blocks, parent),
    at = beforeId ? items.findIndex(item => item.id === beforeId) : -1;
  items.splice(at < 0 ? items.length : at, 0, {
    ...child,
    fields: { ...child.fields, 'row-parent': parentId }
  });
  const positions = new Map(items.map((item, index) => [item.id, index]));
  return [...blocks, items.find(item => item.id === child.id)!].map(block =>
    positions.has(block.id)
      ? {
          ...block,
          fields: {
            ...block.fields,
            [block.id === parentId ? 'row-main-order' : 'row-order']: String(positions.get(block.id)),
            ...(isInlineElement(parent.type) && block.id === parentId && !rowChildren(blocks, parentId).length
              ? { 'element-positions': '' }
              : {})
          }
        }
      : block
  );
}
// The block and everything inside it, also inside an inner block.
export function rowTreeIds(blocks: Block[], id: string) {
  const ids = new Set([id]);
  const walk = (parentId: string) => {
    for (const child of rowChildren(blocks, parentId))
      if (!ids.has(child.id)) {
        ids.add(child.id);
        walk(child.id);
      }
  };
  walk(id);
  return ids;
}
export function removeRowElement(blocks: Block[], id: string): Block[] {
  const block = blocks.find(block => block.id === id);
  if (!block) return blocks;
  if (block.fields['row-parent'] || isContainer(block.type)) {
    const gone = rowTreeIds(blocks, id);
    return blocks.filter(item => !gone.has(item.id));
  }
  const items = rowElements(blocks, block).filter(item => item.id !== id),
    promoted = items[0];
  if (!promoted) return blocks.filter(item => item.id !== id);
  const next = blocks
    .filter(item => item.id !== id)
    .map(item => {
      if (item.id === promoted.id) {
        const fields: Record<string, string> = {
          ...item.fields,
          'row-main-order': item.fields['row-order'] || '0',
          'row-gap': block.fields['row-gap'] || '24'
        };
        delete fields['row-parent'];
        delete fields['row-order'];
        return { ...item, fields };
      }
      return item.fields['row-parent'] === id
        ? { ...item, fields: { ...item.fields, 'row-parent': promoted.id } }
        : item;
    });
  const at = next.findIndex(item => item.id === promoted.id);
  next.splice(
    Math.min(
      blocks.findIndex(item => item.id === id),
      next.length - 1
    ),
    0,
    next.splice(at, 1)[0]
  );
  return next;
}
export function moveRowItem(blocks: Block[], id: string, delta: number): Block[] {
  const item = blocks.find(block => block.id === id),
    parent = blocks.find(block => block.id === (item?.fields['row-parent'] || id));
  if (!parent) return blocks;
  const items = rowElements(blocks, parent),
    from = items.findIndex(block => block.id === id),
    to = from + delta;
  if (from < 0 || to < 0 || to >= items.length) return blocks;
  items.splice(to, 0, items.splice(from, 1)[0]);
  const positions = new Map(items.map((item, index) => [item.id, index]));
  return blocks.map(block =>
    positions.has(block.id)
      ? {
          ...block,
          fields: {
            ...block.fields,
            [block.id === parent.id ? 'row-main-order' : 'row-order']: String(positions.get(block.id))
          }
        }
      : block
  );
}
// A copy of an element of a block (with everything inside it), placed right after it in the same block.
export function duplicateRowItem(blocks: Block[], id: string, newId: () => string): Block[] {
  const item = blocks.find(block => block.id === id),
    parent = blocks.find(block => block.id === (item?.fields['row-parent'] || id));
  if (!item || !parent || rowChildren(blocks, parent.id).length >= rowLimit(parent)) return blocks;
  let copies: Block[];
  if (item.fields['row-parent']) copies = cloneRow(blocks, id, newId);
  else {
    // The element the block itself is made of: its copy becomes an element inside the block.
    const { 'row-main-order': _order, 'row-gap': _gap, ...fields } = item.fields;
    copies = [{ ...item, id: newId(), fields: { ...fields, 'row-parent': id } }];
  }
  const group = item.fields['row-group'];
  if (group && rowChildren(blocks, parent.id).filter(block => block.fields['row-group'] === group).length >= GROUP_LIMIT) {
    const { 'row-group': _group, 'row-col': _col, ...fields } = copies[0].fields;
    copies[0] = { ...copies[0], fields };
  }
  const tree = rowTreeIds(blocks, id),
    last = blocks.reduce((at, block, index) => (tree.has(block.id) ? index : at), 0),
    next = [...blocks];
  next.splice(last + 1, 0, ...copies);
  const positions = new Map(rowElements(next, parent).map((block, index) => [block.id, index]));
  return next.map(block =>
    positions.has(block.id)
      ? {
          ...block,
          fields: { ...block.fields, [block.id === parent.id ? 'row-main-order' : 'row-order']: String(positions.get(block.id)) }
        }
      : block
  );
}
export function reorderRowRoots(blocks: Block[], from: number, to: number): Block[] {
  const roots = rowRoots(blocks);
  if (from < 0 || to < 0 || from >= roots.length || to >= roots.length) return blocks;
  roots.splice(to, 0, roots.splice(from, 1)[0]);
  let index = 0;
  const ids = new Set(roots.map(block => block.id));
  return blocks.map(block => (ids.has(block.id) ? roots[index++] : block));
}
export function cloneRow(blocks: Block[], id: string, newId: () => string): Block[] {
  const ids = rowTreeIds(blocks, id),
    map = new Map([...ids].map(key => [key, newId()]));
  return blocks
    .filter(block => ids.has(block.id))
    .sort((a, b) => (a.id === id ? -1 : b.id === id ? 1 : 0))
    .map(block => ({
      ...block,
      id: map.get(block.id)!,
      fields: {
        ...block.fields,
        ...(map.has(block.fields['row-parent']) ? { 'row-parent': map.get(block.fields['row-parent'])! } : {})
      }
    }));
}
