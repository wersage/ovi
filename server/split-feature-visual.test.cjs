const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { splitFeatureVisual } = require('./split-feature-visual.cjs');
const { validInlineElements } = require('./inline-elements.cjs');
test('legacy galleries split into a heading, existing image blocks and a rich common note without changing the source', () => {
  const fields = {
    title: 'Заголовок',
    'title-rich': 'rich-title',
    description: 'Описание',
    'image-src': 'assets/one.png',
    'image-note': 'Первая заметка',
    'image-note-rich': 'rich-note',
    'image-2-src': 'assets/two.png',
    'image-2-note': 'Вторая заметка',
    'image-layout': 'horizontal',
    note: 'Общая заметка',
    'note-rich': 'rich-common',
    'divider-before': '0',
    'divider-content': '32',
    'divider-images': '48',
    'divider-image-note': '16',
    'divider-gallery-note': '24',
    'image-radius': '0',
    'image-2-radius': '32',
    white: 'true',
    'element-positions': JSON.stringify({
      desktop: { title: { x: 12, y: 0 }, 'image-2-src': { x: 8, y: 0, width: 480 } }
    })
  };
  const source = {
      blocks: [
        { id: 'gallery', type: 'feature-visual', fields },
        { id: 'end', type: 'heading', fields: { title: 'Конец' } }
      ]
    },
    next = splitFeatureVisual(source);
  assert.deepEqual(
    next.blocks.map(b => b.type),
    ['heading-description', 'image-block', 'image-block', 'text-block', 'heading']
  );
  assert.equal(next.blocks[0].fields['title-rich'], 'rich-title');
  assert.equal(next.blocks[0].fields['divider-after'], '32');
  assert.equal(next.blocks[0].fields['divider-before'], '0');
  assert.equal(next.blocks[1].fields.note, 'Первая заметка');
  assert.equal(next.blocks[1].fields['note-rich'], 'rich-note');
  assert.equal(next.blocks[1].fields['image-radius'], '0');
  assert.equal(next.blocks[2].fields['row-parent'], next.blocks[1].id);
  assert.equal(next.blocks[1].fields['row-gap'], '48');
  assert.equal(next.blocks[2].fields['image-radius'], '32');
  assert.deepEqual(JSON.parse(next.blocks[2].fields['element-positions']).desktop['image-src'], {
    x: 8,
    y: 0,
    width: 480
  });
  assert.equal(next.blocks[3].fields['body-rich'], 'rich-common');
  assert.equal(next.blocks[3].fields['note-card'], 'true');
  assert.equal(validInlineElements(next.blocks), true);
  assert.equal(splitFeatureVisual(next), next);
  assert.equal(source.blocks[0].type, 'feature-visual');
  assert.equal(fields['image-src'], 'assets/one.png');
});
test('vertical images preserve their own spacing and attached elements remain below the images', () => {
  const source = {
    blocks: [
      {
        id: 'g',
        type: 'feature-visual',
        fields: {
          title: 'Заголовок',
          'image-src': 'assets/a.png',
          'image-2-src': 'assets/b.png',
          'divider-images': '96',
          'divider-after': '64'
        }
      },
      { id: 'after', type: 'heading', fields: {} },
      {
        id: 'a',
        type: 'text-block',
        fields: { body: 'Прикреплённый текст', 'row-parent': 'g', 'row-order': '0' }
      },
      {
        id: 'b',
        type: 'image-block',
        fields: { 'image-src': 'assets/c.png', 'row-parent': 'g', 'row-order': '1' }
      }
    ]
  };
  const next = splitFeatureVisual(source);
  assert.deepEqual(
    next.blocks.map(b => b.id),
    ['g', 'g-image-1', 'g-image-2', 'g-after', 'a', 'b', 'after']
  );
  assert.equal(next.blocks[1].fields['divider-after'], '96');
  assert.equal(next.blocks[3].fields.height, '64');
  assert.equal(next.blocks[4].fields['row-parent'], undefined);
  assert.equal(next.blocks[5].fields['row-parent'], 'a');
  assert.equal(validInlineElements(next.blocks), true);
});
test('blank galleries and deterministic image IDs do not discard neighboring content', () => {
  const source = {
    blocks: [
      { id: 'g', type: 'feature-visual', fields: { title: 'Только заголовок' } },
      { id: 'g-image-1', type: 'heading', fields: {} }
    ]
  };
  assert.equal(splitFeatureVisual(source).blocks.length, 2);
  source.blocks[0].fields['image-src'] = 'assets/a.png';
  assert.equal(splitFeatureVisual(source).blocks[1].id, 'g-image-1-1');
});
