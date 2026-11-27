const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
const source = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, '../src/app/inline-elements.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
  ).outputText,
  loaded = { exports: {} };
new Function('module', 'exports', source)(loaded, loaded.exports);
const model = loaded.exports,
  { validInlineElements, removeRow } = require('./inline-elements.cjs');
const block = (id, type, fields = {}) => ({ id, type, fields });
test('palette elements can be inserted on either side in a single existing block', () => {
  let blocks = [
    block('main', 'text-block', { body: 'Главный текст' }),
    block('next', 'heading', { title: 'Следующий блок' })
  ];
  blocks = model.insertIntoRow(blocks, block('image', 'image-block'), 'main', null);
  blocks = model.insertIntoRow(blocks, block('left', 'text-block', { body: 'Слева' }), 'main', 'main');
  assert.deepEqual(
    model.rowRoots(blocks).map(b => b.id),
    ['main', 'next']
  );
  assert.deepEqual(
    model.rowElements(blocks, blocks[0]).map(b => b.id),
    ['left', 'main', 'image']
  );
  assert.equal(validInlineElements(blocks), true);
  assert.equal(blocks.find(b => b.id === 'left').fields['row-parent'], 'main');
  const moved = model.moveRowItem(blocks, 'image', -1);
  assert.deepEqual(
    model.rowElements(moved, moved[0]).map(b => b.id),
    ['left', 'image', 'main']
  );
  assert.deepEqual(
    model.rowRoots(model.reorderRowRoots(blocks, 0, 1)).map(b => b.id),
    ['next', 'main']
  );
});
test('duplicating and deleting a whole block preserves or removes its attached elements', () => {
  const blocks = model.insertIntoRow(
    [block('main', 'heading', { title: 'Заголовок' })],
    block('image', 'image-block'),
    'main',
    null
  );
  let index = 0;
  const copies = model.cloneRow(blocks, 'main', () => `copy-${++index}`);
  assert.equal(copies.length, 2);
  assert.equal(copies[1].fields['row-parent'], copies[0].id);
  assert.equal(validInlineElements([...blocks, ...copies]), true);
  assert.deepEqual(removeRow(blocks, 'main'), []);
  assert.deepEqual(
    removeRow(blocks, 'image').map(b => b.id),
    ['main']
  );
});
test('a gallery copy retains images, rich notes, dividers and attached elements independently', () => {
  const fields = {
    title: 'Галерея',
    'title-rich': 'Документ заголовка',
    'image-src': 'assets/first.png',
    'image-2-src': 'assets/second.png',
    'image-layout': 'horizontal',
    'image-2-note-rich': 'Документ заметки',
    'divider-before': '48',
    'divider-images': '24',
    'column-layouts': '{"desktop":{"images":{"frameWidth":1280,"edges":[600,624]}}}',
    'element-positions': '{"desktop":{"title":{"x":40,"y":0}}}'
  };
  const blocks = model.insertIntoRow(
    [block('before', 'heading'), block('gallery', 'feature-visual', fields), block('after', 'heading')],
    block('caption', 'text-block', { body: 'Подпись' }),
    'gallery',
    null
  );
  let index = 0;
  const copies = model.cloneRow(blocks, 'gallery', () => `copy-${++index}`),
    next = [...blocks];
  next.splice(next.findIndex(b => b.id === 'gallery') + 1, 0, ...copies);
  assert.deepEqual(
    model.rowRoots(next).map(b => b.id),
    ['before', 'gallery', copies[0].id, 'after']
  );
  assert.deepEqual(copies[0].fields, fields);
  assert.equal(copies[1].fields['row-parent'], copies[0].id);
  copies[0].fields.title = 'Изменённая копия';
  copies[1].fields.body = 'Другая подпись';
  assert.equal(blocks.find(b => b.id === 'gallery').fields.title, 'Галерея');
  assert.equal(blocks.find(b => b.id === 'caption').fields.body, 'Подпись');
  assert.equal(validInlineElements(next), true);
});
test('deleting the original element preserves the row and promotes another element in the same page position', () => {
  let blocks = [
    block('main', 'text-block', { body: 'Основной' }),
    block('next', 'heading', { title: 'Дальше' })
  ];
  blocks = model.insertIntoRow(blocks, block('image', 'image-block'), 'main', null);
  blocks = model.insertIntoRow(blocks, block('caption', 'text-block', { body: 'Подпись' }), 'main', null);
  const next = model.removeRowElement(blocks, 'main');
  assert.deepEqual(
    model.rowRoots(next).map(b => b.id),
    ['image', 'next']
  );
  assert.equal(next.find(b => b.id === 'caption').fields['row-parent'], 'image');
  assert.equal(validInlineElements(next), true);
});
test('invalid parents, nested attachments, spacer hosts and malformed sizes are rejected', () => {
  for (const blocks of [
    [block('a', 'text-block', { 'row-parent': 'missing' })],
    [block('a', 'text-block', { 'row-parent': 'a' })],
    [block('a', 'spacer'), block('b', 'image-block', { 'row-parent': 'a' })],
    [
      block('a', 'heading'),
      block('b', 'text-block', { 'row-parent': 'a' }),
      block('c', 'image-block', { 'row-parent': 'b' })
    ],
    [block('a', 'text-block', { 'row-gap': '241' })]
  ])
    assert.equal(validInlineElements(blocks), false);
});
test('an empty block holds headings, spacers, images and text in order and is removed with its content', () => {
  let blocks = [
    block('box', 'container', { 'container-direction': 'vertical' }),
    block('after', 'heading', { title: 'После' })
  ];
  for (const [id, type] of [
    ['title', 'heading-description'],
    ['gap', 'spacer'],
    ['image', 'image-block']
  ])
    blocks = model.insertIntoRow(blocks, block(id, type), 'box', null);
  blocks = model.insertIntoRow(blocks, block('first', 'text-block'), 'box', 'title');
  assert.deepEqual(
    model.rowElements(blocks, blocks[0]).map(b => b.id),
    ['first', 'title', 'gap', 'image'],
    'the empty block itself is not an element'
  );
  assert.deepEqual(
    model.rowRoots(blocks).map(b => b.id),
    ['box', 'after']
  );
  assert.equal(validInlineElements(blocks), true);
  assert.deepEqual(
    model.removeRowElement(blocks, 'box').map(b => b.id),
    ['after'],
    'deleting the block deletes its content'
  );
  assert.deepEqual(
    model
      .removeRowElement(blocks, 'gap')
      .map(b => b.id)
      .includes('gap'),
    false
  );
  let index = 0;
  const copies = model.cloneRow(blocks, 'box', () => `copy-${++index}`);
  assert.equal(copies.length, 5);
  assert.equal(validInlineElements([...blocks, ...copies]), true);
  assert.equal(model.containerDirection(block('x', 'container', { 'container-direction': 'row' })), 'row');
  assert.equal(model.containerDirection(block('x', 'container')), 'vertical');
});
test('only an empty block accepts headings and spacers, and a block holds one more level of blocks', () => {
  const box = block('box', 'container');
  assert.equal(model.insertIntoRow([box], block('t', 'heading-description'), 'box', null).length, 2);
  const withInner = model.insertIntoRow([box], block('nested', 'container'), 'box', null);
  assert.equal(withInner.length, 2, 'a block inside a block');
  assert.equal(
    model.insertIntoRow(withInner, block('deep', 'container'), 'nested', null).length,
    2,
    'but no block inside the inner block'
  );
  const filled = model.insertIntoRow(withInner, block('word', 'text-block'), 'nested', null);
  assert.equal(filled.length, 3, 'text goes into the inner block');
  assert.equal(model.insertIntoRow(filled, block('gap', 'spacer'), 'nested', null).length, 4, 'and a spacer');
  assert.deepEqual([...model.rowTreeIds(filled, 'box')].sort(), ['box', 'nested', 'word']);
  assert.deepEqual(model.removeRowElement(filled, 'nested').map(item => item.id), ['box'], 'the inner block takes its content along');
  assert.deepEqual(model.removeRowElement(filled, 'box'), [], 'a block takes the inner block along');
  const ok = [box, block('n', 'container', { 'row-parent': 'box' }), block('w', 'text-block', { 'row-parent': 'n' })];
  assert.equal(validInlineElements(ok), true);
  assert.equal(validInlineElements([...ok, block('d', 'container', { 'row-parent': 'n' })]), false, 'two levels at most');
  assert.equal(validInlineElements([box, block('w', 'text-block', { 'row-parent': 'n' }), block('n', 'text-block', { 'row-parent': 'box' })]), false, 'an element cannot hold elements');
  assert.equal(model.insertIntoRow([box], block('h', 'hero-banner'), 'box', null).length, 1);
  const text = block('text', 'text-block');
  assert.equal(
    model.insertIntoRow([text], block('s', 'spacer'), 'text', null).length,
    1,
    'spacers only go into an empty block'
  );
  assert.equal(model.insertIntoRow([text], block('t2', 'heading-description'), 'text', null).length, 1);
  const invalid = [box, block('t', 'heading-description', { 'row-parent': 'text' }), text];
  assert.equal(validInlineElements(invalid), false);
  assert.equal(validInlineElements([box, block('n', 'container', { 'row-parent': 'box' })]), true);
  assert.equal(validInlineElements([box, block('s', 'spacer', { 'row-parent': 'box' })]), true);
  assert.equal(
    validInlineElements([block('box', 'container', { 'container-direction': 'diagonal' })]),
    false
  );
  assert.equal(validInlineElements([block('x', 'heading', { 'container-direction': 'row' })]), false);
  const many = [
    box,
    ...Array.from({ length: 25 }, (_, i) => block('s' + i, 'spacer', { 'row-parent': 'box' }))
  ];
  assert.equal(validInlineElements(many), false, 'at most 24 elements');
});
test('elements of a vertical block with the same row group form one row and the rest stack', () => {
  let blocks = [block('box', 'container')];
  for (const [id, type] of [
    ['title', 'heading-description'],
    ['one', 'image-block'],
    ['two', 'image-block'],
    ['note', 'text-block']
  ])
    blocks = model.insertIntoRow(blocks, block(id, type), 'box', null);
  const group = id =>
    (blocks = blocks.map(b => (b.id === id ? { ...b, fields: { ...b.fields, 'row-group': 'g1' } } : b)));
  group('one');
  group('two');
  assert.deepEqual(
    model.containerEntries(blocks, blocks[0]).map(entry => entry.map(b => b.id)),
    [['title'], ['one', 'two'], ['note']]
  );
  assert.equal(validInlineElements(blocks), true);
  blocks = blocks.map(b => (b.id === 'note' ? { ...b, fields: { ...b.fields, 'row-group': 'g1' } } : b));
  assert.deepEqual(
    model.containerEntries(blocks, blocks[0]).map(entry => entry.length),
    [1, 3],
    'consecutive members join the same row'
  );
  blocks = blocks.map(b => (b.id === 'two' ? { ...b, fields: { ...b.fields, 'row-group': 'g2' } } : b));
  assert.deepEqual(
    model.containerEntries(blocks, blocks[0]).map(entry => entry.map(b => b.id)),
    [['title'], ['one'], ['two'], ['note']],
    'a single member is not a row'
  );
  assert.equal(
    validInlineElements([
      block('box', 'container'),
      block('a', 'image-block', { 'row-parent': 'box', 'row-group': 'Bad Key' })
    ]),
    false
  );
  assert.equal(
    validInlineElements([
      block('p', 'heading'),
      block('a', 'image-block', { 'row-parent': 'p', 'row-group': 'g1' })
    ]),
    false,
    'row groups exist only inside an empty block'
  );
  assert.equal(validInlineElements([block('a', 'image-block', { 'row-group': 'g1' })]), false);
});

test('inside a row, elements with the same column key are stacked and the rest stand as single columns', () => {
  const box = block('box', 'container');
  const item = (id, extra = {}) =>
    block(id, 'image-block', { 'row-parent': 'box', 'row-order': '0', 'row-group': 'g1', ...extra });
  const group = [item('a', { 'row-col': 'c1' }), item('b', { 'row-col': 'c1' }), item('c')];
  assert.deepEqual(
    model.groupColumns(group).map(column => column.map(b => b.id)),
    [['a', 'b'], ['c']]
  );
  assert.deepEqual(
    model.groupColumns([item('a', { 'row-col': 'c1' }), item('b', { 'row-col': 'c2' })]).map(c => c.length),
    [1, 1],
    'different keys are different columns'
  );
  assert.deepEqual(
    model.groupColumns([item('a'), item('b')]).map(c => c.length),
    [1, 1],
    'elements without a key are never stacked together'
  );
  assert.equal(validInlineElements([box, ...group]), true);
  assert.equal(validInlineElements([box, item('x', { 'row-col': 'Bad Key' })]), false);
  assert.equal(
    validInlineElements([box, block('y', 'image-block', { 'row-parent': 'box', 'row-col': 'c1' })]),
    false,
    'a column needs a row'
  );
});

test('equal heights is a true/false option of an empty block only', () => {
  const box = value => block('box', 'container', { 'container-equal-heights': value });
  assert.equal(validInlineElements([box('true')]), true);
  assert.equal(validInlineElements([box('false')]), true);
  assert.equal(validInlineElements([box('yes')]), false);
  assert.equal(validInlineElements([block('x', 'heading', { 'container-equal-heights': 'true' })]), false);
});
