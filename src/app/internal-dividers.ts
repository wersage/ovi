import { BREAKPOINT, CONTENT_MAX_WIDTH, isStacked, spacerScreenForWidth } from './breakpoints';
import { COLUMN_LAYOUTS, clearColumnLayout } from './column-layout';
export type DividerAxis = 'horizontal' | 'vertical';
// A divider may have a size of its own on a small computer, a tablet and a phone (divider-<slot>-<screen>).
export type DividerScreen = 'laptop' | 'tablet' | 'phone';
export const DIVIDER_SCREENS: DividerScreen[] = ['laptop', 'tablet', 'phone'];
// The size of its own that a divider has at this width, or null: then the main size applies.
export function dividerOwnSize(fields: Record<string, string>, slot: string, viewportWidth: number): number | null {
  const screen = spacerScreenForWidth(viewportWidth);
  if (screen === 'desktop') return null;
  const value = fields['divider-' + slot + '-' + screen];
  // "0": no space at this width
  return value === '0' ? 0 : dividerSize(value);
}
interface DividerSlot {
  key: string;
  label: string;
  axis: DividerAxis;
}
export interface DividerChange {
  slot: string;
  size: number | null;
  white: boolean;
  commit?: boolean;
  // set: the size is the one of this screen only; null size removes it
  screen?: DividerScreen;
}

const slot = (key: string, label: string, axis: DividerAxis = 'horizontal'): DividerSlot => ({
  key,
  label,
  axis
});
const copy = slot('copy-columns', 'Между заголовком и описанием', 'vertical');
const content = slot('content', 'Между заголовком и изображением');
const note = slot('image-note', 'Между изображением и заметкой');

export function managedDividers(type: string): boolean {
  return (
    type === 'project-brief' ||
    type === 'project-lead' ||
    type === 'edge-visual' ||
    type === 'heading' ||
    type === 'text-image-section' ||
    type === 'heading-description' ||
    type === 'results-section' ||
    type === 'advantages-section' ||
    type === 'image-block'
  );
}

export function dividerSlots(type: string, fields: Record<string, string> = {}): DividerSlot[] {
  switch (type) {
    case 'heading':
      return [slot('before', 'Перед заголовком'), slot('after', 'После заголовка')];
    case 'hero-banner':
      return [note];
    case 'image-block':
      return [slot('before', 'Перед изображением'), slot('after', 'После изображения и заметки'), note];
    case 'heading-description':
      return [
        slot('before', 'Перед заголовком и описанием'),
        slot('after', 'После заголовка и описания'),
        copy
      ];
    case 'edge-visual':
      return [
        slot('before', 'Перед изображением'),
        slot('after', 'После блока с изображением'),
        slot(
          'image-note',
          'Между изображением и заметкой',
          fields['note-layout'] === 'horizontal' ? 'vertical' : 'horizontal'
        )
      ];
    case 'project-brief':
      return [
        slot('before', 'Перед целью и задачей'),
        slot('after', 'После цели и задачи'),
        slot('columns', 'Между целью и задачей', 'vertical'),
        slot('goal-text', 'Между заголовком и текстом цели'),
        slot('task-text', 'Между заголовком и текстом задачи')
      ];
    case 'project-lead':
      return [
        slot('before', 'Перед вводным текстом'),
        slot('after', 'После вводного текста'),
        slot(
          'paragraphs',
          'Между основным и дополнительным текстом',
          fields['text-layout'] === 'horizontal' ? 'vertical' : 'horizontal'
        )
      ];
    case 'text-image-section':
      return [
        slot('before', 'Перед блоком'),
        slot('after', 'После блока'),
        copy,
        slot(
          'content',
          fields.body?.trim() ? 'Перед текстом и изображением' : 'Между верхним текстом и изображением'
        ),
        slot('columns', 'Между текстом и изображением', 'vertical'),
        note
      ];
    case 'project-roadmap-showcase':
      return [content, note];
    case 'project-structure-showcase':
      return [copy, content, note, slot('notes', 'Между заметками', 'vertical')];
    case 'project-methodology-showcase':
      return [copy, content, note];
    case 'advantages-section':
      return [
        slot('before', 'Перед преимуществами'),
        slot('after', 'После преимуществ'),
        slot('content', 'Между заголовком и карточками')
      ];
    case 'results-section':
      return [
        slot('before', 'Перед результатами'),
        slot('after', 'После результатов'),
        slot('columns', 'Между заголовком и результатами', 'vertical'),
        slot('items', 'Между результатами'),
        slot('description', 'Перед описанием результатов')
      ];
    default:
      return [];
  }
}

export function dividerSize(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const size = Number(value);
  return size >= 4 && size <= 600 ? size : null;
}

// Gap between heading and description of projects migrated from the removed feature-visual block.
function legacyCopyGap(
  fields: Record<string, string>,
  viewportWidth: number,
  layoutWidth: number
): number | null {
  if (!fields.description) return null;
  if (isStacked(viewportWidth)) return 24;
  const frame = Math.min(
    CONTENT_MAX_WIDTH,
    layoutWidth - (viewportWidth < BREAKPOINT.wide ? 80 : 160)
  );
  return Math.round((frame - 264) / 12 + 48);
}

// A divider before or after a component that is 96 is 64 and 48 is 32 on a phone, unless the phone has a size of its own
// (the same rule as for the block "Разделитель").
// The gap between an image and its note is 24 on a computer and 16 on a phone.
function phoneSize(size: number, key: string, viewportWidth: number): number {
  if (spacerScreenForWidth(viewportWidth) !== 'phone') return size;
  if (key === 'image-note') return size === 24 ? 16 : size;
  if (key !== 'before' && key !== 'after') return size;
  return size === 96 ? 64 : size === 48 ? 32 : size;
}

// Managed component spacing uses dividers, including in older projects. An explicit
// zero records removal so an old default or padding override cannot return.
export function resolvedDividerSize(
  type: string,
  fields: Record<string, string>,
  key: string,
  viewportWidth = 1280,
  viewportHeight = Infinity,
  layoutWidth = viewportWidth
): number | null {
  const value = fields['divider-' + key];
  const own = dividerOwnSize(fields, key, viewportWidth);
  if (!managedDividers(type)) {
    const main = dividerSize(value);
    return main === null ? null : (own ?? phoneSize(main, key, viewportWidth));
  }
  if (value === '0') return null;
  if (own !== null) return own;
  const custom = dividerSize(value);
  // the gap between the heading and the description is a width on a computer; where they stand one under another
  // it is not a height: a width set for the computer is replaced by the usual 24 there
  if (custom !== null && type === 'heading-description' && key === 'copy-columns' && isStacked(viewportWidth)) return 24;
  if (custom !== null) return phoneSize(custom, key, viewportWidth);
  if (type === 'heading-description' && key === 'copy-columns' && fields['legacy-copy-gap'] === 'true')
    return legacyCopyGap(fields, viewportWidth, layoutWidth);
  if (type === 'heading-description') return null;
  if (type === 'image-block') return key === 'image-note' ? phoneSize(24, key, viewportWidth) : null;
  if (
    type === 'project-lead' ||
    type === 'edge-visual' ||
    type === 'heading' ||
    type === 'text-image-section'
  )
    return null;
  // "Результаты" has no space of its own: what stood between its parts is these dividers, with the sizes it had
  if (type === 'results-section' && key !== 'before' && key !== 'after') {
    if (key === 'columns') return viewportWidth < BREAKPOINT.desktop ? 40 : null;
    return key === 'items' ? 32 : key === 'description' ? 48 : null;
  }
  // "Преимущества": 96 before and after, 48 under the heading; on a phone 64 and 32
  if (type === 'advantages-section') {
    const phone = spacerScreenForWidth(viewportWidth) === 'phone';
    return key === 'content' ? (phone ? 32 : 48) : key === 'before' || key === 'after' ? (phone ? 64 : 96) : null;
  }
  if (key === 'before' || key === 'after') {
    const padding = fields[key === 'before' ? 'padding-top' : 'padding-bottom'];
    if (padding !== undefined && padding !== '' && Number.isFinite(Number(padding))) {
      const size = Math.max(0, Math.min(320, Number(padding)));
      return size || null;
    }
    if (type === 'project-brief') return key === 'before' ? (viewportWidth < BREAKPOINT.tablet ? 56 : 96) : 48;
    if (type === 'results-section')
      return key === 'before' ? (viewportWidth < BREAKPOINT.tablet ? 80 : 128) : viewportWidth < BREAKPOINT.tablet ? 64 : 96;
    return key === 'after'
      ? null
      : viewportHeight <= 500
        ? 64
        : viewportHeight <= 600
          ? 80
          : viewportHeight <= 850
            ? 104
            : viewportWidth < BREAKPOINT.tablet
              ? 72
              : 96;
  }
  // the gap between the goal and the task, when the goal stands above the task
  if (key === 'columns' && type === 'project-brief' && fields['brief-layout'] === 'vertical') return 48;
  if (key === 'columns') return viewportWidth < BREAKPOINT.tablet ? 40 : viewportWidth < BREAKPOINT.desktop ? 64 : 132;
  return key === 'goal-text' || key === 'task-text' ? 16 : null;
}

export function changeDivider(
  type: string,
  fields: Record<string, string>,
  change: DividerChange
): Record<string, string> {
  if (!dividerSlots(type, fields).some(slot => slot.key === change.slot)) return fields;
  const key = 'divider-' + change.slot,
    next = { ...fields };
  if (change.screen) {
    const own = key + '-' + change.screen;
    if (change.size === null) {
      if (!(own in fields)) return fields;
      delete next[own];
      return next;
    }
    const size = change.size === 0 ? 0 : dividerSize(String(change.size));
    if (size === null || fields[own] === String(size)) return fields;
    next[own] = String(size);
    return next;
  }
  for (const screen of DIVIDER_SCREENS) if (change.size === null) delete next[key + '-' + screen];
  if (fields[COLUMN_LAYOUTS] && (change.size === null || change.size !== dividerSize(fields[key]))) {
    const layout = clearColumnLayout(fields[COLUMN_LAYOUTS], change.slot);
    if (layout) next[COLUMN_LAYOUTS] = layout;
    else delete next[COLUMN_LAYOUTS];
  }
  if (change.size === null) {
    if (managedDividers(type)) {
      if (fields[key] === '0' && !(key + '-white' in fields)) return fields;
      next[key] = '0';
      delete next[key + '-white'];
      return next;
    }
    if (!(key in fields) && !(key + '-white' in fields)) return fields;
    delete next[key];
    delete next[key + '-white'];
    return next;
  }
  const size = dividerSize(String(change.size));
  if (size === null) return fields;
  if (fields[key] === String(size) && fields[key + '-white'] === String(change.white)) return fields;
  next[key] = String(size);
  next[key + '-white'] = String(change.white);
  return next;
}
