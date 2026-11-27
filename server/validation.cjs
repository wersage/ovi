const { fail } = require('./errors.cjs');
const { validElementPositions } = require('./element-positions.cjs');
const { validColumnLayouts } = require('./column-layouts.cjs');
const { validInlineElements } = require('./inline-elements.cjs');

const BLOCK_TYPES = [
  'container',
  'heading-description',
  'image-block',
  'text-block',
  'note-card',
  'bullet-list',
  'hero-banner',
  'project-brief',
  'project-lead',
  'edge-visual',
  'text-image-section',
  'heading',
  'project-roadmap-showcase',
  'project-structure-showcase',
  'project-methodology-showcase',
  'results-section',
  'advantages-section',
  'link-block',
  'spacer'
];

// Built-in gaps a block may switch off by saving the divider as "0".
const REMOVABLE_DIVIDERS = {
  'heading-description': ['before', 'after', 'copy-columns'],
  'image-block': ['before', 'after', 'image-note'],
  'text-image-section': ['before', 'after', 'copy-columns', 'content', 'columns', 'image-note'],
  heading: ['before', 'after'],
  'edge-visual': ['before', 'after', 'image-note'],
  'project-lead': ['before', 'after', 'paragraphs'],
  'project-brief': ['before', 'after', 'columns', 'goal-text', 'task-text'],
  'results-section': ['before', 'after', 'columns', 'items', 'description'],
  'advantages-section': ['before', 'after', 'content']
};

const MAX_BLOCKS = 300;
const MAX_FIELD_LENGTH = 20000;
const IMAGE_KEY = '(?:image(?:-[1-9]\\d*)?)';
const imageKeyPattern = suffix => new RegExp(`^${IMAGE_KEY}-${suffix}$`);
const IMAGE_SRC_KEY = imageKeyPattern('src');
// The picture shown instead of the main one on a tablet or a phone.
const DEVICE_IMAGE_KEY = /^image-(?:tablet|phone)-src$/;
const IMAGE_SHAPE_KEY = imageKeyPattern(
  '(?:radius(?:-(?:top|bottom)-(?:left|right))?|border-width(?:-(?:top|right|bottom|left))?)'
);
const IMAGE_BORDER_COLOR_KEY = imageKeyPattern('border-color');
const IMAGE_PATH = /^(?:\/?assets\/|\/media\/)[a-zA-Z0-9_./%-]+$/;

const isWholeNumber = value => /^\d+$/.test(value);
const inRange = (value, min, max) => isWholeNumber(value) && Number(value) >= min && Number(value) <= max;
const isRemovedDivider = (type, key, value) =>
  value === '0' && !!REMOVABLE_DIVIDERS[type]?.some(slot => key === 'divider-' + slot);

function validateField(block, key, value) {
  if (IMAGE_SHAPE_KEY.test(key) && value !== '') {
    const max = /-border-width(?:-|$)/.test(key) ? 20 : 240;
    if (!isWholeNumber(value) || Number(value) > max)
      fail('Некорректное скругление или толщина обводки изображения.');
  }
  if (/^hero-radius(?:-(?:laptop|tablet|phone))?$/.test(key) && value !== '' && !(isWholeNumber(value) && Number(value) <= 240))
    fail('Скругление обложки — целое число от 0 до 240 px.');
  if (/^hero-height(?:-(?:laptop|tablet|phone))?$/.test(key) && value !== '' && !(isWholeNumber(value) && inRange(value, 120, 1600)))
    fail('Высота обложки — целое число от 120 до 1600 px.');
  if (
    /^hero-focus(?:-(?:laptop|tablet|phone))?$/.test(key) &&
    value !== '' &&
    !(/^\d{1,3} \d{1,3}$/.test(value) && value.split(' ').every(part => Number(part) <= 100))
  )
    fail('Центр кадра обложки — два числа от 0 до 100 (по горизонтали и по вертикали).');
  // the look of an inner block: corner radius, border and the space between the border and what is inside
  if (key === 'box-radius' && value !== '' && !(isWholeNumber(value) && Number(value) <= 240))
    fail('Скругление блока — целое число от 0 до 240 px.');
  if (key === 'box-border-width' && value !== '' && !(isWholeNumber(value) && Number(value) <= 20))
    fail('Толщина обводки блока — целое число от 0 до 20 px.');
  if (/^box-padding(?:-(?:left|right))?$/.test(key) && value !== '' && !(isWholeNumber(value) && Number(value) <= 240))
    fail('Внутренний отступ блока — целое число от 0 до 240 px.');
  if (key === 'box-border-color' && value !== '' && !/^#[\da-f]{6}$/i.test(value))
    fail('Цвет обводки блока указывается в HEX.');
  if (IMAGE_BORDER_COLOR_KEY.test(key) && value !== '' && !/^#[\da-f]{6}$/i.test(value))
    fail('Цвет обводки изображения указывается в HEX.');
  if (key === 'link-url' && value !== '' && !/^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#)\S*$/i.test(value))
    fail('Адрес ссылки должен начинаться с https://, http://, mailto:, tel:, / или #.');
  if (key === 'link-size' && value !== '' && !inRange(value, 8, 200)) fail('Размер шрифта ссылки — от 8 до 200 px.');
  if ((key === 'link-color' || key === 'link-hover-color') && value !== '' && !/^#[\da-f]{6}$/i.test(value))
    fail('Цвет ссылки указывается в HEX.');
  if (!key.startsWith('divider-')) return;
  if (key.endsWith('-white')) {
    if (value !== 'true' && value !== 'false') fail('Некорректный фон внутреннего разделителя.');
  } else if (/-(?:laptop|tablet|phone)$/.test(key)) {
    if (value !== '' && !inRange(value, 0, 600)) fail('Размер внутреннего разделителя — от 0 до 600 px.');
  } else if (!isRemovedDivider(block.type, key, value) && !inRange(value, 4, 600)) {
    fail('Размер внутреннего разделителя — от 4 до 600 px.');
  }
}

function validateBlock(block, ids) {
  const fields = block?.fields;
  if (
    !block ||
    typeof block.id !== 'string' ||
    ids.has(block.id) ||
    !BLOCK_TYPES.includes(block.type) ||
    !fields ||
    typeof fields !== 'object' ||
    Array.isArray(fields)
  )
    fail('Некорректный блок.');
  ids.add(block.id);
  if (fields['element-positions'] !== undefined && !validElementPositions(fields['element-positions']))
    fail('Некорректная позиция элемента.');
  if (fields['column-layouts'] !== undefined && !validColumnLayouts(fields['column-layouts']))
    fail('Некорректные границы разделителя.');
  for (const [key, value] of Object.entries(fields))
    if (typeof value !== 'string' || value.length > MAX_FIELD_LENGTH || !/^[a-z0-9-]+$/.test(key))
      fail('Некорректное содержимое блока.');
  if (fields['title-enabled'] !== undefined && !['true', 'false'].includes(fields['title-enabled']))
    fail('Заголовок маркированного списка включается или отключается.');
  if (fields['description-list'] !== undefined && !['true', 'false'].includes(fields['description-list']))
    fail('Описание блока — обычный текст или маркированный список.');
  if (fields['brief-layout'] !== undefined && !['horizontal', 'vertical'].includes(fields['brief-layout']))
    fail('Расположение блока «Цель и задача» — по горизонтали или по вертикали.');
  if (fields['layer-name'] !== undefined && fields['layer-name'].length > 100)
    fail('Название слоя — до 100 символов.');
  if (block.type === 'spacer' && fields.height !== undefined && !inRange(fields.height, 4, 600))
    fail('Высота разделителя — от 4 до 600 px.');
  // the heights for a tablet and a phone may be left empty: then the main height is used
  for (const key of ['height-laptop', 'height-tablet', 'height-phone'])
    if (block.type === 'spacer' && fields[key] !== undefined && fields[key] !== '' && !inRange(fields[key], 4, 600))
      fail('Высота разделителя — от 4 до 600 px.');
  for (const [key, value] of Object.entries(fields)) validateField(block, key, value);
}

function imagePaths(content) {
  const fromBlocks = content.blocks.flatMap(block =>
    Object.entries(block.fields)
      .filter(([key]) => IMAGE_SRC_KEY.test(key) || DEVICE_IMAGE_KEY.test(key) || key.endsWith('-icon'))
      .map(([, value]) => value)
  );
  return [content.cover, ...fromBlocks];
}

const slugTaken = (data, id, slug) =>
  data.projects.some(
    project =>
      project.id !== id &&
      (project.draft.slug === slug ||
        project.published?.slug === slug ||
        project.scheduled?.content.slug === slug)
  );

// Throws an HTTP error when a project cannot be saved; `publish` also requires a cover and a block.
function validateProject(content, publish, data, id) {
  if (!content || typeof content.title !== 'string' || !content.title.trim() || content.title.length > 200)
    fail('Укажите название проекта (до 200 символов).');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(content.slug || '') || content.slug.length > 100)
    fail('Адрес: латинские буквы, цифры и дефисы.');
  for (const key of ['category', 'description', 'cover'])
    if (typeof content[key] !== 'string' || content[key].length > 10000) fail('Некорректное поле проекта.');
  if (!Array.isArray(content.blocks) || content.blocks.length > MAX_BLOCKS)
    fail('Допустимо не более 300 блоков.');
  const ids = new Set();
  for (const block of content.blocks) validateBlock(block, ids);
  if (!validInlineElements(content.blocks)) fail('Некорректное расположение элементов внутри блока.');
  for (const value of imagePaths(content))
    if (value && !IMAGE_PATH.test(value))
      fail('Используйте изображение из ресурсов проекта или загрузите файл.');
  if (publish && (!content.cover || !content.blocks.length))
    fail('Перед публикацией добавьте обложку и хотя бы один блок.');
  if (slugTaken(data, id, content.slug)) fail('Такой адрес уже занят.', 409);
}

module.exports = { validateProject };
