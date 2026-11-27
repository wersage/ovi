import type { Block } from './content';
import { canNestIn, isContainer, rowChildren, rowElements, rowLimit, rowRoots, rowTreeIds } from './inline-elements';

export interface LayerRow {
  block: Block;
  depth: number;
  children: number;
  expanded: boolean;
  parent: string | null;
}
export interface LayerNode {
  root: Block;
  rows: LayerRow[];
}

// The page as a tree like a layers list: top-level blocks in page order, each followed by the elements inside it.
// A collapsed block hides its descendants.
export function layerTree(blocks: Block[], collapsed: ReadonlySet<string>): LayerNode[] {
  const order = (block: Block) => Number(block.fields['row-order'] || 0);
  const children = (parent: Block) => rowChildren(blocks, parent.id).sort((a, b) => order(a) - order(b));
  return rowRoots(blocks).map(root => {
    const rows: LayerRow[] = [];
    const walk = (block: Block, depth: number, parent: string | null) => {
      const kids = children(block),
        expanded = !collapsed.has(block.id);
      rows.push({ block, depth, children: kids.length, expanded, parent });
      if (expanded) for (const kid of kids) walk(kid, depth + 1, block.id);
    };
    walk(root, 0, null);
    return { root, rows };
  });
}

// What a layer is called: the name given in the Structure panel, else its own text, else the kind of block.
export function layerName(block: Block, fallback: string): string {
  const f = block.fields;
  const names = [
    f['layer-name'],
    f['title'],
    f['body'],
    f['image-alt'],
    f['first'],
    f['goal-title'],
    f['note']
  ];
  const clean = (value: string | undefined) => (value || '').replace(/\s+/g, ' ').trim();
  return names.map(clean).find(Boolean) || fallback;
}

// Where a layer is put: inside parentId (null = at the top level), in front of the sibling beforeId (null = last).
export interface LayerDrop {
  parentId: string | null;
  beforeId: string | null;
}
export type LayerZone = 'before' | 'after' | 'inside';

const orderOf = (block: Block) => Number(block.fields['row-order'] || 0);
const parentOf = (blocks: Block[], block: Block) =>
  blocks.find(item => item.id === block.fields['row-parent'])?.id ?? null;
const siblingsOf = (blocks: Block[], parentId: string | null) =>
  parentId ? rowChildren(blocks, parentId).sort((a, b) => orderOf(a) - orderOf(b)) : rowRoots(blocks);

// Turns "dropped on this row, in this part of it" into a place in the tree.
export function resolveLayerDrop(blocks: Block[], rowId: string, zone: LayerZone): LayerDrop | null {
  const row = blocks.find(block => block.id === rowId);
  if (!row) return null;
  if (zone === 'inside') return { parentId: row.id, beforeId: null };
  const parentId = parentOf(blocks, row),
    siblings = siblingsOf(blocks, parentId);
  const next = siblings[siblings.findIndex(item => item.id === rowId) + 1];
  return { parentId, beforeId: zone === 'before' ? row.id : (next?.id ?? null) };
}

// Fields that tie a block to the row of an empty block it sits in.
const LAYOUT_FIELDS = ['row-parent', 'row-order', 'row-group', 'row-col'];

// Moves a block (with what is inside it) to a new place. Returns the same array when the move is not allowed:
// into itself, into something that cannot hold it, a block that holds elements into another block, to a place
// that does not exist, or to the place it already has.
export function moveLayer(blocks: Block[], id: string, drop: LayerDrop): Block[] {
  const block = blocks.find(item => item.id === id);
  if (!block) return blocks;
  if (drop.parentId) {
    const parent = blocks.find(item => item.id === drop.parentId);
    if (!parent || rowTreeIds(blocks, id).has(parent.id)) return blocks;
    // a block that holds elements goes into another block only as a whole inner block
    if (!canNestIn(parent, block.type) || (rowChildren(blocks, id).length && !isContainer(block.type)))
      return blocks;
    if (isContainer(block.type) && rowChildren(blocks, id).some(item => isContainer(item.type))) return blocks;
    if (rowChildren(blocks, parent.id).filter(item => item.id !== id).length >= rowLimit(parent))
      return blocks;
  }
  const siblings = siblingsOf(blocks, drop.parentId).filter(item => item.id !== id);
  if (drop.beforeId && !siblings.some(item => item.id === drop.beforeId)) return blocks;
  const target = drop.beforeId ? siblings.findIndex(item => item.id === drop.beforeId) : siblings.length;
  const current = siblingsOf(blocks, drop.parentId).findIndex(item => item.id === id);
  if (parentOf(blocks, block) === drop.parentId && current === target) return blocks;

  const moved: Block = { ...block, fields: { ...block.fields } };
  for (const key of LAYOUT_FIELDS) delete moved.fields[key];
  if (!drop.parentId) {
    // top-level order is the order in the list
    if (parentOf(blocks, block)) delete moved.fields['element-positions'];
    const rest = blocks.filter(item => item.id !== id);
    rest.splice(drop.beforeId ? rest.findIndex(item => item.id === drop.beforeId) : rest.length, 0, moved);
    return rest;
  }
  delete moved.fields['row-main-order'];
  moved.fields['row-parent'] = drop.parentId;
  const next = blocks.map(item => (item.id === id ? moved : item));
  // number the elements of the row again; an element that is itself the first cell keeps row-main-order
  const items = rowElements(next, next.find(item => item.id === drop.parentId)!).filter(
    item => item.id !== id
  );
  items.splice(drop.beforeId ? items.findIndex(item => item.id === drop.beforeId) : items.length, 0, moved);
  const position = new Map(items.map((item, index) => [item.id, String(index)]));
  return next.map(item =>
    position.has(item.id)
      ? {
          ...item,
          fields: {
            ...item.fields,
            [item.id === drop.parentId ? 'row-main-order' : 'row-order']: position.get(item.id)!
          }
        }
      : item
  );
}

export const canMoveLayer = (blocks: Block[], id: string, drop: LayerDrop) =>
  moveLayer(blocks, id, drop) !== blocks;
