import { InternalDivider, InternalDividerContext } from '../components/internal-divider';
import {
  afterEveryRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  input
} from '@angular/core';
import { PositionRenderer } from './position-renderer';
import { renderImageAppearance } from './image-appearance-renderer';
import { Block } from '../content';
import { ProjectHeading } from '../components/project-heading';
import { HeroBanner } from '../components/hero-banner';
import { ProjectBrief } from '../components/project-brief';
import { ProjectLead } from '../components/project-lead';
import { EdgeVisual } from '../components/edge-visual';
import { HeadingDescription } from '../components/heading-description';
import { TextImageSection } from '../components/text-image-section';
import { ProjectRoadmapShowcase } from '../components/project-roadmap-showcase';
import { ProjectStructureShowcase } from '../components/project-structure-showcase';
import { ProjectMethodologyShowcase } from '../components/project-methodology-showcase';
import { ResultsSection } from '../components/results-section';
import { AdvantagesSection } from '../components/advantages-section';
import { LinkBlock } from '../components/link-block';
import { spacerHeight, spacerHeightFor } from '../spacer';
import { deviceForWidth, spacerScreenForWidth } from '../breakpoints';
import { managedDividers } from '../internal-dividers';
import { BulletList, StandaloneImage, StandaloneNote, StandaloneText } from '../components/standalone-blocks';

function blockSpacing(value: string | undefined): number | null {
  if (value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(320, number)) : null;
}

@Component({
  selector: 'project-block-content',
  providers: [InternalDividerContext],
  imports: [
    HeadingDescription,
    InternalDivider,
    StandaloneImage,
    StandaloneText,
    StandaloneNote,
    BulletList,
    ProjectHeading,
    HeroBanner,
    ProjectBrief,
    ProjectLead,
    EdgeVisual,
    TextImageSection,
    ProjectRoadmapShowcase,
    ProjectStructureShowcase,
    ProjectMethodologyShowcase,
    ResultsSection,
    AdvantagesSection,
    LinkBlock
  ],
  templateUrl: './block-content.html',
  host: {
    class: 'page-block',
    '[style.background-color]': 'background()',
    '[style.padding-top.px]': 'top()',
    '[style.padding-bottom.px]': 'bottom()',
    '[class.page-block--top]': 'top()!==null',
    '[class.page-block--bottom]': 'bottom()!==null',
    '[class.page-block--background]': '!!background()',
    '[attr.data-cms-box]': "inner() ? '' : null",
    '[style.border-radius.px]': 'boxRadius()',
    '[style.border]': 'boxBorder()',
    '[style.padding-left.px]': 'boxPaddingLeft()',
    '[style.padding-right.px]': 'boxPaddingRight()',
    '[style.overflow]': "inner() ? 'hidden' : null",
    '[style.box-sizing]': "inner() ? 'border-box' : null"
  }
})
export class BlockContent {
  readonly block = input.required<Block>();
  readonly editable = input(false);
  readonly empty = input(false);
  private dividers = inject(InternalDividerContext);
  private element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private positions = new PositionRenderer(
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,
    () => this.block().fields
  );
  constructor() {
    effect(() => {
      this.dividers.fields.set(this.block().fields);
      this.dividers.type.set(this.block().type);
      this.dividers.editable.set(this.editable());
    });
    afterEveryRender(() => {
      this.refreshViewport();
      renderImageAppearance(this.element, this.block().fields);
      this.positions.refresh();
    });
    inject(DestroyRef).onDestroy(() => this.positions.destroy());
  }
  private refreshViewport() {
    this.dividers.viewportWidth.set(window.innerWidth);
    this.dividers.viewportHeight.set(window.innerHeight);
    this.dividers.layoutWidth.set(document.documentElement.clientWidth);
  }
  @HostListener('window:resize') resizePositions() {
    this.refreshViewport();
    this.positions.refresh();
  }
  readonly spacerHeight = spacerHeight;
  readonly spacerHeightFor = spacerHeightFor;
  readonly device = computed(() => deviceForWidth(this.dividers.viewportWidth()));
  readonly spacerScreen = computed(() => spacerScreenForWidth(this.dividers.viewportWidth()));
  // a block inside a block: it has a border, rounded corners and space inside
  readonly inner = computed(() => this.block().type === 'container' && !!this.block().fields['row-parent']);
  readonly boxRadius = computed(() => (this.inner() ? blockSpacing(this.block().fields['box-radius']) : null));
  readonly boxPadding = computed(() =>
    this.inner() ? (blockSpacing(this.block().fields['box-padding']) ?? 24) : null
  );
  // the left and right space can differ from the common one: an empty field means the common space
  readonly boxPaddingLeft = computed(() =>
    this.inner() ? (blockSpacing(this.block().fields['box-padding-left']) ?? this.boxPadding()) : null
  );
  readonly boxPaddingRight = computed(() =>
    this.inner() ? (blockSpacing(this.block().fields['box-padding-right']) ?? this.boxPadding()) : null
  );
  readonly boxBorder = computed(() => {
    const fields = this.block().fields,
      width = blockSpacing(fields['box-border-width']);
    return this.inner() && width
      ? width + 'px solid ' + (/^#[\da-f]{6}$/i.test(fields['box-border-color'] || '') ? fields['box-border-color'] : '#D7E1ED')
      : null;
  });
  readonly top = computed(() =>
    this.inner()
      ? this.boxPadding()
      : managedDividers(this.block().type)
        ? null
        : blockSpacing(this.block().fields['padding-top'])
  );
  readonly bottom = computed(() =>
    this.inner()
      ? this.boxPadding()
      : managedDividers(this.block().type)
        ? null
        : blockSpacing(this.block().fields['padding-bottom'])
  );
  readonly background = computed(() =>
    /^#[\da-f]{6}$/i.test(this.block().fields['background-color'] || '')
      ? this.block().fields['background-color']
      : null
  );
}
