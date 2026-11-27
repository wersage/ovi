import {
  afterEveryRender,
  Component,
  computed,
  Directive,
  ElementRef,
  inject,
  Injectable,
  input,
  signal
} from '@angular/core';
import { deviceForWidth } from '../breakpoints';
import { dividerSize, DividerAxis, resolvedDividerSize } from '../internal-dividers';
import { COLUMN_LAYOUTS, columnTemplate, readColumnLayouts } from '../column-layout';
import { columnPageFrame } from '../visual/column-resize';

@Injectable()
export class InternalDividerContext {
  readonly fields = signal<Record<string, string>>({});
  readonly type = signal('');
  readonly viewportWidth = signal(typeof window === 'undefined' ? 1280 : window.innerWidth);
  readonly viewportHeight = signal(typeof window === 'undefined' ? Infinity : window.innerHeight);
  readonly layoutWidth = signal(
    typeof document === 'undefined' ? 1280 : document.documentElement.clientWidth
  );
  readonly editable = signal(false);
}

@Directive({
  selector: '[internalColumns]',
  host: {
    '[class.internal-columns--custom]': 'custom()',
    '[class.internal-columns--positioned]': '!!template()',
    '[style.grid-template-columns]': 'template()',
    '[style.--internal-column-size.px]': 'naturalCopyGap()?null:size() ?? 0'
  }
})
export class InternalColumns {
  readonly internalColumns = input.required<string>();
  readonly template = signal<string | null>(null);
  private element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private context = inject(InternalDividerContext, { optional: true });
  constructor() {
    afterEveryRender(() => {
      const width = this.context?.viewportWidth() || window.innerWidth,
        screen = deviceForWidth(width),
        // below the desktop width the columns stand one under another, so there is no layout of columns
        device = screen === 'desktop' ? screen : null;
      const layout = device
        ? readColumnLayouts(this.context?.fields()[COLUMN_LAYOUTS])[device]?.[this.internalColumns()]
        : null;
      const expected =
        this.element.classList.contains('feature__copy') || this.element.classList.contains('text-image__row')
          ? 4
          : 2;
      const divider = this.element.querySelector<HTMLElement>(
        ':scope > internal-divider.internal-divider--active'
      );
      const bounds = this.element.getBoundingClientRect();
      const template =
        layout &&
        layout.edges.length === expected &&
        divider &&
        getComputedStyle(divider).getPropertyValue('--divider-axis').trim() === 'vertical'
          ? columnTemplate(
              layout,
              { left: bounds.left + scrollX, width: bounds.width },
              columnPageFrame(this.element)
            )
          : null;
      if (template !== this.template()) this.template.set(template);
    });
  }
  readonly size = computed(() =>
    resolvedDividerSize(
      this.context?.type() || '',
      this.context?.fields() || {},
      this.internalColumns(),
      this.context?.viewportWidth(),
      this.context?.viewportHeight(),
      this.context?.layoutWidth()
    )
  );
  readonly naturalCopyGap = computed(
    () =>
      this.context?.type() === 'heading-description' &&
      this.context.fields()['legacy-copy-gap'] === 'true' &&
      this.internalColumns() === 'copy-columns' &&
      this.context.fields()['divider-copy-columns'] !== '0' &&
      dividerSize(this.context.fields()['divider-copy-columns']) === null
  );
  readonly custom = computed(() => {
    const value = this.context?.fields()['divider-' + this.internalColumns()];
    return (
      this.context?.type() === 'heading-description' ||
      this.context?.type() === 'project-lead' ||
      this.context?.type() === 'edge-visual' ||
      this.context?.type() === 'text-image-section' ||
      dividerSize(value) !== null ||
      (this.context?.type() === 'project-brief' && value === '0')
    );
  });
}

@Component({
  selector: 'internal-divider',
  template: `
    @if (context?.editable() && size() !== null) {
      <span class="internal-divider-value" aria-hidden="true">{{ size() }} px</span>
    }
  `,
  host: {
    '[attr.data-divider-slot]': 'slot()',
    '[attr.data-divider-axis]': 'axis()',
    '[class.internal-divider--active]': 'size()!==null',
    '[class.internal-divider--vertical]': "axis()==='vertical'",
    '[class.internal-divider--white]': "context?.fields()['divider-'+slot()+'-white']==='true'",
    '[style.--internal-divider-size.px]': 'size()'
  }
})
export class InternalDivider {
  readonly slot = input.required<string>();
  readonly axis = input<DividerAxis>('horizontal');
  readonly context = inject(InternalDividerContext, { optional: true });
  readonly size = computed(() =>
    resolvedDividerSize(
      this.context?.type() || '',
      this.context?.fields() || {},
      this.slot(),
      this.context?.viewportWidth(),
      this.context?.viewportHeight(),
      this.context?.layoutWidth()
    )
  );
}
