const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateProject } = require('./validation.cjs');

const project = fields => ({
  title: 'Проект',
  slug: 'proekt',
  category: '',
  description: '',
  cover: '',
  blocks: [{ id: 'a', type: 'link-block', fields }]
});
const data = { projects: [] };

test('a link block accepts safe addresses, a size and colours, and rejects the rest', () => {
  for (const url of ['https://itleasing.ru/page', 'mailto:a@b.ru', 'tel:+70000000000', '/projects/x', '#top', ''])
    assert.doesNotThrow(() => validateProject(project({ 'link-text': 'Ссылка', 'link-url': url }), false, data, 'x'));
  for (const url of ['javascript:alert(1)', '//evil.example', 'data:text/html,x'])
    assert.throws(() => validateProject(project({ 'link-url': url }), false, data, 'x'));
  assert.doesNotThrow(() =>
    validateProject(project({ 'link-size': '24', 'link-color': '#3F71BC', 'link-hover-color': '#6B96D7' }), false, data, 'x')
  );
  assert.throws(() => validateProject(project({ 'link-size': '4' }), false, data, 'x'));
  assert.throws(() => validateProject(project({ 'link-color': 'blue' }), false, data, 'x'));
});
