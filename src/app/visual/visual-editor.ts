import {
  cloneRow,
  duplicateRowItem,
  insertIntoRow,
  moveRowItem,
  removeRowElement,
  reorderRowRoots,
  rowChildren,
  rowRoots,
  rowTreeIds,
  isContainer
} from '../inline-elements';
import { DividerChange, dividerSlots } from '../internal-dividers';
import { BREAKPOINT, EDITOR_SCREENS } from '../breakpoints';
import { InternalDividersEditor } from '../components/internal-dividers-editor';
import {
  AfterViewInit,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  signal,
  ViewChild
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LayerDrop, canMoveLayer, layerName, layerTree, moveLayer, resolveLayerDrop } from '../layer-tree';
import { Admin } from '../admin';
import { Block, Content, Project } from '../content';
import { HeadingEditor } from '../components/heading-editor';
import { ColorField } from '../components/color-field';
import { HeadingEdit } from '../rich-heading';
import { UiButton, UiInput, UiIcon } from '../ui/primitives';
import { ThemeToggle } from '../ui/theme';
import { EditorHistory } from './editor-history';
import { PALETTE_MIME, PaletteDrag } from './palette-drag';
import { GridControls } from './grid-controls';
import { dividerGridAnchor } from './grid-anchor';
import { ELEMENT_POSITIONS } from './element-position';
import { COLUMN_LAYOUTS } from '../column-layout';
import { SpacerPresets } from '../components/spacer-presets';
import { spacerHeight } from '../spacer';
import {
  GRID_DEFAULTS,
  GRID_STORAGE_KEY,
  GridPreferences,
  GridSettings,
  gridForDevice,
  normalizeGridPreferences,
  snapGridLength,
  updateGrid
} from './editor-grid';

function loadGrid(): GridPreferences {
  try {
    return normalizeGridPreferences(JSON.parse(localStorage.getItem(GRID_STORAGE_KEY) || 'null'));
  } catch {
    return normalizeGridPreferences(null);
  }
}

@Component({
  selector: 'cms-visual-editor',
  imports: [
    ColorField,
    SpacerPresets,
    GridControls,
    InternalDividersEditor,
    RouterLink,
    HeadingEditor,
    UiButton,
    UiInput,
    UiIcon,
    ThemeToggle
  ],
  templateUrl: './visual-editor.html',
  styleUrls: ['../admin.css', './visual-editor.css']
})
export class VisualEditor extends Admin implements AfterViewInit {
  @ViewChild('preview') preview?: ElementRef<HTMLIFrameElement>;
  @ViewChild('stage') stage?: ElementRef<HTMLElement>;
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private destroy = inject(DestroyRef);
  private imageContent = inject(Content);
  private history = new EditorHistory();
  private group = '';
  private observer?: ResizeObserver;
  private paletteSession: (PaletteDrag & { expires: number }) | null = null;
  private paletteClickBlockedUntil = 0;
  private spacerResize: { blockId: string; field: string; group: string; started: number } | null = null;
  readonly paletteDrag = signal<PaletteDrag | null>(null);
  readonly paletteSpacerSize = signal(48);
  readonly selectedBlockId = signal<string | null>(null);
  readonly selectedBlock = computed(
    () => this.draft()?.blocks.find(block => block.id === this.selectedBlockId()) || null
  );
  readonly panel = signal<'add' | 'structure'>('add');
  readonly inspector = signal<'block' | 'project'>('block');
  readonly inspectorVisible = signal(true);
  // The page can be shown at the widths where conceptcom.ru changes. The grid and the saved positions follow the
  // step of the ladder the width is in: a phone, a tablet, a small computer (992–1199) or a computer.
  readonly screens = EDITOR_SCREENS;
  readonly screen = signal<number>(EDITOR_SCREENS[EDITOR_SCREENS.length - 1].width);
  readonly view = computed<'desktop' | 'laptop' | 'tablet' | 'phone'>(() => {
    const width = this.screen();
    return width < BREAKPOINT.tablet ? 'phone' : width < BREAKPOINT.desktop ? 'tablet' : width < BREAKPOINT.wide ? 'laptop' : 'desktop';
  });
  // A small computer is still a computer: grid and positions are those of the computer.
  readonly device = computed(() => (this.view() === 'laptop' ? 'desktop' : this.view()) as 'desktop' | 'tablet' | 'phone');
  readonly grid = signal(loadGrid());
  readonly gridSettings = computed(() => gridForDevice(this.grid(), this.view()));
  readonly zoom = signal('fit');
  readonly stageSize = signal({ width: 720, height: 700 });
  readonly historyVersion = signal(0);
  readonly canUndo = computed(() => {
    this.historyVersion();
    return this.history.canUndo;
  });
  readonly canRedo = computed(() => {
    this.historyVersion();
    return this.history.canRedo;
  });
  readonly width = computed(() => this.screen());
  readonly previewViewport = signal({ width: 0, layoutWidth: 0, height: 0 });
  readonly scale = computed(() =>
    this.zoom() === 'fit'
      ? Math.min(1, Math.max(0.2, (this.stageSize().width - 40) / this.width()))
      : Number(this.zoom()) / 100
  );
  readonly frameHeight = computed(() => Math.max(400, (this.stageSize().height - 32) / this.scale()));
  // On a scaled screen (a pixel ratio of 1.1, 1.25 ...) 992 CSS px are not a whole number of device pixels, the browser
  // rounds the frame down and the page sees 991.x px: the rules of the step below. The frame is made as wide as the
  // next whole device pixel, so the page is never narrower than the width that was chosen.
  readonly pixelRatio = signal(window.devicePixelRatio || 1);
  readonly frameWidth = computed(() => {
    const ratio = this.pixelRatio();
    return Math.ceil(this.width() * ratio - 1e-6) / ratio;
  });
  @HostListener('window:resize') pixelRatioChanged() {
    this.pixelRatio.set(window.devicePixelRatio || 1);
  }
  readonly screenWidth = computed(() => this.frameWidth() * this.scale());
  readonly search = signal('');
  readonly palette = computed(() =>
    this.types.filter(type => type.label.toLowerCase().includes(this.search().toLowerCase()))
  );
  constructor() {
    super();
    effect(() => {
      const settings = this.grid();
      try {
        localStorage.setItem(GRID_STORAGE_KEY, JSON.stringify(settings));
      } catch {
        /* Grid remains usable when browser storage is unavailable. */
      }
    });
    effect(() => {
      const project = this.draft();
      if (project && !this.selectedBlockId() && project.blocks.length)
        this.selectedBlockId.set(project.blocks[0].id);
      this.sendRender();
    });
    this.destroy.onDestroy(() => this.observer?.disconnect());
  }
  ngAfterViewInit() {
    if (this.stage) {
      this.observer = new ResizeObserver(entries => {
        const box = entries[0].contentRect;
        this.stageSize.set({ width: box.width, height: box.height });
      });
      this.observer.observe(this.stage.nativeElement);
    }
  }
  frameLoaded() {
    this.sendRender();
  }
  private send(message: Record<string, unknown>) {
    this.preview?.nativeElement.contentWindow?.postMessage(message, location.origin);
  }
  private sendRender() {
    const project = this.draft();
    if (project)
      this.send({
        type: 'cms:render',
        project,
        selectedId: this.selectedBlockId(),
        busy: this.busy(),
        grid: this.gridSettings()
      });
  }
  changeGrid(change: Partial<GridSettings>) {
    this.grid.update(settings => updateGrid(settings, this.view(), change));
  }
  resetGrid() {
    this.changeGrid({
      ...GRID_DEFAULTS,
      ...GRID_DEFAULTS.profiles[this.view()],
      enabled: this.grid().enabled
    });
  }
  private snapSpacing(blockId: string, field: string, value: number, min = 4, max = 600) {
    const frame = this.preview?.nativeElement,
      document = frame?.contentDocument;
    const root = [...(document?.querySelectorAll<HTMLElement>('.canvas-block') || [])].find(
      element => element.dataset['blockId'] === blockId
    );
    const divider =
      field === 'height'
        ? root?.querySelector<HTMLElement>('.project-spacer')
        : [...(root?.querySelectorAll<HTMLElement>('internal-divider') || [])].find(
            element => 'divider-' + element.dataset['dividerSlot'] === field
          );
    const axis =
      divider &&
      frame?.contentWindow?.getComputedStyle(divider).getPropertyValue('--divider-axis').trim() === 'vertical'
        ? 'vertical'
        : 'horizontal';
    const { origin, slope } = dividerGridAnchor(divider, axis);
    return snapGridLength(
      value,
      this.gridSettings(),
      document?.documentElement.clientWidth || this.width(),
      axis,
      origin,
      min,
      max,
      false,
      slope
    ).value;
  }
  override inputSpacerHeight(blockId: string, value: string) {
    const height = Number(value);
    if (value !== '' && Number.isFinite(height) && height >= 4 && height <= 600)
      super.setSpacerHeight(blockId, value);
  }
  override setSpacerHeight(blockId: string, value: string) {
    super.setSpacerHeight(blockId, String(this.snapSpacing(blockId, 'height', this.spacerHeight(value))));
  }
  commitSpacing(blockId: string, key: string, value: string) {
    if (value === '' || !Number.isFinite(Number(value))) return;
    const next = String(
      snapGridLength(Number(value), this.gridSettings(), this.width(), 'horizontal', 0, 0, 320).value
    );
    if (this.draft()?.blocks.find(block => block.id === blockId)?.fields[key] !== next)
      this.field(blockId, key, next);
  }
  @HostListener('window:message', ['$event']) receive(event: MessageEvent) {
    if (event.origin !== location.origin || event.source !== this.preview?.nativeElement.contentWindow)
      return;
    const data = event.data;
    if (data?.type === 'cms:ready') {
      this.sendRender();
      return;
    }
    if (
      data?.type === 'cms:viewport' &&
      Number.isFinite(data.width) &&
      Number.isFinite(data.layoutWidth) &&
      Number.isFinite(data.height) &&
      data.width > 0 &&
      data.layoutWidth > 0 &&
      data.height > 0
    ) {
      this.previewViewport.set({ width: data.width, layoutWidth: data.layoutWidth, height: data.height });
      return;
    }
    if (data?.type === 'cms:select') {
      this.selectedBlockId.set(data.blockId);
      this.inspector.set('block');
      if (data.dividerSlot && data.settings !== false) {
        this.inspectorVisible.set(true);
        this.scrollDividerSettings(data.dividerSlot);
      }
      if (data.imageKey && data.settings) {
        this.inspectorVisible.set(true);
        requestAnimationFrame(() =>
          [...this.host.nativeElement.querySelectorAll<HTMLElement>('.v-inspector [data-image-key]')]
            .find(element => element.dataset['imageKey'] === data.imageKey)
            ?.scrollIntoView({ block: 'nearest' })
        );
      }
    }
    if (data?.type === 'cms:image-upload')
      void this.uploadCanvasImage(data.blockId, data.imageKey, data.file);
    if (data?.type === 'cms:resize-start' && !this.busy()) {
      const block = this.draft()?.blocks.find(block => block.id === data.blockId),
        field = data.field || 'height';
      if (
        block &&
        (field === ELEMENT_POSITIONS ||
          (block.type === 'spacer' && /^height(?:-tablet|-phone)?$/.test(field)) ||
          dividerSlots(block.type, block.fields).some(slot => 'divider-' + slot.key === field))
      )
        this.spacerResize = {
          blockId: block.id,
          field,
          group: 'resize:' + crypto.randomUUID(),
          started: Date.now()
        };
    }
    if (data?.type === 'cms:resize-end' && this.spacerResize?.blockId === data.blockId)
      this.spacerResize = null;
    if (data?.type === 'cms:palette-drop') {
      const drag = this.paletteSession;
      if (!drag || data.token !== drag.token || data.componentType !== drag.type || Date.now() > drag.expires)
        return;
      this.paletteSession = null;
      this.paletteDrag.set(null);
      if (typeof data.rowParentId === 'string') {
        const blocks = this.draft()?.blocks || [],
          host = blocks.find(block => block.id === data.rowParentId),
          fields = this.defaultFields(drag.type, drag.size);
        if (drag.type === 'spacer') fields['white'] = 'false';
        // a block inside a block starts as a card: white, rounded, with a thin border
        if (drag.type === 'container')
          Object.assign(fields, {
            'background-color': '#FFFFFF',
            'box-radius': '16',
            'box-border-width': '1',
            'box-border-color': '#D7E1ED',
            'box-padding': '24'
          });
        // Dropping beside an element of a vertical block puts both in one row.
        const partner =
          host && isContainer(host.type) && typeof data.groupWith === 'string'
            ? blocks.find(block => block.id === data.groupWith && block.fields['row-parent'] === host.id)
            : undefined;
        // Dropping above or below an element of a row stacks both in one column of that row.
        const stacked =
          host && isContainer(host.type) && typeof data.stackWith === 'string'
            ? blocks.find(
                block =>
                  block.id === data.stackWith &&
                  block.fields['row-parent'] === host.id &&
                  block.fields['row-group']
              )
            : undefined;
        const group = partner
          ? partner.fields['row-group'] || 'g' + crypto.randomUUID().slice(0, 8)
          : (stacked?.fields['row-group'] ?? null);
        const column = stacked ? stacked.fields['row-col'] || 'c' + crypto.randomUUID().slice(0, 8) : null;
        if (group) fields['row-group'] = group;
        if (column) fields['row-col'] = column;
        const child: Block = { id: crypto.randomUUID(), type: drag.type, fields };
        const next = insertIntoRow(blocks, child, data.rowParentId, data.beforeRowId || null);
        const patches = new Map<string, Record<string, string>>();
        if (group && partner && !partner.fields['row-group']) patches.set(partner.id, { 'row-group': group });
        if (column && stacked && !stacked.fields['row-col']) patches.set(stacked.id, { 'row-col': column });
        const result = patches.size
          ? next.map(block =>
              patches.has(block.id)
                ? { ...block, fields: { ...block.fields, ...patches.get(block.id) } }
                : block
            )
          : next;
        if (next !== blocks) {
          this.editBlocks(() => result);
          this.chooseBlock(child.id, false);
          this.inspectorVisible.set(true);
          this.message.set(
            host && isContainer(host.type)
              ? 'Элемент добавлен в блок. Можно отменить действие.'
              : 'Элемент добавлен в блок. Настройте ширину и положение по горизонтали.'
          );
        }
        return;
      }
      if (drag.type === 'spacer' && typeof data.innerBlockId === 'string' && typeof data.slot === 'string') {
        const block = this.draft()?.blocks.find(block => block.id === data.innerBlockId);
        if (block && dividerSlots(block.type, block.fields).some(slot => slot.key === data.slot)) {
          this.internalDivider(block.id, { slot: data.slot, size: spacerHeight(drag.size), white: true });
          this.chooseBlock(block.id, false);
          this.inspectorVisible.set(true);
          this.message.set('Разделитель добавлен внутри компонента.');
          this.scrollDividerSettings(data.slot);
        }
        return;
      }
      const index =
        data.beforeId === null
          ? (this.draft()?.blocks.length ?? -1)
          : (this.draft()?.blocks.findIndex(block => block.id === data.beforeId) ?? -1);
      if (index >= 0) this.insertBlock(drag.type, index, true, drag.size);
    }
    if (data?.type === 'cms:edit' && this.draft()?.blocks.some(block => block.id === data.blockId)) {
      if (
        !data.fields ||
        Object.entries(data.fields).some(
          ([key, value]) => !/^[a-z0-9-]+$/.test(key) || typeof value !== 'string' || value.length > 20000
        )
      ) {
        this.error.set('Текст слишком большой. Сократите его перед сохранением.');
        return;
      }
      const resize = this.spacerResize;
      this.group =
        resize &&
        resize.blockId === data.blockId &&
        resize.field in data.fields &&
        Object.keys(data.fields).every(key => key === resize.field || key === COLUMN_LAYOUTS)
          ? resize.group
          : data.blockId + ':' + Object.keys(data.fields)[0];
      this.editBlocks(blocks =>
        blocks.map(block =>
          block.id === data.blockId ? { ...block, fields: { ...block.fields, ...data.fields } } : block
        )
      );
    }
    if (data?.type === 'cms:action') {
      this.chooseBlock(data.blockId, false);
      if (data.action === 'up') this.moveBlock(data.blockId, -1);
      if (data.action === 'down') this.moveBlock(data.blockId, 1);
      if (data.action === 'duplicate') this.duplicateBlock(data.blockId);
      if (data.action === 'delete') this.deleteBlock(data.blockId);
    }
    if (data?.type === 'cms:row-action' && !this.busy()) {
      if (data.action === 'delete') {
        this.editBlocks(blocks => removeRowElement(blocks, data.blockId));
        this.selectedBlockId.set(this.draft()?.blocks[0]?.id || null);
      } else if (data.action === 'duplicate') this.duplicateElement(data.blockId);
      else this.editBlocks(blocks => moveRowItem(blocks, data.blockId, data.action === 'left' ? -1 : 1));
    }
    if (data?.type === 'cms:reorder') {
      if (data.scope === 'roots') this.editBlocks(blocks => reorderRowRoots(blocks, data.from, data.to));
      else this.reorder(data.from, data.to);
    }
    if (data?.type === 'cms:history') data.action === 'redo' ? this.redo() : this.undo();
    if (data?.type === 'cms:save' && !this.busy()) void this.save('save');
  }
  private scrollDividerSettings(slot: string) {
    requestAnimationFrame(() =>
      [...this.host.nativeElement.querySelectorAll<HTMLElement>('.v-inspector [data-divider-settings]')]
        .find(element => element.dataset['dividerSettings'] === slot)
        ?.scrollIntoView({ block: 'nearest' })
    );
  }
  private async uploadCanvasImage(blockId: string, imageKey: string, file: unknown) {
    const block = this.draft()?.blocks.find(block => block.id === blockId);
    const icon = typeof imageKey === 'string' && /^item-[1-9]\d*-icon$/.test(imageKey);
    const validKey =
      typeof imageKey === 'string' && (icon ? block?.type === 'results-section' || block?.type === 'advantages-section' : imageKey === 'image-src');
    let error = '';
    if (this.busy() || !block?.fields[imageKey] || !validKey || !(file instanceof File)) {
      this.send({
        type: 'cms:image-uploaded',
        blockId,
        imageKey,
        error: 'Не удалось заменить изображение. Выберите его ещё раз.'
      });
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      if (!(icon ? /\.(png|svg)$/i : /\.(png|jpe?g|webp|svg)$/i).test(file.name))
        throw new Error(icon ? 'Для иконки выберите PNG или SVG.' : 'Выберите PNG, JPG, WebP или SVG.');
      const url = await this.imageContent.upload(file, icon ? 'icon' : 'image');
      this.group = '';
      this.editBlocks(blocks =>
        blocks.map(item =>
          item.id === blockId
            ? { ...item, fields: { ...item.fields, [imageKey]: url, [imageKey.replace(/-src$/, '-ratio')]: '' } }
            : item
        )
      );
      this.message.set('Изображение заменено. Сохраните черновик или опубликуйте проект.');
    } catch (cause) {
      this.fail(cause);
      error = this.error();
    } finally {
      this.busy.set(false);
      this.send({ type: 'cms:image-uploaded', blockId, imageKey, error });
    }
  }
  override editBlocks(fn: (blocks: Block[]) => Block[]) {
    const before = this.draft();
    if (before)
      this.history.remember(
        before,
        this.group,
        this.group === this.spacerResize?.group ? this.spacerResize.started : Date.now()
      );
    this.group = '';
    super.editBlocks(fn);
    this.historyVersion.update(value => value + 1);
  }
  override field(blockId: string, key: string, value: string) {
    this.group = blockId + ':' + key;
    super.field(blockId, key, value);
  }
  override internalDivider(blockId: string, change: DividerChange) {
    if (change.screen) {
      this.group = '';
      super.internalDivider(blockId, change);
      return;
    }
    const fields = this.draft()?.blocks.find(block => block.id === blockId)?.fields,
      key = 'divider-' + change.slot;
    if (change.commit && change.size !== null)
      change = { ...change, size: this.snapSpacing(blockId, key, change.size) };
    if (
      change.size !== null &&
      fields?.[key] === String(change.size) &&
      fields[key + '-white'] === String(change.white)
    )
      return;
    this.group =
      change.size !== null && fields?.[key] && fields[key + '-white'] === String(change.white)
        ? blockId + ':' + key
        : '';
    super.internalDivider(blockId, change);
  }
  override richField(blockId: string, key: string, edit: HeadingEdit) {
    this.group = blockId + ':' + key;
    super.richField(blockId, key, edit);
  }
  override change(key: keyof Project, value: string) {
    const before = this.draft();
    if (before) this.history.remember(before, 'project:' + key);
    super.change(key, value);
    this.historyVersion.update(value => value + 1);
  }
  chooseBlock(id: string, scroll = true) {
    this.selectedBlockId.set(id);
    this.inspector.set('block');
    this.send({ type: 'cms:select', blockId: id, scroll });
  }
  override addBlock() {
    this.insertBlock(this.blockType, this.draft()?.blocks.length || 0);
  }
  private insertBlock(type: string, index: number, fromPalette = false, size = this.paletteSpacerSize()) {
    const project = this.draft();
    if (
      this.busy() ||
      !project ||
      project.blocks.length >= 300 ||
      !this.types.some(item => item.type === type) ||
      !Number.isInteger(index) ||
      index < 0 ||
      index > project.blocks.length
    )
      return;
    const fields = this.defaultFields(type, size);
    const block: Block = { id: crypto.randomUUID(), type, fields };
    this.editBlocks(blocks => [...blocks.slice(0, index), block, ...blocks.slice(index)]);
    this.chooseBlock(block.id, false);
    if (fromPalette) {
      this.inspectorVisible.set(true);
      this.message.set('Блок «' + this.schema(type).label + '» добавлен. Можно отменить действие.');
    } else this.panel.set('structure');
    requestAnimationFrame(() => this.send({ type: 'cms:select', blockId: block.id, scroll: true }));
  }
  private defaultFields(type: string, size = this.paletteSpacerSize()): Record<string, string> {
    return type === 'container'
      ? { 'container-direction': 'vertical', 'background-color': '#EFF1F6' }
      : type === 'hero-banner'
        ? { title: this.draft()?.title || 'Название проекта', 'image-src': this.draft()?.cover || '' }
        : type === 'project-brief'
          ? {
              'goal-title': 'Цель проекта:',
              goal: 'Расскажите о цели проекта.',
              'task-title': 'Задача:',
              task: 'Опишите задачу.'
            }
          : type === 'project-lead'
            ? { first: 'Добавьте вводный текст проекта.' }
            : type === 'edge-visual'
              ? {}
              : type === 'image-block'
                ? { 'image-fit': 'cover' }
                : type === 'bullet-list'
                  ? {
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
                    }
                : type === 'link-block'
                  ? { 'link-text': 'Ссылка', 'link-url': '', 'link-size': '18' }
                : type === 'note-card'
                  ? { body: 'Нажмите на текст, чтобы отредактировать заметку.' }
                : type === 'text-block'
                  ? { body: 'Нажмите на текст, чтобы отредактировать его.' }
                  : type === 'spacer'
                    ? { height: String(spacerHeight(size)), white: 'true' }
                    : type === 'advantages-section'
                      ? { 'item-1': 'Первое преимущество', 'item-2': 'Второе преимущество', 'item-3': 'Третье преимущество', 'columns-count': '3' }
                    : type === 'results-section'
                      ? { title: 'Результаты', 'item-1': 'Первый результат проекта', 'heading-style': 'h2' }
                      : type === 'heading'
                        ? { title: 'Заголовок раздела' }
                        : type === 'heading-description'
                          ? { title: 'Заголовок раздела', description: 'Добавьте описание раздела.', 'heading-style': 'h2' }
                          : type === 'text-image-section'
                            ? {
                                title: 'Заголовок раздела',
                                description: 'Краткое описание раздела.',
                                body: 'Нажмите на этот текст, чтобы изменить его прямо на странице.',
                                'image-position': 'right'
                              }
                            : { title: 'Заголовок раздела', description: 'Добавьте описание раздела.' };
  }
  addType(type: string) {
    if (this.paletteDrag() || Date.now() < this.paletteClickBlockedUntil) return;
    this.blockType = type;
    this.addBlock();
  }
  startPaletteDrag(event: DragEvent, type: string) {
    if (this.busy() || !this.draft() || (this.draft()?.blocks.length || 0) >= 300 || !event.dataTransfer) {
      event.preventDefault();
      return;
    }
    const drag: PaletteDrag = {
      type,
      token: crypto.randomUUID(),
      ...(type === 'spacer' ? { size: this.paletteSpacerSize() } : {})
    };
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData(PALETTE_MIME, JSON.stringify(drag));
    this.paletteSession = { ...drag, expires: Infinity };
    this.paletteDrag.set(drag);
    this.send({ type: 'cms:palette-start', drag });
  }
  endPaletteDrag() {
    // Native dragend can run before the iframe's drop message reaches the parent.
    if (this.paletteSession) this.paletteSession.expires = Date.now() + 1000;
    this.paletteDrag.set(null);
    this.paletteClickBlockedUntil = Date.now() + 200;
    this.send({ type: 'cms:palette-end' });
  }
  @HostListener('document:dragover') leavePaletteCanvas() {
    if (this.paletteDrag()) this.send({ type: 'cms:palette-leave' });
  }
  @HostListener('document:drop', ['$event']) cancelPaletteDrop(event: DragEvent) {
    if (this.paletteDrag() && event.dataTransfer?.types.includes(PALETTE_MIME)) {
      event.preventDefault();
      this.send({ type: 'cms:palette-leave' });
    }
  }
  deleteBlock(id: string) {
    const blocks = this.draft()?.blocks || [],
      index = blocks.findIndex(block => block.id === id);
    if (index < 0 || this.busy()) return;
    const ids = rowTreeIds(blocks, id);
    this.editBlocks(items => items.filter(block => !ids.has(block.id)));
    this.selectedBlockId.set(
      this.draft()?.blocks[Math.min(index, this.draft()!.blocks.length - 1)]?.id || null
    );
    this.send({ type: 'cms:finish' });
    this.message.set('Блок удалён из черновика. Можно отменить действие.');
  }
  duplicateBlock(id: string) {
    const block = this.draft()?.blocks.find(block => block.id === id);
    if (!block || this.busy() || (this.draft()?.blocks.length || 0) >= 300) return;
    const copies = cloneRow(this.draft()?.blocks || [], id, () => crypto.randomUUID());
    if ((this.draft()?.blocks.length || 0) + copies.length > 300) {
      this.message.set('Для копии недостаточно места: на странице может быть до 300 блоков.');
      return;
    }
    this.editBlocks(blocks => {
      const next = [...blocks];
      next.splice(next.findIndex(item => item.id === id) + 1, 0, ...copies);
      return next;
    });
    this.chooseBlock(copies[0].id, false);
    this.sendRender();
    this.send({ type: 'cms:select', blockId: copies[0].id, scroll: true });
    this.message.set('Копия блока добавлена ниже. Можно отменить действие.');
  }
  // Copies an element of a block (a card, a text, a picture) right after it.
  duplicateElement(id: string) {
    const before = this.draft()?.blocks || [];
    if (this.busy() || before.length >= 300) return;
    const made: string[] = [];
    const next = duplicateRowItem(before, id, () => {
      const copy = crypto.randomUUID();
      made.push(copy);
      return copy;
    });
    if (!made.length) {
      this.message.set('Копию здесь добавить нельзя: в блоке уже максимум элементов.');
      return;
    }
    if (next.length > 300) {
      this.message.set('Для копии недостаточно места: на странице может быть до 300 блоков.');
      return;
    }
    this.editBlocks(() => next);
    this.chooseBlock(made[0], false);
    this.sendRender();
    this.send({ type: 'cms:select', blockId: made[0], scroll: true });
    this.message.set('Копия элемента добавлена рядом. Можно отменить действие.');
  }
  moveBlock(id: string, delta: number) {
    const blocks = this.draft()?.blocks || [],
      block = blocks.find(item => item.id === id);
    if (this.busy() || !block) return;
    if (block.fields['row-parent']) this.editBlocks(items => moveRowItem(items, id, delta));
    else {
      const index = rowRoots(blocks).findIndex(item => item.id === id);
      this.editBlocks(items => reorderRowRoots(items, index, index + delta));
    }
  }
  reorder(from: number, to: number) {
    const count = this.draft()?.blocks.length || 0;
    if (
      this.busy() ||
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < 0 ||
      to < 0 ||
      from >= count ||
      to >= count ||
      from === to
    )
      return;
    this.editBlocks(blocks => {
      const next = [...blocks],
        item = next.splice(from, 1)[0];
      next.splice(to, 0, item);
      return next;
    });
  }
  override async removeImage(blockId: string, imageKey = 'image-src') {
    if (this.busy()) return;
    this.field(blockId, imageKey, '');
    this.message.set('Изображение убрано из черновика. Можно отменить действие.');
  }
  undo() {
    const current = this.draft();
    if (!current || this.busy()) return;
    const previous = this.history.undo(current);
    if (previous) this.restore(previous);
  }
  redo() {
    const current = this.draft();
    if (!current || this.busy()) return;
    const next = this.history.redo(current);
    if (next) this.restore(next);
  }
  private restore(project: Project) {
    this.send({ type: 'cms:finish' });
    this.draft.set(project);
    this.dirty.set(JSON.stringify(project) !== JSON.stringify(this.selected()?.draft));
    if (!project.blocks.some(block => block.id === this.selectedBlockId()))
      this.selectedBlockId.set(project.blocks[0]?.id || null);
    this.historyVersion.update(value => value + 1);
    this.error.set('');
    this.message.set('');
  }
  @HostListener('window:keydown', ['$event']) shortcut(event: KeyboardEvent) {
    if ((event.target as HTMLElement).closest('input,textarea,[contenteditable=true]')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      event.shiftKey ? this.redo() : this.undo();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void this.save('save');
    }
  }
  icon(type: string) {
    return type === 'container'
      ? 'frame'
      : type === 'spacer'
        ? 'spacer'
        : type === 'project-brief'
          ? 'layers'
          : type === 'text-block' || type === 'note-card' || type === 'bullet-list' || type === 'link-block' || type === 'heading' || type === 'project-lead'
            ? 'file'
            : type === 'results-section' || type === 'advantages-section'
              ? 'check'
              : 'image';
  }
  readonly rowChildren = rowChildren;

  // The "Structure" tab: the page as a tree, like a layers list.
  readonly collapsedLayers = signal<ReadonlySet<string>>(new Set());
  readonly layerTree = computed(() => layerTree(this.draft()?.blocks || [], this.collapsedLayers()));
  readonly layerName = (block: Block) => layerName(block, this.schema(block.type).label);
  toggleLayer(id: string) {
    this.collapsedLayers.update(current => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  layerIcon(type: string) {
    return type === 'container'
      ? 'frame'
      : type === 'spacer'
        ? 'spacer'
        : ['text-block', 'note-card', 'bullet-list', 'link-block', 'heading', 'project-lead', 'heading-description', 'text-image-section'].includes(
              type
            )
          ? 'text'
          : type === 'project-brief'
            ? 'layers'
            : type === 'results-section' || type === 'advantages-section'
              ? 'check'
              : 'image';
  }
  // ---- renaming: double click or F2; an empty name, or the automatic one, removes the custom name
  readonly renaming = signal<string | null>(null);
  startRename(block: Block) {
    if (this.busy()) return;
    this.renaming.set(block.id);
    setTimeout(() => {
      const input = this.host.nativeElement.querySelector<HTMLInputElement>('.v-layer-rename');
      input?.focus();
      input?.select();
    });
  }
  commitRename(block: Block, value: string) {
    if (this.renaming() !== block.id) return;
    this.renaming.set(null);
    const name = value.replace(/\s+/g, ' ').trim().slice(0, 100);
    const automatic = layerName(
      { ...block, fields: { ...block.fields, 'layer-name': '' } },
      this.schema(block.type).label
    );
    const next = name === automatic ? '' : name;
    if (next !== (block.fields['layer-name'] || '')) this.field(block.id, 'layer-name', next);
  }
  cancelRename() {
    this.renaming.set(null);
  }

  // ---- moving layers: drag any row to another place, including into or out of a block
  readonly layerDrag = signal<{ id: string; label: string; x: number; y: number } | null>(null);
  readonly layerDrop = signal<{
    drop: LayerDrop;
    line: { top: number; depth: number } | null;
    insideId: string | null;
  } | null>(null);
  private suppressLayerClick = false;
  clickLayer(id: string) {
    if (!this.suppressLayerClick) this.chooseBlock(id);
  }
  beginLayerDrag(event: PointerEvent, block: Block) {
    if (event.button !== 0 || this.busy() || this.renaming()) return;
    const list = (event.currentTarget as HTMLElement).closest<HTMLElement>('.v-layer-list')!;
    const start = { x: event.clientX, y: event.clientY };
    let active = false;
    const move = (e: PointerEvent) => {
      if (!active && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return;
      active = true;
      this.layerDrag.set({ id: block.id, label: this.layerName(block), x: e.clientX, y: e.clientY });
      this.layerDrop.set(this.layerDropAt(e, block.id, list));
      this.scrollLayers(e, list);
    };
    const finish = (commit: boolean) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key);
      if (!active) return;
      const target = this.layerDrop();
      this.layerDrag.set(null);
      this.layerDrop.set(null);
      // the click that ends a drag must not select the row
      this.suppressLayerClick = true;
      setTimeout(() => (this.suppressLayerClick = false));
      if (commit && target) {
        this.editBlocks(blocks => moveLayer(blocks, block.id, target.drop));
        this.message.set('Слой перенесён. Можно отменить действие.');
      }
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key);
  }
  // The place under the pointer: the top and bottom quarter of a row put the layer before or after it, the middle
  // puts it inside (when the row can hold it). Below the last row means the end of the page.
  private layerDropAt(event: PointerEvent, dragId: string, list: HTMLElement) {
    const blocks = this.draft()?.blocks || [];
    const rows = [...list.querySelectorAll<HTMLElement>('.v-layer')];
    const valid = (drop: LayerDrop | null) => (drop && canMoveLayer(blocks, dragId, drop) ? drop : null);
    const under = rows.find(row => {
      const box = row.getBoundingClientRect();
      return event.clientY >= box.top && event.clientY < box.bottom;
    });
    let drop: LayerDrop | null;
    if (!under) {
      const last = rows[rows.length - 1]?.getBoundingClientRect();
      drop = last && event.clientY >= last.bottom ? valid({ parentId: null, beforeId: null }) : null;
    } else {
      const id = under.dataset['layerId']!,
        box = under.getBoundingClientRect(),
        part = (event.clientY - box.top) / box.height;
      const node = this.layerTree().find(item => item.rows.some(row => row.block.id === id));
      const at = node?.rows.findIndex(row => row.block.id === id) ?? -1;
      const open =
        node && at >= 0 && node.rows[at].children && node.rows[at].expanded ? node.rows[at + 1] : undefined;
      const before = () => valid(resolveLayerDrop(blocks, id, 'before'));
      // below an open block means first inside it
      const after = () =>
        (open ? valid({ parentId: id, beforeId: open.block.id }) : null) ??
        valid(resolveLayerDrop(blocks, id, 'after'));
      drop =
        part < 0.28
          ? before()
          : part > 0.72
            ? after()
            : (valid(resolveLayerDrop(blocks, id, 'inside')) ?? (part < 0.5 ? before() : after()));
    }
    return drop ? { drop, ...this.layerMarker(list, drop, rows) } : null;
  }
  // A line between two rows, or a frame round the row the layer goes into when that row shows nothing inside it yet.
  private layerMarker(list: HTMLElement, drop: LayerDrop, rows: HTMLElement[]) {
    const top = list.getBoundingClientRect().top;
    const rowOf = (id: string) => rows.find(row => row.dataset['layerId'] === id);
    const kids = rows.filter(row => row.dataset['parentId'] === (drop.parentId ?? ''));
    const depth = drop.parentId
      ? Number(rowOf(drop.parentId)?.style.getPropertyValue('--depth') || 0) + 1
      : 0;
    if (drop.parentId && !drop.beforeId && !kids.length) return { line: null, insideId: drop.parentId };
    const edge = drop.beforeId
      ? rowOf(drop.beforeId)?.getBoundingClientRect().top
      : (kids[kids.length - 1] ?? rows[rows.length - 1])?.getBoundingClientRect().bottom;
    return { line: { top: (edge ?? top) - top, depth }, insideId: null };
  }
  // Keep the list moving when the pointer is near the top or bottom of the panel.
  private scrollLayers(event: PointerEvent, list: HTMLElement) {
    let scroller: HTMLElement | null = list.parentElement;
    while (
      scroller &&
      !(
        scroller.scrollHeight > scroller.clientHeight &&
        /auto|scroll/.test(getComputedStyle(scroller).overflowY)
      )
    )
      scroller = scroller.parentElement;
    if (!scroller) return;
    const box = scroller.getBoundingClientRect();
    if (event.clientY < box.top + 28) scroller.scrollTop -= 14;
    else if (event.clientY > box.bottom - 28) scroller.scrollTop += 14;
  }
  detachRowElement(id: string) {
    this.editBlocks(blocks =>
      blocks.map(block => {
        if (block.id !== id) return block;
        const fields = { ...block.fields };
        delete fields['row-parent'];
        delete fields['row-order'];
        delete fields['row-group'];
        delete fields['row-col'];
        delete fields['element-positions'];
        return { ...block, fields };
      })
    );
  }
  rowGap(id: string, value: string) {
    const n = Number(value);
    if (value !== '' && Number.isFinite(n))
      this.field(id, 'row-gap', String(Math.round(Math.max(0, Math.min(240, n)))));
  }
  blockPosition(id: string) {
    return this.draft()?.blocks.findIndex(block => block.id === id) ?? -1;
  }
}
