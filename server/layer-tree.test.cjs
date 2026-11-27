const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const compile = (file, require = () => ({})) => {
  const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/app', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const loaded = { exports: {} };
  new Function('module', 'exports', 'require', source)(loaded, loaded.exports, require);
  return loaded.exports;
};
const inline = compile('inline-elements.ts');
const { layerTree, layerName, moveLayer, resolveLayerDrop, canMoveLayer } = compile(
  'layer-tree.ts',
  () => inline
);

const block = (id, type, fields = {}) => ({ id, type, fields });
const ids = rows => rows.map(row => row.block.id + '@' + row.depth);

test('the page is a tree: each top-level block is followed by the elements inside it, in their order', () => {
  const blocks = [
    block('hero', 'hero-banner'),
    block('box', 'container'),
    block('after', 'heading'),
    block('b', 'image-block', { 'row-parent': 'box', 'row-order': '1' }),
    block('a', 'heading-description', { 'row-parent': 'box', 'row-order': '0' }),
    block('c', 'spacer', { 'row-parent': 'box', 'row-order': '2' })
  ];
  const tree = layerTree(blocks, new Set());
  assert.deepEqual(
    tree.map(node => node.root.id),
    ['hero', 'box', 'after']
  );
  assert.deepEqual(
    ids(tree[1].rows),
    ['box@0', 'a@1', 'b@1', 'c@1'],
    'elements follow their block, not the end of the list'
  );
  assert.deepEqual(
    tree[1].rows.map(row => row.children),
    [3, 0, 0, 0]
  );
  assert.deepEqual(ids(tree[0].rows), ['hero@0']);
});

test('collapsing a block hides what is inside it and nothing else', () => {
  const blocks = [
    block('box', 'container'),
    block('a', 'image-block', { 'row-parent': 'box', 'row-order': '0' }),
    block('other', 'container'),
    block('x', 'image-block', { 'row-parent': 'other', 'row-order': '0' })
  ];
  const tree = layerTree(blocks, new Set(['box']));
  assert.deepEqual(ids(tree[0].rows), ['box@0']);
  assert.equal(tree[0].rows[0].expanded, false);
  assert.equal(tree[0].rows[0].children, 1, 'the arrow still knows there is something inside');
  assert.deepEqual(ids(tree[1].rows), ['other@0', 'x@1']);
});

test('a layer is named after its own text, or after its kind of block', () => {
  assert.equal(
    layerName(block('a', 'heading', { title: '  Цель \n проекта ' }), 'Заголовок раздела'),
    'Цель проекта'
  );
  assert.equal(layerName(block('b', 'text-block', { body: 'Текст' }), 'Текст'), 'Текст');
  assert.equal(layerName(block('c', 'image-block', { 'image-alt': 'Схема' }), 'Изображение'), 'Схема');
  assert.equal(layerName(block('d', 'container'), 'Блок'), 'Блок');
  assert.equal(layerName(block('e', 'spacer', { height: '48' }), 'Разделитель'), 'Разделитель');
});

test('a name given in the panel wins over the text of the block', () => {
  const heading = name => block('a', 'heading', { title: 'Цель', 'layer-name': name });
  assert.equal(layerName(heading('Шапка раздела'), 'Заголовок'), 'Шапка раздела');
  assert.equal(layerName(heading('  '), 'Заголовок'), 'Цель', 'an empty name falls back to the text');
});

const blockIds = blocks => blocks.map(b => b.id);
const topLevel = blocks => blockIds(blocks.filter(b => !b.fields['row-parent']));
const childrenOf = (blocks, id) =>
  blocks
    .filter(b => b.fields['row-parent'] === id)
    .sort((a, b) => Number(a.fields['row-order']) - Number(b.fields['row-order']))
    .map(b => b.id);
const page = () => [
  block('hero', 'hero-banner'),
  block('box', 'container'),
  block('a', 'heading-description', { 'row-parent': 'box', 'row-order': '0' }),
  block('b', 'image-block', {
    'row-parent': 'box',
    'row-order': '1',
    'row-group': 'g1',
    'row-col': 'c1',
    'element-positions': '{}'
  }),
  block('c', 'spacer', { 'row-parent': 'box', 'row-order': '2' }),
  block('text', 'text-block'),
  block('end', 'heading')
];

test('a top-level block is moved before another one or to the end', () => {
  const blocks = page();
  assert.deepEqual(topLevel(moveLayer(blocks, 'end', { parentId: null, beforeId: 'hero' })), [
    'end',
    'hero',
    'box',
    'text'
  ]);
  const last = moveLayer(blocks, 'hero', { parentId: null, beforeId: null });
  assert.equal(last.at(-1).id, 'hero');
  assert.equal(last.length, blocks.length, 'nothing is lost or duplicated');
  assert.equal(moveLayer(blocks, 'hero', { parentId: null, beforeId: 'box' }), blocks, 'the same place');
  assert.equal(moveLayer(blocks, 'end', { parentId: null, beforeId: null }), blocks, 'already last');
});

test('an element can be taken out of a block and put at the top level', () => {
  const moved = moveLayer(page(), 'b', { parentId: null, beforeId: 'text' });
  assert.deepEqual(topLevel(moved), ['hero', 'box', 'b', 'text', 'end']);
  const item = moved.find(x => x.id === 'b');
  for (const key of ['row-parent', 'row-order', 'row-group', 'row-col', 'element-positions'])
    assert.equal(key in item.fields, false, key + ' is cleared');
  assert.deepEqual(childrenOf(moved, 'box'), ['a', 'c']);
});

test('a block can be put inside an empty block, between its elements, and elements can be reordered', () => {
  const into = moveLayer(page(), 'text', { parentId: 'box', beforeId: 'b' });
  assert.deepEqual(childrenOf(into, 'box'), ['a', 'text', 'b', 'c']);
  const numbers = childrenOf(into, 'box').map(id => into.find(x => x.id === id).fields['row-order']);
  assert.deepEqual(numbers, ['0', '1', '2', '3'], 'the row is numbered again');
  assert.equal('row-group' in into.find(x => x.id === 'text').fields, false);
  assert.deepEqual(childrenOf(moveLayer(page(), 'text', { parentId: 'box', beforeId: null }), 'box'), [
    'a',
    'b',
    'c',
    'text'
  ]);
  assert.deepEqual(childrenOf(moveLayer(page(), 'a', { parentId: 'box', beforeId: null }), 'box'), [
    'b',
    'c',
    'a'
  ]);
  assert.deepEqual(childrenOf(moveLayer(page(), 'c', { parentId: 'box', beforeId: 'a' }), 'box'), [
    'c',
    'a',
    'b'
  ]);
});

test('moves that cannot work are refused and leave the page as it is', () => {
  const blocks = page();
  const refuse = (list, id, drop, why) => assert.equal(moveLayer(list, id, drop), list, why);
  refuse(blocks, 'box', { parentId: 'box', beforeId: null }, 'into itself');
  refuse(blocks, 'hero', { parentId: 'box', beforeId: null }, 'a cover cannot sit inside an empty block');
  refuse(blocks, 'text', { parentId: 'c', beforeId: null }, 'a spacer cannot hold elements');
  refuse(blocks, 'end', { parentId: 'box', beforeId: null }, 'a heading is not an element of an empty block');
  assert.notEqual(
    moveLayer(blocks, 'text', { parentId: 'end', beforeId: null }),
    blocks,
    'text can sit under a top-level heading, as before'
  );
  refuse(blocks, 'text', { parentId: 'box', beforeId: 'missing' }, 'a place that does not exist');
  refuse(blocks, 'text', { parentId: null, beforeId: 'a' }, 'a sibling that is not at the top level');
  refuse(blocks, 'missing', { parentId: null, beforeId: null }, 'a block that does not exist');
  refuse(blocks, 'b', { parentId: 'box', beforeId: 'c' }, 'it is already in front of c');
  const nested = [...blocks, block('inner', 'container')];
  const inside = moveLayer(nested, 'inner', { parentId: 'box', beforeId: null });
  assert.notEqual(inside, nested, 'a block can be put inside another');
  assert.equal(inside.find(item => item.id === 'inner').fields['row-parent'], 'box');
  refuse(inside, 'box', { parentId: 'inner', beforeId: null }, 'a block cannot go into its own inner block');
  const holder = [
    block('t', 'text-block'),
    block('kid', 'image-block', { 'row-parent': 't', 'row-order': '0' }),
    block('box', 'container')
  ];
  refuse(
    holder,
    't',
    { parentId: 'box', beforeId: null },
    'a block that holds elements cannot become an element'
  );
  assert.deepEqual(topLevel(moveLayer(holder, 't', { parentId: null, beforeId: null })), ['box', 't']);
  assert.equal(canMoveLayer(blocks, 'text', { parentId: 'box', beforeId: null }), true);
  assert.equal(canMoveLayer(blocks, 'hero', { parentId: 'box', beforeId: null }), false);
});

test('a row of an empty block holds at most 24 elements', () => {
  const full = [block('box', 'container'), block('extra', 'text-block')];
  for (let i = 0; i < 24; i++)
    full.push(block('e' + i, 'spacer', { 'row-parent': 'box', 'row-order': String(i) }));
  assert.equal(moveLayer(full, 'extra', { parentId: 'box', beforeId: null }), full);
  assert.notEqual(
    moveLayer(full, 'e0', { parentId: 'box', beforeId: null }),
    full,
    'its own elements can be reordered'
  );
});

test('dropping on a row means before it, after it, or inside it', () => {
  const blocks = page();
  assert.deepEqual(resolveLayerDrop(blocks, 'box', 'before'), { parentId: null, beforeId: 'box' });
  assert.deepEqual(resolveLayerDrop(blocks, 'box', 'after'), { parentId: null, beforeId: 'text' });
  assert.deepEqual(resolveLayerDrop(blocks, 'end', 'after'), { parentId: null, beforeId: null });
  assert.deepEqual(resolveLayerDrop(blocks, 'box', 'inside'), { parentId: 'box', beforeId: null });
  assert.deepEqual(resolveLayerDrop(blocks, 'b', 'before'), { parentId: 'box', beforeId: 'b' });
  assert.deepEqual(resolveLayerDrop(blocks, 'b', 'after'), { parentId: 'box', beforeId: 'c' });
  assert.deepEqual(resolveLayerDrop(blocks, 'c', 'after'), { parentId: 'box', beforeId: null });
  assert.equal(resolveLayerDrop(blocks, 'missing', 'before'), null);
});
