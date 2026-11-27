import { Component, HostListener, computed, input, signal } from '@angular/core';
import { ProjectHeading } from './project-heading';
import { RichHeadingContent } from './rich-heading-content';
import { ProjectNoteCard } from './project-note-card';
import { InternalDivider } from './internal-divider';
import { deviceForWidth } from '../breakpoints';
import { headingLines, plainHeadingDocument, readHeadingDocument } from '../rich-heading';

// Widths on the ladder of src/app/breakpoints.ts (Angular needs the numbers written out here).
const frameStyles = `:host{display:contents}.standalone-frame{width:calc(100% - 160px);max-width:1280px;margin:0 auto;min-width:0}@media(min-width:992px) and (max-width:1199.98px){.standalone-frame{width:calc(100% - 80px)}}@media(min-width:768px) and (max-width:991.98px){.standalone-frame{width:calc(100% - 80px)}}@media(max-width:767.98px){.standalone-frame{width:calc(100% - 40px)}}`;

@Component({
  selector: 'standalone-image',
  imports: [ProjectNoteCard, InternalDivider],
  template: `
    <div class="standalone-image-section" [class.feature--white]="fields()['white'] === 'true'">
      <internal-divider slot="before"></internal-divider>
      <section class="standalone-frame">
        @if (fields()['image-src']) {
          <figure
            class="standalone-image"
            [style.width]="fields()['full-width'] === 'true' ? '100%' : null"
            [style.--image-fit]="fields()['image-fit'] === 'contain' ? 'contain' : 'cover'"
            ><img
              data-cms-image="image-src"
              [src]="source()"
              [style.aspect-ratio]="ratio()"
              [alt]="fields()['image-alt'] || ''"
              loading="lazy"
          /></figure>
          @if (fields()['note']?.trim()) {
            <internal-divider slot="image-note"></internal-divider
            ><div class="standalone-image-note" [class.image-note]="fields()['note-inset'] === 'true'"
              ><project-note-card
                data-cms-field="note"
                [text]="fields()['note'] || ''"
                [text-rich]="fields()['note-rich'] || ''"
                [text-style]="fields()['note-style'] || ''"
              ></project-note-card
            ></div>
          }
        } @else if (editable()) {
          <button type="button" class="standalone-image-empty" data-cms-image-add="image-src"
            >＋ Добавить изображение</button
          >
        }
      </section>
      <internal-divider slot="after"></internal-divider>
    </div>
  `,
  styles: [
    frameStyles,
    `
      .standalone-image-section {
        display: flow-root;
      }
      .standalone-image {
        width: min(600px, 100%);
        margin: 0;
        min-width: 0;
      }
      .standalone-image img {
        display: block;
        width: 100%;
        height: auto;
        object-fit: var(--image-fit, cover);
      }
      .standalone-image.cms-height img {
        height: 100%;
      }
      .standalone-image-note {
        margin: 0;
        width: 100%;
      }
      .standalone-image-note .project-note-card {
        width: 100%;
      }
      .standalone-image-empty {
        display: grid;
        place-items: center;
        width: min(600px, 100%);
        min-height: 240px;
        border: 1px dashed #8baacb;
        border-radius: 10px;
        background: #f5f9ff;
        color: #315e92;
        font:
          400 16px/24px Inter,
          sans-serif;
        cursor: pointer;
      }
    `
  ]
})
export class StandaloneImage {
  readonly fields = input.required<Record<string, string>>();
  readonly editable = input(false);
  private readonly width = signal(window.innerWidth);
  // A tablet or a phone may have a picture of its own; without one it shows the main picture.
  // the key of the picture for this screen: '' for a computer, which uses the main one
  private readonly deviceKey = computed(() => {
    const device = deviceForWidth(this.width());
    return device === 'desktop' ? '' : device;
  });
  readonly source = computed(() => {
    const fields = this.fields(),
      device = this.deviceKey();
    return (device && fields['image-' + device + '-src']) || fields['image-src'];
  });
  // Width and height of the picture in use, so its space is kept while it loads.
  readonly ratio = computed(() => {
    const fields = this.fields(),
      device = this.deviceKey();
    const own = device && fields['image-' + device + '-src'];
    return (own ? fields['image-' + device + '-ratio'] : fields['image-ratio']) || null;
  });
  @HostListener('window:resize') resized() {
    this.width.set(window.innerWidth);
  }
}

@Component({
  selector: 'standalone-text',
  imports: [ProjectNoteCard, ProjectHeading, RichHeadingContent],
  template: `
    @if (fields()['note-card'] === 'true') {
      <section class="standalone-frame image-note"
        ><project-note-card
          data-cms-field="body"
          [text]="fields()['body'] || ''"
          [text-rich]="fields()['body-rich'] || ''"
          [text-style]="fields()['body-style'] || ''"
        ></project-note-card
      ></section>
    } @else {
      <section class="standalone-frame"
        ><div
          class="standalone-text"
          [class.content-text--15]="fields()['body-style'] === 'text-15'"
          [class.content-text--18-medium]="fields()['body-style'] === 'text-18-medium'"
          [class.content-text--18-regular]="fields()['body-style'] === 'text-18-regular'"
          [class.content-text--24]="fields()['body-style'] === 'text-24'"
          data-cms-field="body"
        >
          @if (['h1', 'h2', 'h3'].includes(fields()['body-style'])) {
            <project-heading
              [title]="fields()['body'] || ''"
              [title-rich]="fields()['body-rich'] || ''"
              [level]="fields()['body-style']"
            ></project-heading>
          } @else {
            <rich-heading-content
              [text]="fields()['body'] || ''"
              [document]="fields()['body-rich'] || ''"
            ></rich-heading-content>
          }</div
      ></section>
    }
  `,
  styles: [
    frameStyles,
    `
      .image-note {
        margin-block: 0;
      }
      .standalone-text {
        width: min(600px, 100%);
        min-height: 1em;
        color: #3d5a67;
        font:
          400 18px/28px Geometria,
          'Segoe UI',
          sans-serif;
        overflow-wrap: anywhere;
      }
      .standalone-text :is(h1, h2, h3) {
        margin: 0;
      }
    `
  ]
})
export class StandaloneText {
  readonly fields = input.required<Record<string, string>>();
}

// A note on its own: the blue card that otherwise appears under a picture, placed anywhere on the page.
@Component({
  selector: 'standalone-note',
  imports: [ProjectNoteCard],
  template: `
    <section class="standalone-frame image-note"
      ><project-note-card
        data-cms-field="body"
        [text]="fields()['body'] || ''"
        [text-rich]="fields()['body-rich'] || ''"
        [text-style]="fields()['body-style'] || ''"
      ></project-note-card
    ></section>
  `,
  styles: [
    frameStyles,
    `
      .image-note {
        margin-block: 0;
      }
    `
  ]
})
export class StandaloneNote {
  readonly fields = input.required<Record<string, string>>();
}

// A bulleted list with a heading that can be switched off. The marker is a blue dot in a 28px box, the items are
// 16px apart, the text starts 36px from the left edge of the list.
@Component({
  selector: 'bullet-list',
  imports: [ProjectHeading, RichHeadingContent],
  template: `
    <section class="standalone-frame">
      <div class="bullet-list">
        @if (titleEnabled()) {
          <div class="bullet-list__head">
            @if (['h1', 'h2', 'h3'].includes(fields()['heading-style'])) {
              <project-heading
                data-cms-field="title"
                [title]="fields()['title'] || ''"
                [title-rich]="fields()['title-rich'] || ''"
                [level]="fields()['heading-style']"
              ></project-heading>
            } @else {
              <div class="bullet-list__title" data-cms-field="title">
                <rich-heading-content
                  [text]="fields()['title'] || ''"
                  [document]="fields()['title-rich'] || ''"
                ></rich-heading-content>
              </div>
            }
          </div>
        }
        <ul class="bullet-list__items" data-cms-field="body">
          @for (item of items(); track $index) {
            <li class="bullet-list__item" [style.margin-left.px]="item.depth > 1 ? (item.depth - 1) * 24 : 0">
              <span class="bullet-list__text"
                >@for (run of item.runs; track $index) {
                  @if (run.href) {
                    <a [href]="run.href" rel="noopener noreferrer"
                      ><span
                        [class.bold]="run.bold"
                        [class.italic]="run.italic"
                        [class.underline]="run.underline"
                        [class.strike]="run.strike"
                        [style.color]="run.color"
                        >{{ run.text }}</span
                      ></a
                    >
                  } @else {
                    <span
                      [class.bold]="run.bold"
                      [class.italic]="run.italic"
                      [class.underline]="run.underline"
                      [class.strike]="run.strike"
                      [style.color]="run.color"
                      >{{ run.text }}</span
                    >
                  }
                }</span
              >
            </li>
          }
        </ul>
      </div>
    </section>
  `,
  styles: [
    frameStyles,
    `
      .bullet-list__head {
        margin-bottom: 16px;
      }
      .bullet-list__title {
        color: #1a3a48;
        font:
          500 18px/24px Geometria,
          'Segoe UI',
          sans-serif;
        overflow-wrap: anywhere;
      }
      .bullet-list__items {
        display: grid;
        gap: 16px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .bullet-list__item {
        display: flex;
        gap: 8px;
        align-items: flex-start;
        color: #3d5a67;
        font-size: 18px;
        line-height: 28px;
        overflow-wrap: anywhere;
      }
      .bullet-list__item::before {
        content: '';
        flex: none;
        width: 28px;
        height: 28px;
        background: radial-gradient(circle at center, #3f71bc 0, #3f71bc 4px, transparent 4.5px);
      }
      .bullet-list__text {
        min-width: 0;
        white-space: pre-wrap;
      }
      .bold {
        font-weight: 700;
      }
      .italic {
        font-style: italic;
      }
      .underline {
        text-decoration-line: underline;
      }
      .strike {
        text-decoration-line: line-through;
      }
      .underline.strike {
        text-decoration-line: underline line-through;
      }
      a {
        color: inherit;
        text-decoration: none;
      }
      /* On the twelve columns of the page: columns 2-8, the whole width below 992. */
      .bullet-list {
        display: grid;
        grid-template-columns: repeat(12, minmax(0, 1fr));
        column-gap: 24px;
      }
      .bullet-list > * {
        grid-column: 2 / span 7;
      }
      @media (max-width: 991.98px) {
        .bullet-list {
          display: block;
        }
      }
      :host-context(.inline-row-cell) .bullet-list {
        display: block;
      }
    `
  ]
})
export class BulletList {
  readonly fields = input.required<Record<string, string>>();
  readonly titleEnabled = computed(() => this.fields()['title-enabled'] !== 'false');
  // every line of the text is an item, whether it comes from a list or from plain lines
  readonly items = computed(() =>
    headingLines(
      readHeadingDocument(this.fields()['body-rich'] || '') || plainHeadingDocument(this.fields()['body'] || '')
    ).filter(line => line.runs.some(run => run.text.trim()))
  );
}
