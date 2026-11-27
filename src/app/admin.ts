import { rowTreeIds } from './inline-elements';
import { changeDivider, DividerChange, managedDividers } from './internal-dividers';
import { InternalDividersEditor } from './components/internal-dividers-editor';
import { HeadingEditor } from './components/heading-editor';
import { HeadingEdit } from './rich-heading';
import { CdkDrag, CdkDragHandle, CdkDropList, CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, signal, inject, HostListener, afterNextRender, Injector } from '@angular/core';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Content, Project, ProjectRecord, Block } from './content';
import { UiButton, UiInput, UiBadge, UiCard, UiIcon } from './ui/primitives';
import { ThemeToggle } from './ui/theme';
import { BLOCK_TYPES } from './block-schema';
import { readResultItems } from './result-items';
import { unifyProjectHeadings } from './project-headings';
import { spacerHeight } from './spacer';
import { SpacerPresets } from './components/spacer-presets';
import { Auth } from './auth';

@Component({
  selector: 'cms-admin',
  imports: [
    SpacerPresets,
    InternalDividersEditor,
    HeadingEditor,
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    RouterLink,
    UiButton,
    UiInput,
    UiBadge,
    UiCard,
    UiIcon,
    ThemeToggle
  ],
  templateUrl: './admin.html',
  styleUrl: './admin.css'
})
export class Admin {
  readonly auth = inject(Auth);
  private content = inject(Content);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private injector = inject(Injector);
  readonly editingId = this.route.snapshot.paramMap.get('id');
  back() {
    void this.router.navigate(['/admin'], { queryParams: { section: this.section() } });
  }
  records = signal<ProjectRecord[]>([]);
  selected = signal<ProjectRecord | null>(null);
  draft = signal<Project | null>(null);
  loading = signal(true);
  busy = signal(false);
  dirty = signal(false);
  error = signal('');
  message = signal('');
  expanded = signal<string | null>(null);
  blockType = 'heading-description';
  types = BLOCK_TYPES;
  blockToDelete = signal<Block | null>(null);
  removingImage = signal<string | null>(null);
  imageRemovalError = signal<{ blockId: string; message: string } | null>(null);
  section = signal<'published' | 'scheduled' | 'drafts'>('published');
  scheduleAt = signal('');
  sections = [
    { id: 'published' as const, label: 'Опубликованные', icon: 'check' },
    { id: 'scheduled' as const, label: 'Запланированные', icon: 'calendar' },
    { id: 'drafts' as const, label: 'Черновики', icon: 'file' }
  ];
  status(record: ProjectRecord) {
    return record.scheduled ? 'scheduled' : record.published ? 'published' : 'drafts';
  }
  statusLabel(record: ProjectRecord) {
    return record.scheduled ? 'Запланирован' : record.published ? 'Опубликован' : 'Черновик';
  }
  matchesSection(record: ProjectRecord, section: string) {
    return section === 'published'
      ? !!record.published
      : section === 'scheduled'
        ? !!record.scheduled
        : !record.published && !record.scheduled;
  }
  filtered() {
    return this.records().filter(record => this.matchesSection(record, this.section()));
  }
  projectPosition(record: ProjectRecord, index: number) {
    return this.section() === 'published'
      ? this.records()
          .filter(item => item.published)
          .findIndex(item => item.id === record.id) + 1
      : index + 1;
  }
  count(section: string) {
    return this.records().filter(record => this.matchesSection(record, section)).length;
  }
  sectionLabel() {
    return this.sections.find(section => section.id === this.section())!.label;
  }
  switchSection(section: 'published' | 'scheduled' | 'drafts') {
    if (this.busy()) return;
    void this.router.navigate(['/admin'], { queryParams: { section } });
  }
  localDate(iso: string) {
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  dateLabel(iso: string) {
    return new Date(iso).toLocaleString('ru-RU');
  }
  timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
      if (!this.editingId) {
        const section = params.get('section');
        this.section.set(section === 'scheduled' || section === 'drafts' ? section : 'published');
      }
    });
    void this.load();
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) {
    if (this.dirty()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  canLeave() {
    return !this.dirty() || window.confirm('Есть несохранённые изменения. Выйти без сохранения?');
  }
  async logout() {
    if (this.busy() || !this.canLeave()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.logout();
      this.dirty.set(false);
      await this.router.navigate(['/admin/login'], { replaceUrl: true });
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy.set(false);
    }
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      const records = await this.content.request<ProjectRecord[]>('/api/admin/projects');
      this.records.set(records);
      const selected = this.editingId ? records.find(record => record.id === this.editingId) : undefined;
      this.dirty.set(false);
      if (selected) this.selectRecord(selected);
      else {
        this.selected.set(null);
        this.draft.set(null);
        if (this.editingId) this.error.set('Проект не найден или уже удалён. Вернитесь к списку проектов.');
      }
    } catch (error) {
      this.fail(error);
    } finally {
      this.loading.set(false);
    }
  }
  choose(record: ProjectRecord) {
    void this.router.navigate(['/admin/projects', record.id, 'visual']);
  }
  selectRecord(record: ProjectRecord) {
    if (!this.canLeave()) return;
    this.section.set(this.status(record));
    this.scheduleAt.set(record.scheduled ? this.localDate(record.scheduled.at) : '');
    this.selected.set(record);
    this.draft.set(unifyProjectHeadings(structuredClone(record.draft)));
    this.dirty.set(false);
    this.expanded.set(null);
    this.error.set('');
    this.message.set('');
  }
  value(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  change(key: keyof Project, value: string) {
    const current = this.draft();
    if (!current) return;
    this.draft.set({ ...current, [key]: value });
    this.dirty.set(true);
    this.message.set('');
  }
  field(blockId: string, key: string, value: string) {
    this.editBlocks(blocks =>
      blocks.map(block =>
        block.id === blockId
          ? {
              ...block,
              fields: {
                ...block.fields,
                [key]: value,
                ...(block.fields[key + '-rich'] ? { [key + '-rich']: '' } : {})
              }
            }
          : block
      )
    );
  }
  richField(blockId: string, key: string, edit: HeadingEdit) {
    this.editBlocks(blocks =>
      blocks.map(block =>
        block.id === blockId
          ? { ...block, fields: { ...block.fields, [key]: edit.text, [key + '-rich']: edit.document } }
          : block
      )
    );
  }
  headingStyleKey(key: string) {
    return key === 'goal-title'
      ? 'goal-heading-style'
      : key === 'task-title'
        ? 'task-heading-style'
        : 'heading-style';
  }
  spacerHeight = spacerHeight;
  readonly managedDividers = managedDividers;
  setSpacerHeight(blockId: string, value: string) {
    const height = String(spacerHeight(value));
    if (this.draft()?.blocks.find(block => block.id === blockId)?.fields['height'] !== height)
      this.field(blockId, 'height', height);
  }
  inputSpacerHeight(blockId: string, value: string) {
    const height = Number(value);
    if (value !== '' && Number.isFinite(height) && height >= 4 && height <= 600)
      this.setSpacerHeight(blockId, value);
  }
  // The height of a spacer on a tablet or a phone; empty means the main height is used.
  // The saved height of a smaller screen, or null when it follows the computer.
  deviceSpacer(text: string | undefined) {
    return text && /^\d+$/.test(text) ? Number(text) : null;
  }
  setDeviceSpacer(blockId: string, key: 'height-laptop' | 'height-tablet' | 'height-phone', text: string) {
    const raw = text.trim(),
      size = Number(raw);
    if (raw !== '' && !(Number.isInteger(size) && size >= 4 && size <= 600)) return;
    if ((this.draft()?.blocks.find(block => block.id === blockId)?.fields[key] ?? '') !== raw)
      this.field(blockId, key, raw);
  }
  // The layout of "Цель и задача". The gap between its two parts is a width in one layout and a height in the other,
  // so each layout keeps a gap of its own and the one that was set by hand for the other is put away, not lost.
  setBriefLayout(blockId: string, layout: string) {
    if (layout !== 'horizontal' && layout !== 'vertical') return;
    this.editBlocks(blocks =>
      blocks.map(block => {
        if (block.id !== blockId) return block;
        const fields = { ...block.fields },
          previous = fields['brief-layout'] === 'vertical' ? 'vertical' : 'horizontal';
        if (previous === layout) return block;
        if (fields['divider-columns'] !== undefined) fields['brief-gap-' + previous] = fields['divider-columns'];
        delete fields['divider-columns'];
        if (fields['brief-gap-' + layout] !== undefined) fields['divider-columns'] = fields['brief-gap-' + layout];
        fields['brief-layout'] = layout;
        return { ...block, fields };
      })
    );
  }
  // A whole number of px of an inner block (radius, border width, padding); empty means the default.
  setBoxNumber(blockId: string, key: string, text: string, max: number) {
    const raw = text.trim(),
      size = Number(raw);
    if (raw !== '' && !(Number.isInteger(size) && size >= 0 && size <= max)) return;
    if ((this.draft()?.blocks.find(block => block.id === blockId)?.fields[key] ?? '') !== raw)
      this.field(blockId, key, raw);
  }
  setSpacerPreset(blockId: string, size: number) {
    const height = String(spacerHeight(size));
    if (this.draft()?.blocks.find(block => block.id === blockId)?.fields.height !== height)
      this.field(blockId, 'height', height);
  }
  internalDivider(blockId: string, change: DividerChange) {
    const block = this.draft()?.blocks.find(block => block.id === blockId);
    if (this.busy() || !block) return;
    const fields = changeDivider(block.type, block.fields, change);
    if (fields === block.fields) return;
    this.editBlocks(blocks => blocks.map(item => (item.id === blockId ? { ...item, fields } : item)));
  }
  editBlocks(fn: (blocks: Block[]) => Block[]) {
    const current = this.draft();
    if (!current) return;
    this.draft.set({ ...current, blocks: fn(current.blocks) });
    this.dirty.set(true);
    this.message.set('');
  }
  schema(type: string) {
    return this.types.find(item => item.type === type)!;
  }
  resultItems = readResultItems;
  addResult(blockId: string) {
    this.editBlocks(blocks =>
      blocks.map(block => {
        if (block.id !== blockId) return block;
        const items = readResultItems(block.fields),
          fields = { ...block.fields };
        for (const item of items) fields[item.key] ??= '';
        const next = Math.max(...items.map(item => Number(item.key.slice(5)))) + 1;
        fields['item-' + next] = '';
        return { ...block, fields };
      })
    );
  }
  removeResult(blockId: string, key: string) {
    this.editBlocks(blocks =>
      blocks.map(block => {
        if (block.id !== blockId || readResultItems(block.fields).length === 1) return block;
        const fields = { ...block.fields };
        delete fields[key];
        delete fields[key + '-icon'];
        return { ...block, fields };
      })
    );
  }
  addBlock() {
    const block: Block = { id: crypto.randomUUID(), type: this.blockType, fields: {} };
    if (block.type === 'hero-banner')
      block.fields = { title: this.draft()?.title || '', 'image-src': this.draft()?.cover || '' };
    if (block.type === 'project-brief')
      block.fields = { 'goal-title': 'Цель проекта:', 'task-title': 'Задача:' };
    if (block.type === 'advantages-section')
      block.fields = { 'item-1': 'Первое преимущество', 'columns-count': '3' };
    if (block.type === 'results-section') block.fields = { title: 'Результат', 'item-1': '' };
    if (block.type === 'spacer') block.fields = { height: '48', white: 'true' };
    if (block.type === 'image-block') block.fields = { 'image-fit': 'cover' };
    if (block.type === 'text-block') block.fields = { body: 'Нажмите на текст, чтобы отредактировать его.' };
    if (block.type === 'note-card') block.fields = { body: 'Нажмите на текст, чтобы отредактировать заметку.' };
    if (block.type === 'bullet-list')
      block.fields = {
        'title-enabled': 'true',
        title: 'Заголовок списка',
        body: 'Первый пункт\nВторой пункт\nТретий пункт',
        'body-rich': JSON.stringify({
  type: 'doc',
  content: [
    {
      type: 'bulletList',
      content: ['Первый пункт', 'Второй пункт', 'Третий пункт'].map(text => ({
        type: 'listItem',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
      }))
    }
  ]
})
      };
    this.editBlocks(blocks => [...blocks, block]);
    this.expanded.set(block.id);
  }
  dropBlock(event: CdkDragDrop<Block[]>) {
    if (this.busy() || !event.isPointerOverContainer || event.previousIndex === event.currentIndex) return;
    this.editBlocks(blocks => {
      const reordered = [...blocks];
      moveItemInArray(reordered, event.previousIndex, event.currentIndex);
      return reordered;
    });
    this.message.set('Порядок блоков изменён. Сохраните черновик.');
  }
  requestBlockDeletion(block: Block, dialog: HTMLDialogElement) {
    if (this.busy() || !this.draft()?.blocks.some(item => item.id === block.id)) return;
    this.blockToDelete.set(block);
    afterNextRender(
      () => {
        if (this.blockToDelete()?.id === block.id && dialog.isConnected && !dialog.open) dialog.showModal();
      },
      { injector: this.injector }
    );
  }
  cancelDeleteDialog(event: Event) {
    if (this.busy()) event.preventDefault();
  }
  async removeBlock(dialog: HTMLDialogElement) {
    const block = this.blockToDelete(),
      record = this.selected(),
      draft = this.draft();
    if (this.busy() || !block || !record || !draft?.blocks.some(item => item.id === block.id)) return;
    const stored = [record.draft, record.published, record.scheduled?.content].some(content =>
      content?.blocks.some(item => item.id === block.id)
    );
    const wasPublished = record.published?.blocks.some(item => item.id === block.id);
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const updated = stored
        ? await this.content.request<ProjectRecord>(
            '/api/admin/projects/' + record.id + '/blocks/' + encodeURIComponent(block.id),
            'DELETE',
            { revision: record.revision }
          )
        : record;
      const nextDraft = {
        ...draft,
        blocks: draft.blocks.filter(item => !rowTreeIds(draft.blocks, block.id).has(item.id))
      };
      this.records.update(records => records.map(item => (item.id === updated.id ? updated : item)));
      this.selected.set(updated);
      this.draft.set(nextDraft);
      this.dirty.set(JSON.stringify(nextDraft) !== JSON.stringify(updated.draft));
      if (this.expanded() === block.id) this.expanded.set(null);
      this.message.set(
        'Блок «' +
          this.schema(block.type).label +
          '» удалён' +
          (wasPublished ? ' из CMS и с сайта.' : stored ? ' из CMS.' : '.')
      );
      dialog.close();
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy.set(false);
    }
  }
  async removeImage(blockId: string, imageKey = 'image-src') {
    const record = this.selected(),
      draft = this.draft();
    if (
      this.busy() ||
      !record ||
      !draft?.blocks.some(block => block.id === blockId && block.fields[imageKey])
    )
      return;
    const stored = [record.draft, record.published, record.scheduled?.content].some(content =>
      content?.blocks.some(block => block.id === blockId && block.fields[imageKey])
    );
    const wasPublished = record.published?.blocks.some(
      block => block.id === blockId && block.fields[imageKey]
    );
    this.busy.set(true);
    this.removingImage.set(blockId);
    this.imageRemovalError.set(null);
    this.error.set('');
    this.message.set('');
    try {
      const updated = stored
        ? await this.content.request<ProjectRecord>(
            '/api/admin/projects/' + record.id + '/blocks/' + encodeURIComponent(blockId) + '/image',
            'DELETE',
            { revision: record.revision, imageKey }
          )
        : record;
      const nextDraft = {
        ...draft,
        blocks: draft.blocks.map(block =>
          block.id === blockId ? { ...block, fields: { ...block.fields, [imageKey]: '' } } : block
        )
      };
      this.records.update(records => records.map(item => (item.id === updated.id ? updated : item)));
      this.selected.set(updated);
      this.draft.set(nextDraft);
      this.dirty.set(JSON.stringify(nextDraft) !== JSON.stringify(updated.draft));
      this.message.set(
        'Изображение удалено' + (wasPublished ? ' из CMS и с сайта.' : stored ? ' из CMS.' : '.')
      );
    } catch (error) {
      this.fail(error);
      this.imageRemovalError.set({ blockId, message: this.error() });
    } finally {
      this.removingImage.set(null);
      this.busy.set(false);
    }
  }
  async create() {
    if (!this.canLeave()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const record = await this.content.request<ProjectRecord>('/api/admin/projects', 'POST', {});
      this.records.update(records => [record, ...records]);
      this.dirty.set(false);
      this.choose(record);
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy.set(false);
    }
  }
  async save(action: 'save' | 'publish' | 'unpublish' | 'schedule' | 'cancelSchedule') {
    const record = this.selected(),
      draft = this.draft();
    if (!record || !draft) return;
    if (
      action === 'schedule' &&
      (!this.scheduleAt() ||
        !Number.isFinite(Date.parse(this.scheduleAt())) ||
        Date.parse(this.scheduleAt()) <= Date.now())
    ) {
      this.error.set('Выберите дату и время в будущем.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const updated = await this.content.request<ProjectRecord>('/api/admin/projects/' + record.id, 'PUT', {
        revision: record.revision,
        draft,
        action,
        publishAt: action === 'schedule' ? new Date(this.scheduleAt()).toISOString() : undefined
      });
      this.records.update(records => records.map(item => (item.id === updated.id ? updated : item)));
      this.section.set(this.status(updated));
      this.selected.set(updated);
      this.scheduleAt.set(updated.scheduled ? this.localDate(updated.scheduled.at) : '');
      this.draft.set(structuredClone(updated.draft));
      this.dirty.set(false);
      this.message.set(
        action === 'schedule'
          ? 'Публикация запланирована.'
          : action === 'cancelSchedule'
            ? 'Отложенная публикация отменена.'
            : action === 'publish'
              ? 'Проект опубликован.'
              : action === 'unpublish'
                ? 'Проект снят с публикации.'
                : 'Черновик сохранён.'
      );
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy.set(false);
    }
  }
  async remove() {
    const record = this.selected();
    if (!record) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.content.request('/api/admin/projects/' + record.id, 'DELETE', { revision: record.revision });
      this.records.update(records => records.filter(item => item.id !== record.id));
      this.selected.set(null);
      this.draft.set(null);
      this.dirty.set(false);
      this.message.set('Проект удалён.');
      this.back();
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy.set(false);
    }
  }
  async dropProject(event: CdkDragDrop<ProjectRecord[]>) {
    if (this.busy() || !event.isPointerOverContainer || event.previousIndex === event.currentIndex) return;
    const visible = [...this.filtered()];
    const visibleIds = new Set(visible.map(record => record.id));
    moveItemInArray(visible, event.previousIndex, event.currentIndex);
    let index = 0;
    const ids = this.records().map(record => (visibleIds.has(record.id) ? visible[index++].id : record.id));
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      this.records.set(await this.content.request<ProjectRecord[]>('/api/admin/order', 'PUT', { ids }));
      this.message.set('Порядок проектов сохранён.');
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy.set(false);
    }
  }
  async upload(event: Event, blockId?: string, imageKey = 'image-src') {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const url = await this.content.upload(file);
      if (blockId) {
        this.field(blockId, imageKey, url);
        this.field(blockId, imageKey.replace(/-src$/, '-ratio'), '');
      }
      else this.change('cover', url);
      this.message.set('Изображение загружено. Сохраните изменения проекта.');
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy.set(false);
      input.value = '';
    }
  }
  async uploadResultIcon(event: Event, blockId: string, key: string) {
    const input = event.target as HTMLInputElement,
      file = input.files?.[0];
    if (!file) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (!/\.(png|svg)$/i.test(file.name)) throw new Error('Для иконки выберите PNG или SVG.');
      const url = await this.content.upload(file, 'icon');
      this.field(blockId, key + '-icon', url);
      this.message.set('Иконка загружена. Сохраните изменения проекта.');
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy.set(false);
      input.value = '';
    }
  }
  fail(error: unknown) {
    this.error.set(error instanceof Error ? error.message : 'Произошла ошибка. Попробуйте ещё раз.');
  }
  hasUnpublished() {
    const record = this.selected();
    return (
      !!record?.published &&
      JSON.stringify(this.draft()) !== JSON.stringify(unifyProjectHeadings(record.published))
    );
  }
}
